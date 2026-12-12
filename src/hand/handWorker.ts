// Runs the MediaPipe hand landmarker off the main thread, next to the neck worker
import type { DetectedHand } from './fingertips'
import {
  createHandDetector,
  hasHandModel,
  type HandDelegate,
  type HandDetector,
} from './handDetector'

export type ToHandWorker =
  | { type: 'init'; delegate?: HandDelegate }
  // width/height: size of the camera frame the landmarks should be scaled to
  | {
      type: 'frame'
      bitmap: ImageBitmap
      width: number
      height: number
      t: number
    }

export type FromHandWorker =
  | { type: 'ready'; delegate: HandDelegate }
  | { type: 'missing' }
  | { type: 'progress'; loaded: number; total: number | null }
  | { type: 'error'; message: string }
  | {
      type: 'hands'
      hands: DetectedHand[]
      width: number
      height: number
      t: number // capture time of the frame (main-thread clock)
      ms: number // landmarker time in the worker
    }

let detector: HandDetector | null = null

// typed view of the worker global without pulling the WebWorker lib into the DOM build
const scope = self as unknown as {
  postMessage: (m: FromHandWorker) => void
  onmessage: ((e: MessageEvent<ToHandWorker>) => void) | null
}
const post = (m: FromHandWorker) => scope.postMessage(m)
const message = (err: unknown) =>
  err instanceof Error ? err.message : String(err)

scope.onmessage = async (e: MessageEvent<ToHandWorker>) => {
  const msg = e.data
  if (msg.type === 'init') {
    try {
      if (!(await hasHandModel())) return post({ type: 'missing' })
      detector = await createHandDetector({
        mode: 'VIDEO',
        delegate: msg.delegate,
        onProgress: (loaded, total) =>
          post({ type: 'progress', loaded, total }),
      })
      post({ type: 'ready', delegate: detector.delegate })
    } catch (err) {
      post({ type: 'error', message: message(err) })
    }
    return
  }
  try {
    if (!detector) return
    const t0 = performance.now()
    const hands = detector.detect(msg.bitmap, msg.width, msg.height, msg.t)
    post({
      type: 'hands',
      hands,
      width: msg.width,
      height: msg.height,
      t: msg.t,
      ms: performance.now() - t0,
    })
  } catch (err) {
    post({ type: 'error', message: message(err) })
  } finally {
    msg.bitmap.close()
  }
}
