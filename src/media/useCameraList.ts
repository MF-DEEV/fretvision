import { useCallback, useEffect, useState } from 'react'
import type { CameraInfo } from './devices'
import { pickCamera } from './devices'
import { loadString, saveString } from './storage'
import { CAMERA_KEY, listCameras } from './useCamera'

// The cameras and the one to use, without opening any of them (settings in the
// library). Names stay generic until the browser was allowed to use a camera once.
export function useCameraList(active: boolean) {
  const [cameras, setCameras] = useState<CameraInfo[]>([])
  const [chosen, setChosen] = useState(() => loadString(CAMERA_KEY))

  useEffect(() => {
    if (!active || !navigator.mediaDevices?.enumerateDevices) return
    let cancelled = false
    const refresh = () => {
      listCameras()
        .then((list) => !cancelled && setCameras(list))
        .catch(() => {})
    }
    refresh()
    navigator.mediaDevices.addEventListener?.('devicechange', refresh)
    return () => {
      cancelled = true
      navigator.mediaDevices.removeEventListener?.('devicechange', refresh)
    }
  }, [active])

  const select = useCallback((id: string) => {
    saveString(CAMERA_KEY, id)
    setChosen(id)
  }, [])

  return {
    cameras,
    activeId: pickCamera(cameras, chosen),
    select,
    // listCameras names unnamed ones "Kamera 2" or "Camera 2"
    named: cameras.some((c) => !/^(Kamera|Camera) \d+$/.test(c.label)),
  }
}
