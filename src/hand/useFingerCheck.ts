import { type RefObject, useEffect, useRef, useState } from 'react'
import type { Fingered } from '../song/fingering'
import { stringFrame } from '../vision/neckGeometry'
import type { NeckLock } from '../vision/useFretDetection'
import {
  DEFAULT_CHECK,
  DEFAULT_SMOOTH,
  FingerCheckSmoother,
  checkFingers,
  type CheckOptions,
  type NoteCheck,
  type SmoothOptions,
} from './fingerCheck'
import {
  DEFAULT_TIP_MODEL,
  mapHands,
  type DetectedHand,
  type Fingertip,
  type TipModel,
} from './fingertips'
import {
  createHandDetector,
  hasHandModel,
  type HandDelegate,
  type HandDetector,
} from './handDetector'
import type { FromHandWorker, ToHandWorker } from './handWorker'

export type FingerFrame = {
  t: number // capture time (performance.now)
  width: number
  height: number
  hands: DetectedHand[] // every detected hand, camera pixels
  hand: number | null // index of the fretting hand
  tips: Fingertip[] // its fingertips on the board (empty without a locked neck)
}

export type FingerCheckState =
  | { status: 'off' }
  | { status: 'loading'; loaded?: number; total?: number | null } // model download
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | {
      status: 'running'
      delegate: HandDelegate
      ms: number | null // landmarker time per frame
      rate: number | null // landmarker results per second
    }

export type FingerCheckOptions = {
  neck: RefObject<NeckLock | null> // filled by useFretDetection
  notes: RefObject<{ now: readonly Fingered[] } | null> // e.g. usePractice().notesRef
  fretHand?: 'Left' | 'Right' // the hand on the neck, Left for a right-handed player
  model?: Partial<TipModel>
  check?: CheckOptions
  smooth?: SmoothOptions
  delegate?: HandDelegate
  // 'worker' keeps the page at 60 fps; 'main' exists to measure the difference
  where?: 'worker' | 'main'
  mainIntervalMs?: number // main-thread mode: least time between two runs
}

// Finds the fretting hand in the camera frames and checks the expected notes against
// its fingertips. Results go to refs so a 60 fps overlay can read them without React.
export function useFingerCheck(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
  opts: FingerCheckOptions,
) {
  const [state, setState] = useState<FingerCheckState>({ status: 'off' })
  const checks = useRef<NoteCheck[] | null>(null)
  const frame = useRef<FingerFrame | null>(null)
  const optsRef = useRef(opts)
  useEffect(() => {
    optsRef.current = opts
  })
  const where = opts.where ?? 'worker'
  const delegatePref = opts.delegate

  useEffect(() => {
    const video = videoRef.current
    if (!active || !video) return
    let cancelled = false
    let handle = 0
    let busy = false
    let delegate: HandDelegate | null = null
    let emaMs: number | null = null
    let lastUi = 0
    let lastRun = 0
    const stamps: number[] = []
    const smoother = new FingerCheckSmoother(
      optsRef.current.smooth ?? DEFAULT_SMOOTH,
    )
    let worker: Worker | null = null
    let detector: HandDetector | null = null

    const publish = (
      hands: DetectedHand[],
      width: number,
      height: number,
      t: number,
      ms: number,
    ) => {
      const o = optsRef.current
      const neck = o.neck.current
      const locked = neck && neck.phase !== 'searching' ? neck : null
      const mapped = locked
        ? mapHands(
            hands,
            stringFrame(locked.h, locked.strings),
            {
              ...DEFAULT_TIP_MODEL,
              ...o.model,
              frameWidth: width,
              frameHeight: height,
            },
            o.fretHand ? { fretHand: o.fretHand } : undefined,
          )
        : { hand: null, tips: [] }
      frame.current = { t, width, height, hands, ...mapped }
      const expected = o.notes.current?.now ?? []
      if (locked && neck?.phase === 'locked' && expected.length)
        checks.current = smoother.update(
          checkFingers(mapped.tips, expected, o.check ?? DEFAULT_CHECK),
          t,
        )
      else {
        checks.current = null
        smoother.reset()
      }
      const now = performance.now()
      stamps.push(now)
      while (stamps.length && now - stamps[0] > 2000) stamps.shift()
      emaMs = emaMs === null ? ms : emaMs * 0.9 + ms * 0.1
      if (now - lastUi > 500 && delegate) {
        lastUi = now
        const span = (stamps.at(-1)! - stamps[0]) / 1000
        setState({
          status: 'running',
          delegate,
          ms: Math.round(emaMs * 10) / 10,
          rate:
            stamps.length > 1
              ? Math.round(((stamps.length - 1) / span) * 10) / 10
              : null,
        })
      }
    }

    const fail = (message: string) => {
      busy = false
      setState({ status: 'error', message })
    }

    const tick = () => {
      if (cancelled) return
      const w = video.videoWidth
      const h = video.videoHeight
      if (delegate && !busy && w > 0) {
        const t = performance.now()
        if (worker) {
          busy = true
          const wk = worker
          createImageBitmap(video)
            .then((bitmap) => {
              if (cancelled) return bitmap.close()
              const msg: ToHandWorker = {
                type: 'frame',
                bitmap,
                width: w,
                height: h,
                t,
              }
              wk.postMessage(msg, [bitmap])
            })
            .catch(() => {
              busy = false
            })
        } else if (
          detector &&
          t - lastRun >= (optsRef.current.mainIntervalMs ?? 0)
        ) {
          lastRun = t
          try {
            const hands = detector.detect(video, w, h, t)
            publish(hands, w, h, t, performance.now() - t)
          } catch (err) {
            fail(err instanceof Error ? err.message : String(err))
          }
        }
      }
      handle = video.requestVideoFrameCallback(tick)
    }

    setState({ status: 'loading' })
    if (where === 'worker') {
      worker = new Worker(new URL('./handWorker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = (e: MessageEvent<FromHandWorker>) => {
        if (cancelled) return
        const m = e.data
        if (m.type === 'missing') return setState({ status: 'missing' })
        if (m.type === 'progress')
          return setState({
            status: 'loading',
            loaded: m.loaded,
            total: m.total,
          })
        if (m.type === 'error') return fail(m.message)
        if (m.type === 'ready') {
          delegate = m.delegate
          setState({ status: 'running', delegate, ms: null, rate: null })
          return
        }
        busy = false
        publish(m.hands, m.width, m.height, m.t, m.ms)
      }
      worker.postMessage({
        type: 'init',
        delegate: delegatePref,
      } satisfies ToHandWorker)
    } else {
      hasHandModel()
        .then(async (ok) => {
          if (cancelled) return
          if (!ok) return setState({ status: 'missing' })
          const d = await createHandDetector({
            mode: 'VIDEO',
            delegate: delegatePref,
          })
          if (cancelled) return d.close()
          detector = d
          delegate = d.delegate
          setState({ status: 'running', delegate, ms: null, rate: null })
        })
        .catch((err) => fail(err instanceof Error ? err.message : String(err)))
    }
    handle = video.requestVideoFrameCallback(tick)

    return () => {
      cancelled = true
      video.cancelVideoFrameCallback(handle)
      worker?.terminate()
      detector?.close()
      checks.current = null
      frame.current = null
    }
  }, [active, videoRef, where, delegatePref])

  return {
    state: active ? state : ({ status: 'off' } as const),
    checks,
    frame,
  }
}
