// Streaming note check: finds plucks (spectral flux onsets), then about one analysis
// window later asks the matcher whether the expected pitches started there.
// Pure TypeScript with no browser APIs, so it runs the same in a worker and in tests.
import { MagnitudeSpectrum } from './fft'
import {
  Dictionary,
  judge,
  matchSpectrum,
  type JudgeOptions,
  type MatchOptions,
  type NoteJudgement,
} from './matcher'

export type Verdict = 'hit' | 'partial' | 'miss' | 'silence'

// a pitch that started at the onset; cents: measured offset from the tempered pitch
// (relative to the detector's A4), null when none of its harmonics are its own
export type HeardPitch = { midi: number; level: number; cents: number | null }

export type DetectorResult = {
  type: 'result'
  id: number
  verdict: Verdict
  onsetSample: number | null // null for silence
  decidedSample: number // stream position when the verdict was ready
  notes: NoteJudgement[] // the expected notes, heard or not
  extra: number[] // unexpected pitches that started at the onset
  heard: HeardPitch[] // strongest pitches that started at the onset
}

export type DetectorEvent =
  | DetectorResult
  | { type: 'onset'; sample: number; strength: number }
  // a pluck while nothing is expected: what was played
  | {
      type: 'heard'
      onsetSample: number
      decidedSample: number
      heard: HeardPitch[]
    }
  | { type: 'level'; sample: number; rmsDb: number; floorDb: number }

export type DetectorOptions = {
  sampleRate: number
  windowMs?: number // pitch analysis window after the onset
  gapMs?: number // skipped right after the onset (pick noise)
  minIntervalMs?: number // closer onsets merge into one
  secondLook?: boolean // re-check a non-hit half a window later (rolled chords)
  onsetDelta?: number // spectral flux above its running mean
  onsetMin?: number // absolute spectral flux floor
  gateDb?: number // a pluck must be this far above the noise floor
  a4?: number // reference pitch (default 440)
  match?: MatchOptions
  judge?: JudgeOptions
}

export type ExpectOptions = {
  id: number // tags results, e.g. the beat index
  deadlineMs?: number // report silence if nothing was played by then
  lookbackMs?: number // also judge plucks this long before the call (early notes)
}

type Onset = { sample: number; strength: number; judgedFor: Set<number> }

type Pending = {
  onset: Onset
  id: number | null // null: nothing expected, just report what was heard
  expected: number[]
  due: number
  stage: 1 | 2
  heardBefore?: boolean[]
}

const LOOKAHEAD = 2 // frames after a flux peak before it is accepted
const PEAK_PRE = 3 // frames before a peak it must dominate
const MEAN_FRAMES = 16 // running mean for the adaptive threshold

const nextPow2 = (x: number) => 2 ** Math.ceil(Math.log2(x))

export class NoteDetector {
  readonly sampleRate: number
  readonly hop: number
  readonly onsetFrame: number
  readonly pitchFrame: number
  private readonly o: Required<
    Pick<
      DetectorOptions,
      | 'gapMs'
      | 'minIntervalMs'
      | 'secondLook'
      | 'onsetDelta'
      | 'onsetMin'
      | 'gateDb'
    >
  > &
    DetectorOptions
  private dict: Dictionary
  private readonly onsetSpec: MagnitudeSpectrum
  private readonly pitchSpec: MagnitudeSpectrum
  private readonly ring: Float32Array
  private readonly ringMask: number
  private total = 0 // samples received
  private nextFrameEnd: number
  private readonly frameBuf: Float64Array
  private readonly onsetMag: Float64Array
  private readonly floor: Float64Array
  private floorReady = false
  private readonly logs: Float64Array[] // last frames of log spectra
  private readonly flux: number[] = []
  private readonly energy: number[] = []
  private readonly floorEnergy: number[] = []
  private fluxFrame0 = 0 // frame index of flux[0]
  private frameIndex = 0
  private lastOnset = -Infinity
  private readonly onsets: Onset[] = []
  private pending: Pending[] = []
  private expected: number[] | null = null
  private expectId = -1
  private deadline: number | null = null
  private judgedCurrent = false
  private lastLevel = 0
  private readonly kOnLo: number
  private readonly kOnHi: number

  constructor(options: DetectorOptions) {
    this.o = {
      gapMs: 10,
      minIntervalMs: 60,
      secondLook: true,
      onsetDelta: 0.06, // a soft thumb pluck on nylon barely rises over a ringing string
      onsetMin: 0.12,
      gateDb: 8,
      ...options,
    }
    const fs = options.sampleRate
    this.sampleRate = fs
    this.hop = nextPow2(fs * 0.005)
    this.onsetFrame = nextPow2(fs * 0.02)
    this.pitchFrame = nextPow2(fs * ((options.windowMs ?? 85) / 1000) * 0.98)
    this.dict = new Dictionary({
      sampleRate: fs,
      frame: this.pitchFrame,
      fftSize: this.pitchFrame * 2,
      a4: options.a4,
    })
    this.onsetSpec = new MagnitudeSpectrum(this.onsetFrame)
    this.pitchSpec = new MagnitudeSpectrum(this.pitchFrame, this.pitchFrame * 2)
    const ringLen = nextPow2(fs * 2)
    this.ring = new Float32Array(ringLen)
    this.ringMask = ringLen - 1
    this.nextFrameEnd = this.onsetFrame
    this.frameBuf = new Float64Array(this.pitchFrame)
    this.onsetMag = new Float64Array(this.onsetFrame / 2 + 1)
    const hz = fs / this.onsetFrame
    this.kOnLo = Math.max(1, Math.floor(60 / hz))
    this.kOnHi = Math.min(this.onsetFrame / 2, Math.ceil(10000 / hz))
    this.floor = new Float64Array(this.onsetFrame / 2 + 1)
    this.logs = [0, 1, 2].map(() => new Float64Array(this.onsetFrame / 2 + 1))
  }

