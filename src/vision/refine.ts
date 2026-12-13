// Snaps a rough neck estimate to the fret wires and board edges (port of ml/refine.py)
import {
  CLASSICAL,
  FRETS,
  KEYPOINTS,
  fitHomography,
  fretDistance,
  neckWidthAt,
  project,
  templatePoint,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'

export const RES = 3 // canonical px per mm
export const X0 = -12
export const X1 = 340
export const Y0 = -40
export const Y1 = 40
export const CW = (X1 - X0) * RES // 1056
export const CH = (Y1 - Y0) * RES // 240
export const NUT_OK = 0.5

const fretX = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const halfWidth = (x: number) => neckWidthAt(x, CLASSICAL) / 2
export const uOf = (x: number) => (x - X0) * RES
export const vOf = (y: number) => (y - Y0) * RES

export const TEMPLATE: Vec2[] = Array.from({ length: KEYPOINTS }, (_, i) =>
  templatePoint(i),
)
// canonical px -> template mm
export const CANON: Homography = [1 / RES, 0, X0, 0, 1 / RES, Y0, 0, 0, 1]

// One rectified view of the neck: gray, RGB and an in-frame mask, row-major CW x CH
export type Canon = { gray: Float32Array; rgb: Uint8Array; valid: Uint8Array }
// Renders the canonical view for h (template mm -> image px)
export type Warp = (h: Homography) => Canon

// ---- 3x3 helpers
export function mul(a: Homography, b: Homography): Homography {
  const r = new Array<number>(9).fill(0)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]
  return r
}

export function inv(m: Homography): Homography | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (Math.abs(det) < 1e-12) return null
  return [
    A / det,
    -(b * i - c * h) / det,
    (b * f - c * e) / det,
    B / det,
    (a * i - c * g) / det,
    -(a * f - c * d) / det,
    C / det,
    -(a * h - b * g) / det,
    (a * e - b * d) / det,
  ]
}

// Template map sending fret n to fret n + k (x -> a + b x holds for any k)
export function fretShift(k: number): Homography {
  const b = 2 ** (-k / 12)
  return [b, 0, CLASSICAL.scaleMm * (1 - b), 0, b, 0, 0, 0, 1]
}

export const projectAll = (h: Homography) => TEMPLATE.map((p) => project(h, p))

// ---- small numeric helpers
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// k-th smallest in place (Hoare quickselect), for big arrays where sorting is too slow
function select(a: Float32Array, k: number): number {
  let lo = 0
  let hi = a.length - 1
  while (lo < hi) {
    const pivot = a[(lo + hi) >> 1]
    let i = lo
    let j = hi
    while (i <= j) {
      while (a[i] < pivot) i++
      while (a[j] > pivot) j--
      if (i <= j) {
        const t = a[i]
        a[i] = a[j]
        a[j] = t
        i++
        j--
      }
    }
    if (k <= j) hi = j
    else if (k >= i) lo = i
    else return a[k]
  }
  return a[k]
}

// median of src[from..from+n) using a scratch buffer (insertion sort, n is small)
const scratch = new Float64Array(64)
function smallMedian(src: ArrayLike<number>, from: number, n: number): number {
  for (let i = 0; i < n; i++) {
    const x = src[from + i]
    let j = i - 1
    while (j >= 0 && scratch[j] > x) {
      scratch[j + 1] = scratch[j]
      j--
    }
    scratch[j + 1] = x
  }
  const m = n >> 1
  return n % 2 ? scratch[m] : (scratch[m - 1] + scratch[m]) / 2
}

function subpixel(row: ArrayLike<number>, i: number): number {
  if (i > 0 && i < row.length - 1) {
    const l = row[i - 1]
    const c = row[i]
    const r = row[i + 1]
    const d = l - 2 * c + r
    if (d < 0) return i + (0.5 * (l - r)) / d
  }
  return i
}

// Deterministic PRNG so results do not depend on Math.random
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

type Line = { p: number; q: number; support: number }

