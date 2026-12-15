import {
  type Box,
  type Ink,
  seeded,
  strokePath,
  type Vec,
} from '@/components/sumi/brush'

export const DRY_MARGIN = 6

export type DashedFrameOptions = {
  weight?: number
  // the frame's lines sit this far inside the box
  margin?: number
  // the length of a dab and of the dry gap after it, px (each one varies a little)
  dash?: number
  gap?: number
}

// A frame of short brush dabs with dry gaps between them, the brush running low on
// ink: a place to drop something, or nothing here yet. Horizontal sides are painted
// left to right, vertical ones top to bottom.
export function dashedFramePaths(
  box: Box,
  seed: string,
  {
    weight = 1.4,
    margin = DRY_MARGIN,
    dash = 16,
    gap = 9,
  }: DashedFrameOptions = {},
): Ink[] {
  const rng = seeded(seed)
  const vary = (a: number, b: number) => a + (b - a) * rng()
  const x0 = margin
  const y0 = margin
  const x1 = box.width - margin
  const y1 = box.height - margin
  const sides: [Vec, Vec][] = [
    [
      [x0, y0],
      [x1, y0],
    ],
    [
      [x1, y0],
      [x1, y1],
    ],
    [
      [x0, y1],
      [x1, y1],
    ],
    [
      [x0, y0],
      [x0, y1],
    ],
  ]
  const inks: Ink[] = []
  sides.forEach(([a, b], side) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    // the hand drifts a little off the line, slowly, and each dab sits at a slight tilt
    const nx = -(b[1] - a[1]) / length
    const ny = (b[0] - a[0]) / length
    const room = Math.max(0, margin - weight * 1.6)
    let drift = 0
    const at = (s: number, off: number): Vec => [
      a[0] + ((b[0] - a[0]) * s) / length + nx * off,
      a[1] + ((b[1] - a[1]) * s) / length + ny * off,
    ]
    let s = vary(-0.3, 0.4) * dash
    let i = 0
    while (s < length - weight) {
      const start = Math.max(0, s)
      const end = Math.min(length, s + dash * vary(0.55, 1.55))
      drift = Math.max(-room, Math.min(room, drift + vary(-0.5, 0.5)))
      const tilt = vary(-0.45, 0.45)
      if (end - start > Math.max(weight * 3, dash * 0.3)) {
        inks.push(
          strokePath(
            {
              from: at(start, drift - tilt),
              to: at(end, drift + tilt),
              size: weight * vary(0.75, 1.35),
              head: weight,
              tail: (end - start) * vary(0.35, 0.6),
              press: 0.5,
              lift: 0.45,
              breathe: 0.25,
              wobble: 0.02,
              wobbleMax: Math.min(1, room),
            },
            box,
            `${seed}:${side}:${i}`,
          ),
        )
      }
      s = end + gap * vary(0.6, 1.7)
      i++
    }
  })
  return inks
}
