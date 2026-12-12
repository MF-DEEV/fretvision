import { useEffect, useRef, useState } from 'react'
import { loadString, saveString } from './media/storage'
import { useCamera } from './media/useCamera'
import { useMicLevel } from './media/useMicLevel'
import { useVideoFps } from './media/useVideoFps'
import {
  type DetectionState,
  useFretDetection,
} from './vision/useFretDetection'
import type { Song } from './song/score'
import { usePractice } from './song/usePractice'

type SongRef = { id: string; title: string }

const MIRROR_KEY = 'fretvision.mirror'
const NECK_KEY = 'fretvision.neck'

function modelText(d: DetectionState): string {
  switch (d.status) {
    case 'off':
      return 'wył.'
    case 'loading':
      return 'ładuję…'
    case 'missing':
      return 'brak pliku'
    case 'error':
      return 'błąd'
    case 'running':
      return d.ms === null ? d.backend : `${d.backend} ${d.ms} ms`
  }
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const [mirror, setMirror] = useState(() => loadString(MIRROR_KEY) !== '0')
  const [neck, setNeck] = useState(() => loadString(NECK_KEY) !== '0')
  const { state, cameras, activeId, selectCamera } = useCamera()
  const mic = useMicLevel(meterRef)
  const live = state.status === 'live'
  const fps = useVideoFps(videoRef, live)
  const [songs, setSongs] = useState<SongRef[]>([])
  const [songId, setSongId] = useState<string | null>(null)
  const [song, setSong] = useState<Song | null>(null)
  const [tempo, setTempo] = useState(60)
  const practice = usePractice(song, tempo)
  const mirrorRef = useRef(mirror)
  const detection = useFretDetection(videoRef, overlayRef, live && neck, {
    notes: practice.notesRef,
    mirror: mirrorRef,
  })

  useEffect(() => {
    mirrorRef.current = mirror
  }, [mirror])

  // songs come from the dev server (songs/public and songs/private)
  useEffect(() => {
    fetch('/api/songs')
      .then((r) => (r.ok ? (r.json() as Promise<SongRef[]>) : []))
      .then((list) => {
        setSongs(list)
        setSongId((id) => id ?? list[0]?.id ?? null)
      })
      .catch(() => setSongs([]))
  }, [])

  useEffect(() => {
    if (!songId) return
    let cancelled = false
    Promise.all([
      fetch(`/api/songs/${songId}`).then((r) => r.text()),
      import('./song/score'),
    ])
      .then(([text, m]) => !cancelled && setSong(m.songFromAlphaTex(text)))
      .catch(() => !cancelled && setSong(null))
    return () => {
      cancelled = true
    }
  }, [songId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'BUTTON') return
      if (e.key === ' ') {
        e.preventDefault()
        practice.toggle()
      } else if (e.key === 'ArrowRight') practice.step(1)
      else if (e.key === 'ArrowLeft') practice.step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [practice])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = state.status === 'live' ? state.stream : null
  }, [state])

  useEffect(() => saveString(MIRROR_KEY, mirror ? '1' : '0'), [mirror])
  useEffect(() => saveString(NECK_KEY, neck ? '1' : '0'), [neck])

  const settings = live ? state.settings : null

  return (
    <div className="app">
      <header className="bar">
        <span className="brand">fretvision</span>

        <label className="field">
          <span>Kamera</span>
          <select
            value={activeId ?? ''}
            onChange={(e) => selectCamera(e.target.value)}
            disabled={cameras.length === 0}
          >
            {cameras.length === 0 && <option value="">brak</option>}
            {cameras.map((c) => (
              <option key={c.deviceId} value={c.deviceId}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="toggle"
          aria-pressed={mirror}
          onClick={() => setMirror((m) => !m)}
        >
          Lustro {mirror ? 'wł.' : 'wył.'}
        </button>

        <button
          type="button"
          className="toggle"
          aria-pressed={neck}
          onClick={() => setNeck((n) => !n)}
        >
          Gryf {neck ? 'wł.' : 'wył.'}
        </button>

        <div className="mic">
          <button
            type="button"
            className="toggle"
            aria-pressed={mic.state.status === 'live'}
            disabled={mic.state.status === 'starting'}
            onClick={() =>
              mic.state.status === 'live' ? mic.stop() : void mic.start()
            }
          >
            Mikrofon {mic.state.status === 'live' ? 'wł.' : 'wył.'}
          </button>
          <div
            className="meter"
            role="meter"
            aria-label="Poziom mikrofonu"
            aria-valuemin={0}
            aria-valuemax={1}
          >
            <div ref={meterRef} className="meter-fill" />
          </div>
        </div>

        <dl className="stats">
          <div>
            <dt>Obraz</dt>
            <dd>
              {settings?.width && settings.height
                ? `${settings.width}×${settings.height}`
                : '-'}
            </dd>
          </div>
          <div>
            <dt>FPS</dt>
            <dd data-testid="fps">{fps ?? '-'}</dd>
          </div>
          <div>
            <dt>Dźwięk</dt>
            <dd>
              {mic.state.status === 'live'
                ? `${Math.round(mic.state.sampleRate / 1000)} kHz`
                : '-'}
            </dd>
          </div>
          <div>
            <dt>Model</dt>
            <dd data-testid="model">{modelText(detection)}</dd>
          </div>
          <div>
            <dt>Gryf</dt>
            <dd data-testid="phase">
              {detection.status === 'running'
                ? {
                    searching: 'szukam',
                    locked: 'złapany',
                    unsure: 'niepewny',
                  }[detection.phase]
                : '-'}
            </dd>
          </div>
        </dl>
      </header>

      <div className="bar practice">
        <label className="field">
          <span>Piosenka</span>
          <select
            value={songId ?? ''}
            onChange={(e) => setSongId(e.target.value)}
            disabled={songs.length === 0}
          >
            {songs.length === 0 && <option value="">brak</option>}
            {songs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="toggle"
          aria-label="Poprzednia nuta"
          onClick={() => practice.step(-1)}
          disabled={!song}
        >
          ◀
        </button>
        <button
          type="button"
          className="toggle"
          aria-pressed={practice.view.playing}
          onClick={practice.toggle}
          disabled={!song}
        >
          {practice.view.playing ? 'Pauza' : 'Start'}
        </button>
        <button
          type="button"
          className="toggle"
          aria-label="Następna nuta"
          onClick={() => practice.step(1)}
          disabled={!song}
        >
          ▶
        </button>
        <label className="field">
          <span>Tempo</span>
          <input
            type="range"
            min={40}
            max={120}
            step={5}
            value={tempo}
            onChange={(e) => setTempo(Number(e.target.value))}
          />
          <span className="num">{tempo}%</span>
        </label>
        <span className="num" data-testid="position">
          {song
            ? `takt ${practice.view.bar}/${song.bars} · ${practice.view.beat + 1}/${song.beats.length}`
            : '-'}
        </span>
      </div>

      <main className="stage">
        <div className={`frame${mirror ? ' mirrored' : ''}`}>
          <video ref={videoRef} autoPlay playsInline muted />
          <canvas ref={overlayRef} className="overlay" aria-hidden="true" />
        </div>

        {state.status === 'starting' && (
          <p className="notice">Włączam kamerę…</p>
        )}
        {state.status === 'error' && (
          <div className="notice error" role="alert">
            <p>{state.message}</p>
            {activeId && (
              <button
                type="button"
                className="toggle"
                onClick={() => selectCamera(activeId)}
              >
                Spróbuj ponownie
              </button>
            )}
          </div>
        )}
        {detection.status === 'running' && detection.phase !== 'locked' && (
          <p className="notice bottom" role="status" aria-live="polite">
            {detection.phase === 'searching'
              ? 'Szukam gryfu…'
              : 'Za szybko, trzymam ostatnią pozycję'}
          </p>
        )}
        {detection.status === 'missing' && (
          <p className="notice bottom">
            Brak modelu gryfu. Wytrenuj go i uruchom ml/export_onnx.py.
          </p>
        )}
        {detection.status === 'error' && (
          <p className="notice error bottom" role="alert">
            Model gryfu: {detection.message}
          </p>
        )}
        {mic.state.status === 'error' && (
          <p className="notice error bottom" role="alert">
            {mic.state.message}
          </p>
        )}
      </main>
    </div>
  )
}
