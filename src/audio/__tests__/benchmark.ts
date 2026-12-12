// Synthetic benchmark: random notes and chords played right, a semitone off, an octave
// off, with a note missing, entirely wrong, or not at all, over ringing strings, at
// different levels, noise, small-mic low cut, rolled chords and detuning
import { NoteDetector, type DetectorOptions, type Verdict } from '../detector'
import { STANDARD_TUNING } from '../pitch'
import {
  mulberry32,
  renderScene,
  type Rng,
  type SceneEvent,
  type SceneNote,
} from '../synth'

export type Shape = { string: number; fret: number }[]

export type Variant =
  'correct' | 'semitone' | 'octave' | 'missing' | 'wrong' | 'silence'

export type Trial = {
  seed: number
  sampleRate: number
  expected: Shape
  played: Shape
  variant: Variant
  onsetS: number
  duration: number
  // per expected note: was exactly that pitch played
  truth: boolean[]
  render: () => Float32Array
}

const CHORDS: Record<string, (number | null)[]> = {
  // frets for strings 6..1 (low E first), null = not played
  E: [0, 2, 2, 1, 0, 0],
  Em: [0, 2, 2, 0, 0, 0],
  A: [null, 0, 2, 2, 2, 0],
  Am: [null, 0, 2, 2, 1, 0],
  D: [null, null, 0, 2, 3, 2],
  Dm: [null, null, 0, 2, 3, 1],
  C: [null, 3, 2, 0, 1, 0],
  G: [3, 2, 0, 0, 0, 3],
  F: [1, 3, 3, 2, 1, 1],
  B7: [null, 2, 1, 2, 0, 2],
  E7: [0, 2, 0, 1, 0, 0],
  A7: [null, 0, 2, 0, 2, 0],
  Bm: [null, 2, 4, 4, 3, 2],
  Fmaj7: [null, null, 3, 2, 1, 0],
  Cadd9: [null, 3, 2, 0, 3, 0],
}

const chordShape = (frets: (number | null)[]): Shape =>
  frets
    .map((f, i) => (f === null ? null : { string: 6 - i, fret: f }))
    .filter((n): n is { string: number; fret: number } => n !== null)

const midiOfNote = (n: { string: number; fret: number }) =>
  STANDARD_TUNING[n.string - 1] + n.fret

const pick = <T>(rng: Rng, xs: readonly T[]): T =>
  xs[Math.floor(rng() * xs.length)]
const range = (rng: Rng, lo: number, hi: number) => lo + (hi - lo) * rng()
const int = (rng: Rng, lo: number, hi: number) =>
  Math.floor(range(rng, lo, hi + 1))

function randomShape(rng: Rng): Shape {
  const r = rng()
  if (r < 0.4) return [{ string: int(rng, 1, 6), fret: int(rng, 0, 12) }]
  if (r < 0.65) {
    // two or three strings inside a hand span
    const count = int(rng, 2, 3)
    const base = int(rng, 0, 9)
    const strings = [1, 2, 3, 4, 5, 6].sort(() => rng() - 0.5).slice(0, count)
    return strings
      .map((s) => ({
        string: s,
        fret: rng() < 0.25 ? 0 : base + int(rng, 0, 3),
      }))
      .sort((a, b) => a.string - b.string)
  }
  const name = pick(rng, Object.keys(CHORDS))
  return chordShape(CHORDS[name]).sort((a, b) => a.string - b.string)
}

// a fretting on any string that gives this pitch (frets 0..15), if one exists
function fretFor(
  midi: number,
  preferString: number,
  rng: Rng,
): { string: number; fret: number } | null {
  const options = [1, 2, 3, 4, 5, 6]
    .map((s) => ({ string: s, fret: midi - STANDARD_TUNING[s - 1] }))
    .filter((n) => n.fret >= 0 && n.fret <= 15)
  if (!options.length) return null
  return options.find((o) => o.string === preferString) ?? pick(rng, options)
}

export type TrialOptions = {
  sampleRate?: number
  mix?: Partial<Record<Variant, number>>
}

const DEFAULT_MIX: Record<Variant, number> = {
  correct: 0.5,
  semitone: 0.13,
  octave: 0.1,
  missing: 0.12,
  wrong: 0.1,
  silence: 0.05,
}

