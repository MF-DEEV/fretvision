// Rows of the practice boot card: what is starting and how far along it is
import type { FingerCheckState } from '../hand/useFingerCheck'
import { fraction } from '../media/fetchBytes'
import type { CameraState } from '../media/useCamera'
import type { DetectionState } from '../vision/useFretDetection'
import type { SongLoad } from './useSong'

export type Step = {
  id: string
  label: string
  state: 'wait' | 'busy' | 'done' | 'off' | 'fail'
  text: string
  progress?: number | null // 0..1 while downloading
  size?: string
}

// megabytes with a Polish decimal comma: "7,8", "44"
const mb = (bytes: number) =>
  (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0).replace('.', ',')

function modelStep(
  id: string,
  label: string,
  s: DetectionState | FingerCheckState,
  enabled: boolean, // the neck toggle; off models wait for the camera when it is on
): Step {
  switch (s.status) {
    case 'off':
      return enabled
        ? { id, label, state: 'wait', text: 'czekam' }
        : { id, label, state: 'off', text: 'wyłączony' }
    case 'missing':
      return { id, label, state: 'fail', text: 'brak pliku' }
    case 'error':
      return { id, label, state: 'fail', text: 'nie działa' }
    case 'running':
      return { id, label, state: 'done', text: 'gotowy' }
    case 'loading': {
      if (s.loaded === undefined)
        return { id, label, state: 'wait', text: 'czekam' }
      const total = s.total ?? null
      const p = fraction(s.loaded, total)
      if (p !== null && p >= 1)
        return { id, label, state: 'busy', text: 'uruchamiam', progress: 1 }
      return {
        id,
        label,
        state: 'busy',
        text: p === null ? 'pobieram' : `${Math.floor(p * 100)}%`,
        progress: p,
        size: total
          ? `${mb(s.loaded)} / ${mb(total)} MB`
          : `${mb(s.loaded)} MB`,
      }
    }
  }
}

export function bootSteps({
  camera,
  detection,
  hand,
  song,
  neck,
}: {
  camera: CameraState
  detection: DetectionState
  hand: FingerCheckState
  song: SongLoad
  neck: boolean // models run only with the neck overlay on
}): Step[] {
  const cam: Step =
    camera.status === 'live'
      ? { id: 'camera', label: 'Kamera', state: 'done', text: 'gotowa' }
      : camera.status === 'error'
        ? { id: 'camera', label: 'Kamera', state: 'fail', text: 'nie działa' }
        : { id: 'camera', label: 'Kamera', state: 'busy', text: 'włączam' }
  const tab: Step =
    song.status === 'ready'
      ? { id: 'song', label: 'Tabulatura', state: 'done', text: 'gotowa' }
      : song.status === 'error'
        ? { id: 'song', label: 'Tabulatura', state: 'fail', text: 'brak' }
        : { id: 'song', label: 'Tabulatura', state: 'busy', text: 'wczytuję' }
  return [
    cam,
    tab,
    modelStep('neck', 'Model gryfu', detection, neck),
    modelStep('hand', 'Model dłoni', hand, neck),
  ]
}
