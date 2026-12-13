import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Homography } from '../../geometry/fretboard'
import type { NoteCheck } from '../../hand/fingerCheck'
import { CROSS_MS, drawNeck, drawNotes, type NotesToShow } from '../drawOverlay'
import { layoutNotes } from '../dotLayout'
import { notePoint, stringFrame } from '../neckGeometry'
import { entrance, ENTER_MS, noteName } from '../overlayParts'
import { H_TRUE } from './synthetic'

// Records what the overlay draws: circles, line segments (with their opacity), mirrored text
function recorder() {
  const arcs: {
    x: number
    y: number
    r: number
    full: boolean
    alpha: number
  }[] = []
  const strokes: { pts: number[][]; alpha: number }[] = []
  const texts: { text: string; mirrored: boolean }[] = []
  let path: number[][] = []
  let sx = 1
  const stack: number[] = []
  const ctx = {
    globalAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    strokeStyle: '',
    fillStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    beginPath: () => (path = []),
    moveTo: (x: number, y: number) => path.push([x, y]),
    lineTo: (x: number, y: number) => path.push([x, y]),
    arc: (x: number, y: number, r: number, a0: number, a1: number) =>
      arcs.push({
        x,
        y,
        r,
        full: Math.abs(a1 - a0 - 2 * Math.PI) < 1e-9,
        alpha: ctx.globalAlpha,
      }),
    stroke: () => {
      if (path.length) strokes.push({ pts: path, alpha: ctx.globalAlpha })
    },
    fill: () => {},
    setLineDash: () => {},
    save: () => stack.push(sx),
    restore: () => (sx = stack.pop() ?? 1),
    translate: () => {},
    scale: (x: number) => (sx *= x),
    fillText: (text: string) => texts.push({ text, mirrored: sx < 0 }),
    strokeText: () => {},
  }
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    arcs,
    strokes,
    texts,
  }
}

const notes: NotesToShow = {
  now: [
    { string: 1, fret: 7, finger: 1 },
    { string: 6, fret: 0, finger: 0 },
    { string: 3, fret: 5, finger: 3 },
  ],
  next: [{ string: 2, fret: 0, finger: 0 }],
  progress: 0.5,
}

describe('drawNotes', () => {
  it('puts the same dots in the same places mirrored or not, only the digits flip', () => {
    const plain = recorder()
    const mirrored = recorder()
    drawNotes(plain.ctx, H_TRUE, notes, false, null, 0)
    drawNotes(mirrored.ctx, H_TRUE, notes, true, null, 0)
    expect(mirrored.arcs).toEqual(plain.arcs)
    expect(plain.texts.map((t) => t.text)).toEqual(['1', '3'])
    expect(plain.texts.every((t) => !t.mirrored)).toBe(true)
    expect(mirrored.texts.every((t) => t.mirrored)).toBe(true)
  })
  it('draws each note where the layout puts it: fretted notes on their exact spot', () => {
    const rec = recorder()
    drawNotes(rec.ctx, H_TRUE, notes, false, null, 0)
    const lay = layoutNotes(H_TRUE, notes, 1)
    const all = [...notes.now, ...notes.next]
    ;[...lay.now, ...lay.next].forEach((m, i) => {
      expect(
        rec.arcs.some(
          (a) =>
            Math.hypot(a.x - m.x, a.y - m.y) < 1e-9 &&
            Math.abs(a.r - m.r) < 1e-9,
        ),
      ).toBe(true)
      const n = all[i]
      if (n.fret > 0) {
        const [x, y] = notePoint(H_TRUE, n.string, n.fret)
        expect(Math.hypot(m.x - x, m.y - y)).toBeLessThan(1e-9)
      }
    })
  })
  it('follows the live string correction when given the string frame', () => {
    const shift = { a: -1.5, b: 0.002 }
    const rec = recorder()
    const one: NotesToShow = { now: [notes.now[0]], next: [], progress: 0 }
    drawNotes(rec.ctx, stringFrame(H_TRUE, shift), one, false, null, 0)
    const want = notePoint(stringFrame(H_TRUE, shift), 1, 7)
    const plain = notePoint(H_TRUE, 1, 7)
    expect(Math.hypot(rec.arcs[0].x - want[0], rec.arcs[0].y - want[1])).toBe(0)
    expect(Math.hypot(want[0] - plain[0], want[1] - plain[1])).toBeGreaterThan(
      1,
    )
  })
  it('keeps the verdict glyphs readable in the mirror too', () => {
    const checks: NoteCheck[] = [
      {
        note: notes.now[0],
        verdict: 'correct',
        at: null,
        occupiedBy: 1,
        since: -1000,
      },
    ]
    const rec = recorder()
    drawNotes(rec.ctx, H_TRUE, notes, true, checks, 0)
    expect(rec.arcs.length).toBeGreaterThan(0)
  })
  it('shows a cross only for a moment, then the note says "play this" again', () => {
    const wrong = (since: number): NoteCheck[] => [
      {
        note: notes.now[0],
        verdict: 'wrong-place',
        at: null,
        occupiedBy: null,
        since,
      },
    ]
    const fresh = recorder()
    drawNotes(fresh.ctx, H_TRUE, notes, false, wrong(0), CROSS_MS / 2)
    expect(fresh.texts.map((t) => t.text)).toEqual(['3'])
    const later = recorder()
    drawNotes(later.ctx, H_TRUE, notes, false, wrong(0), CROSS_MS + 1)
    expect(later.texts.map((t) => t.text)).toEqual(['1', '3'])
  })
})

