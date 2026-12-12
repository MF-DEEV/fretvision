// Runs the note detector off the main thread; audio arrives from the capture worklet
import type { CaptureChunk } from './captureWorklet'
import {
  NoteDetector,
  type DetectorEvent,
  type DetectorOptions,
  type ExpectOptions,
} from './detector'

export type ToNoteWorker =
  | {
      type: 'init'
      sampleRate: number
      options?: Omit<DetectorOptions, 'sampleRate'>
      port: MessagePort
    }
  | ({ type: 'expect'; midis: number[] } & ExpectOptions)
  | { type: 'clear' }
  | { type: 'a4'; a4: number }

// every event carries capturedAt: when the sample it refers to (the onset, or the end
// of the analysed audio) reached the audio thread, in epoch ms, to measure latency
export type FromNoteWorker =
  | { type: 'ready' }
  | { type: 'error'; message: string }
  | { type: 'event'; event: DetectorEvent; capturedAt: number | null }

const scope = self as unknown as {
  postMessage: (m: FromNoteWorker) => void
  onmessage: ((e: MessageEvent<ToNoteWorker>) => void) | null
}
const post = (m: FromNoteWorker) => scope.postMessage(m)
const now = () => performance.timeOrigin + performance.now()

let detector: NoteDetector | null = null
let sampleRate = 48000
// arrival times of recent chunks: [stream position at chunk end, epoch ms]
const arrivals: [number, number][] = []

function capturedAt(sample: number): number | null {
  for (const [end, at] of arrivals)
    if (end >= sample) return at - ((end - sample) / sampleRate) * 1000
  return null
}

function sampleOf(event: DetectorEvent): number | null {
  switch (event.type) {
    case 'result':
    case 'heard':
      return event.onsetSample
    case 'onset':
      return event.sample
    default:
      return null
  }
}

function onChunk(e: MessageEvent<CaptureChunk>) {
  if (!detector) return
  const arrived = now()
  const events = detector.process(e.data.samples)
  arrivals.push([detector.position, arrived])
  while (arrivals.length > 600) arrivals.shift()
  for (const event of events) {
    const sample = sampleOf(event)
    post({
      type: 'event',
      event,
      capturedAt: sample === null ? null : capturedAt(sample),
    })
  }
}

scope.onmessage = (e: MessageEvent<ToNoteWorker>) => {
  const msg = e.data
  try {
    if (msg.type === 'init') {
      sampleRate = msg.sampleRate
      detector = new NoteDetector({ ...msg.options, sampleRate })
      msg.port.onmessage = onChunk
      post({ type: 'ready' })
    } else if (msg.type === 'expect') {
      detector?.setExpected(msg.midis, msg)
    } else if (msg.type === 'clear') {
      detector?.clearExpected()
    } else if (msg.type === 'a4') {
      detector?.setA4(msg.a4)
    }
  } catch (err) {
    post({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    })
  }
}
