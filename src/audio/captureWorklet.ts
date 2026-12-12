// Audio thread: copies the microphone into small chunks and hands them straight to the
// note worker over a MessagePort (no main-thread hop, nothing heavy on this thread)

// AudioWorkletGlobalScope, which the DOM lib does not describe
declare const currentFrame: number
declare function registerProcessor(name: string, ctor: unknown): void
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}

export type CaptureChunk = { samples: Float32Array; endFrame: number }

const CHUNK = 256 // 2 render quanta, about 5 ms

class CaptureProcessor extends AudioWorkletProcessor {
  private out: MessagePort | null = null
  private buf = new Float32Array(CHUNK)
  private fill = 0

  constructor() {
    super()
    this.port.onmessage = (e: MessageEvent<{ port: MessagePort }>) => {
      this.out = e.data.port
    }
  }

  process(inputs: Float32Array[][]): boolean {
    const ch = inputs[0]?.[0]
    if (!ch || !this.out) return true
    let i = 0
    while (i < ch.length) {
      const n = Math.min(CHUNK - this.fill, ch.length - i)
      this.buf.set(ch.subarray(i, i + n), this.fill)
      this.fill += n
      i += n
      if (this.fill === CHUNK) {
        const chunk: CaptureChunk = {
          samples: this.buf,
          endFrame: currentFrame + i,
        }
        this.out.postMessage(chunk, [this.buf.buffer])
        this.buf = new Float32Array(CHUNK)
        this.fill = 0
      }
    }
    return true
  }
}

registerProcessor('fretvision-capture', CaptureProcessor)
