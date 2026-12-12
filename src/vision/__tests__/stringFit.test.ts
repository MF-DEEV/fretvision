import { describe, expect, it } from 'vitest'
import { CLASSICAL, fretDistance, neckWidthAt } from '../../geometry/fretboard'
import { stringY } from '../neckGeometry'
import { CH, CW, RES, X0, Y0, type Canon } from '../refine'
import { readNeck } from '../stringFit'

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const half = (x: number) => neckWidthAt(Math.max(0, x), CLASSICAL) / 2

type Opts = {
  shift?: { a: number; b: number } | null // where the strings are drawn
  hand?: boolean // a finger blob over fret spaces 4-5
}

// A rectified neck drawn directly in template mm: dark board, bright wires, a bright rim
// just inside each edge (as on the real clips), nylon and copper strings, maybe a finger
function canon({ shift = { a: 0, b: 0 }, hand = false }: Opts): Canon {
  const gray = new Float32Array(CW * CH)
  const rgb = new Uint8Array(CW * CH * 3)
  const valid = new Uint8Array(CW * CH).fill(1)
  for (let v = 0; v < CH; v++)
    for (let u = 0; u < CW; u++) {
      const x = u / RES + X0
      const y = v / RES + Y0
      const w = half(x)
      let c: [number, number, number] = [25, 25, 28]
      if (x > 0 && Math.abs(y) < w) {
        c = [90, 72, 62]
        if (Math.abs(Math.abs(y) - (w - 0.5)) < 0.35) c = [175, 170, 165]
        if (shift)
          for (let s = 1; s <= 6; s++)
            if (Math.abs(y - stringY(s, x) - shift.a - shift.b * x) < 0.5)
              c = s <= 3 ? [200, 196, 190] : [205, 150, 110]
        for (let n = 1; n <= 13; n++)
          if (Math.abs(x - fx(n)) < 0.6) c = [225, 222, 218]
      }
      if (hand && ((x - 115) / 30) ** 2 + ((y - 12) / 16) ** 2 < 1)
        c = [228, 170, 152]
      const i = v * CW + u
      rgb.set(c, i * 3)
      gray[i] = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
    }
  return { gray, rgb, valid }
}

describe('readNeck', () => {
  it('finds no shift when the strings sit where the model says', () => {
    const r = readNeck(canon({}))
    expect(r.shift).not.toBeNull()
    expect(Math.abs(r.shift!.a)).toBeLessThan(0.15)
    expect(Math.abs(r.shift!.b * fx(12))).toBeLessThan(0.15)
  })
  for (const shift of [
    { a: -1.6, b: 0.003 },
    { a: 1.4, b: -0.004 },
    { a: -0.5, b: -0.002 },
  ])
    it(`measures a view whose strings sit ${shift.a} mm + ${shift.b} x off`, () => {
      const r = readNeck(canon({ shift }))!
      for (const x of [0, 150, fx(12)])
        expect(r.shift!.a + r.shift!.b * x).toBeCloseTo(
          shift.a + shift.b * x,
          0.7, // within ~0.1 mm
        )
    })
  it('reads through a finger and reports where the hand covers the board', () => {
    const shift = { a: -1.5, b: 0 }
    const r = readNeck(canon({ shift, hand: true }))
    expect(r.shift!.a).toBeCloseTo(-1.5, 0.7)
    // the blob spans x 85..145 mm
    const covered = r.cover.map((c, i) => [i + 1, c] as const)
    for (const [f, c] of covered) {
      const lo = fx(f - 1)
      const hi = fx(f)
      if (hi < 85 || lo > 145) expect(c).toBe(0)
      if (lo > 90 && hi < 140) expect(c).toBeGreaterThan(0.2)
    }
  })
  it('still reads a view whose low E runs next to the board edge (only five strings count)', () => {
    // within 1.2 mm of the edge a string looks like the bright edge rim, so it is skipped
    // there, which pulls the reading up to ~0.4 mm back towards the middle
    const shift = { a: -2.4, b: 0 }
    const r = readNeck(canon({ shift }))
    for (const x of [0, 150, fx(12)])
      expect(Math.abs(r.shift!.a + r.shift!.b * x - shift.a)).toBeLessThan(0.4)
  })
  it('gives up rather than guess when no strings are visible', () => {
    expect(readNeck(canon({ shift: null })).shift).toBeNull()
  })
})
