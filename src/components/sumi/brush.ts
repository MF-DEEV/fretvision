import { getStroke } from 'perfect-freehand'

// Brush geometry for the Sumi look: every shape is a perfect-freehand outline of a
// seeded polyline, so it looks painted but is the same on every render and reload.
// All sizes are in CSS pixels of the box the shape is drawn for.

export type Vec = [number, number]
export type Rng = () => number

// One painted stroke: `d` is the filled outline (body plus dry hairs), `spine` the
// centre line a reveal mask follows and `reach` the mask width that covers it all.
export type Ink = { d: string; spine: string; reach: number }

// xmur3: a string to a 32-bit seed
export function hashSeed(text: string): number {
  let h = 1779033703 ^ text.length
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const seeded = (seed: string): Rng => mulberry32(hashSeed(seed))

const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng()
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const TAU = Math.PI * 2

export type BrushOptions = {
  // nominal brush diameter
  size: number
  thinning?: number
  smoothing?: number
  streamline?: number
  // how much the thickness breathes along the stroke, relative (0.25 = ±25 %)
  breathe?: number
  // wavelength scale of the breathing and wobble in px; strokes that share a period
  // and a seed share their texture, so a longer one is the same stroke painted further
  period?: number
  // centre line wobble as a fraction of the length, and its cap in px
  wobble?: number
  wobbleMax?: number
  // extra thickness where the brush lands, relative
  press?: number
  // how much the stroke thins towards its end, relative
  lift?: number
  // length of the round head and of the tail taper, px
  head?: number
  tail?: number
  // small irregularities of the edge, relative, and their spacing in px
  grain?: number
  grainCell?: number
  // dry hairs that split off near the tail
  dry?: number
  // how far the hairs reach past the end of the body, in brush diameters, or in px
  dryReach?: number
  dryLength?: number
  // 'hairs': thin hairs leave the body near its edges (thin strokes, the ensō);
  // 'strands': a fat stroke's end splits into a few strands (the practice barre)
  dryStyle?: 'hairs' | 'strands'
  // the shape of the tail taper (0..1 from the tip to the full width)
  tailEasing?: (t: number) => number
}

const DEFAULTS = {
  thinning: 0.55,
  smoothing: 0.6,
  streamline: 0.35,
  breathe: 0.25,
  wobble: 0.012,
  wobbleMax: Infinity,
  press: 0.12,
  lift: 0.12,
  grain: 0.04,
  dry: 0,
  dryReach: 1.2,
  dryStyle: 'hairs' as 'hairs' | 'strands',
  tailEasing: (t: number) => t,
}

// a guide the brush follows: `at(s)` is the point s px along it
type Guide = { length: number; at: (s: number) => Vec }

function lineGuide(a: Vec, b: Vec): Guide {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  return {
    length,
    at: (s) => {
      const t = length ? s / length : 0
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    },
  }
}

// a guide through several points, straight segments
function polyGuide(points: Vec[]): Guide {
  const lengths = points
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]))
  const length = lengths.reduce((a, b) => a + b, 0)
  return {
    length,
    at: (s) => {
      let rest = clamp(s, 0, length)
      for (let i = 0; i < lengths.length; i++) {
        if (rest <= lengths[i] || i === lengths.length - 1) {
          const t = lengths[i] ? rest / lengths[i] : 0
          const a = points[i]
          const b = points[i + 1]
          return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        }
        rest -= lengths[i]
      }
      return points[points.length - 1]
    },
  }
}

// smooth 1D value noise in [-1, 1] with a cell size in px
function valueNoise(rng: Rng, length: number, cell: number) {
  const count = Math.ceil(length / cell) + 3
  const knots = Array.from({ length: count }, () => rng() * 2 - 1)
  return (s: number) => {
    const x = Math.max(0, s / cell)
    const i = Math.floor(x)
    const f = x - i
    const k = (1 - Math.cos(f * Math.PI)) / 2
    const a = knots[Math.min(i, count - 1)]
    const b = knots[Math.min(i + 1, count - 1)]
    return a + (b - a) * k
  }
}

// a few slow sines with seeded phases, in about [-1, 1]
function swell(rng: Rng, freqs: number[], weights: number[]) {
  const phases = freqs.map(() => rng() * TAU)
  const total = weights.reduce((a, b) => a + b, 0)
  return (x: number) =>
    freqs.reduce(
      (sum, f, i) => sum + weights[i] * Math.sin(TAU * f * x + phases[i]),
      0,
    ) / total
}

type Painted = { outlines: Vec[][]; spine: Vec[]; reach: number }

