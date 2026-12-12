import type { Vec2 } from '../geometry/fretboard'

// Written by ml/export_onnx.py next to the .onnx file
export type ModelMeta = {
  imgsz: number
  keypoints: number
  // end2end: [1, N, 6 + K*3] rows of x1 y1 x2 y2 score class kpts (YOLO26, no NMS)
  // raw: [1, 4 + 1 + K*3, anchors] columns of cx cy w h score kpts (YOLO11)
  layout: 'end2end' | 'raw'
}

export type Box = { scale: number; padX: number; padY: number }

export type Detection = {
  score: number
  points: Vec2[] // camera pixels
  visible: number[] // keypoint confidence 0..1
}

// Same centring as Ultralytics' letterbox
export function letterbox(w: number, h: number, size: number): Box {
  const scale = Math.min(size / w, size / h)
  return {
    scale,
    padX: (size - w * scale) / 2,
    padY: (size - h * scale) / 2,
  }
}

const unbox = (b: Box, x: number, y: number): Vec2 => [
  (x - b.padX) / b.scale,
  (y - b.padY) / b.scale,
]

export function decode(
  data: Float32Array,
  dims: number[],
  meta: ModelMeta,
  box: Box,
  minScore = 0.25,
): Detection | null {
  const k = meta.keypoints
  if (meta.layout === 'end2end') {
    const [, n, stride] = dims
    if (stride !== 6 + k * 3)
      throw new Error(`unexpected output ${dims.join('x')}`)
    let best = -1
    let bestScore = minScore
    for (let i = 0; i < n; i++) {
      const s = data[i * stride + 4]
      if (s > bestScore) {
        bestScore = s
        best = i
      }
    }
    if (best < 0) return null
    const o = best * stride + 6
    const points: Vec2[] = []
    const visible: number[] = []
    for (let j = 0; j < k; j++) {
      points.push(unbox(box, data[o + j * 3], data[o + j * 3 + 1]))
      visible.push(data[o + j * 3 + 2])
    }
    return { score: bestScore, points, visible }
  }
  const [, rows, anchors] = dims
  if (rows !== 5 + k * 3) throw new Error(`unexpected output ${dims.join('x')}`)
  let best = -1
  let bestScore = minScore
  for (let a = 0; a < anchors; a++) {
    const s = data[4 * anchors + a]
    if (s > bestScore) {
      bestScore = s
      best = a
    }
  }
  if (best < 0) return null
  const at = (r: number) => data[r * anchors + best]
  const points: Vec2[] = []
  const visible: number[] = []
  for (let j = 0; j < k; j++) {
    points.push(unbox(box, at(5 + j * 3), at(6 + j * 3)))
    visible.push(at(7 + j * 3))
  }
  return { score: bestScore, points, visible }
}
