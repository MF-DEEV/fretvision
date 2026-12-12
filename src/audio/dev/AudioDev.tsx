// Dev page for the sound check: free listening, checking given notes, tuning
// calibration and wait mode on a song (advance only after a correct play)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import romanzaTex from '../../../songs/public/romanza.alphatex?raw'
import { songFromAlphaTex } from '../../song/importScore'
import type { SongNote } from '../../song/score'
import { usePractice } from '../../song/usePractice'
import { openMicStream } from '../capture'
import { noteName } from '../pitch'
import {
  measuredMidi,
  shiftedTuning,
  STANDARD,
  tuningFromOpenStrings,
  type Tuning,
} from '../tuning'
import {
  type HeardEvent,
  type NoteCheckResult,
  useNoteCheck,
} from '../useNoteCheck'

type Mode = 'listen' | 'check' | 'wait'

// state exposed for browser tests
type DevProbe = {
  results: NoteCheckResult[]
  heard: HeardEvent[]
  beat: number
  status: string
  tuning: Tuning
}
declare global {
  interface Window {
    __fv?: DevProbe
  }
}

const parseNotes = (text: string): SongNote[] =>
  text
    .trim()
    .split(/\s+/)
    .map((t) => t.split('.').map(Number))
    .filter(([s, f]) => s >= 1 && s <= 6 && f >= 0 && f <= 24)
    .map(([s, f]) => ({ string: s, fret: f }))

const PRESETS: Record<string, string> = {
  E2: '6.0',
  Em: '6.0 5.2 4.2 3.0 2.0 1.0',
  C: '5.3 4.2 3.0 2.1 1.0',
  Am: '5.0 4.2 3.2 2.1 1.0',
  'B4 (1.7)': '1.7',
}

const fmtNotes = (notes: SongNote[]) =>
  notes.map((n) => `${n.string}.${n.fret}`).join(' ')

