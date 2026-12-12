import { describe, expect, it } from 'vitest'
import {
  CLASSICAL,
  KEYPOINTS,
  canFit,
  fitHomography,
  fitNeck,
  fretDistance,
  kpIndex,
  project,
  templatePoint,
  type Homography,
  type Pin,
  type Vec2,
} from '../fretboard'

// A perspective view of the neck, roughly like the iPhone clips
const H_TRUE: Homography = [
  1.9, -0.6, 1450, -0.35, -1.7, 330, -0.00028, 0.0001, 1,
]

const truth = (id: number) => project(H_TRUE, templatePoint(id))
const pin = (id: number): Pin => {
  const [x, y] = truth(id)
  return { id, x, y }
}

describe('template', () => {
  it('puts the 12th fret at half the scale', () => {
    expect(fretDistance(12, 650)).toBeCloseTo(325)
    expect(fretDistance(0, 650)).toBe(0)
  })
  it('tapers from nut width to 12th fret width', () => {
    const [, nutBass] = templatePoint(kpIndex(0, 0))
    const [, nutTreble] = templatePoint(kpIndex(0, 1))
    const [, f12Treble] = templatePoint(kpIndex(12, 1))
    expect(nutTreble - nutBass).toBeCloseTo(CLASSICAL.nutWidthMm)
    expect(f12Treble * 2).toBeCloseTo(CLASSICAL.fret12WidthMm)
  })
  it('has 26 keypoints', () => {
    expect(KEYPOINTS).toBe(26)
  })
})

describe('fitHomography', () => {
  it('recovers a known homography from 4 points', () => {
    const ids = [0, 1, 24, 25]
    const src = ids.map((id) => templatePoint(id))
    const dst = ids.map(truth)
    const h = fitHomography(src, dst)!
    for (let id = 0; id < KEYPOINTS; id++) {
      const [x, y] = project(h, templatePoint(id))
      const [tx, ty] = truth(id)
      expect(Math.hypot(x - tx, y - ty)).toBeLessThan(1e-6)
    }
  })
  it('rejects too few or mismatched points', () => {
    const p: Vec2[] = [
      [0, 0],
      [1, 0],
      [0, 1],
    ]
    expect(fitHomography(p, p)).toBeNull()
    expect(fitHomography([...p, [1, 1]], p)).toBeNull()
  })
  it('rejects collinear points', () => {
    const line: Vec2[] = [0, 1, 2, 3].map((i): Vec2 => [i, 2 * i])
    expect(fitHomography(line, line)).toBeNull()
  })
})

describe('fitNeck', () => {
  it('needs two pins on each edge', () => {
    expect(canFit([pin(0), pin(2), pin(4), pin(1)])).toBe(false)
    expect(canFit([pin(0), pin(2), pin(1), pin(3)])).toBe(true)
    expect(fitNeck([pin(0), pin(2), pin(4), pin(6), pin(1)])).toBeNull()
  })
  it('places every fret from nut and 12th fret pins', () => {
    const fit = fitNeck([pin(0), pin(1), pin(24), pin(25)])!
    expect(fit.rmsError).toBeLessThan(1e-6)
    fit.points.forEach(([x, y], id) => {
      const [tx, ty] = truth(id)
      expect(Math.hypot(x - tx, y - ty)).toBeLessThan(1e-6)
    })
  })
  it('keeps pins exactly and reports their misfit', () => {
    const moved = { ...pin(13), x: pin(13).x + 8 }
    const fit = fitNeck([pin(0), pin(1), pin(24), pin(25), moved])!
    expect(fit.points[13]).toEqual([moved.x, moved.y])
    expect(fit.rmsError).toBeGreaterThan(0.5)
  })
  it('works from any frets, e.g. when the nut is out of frame', () => {
    const fit = fitNeck([pin(6), pin(7), pin(20), pin(21)])!
    const [x, y] = fit.points[0]
    const [tx, ty] = truth(0)
    expect(Math.hypot(x - tx, y - ty)).toBeLessThan(1e-6)
  })
})