// The core: walk the guide, wobble the centre line, let the pressure breathe and hand
// the points to perfect-freehand. Dry hairs are thin strokes that leave the body near
// its end.
function paint(guide: Guide, options: BrushOptions, rng: Rng): Painted {
  const o = { ...DEFAULTS, ...options }
  const L = Math.max(guide.length, 0.5)
  const size = o.size
  const period = o.period ?? L
  const head = o.head ?? size * 0.7
  const tail = o.tail ?? Math.min(L * 0.3, size * 4)

  const breath = swell(rng, [0.45, 1.15, 2.3], [0.55, 0.3, 0.15])
  const bend = swell(rng, [0.35, 0.9], [0.7, 0.3])
  const grain = valueNoise(rng, L, o.grainCell ?? Math.max(14, size * 2.2))
  const wobble = Math.min(o.wobble * L, o.wobbleMax)

  // with dry hairs the body ends a little early and the hairs carry on to the end
  const overhang =
    o.dryLength ?? Math.min(L * 0.12, size * o.dryReach * between(rng, 0.7, 1))
  const bodyEnd = o.dry > 0 ? L - overhang : L
  const step = clamp(L / 70, 1, 8)
  const count = Math.max(10, Math.ceil(bodyEnd / step))

  const centre = (s: number): Vec => {
    const p = guide.at(s)
    const q = guide.at(Math.min(L, s + 0.5))
    const r = guide.at(Math.max(0, s - 0.5))
    const dx = q[0] - r[0]
    const dy = q[1] - r[1]
    const n = Math.hypot(dx, dy) || 1
    const off = wobble * bend(s / period)
    return [p[0] - (dy / n) * off, p[1] + (dx / n) * off]
  }
  // relative thickness along the stroke, around 1
  const thickness = (s: number) => {
    const t = s / L
    return (
      1 +
      o.breathe * breath(s / period) +
      o.press * Math.exp(-((s / (size * 1.6 + L * 0.04)) ** 2)) -
      o.lift * t +
      o.grain * grain(s)
    )
  }
  const toPressure = (rel: number) =>
    clamp(0.5 + (rel - 1) / (2 * Math.max(o.thinning, 0.05)), 0.02, 1)

  const points: [number, number, number][] = []
  const spine: Vec[] = []
  let thickest = 0
  for (let i = 0; i <= count; i++) {
    const s = (bodyEnd * i) / count
    const c = centre(s)
    const rel = thickness(s)
    thickest = Math.max(thickest, rel)
    points.push([c[0], c[1], toPressure(rel)])
    spine.push(c)
  }

  const outlines: Vec[][] = []
  outlines.push(
    getStroke(points, {
      size,
      thinning: o.thinning,
      smoothing: o.smoothing,
      streamline: o.streamline,
      simulatePressure: false,
      last: true,
      start: head
        ? {
            taper: Math.min(head, bodyEnd * 0.3),
            easing: (t) => Math.sqrt(1 - (1 - t) ** 2),
          }
        : { cap: true, taper: 0 },
      end: tail
        ? { taper: Math.min(tail, bodyEnd * 0.6), easing: o.tailEasing }
        : { cap: true, taper: 0 },
    }) as Vec[],
  )

  // a thin stroke that runs beside the centre line at a lateral offset
  const offsetStroke = (
    s0: number,
    s1: number,
    offset: (t: number) => number,
    width: number,
    taper: [number, number],
  ) => {
    const n = Math.max(6, Math.ceil((s1 - s0) / step))
    const line: [number, number, number][] = []
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const s = s0 + (s1 - s0) * t
      const c = centre(Math.min(s, L))
      const q = centre(Math.min(L, s + 0.5))
      const r = centre(Math.max(0, Math.min(s, L) - 0.5))
      const dx = q[0] - r[0]
      const dy = q[1] - r[1]
      const len = Math.hypot(dx, dy) || 1
      const off = offset(t)
      line.push([c[0] - (dy / len) * off, c[1] + (dx / len) * off, 0.5])
    }
    return getStroke(line, {
      size: width,
      thinning: 0.3,
      smoothing: 0.5,
      streamline: 0.3,
      simulatePressure: false,
      last: true,
      start: taper[0] ? { taper: taper[0] } : { cap: true, taper: 0 },
      end: { taper: taper[1] },
    }) as Vec[]
  }

  let spread = 0
  if (o.dryStyle === 'strands') {
    // the end of a loaded brush splits into a few strands: mostly short and uneven,
    // one of them, near an edge, drawn out into a longer wisp
    const local = size * thickness(bodyEnd)
    const wisp = rng() < 0.5 ? 0 : o.dry - 1
    for (let h = 0; h < o.dry; h++) {
      const slot = (h + 0.5) / o.dry - 0.5 + between(rng, -0.08, 0.08) / o.dry
      const lane = slot * 0.8 * local
      const width =
        ((local * 0.9) / o.dry) *
        between(rng, 0.55, 1.15) *
        (h === wisp ? 0.6 : 1)
      const s0 = Math.max(0, bodyEnd - Math.min(size * 0.8, tail + 4))
      const reach = h === wisp ? between(rng, 0.8, 1) : rng() ** 1.6 * 0.6
      const s1 = bodyEnd + overhang * Math.max(0.08, reach)
      const fan = lane * between(rng, 0.02, 0.1)
      spread = Math.max(spread, Math.abs(lane + fan) * 2 + width)
      outlines.push(
        offsetStroke(s0, s1, (t) => lane + fan * t * t, width, [
          0,
          (s1 - s0) * (h === wisp ? 0.55 : between(rng, 0.25, 0.4)),
        ]),
      )
    }
  }
  // dry hairs leave the body near the edges and run on past its end
  for (let h = 0; o.dryStyle === 'hairs' && h < o.dry; h++) {
    const s1 = L - overhang * between(rng, 0, 0.35)
    const s0 = Math.max(L * 0.4, bodyEnd - Math.max(size * 1.6, L * 0.12))
    const local = size * thickness(s0)
    const side = h % 2 ? 1 : -1
    const off0 = side * local * between(rng, 0.12, 0.38)
    const off1 = off0 + side * size * between(rng, 0, 0.1)
    spread = Math.max(spread, Math.abs(off1) * 2 + size * 0.3)
    outlines.push(
      offsetStroke(
        s0,
        s1,
        (t) => off0 + (off1 - off0) * t,
        Math.max(0.5, size * between(rng, 0.09, 0.17)),
        [(s1 - s0) * 0.35, (s1 - s0) * 0.55],
      ),
    )
  }

  return {
    outlines: outlines.filter((p) => p.length > 3),
    spine,
    reach: size * (1 + o.thinning) * thickest + spread + 2,
  }
}

// ---- output

const round = (v: number, digits: number) => {
  const k = 10 ** digits
  return Math.round(v * k) / k
}

