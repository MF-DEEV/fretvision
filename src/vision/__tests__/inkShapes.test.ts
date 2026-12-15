import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { pathBounds } from '../../components/sumi/brush'
import {
  clearInkCache,
  grow,
  INK_CACHE_MAX,
  inkBucket,
  inkCacheSize,
  inkShape,
  type InkKind,
} from '../overlayParts'

// a Path2D for node that keeps its source
class FakePath2D {
  readonly d: string
  constructor(d = '') {
    this.d = d
  }
}
beforeAll(() => vi.stubGlobal('Path2D', FakePath2D))
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => clearInkCache())

const KINDS: InkKind[] = ['stone', 'enso', 'check', 'cross', 'line']
const source = (kind: InkKind, seed: string, size: number) =>
  (inkShape(kind, seed, size).path as unknown as FakePath2D).d

describe('ink shape cache', () => {
  it('gives the same shape for the same seed and size, from the cache', () => {
    for (const kind of KINDS) {
      const a = inkShape(kind, '3.5', 20)
      expect(inkShape(kind, '3.5', 20)).toBe(a)
      expect(source(kind, '3.5', 20)).toBe(a.d)
      expect(a.d.length).toBeGreaterThan(20)
    }
  })

  it('builds the same Path2D source again after the cache is cleared', () => {
    const before = KINDS.map((kind) => source(kind, '2.1', 24))
    clearInkCache()
    expect(inkCacheSize()).toBe(0)
    expect(KINDS.map((kind) => source(kind, '2.1', 24))).toEqual(before)
  })

  it('differs between seeds', () => {
    for (const kind of KINDS)
      expect(source(kind, '1.3', 20)).not.toBe(source(kind, '6.3', 20))
  })

  it('snaps sizes to buckets, so a moving mark does not build a shape a frame', () => {
    expect(inkShape('stone', 'a', 19.7)).toBe(inkShape('stone', 'a', 20.4))
    expect(inkShape('enso', 'a', 0.3)).toBe(inkShape('enso', 'a', 2))
    // lines go by length over width, in steps of 25 %
    expect(inkBucket('line', 30)).toBe(inkBucket('line', 31))
    expect(inkBucket('line', 30)).not.toBe(inkBucket('line', 40))
    expect(inkShape('line', 'a', 30)).toBe(inkShape('line', 'a', 31))
  })

  it('holds wild sizes from a degenerate view to cheap, finite shapes', () => {
    expect(inkBucket('line', Infinity)).toBe(inkBucket('line', 1))
    expect(inkBucket('line', 1e9)).toBe(inkBucket('line', 2000))
    expect(inkBucket('stone', Number.NaN)).toBe(2)
    expect(inkBucket('enso', 1e6)).toBe(512)
    for (const kind of KINDS)
      for (const size of [Number.NaN, Infinity, -5, 0, 1e7])
        expect(inkShape(kind, 'wild', size).d).not.toMatch(/NaN|Infinity/)
  })

  it('stays bounded and drops the least recently used shape first', () => {
    const first = inkShape('stone', 'keep', 20)
    const second = inkShape('stone', 'drop', 20)
    for (let i = 0; i < INK_CACHE_MAX + 40; i++) {
      inkShape('check', `n${i}`, 10)
      if (i % 50 === 0) inkShape('stone', 'keep', 20) // still in use
    }
    expect(inkCacheSize()).toBe(INK_CACHE_MAX)
    expect(inkShape('stone', 'keep', 20)).toBe(first)
    expect(inkShape('stone', 'drop', 20)).not.toBe(second)
    expect(inkCacheSize()).toBe(INK_CACHE_MAX)
  })

  it('keeps every shape in its unit space', () => {
    for (const size of [6, 13, 26, 48]) {
      // round marks: centred, radius 1 is the mark's radius
      for (const kind of ['stone', 'enso', 'check', 'cross'] as const) {
        const b = pathBounds(inkShape(kind, 'u', size).d)
        expect(Math.abs((b.x0 + b.x1) / 2)).toBeLessThan(0.25)
        expect(Math.abs((b.y0 + b.y1) / 2)).toBeLessThan(0.25)
        expect(Math.max(-b.x0, b.x1, -b.y0, b.y1)).toBeLessThan(1.45)
      }
      const stone = pathBounds(inkShape('stone', 'u', size).d)
      const r = Math.sqrt((stone.x1 - stone.x0) * (stone.y1 - stone.y0)) / 2
      expect(r).toBeCloseTo(0.93, 2)
    }
    // a line runs from (0, 0) to (1, 0), the brush about 1 wide
    for (const ratio of [8, 20, 60]) {
      const b = pathBounds(inkShape('line', 'u', ratio).d)
      expect(b.x0).toBeGreaterThan(-0.08)
      expect(b.x1).toBeLessThan(1.08)
      expect(b.x1 - b.x0).toBeGreaterThan(0.9)
      expect(Math.max(-b.y0, b.y1)).toBeLessThan(1)
    }
  })

  it('knows where an ensō starts and ends around the circle, landing at the top', () => {
    for (const seed of ['a', 'b', 'c']) {
      const enso = inkShape('enso', seed, 24)
      expect(enso.from).toBeLessThanOrEqual(0)
      expect(enso.from).toBeGreaterThan(-0.6)
      // the brush travels about nine tenths of a turn
      expect(enso.to / (2 * Math.PI)).toBeGreaterThan(0.8)
      expect(enso.to / (2 * Math.PI)).toBeLessThan(1)
    }
  })

  it('grows an outline outwards on every side', () => {
    const square: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    for (const poly of [square, [...square].reverse()]) {
      const [out] = grow([poly], 0.1)
      for (const [x, y] of out) {
        expect(Math.abs(x)).toBeGreaterThan(1.05)
        expect(Math.abs(y)).toBeGreaterThan(1.05)
        expect(Math.abs(x)).toBeLessThan(1.21)
      }
    }
  })
})
