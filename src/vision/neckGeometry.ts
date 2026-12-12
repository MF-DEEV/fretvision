// Where strings and notes sit on the neck, in template millimetres and camera pixels
import {
  CLASSICAL,
  fretDistance,
  neckWidthAt,
  project,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'

// string inset from the board edge as a fraction of its width, nut -> 12th fret
export const STRING_INSET: [number, number] = [0.077, 0.097]
const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const X12 = fx(12)

// Fraction across the neck from the bass edge (0) to the treble edge (1)
export function stringFraction(stringNo: number, xMm: number): number {
  const t = Math.min(1, Math.max(0, xMm / X12))
  const inset = STRING_INSET[0] + (STRING_INSET[1] - STRING_INSET[0]) * t
  return inset + ((1 - 2 * inset) * (6 - stringNo)) / 5 // string 6 = low E, bass side
}

export function stringPointMm(stringNo: number, xMm: number): Vec2 {
  const half = neckWidthAt(Math.max(0, xMm), CLASSICAL) / 2
  return [xMm, -half + 2 * half * stringFraction(stringNo, xMm)]
}

// Fingertip spot: just behind the fret wire; open strings get a mark past the nut
export const pressX = (fret: number) =>
  fret === 0 ? -5 : fx(fret) - 0.3 * (fx(fret) - fx(fret - 1))

export const notePoint = (
  h: Homography,
  stringNo: number,
  fret: number,
): Vec2 => project(h, stringPointMm(stringNo, pressX(fret)))

// Distance between neighbouring strings at a fret, in camera pixels (dot size)
export function stringGap(h: Homography, fret: number): number {
  const x = pressX(Math.max(1, fret))
  const a = project(h, stringPointMm(3, x))
  const b = project(h, stringPointMm(4, x))
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