// A closed smooth outline: quadratic curves through the midpoints, each outline point
// a control point. (The README's version chains T commands, whose reflected control
// points pile up rounding errors into a visible zigzag on curved strokes.)
function outlineToPath(points: Vec[], digits: number): string {
  if (points.length < 4) return ''
  const r = (v: number) => round(v, digits)
  const n = points.length
  const mid = (i: number) => {
    const a = points[i % n]
    const b = points[(i + 1) % n]
    return `${r((a[0] + b[0]) / 2)},${r((a[1] + b[1]) / 2)}`
  }
  let d = `M${mid(0)}Q`
  for (let i = 1; i <= n; i++) {
    const p = points[i % n]
    d += `${r(p[0])},${r(p[1])} ${mid(i)} `
  }
  return d.trimEnd() + 'Z'
}

function spineToPath(points: Vec[], digits: number): string {
  return points
    .map(
      (p, i) => `${i ? 'L' : 'M'}${round(p[0], digits)},${round(p[1], digits)}`,
    )
    .join('')
}

export type Box = { width: number; height: number }

// keep a painted shape inside its box: shift it in, and if it is still too big,
// scale it about the box centre (per axis, so a long rule keeps its length)
function fitInto(shapes: Painted[], box: Box, pad = 0.5) {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const shape of shapes)
    for (const line of shape.outlines)
      for (const [x, y] of line) {
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
  if (!Number.isFinite(x0)) return
  const axis = (lo: number, hi: number, size: number) => {
    const room = size - pad * 2
    const span = hi - lo
    if (span > room) {
      const k = room / span
      return (v: number) => pad + (v - lo) * k
    }
    const shift = lo < pad ? pad - lo : hi > size - pad ? size - pad - hi : 0
    return (v: number) => v + shift
  }
  const fx = axis(x0, x1, box.width)
  const fy = axis(y0, y1, box.height)
  const map = (p: Vec): Vec => [fx(p[0]), fy(p[1])]
  for (const shape of shapes) {
    shape.outlines = shape.outlines.map((line) => line.map(map))
    shape.spine = shape.spine.map(map)
  }
}

function toInk(shape: Painted, digits: number): Ink {
  return {
    d: shape.outlines.map((line) => outlineToPath(line, digits)).join(' '),
    spine: spineToPath(shape.spine, digits),
    reach: round(shape.reach, 1),
  }
}

// Decimal places of the path numbers: 2 for small boxes, 1 for large ones by default.
// A very wide thin stroke (a fingerprint's strings) can ask for more.
export type Precision = { digits?: number }

const digitsFor = (box: Box, digits?: number) =>
  digits ?? (Math.max(box.width, box.height) > 96 ? 1 : 2)

// ---- builders

export type StrokeSpec = BrushOptions & Precision & { from: Vec; to: Vec }

// One straight-ish stroke from `from` to `to` inside `box`
export function strokePath(spec: StrokeSpec, box: Box, seed: string): Ink {
  const rng = seeded(seed)
  const shape = paint(lineGuide(spec.from, spec.to), spec, rng)
  fitInto([shape], box)
  return toInk(shape, digitsFor(box, spec.digits))
}

export type RuleOptions = Precision & {
  weight?: number
  orientation?: 'horizontal' | 'vertical'
  // the breathing period, px; defaults to the rule's length
  period?: number
  dry?: number
}

// A divider: one stroke along the box's long axis, painted left to right or top
// to bottom, with a round head and a pointed tail
export function rulePath(box: Box, seed: string, options: RuleOptions = {}) {
  const {
    weight = 2,
    orientation = 'horizontal',
    period,
    dry = 0,
    digits,
  } = options
  const horizontal = orientation === 'horizontal'
  const length = horizontal ? box.width : box.height
  const cross = horizontal ? box.height : box.width
  const mid = cross / 2
  const inset = Math.min(weight * 0.6, length * 0.05)
  const from: Vec = horizontal ? [inset, mid] : [mid, inset]
  const to: Vec = horizontal ? [length - inset, mid] : [mid, length - inset]
  return strokePath(
    {
      from,
      to,
      size: weight,
      period,
      wobble: 0.01,
      wobbleMax: Math.max(0, (cross - weight * 1.8) / 2),
      head: weight * 1.5,
      tail: Math.min(length * 0.22, 64),
      press: 0.18,
      lift: 0.15,
      dry,
      digits,
    },
    box,
    seed,
  )
}

export type FrameOptions = Precision & {
  weight?: number
  // distance from the box edge to the frame's lines; the corners overshoot into it
  margin?: number
}

// Four strokes around a box that don't quite meet: each side starts and ends a few
// px before or past its corners. Horizontal sides run left to right, vertical ones
// top to bottom, like a brush would paint them.
export function framePaths(
  box: Box,
  seed: string,
  options: FrameOptions = {},
): Ink[] {
  const { weight = 1.6, margin = 6 } = options
  const rng = seeded(seed)
  const x0 = margin
  const y0 = margin
  const x1 = box.width - margin
  const y1 = box.height - margin
  const jitter = Math.max(0, Math.min(5, margin - weight * 1.2))
  const ends = () => [
    between(rng, -0.7, 1) * jitter,
    between(rng, -0.9, 1) * jitter,
  ]
  const sides: [Vec, Vec, number][] = []
  {
    const [a, b] = ends()
    sides.push([[x0 - a, y0], [x1 + b, y0], x1 - x0])
  }
  {
    const [a, b] = ends()
    sides.push([[x1, y0 - a], [x1, y1 + b], y1 - y0])
  }
  {
    const [a, b] = ends()
    sides.push([[x0 - a, y1], [x1 + b, y1], x1 - x0])
  }
  {
    const [a, b] = ends()
    sides.push([[x0, y0 - a], [x0, y1 + b], y1 - y0])
  }
  const painted = sides.map(([from, to, length], i) => {
    const side = seeded(`${seed}:${i}`)
    return paint(
      lineGuide(from, to),
      {
        size: weight * between(side, 0.85, 1.2),
        wobble: 0.008,
        wobbleMax: Math.max(0, Math.min(1.6, margin - weight * 1.4)),
        head: weight * 1.2,
        tail: Math.min(length * 0.34, 90),
        press: 0.35,
        lift: 0.32,
        breathe: 0.3,
      },
      side,
    )
  })
  fitInto(painted, box)
  return painted.map((shape) => toInk(shape, digitsFor(box, options.digits)))
}

