import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type { Homography } from '../../geometry/fretboard'
import type { NoteCheck } from '../../hand/fingerCheck'
import { CROSS_MS, drawNeck, drawNotes, type NotesToShow } from '../drawOverlay'
import { layoutNotes } from '../dotLayout'
import { notePoint, stringFrame } from '../neckGeometry'
import { entrance, ENTER_MS, noteName } from '../overlayParts'
import { H_TRUE } from './synthetic'

// A Path2D for node: the overlay's ink shapes keep their source here
class FakePath2D {
  static made = 0
  readonly d: string
  constructor(d = '') {
    this.d = d
    FakePath2D.made++
  }
}
beforeAll(() => vi.stubGlobal('Path2D', FakePath2D))
afterAll(() => vi.unstubAllGlobals())

type Matrix = [number, number, number, number, number, number]
const mul = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]
const apply = (m: Matrix, x: number, y: number) => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
]
const det = (m: Matrix) => m[0] * m[3] - m[1] * m[2]

// Records what the overlay draws, in canvas coordinates: round marks (ink shapes are
// drawn centred on the mark at its radius, pips and clips are arcs), line segments
// (an ink line is drawn from its start to its end: unit x), mirrored text, opacity
function recorder() {
  const marks: {
    x: number
    y: number
    r: number
    alpha: number
    ink: boolean
  }[] = []
  const strokes: { pts: number[][]; alpha: number }[] = []
  const texts: { text: string; mirrored: boolean }[] = []
  const paths: FakePath2D[] = []
  let path: number[][] = []
  let m: Matrix = [1, 0, 0, 1, 0, 0]
  const stack: Matrix[] = []
  const ink = (p?: FakePath2D) => {
    if (!(p instanceof FakePath2D)) return false
    paths.push(p)
    // a unit-space shape: round marks are scaled evenly, lines stretched along x
    if (Math.abs(Math.abs(m[0] * m[0] + m[1] * m[1]) - Math.abs(det(m))) < 1e-6)
      marks.push({
        x: m[4],
        y: m[5],
        r: Math.sqrt(Math.abs(det(m))),
        alpha: ctx.globalAlpha,
        ink: true,
      })
    else
      strokes.push({
        pts: [apply(m, 0, 0), apply(m, 1, 0)],
        alpha: ctx.globalAlpha,
      })
    return true
  }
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
    closePath: () => {},
    moveTo: (x: number, y: number) => path.push(apply(m, x, y)),
    lineTo: (x: number, y: number) => path.push(apply(m, x, y)),
    arc: (x: number, y: number, r: number) => {
      const [cx, cy] = apply(m, x, y)
      marks.push({
        x: cx,
        y: cy,
        r: r * Math.sqrt(Math.abs(det(m))),
        alpha: ctx.globalAlpha,
        ink: false,
      })
    },
    stroke: (p?: FakePath2D) => {
      if (ink(p)) return
      if (path.length) strokes.push({ pts: path, alpha: ctx.globalAlpha })
    },
    fill: (p?: FakePath2D) => void ink(p),
    clip: () => {},
    setLineDash: () => {},
    save: () => stack.push(m),
    restore: () => (m = stack.pop() ?? [1, 0, 0, 1, 0, 0]),
    translate: (x: number, y: number) => (m = mul(m, [1, 0, 0, 1, x, y])),
    scale: (x: number, y: number) => (m = mul(m, [x, 0, 0, y, 0, 0])),
    transform: (...t: Matrix) => (m = mul(m, t)),
    fillText: (text: string) => texts.push({ text, mirrored: det(m) < 0 }),
    strokeText: () => {},
  }
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    marks,
    strokes,
    texts,
    paths,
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
    expect(mirrored.marks).toEqual(plain.marks)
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
        rec.marks.some(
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
    expect(Math.hypot(rec.marks[0].x - want[0], rec.marks[0].y - want[1])).toBe(
      0,
    )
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
    expect(rec.marks.length).toBeGreaterThan(0)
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

describe('ink', () => {
  it('builds its shapes once: later frames only place them', () => {
    const checks: NoteCheck[] = [
      {
        note: notes.now[0],
        verdict: 'correct',
        at: null,
        occupiedBy: 1,
        since: 0,
      },
    ]
    const frame = (t: number) => {
      const rec = recorder()
      drawNeck(rec.ctx, H_TRUE, 'locked', 2)
      drawNotes(
        rec.ctx,
        H_TRUE,
        { ...notes, progress: (t % 1000) / 1000 },
        false,
        checks,
        t,
        { appearedAt: 0 },
      )
      return rec
    }
    const first = frame(0)
    const made = FakePath2D.made
    // the dots grow in, the check pulses, the ring closes, all from the same shapes
    for (let t = 16; t < 1200; t += 16) {
      const rec = frame(t)
      expect(rec.paths.every((p) => first.paths.includes(p))).toBe(true)
    }
    expect(FakePath2D.made).toBe(made)
  })

  it('draws nothing broken from a degenerate view', () => {
    const flat: Homography = [1, 0, 0, 0, 1, 0, 0, 0, 0]
    const rec = recorder()
    drawNeck(rec.ctx, flat, 'locked', 2)
    drawNotes(rec.ctx, flat, notes, false, null, 0)
    for (const s of rec.strokes)
      for (const p of s.pts) expect(p.every(Number.isFinite)).toBe(true)
    // ink shapes are never placed at a broken spot (a pip's arc may be: the canvas
    // skips those itself)
    for (const m of rec.marks.filter((m) => m.ink))
      expect([m.x, m.y, m.r].every(Number.isFinite)).toBe(true)
  })

  it('closes the next ring only when it is time to play', () => {
    const one: NotesToShow = {
      now: [],
      next: [{ string: 2, fret: 3, finger: 3 }],
      progress: 0,
    }
    const fills = (progress: number) => {
      const rec = recorder()
      drawNotes(rec.ctx, H_TRUE, { ...one, progress }, false, null, 0)
      return rec
    }
    // the faint ring with its edge, then the white ink clipped to the way travelled
    // (a clip is an arc twice the ring's radius); whole, unclipped, at 1
    const lay = layoutNotes(H_TRUE, one, 1).next[0]
    const clipped = (rec: ReturnType<typeof recorder>) =>
      rec.marks.some((m) => Math.abs(m.r - 2 * lay.r) < 1e-9)
    expect(clipped(fills(0.5))).toBe(true)
    expect(clipped(fills(0.999))).toBe(true)
    expect(clipped(fills(1))).toBe(false)
    expect(fills(1).paths.length).toBe(fills(0.5).paths.length)
    // nothing white before it starts
    expect(fills(0).paths.length).toBe(fills(0.5).paths.length - 1)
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
    expect(Math.max(...rec.marks.map((a) => a.alpha))).toBeCloseTo(0.2, 9)
    const none = recorder()
    drawNotes(none.ctx, H_TRUE, notes, false, null, 0, { alpha: 0 })
    expect(none.marks).toHaveLength(0)
  })
  it('fades new dots in while the next ring stays', () => {
    const rec = recorder()
    drawNotes(rec.ctx, H_TRUE, notes, false, null, 1000, { appearedAt: 1000 })
    const alphas = rec.marks.map((a) => a.alpha)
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
