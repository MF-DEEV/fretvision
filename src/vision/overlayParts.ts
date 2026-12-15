// Pure pieces of the overlay settings (note names, fret marks, the dot entrance) and
// the cached brush shapes the overlay is painted with

import {
  checkPath,
  crossPaths,
  ensoPath,
  stonePath,
  strokePath,
} from '../components/sumi/brush'

export const FRET_MARKS = [3, 5, 7, 9, 12]
const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
]
const STANDARD_OPEN = [64, 59, 55, 50, 45, 40]

export function noteName(
  string: number,
  fret: number,
  tuning: readonly number[] = STANDARD_OPEN,
): string {
  const midi = (tuning[string - 1] ?? STANDARD_OPEN[string - 1]) + fret
  return NOTE_NAMES[((midi % 12) + 12) % 12]
}

// The dot of a note that just became "now" grows in on a critically damped spring
// (no overshoot); with reduced motion it only fades
export const ENTER_MS = 180
export function entrance(
  ageMs: number,
  still: boolean,
): { scale: number; alpha: number } {
  if (!(ageMs >= 0) || !Number.isFinite(ageMs)) return { scale: 1, alpha: 1 }
  if (still) return { scale: 1, alpha: Math.min(1, ageMs / 120) }
  const w = 4.74 / ENTER_MS // reaches 95% at ENTER_MS
  const x = w * ageMs
  const s = 1 - (1 + x) * Math.exp(-x)
  return { scale: 0.55 + 0.45 * s, alpha: Math.min(1, ageMs / 90) }
}

// ---- Sumi ink for the canvas
// The marks are brush shapes (src/components/sumi/brush.ts) turned into Path2D once
// per seed and size bucket and kept in a small LRU cache, so a frame only places
// shapes it already has: no geometry and no randomness per frame. Every shape is
// stored in a unit space, so drawing it is one transform and a fill or two:
// - stone, ensō, check, cross: centred on (0, 0), radius 1 is the mark's radius
// - line: from (0, 0) to (1, 0), the brush 1 wide across it
// The builders' smooth outlines become polygons simplified to about a tenth of a
// pixel: they look the same and fill several times faster.

export type InkKind = 'stone' | 'enso' | 'check' | 'cross' | 'line'

type Poly = [number, number][]

export type InkShape = {
  kind: InkKind
  d: string // the outline in unit space, the Path2D's source
  path: Path2D | null // null where there is no Path2D (tests without a stub)
  // what gets a dark edge: the whole shape, but only the body of an ensō (its dry
  // hairs stay bare, an outlined hair is clutter)
  body: Poly[]
  // the body grown by an edge width (unit space, in steps of EDGE_STEP), filled dark
  // under the ink: a fill is several times cheaper than stroking the outline
  edges: Map<number, Path2D | null>
  // ensō: the clockwise angles from the top where the ink starts (the round head,
  // a little before 0) and ends (the dry tail), radians
  from: number
  to: number
}

// how many shapes stay cached: a neck and a busy song need about a hundred
export const INK_CACHE_MAX = 256
const shapes = new Map<string, InkShape>()

// the white ink of a stone covers this much of the mark's radius; its 2 px dark
// outline reaches about to the old dot's edge
export const STONE_INK = 0.93
// brush diameter of an ensō, of a check and of a cross, relative to their radius
const ENSO_WEIGHT = 0.2
const CHECK_WEIGHT = 0.3
const CROSS_WEIGHT = 0.24
// lines are cached by length over width in steps of 25 %, drawn a little stretched
const LINE_STEP = Math.log(1.25)
const LINE_WEIGHT = 4
// how far a polygon may stray from the smooth outline, px at the size it is built for
const MARK_TOL = 0.12
const LINE_TOL = 0.08
const EDGE_STEP = 0.005

// sizes in px snap to whole pixels, lines to their length/width step; a wild size
// from a degenerate view (NaN, Infinity, huge) is held to a shape that is cheap to
// build, and the mark is scaled to it when drawn
const MAX_MARK = 512
const MAX_LINE = 2000
export function inkBucket(kind: InkKind, size: number): number {
  const finite = Number.isFinite(size) ? size : 1
  if (kind === 'line')
    return Math.round(
      Math.log(Math.min(MAX_LINE, Math.max(1, finite))) / LINE_STEP,
    )
  return Math.min(MAX_MARK, Math.max(2, Math.round(finite)))
}

// The shape for a seed and a size (px radius; for a line its length over its width).
// Same inputs, same shape, from the cache while it holds it.
export function inkShape(kind: InkKind, seed: string, size: number): InkShape {
  const bucket = inkBucket(kind, size)
  const key = `${kind}|${seed}|${bucket}`
  const hit = shapes.get(key)
  if (hit) {
    // most recently used goes last; the oldest is the first to go
    shapes.delete(key)
    shapes.set(key, hit)
    return hit
  }
  const shape = buildInk(kind, seed, bucket)
  shapes.set(key, shape)
  if (shapes.size > INK_CACHE_MAX) {
    const oldest = shapes.keys().next().value
    if (oldest !== undefined) shapes.delete(oldest)
  }
  return shape
}

