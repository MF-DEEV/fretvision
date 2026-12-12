import { describe, expect, it } from 'vitest'
import romanzaTex from '../../../songs/public/romanza.alphatex?raw'
import { songFromAlphaTex } from '../importScore'
import { sectionOf, songSections } from '../sections'

describe('songSections', () => {
  it('groups bars by four when the tab has no sections', () => {
    const s = songSections(songFromAlphaTex(romanzaTex))
    expect(s).toEqual([
      { id: 's1', name: 'Takty 1–4', first: 1, last: 4 },
      { id: 's5', name: 'Takty 5–8', first: 5, last: 8 },
    ])
  })
  it('keeps a short last group', () => {
    const song = songFromAlphaTex(
      '\\tempo 120\n.\n' + Array(5).fill(':1 0.1').join(' | ') + ' |',
    )
    expect(songSections(song).map((s) => s.name)).toEqual([
      'Takty 1–4',
      'Takt 5',
    ])
  })
  it('uses the \\section markers, with the bars before the first one', () => {
    const song = songFromAlphaTex(
      '\\tempo 120\n.\n:1 0.1 | \\section "Intro" 0.1 | 0.1 | \\section "Zwrotka" 0.2 | 0.2 |',
    )
    const s = songSections(song)
    expect(s.map((x) => [x.name, x.first, x.last])).toEqual([
      ['Początek', 1, 1],
      ['Intro', 2, 3],
      ['Zwrotka', 4, 5],
    ])
    expect(sectionOf(s, 3)?.name).toBe('Intro')
    expect(sectionOf(s, 9)).toBeNull()
  })
})
