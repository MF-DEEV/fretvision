// MediaPipe Hand Landmarker wrapper: works in a module worker and on the main thread
import { HandLandmarker } from '@mediapipe/tasks-vision'
import classicLoader from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import classicWasm from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import moduleLoader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import moduleWasm from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import { fetchBytes, isFile, type Progress } from '../media/fetchBytes'
import type { DetectedHand } from './fingertips'

export const HAND_MODEL_URL = '/models/hand_landmarker.task'

export type HandDelegate = 'GPU' | 'CPU'
export type HandMode = 'IMAGE' | 'VIDEO'

export type HandDetector = {
  delegate: HandDelegate
  // landmarks in pixels of a width x height frame; VIDEO mode needs increasing timestamps
  detect: (
    source: TexImageSource,
    width: number,
    height: number,
    timeMs?: number,
  ) => DetectedHand[]
  close: () => void
}

// a module worker cannot importScripts, the page cannot run the ES module loader
const fileset = () =>
  typeof document === 'undefined'
    ? { wasmLoaderPath: moduleLoader, wasmBinaryPath: moduleWasm }
    : { wasmLoaderPath: classicLoader, wasmBinaryPath: classicWasm }

export async function hasHandModel(url = HAND_MODEL_URL): Promise<boolean> {
  const r = await fetch(url, { method: 'HEAD' }).catch(() => null)
  return !!r && isFile(r)
}

export async function createHandDetector(
  opts: {
    mode?: HandMode
    delegate?: HandDelegate
    numHands?: number
    modelUrl?: string
    onProgress?: Progress // download of the model; without it MediaPipe fetches it
  } = {},
): Promise<HandDetector> {
  const mode = opts.mode ?? 'VIDEO'
  const url = opts.modelUrl ?? HAND_MODEL_URL
  const buffer = opts.onProgress ? await fetchBytes(url, opts.onProgress) : null
  const make = (delegate: HandDelegate) =>
    HandLandmarker.createFromOptions(fileset(), {
      baseOptions: buffer
        ? { modelAssetBuffer: buffer, delegate }
        : { modelAssetPath: url, delegate },
      runningMode: mode,
      numHands: opts.numHands ?? 2,
      // the fretting hand is half hidden behind the neck, so accept weaker detections
      minHandDetectionConfidence: 0.3,
      minHandPresenceConfidence: 0.3,
      minTrackingConfidence: 0.3,
    })
  let delegate: HandDelegate = opts.delegate ?? 'GPU'
  let lm: HandLandmarker
  try {
    lm = await make(delegate)
  } catch (err) {
    if (delegate === 'CPU') throw err
    console.warn('GPU hand landmarker unavailable, using CPU:', err)
    delegate = 'CPU'
    lm = await make(delegate)
  }
  let lastT = -1
  return {
    delegate,
    detect(source, width, height, timeMs) {
      let res
      if (mode === 'VIDEO') {
        // MediaPipe rejects timestamps that do not increase
        const t = Math.max(lastT + 1, Math.round(timeMs ?? performance.now()))
        lastT = t
        res = lm.detectForVideo(source, t)
      } else res = lm.detect(source)
      return res.landmarks.map((pts, i) => {
        const cat = res.handedness[i]?.[0]
        return {
          points: pts.map(
            (p) => [p.x * width, p.y * height] as [number, number],
          ),
          label: cat?.categoryName === 'Left' ? 'Left' : 'Right',
          score: cat?.score ?? 0,
        }
      })
    },
    close: () => lm.close(),
  }
}
