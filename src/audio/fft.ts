// Radix-2 FFT and windowed magnitude spectra

export class FFT {
  readonly n: number
  private readonly rev: Uint32Array
  private readonly cos: Float64Array
  private readonly sin: Float64Array

  constructor(n: number) {
    if (n < 2 || (n & (n - 1)) !== 0) throw new Error(`FFT size ${n}`)
    this.n = n
    this.rev = new Uint32Array(n)
    const bits = Math.log2(n)
    for (let i = 0; i < n; i++) {
      let r = 0
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b)
      this.rev[i] = r
    }
    this.cos = new Float64Array(n / 2)
    this.sin = new Float64Array(n / 2)
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / n)
      this.sin[i] = -Math.sin((2 * Math.PI * i) / n)
    }
  }

  // in-place forward transform
  transform(re: Float64Array, im: Float64Array): void {
    const { n, rev, cos, sin } = this
    for (let i = 0; i < n; i++) {
      const j = rev[i]
      if (j > i) {
        let t = re[i]
        re[i] = re[j]
        re[j] = t
        t = im[i]
        im[i] = im[j]
        im[j] = t
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1
      const step = n / size
      for (let start = 0; start < n; start += size) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step]
          const s = sin[k * step]
          const a = start + k
          const b = a + half
          const tr = re[b] * c - im[b] * s
          const ti = re[b] * s + im[b] * c
          re[b] = re[a] - tr
          im[b] = im[a] - ti
          re[a] += tr
          im[a] += ti
        }
      }
    }
  }
}

// periodic Hann window
export function hann(n: number): Float64Array {
  const w = new Float64Array(n)
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
  return w
}

// Magnitude spectrum of a Hann-windowed frame, zero-padded to fftSize
export class MagnitudeSpectrum {
  readonly frame: number
  readonly fftSize: number
  readonly bins: number
  private readonly fft: FFT
  private readonly window: Float64Array
  private readonly re: Float64Array
  private readonly im: Float64Array
  // sum of the window, so a full-scale sine reads about 1 at its peak
  private readonly scale: number

  constructor(frame: number, fftSize = frame) {
    this.frame = frame
    this.fftSize = fftSize
    this.bins = fftSize / 2 + 1
    this.fft = new FFT(fftSize)
    this.window = hann(frame)
    this.re = new Float64Array(fftSize)
    this.im = new Float64Array(fftSize)
    let sum = 0
    for (const v of this.window) sum += v
    this.scale = 2 / sum
  }

  compute(samples: ArrayLike<number>, out: Float64Array): Float64Array {
    const { re, im, window, frame, fftSize, bins, scale } = this
    for (let i = 0; i < frame; i++) re[i] = samples[i] * window[i]
    re.fill(0, frame)
    im.fill(0)
    this.fft.transform(re, im)
    for (let k = 0; k < bins && k < fftSize; k++)
      out[k] = Math.hypot(re[k], im[k]) * scale
    return out
  }
}
