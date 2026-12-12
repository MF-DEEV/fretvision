// Wait mode, finger check side: the held beat counts as played once every note has the
// right finger on the right fret for a moment. The hand model places fingertips well
// along the neck (frets ~94% right) but only to about one string gap across it, so the
// string is checked loosely; the microphone check will confirm through the same call.
import type { NoteCheck } from '../hand/fingerCheck'
import { noteKey } from '../hand/fingerCheck'
import type { Fingered } from '../song/fingering'

// how far (in strings) the finger may sit from the written string in wait mode
export const WAIT_STRING_TOLERANCE = 1
// how long all notes must look right before the beat counts
export const WAIT_HOLD_MS = 200

export function noteReady(
  c: NoteCheck,
  tolerance = WAIT_STRING_TOLERANCE,
): boolean {
  if (c.verdict === 'correct') return true
  const n = c.note
  // an open string: the "blocking" fingertip may well be on the neighbour string
  if (n.fret === 0 || n.finger === 0) return tolerance >= 1
  return (
    !!c.at &&
    c.at.finger === n.finger &&
    c.at.fret === n.fret &&
    Math.abs(c.at.string - n.string) <= tolerance
  )
}

// The fingers can only show a fretted note; a beat of open strings alone waits for the
// microphone (or Enter), else it would pass the moment no finger blocks the strings
export function beatReady(
  checks: readonly NoteCheck[] | null | undefined,
  expected: readonly Fingered[],
  tolerance = WAIT_STRING_TOLERANCE,
): boolean {
  if (!checks?.length || !expected.some((n) => n.fret > 0)) return false
  return expected.every((n) => {
    const c = checks.find((k) => noteKey(k.note) === noteKey(n))
    return !!c && noteReady(c, tolerance)
  })
}

// Keeps track of how long the held beat has looked ready
export class ReadyTimer {
  private beat: number | null = null
  private since: number | null = null

  // true once `beat` has been ready for holdMs without a break
  update(
    beat: number | null,
    ready: boolean,
    now: number,
    holdMs = WAIT_HOLD_MS,
  ) {
    if (beat !== this.beat) {
      this.beat = beat
      this.since = null
    }
    if (beat === null || !ready) {
      this.since = null
      return false
    }
    this.since ??= now
    return now - this.since >= holdMs
  }

  reset() {
    this.beat = null
    this.since = null
  }
}
