import { describe, expect, it } from 'vitest'
import { FFT, MagnitudeSpectrum } from '../fft'
import { midiToHz, noteName } from '../pitch'
import {
  decodeWav,
  encodeWav,
  mulberry32,
  nylonParams,
  renderPluck,
} from '../synth'

const FS = 48000

describe('fft', () => {
  it('matches a direct DFT', () => {
    const n = 64
    const re = Float64Array.from(
      { length: n },
      (_, i) => Math.sin(i * 0.7) + (i % 5) * 0.1,
    )
    const im = new Float64Array(n)
    const copy = Float64Array.from(re)
    new FFT(n).transform(re, im)
    for (const k of [0, 3, 17, 40]) {
      let dr = 0
      let di = 0
      for (let t = 0; t < n; t++) {
        dr += copy[t] * Math.cos((2 * Math.PI * k * t) / n)
        di -= copy[t] * Math.sin((2 * Math.PI * k * t) / n)
      }
      expect(re[k]).toBeCloseTo(dr, 9)
      expect(im[k]).toBeCloseTo(di, 9)
    }
  })
})

describe('plucked-string synth', () => {
  const peakHz = (x: Float32Array, near: number) => {
    const N = 65536
    const spec = new MagnitudeSpectrum(FS, N * 2)
    const mag = spec.compute(
      x.subarray(2000, 2000 + FS),
      new Float64Array(N + 1),
    )
    const hz = FS / (2 * N)
    let best = Math.round(near / hz)
    for (
      let k = Math.round((near * 0.97) / hz);
      k <= Math.round((near * 1.03) / hz);
      k++
    )
      if (mag[k] > mag[best]) best = k
    return best * hz
  }

  it('is in tune and slightly inharmonic, like a nylon string', () => {
    for (const midi of [40, 52, 64, 76]) {
      const out = new Float32Array(FS * 2)
      renderPluck(
        out,
        0,
        out.length,
        FS,
        { ...nylonParams(midi), detuneCents: 0 },
        mulberry32(1),
      )
      const f0 = midiToHz(midi)
      const c1 = 1200 * Math.log2(peakHz(out, f0) / f0)
      expect(Math.abs(c1), noteName(midi)).toBeLessThan(2)
      // upper partials run a few cents sharp (string stiffness), never a semitone
      const c5 = 1200 * Math.log2(peakHz(out, 5 * f0) / (5 * f0))
      expect(c5).toBeGreaterThan(-2)
      expect(c5).toBeLessThan(20)
    }
  })

  it('decays, bass strings slower than trebles', () => {
    const decay = (midi: number) => {
      const out = new Float32Array(FS * 2)
      renderPluck(out, 0, out.length, FS, nylonParams(midi), mulberry32(2))
      const rms = (a: number) => {
        let s = 0
        for (let i = a; i < a + 4800; i++) s += out[i] * out[i]
        return Math.sqrt(s / 4800)
      }
      return 20 * Math.log10(rms(FS) / rms(0))
    }
    expect(decay(40)).toBeLessThan(-10)
    expect(decay(76)).toBeLessThan(decay(40))
  })

  it('writes and reads 16-bit WAV', () => {
    const x = Float32Array.from(
      { length: 1000 },
      (_, i) => Math.sin(i / 10) * 0.5,
    )
    const back = decodeWav(encodeWav(x, 44100))
    expect(back.sampleRate).toBe(44100)
    expect(back.samples).toHaveLength(1000)
    expect(back.samples[37]).toBeCloseTo(x[37], 3)
  })
})
