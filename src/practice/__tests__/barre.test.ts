import { describe, expect, it } from 'vitest'
import { barreOf } from '../barre'

const n = (string: number, fret: number, finger: number) => ({
  string,
  fret,
  finger,
})

describe('barreOf', () => {
  it('finds the F chord barre across all six strings', () => {
    const f = [
      n(1, 1, 1),
      n(2, 1, 1),
      n(3, 2, 2),
      n(4, 3, 4),
      n(5, 3, 3),
      n(6, 1, 1),
    ]
    expect(barreOf(f)).toEqual({
      finger: 1,
      fret: 1,
      strings: [1, 2, 6],
      first: 1,
      last: 6,
    })
  })

  it('has no barre for single notes, open strings or different frets', () => {
    expect(barreOf([])).toBeNull()
    expect(barreOf([n(1, 7, 1), n(6, 0, 0)])).toBeNull()
    expect(barreOf([n(2, 0, 0), n(3, 0, 0)])).toBeNull()
    expect(barreOf([n(1, 5, 1), n(2, 6, 2)])).toBeNull()
  })

  it('needs the strings it crosses to be held higher, never open or lower', () => {
    expect(barreOf([n(1, 5, 1), n(2, 0, 0), n(3, 5, 1)])).toBeNull()
    expect(barreOf([n(1, 5, 2), n(2, 4, 1), n(3, 5, 2)])).toBeNull()
    expect(barreOf([n(1, 5, 1), n(2, 6, 2), n(3, 5, 1)])?.strings).toEqual([
      1, 3,
    ])
  })

  it('takes the widest barre, the lower fret on a tie', () => {
    const notes = [n(1, 3, 1), n(2, 3, 1), n(4, 5, 3), n(5, 5, 3), n(6, 5, 3)]
    expect(barreOf(notes)?.fret).toBe(5)
    expect(
      barreOf([n(1, 5, 3), n(2, 5, 3), n(4, 3, 1), n(5, 3, 1)])?.fret,
    ).toBe(3)
  })
})