export type SwatchOptions = Precision & {
  // how far the ink reaches past the element on each side, px
  overflowX?: number
  overflowY?: number
  // px of the dry end, where the bristles run out; about a fifth of the length
  dryLength?: number
  // paint right to left: the head on the right, the dry end on the left (a primary
  // action that points back)
  reverse?: boolean
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / Math.max(b - a, 1e-6), 0, 1)
  return t * t * (3 - 2 * t)
}

// A filled brush swatch for a box (a button, a label), painted like the logo's barre:
// a slight rise, a round head, a body that breathes and thins a little to the right.
// Hosts close to square get an ink stone, small ones a single clean stroke, tall ones
// are brushed top to bottom; the rest are a dry brush, see bristles.
export function swatchPath(
  box: Box,
  seed: string,
  options: SwatchOptions = {},
): Ink {
  const { width, height } = box
  const ox = Math.max(0, options.overflowX ?? 0)
  const oy = Math.max(0, options.overflowY ?? 0)
  const innerW = width - ox * 2
  const innerH = height - oy * 2
  if (innerH > innerW * 1.6)
    return transposed(
      box,
      (turned) =>
        swatchShape(turned, seed, {
          ...options,
          overflowX: oy,
          overflowY: ox,
        }),
      options.digits,
    )
  if (innerW < innerH * 1.35) return stonePath(box, seed, options)
  const shape = swatchShape(box, seed, options)
  return toInk(
    options.reverse ? mirrored(shape, width) : shape,
    digitsFor(box, options.digits),
  )
}

// a shape painted the other way round: x flipped across the box
function mirrored(shape: Painted, width: number): Painted {
  const flip = (p: Vec): Vec => [width - p[0], p[1]]
  return {
    outlines: shape.outlines.map((line) => line.map(flip)),
    spine: shape.spine.map(flip),
    reach: shape.reach,
  }
}

function swatchShape(box: Box, seed: string, options: SwatchOptions): Painted {
  const { width, height } = box
  const ox = Math.max(0, options.overflowX ?? 0)
  const oy = Math.max(0, options.overflowY ?? 0)
  const innerW = width - ox * 2
  const innerH = height - oy * 2
  const rng = seeded(seed)
  const D = innerH * 0.98
  const rise = Math.min(innerW * 0.025, oy * 1.2 + innerH * 0.04)
  const tilt = between(rng, 0.6, 1) * rise
  const mid = height / 2
  if (innerW < 48 || innerH < 30) {
    // a switch track, a key, a tooltip, a badge: no dry end, a clean rounded taper
    const shape = paint(
      lineGuide([D * 0.5 + 0.5, mid + tilt / 2], [width - 0.5, mid - tilt / 2]),
      {
        size: D,
        thinning: 0.4,
        smoothing: 0.7,
        streamline: 0.4,
        breathe: 0.05,
        wobble: 0,
        head: 0,
        tail: D * 0.7,
        tailEasing: (t) => Math.sqrt(t),
        press: 0.04,
        lift: 0.1,
        grain: 0.02,
      },
      rng,
    )
    fitInto([shape], box)
    return shape
  }
  const L = width - 1
  const shape = bristles(rng, {
    x0: 0.5,
    x1: width - 0.5,
    mid,
    tilt,
    D,
    bowAmp: Math.min(L * 0.006, oy * 0.6),
    dryLength: options.dryLength,
    // past this x the label has ended (overflow plus some padding)
    labelEnd: width - ox - 7,
    n: clamp(Math.round(L / 40 + D / 14), 6, 9),
    hair: [0.34, 0.46],
  })
  fitInto([shape], box)
  return shape
}

// A wash behind a box of any shape: a row, a bar of tab, a loop range, a tooltip, a
// badge, a selected toggle. Never a stone, never the primary's round-headed stroke:
// a box taller than a comfortable stroke is painted as a block of two to four
// overlapping passes, and a tall narrow one is brushed top to bottom. The bristles are
// finer than a button's, so a tall host doesn't get chunky strands.
export function washPath(
  box: Box,
  seed: string,
  options: SwatchOptions = {},
): Ink {
  const ox = Math.max(0, options.overflowX ?? 0)
  const oy = Math.max(0, options.overflowY ?? 0)
  const innerW = box.width - ox * 2
  const innerH = box.height - oy * 2
  if (innerH > innerW * 1.6)
    return transposed(
      box,
      (turned) =>
        washShape(turned, seed, { ...options, overflowX: oy, overflowY: ox }),
      options.digits,
    )
  return toInk(washShape(box, seed, options), digitsFor(box, options.digits))
}

