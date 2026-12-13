// Runs the network, GPU rectification and tracking off the main thread
import type { Vec2 } from '../geometry/fretboard'
import { isFile } from '../media/fetchBytes'
import { loadFretModel, type FretModel } from './fretModel'
import type { StringShift } from './neckGeometry'
import { FretTracker, type TrackPhase } from './tracker'
import { createGLWarp, type GLWarp } from './warpGL'

export type ToWorker =
  | { type: 'init' }
  | {
      type: 'frame'
      bitmap: ImageBitmap
      width: number
      height: number
      time?: number // ms, when the frame was taken (main-thread clock)
      flip?: boolean // mirror the frame first (left-handed player)
    }
  | { type: 'reset' }

export type FromWorker =
  | { type: 'ready'; backend: FretModel['backend'] }
  | { type: 'missing' }
  | { type: 'progress'; loaded: number; total: number | null }
  | { type: 'error'; message: string }
  | {
      type: 'result'
      phase: TrackPhase
      points: Vec2[] | null
      strings: StringShift | null
      cover: number[] | null
      ms: number
    }

let model: FretModel | null = null
let gl: GLWarp | null = null
let tracker: FretTracker | null = null
let current: {
  source: CanvasImageSource
  width: number
  height: number
} | null = null
let flipped = false
let frameTime: number | null = null
let flipCanvas: OffscreenCanvas | null = null

// The network and the refinement learned right-handed necks; a left-handed player's
// neck is their mirror image, so the frame is mirrored before both and the points
// mirrored back afterwards (the homography then carries the reflection)
function mirrorFrame(bitmap: ImageBitmap, w: number, h: number) {
  if (!flipCanvas || flipCanvas.width !== w || flipCanvas.height !== h)
    flipCanvas = new OffscreenCanvas(w, h)
  const ctx = flipCanvas.getContext('2d')
  if (!ctx) throw new Error('no 2D canvas for mirroring')
  ctx.setTransform(-1, 0, 0, 1, w, 0)
  ctx.drawImage(bitmap, 0, 0)
  return flipCanvas
}

// typed view of the worker global without pulling the WebWorker lib into the DOM build
const scope = self as unknown as {
  postMessage: (m: FromWorker) => void
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null
}
const post = (m: FromWorker) => scope.postMessage(m)

scope.onmessage = async (e: MessageEvent<ToWorker>) => {
  const msg = e.data
  if (msg.type === 'init') {
    try {
      const meta = await fetch('/models/fretboard.json')
      if (!isFile(meta)) return post({ type: 'missing' })
      model = await loadFretModel('/models', (loaded, total) =>
        post({ type: 'progress', loaded, total }),
      )
      gl = createGLWarp()
      tracker = new FretTracker(
        async () => {
          if (!model || !current) return null
          const det = await model.detect(
            current.source,
            current.width,
            current.height,
          )
          return det ? det.points : null
        },
        undefined,
        () => frameTime ?? performance.now(),
      )
      post({ type: 'ready', backend: model.backend })
    } catch (err) {
      post({
        type: 'error',
        message: err instanceof Error ? err.message : String(err),
      })
    }
    return
  }
  if (msg.type === 'reset') {
    tracker?.reset()
    return
  }
  if (!gl || !tracker) {
    msg.bitmap.close()
    return
  }
  const t0 = performance.now()
  const flip = !!msg.flip
  // the tracker's neck lives in mirrored or plain pixels: never mix the two
  if (flip !== flipped) {
    flipped = flip
    tracker.reset()
  }
  try {
    const w = msg.width
    const source = flip ? mirrorFrame(msg.bitmap, w, msg.height) : msg.bitmap
    current = { source, width: w, height: msg.height }
    frameTime = msg.time ?? null
    gl.upload(source, w, msg.height)
    const res = await tracker.step(gl.warp)
    post({
      type: 'result',
      phase: res.phase,
      points:
        flip && res.points
          ? res.points.map(([x, y]) => [w - x, y] as Vec2)
          : res.points,
      // template-space readings: the same whichever way the frame was turned
      strings: res.strings,
      cover: res.cover,
      ms: performance.now() - t0,
    })
  } catch (err) {
    post({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    })
  } finally {
    msg.bitmap.close()
    current = null
  }
}
