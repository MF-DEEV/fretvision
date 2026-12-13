// Which pitches started at an onset: the spectrum of what is new after the onset
// (post minus the ringing before it) is explained as a non-negative mix of harmonic
// templates for every guitar pitch. The expected pitches get a cheaper sparsity
// penalty, so ambiguous energy goes to them, but a clear neighbour semitone or a
// wrong octave still wins on its own harmonics.
import { MIDI_MAX, MIDI_MIN, midiToHz } from './pitch'

export type DictionaryOptions = {
  sampleRate: number
  frame: number // analysis window length in samples
  fftSize: number // zero-padded FFT size (>= frame)
  fMin?: number
  fMax?: number
  a4?: number
  gamma?: number // magnitude compression
}

// window spectrum (Hann) at an offset of x frame-bins, linear phase removed
function hannKernel(x: number): number {
  const sinc = (u: number) =>
    Math.abs(u) < 1e-9 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u)
  return Math.abs(0.5 * sinc(x) + 0.25 * sinc(x - 1) + 0.25 * sinc(x + 1))
}

// harmonic envelopes: plain decay, dark (soft pluck, strummed steel), and a weak
// fundamental (small mics, bass strings)
const VARIANTS: ((h: number) => number)[] = [
  (h) => h ** -0.8,
  (h) => h ** -2,
  (h) => (h === 1 ? 0.15 : h ** -0.8),
]

export class Dictionary {
  readonly sampleRate: number
  readonly frame: number
  readonly fftSize: number
  readonly kLo: number
  readonly kHi: number
  readonly gamma: number
  readonly pitches: number[]
  readonly atoms: Float32Array[] // over bins kLo..kHi, unit norm
  readonly atomPitch: Int32Array // index into pitches
  readonly gram: Float64Array // atoms x atoms
  readonly a4: number

  constructor(o: DictionaryOptions) {
    this.sampleRate = o.sampleRate
    this.frame = o.frame
    this.fftSize = o.fftSize
    this.gamma = o.gamma ?? 0.6
    this.a4 = o.a4 ?? 440
    const hz = o.sampleRate / o.fftSize
    this.kLo = Math.floor((o.fMin ?? 55) / hz)
    this.kHi = Math.ceil((o.fMax ?? 5000) / hz)
    const nBins = this.kHi - this.kLo + 1
    this.pitches = []
    for (let m = MIDI_MIN; m <= MIDI_MAX; m++) this.pitches.push(m)
    const atoms: Float32Array[] = []
    const atomPitch: number[] = []
    const zoom = o.fftSize / o.frame // FFT bins per window bin
    const fMax = o.fMax ?? 5000
    this.pitches.forEach((midi, pi) => {
      const f0 = midiToHz(midi, this.a4)
      for (const env of VARIANTS) {
        const lin = new Float64Array(nBins)
        for (let h = 1; h <= 24 && h * f0 < fMax; h++) {
          // flat top over the tuning tolerance, wider upward for string stiffness
          const lo = h * f0 * 2 ** (-25 / 1200)
          const hi = h * f0 * 2 ** (Math.min(45, 25 + 1.5 * h) / 1200)
          const g = env(h)
          const kA = Math.max(this.kLo, Math.floor(lo / hz - 4 * zoom))
          const kB = Math.min(this.kHi, Math.ceil(hi / hz + 4 * zoom))
          for (let k = kA; k <= kB; k++) {
            const f = k * hz
            const x =
              f < lo ? (lo - f) / hz / zoom : f > hi ? (f - hi) / hz / zoom : 0
            if (x < 4) lin[k - this.kLo] += g * hannKernel(x)
          }
        }
        const atom = new Float32Array(nBins)
        let norm = 0
        for (let i = 0; i < nBins; i++) {
          atom[i] = lin[i] ** this.gamma
          norm += atom[i] * atom[i]
        }
        norm = Math.sqrt(norm) || 1
        for (let i = 0; i < nBins; i++) atom[i] /= norm
        atoms.push(atom)
        atomPitch.push(pi)
      }
    })
    this.atoms = atoms
    this.atomPitch = Int32Array.from(atomPitch)
    const K = atoms.length
    this.gram = new Float64Array(K * K)
    for (let i = 0; i < K; i++)
      for (let j = i; j < K; j++) {
        let s = 0
        const a = atoms[i]
        const b = atoms[j]
        for (let k = 0; k < nBins; k++) s += a[k] * b[k]
        this.gram[i * K + j] = s
        this.gram[j * K + i] = s
      }
  }
}