function washShape(box: Box, seed: string, options: SwatchOptions): Painted {
  const { width, height } = box
  const ox = Math.max(0, options.overflowX ?? 0)
  const oy = Math.max(0, options.overflowY ?? 0)
  const innerW = Math.max(1, width - ox * 2)
  const innerH = Math.max(1, height - oy * 2)
  // a pass is at most about a third as thick as it is long (18-44 px), so a square
  // box gets a few strokes laid one under the other, not one round blob
  const passes = clamp(Math.round(innerH / clamp(innerW * 0.36, 18, 44)), 1, 5)
  const band = innerH / passes
  const shapes: Painted[] = []
  for (let i = 0; i < passes; i++) {
    const rng = seeded(`${seed}:${i}`)
    const D = Math.min(innerH * 0.98, band * (passes > 1 ? 1.45 : 0.98))
    const mid = oy + band * (i + 0.5) + between(rng, -0.08, 0.08) * band
    // each pass lands and lifts a little apart from the others
    const stagger = ox * 0.6 + Math.min(innerW * 0.04, 6)
    const x0 = 0.5 + between(rng, 0, stagger)
    const x1 = width - 0.5 - between(rng, 0, stagger)
    const L = x1 - x0
    const tilt = between(rng, -0.5, 1) * Math.min(L * 0.02, band * 0.12)
    if (L < 14 || D < 6) {
      shapes.push(
        paint(
          lineGuide([x0 + D * 0.5, mid + tilt / 2], [x1, mid - tilt / 2]),
          {
            size: D,
            thinning: 0.4,
            smoothing: 0.7,
            streamline: 0.4,
            breathe: 0.05,
            wobble: 0,
            head: 0,
            tail: Math.min(D * 0.7, L * 0.4),
            tailEasing: (t) => Math.sqrt(t),
            press: 0.04,
            lift: 0.1,
            grain: 0.02,
          },
          rng,
        ),
      )
      continue
    }
    shapes.push(
      bristles(rng, {
        x0,
        x1,
        mid,
        tilt,
        D,
        bowAmp: Math.min(L * 0.005, band * 0.08),
        dryLength: options.dryLength,
        // whatever sits on the wash (a label, a row) keeps solid ink under it
        labelEnd: width - ox - 6,
        n: clamp(Math.round(D / 4.5 + L / 120), 5, 12),
        hair: [0.22, 0.32],
        head: 'ragged',
        dryMax: Math.max(8, Math.min(D * 0.8, L * 0.12)),
      }),
    )
  }
  const shape: Painted = {
    outlines: shapes.flatMap((s) => s.outlines),
    spine: shapes[Math.floor(passes / 2)].spine,
    reach: Math.max(...shapes.map((s) => s.reach)) + band * (passes - 1),
  }
  fitInto([shape], box)
  return shape
}

// Paint a shape for a box turned on its side, then turn it back: a stroke along a
// tall box runs from the top down
function transposed(
  box: Box,
  build: (turned: Box) => Painted,
  digits?: number,
): Ink {
  const shape = build({ width: box.height, height: box.width })
  const swap = (p: Vec): Vec => [p[1], p[0]]
  return toInk(
    {
      outlines: shape.outlines.map((line) => line.map(swap)),
      spine: shape.spine.map(swap),
      reach: shape.reach,
    },
    digitsFor(box, digits),
  )
}

type BristleSpec = {
  x0: number
  x1: number
  mid: number
  tilt: number
  D: number
  bowAmp: number
  dryLength?: number
  // where the label behind which the middle bristles keep their ink ends, if any
  labelEnd: number | null
  n: number
  // bristle diameter range, as a fraction of the stroke
  hair: [number, number]
  // 'press': the brush lands in one round press (a swatch's head); 'ragged': the
  // bristles touch down one by one, so the start is as dry as the end (a wash)
  head?: 'press' | 'ragged'
  // the longest dry end in px
  dryMax?: number
}

