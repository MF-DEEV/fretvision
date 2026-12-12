import { describe, expect, it } from 'vitest'
import type { NoteCheck } from '../../hand/fingerCheck'
import { mergeChecks, type SoundMarks, soundChecks } from '../noteMarks'

const now = [
  { string: 1, fret: 7, finger: 1 },
  { string: 6, fret: 0, finger: 0 },
]
const marks = (over: Partial<SoundMarks> = {}): SoundMarks => ({
  beat: 4,
  at: 1234,
  verdict: 'partial',
  notes: [
    { string: 1, fret: 7, heard: true },
    { string: 6, fret: 0, heard: false },
  ],
  ...over,
})

describe('soundChecks', () => {
  it('turns heard notes into checks and missed ones into crosses', () => {
    const c = soundChecks(marks(), 4, now)!
    expect(c.map((x) => [x.note.string, x.verdict, x.since])).toEqual([
      [1, 'correct', 1234],
      [6, 'wrong-place', 1234],
    ])
  })
  it('says nothing about another beat or before a pluck', () => {
    expect(soundChecks(marks(), 5, now)).toBeNull()
    expect(soundChecks(marks({ verdict: 'silence' }), 4, now)).toBeNull()
    expect(soundChecks(null, 4, now)).toBeNull()
  })
})

describe('mergeChecks', () => {
  const finger = (
    string: number,
    verdict: NoteCheck['verdict'],
  ): NoteCheck => ({
    note: now.find((n) => n.string === string)!,
    verdict,
    at: null,
    occupiedBy: null,
    since: 1,
  })
  it('keeps the sound verdict where there is one, the finger check elsewhere', () => {
    const sound = soundChecks(
      marks({ notes: [{ string: 1, fret: 7, heard: true }] }),
      4,
      now,
    )
    const merged = mergeChecks(sound, [
      finger(1, 'wrong-place'),
      finger(6, 'correct'),
    ])!
    expect(merged.map((c) => [c.note.string, c.verdict])).toEqual([
      [1, 'correct'],
      [6, 'correct'],
    ])
    expect(mergeChecks(null, [finger(6, 'missing')])).toHaveLength(1)
    expect(mergeChecks(sound, null)).toBe(sound)
  })
})
