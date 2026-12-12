import { describe, expect, it } from 'vitest'
import {
  KEYPOINTS,
  kpIndex,
  project,
  templatePoint,
  type Homography,
} from '../../geometry/fretboard'
import {
  fitPins,
  labelPoints,
  nextPlacement,
  pinName,
  pinsFromPoints,
  placementOrder,
  setPin,
} from '../editing'
import { needsReview } from '../types'

const H: Homography = [1.9, -0.6, 1450, -0.35, -1.7, 330, -0.00028, 0.0001, 1]
const truth = (id: number) => project(H, templatePoint(id))

describe('placement', () => {
  it('asks for nut and far fret, bass side first', () => {
    expect(placementOrder(0, 12)).toEqual([0, 1, 24, 25])
    expect(placementOrder(1, 9)).toEqual([2, 3, 18, 19])
  })
  it('walks through the order and stops once a fit is possible', () => {
    let pins = [] as { id: number; x: number; y: number }[]
    const seen: (number | null)[] = []
    for (let i = 0; i < 5; i++) {
      const id = nextPlacement(pins, 0, 12)
      seen.push(id)
      if (id === null) break
      pins = setPin(pins, { id, x: 0, y: 0 })
    }
    expect(seen).toEqual([0, 1, 24, 25, null])
  })
  it('setPin replaces a pin with the same id', () => {
    const pins = setPin([{ id: 3, x: 1, y: 1 }], { id: 3, x: 5, y: 6 })
    expect(pins).toEqual([{ id: 3, x: 5, y: 6 }])
  })
  it('names points in Polish', () => {
    expect(pinName(kpIndex(0, 0))).toBe('siodełko, gruba struna (E6)')
    expect(pinName(kpIndex(12, 1))).toBe('próg 12, cienka struna (E1)')
  })
})

describe('labelPoints', () => {
  it('marks points outside the frame as invisible', () => {
    const fit = fitPins(
      [0, 1, 24, 25].map((id) => ({ id, x: truth(id)[0], y: truth(id)[1] })),
    )!
    const pts = labelPoints(fit, 1920, 1080)
    expect(pts).toHaveLength(KEYPOINTS)
    pts.forEach(([x, y, v]) => {
      const inside = x >= 0 && y >= 0 && x < 1920 && y < 1080
      expect(v).toBe(inside ? 2 : 0)
    })
    expect(labelPoints(fit, 10, 10).every(([, , v]) => v === 0)).toBe(true)
    expect(labelPoints(null, 1920, 1080)).toEqual([])
  })
})

describe('pinsFromPoints', () => {
  it('reproduces a propagated label within its noise', () => {
    // small deterministic noise, like pins kept off a perfect homography
    const pts = Array.from(
      { length: KEYPOINTS },
      (_, id): [number, number, number] => {
        const [x, y] = truth(id)
        return [x + Math.sin(id * 1.7) * 1.2, y + Math.cos(id * 2.3) * 1.2, 2]
      },
    )
    const fit = fitPins(pinsFromPoints(pts))!
    const shift = Math.max(
      ...fit.points.map(([x, y], id) =>
        Math.hypot(x - pts[id][0], y - pts[id][1]),
      ),
    )
    expect(shift).toBeLessThan(2.5)
  })
  it('returns nothing for incomplete labels', () => {
    expect(pinsFromPoints([])).toEqual([])
  })
})

describe('needsReview', () => {
  const base = { status: 'labeled', reviewed: false } as const
  it('never flags manual, reviewed or non-labeled frames', () => {
    expect(needsReview(undefined)).toBe(false)
    expect(needsReview({ ...base, source: 'manual', quality: null })).toBe(
      false,
    )
    expect(
      needsReview({ ...base, source: 'auto', quality: null, reviewed: true }),
    ).toBe(false)
    expect(
      needsReview({
        status: 'empty',
        source: 'manual',
        quality: null,
        reviewed: false,
      }),
    ).toBe(false)
  })
  it('flags unsure automatic frames', () => {
    expect(needsReview({ ...base, source: 'auto', quality: null })).toBe(true)
    expect(needsReview({ ...base, source: 'propagated', quality: null })).toBe(
      true,
    )
  })
  it('uses the disagreement threshold only for propagated frames', () => {
    expect(needsReview({ ...base, source: 'propagated', quality: 9 })).toBe(
      true,
    )
    expect(needsReview({ ...base, source: 'propagated', quality: 3 })).toBe(
      false,
    )
    expect(needsReview({ ...base, source: 'auto', quality: 1.4 })).toBe(false)
  })
})
