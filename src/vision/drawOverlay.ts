// Draws the neck and the notes to play on the camera overlay (monochrome by design)
import {
  CLASSICAL,
  FRETS,
  fretDistance,
  project,
  type Homography,
} from '../geometry/fretboard'
import type { NoteCheck } from '../hand/fingerCheck'
import type { Fingered } from '../song/fingering'
import { cameraPxPerCss, drawSpot, layoutNotes, symbolSpot } from './dotLayout'
import { stringFrame, stringPointMm, type StringShift } from './neckGeometry'
import { projectAll } from './refine'
import type { TrackPhase } from './tracker'

export type NotesToShow = {
  now: Fingered[]
  next: Fingered[]
  progress: number // 0..1 of the way from now to next
}

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)

function line(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
}

// What the vision worker read off this view: the string correction (string lines) and
// the share of each fret space the hand covers (lines there fade out, never on the skin)
export type NeckView = {
  strings?: StringShift | null
  cover?: readonly number[] | null
}

// The outline flashes once when the neck is caught, then stays quiet (DESIGN.md); a
// moment of 'unsure' in between is not a new catch, a gap in drawing (searching) is
const FLASH_MS = 600
const QUIET = 0.5
let lockedAt = -Infinity
let lastPhase: TrackPhase | null = null
let lastDrawn = -Infinity

// 1 where fret space f (1..12) is clear, 0 where the hand covers it
const clear = (cover: NeckView['cover'], f: number) => {
  const c = cover?.[Math.min(FRETS, Math.max(1, f)) - 1] ?? 0
  return 1 - Math.min(1, Math.max(0, (c - 0.03) / 0.12))
}

export function drawNeck(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  phase: TrackPhase,
  lw: number,
  view?: NeckView,
) {
  const pts = projectAll(h)
  const t = performance.now()
  const caught = lastPhase !== 'locked' && lastPhase !== 'unsure'
  if (phase === 'locked' && (caught || t - lastDrawn > 250)) lockedAt = t
  lastPhase = phase
  lastDrawn = t
  const still = reducedMotion?.matches ?? false
  const flash = still ? 0 : Math.max(0, 1 - (t - lockedAt) / FLASH_MS)
  const base = (phase === 'locked' ? 1 : 0.35) * (QUIET + (1 - QUIET) * flash)
  const hs = stringFrame(h, view?.strings)
  const cover = view?.cover
  ctx.lineCap = 'round'
  ctx.setLineDash([lw * 3, lw * 3])
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = lw * 0.6
  for (let f = 1; f <= FRETS; f++) {
    ctx.globalAlpha = base * clear(cover, f)
    if (!ctx.globalAlpha) continue
    for (let s = 1; s <= 6; s++)
      line(
        ctx,
        [0, 1, 2].map((i) =>
          project(
            hs,
            stringPointMm(s, fx(f - 1) + ((fx(f) - fx(f - 1)) * i) / 2),
          ),
        ),
      )
  }
  ctx.setLineDash([])
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = lw
  for (let f = 1; f <= FRETS; f++) {
    ctx.globalAlpha = base * clear(cover, f)
    if (!ctx.globalAlpha) continue
    line(ctx, [pts[2 * f - 2], pts[2 * f]])
    line(ctx, [pts[2 * f - 1], pts[2 * f + 1]])
  }
  for (let f = 0; f <= FRETS; f++) {
    const heavy = f === 0 || f === 12
    ctx.globalAlpha = base * Math.min(clear(cover, f), clear(cover, f + 1))
    if (!ctx.globalAlpha) continue
    ctx.lineWidth = heavy ? lw * 1.8 : lw * 0.8
    ctx.strokeStyle = heavy ? '#ffffff' : 'rgba(255,255,255,0.7)'
    line(ctx, [pts[2 * f], pts[2 * f + 1]])
  }
  ctx.globalAlpha = 1
}