// The dry brush: overlapping bristle strokes laid side by side. Through the head and
// the body they overlap into one solid stroke whose width breathes; over the last
// fifth or so they run dry one by one: the outer ones stop first and taper to a point,
// the middle ones (behind a label) carry on, one or two run a little longer and drift
// apart, leaving thin gaps and scratchy streaks.
function bristles(rng: Rng, o: BristleSpec): Painted {
  const { x0, x1, mid, tilt, D, bowAmp, labelEnd, n } = o
  const R = D / 2
  const L = x1 - x0
  const dry = clamp(
    o.dryLength ?? L * between(rng, 0.17, 0.26),
    6,
    Math.min(L * 0.32, o.dryMax ?? Infinity),
  )
  const ragged = o.head === 'ragged'

  const breath = swell(rng, [0.6, 1.4, 2.6], [0.55, 0.3, 0.15])
  const bow = swell(rng, [0.4, 0.9], [0.7, 0.3])
  // the centre line and the body's half-width factor at x
  const centreY = (x: number) => {
    const t = (x - x0) / L
    return mid + tilt * (0.5 - t) + bowAmp * bow(t)
  }
  const spread = (x: number) => {
    const t = (x - x0) / L
    return 1 + 0.06 * breath(t) - 0.08 * t
  }

  const spine: Vec[] = Array.from({ length: 24 }, (_, k) => {
    const x = x0 + R + ((x1 - x0 - R) * k) / 23
    return [x, centreY(x)]
  })
  const lanes = Array.from({ length: n }, (_, i) => {
    // lanes from edge to edge: the outer bristles draw the stroke's edges
    const u = clamp(
      (i / (n - 1) - 0.5) * 2 + between(rng, -0.3, 0.3) / n,
      -1,
      1,
    )
    return { u, d: D * between(rng, o.hair[0], o.hair[1]) }
  })
  // the order they run out in: outer ones tend to go first, but not strictly; the
  // ends are spread over the dry part so no two stop at the same place
  const rank = lanes
    .map((lane, i) => ({ i, key: 0.6 * Math.abs(lane.u) + 0.4 * rng() }))
    .sort((p, q) => q.key - p.key)
    .map((entry) => entry.i)
  const outlines: Vec[][] = []
  rank.forEach((i, k) => {
    const { u, d } = lanes[i]
    const lane = u * (R - d / 2)
    // the bristles start inside the head's round press, which draws the head
    const start = ragged
      ? x0 + d / 2 + between(rng, 0, Math.min(L * 0.1, D * 0.6))
      : x0 + R * (between(rng, 0.8, 1) + 0.6 * Math.abs(u))
    // the middle ones lie behind the label and keep their ink until it ends
    const centre = labelEnd !== null && Math.abs(u) < 0.35
    const long = k >= n - 2 && rng() < 0.8
    const slot = (k + between(rng, 0.1, 0.9)) / n
    let end = long
      ? x1 - dry * between(rng, 0, 0.05)
      : x1 - dry * (1.05 - 0.95 * slot)
    if (centre)
      end = Math.max(end, Math.min(x1 - 1, labelEnd + 4 + dry * 0.3 * rng()))
    end = clamp(end, start + d, x1)
    const drift = long ? Math.sign(u || 1) * D * between(rng, 0.03, 0.09) : 0
    // each bristle runs dry towards its own end: it thins to a hair, drifts a little
    // away from its neighbours and only then lifts off, so the ends are streaks, not
    // teeth; a middle one starts drying only once the label has ended
    const dryLen = Math.min(
      (end - start) * 0.6,
      Math.max(dry * between(rng, 0.7, 1), D * 0.7),
    )
    const from = centre ? Math.max(end - dryLen, labelEnd) : end - dryLen
    const taper = Math.max(
      3,
      Math.min(end - from, dryLen) * between(rng, 0.35, 0.6),
    )
    const wiggle = swell(rng, [0.8, 1.9], [0.6, 0.4])
    const wiggleAmp = D * 0.012
    const step = clamp(L / 60, 1.5, 6)
    const count = Math.max(8, Math.ceil((end - start) / step))
    const points: [number, number, number][] = []
    for (let k = 0; k <= count; k++) {
      const x = start + ((end - start) * k) / count
      const t = (x - x0) / L
      const run = smoothstep(from, end, x)
      const y =
        centreY(x) +
        lane * spread(x) * (1 + 0.45 * run) +
        drift * run * run +
        wiggleAmp * wiggle(t)
      const rel = (1 - 0.86 * run ** 0.45) * (1 + 0.05 * breath(t * 3 + i))
      points.push([x, y, clamp(0.5 + (rel - 1) / 1.8, 0.02, 1)])
    }
    const outline = getStroke(points, {
      size: d,
      thinning: 0.9,
      smoothing: 0.6,
      streamline: 0.3,
      simulatePressure: false,
      last: true,
      // each bristle touches down with a round tip, a press or not
      start: { cap: true, taper: 0 },
      end: { taper, easing: (t) => t },
    }) as Vec[]
    if (outline.length > 3) outlines.push(outline)
  })
  if (ragged) return { outlines, spine, reach: D * 1.3 + 4 }
  // the head: where the brush lands it is one full round press, not separate hairs,
  // exactly as wide as the bristles lie together behind it
  const headWidth =
    2 *
    Math.max(
      ...lanes.map(
        ({ u, d }) => Math.abs(u) * (R - d / 2) * spread(x0 + R * 2) + d / 2,
      ),
    )
  const headEnd = x0 + Math.min(D * 2, L * 0.45)
  const head = getStroke(
    Array.from({ length: 9 }, (_, k): [number, number, number] => {
      const x = x0 + R + ((headEnd - x0 - R) * k) / 8
      return [x, centreY(x), 0.5]
    }),
    {
      size: headWidth,
      thinning: 0,
      smoothing: 0.7,
      streamline: 0.3,
      simulatePressure: false,
      last: true,
      start: { cap: true, taper: 0 },
      end: { taper: D * 1.1 },
    },
  ) as Vec[]
  if (head.length > 3) outlines.unshift(head)
  return { outlines, spine, reach: D * 1.3 + 4 }
}

export type LoopOptions = Precision & {
  weight?: number
  // distance from the box edge to the loop's line
  margin?: number
  // the gap and the dry end on the left (a secondary action that points back)
  reverse?: boolean
}

// An open brush loop around a button, an ensō stretched to a stadium: the brush lands
// just below the middle of the right end, travels along the bottom, round the left
// end, along the top and down the right end again, and lifts with a dry tail short of
// where it began, leaving a small gap that points forward (back, when reversed).
export function loopPath(
  box: Box,
  seed: string,
  options: LoopOptions = {},
): Ink {
  const { weight = 2, margin = 4, reverse = false } = options
  const rng = seeded(seed)
  const x0 = margin
  const x1 = box.width - margin
  const cy = box.height / 2
  const r = Math.max(2, Math.min(box.height / 2 - margin, (x1 - x0) / 2))
  const straight = Math.max(0, x1 - x0 - r * 2)
  const half = Math.PI * r
  const perimeter = straight * 2 + half * 2
  const gap = clamp(perimeter * between(rng, 0.06, 0.09), 8, 28)
  const length = perimeter - gap
  const lumpy = swell(rng, [1.5, 3.5], [0.6, 0.4])
  // the tail passes a hair outside the head, like an ensō that does not close
  const drift = between(rng, 0.6, 1.2)
  const right = x1 - r
  const left = x0 + r
  // the point u px along the stadium, from the middle of the right end, downwards
  const onStadium = (u: number): Vec => {
    let rest = ((u % perimeter) + perimeter) % perimeter
    if (rest < half / 2) {
      const a = rest / r
      return [right + Math.cos(a) * r, cy + Math.sin(a) * r]
    }
    rest -= half / 2
    if (rest < straight) return [right - rest, cy + r]
    rest -= straight
    if (rest < half) {
      const a = Math.PI / 2 + rest / r
      return [left + Math.cos(a) * r, cy + Math.sin(a) * r]
    }
    rest -= half
    if (rest < straight) return [left + rest, cy - r]
    rest -= straight
    const a = -Math.PI / 2 + rest / r
    return [right + Math.cos(a) * r, cy + Math.sin(a) * r]
  }
  const guide: Guide = {
    length,
    at: (s) => {
      const u = gap / 2 + s
      const p = onStadium(u)
      const q = onStadium(u + 0.5)
      const dx = q[0] - p[0]
      const dy = q[1] - p[1]
      const n = Math.hypot(dx, dy) || 1
      // the line drifts a little across itself, so the tail passes beside the head
      const off = drift * (s / length - 0.35) + 0.5 * lumpy(s / length)
      return [p[0] - (dy / n) * off, p[1] + (dx / n) * off]
    },
  }
  const shape = paint(
    guide,
    {
      size: weight,
      breathe: 0.25,
      wobble: 0,
      head: weight * 1.2,
      tail: Math.min(length * 0.2, 60),
      press: 0.35,
      lift: 0.3,
      grain: 0.04,
      dry: 2,
      dryReach: 1.4,
    },
    rng,
  )
  fitInto([shape], box)
  return toInk(
    reverse ? mirrored(shape, box.width) : shape,
    digitsFor(box, options.digits),
  )
}

