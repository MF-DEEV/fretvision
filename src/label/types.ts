import type { Pin } from '../geometry/fretboard'

export const LABEL_VERSION = 1
export const KEY_EVERY = 20 // keyframe every 20 frames = 2 s at 10 fps

export type LabelStatus = 'labeled' | 'partial' | 'empty' | 'skip'
export type LabelSource = 'manual' | 'propagated'

// One frame's label, coordinates in proxy pixels (1920x1080)
export type FrameLabel = {
  version: typeof LABEL_VERSION
  clip: string
  t: number
  width: number
  height: number
  status: LabelStatus
  source: LabelSource
  pins: Pin[]
  points: [number, number, number][] // x, y, v (2 = in frame, 0 = outside)
  quality: number | null // propagation: forward/backward disagreement, px
  reviewed: boolean
}

export type LabelSummary = Pick<
  FrameLabel,
  'status' | 'source' | 'quality' | 'reviewed'
>

export type ClipInfo = {
  clip: string
  count: number
  width: number
  height: number
  fps: number
}

export const frameName = (clip: string, t: number) =>
  `${clip}_t${String(t).padStart(5, '0')}`
