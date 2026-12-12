// Fretting-hand fingertips in template millimetres and the (string, fret) under them
import {
  CLASSICAL,
  fretDistance,
  neckWidthAt,
  project,
  type Homography,
  type Vec2,
} from '../geometry/fretboard'
import { STRING_INSET } from '../vision/neckGeometry'
import { inv } from '../vision/refine'
import { cameraCentre, type CameraCentre } from './camera'

// One hand from the landmarker, in camera pixels of the unmirrored frame
export type DetectedHand = {
  points: Vec2[] // 21 MediaPipe landmarks
  label: 'Left' | 'Right' // the subject's hand as MediaPipe sees it in an unmirrored frame
  score: number
}

export type Finger = 1 | 2 | 3 | 4 // index .. pinky
export const FINGERS: Finger[] = [1, 2, 3, 4]
export const TIP: Record<Finger, number> = { 1: 8, 2: 12, 3: 16, 4: 20 }
export const DIP: Record<Finger, number> = { 1: 7, 2: 11, 3: 15, 4: 19 }
export const MAX_FRET = 15 // the template reaches fret 12, the rest is extrapolated

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const X12 = fx(12)

// Continuous string coordinate: 1 = high E line, 6 = low E line, ~0.55 / ~6.45 the board edges
export function stringCoord([x, y]: Vec2): number {
  const half = neckWidthAt(Math.max(0, x), CLASSICAL) / 2
  const frac = (y + half) / (2 * half)
  const t = Math.min(1, Math.max(0, x / X12))
  const inset = STRING_INSET[0] + (STRING_INSET[1] - STRING_INSET[0]) * t
  return 6 - ((frac - inset) * 5) / (1 - 2 * inset)
}

// Fret space holding x: n when fret wire n-1 < x <= fret wire n, 0 behind the nut
export function fretAt(x: number): number {
  if (x <= 0) return 0
  let n = 1
  while (n < 24 && x > fx(n)) n++
  return n
}

// Fraction of the way through fret space n (0 = wire n-1, 1 = wire n)
export const fretFraction = (x: number, n: number) =>
  n <= 0 ? 0 : (x - fx(n - 1)) / (fx(n) - fx(n - 1))

export type Fingertip = {
  finger: Finger
  px: Vec2 // landmark in camera pixels
  mm: Vec2 // where it presses, template millimetres (parallax corrected)
  string: number // nearest string, 1 = high E .. 6 = low E
  fret: number // fret space, 0 = behind the nut
  across: number // continuous string coordinate (see stringCoord)
  onBoard: boolean // over the fretboard between the nut and MAX_FRET
}

// Settings for turning a fingertip landmark into the spot it presses
export type TipModel = {
  // the landmark sits on the end of the finger, the contact pad a bit back towards
  // the last joint: fraction of the tip -> DIP vector, in image pixels
  back: number
  // height of the landmark above the board plane (mm) seen by the camera at an angle
  heightMm: number
  // camera focal length in px for a 1920 px wide frame (scaled to the real width)
  focal1920: number
  frameWidth: number
  frameHeight: number
}

export const DEFAULT_TIP_MODEL: TipModel = {
  back: 0,
  heightMm: 0,
  focal1920: 1500,
  frameWidth: 1920,
  frameHeight: 1080,
}

export function locate(mm: Vec2): Omit<Fingertip, 'finger' | 'px' | 'mm'> {
  const across = stringCoord(mm)
  const fret = fretAt(mm[0])
  return {
    across,
    string: Math.min(6, Math.max(1, Math.round(across))),
    fret,
    onBoard: fret >= 1 && fret <= MAX_FRET && across >= 0 && across <= 7,
  }
}

// Parallax: the landmark is heightMm above the board, the ray from the camera through
// it lands farther from the camera's foot point; move it back along that ray
export function liftCorrect(
  a: Vec2,
  cam: CameraCentre | null,
  heightMm: number,
): Vec2 {
  if (!cam || heightMm === 0 || Math.abs(cam[2]) < 1) return a
  const k = heightMm / Math.abs(cam[2])
  return [a[0] + (cam[0] - a[0]) * k, a[1] + (cam[1] - a[1]) * k]
}

export function mapFingertips(
  hand: DetectedHand,
  h: Homography,
  model: TipModel = DEFAULT_TIP_MODEL,
  hInv: Homography | null = inv(h),
  cam: CameraCentre | null = model.heightMm
    ? cameraCentre(h, (model.focal1920 * model.frameWidth) / 1920, model)
    : null,
): Fingertip[] {
  if (!hInv) return []
  return FINGERS.map((finger) => {
    const tip = hand.points[TIP[finger]]
    const dip = hand.points[DIP[finger]]
    const px: Vec2 = [
      tip[0] + model.back * (dip[0] - tip[0]),
      tip[1] + model.back * (dip[1] - tip[1]),
    ]
    const mm = liftCorrect(project(hInv, px), cam, model.heightMm)
    return { finger, px: tip, mm, ...locate(mm) }
  })
}

export type HandPick = {
  fretHand: 'Left' | 'Right' // the hand on the neck (Left for a right-handed player)
}

// The fretting hand is the one with its fingers over the board; the strumming hand sits
// past the soundhole, far beyond the last fret. Handedness only breaks ties.
export function pickFrettingHand(
  hands: DetectedHand[],
  h: Homography,
  pick: HandPick = { fretHand: 'Left' },
  hInv: Homography | null = inv(h),
): number | null {
  if (!hInv) return null
  let best: number | null = null
  let bestScore = -Infinity
  hands.forEach((hand, i) => {
    let near = 0
    let sumX = 0
    for (const f of FINGERS) {
      const mm = project(hInv, hand.points[TIP[f]])
      sumX += mm[0]
      const s = stringCoord(mm)
      if (mm[0] > -15 && mm[0] < fx(MAX_FRET) + 20 && s > -1.5 && s < 8.5)
        near++
    }
    if (near < 2) return
    const score =
      near + (hand.label === pick.fretHand ? 1.5 : 0) - sumX / 4 / 1000
    if (score > bestScore) {
      bestScore = score
      best = i
    }
  })
  return best
}

export type MappedHand = {
  hand: number | null // index into the detected hands
  tips: Fingertip[]
}

export function mapHands(
  hands: DetectedHand[],
  h: Homography,
  model: TipModel = DEFAULT_TIP_MODEL,
  pick?: HandPick,
): MappedHand {
  const hInv = inv(h)
  const i = pickFrettingHand(hands, h, pick, hInv)
  if (i === null) return { hand: null, tips: [] }
  return { hand: i, tips: mapFingertips(hands[i], h, model, hInv) }
}