export type MatchOptions = {
  ringScale?: number // how much of the pre-onset spectrum is still ringing
  lambda?: number // sparsity penalty, relative to the spectrum norm
  expectedDiscount?: number // penalty factor for expected pitches (< 1 favours them)
  sweeps?: number
  activeLevel?: number // pitches above this share harmonics with others
  peakRatio?: number // a harmonic peak must stand this far above its neighbourhood
  minSupport?: number // below this a pitch is a ghost of the fit
  minSupportExpected?: number // ... the same for expected pitches
  supportExponent?: number // weight harmonic h by h^-e (default 0: all equal)
  // one expected note may also pass on support weighted h^-e when its fundamental and
  // 2nd or 3rd harmonic are peaks (a nylon note near the body resonance can be all
  // fundamental, the rest 30-50 dB down in the noise)
  expectedSupportExponent?: number
}

export type PitchActivity = {
  midi: number
  level: number // norm of this pitch's part of the new spectrum, relative to its total norm
  // of this pitch's own harmonics (the ones no other sounding pitch has), the share
  // that shows up as real spectral peaks; null when it has none
  support: number | null
  unique: number // how many of its harmonics no other sounding pitch has
  coveredBy: number[] // sounding pitches whose harmonics include all of this one's
  // measured offset from the tempered pitch (median over its own low harmonics), cents
  cents: number | null
}

export type MatchOutput = {
  activity: PitchActivity[] // every pitch, in dictionary order
  energy: number // norm of the compressed new spectrum
  fit: number // fraction of it the templates explain (0..1)
}

// coordinate descent on 0.5|v - Wx|^2 + lam.x, x >= 0
// (atoms with lam = Infinity stay at 0); warm: a previous solution to start from
function solve(
  gram: Float64Array,
  b: Float64Array,
  lam: Float64Array,
  sweeps: number,
  tol: number,
  warm?: Float64Array,
): { x: Float64Array<ArrayBuffer>; gx: Float64Array<ArrayBuffer> } {
  const K = b.length
  const x = new Float64Array(K)
  const gx = new Float64Array(K)
  if (warm)
    for (let j = 0; j < K; j++) {
      const w = lam[j] === Infinity ? 0 : warm[j]
      if (w > 0) {
        x[j] = w
        const row = j * K
        for (let i = 0; i < K; i++) gx[i] += gram[row + i] * w
      }
    }
  for (let s = 0; s < sweeps; s++) {
    let change = 0
    for (let j = 0; j < K; j++) {
      const nx = Math.max(0, x[j] - (gx[j] - b[j] + lam[j]) / gram[j * K + j])
      const d = nx - x[j]
      if (d !== 0) {
        x[j] = nx
        const row = j * K
        for (let i = 0; i < K; i++) gx[i] += gram[row + i] * d
        change = Math.max(change, Math.abs(d))
      }
    }
    if (change < tol) break
  }
  return { x, gx }
}

const cents = (a: number, b: number) => 1200 * Math.log2(a / b)

// a harmonic's tolerance in cents: below, and above (string stiffness)
const tolBelow = () => 30
const tolAbove = (h: number) => Math.min(45, 30 + 1.5 * h)
const MAX_HARMONIC = 10
const SUPPORT_FMAX = 4500

