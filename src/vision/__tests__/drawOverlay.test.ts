import { describe, expect, it } from 'vitest'
import type { Homography } from '../../geometry/fretboard'
import type { Fingered } from '../../song/fingering'
import {
  drawNeck,
  drawNotes,
  entrance,
  ENTER_MS,
  noteName,
  type NotesToShow,
} from '../drawOverlay'

// A canvas context that only records what was drawn
function fakeCtx() {
  const texts: { text: string; alpha: number }[] = []
  let strokes = 0
  let dashedStrokes = 0
  let dash: number[] = []
  const stack: number[] = []
  const ctx = {
    globalAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    strokeStyle: '',
    fillStyle: '',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    save() {
      stack.push(ctx.globalAlpha)
    },
    restore() {
      ctx.globalAlpha = stack.pop() ?? 1
    },
    translate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    fill() {},
    stroke() {
      strokes++
      if (dash.length) dashedStrokes++
    },
    setLineDash(d: number[]) {
      dash = d
    },
    fillText(text: string) {
      texts.push({ text, alpha: ctx.globalAlpha })
    },
    strokeText() {},
  }
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    texts,
    get strokes() {
      return strokes
    },
    get dashed() {
      return dashedStrokes
    },
  }
}

// template mm -> px: 2 px per mm, neck centred at y = 300
const H: Homography = [2, 0, 100, 0, 2, 300, 0, 0, 1]
const fretted: Fingered = { string: 2, fret: 1, finger: 1 } // C4
const open: Fingered = { string: 6, fret: 0, finger: 0 } // E2
const notes: NotesToShow = { now: [fretted, open], next: [], progress: 0 }

describe('drawNeck options', () => {
  it('draws the string lines by default and no fret numbers', () => {
    const f = fakeCtx()
    drawNeck(f.ctx, H, 'locked', 2)
    expect(f.dashed).toBe(6)
    expect(f.texts).toHaveLength(0)
  })

  it('can leave out the strings and add the fret numbers', () => {
    const f = fakeCtx()
    drawNeck(f.ctx, H, 'locked', 2, { strings: false, fretNumbers: true })
    expect(f.dashed).toBe(0)
    expect(f.texts.map((t) => t.text)).toEqual(['3', '5', '7', '9', '12'])
  })

  it('flashes the outline with extra strokes, then goes quiet', () => {
    const quiet = fakeCtx()
    drawNeck(quiet.ctx, H, 'locked', 2)
    const flash = fakeCtx()
    drawNeck(flash.ctx, H, 'locked', 2, { flash: 0.5 })
    expect(flash.strokes).toBe(quiet.strokes + 4)
    const done = fakeCtx()
    drawNeck(done.ctx, H, 'locked', 2, { flash: 0 })
    expect(done.strokes).toBe(quiet.strokes)
  })
})

describe('drawNotes options', () => {
  it('writes the finger number on fretted dots by default', () => {
    const f = fakeCtx()
    drawNotes(f.ctx, H, notes, false, null, 0)
    expect(f.texts.map((t) => t.text)).toEqual(['1'])
  })

  it('leaves the numbers out and adds note names when asked', () => {
    const f = fakeCtx()
    drawNotes(f.ctx, H, notes, false, null, 0, {
      fingerNumbers: false,
      noteNames: true,
    })
    expect(f.texts.map((t) => t.text)).toEqual(['C', 'E'])
  })

  it('names notes in the guitar tuning', () => {
    const up4 = [68, 63, 59, 54, 49, 44]
    expect(noteName(6, 0)).toBe('E')
    expect(noteName(6, 0, up4)).toBe('G#')
    expect(noteName(2, 1, up4)).toBe('E')
  })

  it('dims the whole layer, e.g. to 20% while unsure', () => {
    const f = fakeCtx()
    drawNotes(f.ctx, H, notes, false, null, 0, { alpha: 0.2 })
    expect(f.texts[0].alpha).toBeCloseTo(0.2, 9)
    const none = fakeCtx()
    drawNotes(none.ctx, H, notes, false, null, 0, { alpha: 0 })
    expect(none.strokes).toBe(0)
  })

  it('fades new dots in', () => {
    const f = fakeCtx()
    drawNotes(f.ctx, H, notes, false, null, 1000, { appearedAt: 1000 })
    expect(f.texts[0].alpha).toBe(0)
  })
})

describe('entrance', () => {
  it('grows without overshoot and settles by the end', () => {
    let prev = 0
    for (let t = 0; t <= 400; t += 10) {
      const { scale } = entrance(t, false)
      expect(scale).toBeGreaterThanOrEqual(prev)
      expect(scale).toBeLessThanOrEqual(1)
      prev = scale
    }
    expect(entrance(ENTER_MS, false).scale).toBeGreaterThan(0.97)
    expect(entrance(0, false).alpha).toBe(0)
  })

  it('only fades with reduced motion, and is whole when unknown', () => {
    expect(entrance(60, true)).toEqual({ scale: 1, alpha: 0.5 })
    expect(entrance(Infinity, false)).toEqual({ scale: 1, alpha: 1 })
    expect(entrance(Number.NaN, false)).toEqual({ scale: 1, alpha: 1 })
  })
})
