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
  loopPath,
  sealPaths,
  swatchPath,
  washPath,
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
  wash: (box, seed) => [washPath(box, seed, { overflowX: 4, overflowY: 0 })],
  loop: (box, seed) => [loopPath(box, seed)],
  'loop, back': (box, seed) => [loopPath(box, seed, { reverse: true })],
  seal: (box, seed) => sealPaths(box, seed),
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
    { width: 24, height: 120 },
  ],
  wash: [
    { width: 708, height: 72 },
    { width: 96, height: 110 },
    { width: 60, height: 60 },
    { width: 40, height: 300 },
    { width: 300, height: 30 },
  ],
  loop: [
    { width: 140, height: 54 },
    { width: 380, height: 54 },
    { width: 60, height: 46 },
  ],
  'loop, back': [{ width: 140, height: 54 }],
  seal: [
    { width: 150, height: 54 },
    { width: 28, height: 28 },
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

  it('a wash stays a brushed swatch at any shape, never a stone', () => {
    for (const box of [
      { width: 96, height: 110 },
      { width: 60, height: 60 },
      { width: 708, height: 72 },
    ]) {
      const d = washPath(box, 'w', { overflowX: 4 }).d
      expect(d).not.toBe(stonePath(box, 'w').d)
      // a block of passes laid one under the other: several strokes, not one blob
      expect(d.match(/M/g)!.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('a tall wash is a block of passes, a tall narrow one runs top to bottom', () => {
    // a 72 px row: two passes of finer bristles instead of one chunky stroke
    const row = washPath({ width: 708, height: 72 }, 'row', { overflowX: 4 })
    expect(row.d.match(/M/g)!.length).toBeGreaterThan(16)
    const tall = washPath({ width: 40, height: 300 }, 'tall')
    const { x0, x1, y0, y1 } = pathBounds(tall.d)
    expect(y1 - y0).toBeGreaterThan(280)
    expect(x1 - x0).toBeLessThan(41)
    // the spine runs down the box
    const spine = pathBounds(tall.spine)
    expect(spine.y1 - spine.y0).toBeGreaterThan(spine.x1 - spine.x0)
  })

  it('a tall swatch is brushed from the top down', () => {
    const ink = swatchPath({ width: 24, height: 120 }, 'barre')
    const spine = pathBounds(ink.spine)
    expect(spine.y1 - spine.y0).toBeGreaterThan(80)
    expect(ink.d).not.toBe(stonePath({ width: 24, height: 120 }, 'barre').d)
  })

  it('a small ensō travels further than a large one', () => {
    const sweepOf = (size: number) => {
      const pts = ensoPath({ width: size, height: size }, 'dot')
        .spine.split(/[ML]/)
        .filter(Boolean)
        .map((p) => p.split(',').map(Number))
      const c = size / 2
      const angle = ([x, y]: number[]) => Math.atan2(y - c, x - c)
      let total = 0
      for (let i = 1; i < pts.length; i++) {
        let d = angle(pts[i]) - angle(pts[i - 1])
        if (d > Math.PI) d -= Math.PI * 2
        if (d < -Math.PI) d += Math.PI * 2
        total += d
      }
      return Math.abs(total) / (Math.PI * 2)
    }
    expect(sweepOf(12)).toBeGreaterThan(0.9)
    expect(sweepOf(12)).toBeLessThan(0.97)
    expect(sweepOf(12)).toBeGreaterThan(sweepOf(96))
  })

  it('a secondary loop is one open stroke whose gap points forward or back', () => {
    const box = { width: 160, height: 54 }
    const ink = loopPath(box, 'loop')
    expect(ink.d.match(/M/g)!.length).toBeGreaterThanOrEqual(1)
    // the spine starts and ends near the middle of the right end, the gap between
    const first = (spine: string) =>
      spine.slice(1).split('L')[0].split(',').map(Number)
    const last = (spine: string) =>
      spine.split('L').at(-1)!.split(',').map(Number)
    const [hx] = first(ink.spine)
    const [tx] = last(ink.spine)
    expect(hx).toBeGreaterThan(box.width * 0.8)
    expect(tx).toBeGreaterThan(box.width * 0.8)
    // reversed, the gap sits on the left
    const back = loopPath(box, 'loop', { reverse: true })
    expect(first(back.spine)[0]).toBeLessThan(box.width * 0.2)
    expect(last(back.spine)[0]).toBeLessThan(box.width * 0.2)
  })

  it('a seal is four heavier strokes with one corner broken', () => {
    const box = { width: 150, height: 54 }
    const sides = sealPaths(box, 'seal').map((ink) => pathBounds(ink.d))
    expect(sides).toHaveLength(4)
    // its sides are heavier than a frame's
    const sealTop = sides[0].y1 - sides[0].y0
    const frameTop = (() => {
      const b = pathBounds(framePaths(box, 'seal')[0].d)
      return b.y1 - b.y0
    })()
    expect(sealTop).toBeGreaterThan(frameTop * 0.9)
  })

  it('a primary that points back is the same stroke, mirrored', () => {
    const box = { width: 160, height: 50 }
    const fwd = pathBounds(
      swatchPath(box, 'p', { overflowX: 6, overflowY: 3 }).spine,
    )
    const back = pathBounds(
      swatchPath(box, 'p', { overflowX: 6, overflowY: 3, reverse: true }).spine,
    )
    expect(back.x0).toBeCloseTo(box.width - fwd.x1, 0)
    expect(back.x1).toBeCloseTo(box.width - fwd.x0, 0)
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

describe('precision', () => {
  const decimals = (d: string) =>
    Math.max(
      ...(d.match(/\d+\.(\d+)/g) ?? []).map((n) => n.split('.')[1].length),
    )

  it('defaults to 0.1 px in large boxes and 0.01 px in small ones', () => {
    expect(decimals(rulePath({ width: 700, height: 10 }, 'p').d)).toBe(1)
    expect(decimals(stonePath({ width: 16, height: 16 }, 'p').d)).toBe(2)
  })

  it('every builder takes more decimal places on request, same shape', () => {
    const box = { width: 700, height: 40 }
    const fine = rulePath(box, 'p', { digits: 3 })
    expect(decimals(fine.d)).toBe(3)
    expect(pathBounds(fine.d).x1).toBeCloseTo(
      pathBounds(rulePath(box, 'p').d).x1,
      0,
    )
    const spec = {
      from: [2, 20] as [number, number],
      to: [698, 20] as [number, number],
      size: 1,
      digits: 2,
    }
    expect(decimals(strokePath(spec, box, 's').d)).toBe(2)
    expect(
      decimals(
        framePaths({ width: 300, height: 200 }, 'f', { digits: 2 })[0].d,
      ),
    ).toBe(2)
    expect(
      decimals(swatchPath({ width: 300, height: 50 }, 's', { digits: 2 }).d),
    ).toBe(2)
    expect(
      decimals(washPath({ width: 300, height: 90 }, 'w', { digits: 2 }).d),
    ).toBe(2)
    expect(
      decimals(ensoPath({ width: 120, height: 120 }, 'e', { digits: 3 }).d),
    ).toBe(3)
    expect(
      decimals(stonePath({ width: 120, height: 120 }, 's', { digits: 2 }).d),
    ).toBe(2)
    expect(
      decimals(
        checkPath({ width: 120, height: 120 }, 'c', undefined, { digits: 2 }).d,
      ),
    ).toBe(2)
    expect(
      decimals(
        crossPaths({ width: 120, height: 120 }, 'x', undefined, {
          digits: 2,
        })[0].d,
      ),
    ).toBe(2)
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
