// Where each note mark goes and how big it is: sized in CSS pixels so it reads from a
// metre away, centred on its string spot, and never on top of another mark
import {
  CLASSICAL,
  fretDistance,
  project,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'
import type { Fingered } from '../song/fingering'
import { OPEN_X, pressX, stringPointMm } from './neckGeometry'

// radii in CSS px on screen
export const DOT_CSS = 13 // a note to play now, with a 16 px finger number
export const OPEN_CSS = 11 // open-string ring
export const NEXT_CSS = 12 // countdown ring
export const BADGE_CSS = 12 // the number beside a dot that had to shrink for a neighbour
export const READABLE_CSS = 9 // smaller than this, the number moves into a badge
export const CLEAR_CSS = 2 // space between two marks
// a lone mark may cover the neighbouring strings (up to 1.6 gaps from its centre); a
// crowded one shrinks, but never below 0.3 gap, so the exact spot stays marked
const MAX_GAPS = 1.6
const FLOOR_GAPS = 0.3
// outlines and the countdown halo reach about 10% past the radius
const outer = (r: number) => 1.1 * r
const OPEN_MAX_X = 0.8 * fretDistance(1, CLASSICAL.scaleMm)

export type Badge = { x: number; y: number; r: number }

export type Mark = {
  x: number // centre on the string, camera px
  y: number
  r: number // camera px
  along: Vec2 // unit direction of the string here
  gap: number // distance to the neighbouring string here, camera px
  css: number // camera px per CSS px
  badge: Badge | null // where the number goes when the mark is too small to hold it
  ticks: [boolean, boolean] // string ticks towards the nut / the body, where clear
}

export type NotesLayout = { now: Mark[]; next: Mark[] }

// Camera px per CSS px: the canvas holds the camera frame and is scaled into the video box
// (object-fit: contain); a backing store scaled for the screen shows in the transform
export function cameraPxPerCss(ctx: CanvasRenderingContext2D): number {
  const c = (ctx as { canvas?: HTMLCanvasElement }).canvas
  if (!c || !c.clientWidth || !c.clientHeight || !c.width || !c.height) return 1
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const k = t ? Math.hypot(t.a, t.b) || 1 : 1
  const fit = Math.min(
    c.clientWidth / (c.width / k),
    c.clientHeight / (c.height / k),
  )
  return fit > 0 && Number.isFinite(fit) ? 1 / fit : 1
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y)

function spotAt(h: Homography, string: number, x: number) {
  const [px, py] = project(h, stringPointMm(string, x))
  const a = project(h, stringPointMm(string, x - 2))
  const b = project(h, stringPointMm(string, x + 2))
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const nb = string === 1 ? 2 : string - 1
  const [qx, qy] = project(h, stringPointMm(nb, x))
  return {
    x: px,
    y: py,
    along: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] as Vec2,
    gap: Math.hypot(qx - px, qy - py),
  }
}

type Item = Mark & {
  now: boolean
  open: boolean
  string: number
  fret: number
  want: number // radius before crowding
  pair: number // index of the now mark this next ring surrounds, else -1
}

