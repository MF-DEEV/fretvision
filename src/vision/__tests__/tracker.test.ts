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
  CHECK_EVERY,
  CONFIRM_FRAMES,
  CONFIRM_MS,
  FretTracker,
  MAX_MISSES,
  SCALE_TOL,
  WIDTH_TOL,
  acceptUpdate,
  scaleChange,
  widthChange,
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
const SLOW = 120_000

describe('FretTracker in motion', () => {
  // frames 33 ms apart; the synthetic neck is about 1.1 px per mm, so refine alone
  // catches about 4 px across the neck and 6 px along it near fret 12
  const clock = () => {
    let t = 0
    return () => (t += 33)
  }
  const exact = async () => projectAll(H_TRUE)

  it(
    "follows a move across the neck past refine's capture range",
    async () => {
      const t = new FretTracker(exact, undefined, clock())
      expect((await t.step(scene(false, H_TRUE))).phase).toBe('locked')
      const moved = mul(shift(3, 11), H_TRUE)
      const r = await t.step(scene(false, moved))
      expect(r.phase).toBe('locked')
      expect(err(r.points, moved)).toBeLessThan(0.5)
    },
    SLOW,
  )

  it(
    'follows half a fret spacing along the neck without slipping a fret',
    async () => {
      const t = new FretTracker(exact, undefined, clock())
      await t.step(scene(false, H_TRUE))
      const moved = mul(shift(-9.6, 2.6), H_TRUE) // along the neck, nut to body
      const r = await t.step(scene(false, moved))
      expect(r.phase).toBe('locked')
      expect(err(r.points, moved)).toBeLessThan(0.5)
    },
    SLOW,
  )

  it(
    'keeps the lock while the neck keeps moving',
    async () => {
      const t = new FretTracker(exact, undefined, clock())
      await t.step(scene(false, H_TRUE))
      let moved = H_TRUE
      for (let k = 0; k < 5; k++) {
        moved = mul(shift(-4, 9), moved)
        const r = await t.step(scene(false, moved))
        expect(r.phase).toBe('locked')
        expect(err(r.points, moved)).toBeLessThan(0.5)
      }
    },
    SLOW,
  )

  it(
    'does not extrapolate backwards when the frame clock goes back',
    async () => {
      const times = [0, 33, 66, 20]
      let i = 0
      const t = new FretTracker(exact, undefined, () => times[i++])
      let moved = H_TRUE
      await t.step(scene(false, moved))
      for (let k = 0; k < 2; k++) {
        moved = mul(shift(-4, 9), moved)
        await t.step(scene(false, moved))
      }
      // a still frame stamped earlier than the last one
      const r = await t.step(scene(false, moved))
      expect(r.phase).toBe('locked')
      expect(err(r.points, moved)).toBeLessThan(0.5)
    },
    SLOW,
  )

  it(
    'holds the last pose instead of locking off the neck when a move is too far',
    async () => {
      const t = new FretTracker(exact, undefined, clock())
      await t.step(scene(false, H_TRUE))
      const r = await t.step(scene(false, mul(shift(5, 18), H_TRUE)))
      expect(r.phase).toBe('unsure')
      expect(err(r.points, H_TRUE)).toBeLessThan(0.5)
    },
    SLOW,
  )
})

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

describe('FretTracker renumbering', () => {
  it(
    'moves a lock that slid by a fret back when the nut check sees the nut elsewhere',
    async () => {
      const warp = scene(false, H_TRUE) // the nut is in view
      const t = new FretTracker(async () => null)
      // a lock one fret off, as a slide without the nut would leave it
      const slid = refine(warp, mul(H_TRUE, fretShift(1))).h
      Object.assign(t as unknown as { h: Homography }, { h: slid })
      let r = await t.step(warp)
      expect(err(r.points, slid)).toBeLessThan(1)
      for (let k = 1; k < CHECK_EVERY; k++) r = await t.step(warp)
      expect(r.phase).toBe('locked')
      expect(err(r.points, H_TRUE)).toBeLessThan(0.5)
    },
    SLOW,
  )
})

describe('scaleChange', () => {
  it('reads a whole-fret slide as the neck growing or shrinking by a semitone ratio', () => {
    const slide = scaleChange(H_TRUE, mul(H_TRUE, fretShift(1)))
    // 2^(-1/12) - 1 = -5.6% on the board; this view's perspective shows -4.9%
    expect(slide).toBeLessThan(-0.04)
    expect(slide).toBeGreaterThan(-0.065)
    expect(Math.abs(slide)).toBeGreaterThan(SCALE_TOL)
  })
  it('reads a move of the guitar in the picture as no change', () => {
    expect(
      Math.abs(scaleChange(H_TRUE, mul(shift(25, -12), H_TRUE))),
    ).toBeLessThan(SCALE_TOL / 2)
  })
})

describe('widthChange', () => {
  it('reads a fit that took a string for an edge as a much narrower neck', () => {
    // the treble edge snapped to the middle of the board: half the width
    const squeezed = mul(H_TRUE, [1, 0, 0, 0, 0.5, -0.25 * 26, 0, 0, 1])
    expect(widthChange(H_TRUE, squeezed)).toBeLessThan(-0.4)
  })
  it('stays far below its limit for a move in the picture', () => {
    expect(
      Math.abs(widthChange(H_TRUE, mul(shift(25, -12), H_TRUE))),
    ).toBeLessThan(WIDTH_TOL / 3)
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
