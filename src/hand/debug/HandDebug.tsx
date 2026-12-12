// Dev page for F6: neck tracking + fretting-hand fingertips + finger verdicts, with
// timing numbers for the main thread, the neck tracker and the hand landmarker
import { useEffect, useRef, useState } from 'react'
import { useCamera } from '../../media/useCamera'
import type { Fingered } from '../../song/fingering'
import type { NotesToShow } from '../../vision/drawOverlay'
import { type NeckLock, useFretDetection } from '../../vision/useFretDetection'
import { drawFingerFrame } from '../drawHand'
import type { NoteCheck } from '../fingerCheck'
import { useFingerCheck } from '../useFingerCheck'

const n = (string: number, fret: number, finger: number): Fingered => ({
  string,
  fret,
  finger,
})

// classical fingerings, strings 1 = high E .. 6 = low E
const CHORDS: Record<string, Fingered[]> = {
  brak: [],
  C: [n(5, 3, 3), n(4, 2, 2), n(2, 1, 1)],
  Am: [n(4, 2, 2), n(3, 2, 3), n(2, 1, 1)],
  E: [n(5, 2, 2), n(4, 2, 3), n(3, 1, 1)],
  Em: [n(5, 2, 2), n(4, 2, 3)],
  D: [n(3, 2, 1), n(2, 3, 3), n(1, 2, 2)],
  G: [n(6, 3, 2), n(5, 2, 1), n(1, 3, 4)],
}

const params = new URLSearchParams(location.search)
// ?hands=main runs the landmarker on the page, ?hands=off skips it (baseline timing)
const HANDS = params.get('hands')
const WHERE = HANDS === 'main' ? 'main' : 'worker'
const HANDS_ON = HANDS !== 'off'
const PHASE_TEXT: Record<string, string> = {
  searching: 'szukam',
  locked: 'złapany',
  unsure: 'niepewny',
}

export type HandStats = {
  where: 'worker' | 'main'
  phase: string
  neckHz: number
  handHz: number | null
  handMs: number | null
  delegate: string | null
  ui: {
    frames: number
    meanMs: number
    p95Ms: number
    maxMs: number
    over25: number
  }
  tips: { finger: number; string: number; fret: number; onBoard: boolean }[]
  checks: { note: string; verdict: string }[]
}

declare global {
  interface Window {
    __handStats?: HandStats
  }
}

const VERDICT_TEXT: Record<NoteCheck['verdict'], string> = {
  correct: 'dobrze',
  'wrong-place': 'źle',
  missing: 'brak',
}

