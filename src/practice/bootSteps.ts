// Rows of the practice boot card: what is starting and how far along it is
import type { FingerCheckState } from '../hand/useFingerCheck'
import type { Messages } from '../i18n'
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

// megabytes with the language's decimal mark: "7,8" in Polish, "7.8" in English, "44"
const mb = (bytes: number, decimal: string) =>
  (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0).replace('.', decimal)

function modelStep(
  id: string,
  label: string,
  s: DetectionState | FingerCheckState,
  enabled: boolean, // the neck toggle; off models wait for the camera when it is on
  t: Messages,
): Step {
  const b = t.boot
  switch (s.status) {
    case 'off':
      return enabled
        ? { id, label, state: 'wait', text: b.modelWaiting }
        : { id, label, state: 'off', text: b.modelOff }
    case 'missing':
      return { id, label, state: 'fail', text: b.modelMissing }
    case 'error':
      return { id, label, state: 'fail', text: b.modelFailed }
    case 'running':
      return { id, label, state: 'done', text: b.modelReady }
    case 'loading': {
      if (s.loaded === undefined)
        return { id, label, state: 'wait', text: b.modelWaiting }
      const total = s.total ?? null
      const p = fraction(s.loaded, total)
      if (p !== null && p >= 1)
        return { id, label, state: 'busy', text: b.modelStarting, progress: 1 }
      return {
        id,
        label,
        state: 'busy',
        text: p === null ? b.modelDownloading : `${Math.floor(p * 100)}%`,
        progress: p,
        size: total
          ? `${mb(s.loaded, t.decimal)} / ${mb(total, t.decimal)} MB`
          : `${mb(s.loaded, t.decimal)} MB`,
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
  t,
}: {
  camera: CameraState
  detection: DetectionState
  hand: FingerCheckState
  song: SongLoad
  neck: boolean // models run only with the neck overlay on
  t: Messages
}): Step[] {
  const b = t.boot
  const cam: Step =
    camera.status === 'live'
      ? { id: 'camera', label: b.camera, state: 'done', text: b.cameraReady }
      : camera.status === 'error'
        ? { id: 'camera', label: b.camera, state: 'fail', text: b.cameraFailed }
        : {
            id: 'camera',
            label: b.camera,
            state: 'busy',
            text: b.cameraStarting,
          }
  const tab: Step =
    song.status === 'ready'
      ? { id: 'song', label: b.tab, state: 'done', text: b.tabReady }
      : song.status === 'error'
        ? { id: 'song', label: b.tab, state: 'fail', text: b.tabMissing }
        : { id: 'song', label: b.tab, state: 'busy', text: b.tabLoading }
  return [
    cam,
    tab,
    modelStep('neck', b.neckModel, detection, neck, t),
    modelStep('hand', b.handModel, hand, neck, t),
  ]
}