// Fits b = p + q * a robustly; null with fewer than 6 consistent points
export function ransacLine(a: number[], b: number[], tol: number, iters = 200) {
  const n = a.length
  if (n < 6) return null
  const rand = rng(12345)
  let best: boolean[] | null = null
  let bestCount = 0
  for (let it = 0; it < iters; it++) {
    const i = Math.floor(rand() * n)
    let j = Math.floor(rand() * n)
    if (j === i) j = (j + 1) % n
    if (a[i] === a[j]) continue
    const q = (b[j] - b[i]) / (a[j] - a[i])
    const p = b[i] - q * a[i]
    let count = 0
    const inl = a.map((x, k) => {
      const ok = Math.abs(b[k] - (p + q * x)) < tol
      if (ok) count++
      return ok
    })
    if (count > bestCount) {
      bestCount = count
      best = inl
    }
  }
  if (!best || bestCount < 6) return null
  // least squares on the inliers
  let sa = 0
  let sb = 0
  let saa = 0
  let sab = 0
  let m = 0
  best.forEach((ok, k) => {
    if (!ok) return
    sa += a[k]
    sb += b[k]
    saa += a[k] * a[k]
    sab += a[k] * b[k]
    m++
  })
  const den = m * saa - sa * sa
  if (Math.abs(den) < 1e-9) return null
  const q = (m * sab - sa * sb) / den
  const p = (sb - q * sa) / m
  const inliers = a.map((x, k) => Math.abs(b[k] - (p + q * x)) < tol)
  return { p, q, inliers }
}

// 1D convolution along x or y with reflect-101 borders; the interior skips the border math
function conv1d(
  src: Float32Array,
  w: number,
  h: number,
  k: Float32Array,
  axis: 'x' | 'y',
) {
  const r = (k.length - 1) >> 1
  const out = new Float32Array(w * h)
  const n = axis === 'x' ? w : h
  const step = axis === 'x' ? 1 : w
  const lines = axis === 'x' ? h : w
  const lineStep = axis === 'x' ? w : 1
  const refl = (i: number) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i)
  for (let l = 0; l < lines; l++) {
    const base = l * lineStep
    for (let i = 0; i < n; i++) {
      let s = 0
      if (i >= r && i < n - r) {
        let o = base + (i - r) * step
        for (let t = 0; t < k.length; t++, o += step) s += k[t] * src[o]
      } else {
        for (let t = -r; t <= r; t++)
          s += k[t + r] * src[base + refl(i + t) * step]
      }
      out[base + i * step] = s
    }
  }
  return out
}

const gaussCache = new Map<number, Float32Array>()
function gauss(sigma: number) {
  let k = gaussCache.get(sigma)
  if (!k) {
    const r = Math.ceil(sigma * 3)
    const raw = Array.from({ length: 2 * r + 1 }, (_, i) =>
      Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)),
    )
    const sum = raw.reduce((x, y) => x + y, 0)
    k = Float32Array.from(raw, (x) => x / sum)
    gaussCache.set(sigma, k)
  }
  return k
}

// Wire response: Gaussian blur, then the negated second x-derivative of a 5x5 Sobel,
// so bright vertical ridges come out positive
const D2X = Float32Array.from([-1, 0, 2, 0, -1])
const SMOOTH5 = Float32Array.from([1, 4, 6, 4, 1])
function wireResponse(gray: Float32Array, w: number, h: number) {
  const g = conv1d(conv1d(gray, w, h, gauss(2), 'x'), w, h, gauss(3), 'y')
  return conv1d(conv1d(g, w, h, D2X, 'x'), w, h, SMOOTH5, 'y')
}

