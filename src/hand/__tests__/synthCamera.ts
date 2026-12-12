// Pinhole camera looking at the fretboard plane (z = 0), for tests
import type { Homography, Vec2 } from '../../geometry/fretboard'

export type V3 = [number, number, number]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const norm = (a: V3): V3 => {
  const n = Math.hypot(...a)
  return [a[0] / n, a[1] / n, a[2] / n]
}

export type SynthCamera = {
  centre: V3
  focal: number
  size: [number, number]
  h: Homography // template mm (z = 0) -> image px
  project: (p: V3) => Vec2
}

// up is the world direction that should appear at the top of the image
export function lookAt(
  centre: V3,
  target: V3,
  up: V3,
  focal = 1500,
  size: [number, number] = [1920, 1080],
): SynthCamera {
  const f = norm(sub(target, centre))
  const right = norm(cross(f, up))
  const down = cross(f, right)
  const R = [right, down, f]
  const t = R.map(
    (r) => -(r[0] * centre[0] + r[1] * centre[1] + r[2] * centre[2]),
  )
  const [cx, cy] = [size[0] / 2, size[1] / 2]
  const K = [focal, 0, cx, 0, focal, cy, 0, 0, 1]
  // P = K [R | t]
  const P = [0, 1, 2].map((i) =>
    [0, 1, 2, 3].map((j) =>
      [0, 1, 2].reduce(
        (s, k) => s + K[i * 3 + k] * (j < 3 ? R[k][j] : t[k]),
        0,
      ),
    ),
  )
  const project = (p: V3): Vec2 => {
    const q = P.map(
      (row) => row[0] * p[0] + row[1] * p[1] + row[2] * p[2] + row[3],
    )
    return [q[0] / q[2], q[1] / q[2]]
  }
  const h = [0, 1, 2].flatMap((i) => [P[i][0], P[i][1], P[i][3]])
  return { centre, focal, size, h: h.map((v) => v / h[8]), project }
}

// A view like the real clips: camera in front of the player, nut on the image right,
// bass edge at the top, looking slightly up from below the neck
export const frontCamera = (centre: V3 = [180, 260, 520]) =>
  lookAt(centre, [170, 0, 0], [0, -1, 0])
