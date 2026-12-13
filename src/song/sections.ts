// Parts of a song for the side panel: the tab's \section markers, or groups of bars
import type { Messages } from '../i18n'
import type { Song } from './score'

export type SongSection = {
  id: string
  name: string
  first: number // 1-based bars, inclusive
  last: number
}

export const BARS_PER_GROUP = 4

export function songSections(
  song: Song,
  t: Messages, // names the parts the tab leaves unnamed
  group = BARS_PER_GROUP,
): SongSection[] {
  const total = song.bars
  if (total < 1) return []
  const marks = song.measures.filter((m) => m.section)
  if (marks.length) {
    const out: SongSection[] = []
    if (marks[0].bar > 1)
      out.push({
        id: 's1',
        name: t.sections.start,
        first: 1,
        last: marks[0].bar - 1,
      })
    marks.forEach((m, i) =>
      out.push({
        id: `s${m.bar}`,
        name: m.section!,
        first: m.bar,
        last: (marks[i + 1]?.bar ?? total + 1) - 1,
      }),
    )
    return out
  }
  const out: SongSection[] = []
  for (let first = 1; first <= total; first += group) {
    const last = Math.min(total, first + group - 1)
    out.push({
      id: `s${first}`,
      name: t.sections.bars(first, last),
      first,
      last,
    })
  }
  return out
}

export function sectionOf(
  sections: readonly SongSection[],
  bar: number,
): SongSection | null {
  return sections.find((s) => bar >= s.first && bar <= s.last) ?? null
}
