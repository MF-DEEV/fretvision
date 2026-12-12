import { describe, expect, it } from 'vitest'
import { CLASSICAL, fretDistance } from '../../geometry/fretboard'
import {
  notePoint,
  pressX,
  stringFraction,
  stringPointMm,
} from '../neckGeometry'

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1]

describe('neck geometry', () => {
  it('orders strings from low E at the bass edge to high E at the treble edge', () => {
    for (const x of [0, 100, 300]) {
      const f = [6, 5, 4, 3, 2, 1].map((s) => stringFraction(s, x))
      f.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(f[i]))
      expect(f[0]).toBeGreaterThan(0)
      expect(f[5]).toBeLessThan(1)
    }
    expect(stringFraction(6, 0)).toBeCloseTo(0.077, 3)
  })
  it('puts the fingertip just behind the fret wire, open strings past the nut', () => {
    for (let f = 1; f <= 12; f++) {
      expect(pressX(f)).toBeLessThan(fx(f))
      expect(pressX(f)).toBeGreaterThan(fx(f - 1))
    }
    expect(pressX(0)).toBeLessThan(0)
  })
  it('projects through the homography', () => {
    expect(notePoint(ID, 3, 5)).toEqual(stringPointMm(3, pressX(5)))
  })
})