export const inkCacheSize = () => shapes.size
export const clearInkCache = () => shapes.clear()

const NUMBER = /-?\d*\.?\d+(?:e-?\d+)?/gi

// The polygons of a builder's path: its outlines are quadratic curves through the
// midpoints of the outline points, and those midpoints (every other pair) lie on it
function polygons(d: string): Poly[] {
  return d
    .split('M')
    .filter((sub) => sub.trim())
    .map((sub) => {
      const v = sub.match(NUMBER)?.map(Number) ?? []
      const poly: Poly = []
      for (let i = 0; i + 1 < v.length; i += 4) {
        const last = poly[poly.length - 1]
        if (!last || last[0] !== v[i] || last[1] !== v[i + 1])
          poly.push([v[i], v[i + 1]])
      }
      // the outline ends where it began: keep that point once
      const [a, z] = [poly[0], poly[poly.length - 1]]
      if (poly.length > 1 && a[0] === z[0] && a[1] === z[1]) poly.pop()
      return poly
    })
}

// Ramer-Douglas-Peucker: the fewest points that stay within `tol` of the line
function simplify(line: Poly, tol: number): Poly {
  if (line.length < 4) return line
  const keep = new Uint8Array(line.length)
  keep[0] = 1
  keep[line.length - 1] = 1
  const stack: [number, number][] = [[0, line.length - 1]]
  while (stack.length) {
    const [i, j] = stack.pop()!
    const [ax, ay] = line[i]
    const [bx, by] = line[j]
    const len = Math.hypot(bx - ax, by - ay)
    let far = -1
    let most = tol
    for (let k = i + 1; k < j; k++) {
      const [px, py] = line[k]
      const dist = len
        ? Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len
        : Math.hypot(px - ax, py - ay)
      if (dist > most) {
        most = dist
        far = k
      }
    }
    if (far < 0) continue
    keep[far] = 1
    stack.push([i, far], [far, j])
  }
  return line.filter((_, k) => keep[k])
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4

function toPath(polys: Poly[]): string {
  return polys
    .filter((p) => p.length >= 3)
    .map(
      (p) =>
        `M${r4(p[0][0])},${r4(p[0][1])}L` +
        p
          .slice(1)
          .map(([x, y]) => `${r4(x)},${r4(y)}`)
          .join(' ') +
        'Z',
    )
    .join(' ')
}

// a builder's path as simplified polygons moved into unit space by f
function unit(
  d: string,
  tol: number,
  f: (p: [number, number]) => [number, number],
) {
  return polygons(d).map((p) => simplify(p, tol).map(f))
}

function buildInk(kind: InkKind, seed: string, b: number): InkShape {
  let polys: Poly[]
  let body: Poly[] | null = null
  let from = 0
  let to = 0
  if (kind === 'stone') {
    // a stone is about 0.86 of its box across; scaled to an equivalent radius
    const target = b * STONE_INK
    const S = Math.max(4, Math.ceil((target * 2) / 0.86))
    const raw = polygons(
      stonePath({ width: S, height: S }, `overlay-stone:${seed}`).d,
    ).map((p) => simplify(p, MARK_TOL))
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const p of raw)
      for (const [x, y] of p) {
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
    const k = STONE_INK / (Math.sqrt((x1 - x0) * (y1 - y0)) / 2)
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    polys = raw.map((p) => p.map(([x, y]) => [(x - cx) * k, (y - cy) * k]))
  } else if (kind === 'enso') {
    // the centre line runs at radius b; turned so the brush lands at the top and
    // travels clockwise, like the countdown ring always did
    const w = Math.max(1.5, b * ENSO_WEIGHT)
    const S = 2 * (b + 0.95 * w + 0.5)
    const ink = ensoPath({ width: S, height: S }, `overlay-enso:${seed}`, {
      weight: w,
      sweep: 0.9,
    })
    const c = S / 2
    const [lx, ly] = ink.spine.match(NUMBER)?.map(Number) ?? [c, 0]
    const turn = -Math.PI / 2 - Math.atan2(ly - c, lx - c)
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    polys = unit(ink.d, MARK_TOL, ([x, y]) => {
      const u = (x - c) / b
      const v = (y - c) / b
      return [u * cos - v * sin, u * sin + v * cos]
    })
    body = polys.slice(0, 1)
    // where the ink lies around the circle: the head reaches a little behind the top
    const split = Math.PI * 1.9
    for (const p of polys)
      for (const [x, y] of p) {
        let a = Math.atan2(y, x) + Math.PI / 2
        a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
        if (a > split) a -= 2 * Math.PI
        from = Math.min(from, a)
        to = Math.max(to, a)
      }
  } else if (kind === 'check' || kind === 'cross') {
    // the box is 1.4 radii wide, so the mark spans about as far as the old glyphs
    const S = b * 1.4
    const box = { width: S, height: S }
    const inks =
      kind === 'check'
        ? [
            checkPath(
              box,
              `overlay-check:${seed}`,
              Math.max(2, b * CHECK_WEIGHT),
            ),
          ]
        : crossPaths(
            box,
            `overlay-cross:${seed}`,
            Math.max(2, b * CROSS_WEIGHT),
          )
    polys = unit(inks.map((i) => i.d).join(' '), MARK_TOL, ([x, y]) => [
      (x - S / 2) / b,
      (y - S / 2) / b,
    ])
  } else {
    const L = Math.exp(b * LINE_STEP) * LINE_WEIGHT
    const pad = LINE_WEIGHT * 1.5
    const H = LINE_WEIGHT * 4
    const ink = strokePath(
      {
        from: [pad, H / 2],
        to: [pad + L, H / 2],
        size: LINE_WEIGHT,
        wobble: 0.006,
        wobbleMax: LINE_WEIGHT * 0.35,
        head: LINE_WEIGHT * 1.2,
        tail: Math.min(L * 0.22, LINE_WEIGHT * 6),
        press: 0.2,
        lift: 0.2,
        breathe: 0.2,
      },
      { width: L + pad * 2, height: H },
      `overlay-line:${seed}`,
    )
    polys = unit(ink.d, LINE_TOL, ([x, y]) => [
      (x - pad) / L,
      (y - H / 2) / LINE_WEIGHT,
    ])
  }
  const d = toPath(polys)
  return {
    kind,
    d,
    path: typeof Path2D === 'function' ? new Path2D(d) : null,
    body: body ?? polys,
    edges: new Map(),
    from,
    to,
  }
}

// Each polygon pushed out by `by` along its vertex normals (the corners mitred up to
// twice that): a dark rim around the ink once the ink is filled on top
export function grow(polys: readonly Poly[], by: number): Poly[] {
  return polys.map((pts) => {
    const n = pts.length
    let area = 0
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pts[i]
      const [x1, y1] = pts[(i + 1) % n]
      area += x0 * y1 - x1 * y0
    }
    const out = area < 0 ? -1 : 1
    const normal = (a: [number, number], b: [number, number]) => {
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const len = Math.hypot(dx, dy) || 1
      return [(out * dy) / len, (-out * dx) / len]
    }
    return pts.map((p, i): [number, number] => {
      const [ax, ay] = normal(pts[(i + n - 1) % n], p)
      const [bx, bY] = normal(p, pts[(i + 1) % n])
      const mx = ax + bx
      const my = ay + bY
      const len = Math.hypot(mx, my)
      if (len < 1e-9) return [p[0] + ax * by, p[1] + ay * by]
      // the mitre: 1 / cos of half the turn, at most 2
      const k = by / Math.max(0.5, (mx * ax + my * ay) / len) / len
      return [p[0] + mx * k, p[1] + my * k]
    })
  })
}

