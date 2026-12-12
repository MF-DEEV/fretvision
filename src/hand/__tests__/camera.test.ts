import { describe, expect, it } from 'vitest'
import { project } from '../../geometry/fretboard'
import { inv } from '../../vision/refine'
import { cameraCentre } from '../camera'
import { liftCorrect } from '../fingertips'
import { frontCamera, lookAt } from './synthCamera'

describe('camera centre from the board homography', () => {
  it('recovers the camera position for several viewpoints', () => {
    for (const c of [
      [180, 260, 520],
      [60, -150, 400],
      [300, 400, 300],
    ] as [number, number, number][]) {
      const cam = frontCamera(c)
      const got = cameraCentre(cam.h, cam.focal, {
        frameWidth: 1920,
        frameHeight: 1080,
      })!
      got.forEach((v, i) => expect(v).toBeCloseTo(c[i], 3))
    }
  })
  it('keeps the camera on the positive side whatever the axis orientation', () => {
    const cam = lookAt([150, 0, 600], [150, 0, 0], [-1, 0, 0])
    const got = cameraCentre(cam.h, cam.focal, {
      frameWidth: 1920,
      frameHeight: 1080,
    })!
    expect(got[2]).toBeCloseTo(600, 3)
  })
  it('undoes the parallax of a point above the board', () => {
    const cam = frontCamera()
    const hInv = inv(cam.h)!
    const c = cameraCentre(cam.h, cam.focal, {
      frameWidth: 1920,
      frameHeight: 1080,
    })
    for (const [x, y, z] of [
      [100, -10, 12],
      [40, 20, 8],
      [250, 0, 20],
    ]) {
      const seen = project(hInv, cam.project([x, y, z]))
      expect(Math.hypot(seen[0] - x, seen[1] - y)).toBeGreaterThan(0.5)
      const fixed = liftCorrect(seen, c, z)
      expect(fixed[0]).toBeCloseTo(x, 6)
      expect(fixed[1]).toBeCloseTo(y, 6)
    }
  })
})
