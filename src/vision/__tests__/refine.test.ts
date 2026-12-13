import { describe, expect, it } from 'vitest'
import { project, type Homography } from '../../geometry/fretboard'
import {
  acquire,
  bestShift,
  fretShift,
  inv,
  lab,
  mul,
  nutScore,
  projectAll,
  ransacLine,
  refine,
} from '../refine'
import { H_TRUE, fx, scene } from './synthetic'

const err = (h: Homography) => {
  const a = projectAll(h)
  const b = projectAll(H_TRUE)
  return Math.max(
    ...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])),
  )
}

function perturb(
  h: Homography,
  dx: number,
  dy: number,
  deg: number,
  s: number,
) {
  const [cx, cy] = [600, 380]
  const a = (deg * Math.PI) / 180
  const r: Homography = [
    s * Math.cos(a),
    -s * Math.sin(a),
    0,
    s * Math.sin(a),
    s * Math.cos(a),
    0,
    0,
    0,
    1,
  ]
  const t1: Homography = [1, 0, -cx, 0, 1, -cy, 0, 0, 1]
  const t2: Homography = [1, 0, cx + dx, 0, 1, cy + dy, 0, 0, 1]
  return mul(t2, mul(r, mul(t1, h)))
}

describe('helpers', () => {
  it('fretShift maps fret n to n + k', () => {
    for (const k of [-1, 1, 2.5])
      for (let n = 0; n < 8; n++)
        expect(project(fretShift(k), [fx(n), 0])[0]).toBeCloseTo(fx(n + k), 9)
  })
  it('inv undoes a homography', () => {
    const id = mul(H_TRUE, inv(H_TRUE)!)
    ;[1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) =>
      expect(id[i] / id[8]).toBeCloseTo(v, 9),
    )
  })
  it('lab gives L 100 for white and positive b for cream', () => {
    expect(lab(255, 255, 255)[0]).toBeCloseTo(100, 1)
    const [, a, b] = lab(235, 215, 170)
    expect(b - a).toBeGreaterThan(14)
    const [, sa, sb] = lab(225, 165, 150)
    expect(sb - sa).toBeLessThan(14) // skin is not bone
  })
  it('ransacLine ignores outliers', () => {
    const a = Array.from({ length: 30 }, (_, i) => i)
    const b = a.map((x) => 2 + 0.5 * x)
    b[3] = 40
    b[17] = -20
    const fit = ransacLine(a, b, 0.5)!
    expect(fit.p).toBeCloseTo(2, 6)
    expect(fit.q).toBeCloseTo(0.5, 6)
    expect(fit.inliers.filter((x) => !x)).toHaveLength(2)
  })
})

describe('refine on a synthetic neck', () => {
  const warp = scene()
  it('snaps a rough estimate to the frets', () => {
    const start = perturb(H_TRUE, 4, -3, 0.8, 1.01)
    expect(err(start)).toBeGreaterThan(4)
    const r = refine(warp, start)
    expect(r.ok).toBe(true)
    expect(r.nut).toBe('ok')
    expect(r.wires).toBeGreaterThanOrEqual(10)
    expect(err(r.h)).toBeLessThan(0.5)
  })
  it('tells the true frets from a slide by the nut', () => {
    expect(nutScore(warp(H_TRUE))!).toBeGreaterThan(0.5)
    for (const k of [-1, 1])
      expect(nutScore(warp(mul(H_TRUE, fretShift(k))))!).toBeLessThan(0.2)
  })
  it('acquires from almost half a fret away', () => {
    const r = acquire(warp, mul(H_TRUE, fretShift(0.45)))
    expect(r.ok && r.nut === 'ok').toBe(true)
    expect(err(r.h)).toBeLessThan(0.5)
  })
})

describe('refine with a finger over the nut', () => {
  const warp = scene(true)
  it('does not take skin for bone and invents no slide', () => {
    expect(nutScore(warp(H_TRUE))!).toBeLessThan(0.5)
    expect(bestShift(warp, H_TRUE)).toBe(0)
  })
})

describe('refine with the bass edge hidden', () => {
  const warp = scene(false, H_TRUE, true)
  it('needs both edges unless told to keep a hidden one where the pose puts it', () => {
    const start = perturb(H_TRUE, 1, -1, 0.2, 1)
    expect(refine(warp, start, 2).ok).toBe(false)
    const r = refine(warp, start, 2, { oneEdge: true })
    expect(r.ok).toBe(true)
    // the hidden edge is not measured: it stays as far off as the start had it
    expect(err(r.h)).toBeLessThan(1.5)
  })
})
