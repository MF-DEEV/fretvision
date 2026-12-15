import { describe, expect, it } from 'vitest'
import {
  type Box,
  checkPath,
  crossPaths,
  ensoPath,
  framePaths,
  hashSeed,
  type Ink,
  mulberry32,
  pathBounds,
  rulePath,
  seeded,
  stonePath,
  strokePath,
  swatchPath,
} from '../brush'
import { frameImage, textOf } from '../utils'

type Builder = (box: Box, seed: string) => Ink[]

const BUILDERS: Record<string, Builder> = {
  stroke: (box, seed) => [
    strokePath(
      {
        from: [4, box.height / 2],
        to: [box.width - 4, box.height / 2],
        size: 3,
      },
      box,
      seed,
    ),
  ],
  rule: (box, seed) => [rulePath(box, seed, { weight: 2 })],
  'rule, dry': (box, seed) => [rulePath(box, seed, { weight: 3, dry: 3 })],
  'rule, vertical': (box, seed) => [
    rulePath(box, seed, { weight: 2, orientation: 'vertical' }),
  ],
  frame: (box, seed) => framePaths(box, seed),
  swatch: (box, seed) => [
    swatchPath(box, seed, { overflowX: 6, overflowY: 3 }),
  ],
  enso: (box, seed) => [ensoPath(box, seed)],
  stone: (box, seed) => [stonePath(box, seed)],
  check: (box, seed) => [checkPath(box, seed)],
  cross: (box, seed) => crossPaths(box, seed),
}

// the boxes each shape is drawn for in the app: rules are long and flat, the rest
// cover buttons, cards, icons and dots
const BOXES: Record<string, Box[]> = {
  stroke: [{ width: 120, height: 12 }],
  rule: [
    { width: 1200, height: 10 },
    { width: 240, height: 10 },
    { width: 24, height: 10 },
  ],
  'rule, dry': [{ width: 600, height: 12 }],
  'rule, vertical': [
    { width: 10, height: 900 },
    { width: 10, height: 44 },
  ],
  frame: [
    { width: 292, height: 172 },
    { width: 64, height: 56 },
    { width: 1200, height: 640 },
  ],
  swatch: [
    { width: 140, height: 50 },
    { width: 60, height: 26 },
    { width: 54, height: 50 },
    { width: 340, height: 50 },
  ],
  enso: [
    { width: 16, height: 16 },
    { width: 48, height: 48 },
    { width: 120, height: 120 },
  ],
  stone: [
    { width: 8, height: 8 },
    { width: 18, height: 18 },
    { width: 56, height: 50 },
  ],
  check: [
    { width: 16, height: 16 },
    { width: 64, height: 64 },
  ],
  cross: [
    { width: 16, height: 16 },
    { width: 64, height: 64 },
  ],
}

describe('seeded randomness', () => {
  it('hashes a string to the same 32-bit seed every time', () => {
    expect(hashSeed('button:Play')).toBe(hashSeed('button:Play'))
    expect(hashSeed('button:Play')).not.toBe(hashSeed('button:Pause'))
    expect(hashSeed('')).toBeGreaterThanOrEqual(0)
    expect(Number.isInteger(hashSeed('x'))).toBe(true)
  })

  it('repeats the same sequence for the same seed, in [0, 1)', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const run = Array.from({ length: 50 }, () => a())
    expect(Array.from({ length: 50 }, () => b())).toEqual(run)
    expect(run.every((v) => v >= 0 && v < 1)).toBe(true)
    const c = seeded('one')
    const d = seeded('two')
    expect(c()).not.toBe(d())
  })
})

