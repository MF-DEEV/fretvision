import { describe, expect, it } from 'vitest'
import { describeBeat } from '../describe'

describe('a beat in words', () => {
  it('names the thinnest and thickest strings and the finger', () => {
    expect(
      describeBeat([
        { string: 6, fret: 0, finger: 0 },
        { string: 1, fret: 7, finger: 1 },
      ]),
    ).toBe(
      'próg 7 na najcieńszej strunie palcem wskazującym (1) i pustą najgrubszą strunę',
    )
  })

  it('lists fretted notes first, then open ones, by string', () => {
    expect(
      describeBeat([
        { string: 3, fret: 0, finger: 0 },
        { string: 4, fret: 2, finger: 3 },
        { string: 2, fret: 1, finger: 1 },
      ]),
    ).toBe(
      'próg 1 na strunie 2 palcem wskazującym (1), próg 2 na strunie 4 palcem serdecznym (3) i pustą strunę 3',
    )
  })

  it('says nothing for a rest and copes with an unknown finger', () => {
    expect(describeBeat([])).toBe('')
    expect(describeBeat([{ string: 5, fret: 3, finger: 7 }])).toBe(
      'próg 3 na strunie 5 palcem 7',
    )
  })
})
