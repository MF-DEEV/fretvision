import { describe, expect, it } from 'vitest'
import { shiftedTuning, STANDARD } from '../../audio/tuning'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import {
  parseTuning,
  serializeTuning,
  stringNames,
  TuningCalibration,
  tuningSummary,
} from '../tuningSetting'

describe('stored tuning', () => {
  it('reads back what was saved and falls back to standard on junk', () => {
    const up = shiftedTuning(4, 14)
    expect(parseTuning(serializeTuning(up))).toEqual({
      open: [...up.open],
      cents: 14,
    })
    expect(parseTuning(null)).toBe(STANDARD)
    expect(parseTuning('{')).toBe(STANDARD)
    expect(parseTuning('{"open":[1,2,3],"cents":0}')).toBe(STANDARD)
    expect(parseTuning('{"open":[64,59,55,50,45,40],"cents":80}')).toBe(
      STANDARD,
    )
  })
  it('describes it in a few words', () => {
    expect(tuningSummary(STANDARD, pl)).toBe('Standardowy')
    expect(tuningSummary(shiftedTuning(4, 14), pl)).toBe(
      '+4 półtony, +14 centów',
    )
    expect(tuningSummary(shiftedTuning(0, -3), pl)).toBe('-3 centy')
    expect(tuningSummary(shiftedTuning(-1), pl)).toBe('-1 półton')
    expect(tuningSummary(shiftedTuning(5), pl)).toBe('+5 półtonów')
    const dropD = { open: [64, 59, 55, 50, 45, 38], cents: 0 }
    expect(tuningSummary(dropD, pl)).toBe('D A D G B E')
    expect(stringNames(STANDARD)).toBe('E A D G B E')
  })
  it('describes it in English too', () => {
    expect(tuningSummary(STANDARD, en)).toBe('Standard')
    expect(tuningSummary(shiftedTuning(4, 14), en)).toBe(
      '+4 semitones, +14 cents',
    )
    expect(tuningSummary(shiftedTuning(0, -1), en)).toBe('-1 cent')
    expect(tuningSummary(shiftedTuning(-1), en)).toBe('-1 semitone')
    const dropD = { open: [64, 59, 55, 50, 45, 38], cents: 0 }
    expect(tuningSummary(dropD, en)).toBe('D A D G B E')
  })
  it('says how far off the guitar sounds', () => {
    expect(pl.tuning.shift(4)).toBe('o 4 półtony wyżej')
    expect(pl.tuning.shift(-1)).toBe('o 1 półton niżej')
    expect(pl.tuning.shift(5)).toBe('o 5 półtonów wyżej')
    expect(en.tuning.shift(4)).toBe('4 semitones higher')
    expect(en.tuning.shift(-1)).toBe('1 semitone lower')
  })
})

describe('TuningCalibration', () => {
  // a guitar 4 semitones and 14 cents above standard: G# C# F# B D# G#
  const open = [44, 49, 54, 59, 63, 68]
  it('measures the tuning from the open strings played one by one', () => {
    const cal = new TuningCalibration(0)
    open.forEach((midi, i) => {
      cal.add([{ midi, level: 1, cents: 14 }])
      expect(cal.strings()).toBe(i < 2 ? 0 : i + 1)
    })
    expect(cal.estimate()!.tuning).toEqual({
      open: [68, 63, 59, 54, 49, 44],
      cents: 14,
    })
  })
  it('takes a strum, skips weak and unsure pitches', () => {
    const cal = new TuningCalibration(0)
    cal.add([
      ...open.map((midi) => ({ midi, level: 0.8, cents: 14 })),
      { midi: 70, level: 0.05, cents: 0 }, // too weak
      { midi: 71, level: 0.9, cents: null }, // no harmonics of its own
    ])
    expect(cal.count).toBe(6)
    expect(cal.estimate()!.tuning.open).toEqual([68, 63, 59, 54, 49, 44])
  })
  it('measures against A440 when the detector already listened detuned', () => {
    const cal = new TuningCalibration(14)
    cal.add(open.map((midi) => ({ midi, level: 1, cents: 0 })))
    expect(cal.estimate()!.tuning.cents).toBe(14)
  })
})
