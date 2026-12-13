import { describe, expect, it } from 'vitest'
import romanzaTex from '../../../songs/public/romanza.alphatex?raw'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import { songFromAlphaTex } from '../importScore'
import { sectionOf, songSections } from '../sections'

describe('songSections', () => {
  it('groups bars by four when the tab has no sections', () => {
    const s = songSections(songFromAlphaTex(romanzaTex), pl)
    expect(s).toEqual([
      { id: 's1', name: 'Takty 1–4', first: 1, last: 4 },
      { id: 's5', name: 'Takty 5–8', first: 5, last: 8 },
    ])
    const e = songSections(songFromAlphaTex(romanzaTex), en)
    expect(e.map((x) => x.name)).toEqual(['Bars 1–4', 'Bars 5–8'])
  })
  it('keeps a short last group', () => {
    const song = songFromAlphaTex(
      '\\tempo 120\n.\n' + Array(5).fill(':1 0.1').join(' | ') + ' |',
    )
    expect(songSections(song, pl).map((s) => s.name)).toEqual([
      'Takty 1–4',
      'Takt 5',
    ])
    expect(songSections(song, en).map((s) => s.name)).toEqual([
      'Bars 1–4',
      'Bar 5',
    ])
  })
  it('uses the \\section markers, with the bars before the first one', () => {
    const song = songFromAlphaTex(
      '\\tempo 120\n.\n:1 0.1 | \\section "Intro" 0.1 | 0.1 | \\section "Zwrotka" 0.2 | 0.2 |',
    )
    const s = songSections(song, pl)
    expect(s.map((x) => [x.name, x.first, x.last])).toEqual([
      ['Początek', 1, 1],
      ['Intro', 2, 3],
      ['Zwrotka', 4, 5],
    ])
    // the tab's own names stay as they are, in any language
    expect(songSections(song, en).map((x) => x.name)).toEqual([
      'Beginning',
      'Intro',
      'Zwrotka',
    ])
    expect(sectionOf(s, 3)?.name).toBe('Intro')
    expect(sectionOf(s, 9)).toBeNull()
  })
})
