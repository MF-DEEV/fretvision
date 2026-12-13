// The small drawn examples: a few notes on a straight neck, drawn by the real overlay
// code (drawNotes), so they look exactly like the marks on the camera image
import type { NoteCheck, Verdict } from '../hand/fingerCheck'
import type { Fingered } from '../song/fingering'
import { CROSS_MS, type NotesToShow } from '../vision/drawOverlay'

export type SampleFrame = {
  notes: NotesToShow
  checks: NoteCheck[] | null
  now: number // the overlay's clock for this picture, ms
  appearedAt?: number // when the notes to play became "now"
  alpha?: number // the whole layer (0.2 when the tracker is unsure)
  neck?: number // the outline's alpha: 1 at the flash, 0.5 held, 0 not found yet
}

export type Sample = {
  lastFret: number // the neck shows from the nut to just past this fret
  duration: number // ms of motion; 0 is a still picture
  frame: (t: number) => SampleFrame // t from the start; t >= duration is where it rests
  still?: SampleFrame // the picture with reduced motion, default frame(duration)
}

const n = (string: number, fret: number, finger: number): Fingered => ({
  string,
  fret,
  finger,
})

const verdict = (note: Fingered, v: Verdict, since: number): NoteCheck => ({
  note,
  verdict: v,
  at: null,
  occupiedBy: null,
  since,
})

const picture = (
  now: Fingered[],
  next: Fingered[] = [],
  progress = 0,
  more: Partial<SampleFrame> = {},
): Sample => ({
  lastFret: Math.max(2, ...now.map((x) => x.fret), ...next.map((x) => x.fret)),
  duration: 0,
  frame: () => ({
    notes: { now, next, progress },
    checks: null,
    now: 0,
    ...more,
  }),
})

// the verdict glyph settles in 320 ms (shake) and 240 ms (pulse): show it after both
const SETTLED = 450
const NEXT_MS = 1600
const PLUCK_AT = 600

const playNow = [n(2, 1, 1), n(4, 2, 2), n(1, 0, 0)]
const wrong = n(4, 2, 2)
const right = n(2, 1, 1)

const FLASH_AT = 500
const FLASH_MS = 600 // drawNeck's flash

export const TOUR_SAMPLES = {
  // no neck yet, then it is caught: the outline flashes once and stays quiet
  frame: {
    lastFret: 12,
    duration: FLASH_AT + FLASH_MS,
    frame: (t: number): SampleFrame => ({
      notes: { now: [], next: [], progress: 0 },
      checks: null,
      now: t,
      neck:
        t < FLASH_AT
          ? 0
          : 0.5 + 0.5 * Math.max(0, 1 - (t - FLASH_AT) / FLASH_MS),
    }),
  },
  // dots with finger numbers and an open-string ring
  now: { ...picture(playNow), lastFret: 3 },
  // the ring closes, turns into the dot, and the next ring starts on its way
  next: {
    lastFret: 3,
    duration: NEXT_MS + 1000,
    frame: (t: number): SampleFrame =>
      t < NEXT_MS
        ? {
            notes: {
              now: [n(4, 2, 2)],
              next: [n(2, 3, 3)],
              progress: t / NEXT_MS,
            },
            checks: null,
            now: t,
          }
        : {
            notes: {
              now: [n(2, 3, 3)],
              next: [n(1, 0, 0)],
              progress: (t - NEXT_MS) / NEXT_MS,
            },
            checks: null,
            now: t,
            appearedAt: NEXT_MS,
          },
    still: {
      notes: { now: [n(4, 2, 2)], next: [n(2, 3, 3)], progress: 0.6 },
      checks: null,
      now: 0,
    },
  },
  // two plain dots, then a pluck: one right, one in the wrong place; the cross goes
  // after CROSS_MS and that note asks to be played again, as on the camera image
  verdict: {
    lastFret: 3,
    duration: PLUCK_AT + CROSS_MS + 400,
    still: {
      notes: { now: [right, wrong], next: [], progress: 0 },
      checks: [verdict(right, 'correct', 0), verdict(wrong, 'wrong-place', 0)],
      now: SETTLED,
    },
    frame: (t: number): SampleFrame => ({
      notes: { now: [right, wrong], next: [], progress: 0 },
      checks:
        t < PLUCK_AT
          ? null
          : [
              verdict(right, 'correct', PLUCK_AT),
              verdict(wrong, 'wrong-place', PLUCK_AT),
            ],
      now: t,
    }),
  },
} satisfies Record<string, Sample>

const one = n(3, 2, 2)

// one mark per row of the legend, still
export const LEGEND_SAMPLES = {
  dot: picture([one]),
  open: picture([n(3, 0, 0)]),
  next: picture([], [one], 0.6),
  correct: picture([one], [], 0, {
    checks: [verdict(one, 'correct', 0)],
    now: SETTLED,
  }),
  wrong: picture([one], [], 0, {
    checks: [verdict(one, 'wrong-place', 0)],
    now: SETTLED,
  }),
  dim: picture([one], [], 0, { alpha: 0.2 }),
} satisfies Record<string, Sample>

export type LegendId = keyof typeof LEGEND_SAMPLES

// The song's own first beat and the one after it, as on the camera image
export function beatSample(now: Fingered[], next: Fingered[]): Sample {
  const top = Math.max(0, ...now.map((x) => x.fret), ...next.map((x) => x.fret))
  return {
    ...picture(now, next, 0.35),
    lastFret: Math.min(12, Math.max(3, top + 1)),
  }
}
