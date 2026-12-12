// Live neck tracking: the network finds the neck, refinement keeps it on the fret wires
import {
  fitHomography,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'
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

export type TrackPhase = 'searching' | 'locked' | 'unsure'

export type TrackResult = {
  phase: TrackPhase
  points: Vec2[] | null // raw, camera pixels
  nut: NutState | null
}

// Network guess in camera pixels (26 points) or null when nothing was found
export type Detect = () => Promise<Vec2[] | null>

export const SLIDE_FRACTION = 0.4 // of the smallest fret spacing
export const MAX_MISSES = 6 // frames without a good snap before searching again
export const CHECK_EVERY = 30 // frames between nut checks while locked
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

export class FretTracker {
  private h: Homography | null = null
  private misses = 0
  private frames = 0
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
    this.pending = null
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
      return { phase: 'locked', points: r.points, nut: r.nut }
    }
    this.misses++
    if (this.misses > MAX_MISSES) {
      this.reset()
      return { phase: 'searching', points: null, nut: null }
    }
    return { phase: 'unsure', points: projectAll(prev), nut: null }
  }

  private async search(warp: Warp): Promise<TrackResult> {
    const searching: TrackResult = {
      phase: 'searching',
      points: null,
      nut: null,
    }
    const guess = await this.detect()
    const hg = guess && fitHomography(TEMPLATE, guess)
    const r = hg ? acquire(warp, hg) : null
    if (!r || !r.ok) {
      this.pending = null // the streak has to be consecutive
      return searching
    }
    if (r.nut !== 'ok') {
      const p = this.pending
      const t = this.now()
      const agree = p !== null && acceptUpdate(p.h, r)
      const count = agree ? p.count + 1 : 1
      const since = agree ? p.since : t
      this.pending = { h: r.h, count, since }
      if (count < CONFIRM_FRAMES || t - since < CONFIRM_MS) return searching
    }
    this.pending = null
    this.h = r.h
    this.misses = 0
    return { phase: 'locked', points: r.points, nut: r.nut }
  }
}
