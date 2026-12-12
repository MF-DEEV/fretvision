import { type RefObject, useEffect, useRef, useState } from 'react'
import { FRETS, kpIndex, type Vec2 } from '../geometry/fretboard'
import type { Backend, FretModel } from './fretModel'
import { PointsFilter } from './oneEuro'
import { FretTracker, type TrackPhase } from './tracker'
import type { GLWarp } from './warpGL'

export type DetectionState =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | {
      status: 'running'
      backend: Backend
      ms: number | null
      phase: TrackPhase
    }

// string inset from the edge as a fraction of neck width, nut -> 12th fret
const STRING_INSET: [number, number] = [0.077, 0.097]
const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
]

export function drawNeck(
  ctx: CanvasRenderingContext2D,
  points: Vec2[] | null,
  phase: TrackPhase,
  w: number,
  h: number,
) {
  ctx.clearRect(0, 0, w, h)
  if (!points) return
  const lw = Math.max(2, w / 700)
  ctx.lineCap = 'round'
  ctx.globalAlpha = phase === 'locked' ? 1 : 0.35
  // strings: a quiet visual guide
  ctx.setLineDash([lw * 3, lw * 3])
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = lw * 0.6
  for (let s = 0; s < 6; s++) {
    ctx.beginPath()
    for (let f = 0; f <= FRETS; f++) {
      const inset =
        STRING_INSET[0] + ((STRING_INSET[1] - STRING_INSET[0]) * f) / FRETS
      const p = lerp(
        points[kpIndex(f, 0)],
        points[kpIndex(f, 1)],
        inset + ((1 - 2 * inset) * s) / 5,
      )
      if (f === 0) ctx.moveTo(p[0], p[1])
      else ctx.lineTo(p[0], p[1])
    }
    ctx.stroke()
  }
  ctx.setLineDash([])
  // edges and frets; nut and 12th fret a touch heavier (monochrome by design)
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  for (const side of [0, 1] as const) {
    ctx.beginPath()
    for (let f = 0; f <= FRETS; f++) {
      const [x, y] = points[kpIndex(f, side)]
      if (f === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.lineWidth = lw
    ctx.stroke()
  }
  for (let f = 0; f <= FRETS; f++) {
    const a = points[kpIndex(f, 0)]
    const b = points[kpIndex(f, 1)]
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.lineWidth = f === 0 || f === 12 ? lw * 1.8 : lw * 0.8
    ctx.strokeStyle = f === 0 || f === 12 ? '#ffffff' : 'rgba(255,255,255,0.7)'
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : String(err)

// Finds the neck with the network, then keeps it on the fret wires frame by frame
export function useFretDetection(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  active: boolean,
) {
  const [state, setState] = useState<DetectionState>({ status: 'off' })
  const modelRef = useRef<FretModel | null>(null)
  const glRef = useRef<GLWarp | null>(null)

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!active || !video || !canvas) return
    let cancelled = false
    let handle = 0
    let busy = false
    let emaMs: number | null = null
    let lastUi = 0
    let lastPhase: TrackPhase | null = null
    const smooth = new PointsFilter(26, {
      minCutoff: 1.2,
      beta: 0.03,
      dCutoff: 1,
    })

    const start = async () => {
      setState({ status: 'loading' })
      try {
        const meta = await fetch('/models/fretboard.json')
        if (!meta.ok) {
          if (!cancelled) setState({ status: 'missing' })
          return
        }
        const { loadFretModel } = await import('./fretModel')
        const { createGLWarp } = await import('./warpGL')
        modelRef.current ??= await loadFretModel()
        glRef.current ??= createGLWarp()
      } catch (err) {
        if (!cancelled) setState({ status: 'error', message: errorText(err) })
        return
      }
      const model = modelRef.current
      const gl = glRef.current
      if (cancelled || !model || !gl) return
      const tracker = new FretTracker(async () => {
        const det = await model.detect(
          video,
          video.videoWidth,
          video.videoHeight,
        )
        return det ? det.points : null
      })
      setState({
        status: 'running',
        backend: model.backend,
        ms: null,
        phase: 'searching',
      })

      const tick = async () => {
        if (cancelled) return
        if (!busy && video.videoWidth > 0) {
          busy = true
          const w = video.videoWidth
          const h = video.videoHeight
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w
            canvas.height = h
          }
          const t0 = performance.now()
          try {
            gl.upload(video, w, h)
            const res = await tracker.step(gl.warp)
            const ms = performance.now() - t0
            emaMs = emaMs === null ? ms : emaMs * 0.9 + ms * 0.1
            if (res.phase === 'searching') smooth.reset()
            const pts = res.points
              ? (smooth.filter(res.points, t0 / 1000) as Vec2[])
              : null
            const ctx = canvas.getContext('2d')
            if (ctx && !cancelled) drawNeck(ctx, pts, res.phase, w, h)
            if ((t0 - lastUi > 500 || res.phase !== lastPhase) && !cancelled) {
              lastUi = t0
              lastPhase = res.phase
              setState({
                status: 'running',
                backend: model.backend,
                ms: Math.round(emaMs),
                phase: res.phase,
              })
            }
          } catch (err) {
            if (!cancelled)
              setState({ status: 'error', message: errorText(err) })
            return
          } finally {
            busy = false
          }
        }
        handle = video.requestVideoFrameCallback(() => void tick())
      }
      void tick()
    }

    void start()
    return () => {
      cancelled = true
      video.cancelVideoFrameCallback(handle)
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [active, canvasRef, videoRef])

  return active ? state : ({ status: 'off' } as const)
}
