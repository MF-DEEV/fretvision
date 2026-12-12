// Plucked-string synthesis (extended Karplus-Strong) for tests, the benchmark and the
// dev page: fractional-delay tuning, frequency-dependent decay, pluck position, a
// little string stiffness (inharmonicity), body resonances, a small-mic low cut, noise
import { midiToHz, STANDARD_TUNING } from './pitch'

export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type PluckParams = {
  midi: number
  amplitude: number // peak level of the attack
  t60: number // seconds for the fundamental to fall 60 dB
  t60High: number // the same at 2 kHz, upper partials die faster
  brightness: number // 0..1, attack brightness (flesh vs nail)
  pluckPos: number // fraction of the string from the bridge
  dispersion: number // string stiffness: 0 = none, 1 = typical nylon (a few cents at the 10th partial)
  detuneCents: number
}

// nylon-like defaults for a pitch: bass strings ring longer than trebles
export function nylonParams(midi: number, rng?: Rng): PluckParams {
  const r = (lo: number, hi: number) =>
    rng ? lo + (hi - lo) * rng() : (lo + hi) / 2
  const baseT60 = Math.min(4, Math.max(1.3, 3.6 - (midi - 40) * 0.07))
  return {
    midi,
    amplitude: 0.3,
    t60: baseT60 * r(0.7, 1.3),
    t60High: r(0.25, 0.6),
    brightness: r(0.35, 0.8),
    pluckPos: r(0.08, 0.2),
    dispersion: r(0.4, 1.1),
    detuneCents: r(-4, 4),
  }
}

// phase delay (samples) of a first-order allpass (c + z^-1) / (1 + c z^-1) at w
function allpassDelay(c: number, w: number): number {
  // numerator c + e^{-jw}, denominator 1 + c e^{-jw}
  const nr = c + Math.cos(w)
  const ni = -Math.sin(w)
  const dr = 1 + c * Math.cos(w)
  const di = -c * Math.sin(w)
  const phase = Math.atan2(ni, nr) - Math.atan2(di, dr)
  return -phase / w
}

const DISPERSION_STAGES = 2

// Renders one plucked note into out[start, end), fading out over the last fadeLen
export function renderPluck(
  out: Float32Array,
  start: number,
  end: number,
  sampleRate: number,
  p: PluckParams,
  rng: Rng,
  fadeLen = Math.round(0.015 * sampleRate),
): void {
  const f0 = midiToHz(p.midi) * 2 ** (p.detuneCents / 1200)
  const w0 = (2 * Math.PI * f0) / sampleRate
  // one-zero loss filter g((1-S) + S z^-1) meeting both decay times
  const wr = (2 * Math.PI * Math.max(2000, 2 * f0)) / sampleRate
  const perLoop = (t: number) => 10 ** (-3 / (f0 * t))
  const R = perLoop(Math.min(p.t60High, p.t60)) / perLoop(p.t60)
  const q = Math.min(
    0.25,
    Math.max(
      0,
      (1 - R * R) / (2 * (1 - Math.cos(wr)) - 2 * R * R * (1 - Math.cos(w0))),
    ),
  )
  const S = (1 - Math.sqrt(1 - 4 * q)) / 2
  const lossPhase = Math.atan2(S * Math.sin(w0), 1 - S + S * Math.cos(w0))
  const lossDelay = lossPhase / w0
  // allpass coefficient giving a similar partial stretch at any pitch
  const cd =
    p.dispersion > 0
      ? -Math.min(
          0.95,
          Math.max(0, 1 - (0.12 * (f0 / 82) ** 0.85) / p.dispersion),
        )
      : 0
  const dispDelay = DISPERSION_STAGES * allpassDelay(cd, w0)
  const total = sampleRate / f0 - lossDelay - dispDelay
  const L = Math.floor(total - 0.2)
  const want = total - L
  // allpass coefficient whose phase delay at w0 equals the fractional part
  let lo = -0.999
  let hi = 0.999
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2
    if (allpassDelay(mid, w0) > want) lo = mid
    else hi = mid
  }
  const eta = (lo + hi) / 2
  const lossMag = Math.hypot(1 - S + S * Math.cos(w0), S * Math.sin(w0))
  const g = perLoop(p.t60) / lossMag

  // excitation: one period of filtered noise, notched at the pluck position
  const exc = new Float64Array(L)
  const a = 1 - (0.15 + 0.8 * p.brightness)
  let y1 = 0
  for (let i = 0; i < L; i++) {
    y1 = (1 - a) * (rng() * 2 - 1) + a * y1
    exc[i] = y1
  }
  const pp = Math.max(1, Math.round(p.pluckPos * L))
  const shaped = new Float64Array(L)
  for (let i = 0; i < L; i++) shaped[i] = exc[i] - (i >= pp ? exc[i - pp] : 0)
  let mean = 0
  for (const v of shaped) mean += v
  mean /= L
  let peak = 1e-9
  for (let i = 0; i < L; i++) {
    shaped[i] -= mean
    peak = Math.max(peak, Math.abs(shaped[i]))
  }
  for (let i = 0; i < L; i++) shaped[i] *= p.amplitude / peak

  const line = new Float64Array(L)
  let ptr = 0
  let fx1 = 0
  let fy1 = 0
  const dx = new Float64Array(DISPERSION_STAGES)
  const dy = new Float64Array(DISPERSION_STAGES)
  let lx1 = 0
  const stop = Math.min(end, out.length)
  for (let n = start; n < stop; n++) {
    const i = n - start
    const v = line[ptr]
    // fractional delay
    const fy = eta * v + fx1 - eta * fy1
    fx1 = v
    fy1 = fy
    // stiffness
    let s = fy
    for (let k = 0; k < DISPERSION_STAGES; k++) {
      const yk = cd * s + dx[k] - cd * dy[k]
      dx[k] = s
      dy[k] = yk
      s = yk
    }
    // losses
    const lf = g * ((1 - S) * s + S * lx1)
    lx1 = s
    const sample = (i < L ? shaped[i] : 0) + lf
    line[ptr] = sample
    ptr = ptr + 1 === L ? 0 : ptr + 1
    const left = stop - n
    out[n] += left < fadeLen ? (sample * left) / fadeLen : sample
  }
}

