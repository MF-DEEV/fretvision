import { describe, expect, it } from 'vitest'
import {
  NoteDetector,
  type DetectorEvent,
  type DetectorResult,
} from '../detector'
import { midiOf, STANDARD_TUNING } from '../pitch'
import { fretted, renderScene, type SceneEvent } from '../synth'
import { a4Of, shiftedTuning } from '../tuning'
import { makeTrial, runTrial, summarize } from './benchmark'

const FS = 48000
const ONSET = 0.6
type Shape = { string: number; fret: number }[]
const shape = (s: string): Shape =>
  s
    .split(' ')
    .map((t) => t.split('.').map(Number))
    .map(([string, fret]) => ({ string, fret }))

const EM = shape('6.0 5.2 4.2 3.0 2.0 1.0')
const C = shape('5.3 4.2 3.0 2.1 1.0')

function listen(
  events: SceneEvent[],
  expected: number[],
  opts: {
    duration?: number
    seed?: number
    noiseDb?: number
    a4?: number
  } = {},
): { results: DetectorResult[]; all: DetectorEvent[] } {
  const audio = renderScene(events, {
    sampleRate: FS,
    duration: opts.duration ?? 1.4,
    seed: opts.seed ?? 3,
    noiseDb: opts.noiseDb ?? -66,
  })
  const det = new NoteDetector({ sampleRate: FS, a4: opts.a4 })
  det.setExpected(expected, { id: 7, deadlineMs: 1000 })
  const all: DetectorEvent[] = []
  for (let i = 0; i < audio.length; i += 256)
    all.push(...det.process(audio.subarray(i, i + 256)))
  return {
    results: all.filter((e): e is DetectorResult => e.type === 'result'),
    all,
  }
}

const play = (s: Shape, amp = 0.12, rollMs = 0): SceneEvent[] =>
  s.length ? [{ time: ONSET, notes: fretted(s, amp), rollMs }] : []
const midis = (s: Shape) => s.map((n) => midiOf(n))

