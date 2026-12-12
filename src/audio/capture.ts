// Microphone -> AudioWorklet -> note worker, and the verdicts back to the page
import type { SongNote } from '../song/score'
import workletUrl from './captureWorklet.ts?worker&url'
import type { DetectorEvent, DetectorOptions } from './detector'
import type { FromNoteWorker, ToNoteWorker } from './noteWorker'
import { midiOf } from './pitch'
import { a4Of, STANDARD, type Tuning } from './tuning'

// raw signal: browser voice processing would distort or gate guitar notes
export async function openMicStream(deviceId?: string): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    },
  })
}

export type EngineEvent = { event: DetectorEvent; latencyMs: number | null }

export type ExpectParams = {
  id: number // tags the results, e.g. the beat index
  deadlineMs?: number // a 'silence' result if nothing was played by then
  lookbackMs?: number // also judge a pluck that came this early
}

export type NoteCheckEngine = {
  sampleRate: number
  // string/fret notes are turned into pitches with the current tuning
  expect: (notes: readonly SongNote[], params: ExpectParams) => void
  expectMidi: (midis: readonly number[], params: ExpectParams) => void
  clear: () => void
  setTuning: (tuning: Tuning) => void
  stop: () => void
}

export type EngineOptions = {
  detector?: Omit<DetectorOptions, 'sampleRate' | 'a4'>
  tuning?: Tuning
  // an AudioContext to reuse (it must be running); one is created otherwise
  context?: AudioContext
}

export async function startNoteCheck(
  stream: MediaStream,
  onEvent: (e: EngineEvent) => void,
  options: EngineOptions = {},
): Promise<NoteCheckEngine> {
  const ctx =
    options.context ?? new AudioContext({ latencyHint: 'interactive' })
  const ownContext = !options.context
  if (ctx.state !== 'running') await ctx.resume()
  const worker = new Worker(new URL('./noteWorker.ts', import.meta.url), {
    type: 'module',
  })
  let source: MediaStreamAudioSourceNode | null = null
  let node: AudioWorkletNode | null = null
  const stop = () => {
    source?.disconnect()
    node?.disconnect()
    node?.port.close()
    worker.terminate()
    if (ownContext) void ctx.close()
  }
  try {
    await ctx.audioWorklet.addModule(workletUrl)
    source = ctx.createMediaStreamSource(stream)
    // one silent output, so the graph keeps pulling the node
    node = new AudioWorkletNode(ctx, 'fretvision-capture', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      channelCountMode: 'explicit',
    })
    source.connect(node)
    node.connect(ctx.destination)
    const channel = new MessageChannel()
    const ready = new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<FromNoteWorker>) => {
        const m = e.data
        if (m.type === 'ready') resolve()
        else if (m.type === 'error') reject(new Error(m.message))
        else
          onEvent({
            event: m.event,
            latencyMs:
              m.capturedAt === null
                ? null
                : performance.timeOrigin + performance.now() - m.capturedAt,
          })
      }
      worker.onerror = (e) =>
        reject(new Error(e.message || 'note worker failed'))
    })
    const init: ToNoteWorker = {
      type: 'init',
      sampleRate: ctx.sampleRate,
      options: { ...options.detector, a4: a4Of(options.tuning ?? STANDARD) },
      port: channel.port2,
    }
    worker.postMessage(init, [channel.port2])
    node.port.postMessage({ port: channel.port1 }, [channel.port1])
    await ready
  } catch (err) {
    stop()
    throw err
  }
  let tuning = options.tuning ?? STANDARD
  const send = (m: ToNoteWorker) => worker.postMessage(m)
  const expectMidi = (midis: readonly number[], p: ExpectParams) =>
    send({ type: 'expect', midis: [...midis], ...p })
  return {
    sampleRate: ctx.sampleRate,
    expectMidi,
    expect: (notes, p) =>
      expectMidi(
        notes.map((n) => midiOf(n, tuning.open)),
        p,
      ),
    clear: () => send({ type: 'clear' }),
    setTuning: (t) => {
      tuning = t
      send({ type: 'a4', a4: a4Of(t) })
    },
    stop,
  }
}