// ---- wires, edges, nut
function findWire(
  resp: Float32Array,
  valid: Uint8Array,
  n: number,
  floor: number,
): Line | null {
  const x = fretX(n)
  const spacing = n > 0 ? fretX(n) - fretX(n - 1) : fretX(1)
  const hw = halfWidth(x)
  const u0 = uOf(x)
  const du = 0.3 * spacing * RES
  const lo = Math.trunc(Math.max(0, u0 - du))
  const hi = Math.trunc(Math.min(CW - 1, u0 + du))
  const vLo = Math.trunc(vOf(-hw + 1.5))
  const vHi = Math.trunc(vOf(hw - 1.5))
  const rows = vHi - vLo
  const us: number[] = []
  const vs: number[] = []
  for (let v = vLo; v < vHi; v++) {
    let okRow = true
    let best = -Infinity
    let bi = 0
    for (let u = lo; u <= hi; u++) {
      if (!valid[v * CW + u]) {
        okRow = false
        break
      }
      const r = resp[v * CW + u]
      if (r > best) {
        best = r
        bi = u - lo
      }
    }
    if (!okRow || best <= floor) continue
    const win = resp.subarray(v * CW + lo, v * CW + hi + 1)
    us.push(lo + subpixel(win, bi))
    vs.push(v)
  }
  if (us.length < 0.25 * rows) return null
  const fit = ransacLine(vs, us, 1.5)
  if (!fit) return null
  const support = fit.inliers.filter(Boolean).length / rows
  if (support < 0.25 || Math.abs(fit.q) > 0.3) return null
  return { p: fit.p, q: fit.q, support }
}

// Board edge as v = p + q u: inside it matches the board level, outside it does not
// (the nearby E string is the opposite case), then the gradient places it precisely
function findEdge(canon: Canon, side: 0 | 1): Line | null {
  const sign = side === 0 ? -1 : 1
  const inward = -sign
  const gap = 1
  const band = Math.trunc(3 * RES)
  const reach = Math.trunc(4 * RES)
  const us: number[] = []
  const vs: number[] = []
  for (let f = 0; f < FRETS; f++) {
    const a = fretX(f)
    const b = fretX(f + 1)
    for (let s = 0; s < 4; s++) {
      const x = a + 0.25 * (b - a) + (s * (0.5 * (b - a))) / 3
      const u = Math.round(uOf(x))
      const hw = halfWidth(x)
      const v0 = Math.round(vOf(sign * hw))
      const d1 = Math.round(vOf(sign * (hw - 7)))
      const d2 = Math.round(vOf(sign * (hw - 17)))
      const deep = [Math.min(d1, d2), Math.max(d1, d2)]
      const lo = v0 - reach - gap - band
      const hi = v0 + reach + gap + band
      const top = Math.min(lo, deep[0])
      const bot = Math.max(hi, deep[1])
      if (top < 0 || bot >= CH || u < 1 || u >= CW - 1) continue
      let inFrame = true
      for (let v = top; v <= bot && inFrame; v++)
        inFrame = !!canon.valid[v * CW + u]
      if (!inFrame) continue
      const strip = (v: number) =>
        (canon.gray[v * CW + u - 1] +
          canon.gray[v * CW + u] +
          canon.gray[v * CW + u + 1]) /
        3
      const deepVals = new Float64Array(deep[1] - deep[0])
      for (let v = deep[0]; v < deep[1]; v++) deepVals[v - deep[0]] = strip(v)
      const board = smallMedian(deepVals, 0, deepVals.length)
      const col = new Float64Array(hi - lo + 1)
      for (let v = lo; v <= hi; v++) col[v - lo] = strip(v)
      const first = gap + band
      const last = col.length - gap - band // exclusive
      const nc = last - first
      const inner = new Float64Array(nc)
      const outer = new Float64Array(nc)
      let bi = 0
      let bs = -Infinity
      for (let k = 0; k < nc; k++) {
        const c = first + k
        const above = smallMedian(col, c - gap - band, band)
        const below = smallMedian(col, c + gap, band)
        inner[k] = inward > 0 ? below : above
        outer[k] = inward > 0 ? above : below
        const sc = Math.abs(outer[k] - board) - Math.abs(inner[k] - board)
        if (sc > bs) {
          bs = sc
          bi = k
        }
      }
      if (bs <= 5) continue
      const coarse = first + bi
      const pol = Math.sign(inner[bi] - outer[bi]) * inward
      const w0 = Math.max(1, coarse - 4)
      const w1 = Math.min(col.length - 2, coarse + 4)
      const g = new Float64Array(w1 - w0 + 1)
      for (let k = w0; k <= w1; k++)
        g[k - w0] = (pol * (col[k + 1] - col[k - 1])) / 2
      let gj = 0
      for (let k = 1; k < g.length; k++) if (g[k] > g[gj]) gj = k
      if (g[gj] <= 0) continue
      us.push(u)
      vs.push(lo + w0 + subpixel(g, gj))
    }
  }
  if (us.length < 8) return null
  const fit = ransacLine(us, vs, 1.0)
  if (!fit) return null
  const support = fit.inliers.filter(Boolean).length / (FRETS * 4)
  return support >= 0.3 ? { p: fit.p, q: fit.q, support } : null
}

