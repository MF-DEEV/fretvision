import {
  CLASSICAL,
  FRETS,
  KEYPOINTS,
  canFit,
  fitHomography,
  fitNeck,
  kpIndex,
  project,
  templatePoint,
  type NeckFit,
  type NeckSpec,
  type Pin,
} from '../geometry/fretboard'
import type { FrameLabel } from './types'

// Order of the first four clicks on an unlabeled frame
export function placementOrder(nearFret: number, farFret: number): number[] {
  return [
    kpIndex(nearFret, 0),
    kpIndex(nearFret, 1),
    kpIndex(farFret, 0),
    kpIndex(farFret, 1),
  ]
}

export function nextPlacement(
  pins: Pin[],
  nearFret: number,
  farFret: number,
): number | null {
  if (canFit(pins)) return null
  const taken = new Set(pins.map((p) => p.id))
  return placementOrder(nearFret, farFret).find((id) => !taken.has(id)) ?? null
}

export function setPin(pins: Pin[], pin: Pin): Pin[] {
  return [...pins.filter((p) => p.id !== pin.id), pin]
}

export const inFrame = (x: number, y: number, w: number, h: number) =>
  x >= 0 && y >= 0 && x < w && y < h

export function labelPoints(
  fit: NeckFit | null,
  width: number,
  height: number,
): FrameLabel['points'] {
  if (!fit) return []
  return fit.points.map(([x, y]) => [
    Math.round(x * 100) / 100,
    Math.round(y * 100) / 100,
    inFrame(x, y, width, height) ? 2 : 0,
  ])
}

// Turns a propagated label into 4 corner pins of its best-fit homography,
// so refitting reproduces the label instead of trusting single points
export function pinsFromPoints(
  points: FrameLabel['points'],
  spec: NeckSpec = CLASSICAL,
): Pin[] {
  if (points.length !== KEYPOINTS) return []
  const ids = points.map((_, id) => id)
  const h = fitHomography(
    ids.map((id) => templatePoint(id, spec)),
    ids.map((id): [number, number] => [points[id][0], points[id][1]]),
  )
  const corners = [
    kpIndex(0, 0),
    kpIndex(0, 1),
    kpIndex(FRETS, 0),
    kpIndex(FRETS, 1),
  ]
  return corners.map((id) => {
    const [x, y] = h ? project(h, templatePoint(id, spec)) : points[id]
    return { id, x, y }
  })
}

export function fitPins(pins: Pin[], spec: NeckSpec = CLASSICAL) {
  return fitNeck(pins, spec)
}

export const fretLabel = (fret: number) =>
  fret === 0 ? 'siodełko' : `próg ${fret}`

export function pinName(id: number): string {
  const fret = Math.floor(id / 2)
  const side = id % 2 === 0 ? 'gruba struna (E6)' : 'cienka struna (E1)'
  return `${fretLabel(fret)}, ${side}`
}
