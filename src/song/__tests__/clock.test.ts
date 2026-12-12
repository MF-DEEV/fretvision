import { describe, expect, it } from 'vitest'
import romanzaTex from '../../../songs/public/romanza.alphatex?raw'
import { clickGrid, PracticeClock } from '../clock'
import { songFromAlphaTex } from '../importScore'

// Romanza at 80 BPM, 3/4: triplet eighths of 250 ms, bars of 2250 ms, 72 beats
const romanza = songFromAlphaTex(romanzaTex)
// one note, a rest, one note, a rest (4/4 at 120: quarters of 500 ms)
const withRests = songFromAlphaTex(
  '\\tempo 120\n.\n:4 0.1 r 0.2 r | 0.3 0.3 0.3 0.3 |',
)

function clock(song = romanza, setup: (c: PracticeClock) => void = () => {}) {
  const c = new PracticeClock()
  c.setSong(song)
  setup(c)
  return c
}

describe('PracticeClock: playing and seeking', () => {
  it('plays at the tempo, and only while playing', () => {
    const c = clock()
    c.advance(0)
    c.advance(1000)
    expect(c.time).toBe(0) // paused
    c.play(1000)
    c.advance(2000)
    expect(c.time).toBeCloseTo(1000, 6)
    expect(c.currentBeat()).toBe(4)
    c.pause(2500)
    c.advance(4000)
    expect(c.time).toBeCloseTo(1500, 6)
  })

  it('ignores older timestamps, so several frame loops can drive it', () => {
    const c = clock()
    c.play(0)
    c.advance(500)
    c.advance(400)
    c.advance(500)
    expect(c.time).toBeCloseTo(500, 6)
  })

  it('follows a tempo change from the moment it happens', () => {
    const c = clock()
    c.play(0)
    c.advance(1000)
    c.setTempo(50, 1000)
    c.advance(2000)
    expect(c.time).toBeCloseTo(1500, 6)
  })

  it('seeks to a time or a bar and keeps playing from there', () => {
    const c = clock()
    c.play(0)
    c.seek(5000, 100)
    expect(c.currentBeat()).toBe(20)
    expect(c.currentBar()).toBe(3)
    c.advance(1100)
    expect(c.time).toBeCloseTo(6000, 6)
    c.seekBar(8, 1100)
    expect(c.time).toBeCloseTo(7 * 2250, 6)
    c.seek(-50, 1100)
    expect(c.time).toBe(0)
    c.seek(1e9, 1100)
    expect(c.time).toBeLessThan(romanza.lengthMs)
  })

  it('steps to the previous and next beat', () => {
    const c = clock()
    c.step(1, 0)
    c.step(1, 0)
    expect(c.currentBeat()).toBe(2)
    c.step(-1, 0)
    expect(c.time).toBeCloseTo(250, 6)
    for (let i = 0; i < 5; i++) c.step(-1, 0)
    expect(c.currentBeat()).toBe(0)
  })

  it('starts over at the end of the song', () => {
    const c = clock()
    c.play(0)
    c.advance(romanza.lengthMs + 300)
    expect(c.time).toBeCloseTo(300, 6)
  })
})

describe('PracticeClock: loop', () => {
  it('jumps into a new loop and wraps at its end, keeping the overshoot', () => {
    const c = clock()
    c.setLoop({ first: 2, last: 3 }, 0) // 2250..6750 ms
    expect(c.time).toBeCloseTo(2250, 6)
    c.play(0)
    c.advance(4499)
    expect(c.time).toBeCloseTo(6749, 6)
    c.advance(4600)
    expect(c.time).toBeCloseTo(2350, 6)
  })

  it('wraps several times in one long step', () => {
    const c = clock(romanza, (c) => c.setLoop({ first: 1, last: 1 }, 0))
    c.play(0)
    c.advance(2250 * 3 + 100)
    expect(c.time).toBeCloseTo(100, 6)
  })

  it('orders and clamps the bars, and plays into the loop from before it', () => {
    const c = clock()
    c.setLoop({ first: 9, last: 0 }, 0)
    expect(c.loop).toEqual({ first: 1, last: 8 })
    c.setLoop({ first: 4, last: 5 }, 0)
    c.seek(1000, 0) // before the loop: plays into it, then wraps inside it
    c.play(0)
    c.advance(11250 - 1000 + 50)
    expect(c.time).toBeCloseTo(6750 + 50, 6)
  })

  it('stops looping when the loop is cleared', () => {
    const c = clock(romanza, (c) => c.setLoop({ first: 1, last: 1 }, 0))
    c.setLoop(null, 0)
    c.play(0)
    c.advance(3000)
    expect(c.time).toBeCloseTo(3000, 6)
  })
})