// post, pre: magnitude spectra over the full FFT (length fftSize/2+1); pre may be null
export function matchSpectrum(
  dict: Dictionary,
  post: Float64Array,
  pre: Float64Array | null,
  expected: readonly number[],
  o: MatchOptions = {},
): MatchOutput {
  const { kLo, kHi, atoms, gram, gamma, atomPitch, pitches } = dict
  const nBins = kHi - kLo + 1
  const ring = o.ringScale ?? 1
  const v = new Float64Array(nBins)
  const u = new Float64Array(nBins) // compressed post spectrum, for the peak floor
  let vv = 0
  for (let i = 0; i < nBins; i++) {
    const k = i + kLo
    const d = Math.max(0, post[k] - (pre ? ring * pre[k] : 0))
    v[i] = d ** gamma
    u[i] = post[k] ** gamma
    vv += v[i] * v[i]
  }
  const vNorm = Math.sqrt(vv)
  const K = atoms.length
  if (vNorm === 0) {
    return {
      activity: pitches.map((midi) => ({
        midi,
        level: 0,
        support: null,
        unique: 0,
        coveredBy: [],
        cents: null,
      })),
      energy: 0,
      fit: 0,
    }
  }
  const b = new Float64Array(K)
  for (let j = 0; j < K; j++) {
    const a = atoms[j]
    let s = 0
    for (let i = 0; i < nBins; i++) s += a[i] * v[i]
    b[j] = s
  }
  const expectedSet = new Set(expected)
  const lambda = (o.lambda ?? 0.05) * vNorm
  const baseLam = new Float64Array(K)
  for (let j = 0; j < K; j++)
    baseLam[j] = expectedSet.has(pitches[atomPitch[j]])
      ? lambda * (o.expectedDiscount ?? 0.4)
      : lambda
  const sweeps = o.sweeps ?? 60
  const tol = 1e-4 * vNorm

  // spectral peaks of the new spectrum, with parabolic frequency refinement
  const hz = dict.sampleRate / dict.fftSize
  const peaks: { f: number; amp: number; i: number }[] = []
  for (let i = 1; i < nBins - 1; i++) {
    if (v[i] > v[i - 1] && v[i] >= v[i + 1] && v[i] > 0) {
      const a = Math.log(v[i - 1] + 1e-12)
      const c = Math.log(v[i] + 1e-12)
      const e = Math.log(v[i + 1] + 1e-12)
      const den = a - 2 * c + e
      const off =
        den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - e)) / den)) : 0
      peaks.push({ f: (i + kLo + off) * hz, amp: v[i], i })
    }
  }
  // neighbourhood level around a peak: low percentile of the post-onset spectrum over a
  // third of an octave each side (at least 24 window bins), leaving out the peak's own
  // main lobe; chords cover most bins with partials, so a median would sit on them,
  // and the new spectrum itself is half zeros where noise fell
  const zoom = dict.fftSize / dict.frame
  const floorCache = new Map<number, number>()
  const localFloor = (i: number): number => {
    const hit = floorCache.get(i)
    if (hit !== undefined) return hit
    const f = (i + kLo) * hz
    const span = Math.max(24 * zoom, Math.round((f * (2 ** (1 / 3) - 1)) / hz))
    const lobe = 3 * zoom
    const vals: number[] = []
    for (let j = Math.max(0, i - span); j <= Math.min(nBins - 1, i + span); j++)
      if (Math.abs(j - i) > lobe) vals.push(u[j])
    vals.sort((p, q) => p - q)
    const low = vals[Math.floor(vals.length * 0.2)] ?? 0
    floorCache.set(i, low)
    return low
  }
  const peakRatio = o.peakRatio ?? 2.5
  type Peak = (typeof peaks)[number]
  const peakCache = new Map<string, Peak | null>()
  const peakAt = (f: number, h: number): Peak | null => {
    const key = `${f.toFixed(2)}:${h}`
    const hit = peakCache.get(key)
    if (hit !== undefined) return hit
    let best: Peak | null = null
    for (const pk of peaks) {
      const c = cents(pk.f, f)
      if (c >= -tolBelow() && c <= tolAbove(h) && (!best || pk.amp > best.amp))
        best = pk
    }
    const ok = best && best.amp >= peakRatio * localFloor(best.i) ? best : null
    peakCache.set(key, ok)
    return ok
  }
  const solo = expected.length === 1
  const expExponent = o.expectedSupportExponent ?? 1
  const activeLevel = o.activeLevel ?? 0.05
  const minSupport = o.minSupport ?? 0.5
  const minSupportExpected = o.minSupportExpected ?? 0.4
  const f0s = pitches.map((m) => midiToHz(m, dict.a4))
  const shares = (fh: number, q: number) => {
    const f0 = f0s[q]
    const h = Math.round(fh / f0)
    return h >= 1 && Math.abs(cents(fh, h * f0)) <= 35
  }
  const harmonics = (p: number) => {
    const out: number[] = []
    for (let h = 1; h <= MAX_HARMONIC && h * f0s[p] < SUPPORT_FMAX; h++)
      out.push(h)
    return out
  }
  const assess = (
    p: number,
    level: number,
    others: number[],
  ): PitchActivity => {
    const coveredBy = others
      .filter((q) => q < p && harmonics(p).every((h) => shares(h * f0s[p], q)))
      .map((q) => pitches[q])
    // share of its own harmonics that are real peaks
    let weight = 0
    let confirmed = 0
    let weightE = 0 // the same weighted h^-e, for the one expected note
    let confirmedE = 0
    let low = 0 // which of h1..h3 are peaks (bits)
    let unique = 0
    const devs: number[] = []
    const weighted = solo && expectedSet.has(pitches[p])
    for (const h of harmonics(p)) {
      const fh = h * f0s[p]
      if (others.some((q) => shares(fh, q))) continue
      unique++
      const pk = peakAt(fh, h)
      const w = h ** -(o.supportExponent ?? 0)
      const wE = weighted ? h ** -expExponent : 0
      weight += w
      weightE += wE
      if (pk) {
        confirmed += w
        confirmedE += wE
        if (h <= 3) {
          low |= 1 << (h - 1)
          devs.push(cents(pk.f, fh))
        }
      }
    }
    devs.sort((a, c) => a - c)
    let support = unique && weight > 0 ? confirmed / weight : null
    if (support !== null && weightE > 0 && low & 1 && low & 6)
      support = Math.max(support, confirmedE / weightE)
    return {
      midi: pitches[p],
      level,
      support,
      unique,
      coveredBy,
      cents: devs.length ? devs[devs.length >> 1] : null,
    }
  }

  // fit, find the ghosts (pitches with no peaks of their own), refit without them
  const banned = new Set<number>()
  let x = new Float64Array(K)
  let gx = new Float64Array(K)
  let levels = new Float64Array(pitches.length)
  let assessed = new Map<number, PitchActivity>()
  for (let fitRound = 0; fitRound < 4; fitRound++) {
    const lam = Float64Array.from(baseLam, (l, j) =>
      banned.has(atomPitch[j]) ? Infinity : l,
    )
    ;({ x, gx } = solve(gram, b, lam, sweeps, tol, fitRound ? x : undefined))
    levels = new Float64Array(pitches.length)
    const groups: number[][] = pitches.map(() => [])
    for (let j = 0; j < K; j++) if (x[j] > 0) groups[atomPitch[j]].push(j)
    groups.forEach((g, p) => {
      let s = 0
      for (const i of g) for (const j of g) s += x[i] * x[j] * gram[i * K + j]
      levels[p] = Math.sqrt(Math.max(0, s)) / vNorm
    })
    const lv = levels
    const base = pitches
      .map((_, p) => p)
      .filter((p) => lv[p] >= activeLevel || expectedSet.has(pitches[p]))
    // the octave, twelfth and two octaves below anything sounding: if their own odd
    // harmonics are there, they sound too (a wrong octave the fit gave to the
    // expected note)
    const below = new Set<number>()
    for (const p of base)
      for (const d of [12, 19, 24])
        if (p - d >= 0 && lv[p] > 0 && !banned.has(p - d)) below.add(p - d)
    const candidates = [
      ...new Set([
        ...pitches.map((_, p) => p).filter((p) => lv[p] >= activeLevel * 0.5),
        ...base,
        ...below,
      ]),
    ]
    // sounding pitches share harmonics; ghosts are left out of that and the rest
    // re-assessed, so a phantom octave below cannot hide a real note
    let active = candidates.filter((p) => lv[p] >= activeLevel || below.has(p))
    for (let round = 0; round < 4; round++) {
      assessed = new Map(
        candidates.map((p) => [
          p,
          assess(
            p,
            lv[p],
            active.filter((q) => q !== p),
          ),
        ]),
      )
      const next = active.filter((p) => {
        const s = assessed.get(p)!.support
        return s === null ? lv[p] >= activeLevel : s >= minSupport
      })
      if (next.length === active.length) break
      active = next
    }
    let changed = false
    for (const [p, a] of assessed) {
      const thr = expectedSet.has(a.midi) ? minSupportExpected : minSupport
      const ghost = a.support !== null && a.support < thr && lv[p] > 0
      if (ghost && !banned.has(p)) {
        banned.add(p)
        changed = true
      }
    }
    if (!changed) break
  }
  let xGx = 0
  for (let j = 0; j < K; j++) xGx += x[j] * gx[j]
  const activity: PitchActivity[] = pitches.map(
    (midi, p) =>
      assessed.get(p) ?? {
        midi,
        level: levels[p],
        support: null,
        unique: 0,
        coveredBy: [],
        cents: null,
      },
  )
  return {
    activity,
    energy: vNorm,
    fit: Math.min(1, Math.sqrt(Math.max(0, xGx)) / vNorm),
  }
}