// RBJ biquad, applied in place
type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number }

function biquad(x: Float32Array, c: Biquad): void {
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let n = 0; n < x.length; n++) {
    const y = c.b0 * x[n] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2
    x2 = x1
    x1 = x[n]
    y2 = y1
    y1 = y
    x[n] = y
  }
}

function highpass(f: number, fs: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * f) / fs
  const al = Math.sin(w) / (2 * q)
  const a0 = 1 + al
  const c = Math.cos(w)
  return {
    b0: (1 + c) / 2 / a0,
    b1: -(1 + c) / a0,
    b2: (1 + c) / 2 / a0,
    a1: (-2 * c) / a0,
    a2: (1 - al) / a0,
  }
}

function peaking(f: number, fs: number, q: number, db: number): Biquad {
  const A = 10 ** (db / 40)
  const w = (2 * Math.PI * f) / fs
  const al = Math.sin(w) / (2 * q)
  const c = Math.cos(w)
  const a0 = 1 + al / A
  return {
    b0: (1 + al * A) / a0,
    b1: (-2 * c) / a0,
    b2: (1 - al * A) / a0,
    a1: (-2 * c) / a0,
    a2: (1 - al / A) / a0,
  }
}

export type SceneNote = {
  string: number // 1 = high E ... 6 = low E
  midi: number
  amplitude?: number
  params?: Partial<PluckParams>
}

export type SceneEvent = {
  time: number // seconds
  notes: SceneNote[]
  rollMs?: number // spread of a rolled chord, low string first
}

export type SceneOptions = {
  sampleRate: number
  duration: number // seconds
  seed?: number
  noiseDb?: number // background noise RMS in dBFS (default -70)
  pink?: boolean
  micLowCut?: number // Hz, small-mic low cut (0 = off)
  body?: boolean // guitar body resonances
}

