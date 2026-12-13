// Coarse motion of the neck between two rectified views, beyond refine's capture range
import { CLASSICAL, neckWidthAt, type Homography } from '../geometry/fretboard'
import { CH, CW, RES, X0, uOf, vOf, type Canon } from './refine'

export const ALIGN_MM = 16 // largest shift searched either way, mm
export const ALIGN_MIN_NCC = 0.5 // weaker matches are not trusted
const BANDS = 4 // stretches along the neck, each gives its own shift across it
const X_FROM = 10 // mm, the stretch of neck the profiles cover
const X_TO = 320

const halfWidth = (x: number) => neckWidthAt(x, CLASSICAL) / 2

export type Shift = {
  du: number // along the neck, canonical px: the neck sits this much further in cur
  dv: number // across, at the middle of the neck
  tilt: number // change of dv per canonical px along the neck
  ncc: number // the weakest of the matches
  a: Homography // template map so that pred ∘ a puts the neck where cur shows it
}

// best shift of b against a (b[i + s] ~ a[i]), normalized cross-correlation of the
// derivatives, with a parabola through the peak; null when the overlap is too short
function match(
  a: Float64Array,
  aok: Uint8Array,
  b: Float64Array,
  bok: Uint8Array,
  reach: number,
) {
  const n = a.length
  let best = -Infinity
  let bs = 0
  const score = new Float64Array(2 * reach + 1)
  for (let s = -reach; s <= reach; s++) {
    let sab = 0
    let saa = 0
    let sbb = 0
    let m = 0
    const lo = Math.max(1, 1 - s)
    const hi = Math.min(n - 1, n - 1 - s)
    for (let i = lo; i < hi; i++) {
      if (!aok[i] || !bok[i + s]) continue
      const x = a[i]
      const y = b[i + s]
      sab += x * y
      saa += x * x
      sbb += y * y
      m++
    }
    const c = m > n / 3 && saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : -1
    score[s + reach] = c
    if (c > best) {
      best = c
      bs = s
    }
  }
  if (best <= -1) return null
  let sub = bs
  const k = bs + reach
  if (k > 0 && k < 2 * reach) {
    const l = score[k - 1]
    const r = score[k + 1]
    const d = l - 2 * best + r
    if (d < 0) sub = bs + (0.5 * (l - r)) / d
  }
  return { s: sub, ncc: best }
}

// first difference of a profile (brightness level and slow shading drop out)
function diff(p: Float64Array, ok: Uint8Array) {
  const d = new Float64Array(p.length)
  const dok = new Uint8Array(p.length)
  for (let i = 1; i < p.length; i++)
    if (ok[i] && ok[i - 1]) {
      d[i] = p[i] - p[i - 1]
      dok[i] = 1
    }
  return { d, dok }
}

// mean of rows (axis 'v': a profile across the neck) or columns over a box of valid pixels
function profile(
  c: Canon,
  axis: 'u' | 'v',
  u0: number,
  u1: number,
  v0: number,
  v1: number,
) {
  const n = axis === 'v' ? CH : CW
  const sum = new Float64Array(n)
  const cnt = new Float64Array(n)
  for (let v = v0; v < v1; v++)
    for (let u = u0; u < u1; u++) {
      const i = v * CW + u
      if (!c.valid[i]) continue
      const k = axis === 'v' ? v : u
      sum[k] += c.gray[i]
      cnt[k]++
    }
  const len = axis === 'v' ? u1 - u0 : v1 - v0
  const ok = new Uint8Array(n)
  for (let k = 0; k < n; k++)
    if (cnt[k] > 0.6 * len) {
      sum[k] /= cnt[k]
      ok[k] = 1
    }
  return diff(sum, ok)
}

// How the neck moved from prev (the last good pose's view) to cur (this frame seen
// through the predicted pose): one shift along the neck from the fret wires, and a shift
// across it per stretch from the edges and strings, fitted as a line (a small turn)
export function coarseShift(prev: Canon, cur: Canon): Shift | null {
  const reach = Math.round(ALIGN_MM * RES)
  // along: columns over the middle of the board (inside the neck for any shift searched)
  const vIn0 = Math.round(vOf(-halfWidth(0) + ALIGN_MM / 2 + 2))
  const vIn1 = Math.round(vOf(halfWidth(0) - ALIGN_MM / 2 - 2))
  const uA = Math.round(uOf(X_FROM))
  const uB = Math.round(uOf(X_TO))
  const pa = profile(prev, 'u', uA, uB, vIn0, vIn1)
  const pb = profile(cur, 'u', uA, uB, vIn0, vIn1)
  const along = match(pa.d, pa.dok, pb.d, pb.dok, reach)
  if (!along || along.ncc < ALIGN_MIN_NCC) return null
  // across: rows over each stretch, edges and strings included
  const us: number[] = []
  const dvs: number[] = []
  let ncc = along.ncc
  for (let b = 0; b < BANDS; b++) {
    const x0 = X_FROM + ((X_TO - X_FROM) * b) / BANDS
    const x1 = X_FROM + ((X_TO - X_FROM) * (b + 1)) / BANDS
    const u0 = Math.round(uOf(x0))
    const u1 = Math.round(uOf(x1))
    const qa = profile(prev, 'v', u0, u1, 0, CH)
    const qb = profile(cur, 'v', u0, u1, 0, CH)
    const m = match(qa.d, qa.dok, qb.d, qb.dok, reach)
    if (!m || m.ncc < ALIGN_MIN_NCC) continue
    us.push((u0 + u1) / 2)
    dvs.push(m.s)
    ncc = Math.min(ncc, m.ncc)
  }
  if (us.length < 2) return null
  // least squares line dv = p + q (u - uc)
  const uc = us.reduce((s, x) => s + x, 0) / us.length
  const dc = dvs.reduce((s, x) => s + x, 0) / dvs.length
  let sxy = 0
  let sxx = 0
  us.forEach((u, i) => {
    sxy += (u - uc) * (dvs[i] - dc)
    sxx += (u - uc) ** 2
  })
  const q = sxx > 0 ? sxy / sxx : 0
  const p = dc - q * uc // dv at u = 0
  const du = along.s
  // template: x' = x + du / RES, y' = y + (p + q u(x)) / RES with u(x) = (x - X0) RES
  const a: Homography = [1, 0, du / RES, q, 1, p / RES - q * X0, 0, 0, 1]
  return { du, dv: p + q * (CW / 2), tilt: q, ncc, a }
}
