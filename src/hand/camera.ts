// Camera position relative to the fretboard plane, from the board homography
import type { Homography } from '../geometry/fretboard'

export type CameraCentre = [number, number, number] // template mm, z = height above the board

// H ~ K [r1 r2 t] for the plane z = 0 (template mm -> image px). With the focal length
// and principal point known, the columns give the rotation and translation, and the
// camera centre is -R^T t. The board normal r1 x r2 points towards the camera when
// z comes out positive.
export function cameraCentre(
  h: Homography,
  focalPx: number,
  frame: { frameWidth: number; frameHeight?: number },
): CameraCentre | null {
  const cx = frame.frameWidth / 2
  const cy = (frame.frameHeight ?? (frame.frameWidth * 9) / 16) / 2
  const col = (j: number): [number, number, number] => [
    (h[j] - cx * h[6 + j]) / focalPx,
    (h[3 + j] - cy * h[6 + j]) / focalPx,
    h[6 + j],
  ]
  const b1 = col(0)
  const b2 = col(1)
  const b3 = col(2)
  const n1 = Math.hypot(...b1)
  const n2 = Math.hypot(...b2)
  if (!(n1 > 0 && n2 > 0)) return null
  let l = 2 / (n1 + n2)
  if (b3[2] * l < 0) l = -l // the board is in front of the camera
  const r1 = b1.map((v) => v * l)
  const r2 = b2.map((v) => v * l)
  const t = b3.map((v) => v * l)
  const r3 = [
    r1[1] * r2[2] - r1[2] * r2[1],
    r1[2] * r2[0] - r1[0] * r2[2],
    r1[0] * r2[1] - r1[1] * r2[0],
  ]
  // C = -R^T t with R = [r1 r2 r3] as columns
  const c: CameraCentre = [
    -(r1[0] * t[0] + r1[1] * t[1] + r1[2] * t[2]),
    -(r2[0] * t[0] + r2[1] * t[1] + r2[2] * t[2]),
    -(r3[0] * t[0] + r3[1] * t[1] + r3[2] * t[2]),
  ]
  return c.every(Number.isFinite) ? c : null
}
