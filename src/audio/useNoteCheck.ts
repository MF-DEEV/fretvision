// React hook: listens to a microphone stream and says whether the expected notes of
// the current beat were played (hit / partial / miss / silence)
import { type RefObject, useEffect, useRef, useState } from 'react'
import type { SongNote } from '../song/score'
import { type NoteCheckEngine, startNoteCheck } from './capture'
import type { DetectorOptions, HeardPitch, Verdict } from './detector'
import { STANDARD, type Tuning } from './tuning'

export type NoteCheckStatus =
  | { status: 'off' }
  | { status: 'starting' }
  | { status: 'live'; sampleRate: number }
  | { status: 'error'; message: string }

export type CheckedNote = SongNote & {
  midi: number
  heard: boolean
  level: number // its share of what started at the pluck (0..1)
  covered?: boolean // an octave of a lower chord note: counted on that note's evidence
}

export type NoteCheckResult = {
  id: number // the id the expectation was set with (e.g. the beat index)
  verdict: Verdict
  notes: CheckedNote[] // the expected notes, in the order given
  extra: number[] // clear unexpected pitches (MIDI) that started at the pluck
  heard: HeardPitch[] // strongest pitches that started at the pluck
  onsetMs: number | null // stream time of the pluck, ms since listening started
  latencyMs: number | null // pluck reached the audio thread -> verdict here
}

export type HeardEvent = { onsetMs: number; heard: HeardPitch[] }

export type Level = { rmsDb: number; floorDb: number }

export type NoteCheckOptions = {
  enabled?: boolean // default true
  id?: number // tags results; by default it counts up whenever the notes change
  deadlineMs?: number // a 'silence' result if nothing was played by then
  lookbackMs?: number // also judge a pluck up to this early (live playback)
  tuning?: Tuning
  detector?: Omit<DetectorOptions, 'sampleRate' | 'a4'>
  onResult?: (r: NoteCheckResult) => void
  onHit?: (r: NoteCheckResult) => void
  onHeard?: (e: HeardEvent) => void // plucks while nothing is expected
}

const notesKey = (notes: readonly SongNote[] | null) =>
  notes ? notes.map((n) => `${n.string}.${n.fret}`).join(' ') : ''

export function useNoteCheck(
  stream: MediaStream | null,
  expected: readonly SongNote[] | null,
  options: NoteCheckOptions = {},
): {
  state: NoteCheckStatus
  last: NoteCheckResult | null
  level: RefObject<Level>
} {
  const enabled = options.enabled ?? true
  // engine state, tagged with the stream it belongs to; anything else is still starting
  const [engineState, setEngineState] = useState<{
    stream: MediaStream
    state: NoteCheckStatus
  } | null>(null)
  const state: NoteCheckStatus =
    !stream || !enabled
      ? { status: 'off' }
      : engineState?.stream === stream
        ? engineState.state
        : { status: 'starting' }
  const [last, setLast] = useState<NoteCheckResult | null>(null)
  const level = useRef<Level>({ rmsDb: -120, floorDb: -120 })
  const engineRef = useRef<NoteCheckEngine | null>(null)
  const sentRef = useRef(new Map<number, readonly SongNote[]>())
  const opts = useRef(options)
  useEffect(() => {
    opts.current = options
  })

  // the engine lives as long as the stream
  useEffect(() => {
    if (!stream || !enabled) return
    let cancelled = false
    let engine: NoteCheckEngine | null = null
    const sent = sentRef.current
    startNoteCheck(
      stream,
      ({ event, latencyMs }) => {
        if (cancelled) return
        const sr = engine?.sampleRate ?? 48000
        if (event.type === 'level') {
          level.current = { rmsDb: event.rmsDb, floorDb: event.floorDb }
        } else if (event.type === 'heard') {
          opts.current.onHeard?.({
            onsetMs: (event.onsetSample / sr) * 1000,
            heard: event.heard,
          })
        } else if (event.type === 'result') {
          const notes = sent.get(event.id) ?? []
          const result: NoteCheckResult = {
            id: event.id,
            verdict: event.verdict,
            notes: event.notes.map((n, i) => ({
              ...(notes[i] ?? { string: 0, fret: 0 }),
              midi: n.midi,
              heard: n.heard,
              level: n.level,
              ...(n.covered ? { covered: true } : {}),
            })),
            extra: event.extra,
            heard: event.heard,
            onsetMs:
              event.onsetSample === null
                ? null
                : (event.onsetSample / sr) * 1000,
            latencyMs: event.onsetSample === null ? null : latencyMs,
          }
          setLast(result)
          opts.current.onResult?.(result)
          if (result.verdict === 'hit') opts.current.onHit?.(result)
        }
      },
      { detector: opts.current.detector, tuning: opts.current.tuning },
    )
      .then((e) => {
        if (cancelled) return e.stop()
        engine = e
        engineRef.current = e
        setEngineState({
          stream,
          state: { status: 'live', sampleRate: e.sampleRate },
        })
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setEngineState({
            stream,
            state: {
              status: 'error',
              message: err instanceof Error ? err.message : String(err),
            },
          })
      })
    return () => {
      cancelled = true
      engine?.stop()
      engineRef.current = null
      sent.clear()
    }
  }, [stream, enabled])

  const live = state.status === 'live'
  const tuning = options.tuning ?? STANDARD
  const tuningKey = `${tuning.open.join(',')}@${tuning.cents}`
  useEffect(() => {
    if (live) engineRef.current?.setTuning(opts.current.tuning ?? STANDARD)
  }, [live, tuningKey])

  // a new expectation whenever the notes (or the id) change; a new array with the same
  // notes is the same beat
  const key = notesKey(expected)
  const [auto, setAuto] = useState({ key, id: 1 })
  if (auto.key !== key) setAuto({ key, id: auto.id + 1 })
  const id = options.id ?? (auto.key === key ? auto.id : auto.id + 1)
  const { deadlineMs, lookbackMs } = options
  const expectedRef = useRef(expected)
  useEffect(() => {
    expectedRef.current = expected
  })
  useEffect(() => {
    const engine = engineRef.current
    if (!live || !engine) return
    const notes = expectedRef.current
    if (!notes || !notes.length) {
      engine.clear()
      return
    }
    sentRef.current.set(id, notes)
    if (sentRef.current.size > 64) {
      const oldest = sentRef.current.keys().next().value
      if (oldest !== undefined) sentRef.current.delete(oldest)
    }
    engine.expect(notes, { id, deadlineMs, lookbackMs })
  }, [live, key, id, deadlineMs, lookbackMs, tuningKey])

  return { state, last, level }
}