// sRGB 0..255 -> CIE Lab (D65)
export function lab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => {
    const x = c / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  }
  const R = lin(r)
  const G = lin(g)
  const B = lin(b)
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047
  const Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B
  const Z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]
}

// Share of rows across the neck that are cream bone right before x = 0 minus right
// after it; null when that strip is off-frame. Only the nut tells which fret is which
// (a shift by whole frets fits the wires perfectly), and skin is as bright as bone,
// so colour decides: bone has b well above a, skin is pink.
export function nutScore(canon: Canon): number | null {
  const hw = halfWidth(0)
  const v0 = Math.trunc(vOf(-hw + 3))
  const v1 = Math.trunc(vOf(hw - 3))
  const uLo = Math.trunc(uOf(-4.5))
  const uHi = Math.trunc(uOf(4.5))
  for (let v = v0; v < v1; v++)
    for (let u = uLo; u < uHi; u++) if (!canon.valid[v * CW + u]) return null
  const boneRows = (x0: number, x1: number) => {
    const a = Math.trunc(uOf(x0))
    const b = Math.trunc(uOf(x1))
    let bone = 0
    for (let v = v0; v < v1; v++) {
      const L: number[] = []
      const A: number[] = []
      const W: number[] = []
      for (let u = a; u < b; u++) {
        const o = (v * CW + u) * 3
        const [l, aa, bb] = lab(
          canon.rgb[o],
          canon.rgb[o + 1],
          canon.rgb[o + 2],
        )
        L.push(l)
        A.push(aa)
        W.push(bb - aa)
      }
      if (median(A) < 9 && median(W) > 14 && median(L) > 70) bone++
    }
    return bone / (v1 - v0)
  }
  return boneRows(-4.5, -1) - boneRows(1, 4.5)
}

export type NutState = 'ok' | 'missing' | 'hidden'
const nutStateOf = (s: number | null): NutState =>
  s === null ? 'hidden' : s >= NUT_OK ? 'ok' : 'missing'

export type Refined = {
  h: Homography
  points: Vec2[]
  rms: number
  wires: number
  nut: NutState
  ok: boolean
  canon?: Canon // the rectified view at h (strings and hand are read from it)
}

// Homography from template points to observations, robust to a few bad wires
function robustFit(
  src: Vec2[],
  dst: Vec2[],
): { h: Homography; keep: boolean[] } | null {
  const n = src.length
  if (n < 8) return null
  const rand = rng(777)
  let bestKeep: boolean[] | null = null
  let bestCount = 0
  for (let it = 0; it < 120; it++) {
    const idx = new Set<number>()
    while (idx.size < 4) idx.add(Math.floor(rand() * n))
    const ids = [...idx]
    const h = fitHomography(
      ids.map((i) => src[i]),
      ids.map((i) => dst[i]),
    )
    if (!h) continue
    let count = 0
    const keep = src.map((p, i) => {
      const [x, y] = project(h, p)
      const ok = Math.hypot(x - dst[i][0], y - dst[i][1]) < 3
      if (ok) count++
      return ok
    })
    if (count > bestCount) {
      bestCount = count
      bestKeep = keep
    }
  }
  if (!bestKeep || bestCount < 8) return null
  const keep = bestKeep
  const h = fitHomography(
    src.filter((_, i) => keep[i]),
    dst.filter((_, i) => keep[i]),
  )
  return h ? { h, keep } : null
}

