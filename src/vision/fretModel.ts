import * as ort from 'onnxruntime-web/webgpu'
import wasmMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import wasmBin from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import { KEYPOINTS } from '../geometry/fretboard'
import { fetchBytes, type Progress } from '../media/fetchBytes'
import { decode, letterbox, type Detection, type ModelMeta } from './decode'

// the WebGPU bundle runs on the asyncify build of the runtime
ort.env.wasm.wasmPaths = { mjs: wasmMjs, wasm: wasmBin }

export type Backend = 'webgpu' | 'wasm'

export type FretModel = {
  meta: ModelMeta
  backend: Backend
  detect: (
    source: CanvasImageSource,
    w: number,
    h: number,
  ) => Promise<Detection | null>
  dispose: () => Promise<void>
}

export async function loadFretModel(
  base = '/models',
  onProgress?: Progress, // download of the network weights
): Promise<FretModel> {
  const meta = (await (
    await fetch(`${base}/fretboard.json`)
  ).json()) as ModelMeta
  if (meta.keypoints !== KEYPOINTS)
    throw new Error(
      `model has ${meta.keypoints} keypoints, expected ${KEYPOINTS}`,
    )
  const weights = await fetchBytes(`${base}/fretboard.onnx`, onProgress)
  let session: ort.InferenceSession
  let backend: Backend = 'webgpu'
  try {
    if (!('gpu' in navigator)) throw new Error('no WebGPU')
    session = await ort.InferenceSession.create(weights, {
      executionProviders: ['webgpu'],
    })
  } catch (err) {
    console.warn('WebGPU unavailable for the fretboard model, using WASM:', err)
    backend = 'wasm'
    session = await ort.InferenceSession.create(weights, {
      executionProviders: ['wasm'],
    })
  }
  const size = meta.imgsz
  const canvas = new OffscreenCanvas(size, size)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no 2D canvas')
  const input = new Float32Array(3 * size * size)

  return {
    meta,
    backend,
    async detect(source, w, h) {
      const box = letterbox(w, h, size)
      ctx.fillStyle = 'rgb(114,114,114)'
      ctx.fillRect(0, 0, size, size)
      ctx.drawImage(source, box.padX, box.padY, w * box.scale, h * box.scale)
      const px = ctx.getImageData(0, 0, size, size).data
      const plane = size * size
      for (let i = 0; i < plane; i++) {
        input[i] = px[i * 4] / 255
        input[plane + i] = px[i * 4 + 1] / 255
        input[2 * plane + i] = px[i * 4 + 2] / 255
      }
      const feeds = {
        [session.inputNames[0]]: new ort.Tensor('float32', input, [
          1,
          3,
          size,
          size,
        ]),
      }
      const out = await session.run(feeds)
      const t = out[session.outputNames[0]]
      return decode(t.data as Float32Array, t.dims as number[], meta, box)
    },
    dispose: () => session.release(),
  }
}
