import { describe, expect, it } from 'vitest'
import { CLASSICAL, fretDistance, type Vec2 } from '../../geometry/fretboard'
import type { Fingered } from '../../song/fingering'
import { pressX, stringPointMm } from '../../vision/neckGeometry'
import {
  FingerCheckSmoother,
  checkFingers,
  type NoteCheck,
  type Verdict,
} from '../fingerCheck'
import { locate, type Finger, type Fingertip } from '../fingertips'

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)
const tipAt = (finger: Finger, mm: Vec2): Fingertip => ({
  finger,
  px: [0, 0],
  mm,
  ...locate(mm),
})
const on = (finger: Finger, string: number, fret: number) =>
  tipAt(finger, stringPointMm(string, pressX(fret)))
const note = (string: number, fret: number, finger: number): Fingered => ({
  string,
  fret,
  finger,
})
const verdicts = (c: NoteCheck[]) => c.map((x) => x.verdict)

describe('checkFingers', () => {
  const cMajor = [note(2, 1, 1), note(4, 2, 2), note(5, 3, 3)]

  it('accepts the right fingers on the right spots', () => {
    const res = checkFingers([on(1, 2, 1), on(2, 4, 2), on(3, 5, 3)], cMajor)
    expect(verdicts(res)).toEqual(['correct', 'correct', 'correct'])
    expect(res[1]).toMatchObject({
      at: { finger: 2, string: 4, fret: 2 },
      occupiedBy: 2,
    })
  })
  it('reports a finger on the wrong string or fret, and where it is', () => {
    const res = checkFingers([on(1, 3, 1), on(2, 4, 3), on(3, 5, 3)], cMajor)
    expect(verdicts(res)).toEqual(['wrong-place', 'wrong-place', 'correct'])
    expect(res[0].at).toEqual({ finger: 1, string: 3, fret: 1 })
    expect(res[1].at).toEqual({ finger: 2, string: 4, fret: 3 })
  })
  it('tells which finger took the spot when it is the wrong one', () => {
    const res = checkFingers([on(2, 2, 1), on(1, 3, 3)], [note(2, 1, 1)])
    expect(res[0]).toMatchObject({ verdict: 'wrong-place', occupiedBy: 2 })
  })
  it('calls an unseen or off-board finger missing', () => {
    const off = tipAt(3, [pressX(3), 70])
    const res = checkFingers([on(1, 2, 1), off], cMajor)
    expect(verdicts(res)).toEqual(['correct', 'missing', 'missing'])
    expect(res[1].at).toBeNull()
    expect(verdicts(checkFingers([], cMajor))).toEqual([
      'missing',
      'missing',
      'missing',
    ])
  })
  it('gives some room at the cell boundary but not a whole string', () => {
    const [x, y] = stringPointMm(3, pressX(4))
    const gap = stringPointMm(2, pressX(4))[1] - y
    const n = [note(3, 4, 1)]
    expect(checkFingers([tipAt(1, [x, y + 0.6 * gap])], n)[0].verdict).toBe(
      'correct',
    )
    expect(checkFingers([tipAt(1, [x, y + 0.8 * gap])], n)[0].verdict).toBe(
      'wrong-place',
    )
    // just past the fret wire (towards the body) still counts, a third of a fret does not
    const w = fx(4) - fx(3)
    expect(checkFingers([tipAt(1, [fx(4) + 0.1 * w, y])], n)[0].verdict).toBe(
      'correct',
    )
    expect(checkFingers([tipAt(1, [fx(4) + 0.3 * w, y])], n)[0].verdict).toBe(
      'wrong-place',
    )
    const strict = { stringSlack: 0, fretSlack: 0, checkOpen: true }
    expect(
      checkFingers([tipAt(1, [x, y + 0.6 * gap])], n, strict)[0].verdict,
    ).toBe('wrong-place')
  })
  it('wants open strings free', () => {
    const open = [note(1, 0, 0)]
    expect(checkFingers([on(2, 3, 2)], open)[0].verdict).toBe('correct')
    const blocked = checkFingers([on(2, 1, 2)], open)[0]
    expect(blocked).toMatchObject({ verdict: 'wrong-place', occupiedBy: 2 })
    const lenient = { stringSlack: 0.2, fretSlack: 0.15, checkOpen: false }
    expect(checkFingers([on(2, 1, 2)], open, lenient)[0].verdict).toBe(
      'correct',
    )
  })
})

describe('FingerCheckSmoother', () => {
  const n = note(3, 5, 2)
  const raw = (v: Verdict): NoteCheck[] => [
    { note: n, verdict: v, at: null, occupiedBy: null, since: 0 },
  ]
  const run = (s: FingerCheckSmoother, seq: Verdict[], t0 = 0) =>
    seq.map((v, i) => s.update(raw(v), t0 + i * 33)[0].verdict)

  it('waits until four of five frames agree', () => {
    const s = new FingerCheckSmoother()
    expect(
      run(s, ['correct', 'correct', 'correct', 'correct', 'correct']),
    ).toEqual(['missing', 'missing', 'missing', 'correct', 'correct'])
  })
  it('does not flicker when the raw verdict alternates', () => {
    const s = new FingerCheckSmoother()
    run(s, ['correct', 'correct', 'correct', 'correct'])
    const out = run(
      s,
      Array.from({ length: 12 }, (_, i) => (i % 2 ? 'correct' : 'wrong-place')),
    )
    expect(new Set(out)).toEqual(new Set(['correct']))
  })
  it('switches after a clear change and keeps the time of the switch', () => {
    const s = new FingerCheckSmoother()
    run(s, ['correct', 'correct', 'correct', 'correct'])
    const out = run(
      s,
      [
        'wrong-place',
        'wrong-place',
        'wrong-place',
        'wrong-place',
        'wrong-place',
      ],
      1000,
    )
    expect(out).toEqual([
      'correct',
      'correct',
      'correct',
      'wrong-place',
      'wrong-place',
    ])
    expect(s.update(raw('wrong-place'), 2000)[0].since).toBe(1000 + 3 * 33)
  })
  it('forgets notes that are no longer expected', () => {
    const s = new FingerCheckSmoother()
    run(s, ['correct', 'correct', 'correct', 'correct'])
    s.update([], 500)
    expect(s.update(raw('correct'), 600)[0].verdict).toBe('missing')
    s.update(raw('correct'), 633)
    s.reset()
    expect(s.update(raw('correct'), 700)[0].verdict).toBe('missing')
  })
})
