import { describe, expect, it } from 'vitest'
import { PracticeClock } from '../clock'
import { songFromAlphaTex } from '../importScore'
import { fingerBeats } from '../fingering'
import { nextBeatIndex, notesFor } from '../usePractice'

// 4/4 at 120: two bars of four quarters, beats 0-3 and 4-7
const song = songFromAlphaTex(
  '\\tempo 120\n.\n:4 0.1 0.2 0.3 0.4 | 1.1 1.2 1.3 1.4 |',
)

function clock(setup: (c: PracticeClock) => void = () => {}) {
  const c = new PracticeClock()
  c.setSong(song)
  c.stopAtEnd = true // as on the practice screen
  setup(c)
  return c
}

describe('nextBeatIndex', () => {
  it('goes from beat to beat', () => {
    const c = clock()
    expect(nextBeatIndex(c, 0)).toBe(1)
    expect(nextBeatIndex(c, 3)).toBe(4)
    expect(nextBeatIndex(c, 6)).toBe(7)
  })

  it('has nothing after the last beat of a song that stops at its end', () => {
    expect(nextBeatIndex(clock(), 7)).toBe(-1)
  })

  it('offers the first beat again when the song starts over by itself', () => {
    expect(
      nextBeatIndex(
        clock((c) => (c.stopAtEnd = false)),
        7,
      ),
    ).toBe(0)
  })

  it('goes back to the start of a loop at its end', () => {
    const first = clock((c) => c.setLoop({ first: 1, last: 1 }, 0))
    expect(nextBeatIndex(first, 2)).toBe(3)
    expect(nextBeatIndex(first, 3)).toBe(0)
    // a loop over the last bar wraps too, although the song would stop there
    const last = clock((c) => c.setLoop({ first: 2, last: 2 }, 0))
    expect(nextBeatIndex(last, 7)).toBe(4)
    const whole = clock((c) => c.setLoop({ first: 1, last: 2 }, 0))
    expect(nextBeatIndex(whole, 7)).toBe(0)
  })

  it('still shows the first beats after the song stopped back at the top', () => {
    const c = clock((c) => (c.waitMode = false))
    c.play(0)
    c.advance(10000) // past the end: stopped, back on beat 0
    expect(c.playing).toBe(false)
    expect(c.currentBeat()).toBe(0)
    expect(nextBeatIndex(c, c.currentBeat())).toBe(1)
  })
})

describe('notesFor: the next-note ring on the neck', () => {
  const fingered = fingerBeats(song.beats)
  const onLast = (c: PracticeClock) => c.seek(song.beats[7].startMs, 0)

  it('draws no ring on the last beat of a song that stops at its end', () => {
    const c = clock(onLast)
    expect(c.currentBeat()).toBe(7)
    expect(notesFor(c, fingered)?.now).toBe(fingered[7])
    expect(notesFor(c, fingered)?.next).toEqual([])
  })

  it('rings the loop start on the last beat of a loop', () => {
    const c = clock((c) => {
      c.setLoop({ first: 1, last: 2 }, 0)
      onLast(c)
    })
    expect(notesFor(c, fingered)?.next).toBe(fingered[0])
  })
})
