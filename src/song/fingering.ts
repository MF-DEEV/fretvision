// Tabs rarely say which finger to use, so pick one per note: one finger per fret from
// a hand position, keeping the hand where it is for as long as the notes allow
import type { SongBeat } from './score'

export type Fingered = { string: number; fret: number; finger: number } // 0 = open
export const SPAN = 4 // frets one hand position covers without stretching

// Hand position (index finger's fret) for each beat
export function handPositions(beats: SongBeat[]): number[] {
  const out: number[] = []
  let pos = 1
  beats.forEach((beat, i) => {
    const frets = beat.notes.map((n) => n.fret).filter((f) => f > 0)
    if (frets.length) {
      const lo = Math.min(...frets)
      const hi = Math.max(...frets)
      if (lo < pos || hi > pos + SPAN - 1) {
        // move as little as possible, and look ahead so a melody that climbs (or
        // falls) does not force a new shift on every note
        const ahead = beats
          .slice(i, i + 6)
          .flatMap((b) => b.notes.map((n) => n.fret))
          .filter((f) => f > 0)
        const up = hi > pos + SPAN - 1
        const candidate = up ? Math.max(lo, hi - SPAN + 1) : lo
        const fitsAhead = (p: number) =>
          ahead.filter((f) => f >= p && f <= p + SPAN - 1).length
        const alt = up ? lo : Math.max(1, hi - SPAN + 1)
        pos =
          fitsAhead(alt) > fitsAhead(candidate) &&
          alt <= lo &&
          alt + SPAN - 1 >= hi
            ? alt
            : candidate
      }
    }
    out.push(pos)
  })
  return out
}

export function fingerBeats(beats: SongBeat[]): Fingered[][] {
  const pos = handPositions(beats)
  return beats.map((beat, i) =>
    beat.notes.map((n) => ({
      ...n,
      finger:
        n.fret === 0 ? 0 : Math.min(SPAN, Math.max(1, n.fret - pos[i] + 1)),
    })),
  )
}
