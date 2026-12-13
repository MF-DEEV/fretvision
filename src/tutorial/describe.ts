// A beat in words for the first exercise: "próg 7 na najcieńszej strunie palcem
// wskazującym (1) i pustą najgrubszą strunę", "fret 7 on the thinnest string with your
// index finger (1) and the thickest string open"
import type { Messages } from '../i18n'
import type { Fingered } from '../song/fingering'

export function describeBeat(notes: readonly Fingered[], t: Messages): string {
  const words = t.describe
  const sorted = [...notes].sort(
    (a, b) =>
      Number(a.fret === 0) - Number(b.fret === 0) || a.string - b.string,
  )
  const parts = sorted.map((n) =>
    n.fret === 0
      ? words.open(n.string)
      : words.fretted(n.fret, n.string, n.finger),
  )
  if (parts.length < 2) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(', ')}${words.and}${parts.at(-1)}`
}
