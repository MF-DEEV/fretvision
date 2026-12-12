// Pure pieces of the overlay settings: note names, fret marks and the dot entrance

export const FRET_MARKS = [3, 5, 7, 9, 12]
const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
]
const STANDARD_OPEN = [64, 59, 55, 50, 45, 40]

export function noteName(
  string: number,
  fret: number,
  tuning: readonly number[] = STANDARD_OPEN,
): string {
  const midi = (tuning[string - 1] ?? STANDARD_OPEN[string - 1]) + fret
  return NOTE_NAMES[((midi % 12) + 12) % 12]
}

// The dot of a note that just became "now" grows in on a critically damped spring
// (no overshoot, docs/DESIGN.md "bez podskakiwania"); with reduced motion it only fades
export const ENTER_MS = 180
export function entrance(
  ageMs: number,
  still: boolean,
): { scale: number; alpha: number } {
  if (!(ageMs >= 0) || !Number.isFinite(ageMs)) return { scale: 1, alpha: 1 }
  if (still) return { scale: 1, alpha: Math.min(1, ageMs / 120) }
  const w = 4.74 / ENTER_MS // reaches 95% at ENTER_MS
  const x = w * ageMs
  const s = 1 - (1 + x) * Math.exp(-x)
  return { scale: 0.55 + 0.45 * s, alpha: Math.min(1, ageMs / 90) }
}