describe('drawNeck', () => {
  const segmentsIn = (
    strokes: { pts: number[][]; alpha: number }[],
    h: Homography,
    lo: number,
    hi: number,
  ) => {
    // a stroke lies in fret space [lo, hi] when all its points do (template x)
    const inv = (p: number[]) => {
      const [a, b, c, d, e, f, g, k, i] = h
      const det =
        a * (e * i - f * k) - b * (d * i - f * g) + c * (d * k - e * g)
      const m = [
        (e * i - f * k) / det,
        (c * k - b * i) / det,
        (b * f - c * e) / det,
        (f * g - d * i) / det,
        (a * i - c * g) / det,
        (c * d - a * f) / det,
        (d * k - e * g) / det,
        (b * g - a * k) / det,
        (a * e - b * d) / det,
      ]
      const w = m[6] * p[0] + m[7] * p[1] + m[8]
      return (m[0] * p[0] + m[1] * p[1] + m[2]) / w
    }
    return strokes.filter((s) =>
      s.pts.every((p) => {
        const x = inv(p)
        return x > lo - 0.5 && x < hi + 0.5
      }),
    )
  }
  it('fades the lines in fret spaces the hand covers and keeps the rest', () => {
    const open = recorder()
    const covered = recorder()
    const cover = Array.from({ length: 12 }, (_, i) => (i === 3 ? 0.6 : 0))
    drawNeck(open.ctx, H_TRUE, 'locked', 2)
    drawNeck(covered.ctx, H_TRUE, 'locked', 2, { cover })
    // fret space 4 lies between the wires at 102.2 and 133.9 mm: 6 string segments, 2
    // edge segments and the 2 wires around it
    expect(segmentsIn(open.strokes, H_TRUE, 102.2, 133.9).length).toBe(10)
    expect(segmentsIn(covered.strokes, H_TRUE, 102.2, 133.9).length).toBe(0)
    expect(covered.strokes.length).toBeLessThan(open.strokes.length)
    expect(covered.strokes.length).toBe(open.strokes.length - 10)
  })
  it('draws the whole neck when nothing is known about the hand', () => {
    const rec = recorder()
    drawNeck(rec.ctx, H_TRUE, 'unsure', 2)
    // 12 x 6 string segments, 2 x 12 edge segments, 13 wires
    expect(rec.strokes.length).toBe(72 + 24 + 13)
    expect(Math.max(...rec.strokes.map((s) => s.alpha))).toBeLessThan(0.5)
  })
  describe('lock flash', () => {
    afterEach(() => vi.restoreAllMocks())
    let now = 0
    const draw = (phase: 'locked' | 'unsure') => {
      vi.spyOn(performance, 'now').mockReturnValue(now)
      const rec = recorder()
      drawNeck(rec.ctx, H_TRUE, phase, 2)
      return Math.max(...rec.strokes.map((s) => s.alpha))
    }
    // draws at display rate until `until`, returns the outline's opacity then
    const run = (phase: 'locked' | 'unsure', until: number) => {
      let a = 0
      for (; now <= until; now += 16) a = draw(phase)
      now -= 16
      return a
    }
    it('flashes the outline once when the neck is caught, then goes quiet', () => {
      now = 10_000
      expect(draw('locked')).toBeCloseTo(1, 5)
      expect(run('locked', 10_304)).toBeCloseTo(0.75, 1)
      expect(run('locked', 10_800)).toBeCloseTo(0.5, 5)
    })
    it('does not flash again after a moment of doubt, only after a real loss', () => {
      now = 20_000
      run('locked', 20_800)
      run('unsure', 21_000)
      now += 16
      expect(draw('locked')).toBeCloseTo(0.5, 5)
      // nothing drawn for a while (searching), then caught again
      now += 2000
      expect(draw('locked')).toBeCloseTo(1, 5)
    })
  })
})

