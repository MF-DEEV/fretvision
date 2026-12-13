// Live neck tracking: the network finds the neck, refinement keeps it on the fret wires
import {
  fitHomography,
  project,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'
import { coarseShift } from './align'
import type { StringShift } from './neckGeometry'
import {
  CW,
  TEMPLATE,
  acquire,
  bestShift,
  fretShift,
  inv,
  mul,
  projectAll,
  refine,
  type Canon,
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
export const VEL_SMOOTH = 0.7 // weight of a new velocity reading
export const PREDICT_MS = 100 // longest extrapolation of the last motion
// A whole-fret slide is a scaling of the template by 2^(1/12) (5.9%) about the bridge,
// while the guitar moving changes the neck's size in the view far less between frames
export const SCALE_TOL = 0.03
// The neck's width barely changes between frames (labels: 3.4% in 0.1 s at p99); a fit
// that squeezes it took a string for a board edge, nut or not
export const WIDTH_TOL = 0.1
const ALIGN_MIN_PX = 4 // canonical px: smaller coarse shifts are left to refine (it catches 12)

// the same view is asked for twice when the coarse shift is tiny
function lastView(warp: Warp): Warp {
  let h: Homography | null = null
  let c: Canon | null = null
  return (k) => {
    if (k !== h || !c) {
      c = warp(k)
      h = k
    }
    return c
  }
}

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

// How much longer the neck between frets 2 and 10 looks in h than in prev (0 = same):
// measured in the picture, where a change of perspective between frames barely moves it
export function scaleChange(prev: Homography, h: Homography): number {
  const mid = (m: Homography, f: number): Vec2 => {
    const a = project(m, TEMPLATE[2 * f])
    const b = project(m, TEMPLATE[2 * f + 1])
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }
  const len = (m: Homography) => {
    const a = mid(m, 2)
    const b = mid(m, 10)
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  return len(h) / len(prev) - 1
}

// How much wider the neck is across its middle in h than in prev (template mm, 0 = same)
export function widthChange(prev: Homography, h: Homography): number {
  const ip = inv(prev)
  if (!ip) return Infinity
  const m = mul(ip, h)
  const x = TEMPLATE[12][0] // fret 6
  const y = TEMPLATE[13][1]
  const at = (py: number): Vec2 => {
    const w = m[6] * x + m[7] * py + m[8]
    return [
      (m[0] * x + m[1] * py + m[2]) / w,
      (m[3] * x + m[4] * py + m[5]) / w,
    ]
  }
  const [a, b] = [at(-y), at(y)]
  return Math.hypot(a[0] - b[0], a[1] - b[1]) / (2 * y) - 1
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
  private pts: Vec2[] | null = null // projectAll(h)
  private t = 0 // when h was measured
  private vel: Vec2[] | null = null // px per ms of each point
  private canon: Canon | null = null // the rectified view at h
  private misses = 0
  private frames = 0
  private strings: StringShift | null = null
  private cover: number[] | null = null
  private pending: { h: Homography; count: number; since: number } | null = null
  miss: 'fit' | 'slide' | 'width' | 'scale' | null = null // why the last follow step failed (diagnostics)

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
    this.pts = null
    this.vel = null
    this.canon = null
    this.misses = 0
    this.strings = null
    this.cover = null
    this.pending = null
  }

  // a new pose; the velocity comes from consecutive poses unless the frets were renumbered
  private take(r: Refined, t: number, renumbered = false) {
    const p = this.pts
    if (p && !renumbered && t > this.t) {
      const dt = t - this.t
      const v = r.points.map((q, i): Vec2 => [
        (q[0] - p[i][0]) / dt,
        (q[1] - p[i][1]) / dt,
      ])
      const u = this.vel
      const k = VEL_SMOOTH
      this.vel = u
        ? u.map((w, i): Vec2 => [
            w[0] + k * (v[i][0] - w[0]),
            w[1] + k * (v[i][1] - w[1]),
          ])
        : v
    } else this.vel = null
    this.h = r.h
    this.pts = r.points
    this.t = t
    this.canon = r.canon ?? null
    this.misses = 0
    this.miss = null
    this.read(r)
  }

  // where the neck should be at t if it keeps moving as it did
  private predict(t: number): Homography {
    const h = this.h!
    const v = this.vel
    const p = this.pts
    if (!v || !p) return h
    const dt = Math.min(t - this.t, PREDICT_MS)
    const q = p.map((x, i): Vec2 => [x[0] + v[i][0] * dt, x[1] + v[i][1] * dt])
    return fitHomography(TEMPLATE, q) ?? h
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

  private follow(frame: Warp, prev: Homography): TrackResult {
    const warp = lastView(frame)
    const t = this.now()
    const pred = this.predict(t)
    // past refine's capture range: line the frame up with the last good view first
    let start = pred
    const m = this.canon ? coarseShift(this.canon, warp(pred)) : null
    const far = (x: number) => Math.abs(x) > ALIGN_MIN_PX
    if (m && (far(m.du) || far(m.dv) || far(m.tilt * CW)))
      start = mul(pred, m.a)
    let base = start
    let r = refine(warp, start, this.rounds)
    if (!this.accept(start, pred, r) && start !== prev) {
      const r2 = refine(warp, prev, this.rounds)
      if (this.accept(prev, pred, r2)) {
        r = r2
        base = prev
      }
    }
    let renumbered = false
    if (r.ok && this.frames % CHECK_EVERY === 0) {
      const k = bestShift(warp, r.h)
      if (k) {
        const fixed = refine(warp, mul(r.h, fretShift(k)), 3)
        const wide = Math.abs(widthChange(pred, fixed.h)) > WIDTH_TOL
        if (fixed.ok && fixed.nut === 'ok' && !wide) {
          r = fixed
          renumbered = true
        }
      }
    }
    if (renumbered || this.accept(base, pred, r)) {
      this.take(r, t, renumbered)
      return this.result('locked', r.points, r.nut)
    }
    this.miss = !r.ok
      ? 'fit'
      : !acceptUpdate(base, r)
        ? 'slide'
        : Math.abs(widthChange(pred, r.h)) > WIDTH_TOL
          ? 'width'
          : 'scale'
    this.misses++
    if (this.misses > MAX_MISSES) {
      this.reset()
      return LOST
    }
    return this.result('unsure', projectAll(prev), null)
  }

  // refined from start: it must stay near start and keep the predicted width, and
  // without the nut also the predicted length (a whole-fret slide changes only that)
  private accept(start: Homography, pred: Homography, r: Refined): boolean {
    if (!acceptUpdate(start, r)) return false
    if (Math.abs(widthChange(pred, r.h)) > WIDTH_TOL) return false
    return r.nut === 'ok' || Math.abs(scaleChange(pred, r.h)) < SCALE_TOL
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
    this.take(r, this.now(), true)
    return this.result('locked', r.points, r.nut)
  }
}