function edgeOf(shape: InkShape, by: number): Path2D | null {
  const step = Math.max(1, Math.round(by / EDGE_STEP))
  let edge = shape.edges.get(step)
  if (edge === undefined) {
    edge =
      typeof Path2D === 'function'
        ? new Path2D(toPath(grow(shape.body, step * EDGE_STEP)))
        : null
    shape.edges.set(step, edge)
  }
  return edge
}

export type InkPaint = {
  fill: string
  // a dark edge this many px wide around the ink, so it reads on any picture
  outline?: number
  outlineColor?: string
  // the radius the edge is measured at (the mark at rest): a mark that grows in or
  // pulses scales its edge with it instead of building a new one every frame
  rest?: number
  // 0..1: only this much of an ensō, along the brush from the top (a countdown)
  reveal?: number
}

// One cached shape centred on (x, y) at radius r. Mirrored with the canvas, so a
// check still reads and an ensō still runs clockwise on a mirrored picture.
export function drawInk(
  ctx: CanvasRenderingContext2D,
  shape: InkShape,
  x: number,
  y: number,
  r: number,
  mirror: boolean,
  paint: InkPaint,
) {
  const path = shape.path
  if (!path || !(r > 0) || !Number.isFinite(r + x + y)) return
  const { reveal = 1 } = paint
  if (reveal <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(mirror ? -r : r, r)
  if (reveal < 1) {
    const start = -Math.PI / 2 + shape.from
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 2, start, start + reveal * (shape.to - shape.from))
    ctx.closePath()
    ctx.clip()
  }
  const edge = paint.outline
    ? edgeOf(shape, paint.outline / (paint.rest ?? r))
    : null
  if (edge) {
    ctx.fillStyle = paint.outlineColor ?? '#000000'
    ctx.fill(edge)
  }
  ctx.fillStyle = paint.fill
  ctx.fill(path)
  ctx.restore()
}

// One brush line from a to b, `width` px across: a cached line shape stretched by less
// than an eighth to the exact length. (Each line is its own small fill: one big path
// of all of them rasterises slower.)
export function drawInkLine(
  ctx: CanvasRenderingContext2D,
  seed: string,
  a: readonly [number, number],
  b: readonly [number, number],
  width: number,
) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy)
  if (!(len > 0 && width > 0 && Number.isFinite(len * width))) return
  const path = inkShape('line', seed, len / width).path
  if (!path) return
  const k = width / len
  ctx.save()
  ctx.transform(dx, dy, -dy * k, dx * k, a[0], a[1])
  ctx.fill(path)
  ctx.restore()
}