export type NoteJudgement = {
  midi: number
  heard: boolean
  level: number // share of the new spectrum (0..1)
  // its harmonics are all harmonics of another expected note that was heard, so
  // the spectrum cannot really tell; counted as heard on that note's evidence
  covered?: boolean
}

export type Judgement = {
  notes: NoteJudgement[] // the expected notes, in the order given
  extra: number[] // clear pitches nobody asked for
  pitched: boolean // anything tonal at all (false for knocks and clicks)
}

export type JudgeOptions = {
  minLevel?: number // a note's share of the new spectrum to count as played
  minRelative?: number // ... and relative to the loudest pitch
  minSupport?: number // ... and how much of its own harmonics are real peaks
  // with a single harmonic of its own, peaks prove little: a clear share is enough
  soloLevel?: number
  extraLevel?: number // share for an unexpected pitch to be reported
  minFit?: number // below this the onset was not a plucked note
}

export function judge(
  m: MatchOutput,
  expected: readonly number[],
  o: JudgeOptions = {},
): Judgement {
  const minLevel = o.minLevel ?? 0.06
  const minRel = o.minRelative ?? 0.2
  const minSupport = o.minSupport ?? 0.4
  const extraLevel = o.extraLevel ?? 0.25
  const byMidi = new Map(m.activity.map((a) => [a.midi, a]))
  let maxLevel = 0
  for (const a of m.activity) maxLevel = Math.max(maxLevel, a.level)
  // tonal: well explained by notes, or one clear note over noise
  const pitched =
    (m.fit >= (o.minFit ?? 0.5) && maxLevel >= minLevel) || maxLevel >= 0.25
  const strong = (a: PitchActivity | undefined, min: number) =>
    !!a && pitched && a.level >= min && a.level >= minRel * maxLevel
  const soloLevel = o.soloLevel ?? 0.14
  const supported = (a: PitchActivity | undefined) =>
    !!a &&
    a.support !== null &&
    (a.support >= minSupport || (a.unique === 1 && a.level >= soloLevel))
  const exp = new Set(expected)
  const extra = m.activity
    .filter((a) => !exp.has(a.midi) && strong(a, extraLevel) && supported(a))
    .map((a) => a.midi)
  // a louder supported pitch a semitone or an octave away that nobody asked for: the
  // finger (or a slide, a bend) is on that one
  const outvoiced = (a: PitchActivity | undefined) =>
    !!a &&
    [a.midi - 1, a.midi + 1, a.midi - 12, a.midi + 12].some((m) => {
      const n = byMidi.get(m)
      return (
        !!n &&
        !exp.has(m) &&
        n.level > a.level &&
        n.support !== null &&
        n.support >= minSupport
      )
    })
  const notes: NoteJudgement[] = expected.map((midi) => {
    const a = byMidi.get(midi)
    return {
      midi,
      level: a?.level ?? 0,
      heard: strong(a, minLevel) && supported(a) && !outvoiced(a),
    }
  })
  // a note whose harmonics all belong to a lower expected note that was heard can't
  // be checked on its own; it counts as heard on that note's evidence, unless a clear
  // wrong note a semitone or two away says the finger was off
  const nearExtra = (midi: number) => extra.some((e) => Math.abs(e - midi) <= 2)
  let changed = true
  while (changed) {
    changed = false
    for (const n of notes) {
      if (n.heard) continue
      const a = byMidi.get(n.midi)
      if (a && a.support !== null) continue
      const heardBelow = notes
        .filter((q) => q.heard && q.midi < n.midi)
        .map((q) => q.midi)
      const covered = a?.coveredBy.length
        ? a.coveredBy.some((c) => heardBelow.includes(c))
        : heardBelow.some((q) => COVER_INTERVALS.has(n.midi - q))
      if (covered && !nearExtra(n.midi)) {
        n.heard = true
        n.covered = true
        changed = true
      }
    }
  }
  return { notes, extra, pitched }
}

// intervals (semitones) at which a higher note's harmonics are all harmonics of the lower
const COVER_INTERVALS = new Set([12, 19, 24, 28, 31, 36])