// The board edge where the pose h expects it (stands in for an edge the hand hides)
function expectedEdge(side: 0 | 1): Line {
  const sign = side === 0 ? -1 : 1
  const ua = uOf(0)
  const ub = uOf(fretX(FRETS))
  const va = vOf(sign * halfWidth(0))
  const vb = vOf(sign * halfWidth(fretX(FRETS)))
  const q = (vb - va) / (ub - ua)
  return { p: va - q * ua, q, support: 0 }
}

// oneEdge: when only one board edge is found and it sits where h expects it, keep the
// other edge where h puts it too (tracking: the hand or a dark shirt often hides one)
// tol: stop the rounds once an update moves no point further than this, px
export type RefineOptions = { oneEdge?: boolean; tol?: number }
export const ONE_EDGE_MM = 1.5 // the found edge must be this close to where h puts it

// largest distance between two edge lines over the neck, mm
function edgeGap(a: Line, b: Line): number {
  const at = (l: Line, u: number) => l.p + l.q * u
  const u0 = uOf(0)
  const u1 = uOf(fretX(FRETS))
  return (
    Math.max(Math.abs(at(a, u0) - at(b, u0)), Math.abs(at(a, u1) - at(b, u1))) /
    RES
  )
}

export function refineOnce(
  warp: Warp,
  h: Homography,
  opts: RefineOptions = {},
) {
  const canon = warp(h)
  const resp = wireResponse(canon.gray, CW, CH)
  const r0 = Math.trunc(vOf(-26))
  const r1 = Math.trunc(vOf(26))
  const sample = new Float32Array(Math.ceil((r1 - r0) / 3) * Math.ceil(CW / 3))
  let ns = 0
  for (let v = r0; v < r1; v += 3)
    for (let u = 0; u < CW; u += 3)
      if (canon.valid[v * CW + u]) sample[ns++] = Math.abs(resp[v * CW + u])
  const floor = ns ? 2 * select(sample.subarray(0, ns), ns >> 1) : 0
  const wires = new Map<number, Line>()
  for (let n = 1; n <= FRETS; n++) {
    const w = findWire(resp, canon.valid, n, floor)
    if (w) wires.set(n, w)
  }
  const edges = [findEdge(canon, 0), findEdge(canon, 1)]
  if (opts.oneEdge && !edges[0] !== !edges[1]) {
    const side = edges[0] ? 1 : 0
    const found = edges[1 - side]!
    if (edgeGap(found, expectedEdge((1 - side) as 0 | 1)) < ONE_EDGE_MM)
      edges[side] = expectedEdge(side)
  }
  const nut = nutStateOf(nutScore(canon))
  if (wires.size < 4 || !edges[0] || !edges[1]) return null
  const ids: number[] = []
  const obs: Vec2[] = []
  for (const [n, w] of wires)
    edges.forEach((e, side) => {
      const u = (w.p + w.q * e!.p) / (1 - w.q * e!.q)
      const v = e!.p + e!.q * u
      ids.push(2 * n + side)
      obs.push(project(h, [u / RES + X0, v / RES + Y0]))
    })
  const src = ids.map((i) => TEMPLATE[i])
  const fit = robustFit(src, obs)
  if (!fit) return null
  let err = 0
  let m = 0
  const found = new Set<number>()
  src.forEach((p, i) => {
    if (!fit.keep[i]) return
    const [x, y] = project(fit.h, p)
    err += (x - obs[i][0]) ** 2 + (y - obs[i][1]) ** 2
    m++
    found.add(ids[i] >> 1)
  })
  return { h: fit.h, rms: Math.sqrt(err / m), wires: found.size, nut }
}

export function refine(
  warp: Warp,
  h: Homography,
  rounds = 3,
  opts: RefineOptions = {},
): Refined {
  let cur = h
  let rms = Infinity
  let wires = 0
  for (let i = 0; i < rounds; i++) {
    const out = refineOnce(warp, cur, opts)
    if (!out) break
    const a = projectAll(out.h)
    const b = projectAll(cur)
    const shift = Math.max(
      ...a.map((p, k) => Math.hypot(p[0] - b[k][0], p[1] - b[k][1])),
    )
    cur = out.h
    rms = out.rms
    wires = out.wires
    if (shift < (opts.tol ?? 0.1)) break
  }
  const canon = warp(cur)
  const nut = nutStateOf(nutScore(canon))
  return {
    h: cur,
    points: projectAll(cur),
    rms,
    wires,
    nut,
    ok: wires >= 5 && rms < 2,
    canon,
  }
}

