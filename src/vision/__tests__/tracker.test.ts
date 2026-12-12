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
import {
  CONFIRM_FRAMES,
  CONFIRM_MS,
  FretTracker,
  MAX_MISSES,
  acceptUpdate,
} from '../tracker'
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

// every search step runs a full acquisition (5 starts) on the CPU
const SLOW = 30_000

describe('FretTracker without the nut', () => {
  const covered = scene(true) // a finger over the nut: no confirmation of the frets
  const slid = mul(H_TRUE, fretShift(1))
  // a clock that moves by an even share of CONFIRM_MS per step, so both limits meet
  const clock = () => {
    let t = 0
    return () => (t += CONFIRM_MS / (CONFIRM_FRAMES - 1))
  }

  it(
    'locks only after CONFIRM_FRAMES acquisitions agree on the frets',
    async () => {
      let calls = 0
      const detect = roughGuess(H_TRUE)
      const t = new FretTracker(
        async () => {
          calls++
          return detect()
        },
        1,
        clock(),
      )
      for (let i = 1; i < CONFIRM_FRAMES; i++)
        expect((await t.step(covered)).phase).toBe('searching')
      const r = await t.step(covered)
      expect(r.phase).toBe('locked')
      expect(r.nut).toBe('missing')
      expect(err(r.points, H_TRUE)).toBeLessThan(0.5)
      expect(calls).toBe(CONFIRM_FRAMES)
    },
    SLOW,
  )

  it(
    'starts over when two acquisitions disagree on the frets',
    async () => {
      let i = 0
      const guesses = [roughGuess(H_TRUE), roughGuess(slid)]
      const t = new FretTracker(async () => guesses[i++ % 2](), 1, clock())
      for (let k = 0; k < 2 * CONFIRM_FRAMES; k++)
        expect((await t.step(covered)).phase).toBe('searching')
      expect(t.locked).toBe(false)
      // each guess alone does snap (one fret off for the slid one), so it was the
      // disagreement that kept the tracker searching
      const alone = new FretTracker(roughGuess(slid), 1, clock())
      let r = await alone.step(covered)
      for (let k = 1; k < CONFIRM_FRAMES; k++) r = await alone.step(covered)
      expect(r.phase).toBe('locked')
      expect(err(r.points, slid)).toBeLessThan(5)
      expect(err(r.points, H_TRUE)).toBeGreaterThan(10)
    },
    SLOW,
  )

  it(
    'needs the agreeing acquisitions in a row',
    async () => {
      const t = new FretTracker(roughGuess(H_TRUE), 1, clock())
      for (let k = 1; k < CONFIRM_FRAMES; k++) await t.step(covered)
      expect((await t.step(blank)).phase).toBe('searching') // nothing to snap to
      for (let k = 1; k < CONFIRM_FRAMES; k++)
        expect((await t.step(covered)).phase).toBe('searching')
      expect((await t.step(covered)).phase).toBe('locked')
    },
    SLOW,
  )

  it(
    'also waits CONFIRM_MS when the frames come fast',
    async () => {
      let t = 0
      const tracker = new FretTracker(roughGuess(H_TRUE), 1, () => (t += 10))
      for (let k = 0; k < CONFIRM_FRAMES; k++)
        expect((await tracker.step(covered)).phase).toBe('searching')
      t += CONFIRM_MS
      expect((await tracker.step(covered)).phase).toBe('locked')
    },
    SLOW,
  )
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
