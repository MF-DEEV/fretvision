// Synthetic MediaPipe hands placed on the fretboard through a camera, for tests
import type { Vec2 } from '../../geometry/fretboard'
import { pressX, stringPointMm } from '../../vision/neckGeometry'
import { DIP, TIP, type DetectedHand, type Finger } from '../fingertips'
import type { SynthCamera, V3 } from './synthCamera'

export type Placement = { finger: Finger; string: number; fret: number }

// Template position (mm) of a fingertip pressing string s at fret f, z mm above the board
export function pressPoint(string: number, fret: number, z = 0): V3 {
  const [x, y] = stringPointMm(string, pressX(fret))
  return [x, y, z]
}

// Every finger gets a tip and a last joint 18 mm towards the treble side, higher up;
// unplaced fingers hang below the neck. The rest of the landmarks sit near the palm.
export function handOn(
  cam: SynthCamera,
  placed: Placement[],
  opts: { z?: number; label?: 'Left' | 'Right'; at?: number } = {},
): DetectedHand {
  const z = opts.z ?? 0
  const palmX = opts.at ?? pressX(placed[0]?.fret ?? 3)
  const pts: Vec2[] = Array.from({ length: 21 }, (_, i) =>
    cam.project([palmX + i, 70, 30]),
  )
  for (const f of [1, 2, 3, 4] as Finger[]) {
    const p = placed.find((q) => q.finger === f)
    const tip: V3 = p
      ? pressPoint(p.string, p.fret, z)
      : [palmX + 12 * f, 60, 25]
    pts[TIP[f]] = cam.project(tip)
    pts[DIP[f]] = cam.project([tip[0], tip[1] + 18, tip[2] + 8])
  }
  return { points: pts, label: opts.label ?? 'Left', score: 0.9 }
}

// A hand somewhere else in the template plane (e.g. the strumming hand over the soundhole)
export function handAt(cam: SynthCamera, x: number, y: number): DetectedHand {
  return {
    points: Array.from({ length: 21 }, (_, i) =>
      cam.project([x + (i % 5) * 8, y + Math.floor(i / 5) * 6, 10]),
    ),
    label: 'Right',
    score: 0.9,
  }
}