// Whole-fret shift whose nut evidence clearly beats the current estimate, else 0
export function bestShift(
  warp: Warp,
  h: Homography,
  shifts = [-2, -1, 1, 2],
): number {
  const base = nutScore(warp(h)) ?? -1
  let best = 0
  let bestS = base
  for (const k of shifts) {
    const s = nutScore(warp(mul(h, fretShift(k))))
    if (s !== null && s > bestS) {
      best = k
      bestS = s
    }
  }
  return best && bestS >= NUT_OK && bestS - base >= 0.2 ? best : 0
}

export function recover(warp: Warp, r: Refined): Refined | null {
  const k = bestShift(warp, r.h)
  if (!k) return null
  const cand = refine(warp, mul(r.h, fretShift(k)))
  return cand.ok && cand.nut === 'ok' ? cand : null
}

// Wider capture from a coarse guess: several slides along the neck; a candidate the
// nut confirms wins, otherwise the one closest to the guess (more wires is no proof,
// a slide towards the body also finds fret 13)
export function acquire(
  warp: Warp,
  h: Homography,
  shifts = [0, -0.5, 0.5, -1, 1],
): Refined {
  const guess = projectAll(h)
  const cands: { r: Refined; moved: number }[] = []
  for (const k of shifts) {
    let r = refine(warp, mul(h, fretShift(k)))
    if (!r.ok) continue
    r = recover(warp, r) ?? r
    const moved = median(
      r.points.map((p, i) =>
        Math.hypot(p[0] - guess[i][0], p[1] - guess[i][1]),
      ),
    )
    cands.push({ r, moved })
  }
  if (!cands.length) return refine(warp, h)
  const confirmed = cands.filter((c) => c.r.nut === 'ok')
  if (confirmed.length)
    return confirmed.sort(
      (a, b) => b.r.wires - a.r.wires || a.r.rms - b.r.rms,
    )[0].r
  return cands.sort((a, b) => a.moved - b.moved)[0].r
}

// ---- CPU warp from an RGBA image (tests, fallback)
export function cpuWarp(img: {
  data: Uint8ClampedArray | Uint8Array
  width: number
  height: number
}): Warp {
  const { data, width: W, height: H } = img
  return (h) => {
    const m = mul(h, CANON)
    const gray = new Float32Array(CW * CH)
    const rgb = new Uint8Array(CW * CH * 3)
    const valid = new Uint8Array(CW * CH)
    for (let v = 0; v < CH; v++)
      for (let u = 0; u < CW; u++) {
        const w = m[6] * u + m[7] * v + m[8]
        const x = (m[0] * u + m[1] * v + m[2]) / w
        const y = (m[3] * u + m[4] * v + m[5]) / w
        const i = v * CW + u
        if (!(x >= 0 && y >= 0 && x <= W - 1 && y <= H - 1)) continue
        valid[i] = 1
        const x0 = Math.min(W - 2, Math.floor(x))
        const y0 = Math.min(H - 2, Math.floor(y))
        const fx = x - x0
        const fy = y - y0
        const o00 = (y0 * W + x0) * 4
        const o10 = o00 + W * 4
        for (let c = 0; c < 3; c++) {
          const val =
            data[o00 + c] * (1 - fx) * (1 - fy) +
            data[o00 + 4 + c] * fx * (1 - fy) +
            data[o10 + c] * (1 - fx) * fy +
            data[o10 + 4 + c] * fx * fy
          rgb[i * 3 + c] = Math.round(val)
        }
        gray[i] =
          0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]
      }
    return { gray, rgb, valid }
  }
}

export const CANON_INV = inv(CANON)!
