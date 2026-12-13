import { describe, expect, it } from 'vitest'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import {
  parsePinned,
  parseSongList,
  practicePath,
  sharedTitleName,
  songApiPath,
  splitPinned,
  toEntry,
  togglePinned,
} from '../songs'

const romanza = {
  id: 'public/romanza',
  name: 'Romanza',
  artist: 'tradycyjna',
  tempo: 80,
}
const tdtnc = {
  id: 'private/the-day-that-never-comes',
  name: 'The Day That Never Comes',
  artist: 'Metallica',
  tempo: 120,
}

describe('toEntry', () => {
  it('uses the separate fields of the current API', () => {
    expect(toEntry({ ...romanza, title: 'Romanza · tradycyjna' })).toEqual(
      romanza,
    )
  })
  it('splits "Title · Artist" from the older API', () => {
    expect(toEntry({ id: 'a', title: 'Song · Band' })).toEqual({
      id: 'a',
      name: 'Song',
      artist: 'Band',
      tempo: null,
    })
  })
  it('keeps a title without an artist whole', () => {
    expect(toEntry({ id: 'a', title: 'Song' })).toMatchObject({
      name: 'Song',
      artist: null,
    })
  })
  it('keeps a valid neck shape and drops a broken one', () => {
    const shape = {
      bars: 8,
      meter: [3, 4],
      notes: 3,
      maxFret: 7,
      positions: [
        [1, 7, 2],
        [2, 0, 1],
      ],
    }
    const ref = { ...romanza, title: 'Romanza · tradycyjna' }
    expect(toEntry({ ...ref, shape }).shape).toEqual(shape)
    expect(toEntry({ ...ref, shape: { bars: 'x' } })).toEqual(romanza)
    expect(toEntry(ref)).not.toHaveProperty('shape')
  })
  it('splits on the last separator only', () => {
    expect(toEntry({ id: 'a', title: 'A · B · C' })).toMatchObject({
      name: 'A · B',
      artist: 'C',
    })
  })
})

describe('parseSongList', () => {
  it('drops malformed entries and non-arrays', () => {
    expect(parseSongList(null)).toEqual([])
    expect(parseSongList({ id: 'x' })).toEqual([])
    expect(
      parseSongList([
        { id: 'a', title: 'A' },
        { id: 1 },
        null,
        'x',
        { title: 'B' },
      ]),
    ).toHaveLength(1)
  })
})

describe('paths', () => {
  it('keeps the song id in one URL segment', () => {
    expect(practicePath(tdtnc.id)).toBe(
      '/practice/private%2Fthe-day-that-never-comes',
    )
  })
  it('asks the API by directory and name', () => {
    expect(songApiPath(tdtnc.id)).toBe(
      '/api/songs/private/the-day-that-never-comes',
    )
  })
  it('makes a valid view-transition-name', () => {
    expect(sharedTitleName('private/the.day')).toBe(
      'song-title-private-the-day',
    )
  })
})

describe('pinned', () => {
  it('reads a stored list and ignores junk', () => {
    expect(parsePinned(null)).toEqual([])
    expect(parsePinned('not json')).toEqual([])
    expect(parsePinned('{"a":1}')).toEqual([])
    expect(parsePinned('["a", 2, "b", "a"]')).toEqual(['a', 'b'])
  })
  it('toggles an id in and out', () => {
    expect(togglePinned([], 'a')).toEqual(['a'])
    expect(togglePinned(['a', 'b'], 'a')).toEqual(['b'])
  })
  it('splits songs and keeps the library order in both groups', () => {
    const songs = [romanza, tdtnc]
    expect(splitPinned(songs, [tdtnc.id, 'gone'])).toEqual({
      pinned: [tdtnc],
      rest: [romanza],
    })
    expect(splitPinned(songs, [tdtnc.id, romanza.id]).pinned).toEqual(songs)
  })
})

describe('song count', () => {
  it('uses the right Polish plural', () => {
    const songCount = pl.library.songs
    expect(songCount(0)).toBe('0 piosenek')
    expect(songCount(1)).toBe('1 piosenka')
    expect(songCount(2)).toBe('2 piosenki')
    expect(songCount(4)).toBe('4 piosenki')
    expect(songCount(5)).toBe('5 piosenek')
    expect(songCount(12)).toBe('12 piosenek')
    expect(songCount(22)).toBe('22 piosenki')
    expect(songCount(112)).toBe('112 piosenek')
  })
  it('uses the right English plural', () => {
    expect(en.library.songs(0)).toBe('0 songs')
    expect(en.library.songs(1)).toBe('1 song')
    expect(en.library.songs(2)).toBe('2 songs')
    expect(en.library.songs(21)).toBe('21 songs')
  })
})
