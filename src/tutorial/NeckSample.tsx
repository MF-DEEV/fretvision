import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import {
  CLASSICAL,
  FRETS,
  fretDistance,
  neckWidthAt,
  project,
  type Homography,
} from '../geometry/fretboard'
import { useSettings } from '../settings/store'
import { drawNotes } from '../vision/drawOverlay'
import { stringPointMm } from '../vision/neckGeometry'
import { projectAll } from '../vision/refine'
import type { Sample, SampleFrame } from './samples'

const fx = (f: number) => fretDistance(f, CLASSICAL.scaleMm)
// drawNeck's strokes for a 1080p frame shown ~1150 px wide; QUIET is its held state
const LW = 1.6
export const QUIET = 0.5

// A straight neck, nut on the left and the bass string on top, as a right-handed
// guitar looks in the mirrored camera image; template mm -> canvas CSS px
function sampleMap(lastFret: number, w: number, h: number): Homography {
  const x0 = -10
  const x1 = fx(lastFret) + 0.45 * (fx(lastFret + 1) - fx(lastFret))
  const half = neckWidthAt(x1, CLASSICAL) / 2
  const s = Math.min(w / (x1 - x0), (h - 8) / (2 * half))
  // the nut stays near the left edge with room for an open-string ring; a wider box
  // shows more frets on the right
  return [s, 0, Math.max(-x0 * s, 18), 0, s, h / 2, 0, 0, 1]
}

function line(ctx: CanvasRenderingContext2D, a: number[], b: number[]) {
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  ctx.lineTo(b[0], b[1])
  ctx.stroke()
}

// the board, strings and frets with drawNeck's colours (it keeps flash state, so the
// samples do not call it)
function drawSampleNeck(
  ctx: CanvasRenderingContext2D,
  h: Homography,
  base: number,
) {
  if (base <= 0) return
  const pts = projectAll(h)
  ctx.save()
  ctx.beginPath()
  for (let f = 0; f <= FRETS; f++) ctx.lineTo(pts[2 * f][0], pts[2 * f][1])
  for (let f = FRETS; f >= 0; f--)
    ctx.lineTo(pts[2 * f + 1][0], pts[2 * f + 1][1])
  ctx.closePath()
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.fill()
  ctx.globalAlpha = base
  ctx.lineCap = 'round'
  ctx.setLineDash([LW * 3, LW * 3])
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = LW * 0.6
  for (let s = 1; s <= 6; s++)
    line(
      ctx,
      project(h, stringPointMm(s, 0)),
      project(h, stringPointMm(s, fx(FRETS))),
    )
  ctx.setLineDash([])
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = LW
  line(ctx, pts[0], pts[2 * FRETS])
  line(ctx, pts[1], pts[2 * FRETS + 1])
  for (let f = 0; f <= FRETS; f++) {
    const heavy = f === 0 || f === 12
    ctx.lineWidth = heavy ? LW * 1.8 : LW * 0.8
    ctx.strokeStyle = heavy ? '#ffffff' : 'rgba(255,255,255,0.7)'
    line(ctx, pts[2 * f], pts[2 * f + 1])
  }
  ctx.restore()
}

// the width of the box the canvas sits in, so it stays sharp at any size
function useWidth(fixed?: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fixed ?? 0)
  useEffect(() => {
    const el = ref.current
    if (fixed || !el) return
    const ro = new ResizeObserver(([e]) =>
      setWidth(Math.round(e.contentRect.width)),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [fixed])
  return [ref, fixed ?? width] as const
}

// One drawn example; it plays its motion once on mount and on every new `replay`,
// with reduced motion it shows its still picture. It follows the overlay settings: the
// finger numbers, and the side the nut is on (left in a mirrored image of a
// right-handed guitar, right without the mirror or for a left-handed one)
export function NeckSample({
  sample,
  height,
  width: fixedWidth,
  replay = 0,
  label,
  className,
}: {
  sample: Sample
  height: number
  width?: number // CSS px, default the width of the box
  replay?: number
  label: string
  className?: string
}) {
  const [box, width] = useWidth(fixedWidth)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()
  const { overlay, mirror, handedness } = useSettings()
  const { fingerNumbers } = overlay
  const flip = mirror === (handedness === 'left')
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || width <= 0) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const h = sampleMap(sample.lastFret, width, height)
    const paint = (f: SampleFrame) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawSampleNeck(ctx, h, f.neck ?? QUIET)
      drawNotes(ctx, h, f.notes, flip, f.checks, f.now, {
        fingerNumbers,
        alpha: f.alpha,
        appearedAt: f.appearedAt,
      })
    }
    if (!sample.duration) return paint(sample.frame(0))
    if (reduce) return paint(sample.still ?? sample.frame(sample.duration))
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(now - t0, sample.duration)
      paint(sample.frame(t))
      if (t < sample.duration) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [sample, width, height, replay, reduce, fingerNumbers, flip])
  return (
    <div ref={box} className={className}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className="block"
        style={{
          width: width || '100%',
          height,
          transform: flip ? 'scaleX(-1)' : undefined,
        }}
      />
    </div>
  )
}
