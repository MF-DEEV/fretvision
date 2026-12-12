// Does the right finger press the right string at the right fret?
import { CLASSICAL, fretDistance } from '../geometry/fretboard'
import type { Fingered } from '../song/fingering'
import type { Finger, Fingertip } from './fingertips'

export type Verdict = 'correct' | 'wrong-place' | 'missing'

export type NoteCheck = {
  note: Fingered
  verdict: Verdict
  // where the expected finger is (open strings: the finger sitting on that string)
  at: { finger: Finger; string: number; fret: number } | null
  // a finger on the note's spot, possibly not the expected one
  occupiedBy: Finger | null
  since: number // when the verdict last changed (ms, smoothed checks only)
}

export type CheckOptions = {
  // extra room around the target cell before calling a finger wrong, so a fingertip
  // on the boundary is not punished for landmark noise: string gaps / fret-space lengths
  stringSlack: number
  fretSlack: number
  // open strings count as wrong when a fingertip sits on them
  checkOpen: boolean
}

export const DEFAULT_CHECK: CheckOptions = {
  stringSlack: 0.2,
  fretSlack: 0.15,
  checkOpen: true,
}

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)

// Is the tip within the note's cell, widened by the slack?
export function onSpot(
  tip: Fingertip,
  string: number,
  fret: number,
  o: CheckOptions = DEFAULT_CHECK,
): boolean {
  if (!tip.onBoard || fret < 1) return false
  if (Math.abs(tip.across - string) > 0.5 + o.stringSlack) return false
  const lo = fx(fret - 1)
  const hi = fx(fret)
  const pad = o.fretSlack * (hi - lo)
  return tip.mm[0] > lo - pad && tip.mm[0] <= hi + pad
}

const where = (t: Fingertip) => ({
  finger: t.finger,
  string: t.string,
  fret: t.fret,
})

// One frame, no smoothing
export function checkFingers(
  tips: readonly Fingertip[],
  expected: readonly Fingered[],
  o: CheckOptions = DEFAULT_CHECK,
): NoteCheck[] {
  const board = tips.filter((t) => t.onBoard)
  return expected.map((note): NoteCheck => {
    if (note.finger === 0 || note.fret === 0) {
      const blocker = o.checkOpen
        ? board.find((t) => t.string === note.string)
        : undefined
      return {
        note,
        verdict: blocker ? 'wrong-place' : 'correct',
        at: blocker ? where(blocker) : null,
        occupiedBy: blocker?.finger ?? null,
        since: 0,
      }
    }
    const occupant = board.find((t) => onSpot(t, note.string, note.fret, o))
    const mine = board.find((t) => t.finger === note.finger)
    const verdict: Verdict = !mine
      ? 'missing'
      : onSpot(mine, note.string, note.fret, o)
        ? 'correct'
        : 'wrong-place'
    return {
      note,
      verdict,
      at: mine ? where(mine) : null,
      occupiedBy:
        verdict === 'correct' ? mine!.finger : (occupant?.finger ?? null),
      since: 0,
    }
  })
}

export const noteKey = (n: Fingered) => `${n.string}:${n.fret}:${n.finger}`

export type SmoothOptions = {
  window: number // frames remembered per note
  need: number // frames out of the window that must agree before the verdict changes
}

export const DEFAULT_SMOOTH: SmoothOptions = { window: 5, need: 4 }

type Track = { history: NoteCheck[]; shown: NoteCheck }

// Majority vote with hysteresis: a verdict changes only when `need` of the last `window`
// frames agree, so a fingertip wobbling on a boundary does not make the dot flicker.
// A note starts as 'missing' (plain dot) until the frames agree on something.
export class FingerCheckSmoother {
  private tracks = new Map<string, Track>()
  private o: SmoothOptions
  constructor(o: SmoothOptions = DEFAULT_SMOOTH) {
    this.o = o
  }

  update(raw: readonly NoteCheck[], timeMs: number): NoteCheck[] {
    const seen = new Set<string>()
    const out = raw.map((r) => {
      const key = noteKey(r.note)
      seen.add(key)
      let tr = this.tracks.get(key)
      if (!tr) {
        tr = {
          history: [],
          shown: {
            note: r.note,
            verdict: 'missing',
            at: null,
            occupiedBy: null,
            since: timeMs,
          },
        }
        this.tracks.set(key, tr)
      }
      tr.history.push(r)
      if (tr.history.length > this.o.window) tr.history.shift()
      const agree = tr.history.filter((h) => h.verdict === r.verdict).length
      if (r.verdict !== tr.shown.verdict && agree >= this.o.need)
        tr.shown = { ...r, since: timeMs }
      else if (r.verdict === tr.shown.verdict)
        tr.shown = { ...r, since: tr.shown.since }
      return tr.shown
    })
    for (const key of [...this.tracks.keys()])
      if (!seen.has(key)) this.tracks.delete(key)
    return out
  }

  reset() {
    this.tracks.clear()
  }
}
