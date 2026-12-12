import { type RefObject, useEffect, useRef, useState } from 'react'
import { FRETS, kpIndex } from '../geometry/fretboard'
import type { Detection } from './decode'
import type { Backend, FretModel } from './fretModel'

export type DetectionState =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | {
      status: 'running'
      backend: Backend
      ms: number | null
      score: number | null
    }

const VISIBLE = 0.5

export function drawDetection(
  ctx: CanvasRenderingContext2D,
  det: Detection | null,
  w: number,
  h: number,
) {
  ctx.clearRect(0, 0, w, h)
  if (!det) return
  const p = det.points
  const lw = Math.max(2, w / 640)
  ctx.lineCap = 'round'
  for (const side of [0, 1] as const) {
    ctx.beginPath()
    for (let f = 0; f <= FRETS; f++) {
      const [x, y] = p[kpIndex(f, side)]
      if (f === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = lw
    ctx.stroke()
  }
  for (let f = 0; f <= FRETS; f++) {
    const a = p[kpIndex(f, 0)]
    const b = p[kpIndex(f, 1)]
    const sure =
      det.visible[kpIndex(f, 0)] > VISIBLE &&
      det.visible[kpIndex(f, 1)] > VISIBLE
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.strokeStyle =
      f === 0 || f === 12
        ? 'rgba(255,214,10,0.95)'
        : sure
          ? 'rgba(255,255,255,0.8)'
          : 'rgba(255,255,255,0.35)'
    ctx.lineWidth = lw
    ctx.stroke()
  }
}

// Runs the fretboard model on every camera frame it can keep up with
export function useFretDetection(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  active: boolean,
) {
  const [state, setState] = useState<DetectionState>({ status: 'off' })
  const modelRef = useRef<FretModel | null>(null)

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!active || !video || !canvas) return
    let cancelled = false
    let handle = 0
    let busy = false
    let emaMs: number | null = null
    let lastUi = 0

    const start = async () => {
      setState({ status: 'loading' })
      try {
        const meta = await fetch('/models/fretboard.json')
        if (!meta.ok) {
          if (!cancelled) setState({ status: 'missing' })
          return
        }
        const { loadFretModel } = await import('./fretModel')
        modelRef.current ??= await loadFretModel()
      } catch (err) {
        if (!cancelled)
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : String(err),
          })
        return
      }
      const model = modelRef.current
      if (cancelled || !model) return
      setState({
        status: 'running',
        backend: model.backend,
        ms: null,
        score: null,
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
            const det = await model.detect(video, w, h)
            const ms = performance.now() - t0
            emaMs = emaMs === null ? ms : emaMs * 0.9 + ms * 0.1
            const ctx = canvas.getContext('2d')
            if (ctx && !cancelled) drawDetection(ctx, det, w, h)
            if (t0 - lastUi > 500 && !cancelled) {
              lastUi = t0
              setState({
                status: 'running',
                backend: model.backend,
                ms: Math.round(emaMs),
                score: det ? Math.round(det.score * 100) / 100 : null,
              })
            }
          } catch (err) {
            if (!cancelled)
              setState({
                status: 'error',
                message: err instanceof Error ? err.message : String(err),
              })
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