describe('PracticeClock: end of the song', () => {
  it('stops at the top when the song ends and counts it', () => {
    const c = clock(romanza, (c) => (c.stopAtEnd = true))
    c.play(0)
    c.advance(romanza.lengthMs - 10)
    expect(c.playing).toBe(true)
    c.advance(romanza.lengthMs + 300)
    expect(c.playing).toBe(false)
    expect(c.time).toBe(0)
    expect(c.ends).toBe(1)
    expect(c.wraps).toBe(0)
    c.advance(romanza.lengthMs + 900) // stays put
    expect(c.time).toBe(0)
  })

  it('keeps looping when the loop ends on the last bar', () => {
    const c = clock(romanza, (c) => {
      c.stopAtEnd = true
      c.setLoop({ first: romanza.bars, last: romanza.bars }, 0)
    })
    const start = c.time
    c.play(0)
    c.advance(2250 + 100)
    expect(c.playing).toBe(true)
    expect(c.ends).toBe(0)
    expect(c.wraps).toBe(1)
    expect(c.time).toBeCloseTo(start + 100, 6)
  })

  it('counts every loop pass', () => {
    const c = clock(romanza, (c) => {
      c.stopAtEnd = true
      c.setLoop({ first: 1, last: 1 }, 0)
    })
    c.play(0)
    c.advance(2250 * 3 + 100)
    expect(c.wraps).toBe(3)
    expect(c.ends).toBe(0)
  })

  it('books no clicks past the end of the song', () => {
    const c = clock(romanza, (c) => {
      c.stopAtEnd = true
      c.setMetronome(true)
    })
    c.play(0)
    c.advance(romanza.lengthMs - 1000)
    const clicks = c.upcomingClicks(romanza.lengthMs - 1000, 2000)
    expect(clicks.length).toBeGreaterThan(0)
    expect(clicks.every((k) => k.wall < romanza.lengthMs)).toBe(true)
  })
})

describe('PracticeClock: count-in', () => {
  it('counts the beats of the bar before the song moves', () => {
    const c = clock(romanza, (c) => c.setCountIn(true))
    c.play(0)
    expect(c.phase).toBe('counting')
    expect(c.countIn(0)).toEqual({ beat: 1, of: 3 }) // 3/4
    expect(c.countIn(800)).toEqual({ beat: 2, of: 3 })
    expect(c.countIn(1600)).toEqual({ beat: 3, of: 3 })
    c.advance(2249)
    expect(c.time).toBe(0)
    c.advance(2350)
    expect(c.phase).toBe('playing')
    expect(c.time).toBeCloseTo(100, 6)
    expect(c.countIn(2350)).toBeNull()
  })

  it('counts slower at a slower tempo, and four beats in 4/4', () => {
    const c = clock(withRests, (c) => {
      c.setCountIn(true)
      c.setTempo(50, 0)
    })
    c.play(0)
    expect(c.countIn(0)).toEqual({ beat: 1, of: 4 })
    expect(c.countIn(999)).toEqual({ beat: 1, of: 4 })
    expect(c.countIn(1000)).toEqual({ beat: 2, of: 4 })
  })

  it('is cancelled by a pause', () => {
    const c = clock(romanza, (c) => c.setCountIn(true))
    c.play(0)
    c.pause(500)
    expect(c.phase).toBe('paused')
    c.advance(5000)
    expect(c.time).toBe(0)
  })
})

