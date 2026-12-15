// Draws the neck and the notes to play on the camera overlay (monochrome by design),
// painted in ink: brush lines for the neck, ink stones, ensō rings and brush marks
// for the notes (cached shapes from overlayParts)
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
import {
  drawInk,
  drawInkLine,
  entrance,
  FRET_MARKS,
  inkShape,
  noteName,
} from './overlayParts'
import { projectAll } from './refine'
import type { TrackPhase } from './tracker'

export type NotesToShow = {
  now: Fingered[]
  next: Fingered[]
  progress: number // 0..1 of the way from now to next
}

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)

// Optional parts of the neck drawing (settings "Na gryfie"); the defaults draw what the
// overlay always drew
export type NeckOptions = {
  stringLines?: boolean // dashed lines on the measured strings, default on
  fretNumbers?: boolean // 3, 5, 7, 9, 12 beside the bass string, default off
  mirror?: boolean // the canvas is mirrored with CSS: keep the numbers readable
}

// Optional parts of the dots; the defaults draw what the overlay always drew
export type NotesOptions = {
  fingerNumbers?: boolean // 1-4 on the dots, default on
  noteNames?: boolean // the note's name beside its dot, default off
  tuning?: readonly number[] // open-string MIDI (index 0 = string 1) for the names
  alpha?: number // whole layer, e.g. 0.2 while the tracker is unsure
  appearedAt?: number // when the current notes became "now" (their entrance)
}

// What the vision worker read off this view: the string correction (string lines) and
// the share of each fret space the hand covers (lines there fade out, never on the skin)
export type NeckView = {
  strings?: StringShift | null
  cover?: readonly number[] | null
}

// The outline flashes once when the neck is caught, then stays quiet; a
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
  options: NeckOptions = {},
) {
  const t = performance.now()
  const caught = lastPhase !== 'locked' && lastPhase !== 'unsure'
  if (phase === 'locked' && (caught || t - lastDrawn > 250)) lockedAt = t
  lastPhase = phase
  lastDrawn = t
  const still = reducedMotion?.matches ?? false
  const flash = still ? 0 : Math.max(0, 1 - (t - lockedAt) / FLASH_MS)
  const base = (phase === 'locked' ? 1 : 0.35) * (QUIET + (1 - QUIET) * flash)
  paintNeck(ctx, h, lw, base, view, options)
}

