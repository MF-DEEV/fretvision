import { type RefObject, useEffect, useState } from 'react'
import {
  fitHomography,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'
import type { NoteCheck } from '../hand/fingerCheck'
import {
  drawNeck,
  drawNotes,
  type NeckOptions,
  type NotesOptions,
  type NotesToShow,
} from './drawOverlay'
import type { Backend } from './fretModel'
import { stringFrame, type StringShift } from './neckGeometry'
import { TEMPLATE } from './refine'
import { PointsFilter } from './oneEuro'
import type { TrackPhase } from './tracker'
import type { FromWorker, ToWorker } from './visionWorker'

// The neck as last seen: template mm -> camera px, for anything else that needs it;
// strings: this view's string correction (stringFrame(h, strings) places things on strings)
export type NeckLock = {
  h: Homography
  phase: TrackPhase
  t: number
  strings?: StringShift | null
}

// What the overlay draws besides the dots, read every frame (settings "Na gryfie")
export type OverlayDraw = Pick<NeckOptions, 'stringLines' | 'fretNumbers'> &
  Pick<NotesOptions, 'fingerNumbers' | 'noteNames' | 'tuning'>

const UNSURE_ALPHA = 0.2 // dots while the tracker holds the last position

export type DetectionState =
  | { status: 'off' }
  | { status: 'loading'; loaded?: number; total?: number | null } // model download
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | {
      status: 'running'
      backend: Backend
      ms: number | null
      phase: TrackPhase
    }

// The overlay draws in camera px, but its backing store follows the screen: camera px
// times the device px each one covers in the video box (object-fit: contain), so dots
// and numbers stay sharp on a large or high-density screen
function fitCanvas(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const c = ctx.canvas
  const fit = Math.min(c.clientWidth / w, c.clientHeight / h) || 1
  const k = Math.min(3, Math.max(1, fit * (globalThis.devicePixelRatio || 1)))
  const bw = Math.round(w * k)
  const bh = Math.round(h * k)
  if (c.width !== bw || c.height !== bh) {
    c.width = bw
    c.height = bh
  }
  ctx.setTransform(bw / w, 0, 0, bh / h, 0, 0)
}

// Finds the neck with the network, then keeps it on the fret wires frame by frame;
// the heavy work runs in a worker so the interface never waits for it
export function useFretDetection(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  active: boolean,
  overlay: {
    notes: RefObject<NotesToShow | null>
    mirror: RefObject<boolean>
    neck?: RefObject<NeckLock | null> // written on every tracker result
    checks?: RefObject<readonly NoteCheck[] | null> // finger verdicts drawn on the dots
    options?: RefObject<OverlayDraw | null> // optional parts of the drawing
    // the player is left-handed: frames are mirrored for the network and the tracker
    // (they only know right-handed necks) and the points mirrored back
    flip?: RefObject<boolean>
  },
) {
  const [state, setState] = useState<DetectionState>({ status: 'off' })
  const { notes, mirror, neck: neckOut, checks, options, flip } = overlay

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
    let neck: Homography | null = null
    let strings: StringShift | null = null
    let cover: number[] | null = null
    let phase: TrackPhase = 'searching'
    let shownNow: unknown = null
    let nowSince = -Infinity
    let drawRaf = 0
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
      if (m.type === 'progress')
        return setState({
          status: 'loading',
          loaded: m.loaded,
          total: m.total,
        })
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
      neck = pts ? fitHomography(TEMPLATE, pts) : null
      strings = m.strings
      cover = m.cover
      phase = m.phase
      if (neckOut)
        neckOut.current = neck ? { h: neck, phase, t: sentAt, strings } : null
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

    const tick = (now: number, meta?: VideoFrameCallbackMetadata) => {
      if (cancelled) return
      if (backend && !busy && video.videoWidth > 0) {
        busy = true
        const w = video.videoWidth
        const h = video.videoHeight
        sentAt = performance.now()
        // when the camera took the frame: the tracker predicts motion from these
        const time = meta?.captureTime ?? meta?.presentationTime ?? now
        createImageBitmap(video)
          .then((bitmap) => {
            if (cancelled) return bitmap.close()
            const msg: ToWorker = {
              type: 'frame',
              bitmap,
              width: w,
              height: h,
              time,
              flip: flip?.current ?? false,
            }
            worker.postMessage(msg, [bitmap])
          })
          .catch(() => {
            busy = false
          })
      }
      handle = video.requestVideoFrameCallback(tick)
    }

    // overlay at display rate, so the countdown ring moves smoothly between results
    const draw = () => {
      if (cancelled) return
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        const vw = video.videoWidth
        if (neck && vw > 0) {
          fitCanvas(ctx, vw, video.videoHeight)
          const t = performance.now()
          const o = options?.current
          drawNeck(
            ctx,
            neck,
            phase,
            Math.max(2, vw / 700),
            { strings, cover },
            {
              stringLines: o?.stringLines,
              fretNumbers: o?.fretNumbers,
              mirror: mirror.current,
            },
          )
          const shown = notes.current
          // locked: the dots; unsure ("Za szybko"): the same dots dimmed to 20%
          if (shown && phase !== 'searching') {
            if (shown.now !== shownNow) {
              shownNow = shown.now
              nowSince = t
            }
            drawNotes(
              ctx,
              stringFrame(neck, strings),
              shown,
              mirror.current,
              checks?.current,
              t,
              {
                fingerNumbers: o?.fingerNumbers,
                noteNames: o?.noteNames,
                tuning: o?.tuning,
                alpha: phase === 'locked' ? 1 : UNSURE_ALPHA,
                appearedAt: nowSince,
              },
            )
          }
        }
      }
      drawRaf = requestAnimationFrame(draw)
    }

    setState({ status: 'loading' })
    worker.postMessage({ type: 'init' } satisfies ToWorker)
    handle = video.requestVideoFrameCallback(tick)
    drawRaf = requestAnimationFrame(draw)

    return () => {
      cancelled = true
      video.cancelVideoFrameCallback(handle)
      cancelAnimationFrame(drawRaf)
      worker.terminate()
      if (neckOut) neckOut.current = null
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [
    active,
    canvasRef,
    videoRef,
    notes,
    mirror,
    neckOut,
    checks,
    options,
    flip,
  ])

  return active ? state : ({ status: 'off' } as const)
}
