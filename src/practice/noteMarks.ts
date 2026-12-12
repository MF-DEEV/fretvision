// What the dots on the camera image say about each note: the sound check first (it
// knows what rang), the finger check for everything the microphone has not judged
import type { Verdict as SoundVerdict } from '../audio/detector'
import { type NoteCheck, noteKey } from '../hand/fingerCheck'
import type { Fingered } from '../song/fingering'

export type SoundMarks = {
  beat: number // the beat the result belongs to
  at: number // when it came (performance.now), starts the pulse or the shake
  verdict: SoundVerdict
  notes: { string: number; fret: number; heard: boolean }[]
}

// A pluck was judged: heard notes get the check, missing ones the cross. Silence (no
// pluck yet) leaves the dots plain.
export function soundChecks(
  marks: SoundMarks | null,
  beat: number,
  now: readonly Fingered[],
): NoteCheck[] | null {
  if (!marks || marks.beat !== beat || marks.verdict === 'silence') return null
  const out: NoteCheck[] = []
  for (const n of now) {
    const m = marks.notes.find(
      (x) => x.string === n.string && x.fret === n.fret,
    )
    if (!m) continue
    out.push({
      note: n,
      // the overlay draws 'wrong-place' as a hollow ring with a cross
      verdict: m.heard ? 'correct' : 'wrong-place',
      at: null,
      occupiedBy: null,
      since: marks.at,
    })
  }
  return out.length ? out : null
}

export function mergeChecks(
  sound: readonly NoteCheck[] | null,
  fingers: readonly NoteCheck[] | null,
): readonly NoteCheck[] | null {
  if (!sound?.length) return fingers
  if (!fingers?.length) return sound
  const judged = new Set(sound.map((c) => noteKey(c.note)))
  return [...sound, ...fingers.filter((c) => !judged.has(noteKey(c.note)))]
}
