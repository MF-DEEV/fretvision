import { type RefObject, useEffect, useState } from 'react'
import { FRETS, kpIndex, type Vec2 } from '../geometry/fretboard'
import type { Backend } from './fretModel'
import { PointsFilter } from './oneEuro'
import type { TrackPhase } from './tracker'
import type { FromWorker, ToWorker } from './visionWorker'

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

// Finds the neck with the network, then keeps it on the fret wires frame by frame;
// the heavy work runs in a worker so the interface never waits for it
export function useFretDetection(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  active: boolean,
) {
  const [state, setState] = useState<DetectionState>({ status: 'off' })

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!active || !video || !canvas) return
    let cancelled = false
    let handle = 0
    let busy = false
    let backend: Backend | null = null
    let emaMs: number | null = null
    let lastUi = 0
    let lastPhase: TrackPhase | null = null
    let sentAt = 0
    let size = { w: 0, h: 0 }
    const smooth = new PointsFilter(26, {
      minCutoff: 1.2,
      beta: 0.03,
      dCutoff: 1,
    })
    const worker = new Worker(new URL('./visionWorker.ts', import.meta.url), {
      type: 'module',
    })

    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      if (cancelled) return
      const m = e.data
      if (m.type === 'missing') return setState({ status: 'missing' })
      if (m.type === 'error') {
        busy = false
        return setState({ status: 'error', message: m.message })
      }
      if (m.type === 'ready') {
        backend = m.backend
        setState({ status: 'running', backend, ms: null, phase: 'searching' })
        return
      }
      // result of the frame sent at sentAt
      busy = false
      const total = performance.now() - sentAt
      emaMs = emaMs === null ? total : emaMs * 0.9 + total * 0.1
      if (m.phase === 'searching') smooth.reset()
      const pts = m.points
        ? (smooth.filter(m.points, sentAt / 1000) as Vec2[])
        : null
      const ctx = canvas.getContext('2d')
      if (ctx) drawNeck(ctx, pts, m.phase, size.w, size.h)
      if ((sentAt - lastUi > 500 || m.phase !== lastPhase) && backend) {
        lastUi = sentAt
        lastPhase = m.phase
        setState({
          status: 'running',
          backend,
          ms: Math.round(emaMs),
          phase: m.phase,
        })
      }
    }

    const tick = () => {
      if (cancelled) return
      if (backend && !busy && video.videoWidth > 0) {
        busy = true
        const w = video.videoWidth
        const h = video.videoHeight
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
        }
        size = { w, h }
        sentAt = performance.now()
        createImageBitmap(video)
          .then((bitmap) => {
            if (cancelled) return bitmap.close()
            const msg: ToWorker = { type: 'frame', bitmap, width: w, height: h }
            worker.postMessage(msg, [bitmap])
          })
          .catch(() => {
            busy = false
          })
      }
      handle = video.requestVideoFrameCallback(tick)
    }

    setState({ status: 'loading' })
    worker.postMessage({ type: 'init' } satisfies ToWorker)
    handle = video.requestVideoFrameCallback(tick)

    return () => {
      cancelled = true
      video.cancelVideoFrameCallback(handle)
      worker.terminate()
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [active, canvasRef, videoRef])

  return active ? state : ({ status: 'off' } as const)
}
