import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import romanzaTex from '../../../songs/public/romanza.alphatex?raw'
import { PracticeClock } from '../clock'
import { songFromAlphaTex } from '../importScore'
import { audioTimeFor, LOOKAHEAD_MS, Metronome, newClicks } from '../metronome'

const romanza = songFromAlphaTex(romanzaTex)

// just enough of Web Audio to see what gets booked
class FakeContext {
  static last: FakeContext | null = null
  currentTime = 10 // s
  state = 'running'
  destination = {}
  started: { at: number; freq: number }[] = []
  stopped = 0
  stamp = { contextTime: 10, performanceTime: 1000 }
  constructor() {
    FakeContext.last = this
  }
  resume() {
    return Promise.resolve()
  }
  close() {
    return Promise.resolve()
  }
  getOutputTimestamp() {
    return this.stamp
  }
  createGain() {
    const param = {
      setValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
    }
    return { gain: param, connect: (n: unknown) => n }
  }
  createOscillator() {
    let freq = 0
    return {
      type: '',
      frequency: { setValueAtTime: (f: number) => (freq = f) },
      connect: (n: unknown) => n,
      start: (at: number) => this.started.push({ at, freq }),
      // a stop without a time is a cancel (booked stops carry their time)
      stop: (at?: number) => {
        if (at === undefined) this.stopped++
      },
    }
  }
}

describe('audioTimeFor', () => {
  it('maps wall time onto the audio clock through the output timestamp', () => {
    const stamp = { contextTime: 5, performanceTime: 2000 }
    const fb = { currentTime: 99, now: 0 }
    expect(audioTimeFor(2000, stamp, fb)).toBeCloseTo(5, 9)
    expect(audioTimeFor(2750, stamp, fb)).toBeCloseTo(5.75, 9)
  })
  it('falls back to the current time before the first output', () => {
    const fb = { currentTime: 3, now: 1000 }
    expect(
      audioTimeFor(1100, { contextTime: 0, performanceTime: 0 }, fb),
    ).toBeCloseTo(3.1, 9)
    expect(audioTimeFor(1100, null, fb)).toBeCloseTo(3.1, 9)
  })
})

describe('newClicks', () => {
  it('books each click once', () => {
    const clicks = [100, 200, 300].map((wall) => ({
      wall,
      accent: false,
      countIn: false,
    }))
    expect(newClicks(clicks, -Infinity)).toHaveLength(3)
    expect(newClicks(clicks, 200).map((c) => c.wall)).toEqual([300])
  })
})

describe('Metronome', () => {
  beforeEach(() => {
    FakeContext.last = null
    vi.stubGlobal('AudioContext', FakeContext)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('books every click once, at the right audio time, accent higher', () => {
    const clock = new PracticeClock()
    clock.setSong(romanza)
    clock.setMetronome(true)
    const m = new Metronome(clock)
    clock.play(1000)
    // the scheduler runs every 25 ms and looks 120 ms ahead
    for (let wall = 1000; wall <= 2600; wall += 25) m.tick(wall)
    const ctx = FakeContext.last!
    // clicks at song 0, 750, 1500 ms = wall 1000, 1750, 2500 -> audio 10, 10.75, 11.5
    expect(ctx.started.map((s) => s.at)).toEqual([10, 10.75, 11.5])
    expect(ctx.started[0].freq).toBeGreaterThan(ctx.started[1].freq)
    expect(LOOKAHEAD_MS).toBeGreaterThan(25)
  })

  it('drops clicks booked ahead when the clock jumps', () => {
    const clock = new PracticeClock()
    clock.setSong(romanza)
    clock.setMetronome(true)
    const m = new Metronome(clock)
    clock.play(1000)
    m.tick(1680) // books the click due at wall 1750 (audio 10.75)
    const ctx = FakeContext.last!
    ctx.currentTime = 10.68
    expect(ctx.started.map((s) => s.at)).toEqual([10.75])
    clock.seek(2250, 1690) // a bar later: the old click must not sound
    m.tick(1690)
    expect(ctx.stopped).toBe(1)
    // the bar start is due right now
    expect(ctx.started.at(-1)!.at).toBeCloseTo(10.69, 6)
  })

  it('books nothing while paused', () => {
    const clock = new PracticeClock()
    clock.setSong(romanza)
    clock.setMetronome(true)
    const m = new Metronome(clock)
    for (let wall = 0; wall < 500; wall += 25) m.tick(wall)
    expect(FakeContext.last?.started ?? []).toEqual([])
  })
})