export default function AudioDev() {
  const params = new URLSearchParams(location.search)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [micError, setMicError] = useState('')
  const [mode, setMode] = useState<Mode>(
    (params.get('mode') as Mode) || 'listen',
  )
  const [text, setText] = useState(
    params.get('notes') ?? '6.0 5.2 4.2 3.0 2.0 1.0',
  )
  const [semitones, setSemitones] = useState(Number(params.get('shift') ?? 0))
  const [cents, setCents] = useState(0)
  const tuning = useMemo(
    () => shiftedTuning(semitones, cents),
    [semitones, cents],
  )
  const [calibrating, setCalibrating] = useState<(number | null)[] | null>(null)
  const [results, setResults] = useState<NoteCheckResult[]>([])
  const [heard, setHeard] = useState<HeardEvent[]>([])
  const probe = useRef<DevProbe>({
    results: [],
    heard: [],
    beat: 0,
    status: 'off',
    tuning: STANDARD,
  })
  useEffect(() => {
    window.__fv = probe.current
  }, [])

  const song = useMemo(() => songFromAlphaTex(romanzaTex), [])
  const practice = usePractice(mode === 'wait' ? song : null, 100)
  const beat = practice.view.beat
  const beatRef = useRef(beat)
  useEffect(() => {
    beatRef.current = beat
    probe.current.beat = beat
    probe.current.tuning = tuning
  }, [beat, tuning])

  const calibString = calibrating
    ? 6 - calibrating.filter((m) => m !== null).length
    : 0
  const expected: SongNote[] | null = calibrating
    ? null
    : mode === 'check'
      ? parseNotes(text)
      : mode === 'wait'
        ? (song.beats[beat]?.notes ?? null)
        : null

  const onResult = useCallback((r: NoteCheckResult) => {
    probe.current.results.push(r)
    setResults((rs) => [r, ...rs].slice(0, 200))
  }, [])
  const step = practice.step
  const onHit = useCallback(
    (r: NoteCheckResult) => {
      if (mode === 'wait' && r.id === beatRef.current) step(1)
    },
    [mode, step],
  )
  const onHeard = useCallback(
    (e: HeardEvent) => {
      probe.current.heard.push(e)
      setHeard((hs) => [e, ...hs].slice(0, 200))
      if (!calibrating || calibString < 1) return
      const top = e.heard[0]
      if (!top) return
      const m = measuredMidi(top.midi, (top.cents ?? 0) + tuning.cents)
      const next = [...calibrating]
      next[calibString - 1] = m
      if (next.every((x) => x !== null)) {
        const est = tuningFromOpenStrings(next)
        setCalibrating(null)
        if (est) {
          setSemitones(est.semitones)
          setCents(est.tuning.cents)
        }
      } else setCalibrating(next)
    },
    [calibrating, calibString, tuning.cents],
  )

  const check = useNoteCheck(stream, expected, {
    id: mode === 'wait' ? beat : undefined,
    tuning,
    onResult,
    onHit,
    onHeard,
  })
  const status = check.state.status
  useEffect(() => {
    probe.current.status = status
  }, [status])

  // level meter straight to the DOM
  const meter = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const l = check.level.current
      const x = Math.min(1, Math.max(0, (l.rmsDb + 80) / 70))
      if (meter.current)
        meter.current.style.transform = `scaleX(${x.toFixed(3)})`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [check.level])

  const start = async () => {
    try {
      setMicError('')
      setStream(await openMicStream())
    } catch (err) {
      setMicError(err instanceof Error ? err.message : String(err))
    }
  }
  const stop = () => {
    stream?.getTracks().forEach((t) => t.stop())
    setStream(null)
  }

  const lat = results
    .map((r) => r.latencyMs)
    .filter((x): x is number => x !== null)
    .sort((a, b) => a - b)
  const counts = results.reduce<Record<string, number>>((acc, r) => {
    acc[r.verdict] = (acc[r.verdict] ?? 0) + 1
    return acc
  }, {})
  const last = check.last

  return (
    <main className="dev">
      <h1>fretvision · sprawdzanie dźwięku</h1>

      <section className="panel">
        <div className="row">
          {stream ? (
            <button onClick={stop}>Zatrzymaj mikrofon</button>
          ) : (
            <button onClick={start} data-testid="start-mic">
              Włącz mikrofon
            </button>
          )}
          <span className="muted mono" data-testid="status">
            {check.state.status}
            {check.state.status === 'live'
              ? ` · ${check.state.sampleRate} Hz`
              : ''}
            {check.state.status === 'error' ? ` · ${check.state.message}` : ''}
            {micError ? ` · ${micError}` : ''}
          </span>
        </div>
        <div className="meter" aria-hidden>
          <div ref={meter} />
        </div>
      </section>

      <section className="panel">
        <div className="row">
          <span className="muted">Strój</span>
          <select
            value={semitones}
            onChange={(e) => setSemitones(Number(e.target.value))}
            aria-label="przesunięcie stroju w półtonach"
          >
            {[-2, -1, 0, 1, 2, 3, 4, 5, 6, 7].map((s) => (
              <option key={s} value={s}>
                {s === 0 ? 'standard E' : `${s > 0 ? '+' : ''}${s} półt.`}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={cents}
            min={-50}
            max={50}
            onChange={(e) => setCents(Number(e.target.value))}
            aria-label="centy"
            style={{ width: 80 }}
          />
          <span className="muted">centów</span>
          <button
            onClick={() => setCalibrating([null, null, null, null, null, null])}
          >
            Kalibruj (puste struny)
          </button>
          <span className="mono muted">
            puste: {tuning.open.map(noteName).reverse().join(' ')}
          </span>
        </div>
        {calibrating && (
          <div className="row">
            <strong>Zagraj pustą strunę {calibString}</strong>
            <span className="mono muted">
              {calibrating
                .map((m, i) =>
                  m === null ? `${i + 1}: -` : `${i + 1}: ${m.toFixed(2)}`,
                )
                .join('  ')}
            </span>
            <button onClick={() => setCalibrating(null)}>Anuluj</button>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="row" role="tablist">
          {(['listen', 'check', 'wait'] as Mode[]).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m === 'listen'
                ? 'Słuchaj'
                : m === 'check'
                  ? 'Sprawdź nuty'
                  : 'Czekaj na mnie'}
            </button>
          ))}
        </div>
        {mode === 'check' && (
          <div className="row">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="nuty: struna.próg"
              style={{ minWidth: 260 }}
            />
            {Object.entries(PRESETS).map(([name, notes]) => (
              <button key={name} onClick={() => setText(notes)}>
                {name}
              </button>
            ))}
          </div>
        )}
        {mode === 'wait' && (
          <div className="row mono" data-testid="wait">
            <span>
              {song.title}: uderzenie {beat + 1}/{song.beats.length}
            </span>
            <span className="muted">
              teraz {fmtNotes(song.beats[beat]?.notes ?? [])}
            </span>
            <button onClick={() => step(-1)}>←</button>
            <button onClick={() => step(1)}>→</button>
          </div>
        )}
        {expected && (
          <div className="notes">
            {expected.map((n, i) => {
              const r =
                last && (mode !== 'wait' || last.id === beat)
                  ? last.notes[i]
                  : null
              return (
                <span
                  key={i}
                  className={`note mono${r?.heard ? ' heard' : ''}`}
                >
                  {n.string}.{n.fret}{' '}
                  {noteName(tuning.open[n.string - 1] + n.fret)}
                  {r?.covered ? ' (okt.)' : ''}
                </span>
              )
            })}
          </div>
        )}
        {last && mode !== 'listen' && (
          <div className="row">
            <span className="verdict" data-testid="verdict">
              {last.verdict}
            </span>
            <span className="muted mono">
              {last.latencyMs !== null ? `${last.latencyMs.toFixed(0)} ms` : ''}
              {last.extra.length
                ? ` · obce: ${last.extra.map(noteName).join(' ')}`
                : ''}
            </span>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="row mono muted">
          <span>
            werdykty:{' '}
            {Object.entries(counts)
              .map(([k, v]) => `${k} ${v}`)
              .join(', ') || '-'}
          </span>
          <span>
            opóźnienie p50 {lat.length ? lat[lat.length >> 1].toFixed(0) : '-'}{' '}
            ms, p90{' '}
            {lat.length ? lat[Math.floor(lat.length * 0.9)].toFixed(0) : '-'} ms
          </span>
        </div>
        <div className="log mono">
          {mode === 'listen'
            ? heard.map((h, i) => (
                <div key={i}>
                  {(h.onsetMs / 1000).toFixed(2)} s ·{' '}
                  {h.heard
                    .map(
                      (p) =>
                        `${noteName(p.midi)}${p.cents === null ? '' : `${p.cents >= 0 ? '+' : ''}${p.cents.toFixed(0)}c`}`,
                    )
                    .join(' ')}
                </div>
              ))
            : results.map((r, i) => (
                <div key={i}>
                  #{r.id} {r.verdict}{' '}
                  {r.notes
                    .map((n) => `${noteName(n.midi)}${n.heard ? '+' : '-'}`)
                    .join(' ')}
                  {r.latencyMs !== null
                    ? ` · ${r.latencyMs.toFixed(0)} ms`
                    : ''}
                </div>
              ))}
        </div>
      </section>
    </main>
  )
}