// Renders a sequence of plucks; a new note on a string stops the one ringing on it
export function renderScene(
  events: SceneEvent[],
  opts: SceneOptions,
): Float32Array {
  const fs = opts.sampleRate
  const out = new Float32Array(Math.round(opts.duration * fs))
  const rng = mulberry32(opts.seed ?? 1)
  type Placed = { start: number; note: SceneNote }
  const placed: Placed[] = []
  for (const ev of events) {
    const sorted = [...ev.notes].sort((a, b) => b.string - a.string)
    sorted.forEach((note, i) => {
      const roll =
        sorted.length > 1
          ? ((ev.rollMs ?? 0) / 1000) * (i / (sorted.length - 1))
          : 0
      placed.push({ start: Math.round((ev.time + roll) * fs), note })
    })
  }
  placed.sort((a, b) => a.start - b.start)
  placed.forEach((pl, i) => {
    const next = placed
      .slice(i + 1)
      .find((q) => q.note.string === pl.note.string)
    const end = next ? next.start + Math.round(0.01 * fs) : out.length
    const params = {
      ...nylonParams(pl.note.midi, rng),
      ...(pl.note.amplitude !== undefined
        ? { amplitude: pl.note.amplitude }
        : {}),
      ...pl.note.params,
    }
    renderPluck(out, pl.start, end, fs, params, rng)
  })
  if (opts.body ?? true) {
    biquad(out, peaking(98, fs, 2, 4))
    biquad(out, peaking(205, fs, 3, 3))
  }
  if (opts.micLowCut) biquad(out, highpass(opts.micLowCut, fs))
  const noiseDb = opts.noiseDb ?? -70
  if (noiseDb > -200) addNoise(out, noiseDb, opts.pink ?? true, rng)
  return out
}

export function addNoise(
  out: Float32Array,
  db: number,
  pink: boolean,
  rng: Rng,
): void {
  const noise = new Float32Array(out.length)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let sum = 0
  for (let n = 0; n < noise.length; n++) {
    const w = rng() * 2 - 1
    let v = w
    if (pink) {
      // Paul Kellet's economy pink filter
      b0 = 0.99765 * b0 + w * 0.099046
      b1 = 0.963 * b1 + w * 0.2965164
      b2 = 0.57 * b2 + w * 1.0526913
      v = b0 + b1 + b2 + w * 0.1848
    }
    noise[n] = v
    sum += v * v
  }
  const rms = Math.sqrt(sum / Math.max(1, noise.length)) || 1
  const gain = 10 ** (db / 20) / rms
  for (let n = 0; n < out.length; n++) out[n] += noise[n] * gain
}

// Chord or single note on given strings/frets, as scene notes
export const fretted = (
  notes: { string: number; fret: number }[],
  amplitude?: number,
): SceneNote[] =>
  notes.map((n) => ({
    string: n.string,
    midi: STANDARD_TUNING[n.string - 1] + n.fret,
    amplitude,
  }))

// 16-bit PCM mono WAV
export function encodeWav(
  samples: Float32Array,
  sampleRate: number,
): Uint8Array {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, Math.round(s * 32767), true)
  }
  return new Uint8Array(buf)
}

// mono 16-bit (or 32-bit float) PCM WAV reader
export function decodeWav(bytes: Uint8Array): {
  samples: Float32Array
  sampleRate: number
} {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let o = 12
  let fmt = { channels: 1, rate: 44100, bits: 16, format: 1 }
  while (o + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(o, o + 4))
    const size = v.getUint32(o + 4, true)
    if (id === 'fmt ') {
      fmt = {
        format: v.getUint16(o + 8, true),
        channels: v.getUint16(o + 10, true),
        rate: v.getUint32(o + 12, true),
        bits: v.getUint16(o + 22, true),
      }
    } else if (id === 'data') {
      const bytesPer = fmt.bits / 8
      const frames = Math.floor(
        Math.min(size, bytes.length - o - 8) / (bytesPer * fmt.channels),
      )
      const samples = new Float32Array(frames)
      for (let i = 0; i < frames; i++) {
        let s = 0
        for (let c = 0; c < fmt.channels; c++) {
          const p = o + 8 + (i * fmt.channels + c) * bytesPer
          s +=
            fmt.format === 3
              ? v.getFloat32(p, true)
              : v.getInt16(p, true) / 32768
        }
        samples[i] = s / fmt.channels
      }
      return { samples, sampleRate: fmt.rate }
    }
    o += 8 + size + (size & 1)
  }
  throw new Error('no data chunk in WAV')
}
