import { describe, expect, it } from 'vitest'
import { STANDARD_TUNING } from '../pitch'
import {
  a4Of,
  centsOffset,
  guessTransposition,
  shiftedTuning,
  tuningFromOpenStrings,
  tuningFromOpenStrum,
} from '../tuning'

describe('tuning', () => {
  it('shifts every string and keeps the remainder as cents', () => {
    expect(shiftedTuning(4)).toEqual({
      open: [68, 63, 59, 54, 49, 44],
      cents: 0,
    })
    expect(shiftedTuning(0, 30).cents).toBe(30)
    // 0.6 of a semitone up is one semitone up and 40 cents flat of it
    expect(shiftedTuning(0, 60)).toEqual({
      open: STANDARD_TUNING.map((m) => m + 1),
      cents: -40,
    })
    expect(a4Of(shiftedTuning(0, 1200 / 12))).toBeCloseTo(440, 6)
    expect(a4Of({ open: STANDARD_TUNING, cents: 100 })).toBeCloseTo(466.16, 1)
  })

  it('finds the common cents offset, also across the semitone boundary', () => {
    expect(centsOffset([40.14, 45.12, 50.16, 55.13])).toBe(14)
    expect(centsOffset([40.49, 44.51, 51.48])).toBeGreaterThanOrEqual(48)
    expect(Math.abs(centsOffset([40.49, 44.51, 51.48]))).toBeLessThanOrEqual(50)
  })

  it('reads a tuning from the open strings played one by one', () => {
    // a guitar tuned 4 semitones up and 14 cents sharp (string 1 first)
    const measured = [68.15, 63.13, 59.14, 54.16, 49.12, 44.14]
    const est = tuningFromOpenStrings(measured)!
    expect(est.semitones).toBe(4)
    expect(est.tuning.open).toEqual([68, 63, 59, 54, 49, 44])
    expect(est.tuning.cents).toBe(14)
    expect(est.spreadCents).toBeLessThan(5)
  })

  it('keeps a string that is tuned differently (drop D) and fills missing ones', () => {
    const est = tuningFromOpenStrings([64, 59, 55, 50, null, 38])!
    expect(est.semitones).toBe(0)
    expect(est.tuning.open).toEqual([64, 59, 55, 50, 45, 38])
  })

  it('matches open strings played in any order to E A D G B E', () => {
    const est = tuningFromOpenStrum([49.1, 44.1, 63.1, 59.1, 54.1, 68.1])!
    expect(est.semitones).toBe(4)
    expect(est.tuning.open).toEqual([68, 63, 59, 54, 49, 44])
    expect(est.tuning.cents).toBe(10)
    expect(tuningFromOpenStrum([40, 45])).toBeNull()
  })

  it('is not thrown by a stray low pitch heard once', () => {
    // Dawid's guitar (4 up) without the 5th and 1st strings, plus one D#2 from the
    // body's boom: anchored on the lowest pitch this used to come out 1 semitone down
    const strings = [44, 54, 59, 63, 44, 54, 59, 63, 54, 59, 63]
    const est = tuningFromOpenStrum([39.2, ...strings.map((m) => m + 0.2)])!
    expect(est.semitones).toBe(4)
    expect(est.tuning.open).toEqual([68, 63, 59, 54, 49, 44])
    const three = tuningFromOpenStrum([
      44.2,
      39.1,
      ...[54, 59, 63, 54, 59, 63].map((m) => m + 0.2),
    ])!
    expect(three.semitones).toBe(4)
  })

  it('spots a guitar heard a fixed interval away from the tab', () => {
    const pairs = [
      { expected: [40, 47, 52], heard: [44, 51, 56] },
      { expected: [64], heard: [68] },
      { expected: [57, 60], heard: [61, 64] },
      { expected: [55], heard: [59, 47] },
    ]
    expect(guessTransposition(pairs)).toBe(4)
    expect(
      guessTransposition([
        { expected: [40], heard: [41] },
        { expected: [50], heard: [45] },
      ]),
    ).toBeNull()
  })
})