export type SealOptions = Precision & {
  weight?: number
  margin?: number
}

// A seal, the outline of a hanko stamp: four heavier strokes that meet squarely,
// overlapping a little at the corners, the ink pressed unevenly, and one corner
// broken where the stamp didn't take
export function sealPaths(
  box: Box,
  seed: string,
  options: SealOptions = {},
): Ink[] {
  const { weight = 2.4, margin = 5 } = options
  const rng = seeded(seed)
  const x0 = margin
  const y0 = margin
  const x1 = box.width - margin
  const y1 = box.height - margin
  const shortest = Math.min(x1 - x0, y1 - y0)
  // corners: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left
  const broken = Math.floor(rng() * 4)
  const reach = (corner: number) =>
    corner === broken
      ? -Math.min(shortest * 0.3, between(rng, 5, 9))
      : weight * between(rng, 0.2, 0.6)
  const sides: [Vec, Vec, number][] = [
    [[x0 - reach(0), y0], [x1 + reach(1), y0], x1 - x0],
    [[x1, y0 - reach(1)], [x1, y1 + reach(2)], y1 - y0],
    [[x0 - reach(3), y1], [x1 + reach(2), y1], x1 - x0],
    [[x0, y0 - reach(0)], [x0, y1 + reach(3)], y1 - y0],
  ]
  const painted = sides.map(([from, to, length], i) => {
    const side = seeded(`${seed}:${i}`)
    return paint(
      lineGuide(from, to),
      {
        size: weight * between(side, 0.9, 1.12),
        thinning: 0.4,
        wobble: 0.004,
        wobbleMax: Math.max(0, Math.min(0.8, margin - weight)),
        head: weight * 0.5,
        tail: Math.min(length * 0.08, weight * 2),
        press: 0.1,
        lift: 0.08,
        breathe: 0.16,
        grain: 0.14,
        grainCell: Math.max(4, weight * 2.5),
      },
      side,
    )
  })
  fitInto(painted, box)
  return painted.map((shape) => toInk(shape, digitsFor(box, options.digits)))
}

export type EnsoOptions = Precision & {
  weight?: number
  // 0..1 of a full turn the brush travels; an ensō stays open
  sweep?: number
}

// An almost closed circle: the brush lands at the lower left, travels clockwise over
// the top and lifts with a dry tail short of where it began
export function ensoPath(
  box: Box,
  seed: string,
  options: EnsoOptions = {},
): Ink {
  const rng = seeded(seed)
  const size = Math.min(box.width, box.height)
  const weight = options.weight ?? Math.max(1.5, size * 0.085)
  // a small ensō (a status dot) travels further and keeps more ink to its end, or at
  // 10-16 px it reads as a loose arc; it still stays open
  const small = size <= 20
  const sweep =
    (options.sweep ??
      (small ? between(rng, 0.93, 0.96) : between(rng, 0.86, 0.93))) * TAU
  const start = between(rng, 0.62, 0.82) * Math.PI
  const R = size / 2 - weight * 0.95 - 0.5
  const cx = box.width / 2
  const cy = box.height / 2
  const squash = between(rng, -0.035, 0.035)
  const lumpy = swell(rng, [1, 2, 3], [0.55, 0.3, 0.15])
  const length = R * sweep
  const guide: Guide = {
    length,
    at: (s) => {
      const t = s / length
      const angle = start + sweep * t
      const r = R * (1 + 0.03 * lumpy(t) - 0.025 * t)
      return [
        cx + Math.cos(angle) * r * (1 + squash),
        cy + Math.sin(angle) * r * (1 - squash),
      ]
    },
  }
  const shape = paint(
    guide,
    {
      size: weight,
      breathe: small ? 0.14 : 0.22,
      wobble: 0,
      head: weight * 0.9,
      tail: length * (small ? 0.14 : 0.3),
      press: small ? 0.18 : 0.3,
      lift: small ? 0.2 : 0.38,
      grain: 0.05,
      dry: size >= 28 ? 3 : 0,
    },
    rng,
  )
  fitInto([shape], box)
  return toInk(shape, digitsFor(box, options.digits))
}

// An ink stone: the brush pressed down and dragged a hair, a round blob, a little
// egg-shaped, with slightly uneven sides (the logo's finger dots)
export function stonePath(
  box: Box,
  seed: string,
  options: Precision = {},
): Ink {
  const rng = seeded(seed)
  const size = Math.min(box.width, box.height)
  const D = size * 0.8
  const cx = box.width / 2
  const cy = box.height / 2
  // a stone in a wide box is pressed along it
  const angle =
    box.width > box.height * 1.05 ? between(rng, -0.25, 0.25) : rng() * TAU
  const half =
    size * between(rng, 0.04, 0.08) + Math.max(box.width - size, 0) * 0.5
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const bend = between(rng, -0.05, 0.05) * size
  const guide: Vec[] = [
    [cx - ux * half, cy - uy * half],
    [cx - uy * bend, cy + ux * bend],
    [cx + ux * half, cy + uy * half],
  ]
  const shape = paint(
    polyGuide(guide),
    {
      size: D,
      thinning: 0.5,
      smoothing: 0.75,
      streamline: 0.2,
      breathe: 0.05,
      wobble: 0,
      head: 0,
      tail: 0,
      press: 0.1,
      lift: 0.16,
      grain: 0.055,
      grainCell: Math.max(1.5, size * 0.08),
    },
    rng,
  )
  fitInto([shape], box)
  return toInk(shape, digitsFor(box, options.digits))
}

