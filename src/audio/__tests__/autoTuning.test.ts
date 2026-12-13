import { describe, expect, it } from 'vitest'
import { transposeTuning, TuningWatch, type JudgedPluck } from '../autoTuning'
import type { HeardPitch } from '../detector'
import { STANDARD } from '../tuning'

const heard = (...ps: [number, number?][]): HeardPitch[] =>
  ps.map(([midi, cents = 15]) => ({ midi, level: 0.6, cents }))

// a guitar 4 semitones and 15 cents up, the app listening for standard tuning
const up4 = (expected: number[]): JudgedPluck => ({
  verdict: 'miss',
  expected,
  heard: heard(...expected.map((e) => [e + 4] as [number])),
})

describe('TuningWatch', () => {
  it('learns a guitar tuned 4 semitones up from a few different notes', () => {
    const w = new TuningWatch()
    expect(w.add(up4([40]))).toBeNull()
    expect(w.add(up4([45]))).toBeNull()
    const third = w.add(up4([50]))
    // three plucks agree, but not yet enough to change the tuning unasked
    expect(third).toMatchObject({ semitones: 4, notes: 3, sure: false })
    expect(w.add(up4([55]))).toEqual({
      semitones: 4,
      cents: 15,
      plucks: 4,
      notes: 4,
      sure: true,
      example: { expected: 55, heard: 59 },
    })
  })

  it('learns it from chords too', () => {
    const w = new TuningWatch()
    const chords = [
      [40, 47, 52, 55, 59, 64],
      [45, 52, 57, 60, 64],
      [50, 57, 62, 66],
      [43, 47, 50, 55, 59, 67],
    ]
    let guess = null
    for (const c of chords) guess = w.add(up4(c))
    expect(guess).toMatchObject({ semitones: 4, sure: true })
  })

  it('is not held back by a stray hit or two (a ringing string, the body)', () => {
    const w = new TuningWatch()
    const stray = (e: number): JudgedPluck => ({
      verdict: 'hit',
      expected: [e],
      heard: heard([e]),
    })
    const plays = [up4([40]), stray(40), up4([50]), up4([55]), stray(59)]
    for (const p of plays) expect(w.add(p)?.sure ?? false).toBe(false)
    expect(w.add(up4([59]))).toMatchObject({ semitones: 4, sure: true })
  })

  it('only suggests (asks first) when one beat is replayed', () => {
    const w = new TuningWatch()
    let guess = null
    for (let i = 0; i < 6; i++) guess = w.add(up4([40]))
    expect(guess).toMatchObject({
      semitones: 4,
      notes: 1,
      sure: false,
      example: { expected: 40, heard: 44 },
    })
  })

  it('keeps quiet for a player who hits most notes and misses a few', () => {
    const w = new TuningWatch()
    const plays: JudgedPluck[] = [
      { verdict: 'hit', expected: [40], heard: heard([40, 0]) },
      { verdict: 'hit', expected: [45], heard: heard([45, 0]) },
      up4([50]),
      { verdict: 'hit', expected: [55], heard: heard([55, 0]) },
      up4([59]),
      up4([64]),
      { verdict: 'hit', expected: [52], heard: heard([52, 0]) },
    ]
    for (const p of plays) expect(w.add(p)).toBeNull()
  })

  it('does not read a chord heard in part as a moved chord', () => {
    const w = new TuningWatch()
    // C major expected, only F3 and A3 heard: a fourth up fits two notes, not all three
    for (let i = 0; i < 6; i++)
      expect(
        w.add({
          verdict: 'miss',
          expected: [48, 52, 55],
          heard: heard([53], [57]),
        }),
      ).toBeNull()
  })

  it('does not hint while the player hits other notes', () => {
    const w = new TuningWatch()
    const plays: JudgedPluck[] = [
      up4([40]),
      { verdict: 'hit', expected: [45], heard: heard([45, 0]) },
      up4([40]),
      up4([40]),
      up4([40]),
    ]
    for (const p of plays) expect(w.add(p)).toBeNull()
  })

  it('keeps quiet for random wrong notes', () => {
    const w = new TuningWatch()
    const wrong = [1, -2, 3, -1, 5, 2, -3, 1].map((d, i) => ({
      verdict: 'miss' as const,
      expected: [45 + i],
      heard: heard([45 + i + d]),
    }))
    for (const p of wrong) expect(w.add(p)).toBeNull()
  })

  it('ignores silence and plucks with nothing clear heard', () => {
    const w = new TuningWatch()
    for (let i = 0; i < 10; i++) {
      expect(
        w.add({ verdict: 'silence', expected: [40 + i], heard: [] }),
      ).toBeNull()
      expect(
        w.add({ verdict: 'miss', expected: [40 + i], heard: [] }),
      ).toBeNull()
      expect(
        w.add({
          verdict: 'miss',
          expected: [40 + i],
          heard: [{ midi: 44 + i, level: 0.05, cents: 0 }],
        }),
      ).toBeNull()
    }
  })

  it('does not take an octave for a tuning', () => {
    const w = new TuningWatch()
    for (const e of [40, 45, 50, 55, 59])
      expect(
        w.add({ verdict: 'miss', expected: [e], heard: heard([e + 12]) }),
      ).toBeNull()
  })

  it('corrects the cents once the right notes keep coming out sharp', () => {
    const w = new TuningWatch()
    let guess = null
    for (let i = 0; i < 12; i++)
      guess = w.add({
        verdict: 'hit',
        expected: [45 + (i % 8)],
        heard: heard([45 + (i % 8), 20]),
      })
    expect(guess).toMatchObject({ semitones: 0, cents: 20, sure: true })
    // in tune: nothing to do
    const w2 = new TuningWatch()
    for (let i = 0; i < 16; i++)
      expect(
        w2.add({ verdict: 'hit', expected: [45], heard: heard([45, 12]) }),
      ).toBeNull()
  })

  it('starts over after a reset', () => {
    const w = new TuningWatch()
    for (const e of [40, 45, 50]) w.add(up4([e]))
    w.reset()
    expect(w.add(up4([55]))).toBeNull()
  })
})

describe('transposeTuning', () => {
  it('moves every string and rolls cents over half a semitone', () => {
    expect(transposeTuning(STANDARD, 4, 15)).toEqual({
      open: [68, 63, 59, 54, 49, 44],
      cents: 15,
    })
    expect(
      transposeTuning({ open: [62, 57, 53, 48, 43, 38], cents: 40 }, 0, 20),
    ).toEqual({ open: [63, 58, 54, 49, 44, 39], cents: -40 })
    expect(transposeTuning({ ...STANDARD, cents: -30 }, -1, -30)).toEqual({
      open: STANDARD.open.map((m) => m - 2),
      cents: 40,
    })
  })
})
