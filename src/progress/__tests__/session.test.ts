import { describe, expect, it } from 'vitest'
import {
  type BeatVisit,
  SessionRecorder,
  summarize,
  visitResult,
} from '../session'

let nextId = 1
function v(p: Partial<BeatVisit> = {}): BeatVisit {
  return {
    id: nextId++,
    beat: 0,
    bar: 1,
    fretted: true,
    micLive: true,
    audio: null,
    fingers: null,
    ...p,
  }
}

describe('visitResult: what a visit counts as', () => {
  it('takes the microphone first', () => {
    expect(visitResult(v({ audio: 'right', fingers: 'wrong' }))).toBe('right')
    expect(visitResult(v({ audio: 'wrong', fingers: 'right' }))).toBe('wrong')
  })

  it('falls back to the fingers only for fretted beats', () => {
    expect(visitResult(v({ fingers: 'right' }))).toBe('right')
    expect(visitResult(v({ fingers: 'wrong' }))).toBe('wrong')
    expect(visitResult(v({ fretted: false, fingers: 'right' }))).toBeNull()
  })

  it('judges nothing while the microphone is off', () => {
    expect(visitResult(v({ micLive: false, audio: 'right' }))).toBeNull()
    expect(visitResult(v({ micLive: false, fingers: 'right' }))).toBeNull()
  })

  it('leaves a beat without any verdict out', () => {
    expect(visitResult(v())).toBeNull()
  })
})

describe('summarize', () => {
  it('counts accuracy over judged visits only', () => {
    const s = summarize([
      v({ audio: 'right' }),
      v({ audio: 'wrong' }),
      v({ fingers: 'right' }),
      v(), // no verdict
      v({ micLive: false, audio: 'right' }), // mic off
    ])
    expect(s.visits).toBe(5)
    expect(s.listened).toBe(4)
    expect(s.judged).toBe(3)
    expect(s.right).toBe(2)
    expect(s.byMic).toBe(2)
    expect(s.byFingers).toBe(1)
    expect(s.accuracy).toBeCloseTo(2 / 3, 9)
  })

  it('has no accuracy when nothing was judged', () => {
    expect(summarize([]).accuracy).toBeNull()
    expect(summarize([v({ micLive: false, audio: 'right' })]).accuracy).toBe(
      null,
    )
  })

  it('finds the longest run of right visits, skipping unjudged ones', () => {
    const s = summarize([
      v({ audio: 'right' }),
      v({ audio: 'right' }),
      v(), // skipped, does not break the run
      v({ audio: 'right' }),
      v({ audio: 'wrong' }),
      v({ audio: 'right' }),
      v({ audio: 'right' }),
    ])
    expect(s.streak).toBe(3)
  })

  it('ranks the hardest bars by misses, then share of misses, then order', () => {
    const s = summarize([
      ...[1, 2, 3].map(() => v({ bar: 4, audio: 'wrong' })),
      v({ bar: 4, audio: 'right' }),
      ...[1, 2].map(() => v({ bar: 7, audio: 'wrong' })), // 2 of 2
      ...[1, 2].map(() => v({ bar: 2, audio: 'wrong' })),
      v({ bar: 2, audio: 'right' }), // 2 of 3
      v({ bar: 9, audio: 'wrong' }),
      v({ bar: 1, audio: 'right' }), // no miss: never listed
    ])
    expect(s.hardest.map((b) => b.bar)).toEqual([4, 7, 2])
    expect(s.hardest[0]).toEqual({ bar: 4, misses: 3, judged: 4 })
  })
})

describe('SessionRecorder', () => {
  const base = { bar: 1, fretted: true, micLive: true }

  it('keeps only the first microphone verdict of a visit', () => {
    const r = new SessionRecorder()
    r.visit({ id: 10, beat: 0, ...base })
    r.audio(10, 'miss')
    r.audio(10, 'hit') // a second try in wait mode does not change it
    expect(r.visits[0].audio).toBe('wrong')
    r.visit({ id: 11, beat: 1, ...base })
    r.audio(11, 'silence') // no verdict
    r.audio(11, 'hit')
    expect(r.visits[1].audio).toBe('right')
  })

  it('takes a late verdict for a visit that already ended', () => {
    const r = new SessionRecorder()
    r.visit({ id: 1, beat: 0, ...base })
    r.visit({ id: 2, beat: 1, ...base })
    r.audio(1, 'hit')
    expect(r.visits[0].audio).toBe('right')
    expect(r.visits[1].audio).toBeNull()
  })

  it('ignores verdicts for unknown visits', () => {
    const r = new SessionRecorder()
    r.audio(99, 'hit')
    expect(r.visits).toHaveLength(0)
  })

  it('does not count the same visit twice (pause and play on one beat)', () => {
    const r = new SessionRecorder()
    r.visit({ id: 5, beat: 3, ...base })
    r.close()
    r.visit({ id: 5, beat: 3, ...base })
    expect(r.visits).toHaveLength(1)
  })

  it('turns finger looks into a verdict: right once ready, else wrong if seen', () => {
    const r = new SessionRecorder()
    r.visit({ id: 1, beat: 0, ...base })
    r.fingers(false, false)
    expect(r.visits[0].fingers).toBeNull()
    r.fingers(false, true)
    expect(r.visits[0].fingers).toBe('wrong')
    r.fingers(true, true)
    expect(r.visits[0].fingers).toBe('right')
    r.fingers(false, true) // stays right
    expect(r.visits[0].fingers).toBe('right')
    r.close()
    r.fingers(false, true) // nothing open
    r.visit({ id: 2, beat: 1, ...base, fretted: false })
    r.fingers(true, true) // open strings only: fingers cannot judge
    expect(r.visits[1].fingers).toBeNull()
  })

  it('counts a loop pass only when it played every beat of the loop', () => {
    const r = new SessionRecorder()
    const loop = [4, 5, 6]
    // started in the middle: the first pass is not full
    r.visit({ id: 1, beat: 5, ...base })
    r.visit({ id: 2, beat: 6, ...base })
    r.wrap(loop)
    expect(r.fullPasses).toBe(0)
    r.visit({ id: 3, beat: 4, ...base })
    r.visit({ id: 4, beat: 5, ...base })
    r.visit({ id: 5, beat: 6, ...base })
    r.wrap(loop)
    expect(r.fullPasses).toBe(1)
    r.visit({ id: 6, beat: 4, ...base })
    r.breakPass() // a jump inside the pass
    r.visit({ id: 7, beat: 5, ...base })
    r.visit({ id: 8, beat: 6, ...base })
    r.wrap(loop)
    expect(r.fullPasses).toBe(1)
  })

  it('adds only real playing time and resets to empty', () => {
    const r = new SessionRecorder()
    expect(r.empty).toBe(true)
    r.addTime(16.7)
    r.addTime(-5)
    r.addTime(Number.NaN)
    expect(r.playMs).toBeCloseTo(16.7, 9)
    r.visit({ id: 1, beat: 0, ...base })
    r.reset()
    expect(r.empty).toBe(true)
    expect(r.visits).toHaveLength(0)
    expect(r.fullPasses).toBe(0)
  })
})
