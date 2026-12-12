// Fretboard template in millimetres and the image <-> template homography

export const FRETS = 12 // nut (0) plus frets 1..12
export const KEYPOINTS = (FRETS + 1) * 2

export type Side = 0 | 1 // 0 = bass edge (E6 side), 1 = treble edge (E1 side)
export type Vec2 = [number, number]
export type Homography = number[] // row-major 3x3

export type NeckSpec = {
  scaleMm: number
  nutWidthMm: number
  fret12WidthMm: number
}

export const CLASSICAL: NeckSpec = {
  scaleMm: 650,
  nutWidthMm: 52,
  fret12WidthMm: 62,
}

export const kpIndex = (fret: number, side: Side) => fret * 2 + side
export const kpFret = (id: number) => Math.floor(id / 2)
export const kpSide = (id: number): Side => (id % 2) as Side

// Equal temperament: fret n sits at L * (1 - 2^(-n/12)) from the nut
export const fretDistance = (n: number, scaleMm: number) =>
  scaleMm * (1 - 2 ** (-n / 12))

export function neckWidthAt(xMm: number, spec: NeckSpec): number {
  const x12 = fretDistance(12, spec.scaleMm)
  return spec.nutWidthMm + ((spec.fret12WidthMm - spec.nutWidthMm) * xMm) / x12
}

// x runs along the neck from the nut, y across it (bass edge negative)
export function templatePoint(id: number, spec: NeckSpec = CLASSICAL): Vec2 {
  const x = fretDistance(kpFret(id), spec.scaleMm)
  const half = neckWidthAt(x, spec) / 2
  return [x, kpSide(id) === 0 ? -half : half]
}

export function project(h: Homography, [x, y]: Vec2): Vec2 {
  const w = h[6] * x + h[7] * y + h[8]
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]
}

// Hartley normalisation: centroid at origin, mean distance sqrt(2)
function normaliser(pts: Vec2[]): Homography {
  const n = pts.length
  const cx = pts.reduce((s, p) => s + p[0], 0) / n
  const cy = pts.reduce((s, p) => s + p[1], 0) / n
  const d = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / n
  const k = d > 0 ? Math.SQRT2 / d : 1
  return [k, 0, -k * cx, 0, k, -k * cy, 0, 0, 1]
}

function mul(a: Homography, b: Homography): Homography {
  const r = new Array<number>(9).fill(0)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]
  return r
}

function invertNormaliser(t: Homography): Homography {
  const k = t[0]
  return [1 / k, 0, -t[2] / k, 0, 1 / k, -t[5] / k, 0, 0, 1]
}

// Solves M x = v in place, null when (near) singular
function solve(m: number[][], v: number[]): number[] | null {
  const n = v.length
  for (let c = 0; c < n; c++) {
    let piv = c
    for (let r = c + 1; r < n; r++)
      if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r
    if (Math.abs(m[piv][c]) < 1e-10) return null
    ;[m[c], m[piv]] = [m[piv], m[c]]
    ;[v[c], v[piv]] = [v[piv], v[c]]
    for (let r = c + 1; r < n; r++) {
      const f = m[r][c] / m[c][c]
      for (let k = c; k < n; k++) m[r][k] -= f * m[c][k]
      v[r] -= f * v[c]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = v[r]
    for (let k = r + 1; k < n; k++) s -= m[r][k] * x[k]
    x[r] = s / m[r][r]
  }
  return x
}

// Least-squares DLT with h33 = 1, needs 4+ point pairs
export function fitHomography(src: Vec2[], dst: Vec2[]): Homography | null {
  if (src.length < 4 || src.length !== dst.length) return null
  const ts = normaliser(src)
  const td = normaliser(dst)
  const ata = Array.from({ length: 8 }, () => new Array<number>(8).fill(0))
  const atb = new Array<number>(8).fill(0)
  for (let i = 0; i < src.length; i++) {
    const [x, y] = project(ts, src[i])
    const [u, v] = project(td, dst[i])
    const rows: [number[], number][] = [
      [[x, y, 1, 0, 0, 0, -u * x, -u * y], u],
      [[0, 0, 0, x, y, 1, -v * x, -v * y], v],
    ]
    for (const [a, b] of rows)
      for (let r = 0; r < 8; r++) {
        atb[r] += a[r] * b
        for (let c = 0; c < 8; c++) ata[r][c] += a[r] * a[c]
      }
  }
  const h = solve(ata, atb)
  if (!h || h.some((x) => !Number.isFinite(x))) return null
  const hn = [...h, 1]
  const out = mul(invertNormaliser(td), mul(hn, ts))
  const s = out[8]
  return Math.abs(s) < 1e-12 ? null : out.map((x) => x / s)
}

export type Pin = { id: number; x: number; y: number }

export type NeckFit = {
  h: Homography
  points: Vec2[] // all KEYPOINTS in image pixels, pins kept exactly
  rmsError: number // how far the pins sit from the template fit, px
}

// Pins on one edge are collinear, so a fit needs 2+ pins on each edge
export function canFit(pins: Pin[]): boolean {
  const bass = pins.filter((p) => kpSide(p.id) === 0).length
  return bass >= 2 && pins.length - bass >= 2
}

export function fitNeck(
  pins: Pin[],
  spec: NeckSpec = CLASSICAL,
): NeckFit | null {
  if (!canFit(pins)) return null
  const src = pins.map((p) => templatePoint(p.id, spec))
  const dst = pins.map((p): Vec2 => [p.x, p.y])
  const h = fitHomography(src, dst)
  if (!h) return null
  const points = Array.from({ length: KEYPOINTS }, (_, id) =>
    project(h, templatePoint(id, spec)),
  )
  let err = 0
  for (const p of pins) {
    const [x, y] = points[p.id]
    err += (x - p.x) ** 2 + (y - p.y) ** 2
    points[p.id] = [p.x, p.y]
  }
  if (points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)))
    return null
  return { h, points, rmsError: Math.sqrt(err / pins.length) }
}

// Point at a fraction of the way across the neck (0 = bass edge, 1 = treble edge)
export function acrossNeck(
  h: Homography,
  fret: number,
  t: number,
  spec: NeckSpec = CLASSICAL,
): Vec2 {
  const x = fretDistance(fret, spec.scaleMm)
  const half = neckWidthAt(x, spec) / 2
  return project(h, [x, -half + 2 * half * t])
}
