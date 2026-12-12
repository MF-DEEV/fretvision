// Runs the network, GPU rectification and tracking off the main thread
import type { Vec2 } from '../geometry/fretboard'
import { loadFretModel, type FretModel } from './fretModel'
import type { StringShift } from './neckGeometry'
import { FretTracker, type TrackPhase } from './tracker'
import { createGLWarp, type GLWarp } from './warpGL'

export type ToWorker =
  | { type: 'init' }
  | { type: 'frame'; bitmap: ImageBitmap; width: number; height: number }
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
let current: { bitmap: ImageBitmap; width: number; height: number } | null =
  null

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
      if (!meta.ok) return post({ type: 'missing' })
      model = await loadFretModel('/models', (loaded, total) =>
        post({ type: 'progress', loaded, total }),
      )
      gl = createGLWarp()
      tracker = new FretTracker(async () => {
        if (!model || !current) return null
        const det = await model.detect(
          current.bitmap,
          current.width,
          current.height,
        )
        return det ? det.points : null
      })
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
  current = msg
  try {
    gl.upload(msg.bitmap, msg.width, msg.height)
    const res = await tracker.step(gl.warp)
    post({
      type: 'result',
      phase: res.phase,
      points: res.points,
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