describe('PracticeClock: wait for me', () => {
  it('stops on every beat until it is confirmed', () => {
    const c = clock(romanza, (c) => c.setWaitMode(true, 0))
    c.play(0)
    expect(c.holding).toBe(0) // the first beat is waiting right away
    c.advance(1000)
    expect(c.time).toBe(0)
    expect(c.confirmBeat(1000)).toBe(true)
    c.advance(1100)
    expect(c.time).toBeCloseTo(100, 6) // the wait did not count as playing time
    c.advance(1500)
    expect(c.holding).toBe(1)
    expect(c.time).toBeCloseTo(250, 6)
    expect(c.confirmBeat(1500)).toBe(true)
    expect(c.confirmBeat(1500)).toBe(false) // nothing waits now
  })

  it('does not wait on rests', () => {
    const c = clock(withRests, (c) => c.setWaitMode(true, 0))
    c.play(0)
    c.confirmBeat(0)
    c.advance(2000)
    expect(c.holding).toBe(2) // beat 1 is a rest
    expect(c.time).toBeCloseTo(1000, 6)
  })

  it('waits on the beat a step or a seek lands on', () => {
    const c = clock(romanza, (c) => c.setWaitMode(true, 0))
    c.play(0)
    c.step(1, 10)
    expect(c.holding).toBe(1)
    c.seekBar(3, 20)
    expect(c.holding).toBe(18)
  })

  it('waits again at the loop start after wrapping', () => {
    const c = clock(romanza, (c) => {
      c.setLoop({ first: 1, last: 1 }, 0)
      c.setWaitMode(true, 0)
    })
    c.play(0)
    let wall = 0
    for (let k = 0; k < 9; k++) {
      expect(c.holding).toBe(k)
      c.confirmBeat(wall)
      wall += 300
      c.advance(wall)
    }
    expect(c.holding).toBe(0)
  })

  it('lets go when wait mode is switched off', () => {
    const c = clock(romanza, (c) => c.setWaitMode(true, 0))
    c.play(0)
    c.setWaitMode(false, 100)
    expect(c.holding).toBeNull()
    c.advance(600)
    expect(c.time).toBeCloseTo(500, 6)
  })

  it('waits after the count-in when the song starts on a note', () => {
    const c = clock(romanza, (c) => {
      c.setCountIn(true)
      c.setWaitMode(true, 0)
    })
    c.play(0)
    expect(c.holding).toBeNull()
    c.advance(3000)
    expect(c.holding).toBe(0)
    expect(c.time).toBe(0)
  })
})

describe('metronome clicks', () => {
  it('has one click per beat of the bar, accent on one', () => {
    const grid = clickGrid(romanza)
    expect(grid).toHaveLength(8 * 3)
    expect(grid.slice(0, 4)).toEqual([
      { ms: 0, accent: true },
      { ms: 750, accent: false },
      { ms: 1500, accent: false },
      { ms: 2250, accent: true },
    ])
  })

  it('books the clicks ahead in wall time', () => {
    const c = clock(romanza, (c) => c.setMetronome(true))
    c.play(0)
    expect(c.upcomingClicks(0, 1600)).toEqual([
      { wall: 0, accent: true, countIn: false },
      { wall: 750, accent: false, countIn: false },
      { wall: 1500, accent: false, countIn: false },
    ])
    // half tempo: twice as far apart
    c.setTempo(50, 100)
    expect(c.upcomingClicks(100, 2000).map((k) => k.wall)).toEqual([
      100 + (750 - 100) * 2,
    ])
  })

  it('follows the loop back to its start', () => {
    const c = clock(romanza, (c) => {
      c.setMetronome(true)
      c.setLoop({ first: 1, last: 1 }, 0)
    })
    c.play(0)
    expect(c.upcomingClicks(2000, 1000)).toEqual([
      { wall: 2250, accent: true, countIn: false },
      { wall: 3000, accent: false, countIn: false },
    ])
  })

  it('clicks the count-in even with the metronome off', () => {
    const c = clock(romanza, (c) => c.setCountIn(true))
    c.play(0)
    expect(c.upcomingClicks(0, 3000)).toEqual([
      { wall: 0, accent: true, countIn: true },
      { wall: 750, accent: false, countIn: true },
      { wall: 1500, accent: false, countIn: true },
    ])
    c.setMetronome(true)
    expect(c.upcomingClicks(0, 3000).map((k) => [k.wall, k.countIn])).toEqual([
      [0, true],
      [750, true],
      [1500, true],
      [2250, false],
      [3000, false],
    ])
  })

  it('stays quiet while paused or waiting, and does not click a confirmed beat twice', () => {
    const c = clock(romanza, (c) => c.setMetronome(true))
    expect(c.upcomingClicks(0, 5000)).toEqual([])
    c.setWaitMode(true, 0)
    c.play(0)
    expect(c.upcomingClicks(0, 5000)).toEqual([])
    c.confirmBeat(100)
    // beat 0 (a click) is behind, the clock will hold on beat 1 at 250 ms
    expect(c.upcomingClicks(100, 5000)).toEqual([])
  })

  it('still books the downbeat when the scheduler looks a moment late', () => {
    const c = clock(romanza, (c) => c.setMetronome(true))
    c.play(0)
    expect(c.upcomingClicks(15, 100)).toEqual([
      { wall: 0, accent: true, countIn: false },
    ])
    expect(c.upcomingClicks(100, 100)).toEqual([]) // too late now
    const d = clock(romanza, (c) => c.setCountIn(true))
    d.play(0)
    expect(d.upcomingClicks(20, 100)[0]).toEqual({
      wall: 0,
      accent: true,
      countIn: true,
    })
  })

  it('does not move the clock it looks ahead with', () => {
    const c = clock(romanza, (c) => c.setMetronome(true))
    c.play(0)
    c.upcomingClicks(1000, 3000)
    expect(c.time).toBe(0)
  })
})
