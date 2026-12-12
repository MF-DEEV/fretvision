import { describe, expect, it } from 'vitest'
import { decode, letterbox, type ModelMeta } from '../decode'

const K = 26

describe('letterbox', () => {
  it('fits a 16:9 frame into a square with centred padding', () => {
    const b = letterbox(1920, 1080, 960)
    expect(b.scale).toBeCloseTo(0.5)
    expect(b.padX).toBeCloseTo(0)
    expect(b.padY).toBeCloseTo((960 - 540) / 2)
  })
})

describe('decode', () => {
  const box = letterbox(1920, 1080, 960)
  const kpt = (j: number): [number, number] => [100 + j * 10, 300 + j]

  it('reads the best end2end row and maps points back to camera pixels', () => {
    const meta: ModelMeta = { imgsz: 960, keypoints: K, layout: 'end2end' }
    const stride = 6 + K * 3
    const n = 3
    const data = new Float32Array(n * stride)
    data[4] = 0.4 // row 0
    data[2 * stride + 4] = 0.9 // best
    for (let j = 0; j < K; j++) {
      const [x, y] = kpt(j)
      data[2 * stride + 6 + j * 3] = x
      data[2 * stride + 6 + j * 3 + 1] = y
      data[2 * stride + 6 + j * 3 + 2] = 0.8
    }
    const d = decode(data, [1, n, stride], meta, box)!
    expect(d.score).toBeCloseTo(0.9)
    expect(d.points).toHaveLength(K)
    expect(d.points[0][0]).toBeCloseTo(100 / 0.5)
    expect(d.points[0][1]).toBeCloseTo((300 - box.padY) / 0.5)
    expect(d.visible[5]).toBeCloseTo(0.8)
  })

  it('reads the best raw anchor column', () => {
    const meta: ModelMeta = { imgsz: 960, keypoints: K, layout: 'raw' }
    const rows = 5 + K * 3
    const anchors = 4
    const data = new Float32Array(rows * anchors)
    data[4 * anchors + 1] = 0.7 // best anchor 1
    for (let j = 0; j < K; j++) {
      const [x, y] = kpt(j)
      data[(5 + j * 3) * anchors + 1] = x
      data[(6 + j * 3) * anchors + 1] = y
      data[(7 + j * 3) * anchors + 1] = 0.6
    }
    const d = decode(data, [1, rows, anchors], meta, box)!
    expect(d.score).toBeCloseTo(0.7)
    expect(d.points[25][0]).toBeCloseTo(kpt(25)[0] / 0.5)
    expect(d.visible[0]).toBeCloseTo(0.6)
  })

  it('returns null when nothing beats the threshold', () => {
    const meta: ModelMeta = { imgsz: 960, keypoints: K, layout: 'end2end' }
    const stride = 6 + K * 3
    const data = new Float32Array(2 * stride)
    data[4] = 0.1
    expect(decode(data, [1, 2, stride], meta, box)).toBeNull()
  })

  it('rejects an output that does not match the metadata', () => {
    const meta: ModelMeta = { imgsz: 960, keypoints: K, layout: 'end2end' }
    expect(() => decode(new Float32Array(10), [1, 1, 10], meta, box)).toThrow()
  })
})
