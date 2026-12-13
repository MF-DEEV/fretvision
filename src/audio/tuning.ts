// Guitar tuning: open-string pitches plus how far the whole guitar sits from A440,
// and estimating both from measured notes (a one-time "play the open strings" step)
import { STANDARD_TUNING } from './pitch'

export type Tuning = {
  open: readonly number[] // open-string MIDI, index 0 = string 1 (high E)
  cents: number // whole guitar above (+) or below (-) A440, -50..50
}

export const STANDARD: Tuning = { open: STANDARD_TUNING, cents: 0 }

// every string moved by the same amount, e.g. +4 for a capo at the 4th fret or a guitar
// tuned up to G#; fractional semitones become cents
export function shiftedTuning(semitones: number, cents = 0): Tuning {
  const total = semitones * 100 + cents
  const whole = Math.round(total / 100)
  return {
    open: STANDARD_TUNING.map((m) => m + whole),
    cents: total - whole * 100,
  }
}

export const a4Of = (t: Tuning): number => 440 * 2 ** (t.cents / 1200)

// a measured note as a fractional MIDI pitch (relative to A440)
export const measuredMidi = (midi: number, cents: number | null): number =>
  midi + (cents ?? 0) / 100

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2
    ? s[s.length >> 1]
    : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

// cents part of a set of measured notes: the common offset from the tempered grid
// (circular, so notes at +49 and -49 cents agree with each other)
export function centsOffset(measured: readonly number[]): number {
  if (!measured.length) return 0
  let sx = 0
  let sy = 0
  for (const m of measured) {
    const a = 2 * Math.PI * (m - Math.round(m))
    sx += Math.cos(a)
    sy += Math.sin(a)
  }
  return Math.round((Math.atan2(sy, sx) / (2 * Math.PI)) * 100)
}

export type TuningEstimate = {
  tuning: Tuning
  semitones: number // common shift of the open strings against standard
  perString: (number | null)[] // measured open-string pitches, fractional MIDI
  spreadCents: number // how much the strings disagree once the common part is removed
}

// From the open strings played one by one: measured[i] is string i+1 (null if missing);
// strings off by whole semitones from the common shift (drop D) keep their own pitch
export function tuningFromOpenStrings(
  measured: readonly (number | null)[],
  reference: readonly number[] = STANDARD_TUNING,
): TuningEstimate | null {
  const pairs = measured
    .map((m, i) => (m === null ? null : { m, ref: reference[i] }))
    .filter((p): p is { m: number; ref: number } => p !== null)
  if (!pairs.length) return null
  const cents = centsOffset(pairs.map((p) => p.m))
  const shift = Math.round(median(pairs.map((p) => p.m - cents / 100 - p.ref)))
  const open = reference.map((ref, i) => {
    const m = measured[i]
    return m === null || m === undefined
      ? ref + shift
      : Math.round(m - cents / 100)
  })
  const resid = pairs.map((p) => {
    const d = (p.m - cents / 100) * 100
    return Math.abs(d - Math.round(d / 100) * 100)
  })
  return {
    tuning: { open, cents },
    semitones: shift,
    perString: [...measured],
    spreadCents: Math.round(Math.max(...resid)),
  }
}

// From open strings strummed or plucked in any order: the measured pitches are matched
// to the standard interval pattern (E A D G B E) moved by every shift; the shift that
// explains the most of them wins (a stray pitch heard once, such as the body's own
// boom below the low string, cannot outvote strings heard again and again), then the
// one whose lowest string was heard (the player starts from the thickest string)
export function tuningFromOpenStrum(
  measured: readonly number[],
  reference: readonly number[] = STANDARD_TUNING,
): TuningEstimate | null {
  if (measured.length < 3) return null
  const cents = centsOffset(measured)
  const notes = measured.map((m) => Math.round(m - cents / 100))
  const refLow = [...reference].sort((a, b) => a - b)
  let best: { shift: number; score: number; low: boolean } | null = null
  for (let shift = -12; shift <= 12; shift++) {
    const want = new Set(refLow.map((r) => r + shift))
    const score = notes.filter((n) => want.has(n)).length
    const low = notes.includes(refLow[0] + shift)
    if (
      !best ||
      score > best.score ||
      (score === best.score && low && !best.low) ||
      (score === best.score &&
        low === best.low &&
        Math.abs(shift) < Math.abs(best.shift))
    )
      best = { shift, score, low }
  }
  if (!best || best.score < 3) return null
  const shift = best.shift
  const perString = reference.map((ref) => {
    const hit = measured.find(
      (m) => Math.round(m - cents / 100) === ref + shift,
    )
    return hit ?? null
  })
  const est = tuningFromOpenStrings(perString, reference)
  return est && { ...est, semitones: shift }
}

// When a guitar is consistently heard a fixed interval away from the tab (capo, tuned
// up or down), the wrong notes give it away: the most common difference between what
// was heard and what was expected, if it explains enough of the plucks
export function guessTransposition(
  pairs: readonly { expected: readonly number[]; heard: readonly number[] }[],
  minShare = 0.6,
): number | null {
  const votes = new Map<number, number>()
  let used = 0
  for (const { expected, heard } of pairs) {
    if (!expected.length || !heard.length) continue
    used++
    const diffs = new Set<number>()
    for (const e of expected)
      for (const h of heard) if (Math.abs(h - e) <= 12) diffs.add(h - e)
    for (const d of diffs) votes.set(d, (votes.get(d) ?? 0) + 1)
  }
  let best: [number, number] | null = null
  for (const [d, n] of votes)
    if (
      !best ||
      n > best[1] ||
      (n === best[1] && Math.abs(d) < Math.abs(best[0]))
    )
      best = [d, n]
  return best && used && best[1] / used >= minShare ? best[0] : null
}
