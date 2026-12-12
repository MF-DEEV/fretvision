import type { Pin } from '../geometry/fretboard'

export const LABEL_VERSION = 1
export const KEY_EVERY = 20 // keyframe every 20 frames = 2 s at 10 fps

export type LabelStatus = 'labeled' | 'partial' | 'empty' | 'skip'
// propagated: tracked between keyframes; auto: tracked and snapped to the frets
export type LabelSource = 'manual' | 'propagated' | 'auto'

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
  // propagated: forward/backward disagreement, auto: fit residual (px); null = unsure
  quality: number | null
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

export const REVIEW_PX = 6 // propagated frames that disagree more than this need a look

export function needsReview(s: LabelSummary | undefined): boolean {
  if (!s || s.source === 'manual' || s.status !== 'labeled' || s.reviewed)
    return false
  if (s.quality === null) return true
  return s.source === 'propagated' && s.quality > REVIEW_PX
}