  get position(): number {
    return this.total
  }

  // Reference pitch of the templates: 440 * 2^(cents/1200) for a guitar tuned off A440
  setA4(a4: number): void {
    if (Math.abs(a4 - this.dict.a4) < 1e-6) return
    this.dict = new Dictionary({
      sampleRate: this.sampleRate,
      frame: this.pitchFrame,
      fftSize: this.pitchFrame * 2,
      a4,
    })
  }

  // What to listen for next; an empty list means "nothing expected"
  setExpected(midis: readonly number[], opts: ExpectOptions): void {
    this.expected = midis.length ? [...midis] : null
    this.expectId = opts.id
    this.judgedCurrent = false
    this.deadline =
      opts.deadlineMs !== undefined && this.expected
        ? this.total + Math.round((opts.deadlineMs / 1000) * this.sampleRate)
        : null
    const back = Math.round(((opts.lookbackMs ?? 0) / 1000) * this.sampleRate)
    if (back > 0 && this.expected)
      for (const on of this.onsets)
        if (on.sample >= this.total - back && !on.judgedFor.has(opts.id))
          this.schedule(on)
  }

  clearExpected(): void {
    this.expected = null
    this.deadline = null
    this.pending = []
  }

  process(chunk: Float32Array): DetectorEvent[] {
    const events: DetectorEvent[] = []
    for (let i = 0; i < chunk.length; i++)
      this.ring[(this.total + i) & this.ringMask] = chunk[i]
    this.total += chunk.length
    while (this.nextFrameEnd <= this.total) {
      this.onsetStep(this.nextFrameEnd, events)
      this.nextFrameEnd += this.hop
    }
    this.runPending(events)
    if (
      this.deadline !== null &&
      this.total >= this.deadline &&
      !this.judgedCurrent &&
      !this.pending.some((p) => p.id === this.expectId)
    ) {
      events.push({
        type: 'result',
        id: this.expectId,
        verdict: 'silence',
        onsetSample: null,
        decidedSample: this.total,
        notes: (this.expected ?? []).map((midi) => ({
          midi,
          heard: false,
          level: 0,
        })),
        extra: [],
        heard: [],
      })
      this.deadline = null
    }
    return events
  }

  private read(start: number, len: number, out: Float64Array): Float64Array {
    for (let i = 0; i < len; i++)
      out[i] = this.ring[(start + i) & this.ringMask]
    return out
  }

  private onsetStep(end: number, events: DetectorEvent[]): void {
    const N = this.onsetFrame
    const frame = this.read(end - N, N, this.frameBuf)
    const mag = this.onsetSpec.compute(frame, this.onsetMag)
    const { kOnLo, kOnHi, floor } = this
    let e = 0
    let fe = 0
    // per-bin noise floor: follows drops at once, rises about 3 dB a second
    if (!this.floorReady) {
      for (let k = 0; k < floor.length; k++) floor[k] = Math.max(mag[k], 1e-7)
      this.floorReady = true
    }
    for (let k = 0; k < floor.length; k++)
      floor[k] = Math.max(
        1e-7,
        Math.min(mag[k] > 0 ? mag[k] : 1e-7, floor[k] * 1.002),
      )
    const log = this.logs[this.frameIndex % 3]
    for (let k = kOnLo; k <= kOnHi; k++) {
      log[k] = Math.log1p(mag[k] / (4 * floor[k]))
      e += mag[k] * mag[k]
      fe += floor[k] * floor[k]
    }
    // SuperFlux-style: rise against the max of neighbouring bins two frames back
    let flux = 0
    if (this.frameIndex >= 2) {
      const prev = this.logs[(this.frameIndex - 2) % 3]
      for (let k = kOnLo; k <= kOnHi; k++) {
        const ref = Math.max(prev[k - 1] ?? 0, prev[k], prev[k + 1] ?? 0)
        const d = log[k] - ref
        if (d > 0) flux += d
      }
      flux /= kOnHi - kOnLo + 1
    }
    this.flux.push(flux)
    this.energy.push(e)
    this.floorEnergy.push(fe)
    this.frameIndex++
    this.pickPeak(events)
    if (end - this.lastLevel >= this.sampleRate * 0.05) {
      this.lastLevel = end
      const db = (x: number) => 10 * Math.log10(x / (kOnHi - kOnLo + 1) + 1e-20)
      events.push({ type: 'level', sample: end, rmsDb: db(e), floorDb: db(fe) })
    }
    // keep a short history
    const keep = MEAN_FRAMES + PEAK_PRE + LOOKAHEAD + 4
    if (this.flux.length > keep * 4) {
      const cut = this.flux.length - keep
      this.flux.splice(0, cut)
      this.energy.splice(0, cut)
      this.floorEnergy.splice(0, cut)
      this.fluxFrame0 += cut
    }
  }

