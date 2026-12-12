import { describe, expect, it } from 'vitest'
import { barCount, fretRange, parseShape, songShape } from '../songShape'

const romanza = `\\title "Romanza (intro)"
\\artist "tradycyjna"
\\tempo 80
.
\\track "Guitar"
\\staff {tabs}
\\tuning e5 b4 g4 d4 a3 e3
\\ts 3 4
:8 (7.1 0.6){tu 3} 0.2{tu 3} 0.3{tu 3} 7.1{tu 3} 0.2{tu 3} 0.3{tu 3} |
(12.1 0.6){tu 3} 0.2{tu 3} 0.3{tu 3} 10.1{tu 3} 0.2{tu 3} 0.3{tu 3}`

describe('songShape', () => {
  it('counts bars, notes and positions of an alphaTex song', () => {
    const s = songShape(romanza)!
    expect(s.bars).toBe(2)
    expect(s.meter).toEqual([3, 4])
    expect(s.notes).toBe(14)
    expect(s.maxFret).toBe(12)
    expect(s.positions).toContainEqual([1, 7, 2])
    expect(s.positions).toContainEqual([6, 0, 2])
    expect(s.positions).toContainEqual([2, 0, 4])
    expect(s.positions).toContainEqual([1, 12, 1])
  })

  it('ignores metadata, tunings, effects and comments', () => {
    const s = songShape(
      `\\title "5.4 Song"\n.\n\\tuning e5 b4 g4 d4 a3 e3\n// 9.9 9.1\n\\tempo 90 3.2.4 {h 5.5} r |`,
    )!
    expect(s.positions).toEqual([[2, 3, 1]])
    expect(s.bars).toBe(1)
    expect(s.meter).toBeNull()
  })

  it('reads a fret with a duration suffix once', () => {
    expect(songShape('.\n3.2.4 5.1.8')!.positions).toEqual([
      [2, 3, 1],
      [1, 5, 1],
    ])
  })

  it('has no shape without notes', () => {
    expect(songShape('\\title "Empty"\n.\nr r r |')).toBeNull()
    expect(songShape('')).toBeNull()
  })

  it('survives a JSON round trip and rejects junk', () => {
    const s = songShape(romanza)
    expect(parseShape(JSON.parse(JSON.stringify(s)))).toEqual(s)
    expect(parseShape(null)).toBeNull()
    expect(parseShape({ ...s, positions: [[7, 1, 1]] })).toBeNull()
    expect(parseShape({ ...s, meter: [3] })).toBeNull()
    expect(parseShape({ ...s, bars: '2' })).toBeNull()
  })
})

describe('barCount', () => {
  it('declines the Polish word for bar', () => {
    expect(barCount(1)).toBe('1 takt')
    expect(barCount(3)).toBe('3 takty')
    expect(barCount(8)).toBe('8 taktów')
    expect(barCount(12)).toBe('12 taktów')
    expect(barCount(22)).toBe('22 takty')
  })
})

describe('fretRange', () => {
  it('names the frets a song spans', () => {
    expect(fretRange(songShape(romanza)!)).toBe('progi 0–12')
    expect(fretRange(songShape('.\n5.1 5.2')!)).toBe('próg 5')
  })
})
