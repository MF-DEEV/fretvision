import { describe, expect, it } from 'vitest'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import { describeBeat } from '../describe'

describe('a beat in words', () => {
  const first = [
    { string: 6, fret: 0, finger: 0 },
    { string: 1, fret: 7, finger: 1 },
  ]
  const chord = [
    { string: 3, fret: 0, finger: 0 },
    { string: 4, fret: 2, finger: 3 },
    { string: 2, fret: 1, finger: 1 },
  ]

  it('names the thinnest and thickest strings and the finger', () => {
    expect(describeBeat(first, pl)).toBe(
      'próg 7 na najcieńszej strunie palcem wskazującym (1) i pustą najgrubszą strunę',
    )
    expect(describeBeat(first, en)).toBe(
      'fret 7 on the thinnest string with your index finger (1) and the thickest string open',
    )
  })

  it('lists fretted notes first, then open ones, by string', () => {
    expect(describeBeat(chord, pl)).toBe(
      'próg 1 na strunie 2 palcem wskazującym (1), próg 2 na strunie 4 palcem serdecznym (3) i pustą strunę 3',
    )
    expect(describeBeat(chord, en)).toBe(
      'fret 1 on string 2 with your index finger (1), fret 2 on string 4 with your ring finger (3) and string 3 open',
    )
  })

  it('says nothing for a rest and copes with an unknown finger', () => {
    expect(describeBeat([], pl)).toBe('')
    expect(describeBeat([], en)).toBe('')
    const odd = [{ string: 5, fret: 3, finger: 7 }]
    expect(describeBeat(odd, pl)).toBe('próg 3 na strunie 5 palcem 7')
    expect(describeBeat(odd, en)).toBe('fret 3 on string 5 with finger 7')
  })
})
