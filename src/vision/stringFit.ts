// Reads the strings and the hand off the rectified neck the refinement already made:
// how far this view's strings sit from the fixed string model, and how much of each fret
// space the hand covers (the overlay keeps its lines off the hand)
import {
  CLASSICAL,
  FRETS,
  fretDistance,
  neckWidthAt,
} from '../geometry/fretboard'
import { stringY, type StringShift } from './neckGeometry'
import { CH, CW, RES, ransacLine, uOf, vOf, type Canon } from './refine'

export type NeckReading = {
  shift: StringShift | null // null: too little of the strings in view to tell
  cover: number[] // share of fret space f covered by skin, index f - 1 (f = 1..12)
}

// Shift searched either way, mm: the string gap is 8.5-10 mm, so the search can never
// slip onto the neighbouring string
export const SHIFT_RANGE = 3
const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const X12 = fx(12)
const half = (x: number) => neckWidthAt(Math.max(0, x), CLASSICAL) / 2

// Skin is much redder than the board (r - g above ~30 against below ~25 on rosewood and
// grey boards); copper bass strings are red too, but only 3-4 px thick, so a pixel counts
// as skin only with skin 5 px above and below it as well
const SKIN_RG = 28
const SKIN_R = 100
const REACH = 5
const EDGE_KEEP = 1.2
const CAP = 6

type Bin = { x: number; d: number }

// Ridge profile across the neck for one strip between two wires, the hand masked out
function strip(
  canon: Canon,
  x0: number,
  x1: number,
): { q: Float64Array; v0: number; skin: number; board: number } | null {
  const xm = (x0 + x1) / 2
  const hw = half(xm)
  const v0 = Math.floor(vOf(-hw - SHIFT_RANGE - 1))
  const v1 = Math.ceil(vOf(hw + SHIFT_RANGE + 1))
  const u0 = Math.ceil(uOf(x0))
  const u1 = Math.floor(uOf(x1))
  const n = v1 - v0
  const cols = u1 - u0
  if (cols < 3 || v0 - REACH - 4 < 0 || v1 + REACH + 4 > CH) return null
  const sum = new Float64Array(n)
  const cnt = new Uint16Array(n)
  const bLo = Math.ceil(vOf(-hw)) - v0
  const bHi = Math.floor(vOf(hw)) - v0
  let skin = 0
  let board = 0
  const red = new Uint8Array(n + 2 * REACH + 8)
  const near = new Int32Array(n + 9) // running count of wide skin rows
  const { rgb, gray, valid } = canon
  let used = 0
  // every other column: the strings run along the strip, so that loses nothing
  for (let u = u0; u < u1; u += 2) {
    used++
    // red[k] for rows v0 - REACH - 4 + k
    const base = v0 - REACH - 4
    for (let k = 0; k < red.length; k++) {
      const p = ((base + k) * CW + u) * 3
      const r = rgb[p]
      red[k] = r > SKIN_R && r - rgb[p + 1] > SKIN_RG ? 1 : 0
    }
    // wide skin at row v0 - 4 + j: skin with skin REACH rows above and below;
    // near[j] counts it over rows before j, so a window sum is one subtraction
    for (let j = 0; j < n + 8; j++) {
      const k = j + REACH
      near[j + 1] = near[j] + (red[k] & red[k - REACH] & red[k + REACH])
    }
    for (let i = 0; i < n; i++) {
      const o = (v0 + i) * CW + u
      if (!valid[o]) continue
      if (i >= bLo && i <= bHi) {
        board++
        skin += near[i + 5] - near[i + 4]
      }
      if (near[i + 9] - near[i] > 0) continue // skin within 4 rows
      sum[i] += gray[o]
      cnt[i]++
    }
  }
  let usable = 0
  const p = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    if (cnt[i] * 2 >= used) {
      p[i] = sum[i] / cnt[i]
      usable++
    } else p[i] = NaN
  }
  if (usable < 0.85 * n) return { q: new Float64Array(0), v0, skin, board }
  // top-hat across the neck: bright lines up to ~4 px wide stand out, edges half as much
  const q = new Float64Array(n)
  for (let i = 3; i < n - 3; i++) {
    const c = p[i] - (p[i - 3] + p[i + 3]) / 2
    q[i] = Number.isFinite(c) ? c : 0
  }
  return { q, v0, skin, board }
}