export default function HandDebug() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const debugRef = useRef<HTMLCanvasElement>(null)
  const [mirror, setMirror] = useState(true)
  const [chord, setChord] = useState(params.get('chord') ?? 'C')
  const [fretHand, setFretHand] = useState<'Left' | 'Right'>('Left')
  const [stats, setStats] = useState<HandStats | null>(null)
  const { state, cameras, activeId, selectCamera } = useCamera()
  const live = state.status === 'live'
  const notesRef = useRef<NotesToShow | null>(null)
  const mirrorRef = useRef(mirror)
  const neckRef = useRef<NeckLock | null>(null)

  const fingers = useFingerCheck(videoRef, live && HANDS_ON, {
    neck: neckRef,
    notes: notesRef,
    fretHand,
    where: WHERE,
    mainIntervalMs: 66,
  })
  const { checks, frame } = fingers
  const detection = useFretDetection(videoRef, overlayRef, live, {
    notes: notesRef,
    mirror: mirrorRef,
    neck: neckRef,
    checks,
  })

  useEffect(() => {
    mirrorRef.current = mirror
  }, [mirror])

  useEffect(() => {
    notesRef.current = { now: CHORDS[chord] ?? [], next: [], progress: 0 }
  }, [chord])

  useEffect(() => {
    const video = videoRef.current
    if (video) video.srcObject = state.status === 'live' ? state.stream : null
  }, [state])

  // debug layer + timing, every display frame
  const detRef = useRef(detection)
  const fingerState = useRef(fingers.state)
  useEffect(() => {
    detRef.current = detection
    fingerState.current = fingers.state
  })
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let lastStats = last
    const gaps: number[] = []
    const neckTimes: number[] = []
    let lastNeckT = -1
    const loop = (now: number) => {
      gaps.push(now - last)
      if (gaps.length > 300) gaps.shift()
      last = now
      const neck = neckRef.current
      if (neck && neck.t !== lastNeckT) {
        lastNeckT = neck.t
        neckTimes.push(now)
      }
      while (neckTimes.length && now - neckTimes[0] > 2000) neckTimes.shift()
      const canvas = debugRef.current
      const video = videoRef.current
      const ctx = canvas?.getContext('2d')
      if (canvas && ctx && video && video.videoWidth) {
        if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth
        if (canvas.height !== video.videoHeight)
          canvas.height = video.videoHeight
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        if (frame.current)
          drawFingerFrame(ctx, frame.current, mirrorRef.current)
      }
      if (now - lastStats > 500) {
        lastStats = now
        const sorted = [...gaps].sort((a, b) => a - b)
        const det = detRef.current
        const fs = fingerState.current
        const s: HandStats = {
          where: WHERE,
          phase: det.status === 'running' ? det.phase : det.status,
          neckHz:
            neckTimes.length > 1
              ? Math.round(
                  ((neckTimes.length - 1) /
                    ((neckTimes.at(-1)! - neckTimes[0]) / 1000)) *
                    10,
                ) / 10
              : 0,
          handHz: fs.status === 'running' ? fs.rate : null,
          handMs: fs.status === 'running' ? fs.ms : null,
          delegate: fs.status === 'running' ? fs.delegate : fs.status,
          ui: {
            frames: gaps.length,
            meanMs:
              Math.round((gaps.reduce((a, b) => a + b, 0) / gaps.length) * 10) /
              10,
            p95Ms:
              Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10,
            maxMs: Math.round(sorted.at(-1)! * 10) / 10,
            over25: gaps.filter((g) => g > 25).length,
          },
          tips: (frame.current?.tips ?? []).map((t) => ({
            finger: t.finger,
            string: t.string,
            fret: t.fret,
            onBoard: t.onBoard,
          })),
          checks: (checks.current ?? []).map((c) => ({
            note: `${c.note.finger}@s${c.note.string}f${c.note.fret}`,
            verdict: c.verdict,
          })),
        }
        window.__handStats = s
        setStats(s)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [checks, frame])

  return (
    <div className="hd">
      <header className="hd-bar">
        <strong>ręka · F6</strong>
        <label>
          Kamera{' '}
          <select
            value={activeId ?? ''}
            onChange={(e) => selectCamera(e.target.value)}
          >
            {cameras.map((c) => (
              <option key={c.deviceId} value={c.deviceId}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Chwyt{' '}
          <select
            value={chord}
            onChange={(e) => setChord(e.target.value)}
            data-testid="chord"
          >
            {Object.keys(CHORDS).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Ręka na gryfie{' '}
          <select
            value={fretHand}
            onChange={(e) => setFretHand(e.target.value as 'Left' | 'Right')}
          >
            <option value="Left">lewa</option>
            <option value="Right">prawa</option>
          </select>
        </label>
        <button
          type="button"
          aria-pressed={mirror}
          onClick={() => setMirror((m) => !m)}
        >
          Lustro {mirror ? 'wł.' : 'wył.'}
        </button>
        <span className="hd-mode">tryb: {HANDS_ON ? WHERE : 'bez ręki'}</span>
      </header>

      <main className="hd-main">
        <div className={mirror ? 'hd-stage mirrored' : 'hd-stage'}>
          <video ref={videoRef} autoPlay playsInline muted />
          <canvas ref={overlayRef} />
          <canvas ref={debugRef} />
        </div>
        <aside className="hd-side">
          <dl>
            <dt>Gryf</dt>
            <dd data-testid="phase">
              {stats ? (PHASE_TEXT[stats.phase] ?? stats.phase) : '-'}
            </dd>
            <dt>Gryf / s</dt>
            <dd data-testid="neck-hz">{stats?.neckHz ?? '-'}</dd>
            <dt>Ręka</dt>
            <dd data-testid="hand">
              {stats?.delegate ?? '-'}
              {stats?.handMs != null ? ` ${stats.handMs} ms` : ''}
            </dd>
            <dt>Ręka / s</dt>
            <dd data-testid="hand-hz">{stats?.handHz ?? '-'}</dd>
            <dt>Klatka UI</dt>
            <dd data-testid="ui">
              {stats
                ? `śr. ${stats.ui.meanMs} · p95 ${stats.ui.p95Ms} · maks. ${stats.ui.maxMs} ms`
                : '-'}
            </dd>
          </dl>
          <h2>Palce</h2>
          <ul data-testid="tips">
            {stats?.tips.map((t) => (
              <li key={t.finger}>
                {t.finger}:{' '}
                {t.onBoard
                  ? `struna ${t.string}, próg ${t.fret}`
                  : 'poza gryfem'}
              </li>
            ))}
          </ul>
          <h2>Chwyt {chord}</h2>
          <ul data-testid="checks">
            {stats?.checks.map((c) => (
              <li key={c.note}>
                {c.note}: {VERDICT_TEXT[c.verdict as NoteCheck['verdict']]}
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </div>
  )
}
