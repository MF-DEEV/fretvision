// Where strings and notes sit on the neck, in template millimetres and camera pixels
import {
  CLASSICAL,
  fretDistance,
  neckWidthAt,
  project,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'
import { mul } from './refine'

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const X12 = fx(12)

// Where each string is seen across the neck, template mm (bass edge -26 at the nut, -31
// at the 12th fret), at the nut and at the 12th fret, strings 1 (high E) .. 6 (low E).
// Measured on 966 labelled frames from all six clips: ridge lines fitted in the rectified
// neck (3 px/mm) with each frame's own shift taken out (ml data, Dec 2026). The strings
// look 1-2 mm nearer the bass edge than an even spread inside the board, more towards the
// body: they sit 1-4 mm above the board and the camera looks from the treble side.
export const STRING_Y_MM: readonly (readonly [number, number])[] = [
  [20.29, 23.61],
  [12.15, 13.46],
  [4.06, 3.64],
  [-5.25, -6.99],
  [-14.14, -17.68],
  [-22.62, -28.2],
]

// A string is a straight line, so this also holds past the 12th fret and behind the nut
export function stringY(stringNo: number, xMm: number): number {
  const [nut, f12] = STRING_Y_MM[stringNo - 1]
  return nut + ((f12 - nut) * xMm) / X12
}

// Fraction across the neck from the bass edge (0) to the treble edge (1)
export function stringFraction(stringNo: number, xMm: number): number {
  const half = neckWidthAt(Math.max(0, xMm), CLASSICAL) / 2
  return (stringY(stringNo, xMm) + half) / (2 * half)
}

export const stringPointMm = (stringNo: number, xMm: number): Vec2 => [
  xMm,
  stringY(stringNo, xMm),
]

// Continuous string coordinate: 1 on the high E line, 6 on the low E line, linear
// between neighbouring lines and past the outer ones (board edges ~0.3 and ~6.3)
export function stringCoordMm([x, y]: Vec2): number {
  let prev = stringY(1, x)
  const next = stringY(2, x)
  if (y >= prev) return 1 - (y - prev) / (prev - next)
  for (let s = 2; s <= 6; s++) {
    const cur = stringY(s, x)
    if (y >= cur) return s - 1 + (prev - y) / (prev - cur)
    if (s === 6) return 6 + (cur - y) / (prev - cur)
    prev = cur
  }
  return 6
}

// Live correction for one view: the strings sit a + b * x mm further towards the treble
// edge than STRING_Y_MM (the camera angle and the edge fit change from view to view)
export type StringShift = { a: number; b: number }

// The template map with the shift folded in, for everything placed on the strings (note
// dots, fingertips): x (frets) stays, y moves by a + b x
export function stringFrame(
  h: Homography,
  shift?: StringShift | null,
): Homography {
  return shift ? mul(h, [1, 0, 0, shift.b, 1, shift.a, 0, 0, 1]) : h
}

// Fingertip spot just behind the fret wire; open strings get a mark on the string just
// past the nut, on the board, where a chord chart puts its "o"
export const OPEN_X = 4
export const pressX = (fret: number) =>
  fret === 0 ? OPEN_X : fx(fret) - 0.3 * (fx(fret) - fx(fret - 1))

export const notePoint = (
  h: Homography,
  stringNo: number,
  fret: number,
): Vec2 => project(h, stringPointMm(stringNo, pressX(fret)))

// Mean distance between neighbouring strings at a note's spot, in camera pixels
export function stringGap(h: Homography, fret: number): number {
  const x = pressX(fret)
  const a = project(h, stringPointMm(1, x))
  const b = project(h, stringPointMm(6, x))
  return Math.hypot(a[0] - b[0], a[1] - b[1]) / 5
}

// Note dot radius in camera pixels: 0.4 of the gap to the nearest neighbouring string,
// so dots on neighbouring strings never touch; at least 9 px for a legible finger
// number, but never above 0.45 of that gap. The low E runs only ~3 mm inside the bass
// edge, so its dot shrinks to stay on the board, though not below 0.34 of the mean gap
// (it then reaches at most ~0.7 mm past the fitted edge, which on the clips sits ~0.4 mm
// inside the real one); the open-string mark is a bit smaller
export function dotRadius(h: Homography, stringNo: number, fret: number) {
  const x = pressX(fret)
  const at = project(h, stringPointMm(stringNo, x))
  let gap = Infinity
  for (const s of [stringNo - 1, stringNo + 1])
    if (s >= 1 && s <= 6)
      gap = Math.min(gap, dist(at, project(h, stringPointMm(s, x))))
  const half = neckWidthAt(Math.max(0, x), CLASSICAL) / 2
  const room = dist(at, project(h, [x, stringNo <= 3 ? half : -half]))
  const r = Math.min(Math.max(0.4 * gap, 9), 0.45 * gap)
  const floor = 0.34 * stringGap(h, fret)
  return Math.min(r, Math.max(floor, room)) * (fret === 0 ? 0.85 : 1)
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])
