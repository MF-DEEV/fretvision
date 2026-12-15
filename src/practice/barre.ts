// The barre in a chord, for the side panel's drawing
import type { Fingered } from '../song/fingering'

export type Barre = {
  finger: number
  fret: number
  strings: number[] // the strings the finger holds down (1 = high e)
  first: number // the barre lies across the strings from first to last
  last: number
}

// A barre: one finger on two or more strings at the same fret (the hand positions give
// every fret one finger, so equal frets mean the same finger). It can only lie flat
// when no string it crosses is open or held lower; of several, the widest wins.
export function barreOf(notes: readonly Fingered[]): Barre | null {
  const groups = new Map<string, Fingered[]>()
  for (const n of notes) {
    if (n.fret <= 0 || n.finger <= 0) continue
    const key = `${n.finger}:${n.fret}`
    groups.set(key, [...(groups.get(key) ?? []), n])
  }
  let best: Barre | null = null
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const { finger, fret } = group[0]
    const strings = group.map((n) => n.string).sort((a, b) => a - b)
    const first = strings[0]
    const last = strings[strings.length - 1]
    const flat = notes.every(
      (n) =>
        n.string <= first ||
        n.string >= last ||
        strings.includes(n.string) ||
        n.fret > fret,
    )
    if (!flat) continue
    const span = last - first
    if (
      !best ||
      span > best.last - best.first ||
      (span === best.last - best.first && fret < best.fret)
    )
      best = { finger, fret, strings, first, last }
  }
  return best
}