// A check painted in one movement: a short press down to the right, then a long
// flick up that lifts to a point
export function checkPath(
  box: Box,
  seed: string,
  weight?: number,
  options: Precision = {},
): Ink {
  const rng = seeded(seed)
  const { width: w, height: h } = box
  const size = weight ?? Math.max(1.5, Math.min(w, h) * 0.12)
  const jit = () => between(rng, -0.025, 0.025)
  const points: Vec[] = [
    [w * (0.17 + jit()), h * (0.52 + jit())],
    [w * (0.4 + jit()), h * (0.76 + jit())],
    [w * (0.85 + jit()), h * (0.2 + jit())],
  ]
  const shape = paint(
    polyGuide(points),
    {
      size,
      breathe: 0.15,
      wobble: 0.01,
      head: size * 0.8,
      tail: Math.min(w, h) * 0.4,
      press: 0.25,
      lift: 0.3,
      grain: 0.04,
    },
    rng,
  )
  fitInto([shape], box)
  return toInk(shape, digitsFor(box, options.digits))
}

// A cross of two strokes, the first falling left to right, the second right to left
export function crossPaths(
  box: Box,
  seed: string,
  weight?: number,
  options: Precision = {},
): Ink[] {
  const rng = seeded(seed)
  const { width: w, height: h } = box
  const size = weight ?? Math.max(1.5, Math.min(w, h) * 0.12)
  const jit = () => between(rng, -0.03, 0.03)
  const strokes: [Vec, Vec][] = [
    [
      [w * (0.24 + jit()), h * (0.22 + jit())],
      [w * (0.78 + jit()), h * (0.78 + jit())],
    ],
    [
      [w * (0.77 + jit()), h * (0.23 + jit())],
      [w * (0.23 + jit()), h * (0.79 + jit())],
    ],
  ]
  const painted = strokes.map(([from, to], i) =>
    paint(
      lineGuide(from, to),
      {
        size,
        breathe: 0.15,
        wobble: 0.012,
        head: size * 0.8,
        tail: Math.min(w, h) * 0.3,
        press: 0.22,
        lift: 0.25,
      },
      seeded(`${seed}:${i}`),
    ),
  )
  fitInto(painted, box)
  return painted.map((shape) => toInk(shape, digitsFor(box, options.digits)))
}

// the dry frame's lines sit this far inside the box the frame is painted for
export const DRY_MARGIN = 6

export type DashedFrameOptions = Precision & {
  weight?: number
  // the frame's lines sit this far inside the box
  margin?: number
  // the length of a dab and of the dry gap after it, px (each one varies a little)
  dash?: number
  gap?: number
}

// A frame of short brush dabs with dry gaps between them, the brush running low on
// ink: a place to drop something, or nothing here yet. Horizontal sides are painted
// left to right, vertical ones top to bottom.
export function dashedFramePaths(
  box: Box,
  seed: string,
  {
    weight = 1.4,
    margin = DRY_MARGIN,
    dash = 16,
    gap = 9,
    digits,
  }: DashedFrameOptions = {},
): Ink[] {
  const rng = seeded(seed)
  const vary = (a: number, b: number) => a + (b - a) * rng()
  const x0 = margin
  const y0 = margin
  const x1 = box.width - margin
  const y1 = box.height - margin
  const sides: [Vec, Vec][] = [
    [
      [x0, y0],
      [x1, y0],
    ],
    [
      [x1, y0],
      [x1, y1],
    ],
    [
      [x0, y1],
      [x1, y1],
    ],
    [
      [x0, y0],
      [x0, y1],
    ],
  ]
  const inks: Ink[] = []
  sides.forEach(([a, b], side) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    // the hand drifts a little off the line, slowly, and each dab sits at a slight tilt
    const nx = -(b[1] - a[1]) / length
    const ny = (b[0] - a[0]) / length
    const room = Math.max(0, margin - weight * 1.6)
    let drift = 0
    const at = (s: number, off: number): Vec => [
      a[0] + ((b[0] - a[0]) * s) / length + nx * off,
      a[1] + ((b[1] - a[1]) * s) / length + ny * off,
    ]
    let s = vary(-0.3, 0.4) * dash
    let i = 0
    while (s < length - weight) {
      const start = Math.max(0, s)
      const end = Math.min(length, s + dash * vary(0.55, 1.55))
      drift = Math.max(-room, Math.min(room, drift + vary(-0.5, 0.5)))
      const tilt = vary(-0.45, 0.45)
      if (end - start > Math.max(weight * 3, dash * 0.3)) {
        inks.push(
          strokePath(
            {
              from: at(start, drift - tilt),
              to: at(end, drift + tilt),
              size: weight * vary(0.75, 1.35),
              head: weight,
              tail: (end - start) * vary(0.35, 0.6),
              press: 0.5,
              digits,
              lift: 0.45,
              breathe: 0.25,
              wobble: 0.02,
              wobbleMax: Math.min(1, room),
            },
            box,
            `${seed}:${side}:${i}`,
          ),
        )
      }
      s = end + gap * vary(0.6, 1.7)
      i++
    }
  })
  return inks
}

// Every number in a path, for bounds checks in tests and callers
export function pathBounds(d: string) {
  const numbers = d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? []
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    x0 = Math.min(x0, numbers[i])
    x1 = Math.max(x1, numbers[i])
    y0 = Math.min(y0, numbers[i + 1])
    y1 = Math.max(y1, numbers[i + 1])
  }
  return { x0, y0, x1, y1 }
}