export function makeTrial(seed: number, o: TrialOptions = {}): Trial {
  const rng = mulberry32(seed * 7919 + 13)
  const sampleRate = o.sampleRate ?? (rng() < 0.7 ? 48000 : 44100)
  const expected = randomShape(rng)
  const mix = { ...DEFAULT_MIX, ...o.mix }
  let variant: Variant = 'correct'
  let r = rng() * Object.values(mix).reduce((a, b) => a + b, 0)
  for (const [k, w] of Object.entries(mix) as [Variant, number][]) {
    if (r < w) {
      variant = k
      break
    }
    r -= w
  }
  let played: Shape = expected.map((n) => ({ ...n }))
  const victim = int(rng, 0, expected.length - 1)
  if (variant === 'semitone' || variant === 'octave') {
    const n = expected[victim]
    const dir = rng() < 0.5 ? -1 : 1
    const target = midiOfNote(n) + dir * (variant === 'semitone' ? 1 : 12)
    const others = expected.filter((_, i) => i !== victim).map(midiOfNote)
    const repl =
      target >= 40 && !others.includes(target)
        ? fretFor(target, n.string, rng)
        : null
    if (!repl) variant = 'missing'
    else {
      played = played.filter((_, i) => i !== victim)
      // a string plays one note at a time
      played = played.filter((q) => q.string !== repl.string)
      played.push(repl)
    }
  }
  if (variant === 'missing') {
    if (expected.length === 1) variant = 'silence'
    else played = played.filter((_, i) => i !== victim)
  }
  if (variant === 'wrong') {
    const exp = new Set(expected.map(midiOfNote))
    let tries = 0
    do played = randomShape(rng)
    while (tries++ < 20 && played.some((n) => exp.has(midiOfNote(n))))
    if (played.some((n) => exp.has(midiOfNote(n)))) variant = 'correct'
    if (variant === 'correct') played = expected.map((n) => ({ ...n }))
  }
  if (variant === 'silence') played = []
  const playedMidi = new Set(played.map(midiOfNote))
  const truth = expected.map((n) => playedMidi.has(midiOfNote(n)))

  // what rings before: a previous chord or note 0.35-0.9 s earlier (before the beat
  // starts), or nothing; the new pluck is -12..+6 dB against it
  const onsetS = range(rng, 0.9, 1.3)
  const events: SceneEvent[] = []
  let amp = 10 ** (range(rng, -26, -8) / 20)
  if (rng() < 0.65) {
    const prev = randomShape(rng)
    const prevAmp = 10 ** (range(rng, -26, -8) / 20)
    events.push({
      time: onsetS - range(rng, 0.35, 0.9),
      notes: toScene(prev, rng, prevAmp / Math.sqrt(prev.length)),
    })
    amp = Math.min(10 ** (-8 / 20), Math.max(amp, prevAmp * 10 ** (-12 / 20)))
    amp = Math.min(amp, prevAmp * 2)
  }
  amp /= Math.sqrt(Math.max(1, played.length))
  if (played.length)
    events.push({
      time: onsetS,
      notes: toScene(played, rng, amp),
      rollMs: played.length > 2 && rng() < 0.5 ? range(rng, 5, 35) : 0,
    })
  const tuneCents = range(rng, -8, 8)
  const noiseDb = range(rng, -78, -48)
  const micLowCut = pick(rng, [0, 0, 80, 150])
  const renderSeed = int(rng, 1, 1e9)
  const duration = onsetS + 0.6
  return {
    seed,
    sampleRate,
    expected,
    played,
    variant,
    onsetS,
    duration,
    truth,
    render: () =>
      renderScene(
        events.map((e) => ({
          ...e,
          notes: e.notes.map((n) => ({
            ...n,
            params: {
              ...n.params,
              detuneCents: (n.params?.detuneCents ?? 0) + tuneCents,
            },
          })),
        })),
        { sampleRate, duration, seed: renderSeed, noiseDb, micLowCut },
      ),
  }
}

function toScene(
  shape: Shape,
  rng: Rng,
  amp = 10 ** (range(rng, -26, -6) / 20),
): SceneNote[] {
  return shape.map((n) => ({
    string: n.string,
    midi: midiOfNote(n),
    amplitude: amp * range(rng, 0.6, 1.2),
    params: { detuneCents: range(rng, -5, 5) },
  }))
}

export type TrialResult = {
  trial: Trial
  verdict: Verdict
  heard: boolean[] // per expected note
  covered: boolean[]
  latencyMs: number | null // decision time after the true onset
  onsetErrorMs: number | null
}

