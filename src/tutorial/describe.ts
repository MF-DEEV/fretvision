// A beat in words for the first exercise: "próg 7 na najcieńszej strunie palcem
// wskazującym (1) i pustą najgrubszą strunę"
import type { Fingered } from '../song/fingering'

const FINGER = ['', 'wskazującym', 'środkowym', 'serdecznym', 'małym']

const onString = (s: number) =>
  s === 1
    ? 'najcieńszej strunie'
    : s === 6
      ? 'najgrubszej strunie'
      : `strunie ${s}`
const openString = (s: number) =>
  s === 1 ? 'najcieńszą strunę' : s === 6 ? 'najgrubszą strunę' : `strunę ${s}`

function note(n: Fingered): string {
  if (n.fret === 0) return `pustą ${openString(n.string)}`
  const name = FINGER[n.finger]
  const finger = name ? `palcem ${name} (${n.finger})` : `palcem ${n.finger}`
  return `próg ${n.fret} na ${onString(n.string)} ${finger}`
}

export function describeBeat(notes: readonly Fingered[]): string {
  const sorted = [...notes].sort(
    (a, b) =>
      Number(a.fret === 0) - Number(b.fret === 0) || a.string - b.string,
  )
  const parts = sorted.map(note)
  if (parts.length < 2) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(', ')} i ${parts.at(-1)}`
}
