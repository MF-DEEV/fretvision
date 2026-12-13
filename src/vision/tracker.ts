// Live neck tracking: the network finds the neck, refinement keeps it on the fret wires
import {
  fitHomography,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'
import type { StringShift } from './neckGeometry'
import {
  TEMPLATE,
  acquire,
  bestShift,
  fretShift,
  mul,
  projectAll,
  refine,
  type NutState,
  type Refined,
  type Warp,
} from './refine'
import { readNeck } from './stringFit'

export type TrackPhase = 'searching' | 'locked' | 'unsure'

export type TrackResult = {
  phase: TrackPhase
  points: Vec2[] | null // raw, camera pixels
  nut: NutState | null
  strings: StringShift | null // where this view's strings sit (smoothed), see stringFit
  cover: number[] | null // share of each fret space the hand covers (smoothed)
}

// Network guess in camera pixels (26 points) or null when nothing was found
export type Detect = () => Promise<Vec2[] | null>

export const SLIDE_FRACTION = 0.4 // of the smallest fret spacing
export const MAX_MISSES = 6 // frames without a good snap before searching again
export const CHECK_EVERY = 30 // frames between nut checks while locked
export const VIEW_SMOOTH = 0.3 // weight of a new string reading (the view changes slowly)
// Without the nut a whole-fret slide fits the wires just as well, so an acquisition the
// nut does not confirm locks only after consecutive ones agree on the frets for this
// many frames and this long (replay of 3 held-out clips at 5 fps, ml/replay_lock.py:
// wrong locks 5.1% with 1 frame, 0.5% with 3, 0% with 4, same share of starts locking)
export const CONFIRM_FRAMES = 4
export const CONFIRM_MS = 600

function minFretSpacing(pts: Vec2[]): number {
  let m = Infinity
  for (let i = 2; i < pts.length; i++)
    m = Math.min(
      m,
      Math.hypot(pts[i][0] - pts[i - 2][0], pts[i][1] - pts[i - 2][1]),
    )
  return m
}

function medianMove(a: Vec2[], b: Vec2[]): number {
  const d = a
    .map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]))
    .sort((x, y) => x - y)
  return d[d.length >> 1]
}

// A slide by whole frets fits the wires perfectly and moves every point by at least
// one fret spacing: trust it only when the nut confirms the frets
export function acceptUpdate(prev: Homography, r: Refined): boolean {
  if (!r.ok) return false
  if (r.nut === 'ok') return true
  const before = projectAll(prev)
  return medianMove(r.points, before) < SLIDE_FRACTION * minFretSpacing(before)
}

const LOST: TrackResult = {
  phase: 'searching',
  points: null,
  nut: null,
  strings: null,
  cover: null,
}

export class FretTracker {
  private h: Homography | null = null
  private misses = 0
  private frames = 0
  private strings: StringShift | null = null
  private cover: number[] | null = null
  private pending: { h: Homography; count: number; since: number } | null = null

  private detect: Detect
  private rounds: number
  private now: () => number

  constructor(detect: Detect, rounds = 1, now = () => performance.now()) {
    this.detect = detect
    this.rounds = rounds
    this.now = now
  }

  get locked() {
    return this.h !== null
  }

  reset() {
    this.h = null
    this.misses = 0
    this.strings = null
    this.cover = null
    this.pending = null
  }

  // strings and hand from the rectified view of an accepted fit, smoothed over frames
  private read(r: Refined) {
    if (!r.canon) return
    const v = readNeck(r.canon)
    const k = VIEW_SMOOTH
    const s = this.strings
    if (v.shift)
      this.strings = s
        ? { a: s.a + k * (v.shift.a - s.a), b: s.b + k * (v.shift.b - s.b) }
        : v.shift
    const c = this.cover
    this.cover = c ? c.map((x, i) => x + 0.5 * (v.cover[i] - x)) : v.cover
  }

  private result(
    phase: TrackPhase,
    points: Vec2[],
    nut: NutState | null,
  ): TrackResult {
    return { phase, points, nut, strings: this.strings, cover: this.cover }
  }

  // warp must already show the current frame
  async step(warp: Warp): Promise<TrackResult> {
    this.frames++
    if (this.h) return this.follow(warp, this.h)
    return this.search(warp)
  }

  private follow(warp: Warp, prev: Homography): TrackResult {
    let r = refine(warp, prev, this.rounds)
    if (r.ok && this.frames % CHECK_EVERY === 0) {
      const k = bestShift(warp, r.h)
      if (k) {
        const fixed = refine(warp, mul(r.h, fretShift(k)), 3)
        if (fixed.ok && fixed.nut === 'ok') r = fixed
      }
    }
    if (acceptUpdate(prev, r)) {
      this.h = r.h
      this.misses = 0
      this.read(r)
      return this.result('locked', r.points, r.nut)
    }
    this.misses++
    if (this.misses > MAX_MISSES) {
      this.reset()
      return LOST
    }
    return this.result('unsure', projectAll(prev), null)
  }

  private async search(warp: Warp): Promise<TrackResult> {
    const guess = await this.detect()
    const hg = guess && fitHomography(TEMPLATE, guess)
    const r = hg ? acquire(warp, hg) : null
    if (!r || !r.ok) {
      this.pending = null // the streak has to be consecutive
      return LOST
    }
    if (r.nut !== 'ok') {
      const p = this.pending
      const t = this.now()
      const agree = p !== null && acceptUpdate(p.h, r)
      const count = agree ? p.count + 1 : 1
      const since = agree ? p.since : t
      this.pending = { h: r.h, count, since }
      if (count < CONFIRM_FRAMES || t - since < CONFIRM_MS) return LOST
    }
    this.pending = null
    this.h = r.h
    this.misses = 0
    this.read(r)
    return this.result('locked', r.points, r.nut)
  }
}
