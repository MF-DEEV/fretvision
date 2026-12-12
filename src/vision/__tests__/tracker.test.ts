import { describe, expect, it } from 'vitest'
import { project, type Homography, type Vec2 } from '../../geometry/fretboard'
import { OneEuro } from '../oneEuro'
import {
  CH,
  CW,
  TEMPLATE,
  fretShift,
  mul,
  projectAll,
  refine,
  type Warp,
} from '../refine'
import { FretTracker, MAX_MISSES, acceptUpdate } from '../tracker'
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
const err = (pts: Vec2[] | null, h: Homography) => {
  const t = projectAll(h)
  return Math.max(
    ...pts!.map((p, i) => Math.hypot(p[0] - t[i][0], p[1] - t[i][1])),
  )
}
const roughGuess = (h: Homography) => async () =>
  TEMPLATE.map((p, i): Vec2 => {
    const [x, y] = project(h, p)
    return [x + 6 * Math.sin(i), y - 5 * Math.cos(i * 1.3)]
  })
const blank: Warp = () => ({
  gray: new Float32Array(CW * CH),
  rgb: new Uint8Array(CW * CH * 3),
  valid: new Uint8Array(CW * CH).fill(1),
})

describe('FretTracker', () => {
  it('locks from a rough network guess, then follows the neck without the network', async () => {
    let calls = 0
    const detect = roughGuess(H_TRUE)
    const t = new FretTracker(async () => {
      calls++
      return detect()
    })
    const first = await t.step(scene(false, H_TRUE))
    expect(first.phase).toBe('locked')
    expect(err(first.points, H_TRUE)).toBeLessThan(0.5)
    const moved = mul(shift(3, -2), H_TRUE)
    const second = await t.step(scene(false, moved))
    expect(second.phase).toBe('locked')
    expect(err(second.points, moved)).toBeLessThan(0.5)
    expect(calls).toBe(1)
  })

  it('keeps searching while the network sees nothing', async () => {
    const t = new FretTracker(async () => null)
    expect((await t.step(scene())).phase).toBe('searching')
    expect(t.locked).toBe(false)
  })

  it('shows the last pose as unsure, then gives up and searches again', async () => {
    const t = new FretTracker(roughGuess(H_TRUE))
    await t.step(scene())
    for (let i = 0; i < MAX_MISSES; i++)
      expect((await t.step(blank)).phase).toBe('unsure')
    expect((await t.step(blank)).phase).toBe('searching')
    expect(t.locked).toBe(false)
  })
})

describe('acceptUpdate', () => {
  const warp = scene()
  it('rejects an unconfirmed slide by one fret and accepts a confirmed one', () => {
    const slid = refine(warp, mul(H_TRUE, fretShift(1)))
    expect(slid.ok).toBe(true)
    expect(acceptUpdate(H_TRUE, { ...slid, nut: 'missing' })).toBe(false)
    expect(acceptUpdate(H_TRUE, { ...slid, nut: 'ok' })).toBe(true)
  })
  it('accepts a small correction without the nut', () => {
    const r = refine(warp, mul(shift(2, 1), H_TRUE))
    expect(
      acceptUpdate(mul(shift(2, 1), H_TRUE), { ...r, nut: 'missing' }),
    ).toBe(true)
  })
})

describe('OneEuro', () => {
  const o = { minCutoff: 1, beta: 0.05, dCutoff: 1 }
  it('passes a constant through and reduces jitter', () => {
    const f = new OneEuro(o)
    let maxDev = 0
    for (let i = 0; i < 120; i++) {
      const v = f.filter(100 + (i % 2 ? 1 : -1), i / 30)
      if (i > 30) maxDev = Math.max(maxDev, Math.abs(v - 100))
    }
    expect(maxDev).toBeLessThan(0.6)
  })
  it('catches up with a jump', () => {
    const f = new OneEuro(o)
    for (let i = 0; i < 30; i++) f.filter(0, i / 30)
    let v = 0
    for (let i = 30; i < 60; i++) v = f.filter(100, i / 30)
    expect(v).toBeGreaterThan(95)
  })
})