export function layoutNotes(
  h: Homography,
  notes: { now: readonly Fingered[]; next: readonly Fingered[] },
  css: number,
): NotesLayout {
  const clear = CLEAR_CSS * css
  const items: Item[] = []
  const fits = (s: { x: number; y: number }, r: number, skip = -1) =>
    items.every(
      (o, i) =>
        i === skip || dist(o, s) >= outer(o.r) + outer(r) + clear - 1e-6,
    )
  const add = (n: Fingered, now: boolean) => {
    const open = n.fret === 0
    const size = now ? (open ? OPEN_CSS : DOT_CSS) : NEXT_CSS
    let s = spotAt(h, n.string, pressX(n.fret))
    const pair = now
      ? -1
      : items.findIndex(
          (o) => o.now && o.string === n.string && o.fret === n.fret,
        )
    let want = Math.min(size * css, MAX_GAPS * s.gap)
    if (pair >= 0) {
      // the same note again: its countdown ring goes around the dot
      const o = items[pair]
      s = { x: o.x, y: o.y, along: o.along, gap: o.gap }
      want = o.r + 4 * css
    } else if (open) {
      // an open string can be marked anywhere along it: slide the ring towards the body
      // until it clears the marks already placed, staying inside the first fret space;
      // where nothing fits, take the roomiest place and let the ring shrink
      let room = -Infinity
      for (let x = OPEN_X; x <= OPEN_MAX_X; x += 1) {
        const c = spotAt(h, n.string, x)
        if (fits(c, want)) {
          s = c
          break
        }
        const free = Math.min(...items.map((o) => dist(o, c) - outer(o.r)))
        if (free > room + 1e-6) {
          room = free
          s = c
        }
      }
    }
    items.push({
      ...s,
      r: want,
      want,
      css,
      badge: null,
      ticks: [false, false],
      now,
      open,
      string: n.string,
      fret: n.fret,
      pair,
    })
  }
  // now marks first, they keep their size before the countdown rings do
  for (const n of notes.now) if (n.fret > 0) add(n, true)
  for (const n of notes.now) if (n.fret === 0) add(n, true)
  for (const n of notes.next) add(n, false)
  // crowded: shrink until no two marks touch, countdown rings before notes to play now
  const floor = (o: Item) => Math.min(o.want, FLOOR_GAPS * o.gap)
  for (let pass = 0; pass < 4; pass++)
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i]
        const b = items[j]
        if (b.pair === i || a.pair === j) continue
        const room = (dist(a, b) - clear) / 1.1 // for both radii together
        if (a.r + b.r <= room) continue
        // a fretted note to play now keeps its size first; rings share the room
        const rank = (o: Item) => (o.now && !o.open ? 1 : 0)
        if (rank(a) !== rank(b)) {
          const [keep, give] = rank(a) ? [a, b] : [b, a]
          give.r = Math.max(floor(give), Math.min(give.r, room - keep.r))
          if (keep.r + give.r > room)
            keep.r = Math.max(floor(keep), room - give.r)
        } else {
          const r = Math.max(0, room / 2)
          a.r = Math.max(floor(a), Math.min(a.r, r))
          b.r = Math.max(floor(b), Math.min(b.r, r))
        }
      }
  // a fretted note to play now that had to shrink below a readable number gets a badge
  // beside it (an open-string ring keeps its mark inside, it only says "play open"),
  // on the side away from its neighbours, clear of every mark and badge; the outer marks
  // of a cluster choose first (they have a clear outside), the middle ones take what is left
  const br = BADGE_CSS * css
  const badges: Badge[] = []
  const crowded = items
    .filter((m) => m.now && !m.open && m.r < READABLE_CSS * css && m.r < m.want)
    .map((m) => {
      const near = items.filter((o) => o !== m && dist(o, m) < 3 * m.gap + br)
      const cx = near.reduce((s, o) => s + o.x, 0) / (near.length || 1)
      const cy = near.reduce((s, o) => s + o.y, 0) / (near.length || 1)
      const off = near.length ? Math.hypot(m.x - cx, m.y - cy) : 0
      return { m, cx, cy, off }
    })
    .sort((a, b) => b.off - a.off)
  // candidates sit exactly at touching distance from their own mark: allow for rounding
  const isFree = (b: Badge) =>
    items.every((o) => dist(o, b) >= outer(o.r) + outer(br) + clear - 1e-6) &&
    badges.every((o) => dist(o, b) >= outer(o.r) + outer(br) + clear - 1e-6)
  for (const { m, cx, cy, off } of crowded) {
    // how much "away from the neighbours" means here: nothing for a mark in the middle
    const weight = Math.min(1, off / m.gap)
    let best: Badge | null = null
    let bestScore = -Infinity
    for (const ring of [0, 1, 2])
      for (let k = 0; k < 24; k++) {
        const t = (k / 24) * 2 * Math.PI
        const d = outer(m.r) + outer(br) + clear + ring * 2 * outer(br)
        const b = { x: m.x + d * Math.cos(t), y: m.y + d * Math.sin(t), r: br }
        const ux = (b.x - m.x) / d
        const uy = (b.y - m.y) / d
        const away = off
          ? (weight * (ux * (m.x - cx) + uy * (m.y - cy))) / off
          : 0
        // then towards the nut, and close to the mark
        const nut = -(ux * m.along[0] + uy * m.along[1])
        // rounded, so a near tie goes the same way in every browser
        const score =
          Math.round(((isFree(b) ? 10 : 0) + away + 0.3 * nut - ring) * 1e4) /
          1e4
        if (score > bestScore) {
          bestScore = score
          best = b
        }
      }
    m.badge = best
    if (best) badges.push(best)
  }
  // a mark wider than the string gap shows its string with short ticks on both sides,
  // each only where it runs into no other mark or badge
  for (const m of items) {
    if (m.r <= 0.55 * m.gap) continue
    const tip = outer(m.r) + tickLength(m.r, css)
    m.ticks = [-1, 1].map((sgn) => {
      const t = {
        x: m.x + sgn * tip * m.along[0],
        y: m.y + sgn * tip * m.along[1],
      }
      return (
        items.every((o) => o === m || dist(o, t) >= outer(o.r) + clear) &&
        badges.every((o) => dist(o, t) >= outer(o.r) + clear)
      )
    }) as [boolean, boolean]
  }
  const strip = (o: Item): Mark => ({
    x: o.x,
    y: o.y,
    r: o.r,
    along: o.along,
    gap: o.gap,
    css: o.css,
    badge: o.badge,
    ticks: o.ticks,
  })
  const nowCount = items.filter((o) => o.now).length
  // back to the order of the notes as given
  const now: Mark[] = []
  const fretted = notes.now.filter((n) => n.fret > 0).length
  let fi = 0
  let oi = fretted
  for (const n of notes.now) now.push(strip(items[n.fret > 0 ? fi++ : oi++]))
  return { now, next: items.slice(nowCount).map(strip) }
}

