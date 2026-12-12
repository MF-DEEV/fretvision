import { describe, expect, it } from 'vitest'
import type { Song } from '../../../song/score'
import {
  barAtPoint,
  cursorAt,
  loopRects,
  scrollLeftFor,
  scrollTopFor,
  type TabLayout,
} from '../tabLayout'

// two systems: bars 1-2 on the first line, bar 3 on the second; two beats per bar
const layout: TabLayout = {
  width: 600,
  height: 260,
  systems: [
    { y: 10, h: 100, staffY: 30, staffH: 60, firstBar: 1, lastBar: 2 },
    { y: 140, h: 100, staffY: 160, staffH: 60, firstBar: 3, lastBar: 3 },
  ],
  bars: [
    { bar: 1, system: 0, x: 20, w: 200 },
    { bar: 2, system: 0, x: 220, w: 200 },
    { bar: 3, system: 1, x: 20, w: 300 },
  ],
  beats: [
    { x: 60, bar: 1 },
    { x: 160, bar: 1 },
    { x: 260, bar: 2 },
    { x: 360, bar: 2 },
    { x: 60, bar: 3 },
    { x: 200, bar: 3 },
  ],
}

const beat = (index: number, bar: number) => ({
  index,
  bar,
  startMs: index * 500,
  durationMs: 500,
  notes: [{ string: 1, fret: 0 }],
})
const song: Song = {
  title: '',
  artist: '',
  tempo: 120,
  bars: 3,
  beats: [
    beat(0, 1),
    beat(1, 1),
    beat(2, 2),
    beat(3, 2),
    beat(4, 3),
    beat(5, 3),
  ],
  measures: [1, 2, 3].map((bar) => ({
    bar,
    startMs: (bar - 1) * 1000,
    durationMs: 1000,
    numerator: 2,
    denominator: 4,
    section: null,
  })),
  lengthMs: 3000,
}

describe('barAtPoint', () => {
  it('finds the bar under a click, on the right line', () => {
    expect(barAtPoint(layout, 100, 50)).toBe(1)
    expect(barAtPoint(layout, 300, 50)).toBe(2)
    expect(barAtPoint(layout, 100, 180)).toBe(3)
  })
  it('splits the gap between lines and clamps to the line ends', () => {
    expect(barAtPoint(layout, 100, 120)).toBe(1) // just under line 1
    expect(barAtPoint(layout, 100, 130)).toBe(3) // closer to line 2
    expect(barAtPoint(layout, 5, 50)).toBe(1)
    expect(barAtPoint(layout, 590, 50)).toBe(2)
    expect(barAtPoint(layout, 590, 200)).toBe(3)
  })
  it('ignores points far from any line or an empty layout', () => {
    expect(barAtPoint(layout, 100, 400)).toBeNull()
    expect(barAtPoint({ ...layout, systems: [], bars: [] }, 0, 0)).toBeNull()
  })
})

describe('cursorAt', () => {
  it('sits on the beat when it starts and glides to the next one', () => {
    expect(cursorAt(layout, song, 0)).toEqual({
      x: 60,
      y: 30,
      h: 60,
      system: 0,
    })
    expect(cursorAt(layout, song, 250)!.x).toBeCloseTo(110, 6)
    expect(cursorAt(layout, song, 750)!.x).toBeCloseTo(210, 6) // into bar 2
  })
  it('runs to the end of the bar when the next beat is on a new line', () => {
    expect(cursorAt(layout, song, 1750)!.x).toBeCloseTo(
      360 + (418 - 360) / 2,
      6,
    )
    expect(cursorAt(layout, song, 2000)).toEqual({
      x: 60,
      y: 160,
      h: 60,
      system: 1,
    })
  })
  it('stands still on a beat the clock waits on', () => {
    expect(cursorAt(layout, song, 1000, 2)!.x).toBe(260)
  })
  it('clamps before the start and after the end', () => {
    expect(cursorAt(layout, song, -10)!.x).toBe(60)
    expect(cursorAt(layout, song, 5000)!.x).toBe(318) // end of the last bar
  })
})

describe('loopRects', () => {
  it('draws one box per line the loop touches', () => {
    expect(loopRects(layout, 2, 3)).toEqual([
      { x: 220, y: 10, w: 200, h: 100 },
      { x: 20, y: 140, w: 300, h: 100 },
    ])
    expect(loopRects(layout, 2, 1)).toEqual([{ x: 20, y: 10, w: 400, h: 100 }])
  })
})

describe('scrolling', () => {
  it('puts the playing line at the top', () => {
    expect(scrollTopFor(layout, 0)).toBe(6)
    expect(scrollTopFor(layout, 1)).toBe(136)
    expect(scrollTopFor(layout, 9)).toBe(0)
  })
  it('jumps on in one long line only near the edges', () => {
    expect(scrollLeftFor(300, 0, 600)).toBe(0)
    expect(scrollLeftFor(500, 0, 600)).toBe(380)
    expect(scrollLeftFor(100, 380, 600)).toBe(0)
  })
})