function sample(q: Float64Array, at: number): number {
  const i = Math.floor(at)
  if (i < 0 || i + 1 >= q.length) return 0
  const t = at - i
  return q[i] * (1 - t) + q[i + 1] * t
}

// Best shift of the string model in one strip, mm, or null when the strings do not stand out
function stripShift(
  q: Float64Array,
  v0: number,
  x: number,
  strings: readonly number[],
): number | null {
  // robust scale of the profile (at least 2 grey levels: a flat board is not noise-free)
  const abs = Float64Array.from(q, Math.abs).sort()
  const scale = Math.max(2, abs[abs.length >> 1])
  const rows = strings.map((s) => vOf(stringY(s, x)) - v0)
  // the board edge itself shows as a bright rim ~0.5 mm inside it, brighter than a
  // string: nothing within EDGE_KEEP of an edge counts, and one line can add at most CAP
  const lo = vOf(-half(x) + EDGE_KEEP) - v0
  const hi = vOf(half(x) - EDGE_KEEP) - v0
  const step = 0.25 // canonical px
  const steps = Math.round((SHIFT_RANGE * RES) / step)
  const score: number[] = []
  let best = -Infinity
  let bi = 0
  for (let k = -steps; k <= steps; k++) {
    let s = 0
    for (const r of rows) {
      const at = r + k * step
      if (at >= lo && at <= hi)
        s += Math.min(CAP * scale, Math.max(0, sample(q, at)))
    }
    score.push(s)
    if (s > best) {
      best = s
      bi = score.length - 1
    }
  }
  // each string must stand out on average, and the peak must not sit on the range limit
  if (best / scale / strings.length < 2 || bi === 0 || bi === score.length - 1)
    return null
  // centre of the top of the peak (a line is a few px wide, so the top is flat)
  let a = bi
  let b = bi
  while (a > 0 && score[a - 1] >= 0.9 * best) a--
  while (b < score.length - 1 && score[b + 1] >= 0.9 * best) b++
  let sw = 0
  let sk = 0
  for (let k = a; k <= b; k++) {
    sw += score[k]
    sk += score[k] * k
  }
  return ((sk / sw - steps) * step) / RES
}

// strings: which strings to read (all by default; a test leaves one out to judge it)
export function readNeck(
  canon: Canon,
  strings: readonly number[] = [1, 2, 3, 4, 5, 6],
): NeckReading {
  const bins: Bin[] = []
  const cover: number[] = []
  for (let f = 1; f <= FRETS; f++) {
    const a = fx(f - 1) + 1.8
    const b = fx(f) - 1.8
    const k = Math.max(1, Math.round((b - a) / 9))
    let skin = 0
    let board = 0
    for (let i = 0; i < k; i++) {
      const x0 = a + ((b - a) * i) / k
      const x1 = a + ((b - a) * (i + 1)) / k
      const st = strip(canon, x0, x1)
      if (!st) continue
      skin += st.skin
      board += st.board
      if (!st.q.length) continue
      const x = (x0 + x1) / 2
      const d = stripShift(st.q, st.v0, x, strings)
      if (d !== null) bins.push({ x, d })
    }
    cover.push(board ? skin / board : 0)
  }
  return { shift: fitShift(bins), cover }
}

// a + b x through the strips, robust to strips a finger edge pulled away
function fitShift(bins: Bin[]): StringShift | null {
  const xs = bins.map((b) => b.x)
  const ds = bins.map((b) => b.d)
  let shift: StringShift | null = null
  const fit = bins.length >= 6 ? ransacLine(xs, ds, 0.45) : null
  if (fit) {
    const inl = xs.filter((_, i) => fit.inliers[i])
    if (inl.length >= 6 && Math.max(...inl) - Math.min(...inl) >= 60)
      shift = { a: fit.p, b: fit.q }
  }
  if (!shift && bins.length >= 3) {
    const s = [...ds].sort((p, q) => p - q)
    shift = { a: s[s.length >> 1], b: 0 }
  }
  if (!shift) return null
  // keep the line inside the searched range over the board
  const b = Math.max(-0.008, Math.min(0.008, shift.b))
  const lo = Math.min(shift.a, shift.a + b * X12)
  const hi = Math.max(shift.a, shift.a + b * X12)
  if (hi > SHIFT_RANGE || lo < -SHIFT_RANGE) return null
  return { a: shift.a, b }
}
