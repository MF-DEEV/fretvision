// Real nylon-string plucks from a phone a metre away (Dawid's clips): a note near the
// body resonance is nearly all fundamental and its upper harmonics sink into the
// noise; a slide or a bend leaves the neighbouring semitone sounding too. These
// scenes copy that with plain sines and check the matcher on them.
import { describe, expect, it } from 'vitest'
import { NoteDetector } from '../detector'
import { MagnitudeSpectrum } from '../fft'
import { Dictionary, judge, matchSpectrum } from '../matcher'
import { midiToHz } from '../pitch'
import { mulberry32 } from '../synth'

const FS = 48000
const ONSET = 0.8
const N = 4096 // the detector's analysis window at 48 kHz

type Tone = {
  midi: number
  start: number // seconds
  amp: number
  harmonics: number[] // relative amplitudes, h1 first
  attackMs?: number
  decay?: number // seconds to fall by 1/e (shorter for upper harmonics)
}

// measured on a G#3 in the clips: h2 30 dB under the fundamental, the rest 45-55 dB
const RESONANT = [1, 0.032, 0.002, 0.0022, 0.0055, 0.002, 0.002, 0.002, 0.002]
const BRIGHT = [1, 0.6, 0.45, 0.3, 0.22, 0.15, 0.1, 0.07, 0.05, 0.04]

function render(tones: Tone[], noiseDb: number, seed: number): Float32Array {
  const out = new Float32Array(Math.round(1.2 * FS))
  const rng = mulberry32(seed)
  const noise = 10 ** (noiseDb / 20) * Math.sqrt(3)
  for (let i = 0; i < out.length; i++) out[i] = (rng() * 2 - 1) * noise
  for (const t of tones) {
    const f0 = midiToHz(t.midi)
    const a0 = Math.round(t.start * FS)
    const att = ((t.attackMs ?? 3) / 1000) * FS
    const decay = t.decay ?? 1.5
    t.harmonics.forEach((g, k) => {
      const h = k + 1
      const f = f0 * h * (1 + 0.0002 * h * h) // a little string stiffness
      const phase = rng() * 2 * Math.PI
      for (let i = a0; i < out.length; i++) {
        const n = i - a0
        const env =
          Math.min(1, n / att) * Math.exp(-n / FS / (decay / Math.sqrt(h)))
        out[i] += t.amp * g * env * Math.sin((2 * Math.PI * f * n) / FS + phase)
      }
    })
  }
  return out
}

const dict = new Dictionary({ sampleRate: FS, frame: N, fftSize: 2 * N })
const spec = new MagnitudeSpectrum(N, 2 * N)

// what the detector compares: the window after the pluck and the one before it
function heardFn(audio: Float32Array) {
  const at = (start: number) =>
    spec.compute(
      Float64Array.from(audio.subarray(start, start + N)),
      new Float64Array(spec.bins),
    )
  const on = Math.round(ONSET * FS)
  const post = at(on + Math.round(0.01 * FS))
  const pre = at(on - Math.round(0.015 * FS) - N)
  return (expected: number) =>
    judge(matchSpectrum(dict, post, pre, [expected]), [expected]).notes[0].heard
}

// open strings still ringing from before the pluck (A2, E4)
const RINGING: Tone[] = [
  { midi: 45, start: 0, amp: 0.05, harmonics: BRIGHT, decay: 3 },
  { midi: 64, start: 0.1, amp: 0.03, harmonics: BRIGHT, decay: 3 },
]
const SEEDS = [1, 2, 3, 4, 5, 6]

describe('nylon plucks', () => {
  it('hears a note that is nearly all fundamental, in phone-level noise', () => {
    const g3 = { midi: 56, start: ONSET, amp: 0.08, harmonics: RESONANT }
    for (const seed of SEEDS) {
      const heard = heardFn(
        render([...RINGING, { ...g3, attackMs: 8 }], -55, seed),
      )
      expect(heard(56), `seed ${seed}`).toBe(true)
      // a semitone, a major third, a fourth and an octave either way stay wrong
      for (const d of [-1, 1, -4, 4, -5, 5, -12, 12])
        expect(heard(56 + d), `seed ${seed}, ${56 + d}`).toBe(false)
    }
  })

  it('takes the louder of two neighbouring semitones (a slide, a bend)', () => {
    for (const seed of SEEDS) {
      const heard = heardFn(
        render(
          [
            { midi: 52, start: ONSET, amp: 0.03, harmonics: BRIGHT },
            { midi: 53, start: ONSET + 0.01, amp: 0.08, harmonics: BRIGHT },
          ],
          -66,
          seed,
        ),
      )
      expect(heard(52), `seed ${seed}`).toBe(false)
      expect(heard(53), `seed ${seed}`).toBe(true)
    }
  })

  it('does not take a low string for the one a major third under it', () => {
    // G#2 played (a guitar tuned 4 up) where the tab says the open low E (E2)
    const audio = render(
      [{ midi: 44, start: ONSET, amp: 0.08, harmonics: BRIGHT, attackMs: 6 }],
      -66,
      5,
    )
    const verdicts = (expected: number) => {
      const det = new NoteDetector({ sampleRate: FS })
      det.setExpected([expected], { id: 1, deadlineMs: 1000 })
      const out: string[] = []
      for (let i = 0; i < audio.length; i += 256)
        for (const e of det.process(audio.subarray(i, i + 256)))
          if (e.type === 'result') out.push(e.verdict)
      return out
    }
    expect(verdicts(40)).not.toContain('hit')
    expect(verdicts(44)).toContain('hit')
  })
})
