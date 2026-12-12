// A song as timed beats and bars. Plain data, so the clock, the overlay and the tab
// strip can use it without loading alphaTab (see importScore.ts for the parser).

export type SongNote = {
  string: number // 1 = high E ... 6 = low E (guitarist's numbering)
  fret: number
}

export type SongBeat = {
  index: number
  bar: number // 1-based
  startMs: number
  durationMs: number
  notes: SongNote[]
}

export type SongBar = {
  bar: number // 1-based
  startMs: number
  durationMs: number
  numerator: number
  denominator: number
  section: string | null // name of a \section starting here
}

export type Song = {
  title: string
  artist: string
  tempo: number
  bars: number
  beats: SongBeat[]
  measures: SongBar[]
  lengthMs: number
}

// Beat playing at t (ms), or -1 before the start / after the end
export function beatAt(song: Song, t: number): number {
  let lo = 0
  let hi = song.beats.length - 1
  if (hi < 0 || t < song.beats[0].startMs || t >= song.lengthMs) return -1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (song.beats[mid].startMs <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}

// Bar (1-based) playing at t, clamped to the song
export function barAt(song: Song, t: number): number {
  const m = song.measures
  if (!m.length) return 1
  let lo = 0
  let hi = m.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (m[mid].startMs <= t) lo = mid
    else hi = mid - 1
  }
  return m[lo].bar
}

export const barStartMs = (song: Song, bar: number) =>
  song.measures[Math.min(song.measures.length, Math.max(1, bar)) - 1]
    ?.startMs ?? 0

export const barEndMs = (song: Song, bar: number) => {
  const m = song.measures[Math.min(song.measures.length, Math.max(1, bar)) - 1]
  return m ? m.startMs + m.durationMs : 0
}