// The neck at a given opacity, with no state of its own (the tutorial's samples draw
// it too): each string and each edge one thin brush stroke per fret space, like
// bamboo painted joint by joint, each fret wire one stroke from the bass edge down.
// Seeds go by string, edge and a few frets: neighbouring fret spaces of one string
// share a cached stroke, so a whole neck is a few dozen shapes
export function paintNeck(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  lw: number,
  base: number,
  view?: NeckView,
  options: NeckOptions = {},
) {
  const { stringLines = true, fretNumbers = false, mirror = false } = options
  const pts = projectAll(h)
  const hs = stringFrame(h, view?.strings)
  const cover = view?.cover
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  for (let f = 1; f <= FRETS; f++) {
    ctx.globalAlpha = stringLines ? base * clear(cover, f) : 0
    if (!ctx.globalAlpha) continue
    for (let s = 1; s <= 6; s++)
      drawInkLine(
        ctx,
        `string ${s}`,
        project(hs, stringPointMm(s, fx(f - 1))),
        project(hs, stringPointMm(s, fx(f))),
        lw * 0.6,
      )
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  for (let f = 1; f <= FRETS; f++) {
    ctx.globalAlpha = base * clear(cover, f)
    if (!ctx.globalAlpha) continue
    drawInkLine(ctx, 'edge 0', pts[2 * f - 2], pts[2 * f], lw * 1.1)
    drawInkLine(ctx, 'edge 1', pts[2 * f - 1], pts[2 * f + 1], lw * 1.1)
  }
  for (let f = 0; f <= FRETS; f++) {
    const heavy = f === 0 || f === 12
    ctx.globalAlpha = base * Math.min(clear(cover, f), clear(cover, f + 1))
    if (!ctx.globalAlpha) continue
    ctx.fillStyle = heavy ? '#ffffff' : 'rgba(255,255,255,0.7)'
    drawInkLine(
      ctx,
      `fret ${f % 4}`,
      pts[2 * f],
      pts[2 * f + 1],
      heavy ? lw * 2 : lw * 0.95,
    )
  }
  ctx.restore()
  if (fretNumbers) drawFretNumbers(ctx, hs, lw, mirror, base, cover)
  ctx.globalAlpha = 1
}

// small and quiet: in the middle of the fret space, one string gap past the bass
// string, faded where the hand covers the neck like the lines
function drawFretNumbers(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  lw: number,
  mirror: boolean,
  base: number,
  cover: NeckView['cover'],
) {
  const size = Math.max(11, lw * 6)
  ctx.font = `600 ${Math.round(size)}px ui-monospace, SFMono-Regular, Menlo, monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (const f of FRET_MARKS) {
    const x = (fx(f - 1) + fx(f)) / 2
    const edge = stringPointMm(6, x)
    const inner = stringPointMm(5, x)
    // one string gap beyond the bass string, away from the fretting fingers
    const at: [number, number] = [x, 2 * edge[1] - inner[1]]
    const [px, py] = project(h, at)
    const alpha = 0.75 * base * clear(cover, f)
    if (!alpha) continue
    ctx.save()
    ctx.translate(px, py)
    if (mirror) ctx.scale(-1, 1)
    ctx.globalAlpha = alpha
    ctx.lineWidth = Math.max(2, size * 0.22)
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'
    ctx.strokeText(String(f), 0, 0)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(String(f), 0, 0)
    ctx.restore()
  }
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

// the ink of the marks, in CSS px (times the mark's css factor): white stones with a
// 2 px dark edge, rings and the cross with a finer one
const STONE_EDGE = 2
const RING_EDGE = 1
const WHITE = '#ffffff'
const BLACK = '#000000'

// a note's own shapes: the same note always looks the same, on every frame
const seedOf = (n: Fingered) => `${n.string}.${n.fret}`

// a white ink stone with its dark edge (a note to play, a correct one)
function stone(
  ctx: CanvasRenderingContext2D,
  seed: string,
  base: number,
  x: number,
  y: number,
  r: number,
  css: number,
  mirror: boolean,
) {
  drawInk(ctx, inkShape('stone', seed, base), x, y, r, mirror, {
    fill: WHITE,
    outline: STONE_EDGE * css,
    rest: base,
  })
}

// a white ensō with its dark edge (an open string, a wrong place)
function ring(
  ctx: CanvasRenderingContext2D,
  seed: string,
  base: number,
  x: number,
  y: number,
  r: number,
  css: number,
  mirror: boolean,
) {
  drawInk(ctx, inkShape('enso', seed, base), x, y, r, mirror, {
    fill: WHITE,
    outline: RING_EDGE * css,
    rest: base,
  })
}

const reducedMotion =
  typeof matchMedia === 'function'
    ? matchMedia('(prefers-reduced-motion: reduce)')
    : null

const sameNote = (a: Fingered, b: Fingered) =>
  a.string === b.string && a.fret === b.fret && a.finger === b.finger

// Monochrome verdicts: correct = filled dot with a check and one pulse,
// wrong place = hollow ring with a cross and two 6 px shakes, missing = the plain dot
// The cross shows only this long after the verdict, then the note says "play this" again
export const CROSS_MS = 1200

export function drawNotes(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  notes: NotesToShow,
  mirror: boolean,
  checks?: readonly NoteCheck[] | null,
  now = performance.now(),
  options: NotesOptions = {},
) {
  const still = reducedMotion?.matches ?? false
  const { fingerNumbers = true, noteNames = false, tuning } = options
  const layer = Math.min(1, Math.max(0, options.alpha ?? 1))
  if (layer <= 0) return
  // sizes are in CSS px (dotLayout): readable from where the player sits
  const lay = layoutNotes(h, notes, cameraPxPerCss(ctx))
  ctx.save()
  ctx.globalAlpha = layer
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // next notes: an ensō the brush paints from the top, closing exactly when it is
  // time to play, over a faint one on a dark edge so it reads on a bright wall too;
  // with reduced motion a still ensō with the finger number instead
  for (const [i, n] of notes.next.entries()) {
    const m = lay.next[i]
    const { x, y, r } = m
    const enso = inkShape('enso', seedOf(n), r)
    drawInk(ctx, enso, x, y, r, mirror, {
      fill: still ? WHITE : 'rgba(255,255,255,0.35)',
      outline: RING_EDGE * m.css,
      outlineColor: 'rgba(0,0,0,0.45)',
    })
    if (!(still && n.finger > 0)) drawSpot(ctx, m, x, y, r, true)
    if (still) {
      if (n.finger > 0 && fingerNumbers) {
        ctx.font = `700 ${Math.round(r * 1.1)}px ui-sans-serif, system-ui, sans-serif`
        ctx.lineWidth = Math.max(2, r * 0.22)
        ctx.strokeStyle = BLACK
        ctx.fillStyle = WHITE
        ctx.save()
        ctx.translate(x, y + r * 0.05)
        if (mirror) ctx.scale(-1, 1)
        ctx.strokeText(String(n.finger), 0, 0)
        ctx.fillText(String(n.finger), 0, 0)
        ctx.restore()
      }
      continue
    }
    drawInk(ctx, enso, x, y, r, mirror, {
      fill: WHITE,
      reveal: Math.min(1, Math.max(0, notes.progress)),
    })
  }
  // notes to play now: a white ink stone with the finger number, open strings an ensō
  const enter = entrance(now - (options.appearedAt ?? -Infinity), still)
  for (const [i, n] of notes.now.entries()) {
    const m = lay.now[i]
    let x = m.x
    const y = m.y
    const r0 = m.r
    let r = r0 * enter.scale
    const seed = seedOf(n)
    ctx.globalAlpha = layer * enter.alpha
    if (noteNames) drawNoteName(ctx, n, x, y, r0, mirror, tuning)
    const check = checks?.find((c) => sameNote(c.note, n))
    const age = check ? now - check.since : Infinity
    if (check?.verdict === 'correct') {
      const p = age / 240
      if (!still && p < 1) r *= 1 + 0.18 * Math.sin(Math.PI * p)
      stone(ctx, seed, r0, x, y, r, m.css, mirror)
      drawSpot(ctx, m, x, y, r, false)
      const s = symbolSpot(ctx, m, x, y, r, true, seed, mirror)
      // cached for the resting size: the pulse only scales it
      const shape = inkShape('check', seed, m.badge?.r ?? r0)
      drawInk(ctx, shape, s.x, s.y, s.r, mirror, {
        fill: BLACK,
      })
      continue
    }
    if (check?.verdict === 'wrong-place' && age < CROSS_MS) {
      const p = age / 320
      if (!still && p < 1) x += 6 * m.css * Math.sin(4 * Math.PI * p) * (1 - p)
      ring(ctx, seed, r0, x, y, r, m.css, mirror)
      drawSpot(ctx, m, x, y, r, false)
      const s = symbolSpot(ctx, m, x, y, r, false, seed, mirror)
      const rest = m.badge?.r ?? r0
      drawInk(ctx, inkShape('cross', seed, rest), s.x, s.y, s.r, mirror, {
        fill: WHITE,
        outline: RING_EDGE * m.css,
        rest,
      })
      continue
    }
    if (n.fret === 0) {
      ring(ctx, seed, r0, x, y, r, m.css, mirror)
      drawSpot(ctx, m, x, y, r, true)
      continue
    }
    stone(ctx, seed, r0, x, y, r, m.css, mirror)
    drawSpot(ctx, m, x, y, r, false)
    if (!fingerNumbers) continue
    const s = symbolSpot(ctx, m, x, y, r, true, seed, mirror)
    ctx.fillStyle = BLACK
    ctx.font = `700 ${Math.round(s.r * 1.2)}px ui-sans-serif, system-ui, sans-serif`
    label(ctx, String(n.finger), s.x, s.y + s.r * 0.05, mirror)
  }
  ctx.restore()
}

// the note's name in a small label above its dot, white on a dark edge
function drawNoteName(
  ctx: CanvasRenderingContext2D,
  n: Fingered,
  x: number,
  y: number,
  r: number,
  mirror: boolean,
  tuning: readonly number[] | undefined,
) {
  const text = noteName(n.string, n.fret, tuning)
  const size = Math.max(10, r * 0.95)
  ctx.save()
  ctx.font = `700 ${Math.round(size)}px ui-sans-serif, system-ui, sans-serif`
  ctx.translate(x, y - r - size * 0.75)
  if (mirror) ctx.scale(-1, 1)
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(2, size * 0.28)
  ctx.strokeStyle = 'rgba(0,0,0,0.85)'
  ctx.strokeText(text, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}
