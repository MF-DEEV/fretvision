import { useCallback, useEffect, useState } from 'react'
import { getT } from '../i18n'
import { type CameraInfo, mediaErrorMessage, pickCamera } from './devices'
import { loadString, saveString } from './storage'

export const CAMERA_KEY = 'fretvision.cameraId'
const STORAGE_KEY = CAMERA_KEY

export type CameraState =
  | { status: 'starting' }
  | { status: 'live'; stream: MediaStream; settings: MediaTrackSettings }
  | { status: 'error'; message: string }

export async function listCameras(): Promise<CameraInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices
    .filter((d) => d.kind === 'videoinput' && d.deviceId)
    .map((d, i) => ({
      deviceId: d.deviceId,
      label: d.label || getT().media.cameraN(i + 1),
    }))
}

async function openCamera(deviceId: string | null): Promise<MediaStream> {
  const base: MediaTrackConstraints = {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 60 },
  }
  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: { ...base, deviceId: { exact: deviceId } },
        audio: false,
      })
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      if (name !== 'OverconstrainedError' && name !== 'NotFoundError') throw err
    }
  }
  return navigator.mediaDevices.getUserMedia({ video: base, audio: false })
}

const hasCameraApi = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

const stopStream = (s: MediaStream | null) =>
  s?.getTracks().forEach((t) => t.stop())

export function useCamera() {
  const [cameras, setCameras] = useState<CameraInfo[]>([])
  // null = let the hook choose (saved device, then iPhone, then first)
  const [deviceId, setDeviceId] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<CameraState>(() =>
    hasCameraApi()
      ? { status: 'starting' }
      : {
          status: 'error',
          message: getT().media.noCameraApi,
        },
  )

  useEffect(() => {
    if (!hasCameraApi()) return
    let cancelled = false
    let stream: MediaStream | null = null

    async function run() {
      try {
        const saved = loadString(STORAGE_KEY)
        stream = await openCamera(deviceId ?? saved)
        if (cancelled) return stopStream(stream)
        const track = stream.getVideoTracks()[0]
        const actualId = track.getSettings().deviceId ?? null
        const list = await listCameras()
        if (cancelled) return stopStream(stream)
        setCameras(list)

        if (deviceId === null) {
          const preferred = pickCamera(list, saved)
          if (preferred && actualId && preferred !== actualId) {
            stopStream(stream)
            stream = null
            setDeviceId(preferred)
            return
          }
        }
        if (actualId) saveString(STORAGE_KEY, actualId)
        track.addEventListener('ended', () => {
          if (!cancelled)
            setState({
              status: 'error',
              message: getT().media.cameraLost,
            })
        })
        setState({ status: 'live', stream, settings: track.getSettings() })
      } catch (err) {
        if (!cancelled)
          setState({
            status: 'error',
            message: mediaErrorMessage(err, getT()),
          })
      }
    }

    void run()
    return () => {
      cancelled = true
      stopStream(stream)
    }
  }, [deviceId, attempt])

  // keep the list fresh when an iPhone connects or disconnects
  useEffect(() => {
    const md = navigator.mediaDevices
    if (!md?.addEventListener) return
    const onChange = () => {
      listCameras()
        .then(setCameras)
        .catch(() => {})
    }
    md.addEventListener('devicechange', onChange)
    return () => md.removeEventListener('devicechange', onChange)
  }, [])

  const selectCamera = useCallback((id: string) => {
    if (!hasCameraApi()) return
    setState({ status: 'starting' })
    setDeviceId(id)
    setAttempt((a) => a + 1)
  }, [])

  const activeId = state.status === 'live' ? state.settings.deviceId : deviceId

  return { state, cameras, activeId: activeId ?? null, selectCamera }
}
