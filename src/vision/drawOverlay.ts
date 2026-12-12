// Draws the neck and the notes to play on the camera overlay (monochrome by design)
import {
  CLASSICAL,
  FRETS,
  fretDistance,
  project,
  type Homography,
} from '../geometry/fretboard'
import type { Fingered } from '../song/fingering'
import { notePoint, stringGap, stringPointMm } from './neckGeometry'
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

export function drawNeck(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  phase: TrackPhase,
  lw: number,
) {
  const pts = projectAll(h)
  ctx.lineCap = 'round'
  ctx.globalAlpha = phase === 'locked' ? 1 : 0.35
  ctx.setLineDash([lw * 3, lw * 3])
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = lw * 0.6
  for (let s = 1; s <= 6; s++)
    line(
      ctx,
      Array.from({ length: 25 }, (_, i) =>
        project(h, stringPointMm(s, (fx(FRETS) * i) / 24)),
      ),
    )
  ctx.setLineDash([])
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = lw
  line(
    ctx,
    pts.filter((_, i) => i % 2 === 0),
  )
  line(
    ctx,
    pts.filter((_, i) => i % 2 === 1),
  )
  for (let f = 0; f <= FRETS; f++) {
    const heavy = f === 0 || f === 12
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

export function drawNotes(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  notes: NotesToShow,
  mirror: boolean,
) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // next notes: a ring that closes exactly when it is time to play
  for (const n of notes.next) {
    const [x, y] = notePoint(h, n.string, n.fret)
    const r = Math.max(9, 0.5 * stringGap(h, n.fret))
    ctx.lineWidth = Math.max(1.5, r * 0.16)
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * notes.progress)
    ctx.stroke()
  }
  // notes to play now: white dot with the finger number, open strings a hollow ring
  for (const n of notes.now) {
    const [x, y] = notePoint(h, n.string, n.fret)
    const r = Math.max(9, 0.5 * stringGap(h, n.fret))
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    if (n.finger === 0) {
      ctx.lineWidth = Math.max(2, r * 0.22)
      ctx.strokeStyle = '#000000'
      ctx.stroke()
      ctx.lineWidth = Math.max(1.5, r * 0.14)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      continue
    }
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, r * 0.14)
    ctx.strokeStyle = '#000000'
    ctx.stroke()
    ctx.fillStyle = '#000000'
    ctx.font = `700 ${Math.round(r * 1.25)}px ui-sans-serif, system-ui, sans-serif`
    label(ctx, String(n.finger), x, y + r * 0.05, mirror)
  }
}