describe.each(Object.keys(BUILDERS))('%s', (name) => {
  const build = BUILDERS[name]
  const boxes = BOXES[name]

  it('is the same for the same seed and box', () => {
    for (const box of boxes)
      expect(build(box, 'ume')).toEqual(build(box, 'ume'))
  })

  it('differs between seeds', () => {
    for (const box of boxes) {
      const a = build(box, 'ume').map((i) => i.d)
      const b = build(box, 'matsu').map((i) => i.d)
      expect(a).not.toEqual(b)
    }
  })

  it('stays inside its box, with real numbers only', () => {
    for (const box of boxes)
      for (const seed of ['ume', 'take', 'matsu', 'a', 'b', 'c']) {
        for (const ink of build(box, seed)) {
          expect(ink.d).not.toMatch(/NaN|Infinity/)
          expect(ink.d.length).toBeGreaterThan(20)
          const { x0, y0, x1, y1 } = pathBounds(ink.d)
          expect(x0).toBeGreaterThanOrEqual(0)
          expect(y0).toBeGreaterThanOrEqual(0)
          expect(x1).toBeLessThanOrEqual(box.width)
          expect(y1).toBeLessThanOrEqual(box.height)
          // the reveal mask follows a spine inside the box too
          const spine = pathBounds(ink.spine)
          expect(spine.x0).toBeGreaterThanOrEqual(0)
          expect(spine.x1).toBeLessThanOrEqual(box.width)
          expect(spine.y0).toBeGreaterThanOrEqual(0)
          expect(spine.y1).toBeLessThanOrEqual(box.height)
          expect(ink.reach).toBeGreaterThan(0)
        }
      }
  })
})

describe('shapes', () => {
  it('a frame is four strokes, a cross two', () => {
    expect(framePaths({ width: 200, height: 100 }, 'f')).toHaveLength(4)
    expect(crossPaths({ width: 40, height: 40 }, 'x')).toHaveLength(2)
  })

  it('a rule spans most of its container', () => {
    const { x0, x1 } = pathBounds(rulePath({ width: 800, height: 10 }, 'r').d)
    expect(x1 - x0).toBeGreaterThan(780)
    const v = pathBounds(
      rulePath({ width: 10, height: 400 }, 'r', { orientation: 'vertical' }).d,
    )
    expect(v.y1 - v.y0).toBeGreaterThan(380)
  })

  it('a swatch covers its host with ink, end to end', () => {
    const box = { width: 152, height: 50 }
    const { x0, x1, y0, y1 } = pathBounds(
      swatchPath(box, 's', { overflowX: 6, overflowY: 3 }).d,
    )
    // reaches into the overflow on both ends and nearly fills the height
    expect(x0).toBeLessThan(7)
    expect(x1).toBeGreaterThan(152 - 7)
    expect(y1 - y0).toBeGreaterThan(40)
  })

  it('a swatch is a dry brush of 6-9 bristles behind one round press', () => {
    for (const [width, seed] of [
      [152, 'a'],
      [96, 'b'],
      [420, 'c'],
    ] as const) {
      const strokes = swatchPath({ width, height: 50 }, seed, {
        overflowX: 6,
        overflowY: 3,
      }).d.match(/M/g)
      expect(strokes!.length).toBeGreaterThanOrEqual(7)
      expect(strokes!.length).toBeLessThanOrEqual(10)
    }
  })

  it('small hosts get one clean stroke, no dry end', () => {
    // a switch track, a key, a tooltip
    for (const box of [
      { width: 42, height: 20 },
      { width: 60, height: 26 },
      { width: 120, height: 30 },
    ])
      expect(
        swatchPath(box, 'small', { overflowX: 2, overflowY: 1 }).d.match(/M/g),
      ).toHaveLength(1)
  })

  it('a near-square swatch becomes a stone', () => {
    const box = { width: 54, height: 50 }
    expect(swatchPath(box, 'icon', { overflowX: 3, overflowY: 3 })).toEqual(
      stonePath(box, 'icon'),
    )
  })

  it('a longer rule with the same seed and period keeps its texture', () => {
    // the slider's white range is the grey track's stroke painted further
    const short = rulePath({ width: 300, height: 10 }, 's', { period: 600 })
    const long = rulePath({ width: 600, height: 10 }, 's', { period: 600 })
    const firstY = (d: string) => Number(d.split(/[ ,QMZ]+/).filter(Boolean)[1])
    expect(Math.abs(firstY(short.d) - firstY(long.d))).toBeLessThan(0.5)
  })
})

describe('utils', () => {
  it('textOf reads the text inside children', () => {
    expect(textOf(['Play', 3, null, false])).toBe('Play3')
    expect(textOf(undefined)).toBe('')
  })

  it('frameImage is a data URL of the frame, none for tiny boxes', () => {
    const url = frameImage(200, 44, 'input', '#3d3d3d')
    expect(url.startsWith('url("data:image/svg+xml,')).toBe(true)
    expect(decodeURIComponent(url)).toContain('fill="#3d3d3d"')
    expect(frameImage(200, 44, 'input', '#3d3d3d')).toBe(url)
    expect(frameImage(6, 6, 'input', '#3d3d3d')).toBe('none')
  })
})