const tickLength = (r: number, css: number) => Math.max(3 * css, 0.35 * r)

// The exact spot stays visible on a big mark: a lone dot may cover the neighbouring
// strings, so short ticks along its string show which one it sits on; a hollow ring
// gets a pip in its centre
export function drawSpot(
  ctx: CanvasRenderingContext2D,
  m: Mark,
  x: number,
  y: number,
  r: number,
  hollow: boolean,
) {
  const w = Math.max(1, 1.5 * m.css)
  ctx.save()
  ctx.lineCap = 'round'
  if (m.ticks[0] || m.ticks[1]) {
    const from = outer(r) + 0.5 * w
    const to = from + tickLength(r, m.css)
    for (const [width, color] of [
      [w + 2 * m.css, 'rgba(0,0,0,0.75)'],
      [w, '#ffffff'],
    ] as const) {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.beginPath()
      for (const s of [-1, 1]) {
        if (!m.ticks[s < 0 ? 0 : 1]) continue
        ctx.moveTo(x + s * from * m.along[0], y + s * from * m.along[1])
        ctx.lineTo(x + s * to * m.along[0], y + s * to * m.along[1])
      }
      ctx.stroke()
    }
  }
  if (hollow) {
    ctx.beginPath()
    ctx.arc(x, y, Math.max(1.2, 1.6 * m.css), 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = Math.max(1, m.css)
    ctx.strokeStyle = '#000000'
    ctx.stroke()
  }
  ctx.restore()
}

// Where the symbol of a mark goes: inside it, or in its badge (drawn here, joined to the
// mark by a short stem, filled or hollow like the mark itself)
export function symbolSpot(
  ctx: CanvasRenderingContext2D,
  m: Mark,
  x: number,
  y: number,
  r: number,
  filled: boolean,
): { x: number; y: number; r: number } {
  const b = m.badge
  if (!b) return { x, y, r }
  const dx = b.x - x
  const dy = b.y - y
  const d = Math.hypot(dx, dy) || 1
  ctx.save()
  ctx.lineCap = 'round'
  for (const [width, color] of [
    [3 * m.css, '#000000'],
    [1.2 * m.css, '#ffffff'],
  ] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(x + (dx / d) * outer(r), y + (dy / d) * outer(r))
    ctx.lineTo(b.x - (dx / d) * outer(b.r), b.y - (dy / d) * outer(b.r))
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
  if (filled) {
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, b.r * 0.14)
    ctx.strokeStyle = '#000000'
    ctx.stroke()
  } else {
    ctx.lineWidth = Math.max(2, b.r * 0.22)
    ctx.strokeStyle = '#000000'
    ctx.stroke()
    ctx.lineWidth = Math.max(1.5, b.r * 0.14)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
  }
  ctx.restore()
  return { x: b.x, y: b.y, r: b.r }
}
