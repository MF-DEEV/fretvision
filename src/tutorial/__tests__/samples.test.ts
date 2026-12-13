import { describe, expect, it } from 'vitest'
import { CROSS_MS } from '../../vision/drawOverlay'
import { beatSample, LEGEND_SAMPLES, TOUR_SAMPLES } from '../samples'

describe('drawn examples', () => {
  it('the next ring closes, then its note becomes the one to play', () => {
    const s = TOUR_SAMPLES.next
    const early = s.frame(400)
    expect(early.notes.next).toEqual([{ string: 2, fret: 3, finger: 3 }])
    expect(early.notes.progress).toBeCloseTo(0.25)
    const late = s.frame(s.duration)
    expect(late.notes.now).toEqual([{ string: 2, fret: 3, finger: 3 }])
    expect(late.appearedAt).toBeLessThan(s.duration)
    expect(s.still?.notes.next).toHaveLength(1)
  })

  it('the verdicts appear after the pluck, the cross stays only CROSS_MS', () => {
    const s = TOUR_SAMPLES.verdict
    expect(s.frame(100).checks).toBeNull()
    const end = s.frame(s.duration)
    expect(end.checks?.map((c) => c.verdict)).toEqual([
      'correct',
      'wrong-place',
    ])
    // drawNotes drops the cross after CROSS_MS: the resting picture is past it
    const since = end.checks?.[1].since ?? 0
    expect(end.now - since).toBeGreaterThan(CROSS_MS)
    // the still picture (reduced motion) keeps the cross, after the shake and pulse
    const still = s.still!
    const age = still.now - (still.checks?.[1].since ?? 0)
    expect(age).toBeGreaterThan(320)
    expect(age).toBeLessThan(CROSS_MS)
  })

  it('the legend cross is drawn inside its short window', () => {
    const f = LEGEND_SAMPLES.wrong.frame(0)
    expect(f.now - (f.checks?.[0].since ?? 0)).toBeLessThan(CROSS_MS)
  })

  it('the outline is missing first, then flashes and stays quiet', () => {
    const s = TOUR_SAMPLES.frame
    expect(s.frame(0).neck).toBe(0)
    expect(s.frame(500).neck).toBeCloseTo(1)
    expect(s.frame(s.duration).neck).toBeCloseTo(0.5)
  })

  it('the legend shows one settled mark per row', () => {
    expect(LEGEND_SAMPLES.wrong.frame(0).checks?.[0].verdict).toBe(
      'wrong-place',
    )
    expect(LEGEND_SAMPLES.dim.frame(0).alpha).toBe(0.2)
    expect(LEGEND_SAMPLES.open.frame(0).notes.now[0].fret).toBe(0)
  })

  it("the song's first beat shows up to the fret after its highest note", () => {
    const now = [
      { string: 1, fret: 7, finger: 1 },
      { string: 6, fret: 0, finger: 0 },
    ]
    expect(beatSample(now, []).lastFret).toBe(8)
    expect(beatSample([], []).lastFret).toBe(3)
    expect(beatSample([{ string: 1, fret: 12, finger: 4 }], []).lastFret).toBe(
      12,
    )
  })
})
