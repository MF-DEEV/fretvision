import { describe, expect, it } from 'vitest'
import { SPAN, fingerBeats, handPositions } from '../fingering'
import { songFromAlphaTex } from '../importScore'
import { beatAt } from '../score'
import romanzaTex from '../../../songs/public/romanza.alphatex?raw'

const romanza = songFromAlphaTex(romanzaTex)

describe('songFromAlphaTex', () => {
  it('reads bars, beats and triplet timing', () => {
    expect(romanza.title).toBe('Romanza (intro)')
    expect(romanza.tempo).toBe(80)
    expect(romanza.bars).toBe(8)
    expect(romanza.beats).toHaveLength(72)
    // triplet eighths at 80 BPM: a quarter is 750 ms, so each note 250 ms
    expect(romanza.beats[1].startMs).toBeCloseTo(250, 6)
    expect(romanza.beats[0].durationMs).toBeCloseTo(250, 6)
    expect(romanza.lengthMs).toBeCloseTo(8 * 2250, 6)
  })
  it('numbers strings like a guitarist (1 = high E)', () => {
    expect(romanza.beats[0].notes).toEqual([
      { string: 1, fret: 7 },
      { string: 6, fret: 0 },
    ])
    const s = songFromAlphaTex('\\tempo 120\n.\n:8 (0.5 2.3) 1.2 |')
    expect(s.beats[0].notes).toEqual([
      { string: 3, fret: 2 },
      { string: 5, fret: 0 },
    ])
    expect(s.beats[1].notes).toEqual([{ string: 2, fret: 1 }])
  })
})

describe('beatAt', () => {
  it('finds the beat playing at a time', () => {
    expect(beatAt(romanza, 0)).toBe(0)
    expect(beatAt(romanza, 260)).toBe(1)
    expect(beatAt(romanza, 2250)).toBe(9)
    expect(beatAt(romanza, -1)).toBe(-1)
    expect(beatAt(romanza, romanza.lengthMs)).toBe(-1)
  })
})

describe('fingering', () => {
  const fingered = fingerBeats(romanza.beats)
  const pos = handPositions(romanza.beats)
  it('gives open strings no finger and fretted notes fingers 1-4 inside the hand span', () => {
    fingered.forEach((notes, i) =>
      notes.forEach((n) => {
        if (n.fret === 0) expect(n.finger).toBe(0)
        else {
          expect(n.finger).toBeGreaterThanOrEqual(1)
          expect(n.finger).toBeLessThanOrEqual(SPAN)
          expect(n.fret).toBeGreaterThanOrEqual(pos[i])
          expect(n.fret).toBeLessThanOrEqual(pos[i] + SPAN - 1)
          expect(n.finger).toBe(n.fret - pos[i] + 1)
        }
      }),
    )
  })
  it('keeps the hand still while the notes fit and shifts rarely', () => {
    const shifts = pos.filter((p, i) => i > 0 && p !== pos[i - 1]).length
    expect(shifts).toBeLessThanOrEqual(8)
    // bar 1 repeats the 7th fret: no shift inside it
    expect(new Set(pos.slice(0, 9)).size).toBe(1)
  })
})
