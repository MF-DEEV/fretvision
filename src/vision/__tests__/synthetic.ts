import {
  CLASSICAL,
  fitHomography,
  fretDistance,
  neckWidthAt,
  project,
  type Homography,
} from '../../geometry/fretboard'
import { TEMPLATE, cpuWarp, inv } from '../refine'

const W = 960
const H = 540
// neck pose like the real clips (half resolution): nut right, 12th fret left
const CORNERS: [number, number][] = [
  [760, 300],
  [784.5, 349],
  [406.5, 396.5],
  [419, 463],
]
export const H_TRUE: Homography = fitHomography(
  [0, 1, 24, 25].map((i) => TEMPLATE[i]),
  CORNERS,
)!
export const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const hw = (x: number) => neckWidthAt(Math.max(x, 0), CLASSICAL) / 2

type RGB = [number, number, number]
// hideBass: the background on the bass side matches the board (a dark shirt)
function colour(x: number, y: number, skin: boolean, hideBass = false): RGB {
  const bg: RGB = [24, 26, 28]
  if (skin && ((x + 1) / 13.3) ** 2 + (y / 23.3) ** 2 < 1)
    return [225, 165, 150]
  const w = hw(x)
  if (x < -6) return Math.abs(y) < w + 15 ? [140, 70, 40] : bg
  if (hideBass && y <= -w) return [95, 72, 60]
  if (Math.abs(y) >= w) return bg
  if (x < 0) return [235, 215, 170] // cream nut
  for (let i = 0; i < 6; i++) {
    const inset = 4 + (2 * x) / fx(12)
    const yi = -w + inset + (2 * (w - inset) * i) / 5
    if (Math.abs(y - yi) < 0.5) return [200, 195, 190]
  }
  for (let n = 1; n <= 13; n++)
    if (Math.abs(x - fx(n)) < 1.2) return [225, 220, 215]
  return [95, 72, 60] // rosewood
}

export function scene(skin = false, h: Homography = H_TRUE, hideBass = false) {
  const back = inv(h)!
  const data = new Uint8ClampedArray(W * H * 4)
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const acc = [0, 0, 0]
      for (const [ox, oy] of [
        [-0.25, -0.25],
        [0.25, -0.25],
        [-0.25, 0.25],
        [0.25, 0.25],
      ]) {
        const [x, y] = project(back, [px + ox, py + oy])
        const c = colour(x, y, skin, hideBass)
        acc[0] += c[0]
        acc[1] += c[1]
        acc[2] += c[2]
      }
      const o = (py * W + px) * 4
      data[o] = acc[0] / 4
      data[o + 1] = acc[1] / 4
      data[o + 2] = acc[2] / 4
      data[o + 3] = 255
    }
  return cpuWarp({ data, width: W, height: H })
}
