import { useEffect, useRef, useState } from 'react'
import { loadString, saveString } from './media/storage'
import { useCamera } from './media/useCamera'
import { useMicLevel } from './media/useMicLevel'
import { useVideoFps } from './media/useVideoFps'
import {
  type DetectionState,
  useFretDetection,
} from './vision/useFretDetection'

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
  const detection = useFretDetection(videoRef, overlayRef, live && neck)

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
