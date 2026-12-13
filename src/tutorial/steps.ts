// The practice-screen tour: one idea per step, each pointing at the real control
// (data-tour="…" on the element); the first target found on screen wins. The words of
// each step live in the dictionaries (src/i18n, `tour.steps`).
import type { Messages } from '../i18n'

export type SampleId = 'frame' | 'now' | 'next' | 'verdict' | 'first'

export type TourStepId =
  | 'frame'
  | 'now'
  | 'next'
  | 'verdict'
  | 'first'
  | 'play'
  | 'wait'
  | 'loop'
  | 'toggles'
  | 'legend'

export type StepContext = {
  target: string | null // which target was found on screen
  firstBeat: string // describeBeat of the song's first beat, '' for none
}

export type TourStep = {
  id: TourStepId
  targets: string[] // data-tour names; [] = no highlight, the card in the middle
  union?: boolean // highlight every target found together
  sample?: SampleId
  action?: 'wait-on' // a button in the card that switches on "Czekaj na mnie"
}

export const TOUR_STEPS: TourStep[] = [
  { id: 'frame', targets: ['stage'], sample: 'frame' },
  { id: 'now', targets: ['stage'], sample: 'now' },
  { id: 'next', targets: ['stage'], sample: 'next' },
  { id: 'verdict', targets: ['stage'], sample: 'verdict' },
  { id: 'first', targets: ['notes-now', 'stage'], sample: 'first' },
  { id: 'play', targets: ['transport-play', 'tempo'], union: true },
  { id: 'wait', targets: ['wait'], action: 'wait-on' },
  { id: 'loop', targets: ['loop'] },
  { id: 'toggles', targets: ['view-toggles'] },
  { id: 'legend', targets: ['legend-button', 'help'] },
]

// a step's words in the given language, its body filled in for what is on screen
export function stepText(step: TourStep, t: Messages, c: StepContext) {
  const s = t.tour.steps[step.id]
  return {
    title: s.title,
    body: typeof s.body === 'function' ? s.body(c) : s.body,
    still: s.still,
  }
}
