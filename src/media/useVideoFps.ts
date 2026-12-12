import { type RefObject, useEffect, useState } from 'react'

// Counts frames the camera actually delivers, not browser repaints
export function useVideoFps(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
): number | null {
  const [fps, setFps] = useState<number | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!active || !video) {
      setFps(null)
      return
    }
    let frames = 0
    let windowStart = performance.now()
    let handle = 0
    let stopped = false
    const hasRvfc = 'requestVideoFrameCallback' in video

    const count = () => {
      if (stopped) return
      frames++
      const now = performance.now()
      if (now - windowStart >= 1000) {
        setFps(Math.round((frames * 1000) / (now - windowStart)))
        frames = 0
        windowStart = now
      }
      handle = hasRvfc
        ? video.requestVideoFrameCallback(count)
        : requestAnimationFrame(count)
    }
    handle = hasRvfc
      ? video.requestVideoFrameCallback(count)
      : requestAnimationFrame(count)

    return () => {
      stopped = true
      if (hasRvfc) video.cancelVideoFrameCallback(handle)
      else cancelAnimationFrame(handle)
    }
  }, [videoRef, active])

  return fps
}