export function runTrial(
  trial: Trial,
  opts: Partial<DetectorOptions> = {},
): TrialResult {
  const audio = trial.render()
  const fs = trial.sampleRate
  const det = new NoteDetector({ sampleRate: fs, ...opts })
  const expected = trial.expected.map(midiOfNote)
  let armed = false
  let result: TrialResult | null = null
  const block = 128 * 4
  for (let i = 0; i < audio.length && !result; i += block) {
    // expectation set 0.25 s before the onset, like a beat that has just started
    if (!armed && i >= (trial.onsetS - 0.25) * fs) {
      det.setExpected(expected, { id: 1, deadlineMs: 750 })
      armed = true
    }
    for (const e of det.process(
      audio.subarray(i, Math.min(audio.length, i + block)),
    )) {
      if (e.type !== 'result' || e.id !== 1) continue
      result = {
        trial,
        verdict: e.verdict,
        heard: e.notes.map((n) => n.heard),
        covered: e.notes.map((n) => !!n.covered),
        latencyMs:
          e.onsetSample === null
            ? null
            : ((e.decidedSample - trial.onsetS * fs) / fs) * 1000,
        onsetErrorMs:
          e.onsetSample === null
            ? null
            : ((e.onsetSample - trial.onsetS * fs) / fs) * 1000,
      }
      break
    }
  }
  return (
    result ?? {
      trial,
      verdict: 'silence',
      heard: expected.map(() => false),
      covered: expected.map(() => false),
      latencyMs: null,
      onsetErrorMs: null,
    }
  )
}

export type Summary = {
  trials: number
  notePrecision: number
  noteRecall: number
  hitPrecision: number // of 'hit' verdicts, share that were played right
  hitRecall: number // of right plays, share judged 'hit'
  rejection: Record<Variant, number> // per flawed variant, share not judged 'hit'
  rejectionAll: number // all flawed plays, share not judged 'hit'
  verdictAccuracy: number // verdict matches truth exactly (hit/partial/miss/silence)
  latencyMs: { p50: number; p90: number; max: number }
  hitLatencyMs: { p50: number; p90: number; max: number }
  coveredShare: number
}

const pct = (xs: number[], q: number) => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}

export function trueVerdict(t: Trial): Verdict {
  if (!t.played.length) return 'silence'
  const n = t.truth.filter(Boolean).length
  return n === t.truth.length ? 'hit' : n > 0 ? 'partial' : 'miss'
}

export function summarize(results: TrialResult[]): Summary {
  let tp = 0
  let fp = 0
  let fn = 0
  let hits = 0
  let hitsRight = 0
  let right = 0
  let rightHit = 0
  let exact = 0
  let covered = 0
  let notes = 0
  const rej: Record<string, [number, number]> = {}
  const lat: number[] = []
  const hitLat: number[] = []
  for (const r of results) {
    r.trial.truth.forEach((t, i) => {
      notes++
      if (r.covered[i]) covered++
      if (t && r.heard[i]) tp++
      else if (!t && r.heard[i]) fp++
      else if (t && !r.heard[i]) fn++
    })
    const isRight = r.trial.truth.every(Boolean) && r.trial.played.length > 0
    if (r.verdict === 'hit') {
      hits++
      if (isRight) hitsRight++
    }
    if (isRight) {
      right++
      if (r.verdict === 'hit') rightHit++
    } else {
      const v = r.trial.variant
      rej[v] ??= [0, 0]
      rej[v][1]++
      if (r.verdict !== 'hit') rej[v][0]++
    }
    if (r.verdict === trueVerdict(r.trial)) exact++
    if (r.latencyMs !== null) {
      lat.push(r.latencyMs)
      if (r.verdict === 'hit') hitLat.push(r.latencyMs)
    }
  }
  const flawed = Object.values(rej).reduce((a, [, b]) => a + b, 0)
  const flawedRej = Object.values(rej).reduce((a, [x]) => a + x, 0)
  const rejection = Object.fromEntries(
    Object.entries(rej).map(([k, [a, b]]) => [k, a / b]),
  ) as Record<Variant, number>
  return {
    trials: results.length,
    notePrecision: tp / Math.max(1, tp + fp),
    noteRecall: tp / Math.max(1, tp + fn),
    hitPrecision: hitsRight / Math.max(1, hits),
    hitRecall: rightHit / Math.max(1, right),
    rejection,
    rejectionAll: flawedRej / Math.max(1, flawed),
    verdictAccuracy: exact / Math.max(1, results.length),
    latencyMs: { p50: pct(lat, 0.5), p90: pct(lat, 0.9), max: pct(lat, 1) },
    hitLatencyMs: {
      p50: pct(hitLat, 0.5),
      p90: pct(hitLat, 0.9),
      max: pct(hitLat, 1),
    },
    coveredShare: covered / Math.max(1, notes),
  }
}
