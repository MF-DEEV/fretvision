import { describe, expect, it } from 'vitest'
import { type Homography } from '../../geometry/fretboard'
import { ALIGN_MM, coarseShift } from '../align'
import { CH, CW, mul, projectAll } from '../refine'
import { H_TRUE, scene } from './synthetic'

const shift = (dx: number, dy: number): Homography => [
  1,
  0,
  dx,
  0,
  1,
  dy,
  0,
  0,
  1,
]
const err = (a: Homography, b: Homography) => {
  const p = projectAll(a)
  const q = projectAll(b)
  return Math.max(
    ...p.map((x, i) => Math.hypot(x[0] - q[i][0], x[1] - q[i][1])),
  )
}

describe('coarseShift', () => {
  const prev = scene(false, H_TRUE)(H_TRUE) // the last good view

  it('finds how far the neck moved, along it and across it', () => {
    for (const [dx, dy] of [
      [-14, 4],
      [4, 12],
      [-8, -9],
    ]) {
      const moved = mul(shift(dx, dy), H_TRUE)
      const m = coarseShift(prev, scene(false, moved)(H_TRUE))
      expect(m).not.toBeNull()
      // close enough for refine to finish (it catches a few px)
      expect(err(mul(H_TRUE, m!.a), moved)).toBeLessThan(2.5)
    }
  })

  it('finds nothing when the view shows no neck', () => {
    const empty = {
      gray: new Float32Array(CW * CH).fill(40),
      rgb: new Uint8Array(CW * CH * 3),
      valid: new Uint8Array(CW * CH).fill(1),
    }
    expect(coarseShift(prev, empty)).toBeNull()
  })

  it('does not reach past ALIGN_MM', () => {
    // about 1.1 px per mm: a move across the neck well past the limit
    const far = mul(shift(8, 1.6 * ALIGN_MM), H_TRUE)
    const m = coarseShift(prev, scene(false, far)(H_TRUE))
    if (m) expect(err(mul(H_TRUE, m.a), far)).toBeGreaterThan(5)
  })
})
