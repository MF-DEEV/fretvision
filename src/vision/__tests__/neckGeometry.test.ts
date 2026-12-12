import { describe, expect, it } from 'vitest'
import {
  CLASSICAL,
  fretDistance,
  neckWidthAt,
  project,
  type Homography,
} from '../../geometry/fretboard'
import {
  OPEN_X,
  STRING_Y_MM,
  dotRadius,
  notePoint,
  pressX,
  stringCoordMm,
  stringFraction,
  stringFrame,
  stringGap,
  stringPointMm,
  stringY,
} from '../neckGeometry'
import { H_TRUE } from './synthetic'

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const half = (x: number) => neckWidthAt(Math.max(0, x), CLASSICAL) / 2
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
// camera pixels per template mm at full resolution (the synthetic pose is half size)
const FULL: Homography = H_TRUE.map((v, i) => (i < 6 ? 2 * v : v))

describe('string model', () => {
  it('orders strings from low E at the bass edge to high E at the treble edge', () => {
    for (let x = -5; x <= fx(15); x += 5) {
      const ys = [6, 5, 4, 3, 2, 1].map((s) => stringY(s, x))
      ys.slice(1).forEach((y, i) => expect(y - ys[i]).toBeGreaterThan(7))
    }
  })
  it('keeps every string inside the board, the low E 2.5 mm or more from its edge', () => {
    for (let x = 0; x <= fx(12); x += 2) {
      for (let s = 1; s <= 6; s++) {
        expect(Math.abs(stringY(s, x))).toBeLessThan(half(x) - 2.5)
        const f = stringFraction(s, x)
        expect(f).toBeGreaterThan(0)
        expect(f).toBeLessThan(1)
      }
    }
  })
  it('matches the measured table at the nut and the 12th fret', () => {
    STRING_Y_MM.forEach(([nut, f12], i) => {
      expect(stringY(i + 1, 0)).toBeCloseTo(nut, 9)
      expect(stringY(i + 1, fx(12))).toBeCloseTo(f12, 9)
    })
    // a classical spread: ~43 mm E to E at the nut, ~52 mm at the 12th fret
    expect(stringY(1, 0) - stringY(6, 0)).toBeCloseTo(42.95, 1)
    expect(stringY(1, fx(12)) - stringY(6, fx(12))).toBeCloseTo(51.8, 1)
  })
  it('inverts to a continuous string coordinate, monotonic across the neck', () => {
    for (const x of [-3, 5, 80, 200, 320, 380]) {
      for (let s = 1; s <= 6; s++)
        expect(stringCoordMm(stringPointMm(s, x))).toBeCloseTo(s, 9)
      let prev = -Infinity
      for (let y = 40; y >= -40; y -= 0.5) {
        const c = stringCoordMm([x, y])
        expect(c).toBeGreaterThan(prev)
        prev = c
      }
    }
    // the board edges sit about a third of a gap outside the outer strings
    const x = pressX(5)
    expect(stringCoordMm([x, half(x)])).toBeGreaterThan(0)
    expect(stringCoordMm([x, half(x)])).toBeLessThan(0.5)
    expect(stringCoordMm([x, -half(x)])).toBeGreaterThan(6.2)
    expect(stringCoordMm([x, -half(x)])).toBeLessThan(6.6)
  })
})

describe('note spots', () => {
  it('puts the fingertip just behind the fret wire', () => {
    for (let f = 1; f <= 12; f++) {
      expect(pressX(f)).toBeLessThan(fx(f))
      expect(pressX(f)).toBeGreaterThan(fx(f - 1))
    }
  })
  it('marks an open string on the board just past the nut, clear of a 1st-fret dot', () => {
    expect(pressX(0)).toBe(OPEN_X)
    expect(OPEN_X).toBeGreaterThan(0)
    for (let s = 1; s <= 6; s++) {
      const open = notePoint(FULL, s, 0)
      const r0 = dotRadius(FULL, s, 0)
      const nut = project(FULL, stringPointMm(s, 0))
      // the ring may touch the nut line, never reach over it onto the headstock
      expect(dist(open, nut)).toBeGreaterThan(0.9 * r0)
      expect(dist(open, notePoint(FULL, s, 1))).toBeGreaterThan(
        r0 + dotRadius(FULL, s, 1),
      )
    }
  })
  it('projects through the homography', () => {
    expect(notePoint(ID, 3, 5)).toEqual(stringPointMm(3, pressX(5)))
  })
})

describe('string frame (live correction)', () => {
  it('moves points across the neck by a + b x and leaves the frets alone', () => {
    const shift = { a: -1.2, b: 0.004 }
    for (const [x, y] of [
      [0, 0],
      [100, -20],
      [300, 25],
    ]) {
      const p = project(stringFrame(ID, shift), [x, y])
      expect(p[0]).toBeCloseTo(x, 9)
      expect(p[1]).toBeCloseTo(y + shift.a + shift.b * x, 9)
    }
    expect(stringFrame(H_TRUE, null)).toBe(H_TRUE)
  })
  it('agrees with the plain homography when composed with a camera', () => {
    const shift = { a: 0.8, b: -0.003 }
    const x = pressX(7)
    const want = project(H_TRUE, [x, stringY(2, x) + shift.a + shift.b * x])
    const got = notePoint(stringFrame(H_TRUE, shift), 2, 7)
    expect(dist(got, want)).toBeLessThan(1e-9)
  })
})

describe('dot size', () => {
  for (const [name, h] of [
    ['half-size frame', H_TRUE],
    ['full-size frame', FULL],
  ] as const) {
    it(`never lets dots on neighbouring strings touch (${name})`, () => {
      for (let f = 0; f <= 12; f++)
        for (let s = 1; s < 6; s++) {
          const a = notePoint(h, s, f)
          const b = notePoint(h, s + 1, f)
          const ra = dotRadius(h, s, f)
          const rb = dotRadius(h, s + 1, f)
          // outline included (drawn up to 7% outside the radius)
          expect(dist(a, b)).toBeGreaterThan(1.07 * (ra + rb))
          expect(ra).toBeLessThanOrEqual(0.45 * dist(a, b) + 1e-9)
        }
    })
    it(`keeps the outer strings' dots on the board (${name})`, () => {
      for (let f = 1; f <= 12; f++) {
        const x = pressX(f)
        const gap = stringGap(h, f)
        // the high E has room to spare, the low E may reach 0.08 gap over the fitted edge
        for (const [s, edgeY, over] of [
          [1, half(x), 0],
          [6, -half(x), 0.08 * gap],
        ]) {
          const room = dist(notePoint(h, s, f), project(h, [x, edgeY]))
          expect(dotRadius(h, s, f)).toBeLessThanOrEqual(room + over + 1e-9)
        }
        // and never shrinks to a speck next to the others
        expect(dotRadius(h, 6, f)).toBeGreaterThan(0.75 * dotRadius(h, 5, f))
      }
    })
  }
  it('stays legible (9 px) when the neck is big enough to allow it', () => {
    for (let f = 1; f <= 12; f++)
      if (0.45 * 0.94 * stringGap(FULL, f) >= 9)
        for (let s = 2; s <= 5; s++)
          expect(dotRadius(FULL, s, f)).toBeGreaterThanOrEqual(9 - 1e-9)
  })
})
