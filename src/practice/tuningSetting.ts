// The guitar's tuning for the sound check: stored on this device, standard by default,
// and measured from the open strings with a short calibration
import type { HeardPitch } from '../audio/detector'
import { STANDARD_TUNING } from '../audio/pitch'
import {
  measuredMidi,
  STANDARD,
  type Tuning,
  type TuningEstimate,
  tuningFromOpenStrum,
} from '../audio/tuning'

export const TUNING_KEY = 'fretvision.tuning'

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function parseTuning(raw: string | null): Tuning {
  if (!raw) return STANDARD
  try {
    const t = JSON.parse(raw) as Partial<Tuning>
    const open = t.open
    if (
      !Array.isArray(open) ||
      open.length !== 6 ||
      !open.every((m) => Number.isInteger(m) && m >= 24 && m <= 90) ||
      typeof t.cents !== 'number' ||
      !Number.isFinite(t.cents) ||
      Math.abs(t.cents) > 50
    )
      return STANDARD
    return { open, cents: Math.round(t.cents) }
  } catch {
    return STANDARD
  }
}

export const serializeTuning = (t: Tuning) =>
  JSON.stringify({ open: [...t.open], cents: t.cents })

export const isStandard = (t: Tuning) =>
  t.cents === 0 && t.open.every((m, i) => m === STANDARD_TUNING[i])

// every string moved by the same number of semitones, or null (e.g. drop D)
export function commonShift(t: Tuning): number | null {
  const d = t.open[0] - STANDARD_TUNING[0]
  return t.open.every((m, i) => m - STANDARD_TUNING[i] === d) ? d : null
}

// open strings from the low E up, e.g. "E A D G B E"
export const stringNames = (t: Tuning) =>
  [...t.open]
    .reverse()
    .map((m) => NAMES[((m % 12) + 12) % 12])
    .join(' ')

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

// "Standardowy" or "+4 półtony, +14 centów"
export function tuningSummary(t: Tuning): string {
  if (isStandard(t)) return 'Standardowy'
  const s = commonShift(t)
  const parts: string[] = []
  if (s === null) parts.push(stringNames(t))
  else if (s !== 0)
    parts.push(`${signed(s)} ${plural(s, 'półton', 'półtony', 'półtonów')}`)
  if (t.cents !== 0)
    parts.push(
      `${signed(t.cents)} ${plural(t.cents, 'cent', 'centy', 'centów')}`,
    )
  return parts.join(', ') || 'Standardowy'
}

// "o 4 półtony wyżej", "o 1 półton niżej"
export function shiftPhrase(semitones: number): string {
  const n = Math.abs(semitones)
  const unit = plural(n, 'półton', 'półtony', 'półtonów')
  return `o ${n} ${unit} ${semitones > 0 ? 'wyżej' : 'niżej'}`
}

function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n)
  if (a === 1) return one
  const last = a % 10
  const teen = a % 100 >= 12 && a % 100 <= 14
  return last >= 2 && last <= 4 && !teen ? few : many
}

// Collects what the microphone hears while the player plucks or strums the open
// strings, and turns it into a tuning once enough strings were heard
export class TuningCalibration {
  private pitches: number[] = []
  private readonly detectorCents: number

  // detectorCents: cents of the tuning the detector listened with (pitches are given
  // relative to it, the estimate is relative to A440)
  constructor(detectorCents = 0) {
    this.detectorCents = detectorCents
  }

  add(heard: readonly HeardPitch[]) {
    const top = heard[0]?.level ?? 0
    for (const h of heard)
      if (h.cents !== null && h.level >= top * 0.25)
        this.pitches.push(measuredMidi(h.midi, h.cents + this.detectorCents))
  }

  get count() {
    return this.pitches.length
  }

  estimate(): TuningEstimate | null {
    return tuningFromOpenStrum(this.pitches)
  }

  // how many of the six strings have been heard
  strings(): number {
    return this.estimate()?.perString.filter((m) => m !== null).length ?? 0
  }
}
