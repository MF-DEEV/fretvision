// Pitch helpers for a six-string guitar
import type { SongNote } from '../song/score'

// open-string MIDI pitches, index 0 = string 1 (high E) ... 5 = string 6 (low E)
export const STANDARD_TUNING = [64, 59, 55, 50, 45, 40] as const

// lowest and highest pitch the detector listens for: C2 (low string tuned down to drop C)
// to E6 (24th fret of the high E)
export const MIDI_MIN = 36
export const MIDI_MAX = 88

export const midiOf = (
  note: SongNote,
  tuning: readonly number[] = STANDARD_TUNING,
): number => tuning[note.string - 1] + note.fret

export const midiToHz = (midi: number, a4 = 440): number =>
  a4 * 2 ** ((midi - 69) / 12)

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const noteName = (midi: number): string =>
  `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`