// settings "Na gryfie": the optional parts, all off-by-default ones leave the old picture
describe('overlay options', () => {
  it('can leave out the string lines and add the fret numbers', () => {
    const plain = recorder()
    const opts = recorder()
    drawNeck(plain.ctx, H_TRUE, 'locked', 2)
    drawNeck(opts.ctx, H_TRUE, 'locked', 2, undefined, {
      stringLines: false,
      fretNumbers: true,
    })
    expect(plain.texts).toHaveLength(0)
    expect(opts.strokes.length).toBe(plain.strokes.length - 72)
    expect(opts.texts.map((t) => t.text)).toEqual(['3', '5', '7', '9', '12'])
  })
  it('keeps the fret numbers readable in the mirror and off the hand', () => {
    const rec = recorder()
    const cover = Array.from({ length: 12 }, (_, i) => (i === 4 ? 0.6 : 0))
    drawNeck(
      rec.ctx,
      H_TRUE,
      'locked',
      2,
      { cover },
      {
        fretNumbers: true,
        mirror: true,
      },
    )
    // fret space 5 is under the hand
    expect(rec.texts.map((t) => t.text)).toEqual(['3', '7', '9', '12'])
    expect(rec.texts.every((t) => t.mirrored)).toBe(true)
  })
  it('drops the finger numbers and writes note names when asked', () => {
    const rec = recorder()
    drawNotes(rec.ctx, H_TRUE, notes, false, null, 0, {
      fingerNumbers: false,
      noteNames: true,
    })
    // 1/7 = B4, 6/0 = E2, 3/5 = C4
    expect(rec.texts.map((t) => t.text)).toEqual(['B', 'E', 'C'])
  })
  it('names notes in the guitar tuning', () => {
    const up4 = [68, 63, 59, 54, 49, 44]
    expect(noteName(6, 0)).toBe('E')
    expect(noteName(6, 0, up4)).toBe('G#')
    expect(noteName(2, 1, up4)).toBe('E')
  })
  it('dims the dots to the given opacity while unsure, and draws none at 0', () => {
    const rec = recorder()
    drawNotes(rec.ctx, H_TRUE, notes, false, null, 0, { alpha: 0.2 })
    expect(Math.max(...rec.arcs.map((a) => a.alpha))).toBeCloseTo(0.2, 9)
    const none = recorder()
    drawNotes(none.ctx, H_TRUE, notes, false, null, 0, { alpha: 0 })
    expect(none.arcs).toHaveLength(0)
  })
  it('fades new dots in while the next ring stays', () => {
    const rec = recorder()
    drawNotes(rec.ctx, H_TRUE, notes, false, null, 1000, { appearedAt: 1000 })
    const alphas = rec.arcs.map((a) => a.alpha)
    expect(Math.min(...alphas)).toBe(0) // the dots of this beat start invisible
    expect(Math.max(...alphas)).toBe(1) // the ring for the next one does not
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