describe('NoteDetector verdicts', () => {
  it('hears a single note right after the pluck', () => {
    const { results } = listen(play(shape('1.7')), [71])
    expect(results).toHaveLength(1)
    const r = results[0]
    expect(r.verdict).toBe('hit')
    expect(r.id).toBe(7)
    // onset within 10 ms, decision about one 85 ms window after it
    expect(Math.abs(r.onsetSample! / FS - ONSET)).toBeLessThan(0.01)
    const latency = r.decidedSample / FS - ONSET
    expect(latency).toBeGreaterThan(0.08)
    expect(latency).toBeLessThan(0.12)
  })

  it('confirms a full six-string chord, also rolled', () => {
    expect(listen(play(EM), midis(EM)).results[0].verdict).toBe('hit')
    expect(listen(play(EM, 0.12, 30), midis(EM)).results[0].verdict).toBe('hit')
    expect(listen(play(C), midis(C)).results[0].verdict).toBe('hit')
  })

  it('says partial and names the notes heard when only part of the chord sounds', () => {
    const r = listen(play(C), midis(EM)).results[0]
    expect(r.verdict).toBe('partial')
    const heard = r.notes.filter((n) => n.heard).map((n) => n.midi)
    expect(heard).toContain(52) // E3
    expect(heard).toContain(55) // G3
    expect(heard).not.toContain(40) // E2 was not played
    expect(heard).not.toContain(47) // B2 was not played
  })

  it('rejects the neighbouring semitone', () => {
    for (const [played, want] of [
      ['6.1', 40], // F2 for E2
      ['1.8', 71], // C5 for B4
      ['3.4', 58], // B3 for A#3
      ['5.2', 46], // B2 for A#2
    ] as const) {
      const r = listen(play(shape(played)), [want]).results[0]
      expect(r.verdict, `${played} vs ${want}`).toBe('miss')
      expect(r.extra).toContain(midiOf(shape(played)[0]))
    }
  })

  it('rejects the wrong octave, above and below', () => {
    // E3 played, E2 expected; E2 played, E3 expected; B3 played, B4 expected
    expect(listen(play(shape('4.2')), [40]).results[0].verdict).toBe('miss')
    expect(listen(play(shape('6.0')), [52]).results[0].verdict).toBe('miss')
    expect(listen(play(shape('2.0')), [71]).results[0].verdict).toBe('miss')
  })

  it('reports silence when nothing is played before the deadline', () => {
    const { results } = listen([], midis(C))
    expect(results).toHaveLength(1)
    expect(results[0].verdict).toBe('silence')
    expect(results[0].onsetSample).toBeNull()
  })

  it('does not count notes still ringing from the beat before', () => {
    // C chord rings from 0.2 s; at the beat only the high E is plucked again
    const events: SceneEvent[] = [
      { time: 0.2, notes: fretted(C, 0.12) },
      { time: 0.9, notes: fretted(shape('1.0'), 0.12) },
    ]
    const audio = renderScene(events, {
      sampleRate: FS,
      duration: 1.6,
      seed: 4,
    })
    const det = new NoteDetector({ sampleRate: FS })
    const out: DetectorResult[] = []
    for (let i = 0; i < audio.length; i += 256) {
      if (i === Math.round((0.7 * FS) / 256) * 256)
        det.setExpected(midis(C), { id: 2 })
      for (const e of det.process(audio.subarray(i, i + 256)))
        if (e.type === 'result') out.push(e)
    }
    expect(out).toHaveLength(1)
    expect(out[0].verdict).toBe('partial')
    expect(out[0].notes.find((n) => n.midi === 48)?.heard).toBe(false) // C3 only rings
  })

  it('works at any level from soft to loud and over noise', () => {
    for (const [amp, noiseDb] of [
      [0.02, -75],
      [0.05, -60],
      [0.3, -50],
    ] as const) {
      const r = listen(play(shape('3.2'), amp), [57], { noiseDb }).results[0]
      expect(r?.verdict, `amp ${amp} noise ${noiseDb}`).toBe('hit')
    }
  })

  it('judges an early pluck for the next beat with lookback', () => {
    const audio = renderScene(play(shape('2.1')), {
      sampleRate: FS,
      duration: 1.2,
      seed: 2,
    })
    const det = new NoteDetector({ sampleRate: FS })
    det.setExpected([59], { id: 1 })
    const out: DetectorResult[] = []
    for (let i = 0; i < audio.length; i += 256) {
      // the next beat (C4) starts 60 ms after the pluck
      if (i === Math.round(((ONSET + 0.06) * FS) / 256) * 256)
        det.setExpected([60], { id: 2, lookbackMs: 100 })
      for (const e of det.process(audio.subarray(i, i + 256)))
        if (e.type === 'result') out.push(e)
    }
    expect(out.find((r) => r.id === 2)?.verdict).toBe('hit')
  })

  it('listens on a guitar tuned away from A440 once told the tuning', () => {
    // every string 4 semitones and 30 cents sharp
    const tuning = shiftedTuning(4, 30)
    const notes = shape('4.2 3.2 2.1')
    const want = notes.map((n) => midiOf(n, tuning.open))
    const events: SceneEvent[] = [
      {
        time: ONSET,
        notes: notes.map((n) => ({
          string: n.string,
          midi: STANDARD_TUNING[n.string - 1] + n.fret + 4,
          amplitude: 0.12,
          params: { detuneCents: 30 },
        })),
      },
    ]
    expect(listen(events, want, { a4: a4Of(tuning) }).results[0].verdict).toBe(
      'hit',
    )
  })

  it('hears a low string tuned down (D#2 in Eb tuning)', () => {
    const events: SceneEvent[] = [
      { time: ONSET, notes: [{ string: 6, midi: 39, amplitude: 0.12 }] },
    ]
    const want = midiOf({ string: 6, fret: 0 }, shiftedTuning(-1).open)
    expect(want).toBe(39)
    expect(listen(events, [want]).results[0].verdict).toBe('hit')
    expect(listen(events, [40]).results[0].verdict).toBe('miss')
  })

  it('reports the measured pitch in cents', () => {
    const events: SceneEvent[] = [
      {
        time: ONSET,
        notes: [
          { string: 3, midi: 55, amplitude: 0.12, params: { detuneCents: 20 } },
        ],
      },
    ]
    const audio = renderScene(events, {
      sampleRate: FS,
      duration: 1.2,
      seed: 8,
    })
    const det = new NoteDetector({ sampleRate: FS })
    const heard = []
    for (let i = 0; i < audio.length; i += 256)
      for (const e of det.process(audio.subarray(i, i + 256)))
        if (e.type === 'heard') heard.push(e)
    expect(heard).toHaveLength(1)
    expect(heard[0].heard[0].midi).toBe(55)
    expect(heard[0].heard[0].cents).toBeGreaterThan(10)
    expect(heard[0].heard[0].cents).toBeLessThan(30)
  })
})

describe('synthetic benchmark', () => {
  it('keeps precision and recall on random notes and chords', () => {
    const results = Array.from({ length: 160 }, (_, i) =>
      runTrial(makeTrial(50001 + i)),
    )
    const s = summarize(results)
    // full numbers: bun run bench:audio
    expect(s.notePrecision).toBeGreaterThan(0.94)
    expect(s.noteRecall).toBeGreaterThan(0.88)
    expect(s.hitPrecision).toBeGreaterThan(0.88)
    expect(s.hitRecall).toBeGreaterThan(0.82)
    expect(s.hitLatencyMs.p50).toBeLessThan(120)
  }, 240_000)
})