// text that stays readable when the canvas is mirrored with CSS
function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  mirror: boolean,
) {
  ctx.save()
  ctx.translate(x, y)
  if (mirror) ctx.scale(-1, 1)
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

// check mark or cross, drawn white with a black outline; mirrored like the labels
function glyph(
  ctx: CanvasRenderingContext2D,
  kind: 'check' | 'cross',
  x: number,
  y: number,
  r: number,
  mirror: boolean,
  color: string,
  width: number,
) {
  ctx.save()
  ctx.translate(x, y)
  if (mirror) ctx.scale(-1, 1)
  ctx.beginPath()
  if (kind === 'check') {
    ctx.moveTo(-0.45 * r, 0.02 * r)
    ctx.lineTo(-0.12 * r, 0.36 * r)
    ctx.lineTo(0.48 * r, -0.34 * r)
  } else {
    const k = 0.38 * r
    ctx.moveTo(-k, -k)
    ctx.lineTo(k, k)
    ctx.moveTo(k, -k)
    ctx.lineTo(-k, k)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
  ctx.restore()
}

const reducedMotion =
  typeof matchMedia === 'function'
    ? matchMedia('(prefers-reduced-motion: reduce)')
    : null

const sameNote = (a: Fingered, b: Fingered) =>
  a.string === b.string && a.fret === b.fret && a.finger === b.finger

// Monochrome verdicts (docs/DESIGN.md): correct = filled dot with a check and one pulse,
// wrong place = hollow ring with a cross and two 6 px shakes, missing = the plain dot
export function drawNotes(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  notes: NotesToShow,
  mirror: boolean,
  checks?: readonly NoteCheck[] | null,
  now = performance.now(),
) {
  const still = reducedMotion?.matches ?? false
  // sizes are in CSS px (dotLayout): readable from where the player sits
  const lay = layoutNotes(h, notes, cameraPxPerCss(ctx))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // next notes: a ring that closes exactly when it is time to play, on a dark edge so
  // it reads on a bright wall too; with reduced motion a still ring with the finger
  // number instead (DESIGN.md, Zasady ruchu 7)
  for (const [i, n] of notes.next.entries()) {
    const { x, y, r } = lay.next[i]
    const lw = Math.max(1.5, r * 0.16)
    ctx.lineWidth = lw + 2
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = lw
    ctx.strokeStyle = still ? '#ffffff' : 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    if (!(still && n.finger > 0)) drawSpot(ctx, lay.next[i], x, y, r, true)
    if (still) {
      if (n.finger > 0) {
        ctx.font = `700 ${Math.round(r * 1.1)}px ui-sans-serif, system-ui, sans-serif`
        ctx.lineWidth = Math.max(2, r * 0.22)
        ctx.strokeStyle = '#000000'
        ctx.fillStyle = '#ffffff'
        ctx.save()
        ctx.translate(x, y + r * 0.05)
        if (mirror) ctx.scale(-1, 1)
        ctx.strokeText(String(n.finger), 0, 0)
        ctx.fillText(String(n.finger), 0, 0)
        ctx.restore()
      }
      continue
    }
    ctx.strokeStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * notes.progress)
    ctx.stroke()
  }
  // notes to play now: white dot with the finger number, open strings a hollow ring
  for (const [i, n] of notes.now.entries()) {
    const m = lay.now[i]
    let x = m.x
    const y = m.y
    let r = m.r
    const check = checks?.find((c) => sameNote(c.note, n))
    const age = check ? now - check.since : Infinity
    if (check?.verdict === 'correct') {
      const p = age / 240
      if (!still && p < 1) r *= 1 + 0.18 * Math.sin(Math.PI * p)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, r * 0.14)
      ctx.strokeStyle = '#000000'
      ctx.stroke()
      drawSpot(ctx, m, x, y, r, false)
      const s = symbolSpot(ctx, m, x, y, r, true)
      glyph(
        ctx,
        'check',
        s.x,
        s.y,
        s.r,
        mirror,
        '#000000',
        Math.max(2, s.r * 0.24),
      )
      continue
    }
    if (check?.verdict === 'wrong-place') {
      const p = age / 320
      if (!still && p < 1) x += 6 * m.css * Math.sin(4 * Math.PI * p) * (1 - p)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.lineWidth = Math.max(2, r * 0.22)
      ctx.strokeStyle = '#000000'
      ctx.stroke()
      ctx.lineWidth = Math.max(1.5, r * 0.14)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      drawSpot(ctx, m, x, y, r, false)
      const s = symbolSpot(ctx, m, x, y, r, false)
      glyph(
        ctx,
        'cross',
        s.x,
        s.y,
        s.r,
        mirror,
        '#000000',
        Math.max(3, s.r * 0.34),
      )
      glyph(
        ctx,
        'cross',
        s.x,
        s.y,
        s.r,
        mirror,
        '#ffffff',
        Math.max(1.5, s.r * 0.18),
      )
      continue
    }
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    if (n.finger === 0) {
      ctx.lineWidth = Math.max(2, r * 0.22)
      ctx.strokeStyle = '#000000'
      ctx.stroke()
      ctx.lineWidth = Math.max(1.5, r * 0.14)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      drawSpot(ctx, m, x, y, r, true)
      continue
    }
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, r * 0.14)
    ctx.strokeStyle = '#000000'
    ctx.stroke()
    drawSpot(ctx, m, x, y, r, false)
    const s = symbolSpot(ctx, m, x, y, r, true)
    ctx.fillStyle = '#000000'
    ctx.font = `700 ${Math.round(s.r * 1.2)}px ui-sans-serif, system-ui, sans-serif`
    label(ctx, String(n.finger), s.x, s.y + s.r * 0.05, mirror)
  }
}