  private pickPeak(events: DetectorEvent[]): void {
    const n = this.flux.length - 1 - LOOKAHEAD // candidate, in local indices
    if (n < PEAK_PRE + 2) return
    const f = this.flux
    const v = f[n]
    for (let i = n - PEAK_PRE; i <= n + LOOKAHEAD; i++)
      if (i !== n && f[i] > v) return
    if (f[n - 1] === v) return // plateau: the first frame already fired
    let mean = 0
    let cnt = 0
    for (let i = Math.max(0, n - MEAN_FRAMES); i <= n + LOOKAHEAD; i++) {
      mean += f[i]
      cnt++
    }
    mean /= cnt
    if (v < this.o.onsetMin || v < mean + this.o.onsetDelta) return
    // loud enough above the noise floor, right after the peak
    const after = Math.max(
      this.energy[n],
      this.energy[n + 1],
      this.energy[n + 2],
    )
    if (after < this.floorEnergy[n] * 10 ** (this.o.gateDb / 10)) return
    const frameEnd = this.onsetFrame + (this.fluxFrame0 + n) * this.hop
    // attack sits a little before the middle of the frame where the flux peaks
    const sample = frameEnd - Math.round(this.onsetFrame * 0.6)
    if (
      sample - this.lastOnset <
      (this.o.minIntervalMs / 1000) * this.sampleRate
    )
      return
    this.lastOnset = sample
    const onset: Onset = { sample, strength: v, judgedFor: new Set() }
    this.onsets.push(onset)
    while (this.onsets.length > 32) this.onsets.shift()
    events.push({ type: 'onset', sample, strength: v })
    this.schedule(onset)
  }

  private schedule(onset: Onset): void {
    const gap = Math.round((this.o.gapMs / 1000) * this.sampleRate)
    const id = this.expected ? this.expectId : null
    if (id !== null) onset.judgedFor.add(id)
    this.pending.push({
      onset,
      id,
      expected: this.expected ?? [],
      due: onset.sample + gap + this.pitchFrame,
      stage: 1,
    })
  }

  private runPending(events: DetectorEvent[]): void {
    const ready = this.pending.filter((p) => p.due <= this.total)
    if (!ready.length) return
    this.pending = this.pending.filter((p) => p.due > this.total)
    for (const p of ready) this.evaluate(p, events)
  }

  private evaluate(p: Pending, events: DetectorEvent[]): void {
    const N = this.pitchFrame
    const gap = Math.round((this.o.gapMs / 1000) * this.sampleRate)
    const guard = Math.round(0.015 * this.sampleRate)
    const postStart = p.due - N
    const post = this.pitchSpec.compute(
      this.read(postStart, N, this.frameBuf),
      new Float64Array(this.pitchSpec.bins),
    )
    const preStart = p.onset.sample - guard - N
    const pre =
      preStart >= 0 && preStart >= this.total - this.ring.length
        ? this.pitchSpec.compute(
            this.read(preStart, N, this.frameBuf),
            new Float64Array(this.pitchSpec.bins),
          )
        : null
    const m = matchSpectrum(this.dict, post, pre, p.expected, this.o.match)
    const j = judge(m, p.expected, this.o.judge)
    const heard = m.activity
      .filter((a) => a.level >= 0.1 && (a.support === null || a.support >= 0.4))
      .sort((a, b) => b.level - a.level)
      .slice(0, 8)
      .map((a) => ({ midi: a.midi, level: a.level, cents: a.cents }))
    if (!j.pitched) return // a knock or a click, not a note
    if (p.id === null) {
      if (!heard.length) return
      events.push({
        type: 'heard',
        onsetSample: p.onset.sample,
        decidedSample: this.total,
        heard,
      })
      return
    }
    const notes = j.notes.map((n, i) => ({
      ...n,
      heard: n.heard || (p.heardBefore?.[i] ?? false),
    }))
    const count = notes.filter((n) => n.heard).length
    const verdict: Verdict =
      count === notes.length ? 'hit' : count > 0 ? 'partial' : 'miss'
    if (verdict !== 'hit' && p.stage === 1 && this.o.secondLook) {
      this.pending.push({
        ...p,
        stage: 2,
        due: p.onset.sample + gap + N + (N >> 1),
        heardBefore: notes.map((n) => n.heard),
      })
      return
    }
    if (p.id === this.expectId) this.judgedCurrent = true
    events.push({
      type: 'result',
      id: p.id,
      verdict,
      onsetSample: p.onset.sample,
      decidedSample: this.total,
      notes,
      extra: j.extra,
      heard,
    })
  }
}
