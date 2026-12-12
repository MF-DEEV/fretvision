import { describe, expect, it } from 'vitest'
import {
  CLASSICAL,
  fretDistance,
  type Homography,
} from '../../geometry/fretboard'
import type { Fingered } from '../../song/fingering'
import {
  BADGE_CSS,
  CLEAR_CSS,
  DOT_CSS,
  NEXT_CSS,
  OPEN_CSS,
  READABLE_CSS,
  cameraPxPerCss,
  layoutNotes,
  type Mark,
} from '../dotLayout'
import { notePoint, stringCoordMm } from '../neckGeometry'
import { inv } from '../refine'
import { project } from '../../geometry/fretboard'
import { H_TRUE } from './synthetic'

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
// a 1920 px camera frame (the synthetic pose is half size)
const H: Homography = H_TRUE.map((v, i) => (i < 6 ? 2 * v : v))
// shown 1300 CSS px wide: 1.48 camera px per CSS px, string gap ~14 CSS px
const CSS = 1920 / 1300
const note = (string: number, fret: number, finger: number): Fingered => ({
  string,
  fret,
  finger,
})
const d = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y)
// no two marks (outline included) may touch
function apart(marks: Mark[]) {
  for (let i = 0; i < marks.length; i++)
    for (let j = i + 1; j < marks.length; j++)
      expect(d(marks[i], marks[j])).toBeGreaterThanOrEqual(
        1.1 * (marks[i].r + marks[j].r) + CLEAR_CSS * CSS - 1e-6,
      )
}

describe('cameraPxPerCss', () => {
  const ctx = (c: object, a = 1) =>
    ({
      canvas: c,
      getTransform: () => ({ a, b: 0 }),
    }) as unknown as CanvasRenderingContext2D
  it('reads how the camera frame is scaled into the video box', () => {
    const box = {
      clientWidth: 880,
      clientHeight: 495,
      width: 1280,
      height: 720,
    }
    expect(cameraPxPerCss(ctx(box))).toBeCloseTo(1280 / 880, 9)
    // a backing store at twice the camera resolution changes nothing
    const hi = { ...box, width: 2560, height: 1440 }
    expect(cameraPxPerCss(ctx(hi, 2))).toBeCloseTo(1280 / 880, 9)
    // a tall box letterboxes the frame: the width decides (object-fit: contain)
    expect(cameraPxPerCss(ctx({ ...box, clientHeight: 900 }))).toBeCloseTo(
      1280 / 880,
      9,
    )
    // a wide box pillarboxes it: the height decides
    expect(cameraPxPerCss(ctx({ ...box, clientWidth: 1600 }))).toBeCloseTo(
      720 / 495,
      9,
    )
  })
  it('falls back to 1 without a laid-out canvas', () => {
    expect(cameraPxPerCss({} as CanvasRenderingContext2D)).toBe(1)
    expect(
      cameraPxPerCss(
        ctx({ clientWidth: 0, clientHeight: 0, width: 10, height: 10 }),
      ),
    ).toBe(1)
  })
})

describe('layoutNotes', () => {
  it('gives a lone note a readable dot on its exact spot, bigger than the string gap', () => {
    const [m] = layoutNotes(H, { now: [note(1, 7, 1)], next: [] }, CSS).now
    const [x, y] = notePoint(H, 1, 7)
    expect(d(m, { x, y })).toBeLessThan(1e-9)
    expect(m.r).toBeCloseTo(DOT_CSS * CSS, 9)
    expect(m.r).toBeGreaterThan(0.5 * m.gap)
    expect(m.badge).toBeNull()
  })
  it('never lets a lone dot cover more than a few strings on a small screen', () => {
    const [m] = layoutNotes(H, { now: [note(3, 5, 2)], next: [] }, 6).now
    expect(m.r).toBeLessThanOrEqual(1.6 * m.gap + 1e-9)
  })
  it('keeps neighbouring chord notes apart, centres exact, numbers in badges', () => {
    const chord = [note(4, 2, 2), note(3, 2, 3), note(2, 2, 4)] // A major
    const lay = layoutNotes(H, { now: chord, next: [] }, CSS)
    apart(lay.now)
    chord.forEach((n, i) => {
      const [x, y] = notePoint(H, n.string, n.fret)
      expect(d(lay.now[i], { x, y })).toBeLessThan(1e-9)
    })
    const badges = lay.now.map((m) => m.badge)
    for (const [i, b] of badges.entries()) {
      if (lay.now[i].r >= READABLE_CSS * CSS) continue
      expect(b).not.toBeNull()
      expect(b!.r).toBeCloseTo(BADGE_CSS * CSS, 9)
      // a badge sits on no mark and on no other badge
      for (const m of lay.now)
        expect(d(b!, m)).toBeGreaterThanOrEqual(
          1.1 * (b!.r + m.r) + CLEAR_CSS * CSS - 1e-6,
        )
      for (const o of badges)
        if (o && o !== b)
          expect(d(b!, o)).toBeGreaterThanOrEqual(
            2.2 * b!.r + CLEAR_CSS * CSS - 1e-6,
          )
    }
  })
  it('slides an open-string ring along its string to clear the neighbouring one', () => {
    // Romanza: open B now, open G next
    const lay = layoutNotes(
      H,
      { now: [note(2, 0, 0)], next: [note(3, 0, 0)] },
      CSS,
    )
    apart([...lay.now, ...lay.next])
    expect(lay.now[0].r).toBeCloseTo(OPEN_CSS * CSS, 9)
    expect(lay.next[0].r).toBeCloseTo(NEXT_CSS * CSS, 9)
    const back = inv(H)!
    for (const [m, s] of [
      [lay.now[0], 2],
      [lay.next[0], 3],
    ] as const) {
      const mm = project(back, [m.x, m.y])
      expect(stringCoordMm(mm)).toBeCloseTo(s, 6) // on its string
      expect(mm[0]).toBeGreaterThan(0) // on the board, past the nut
      expect(mm[0]).toBeLessThan(fx(1)) // still in the first fret space
    }
  })
  it('puts the countdown ring of a repeated note around its dot', () => {
    const lay = layoutNotes(
      H,
      { now: [note(1, 7, 1)], next: [note(1, 7, 1)] },
      CSS,
    )
    expect(d(lay.next[0], lay.now[0])).toBe(0)
    expect(lay.next[0].r).toBeGreaterThan(1.15 * lay.now[0].r)
  })
  it('shrinks countdown rings before the notes to play now', () => {
    // neighbouring strings at the same fret on a tiny screen
    const lay = layoutNotes(
      H,
      { now: [note(4, 1, 1)], next: [note(3, 1, 2)] },
      4,
    )
    apart([...lay.now, ...lay.next])
    expect(lay.now[0].r).toBeGreaterThan(lay.next[0].r)
  })
  it('keeps the mark of a crowded open string inside its ring (no badge)', () => {
    // a phone-sized view: two open strings side by side cannot both fit at full size
    const lay = layoutNotes(
      H,
      { now: [note(4, 0, 0), note(3, 0, 0)], next: [] },
      6,
    )
    apart(lay.now)
    expect(lay.now.every((m) => m.badge === null)).toBe(true)
  })
})
