import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { openMicStream } from '../audio/capture'
import { getT } from '../i18n'
import { mediaErrorMessage, rms, rmsToLevel } from './devices'

export type MicState =
  | { status: 'off' }
  | { status: 'starting' }
  | { status: 'live'; sampleRate: number; stream: MediaStream }
  | { status: 'error'; message: string }

// Writes the live level straight to the meter element, no re-render per frame. The
// stream is shared: the note check listens to the same microphone.
export function useMicLevel(meterRef: RefObject<HTMLElement | null>) {
  const [state, setState] = useState<MicState>({ status: 'off' })
  const cleanupRef = useRef<(() => void) | null>(null)
  const busyRef = useRef(false)
  const unmountedRef = useRef(false)

  const stop = useCallback(() => {
    cleanupRef.current?.()
    cleanupRef.current = null
    setState({ status: 'off' })
  }, [])

  const start = useCallback(async () => {
    if (cleanupRef.current || busyRef.current) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setState({
        status: 'error',
        message: getT().media.noMicApi,
      })
      return
    }
    busyRef.current = true
    setState({ status: 'starting' })
    // created inside the click so autoplay rules never leave it suspended
    const ctx = new AudioContext()
    void ctx.resume()
    try {
      // raw signal: browser voice processing would distort guitar notes
      const stream = await openMicStream()
      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        void ctx.close()
        return
      }
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      ctx.createMediaStreamSource(stream).connect(analyser)
      const buf = new Float32Array(analyser.fftSize)
      let raf = 0
      let smooth = 0
      const tick = () => {
        analyser.getFloatTimeDomainData(buf)
        const level = rmsToLevel(rms(buf))
        // fast attack, slow release
        smooth = level > smooth ? level : smooth * 0.92 + level * 0.08
        if (meterRef.current)
          meterRef.current.style.transform = `scaleX(${smooth.toFixed(3)})`
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)

      const onEnded = () => {
        cleanupRef.current?.()
        cleanupRef.current = null
        setState({ status: 'error', message: getT().media.micLost })
      }
      stream.getAudioTracks()[0]?.addEventListener('ended', onEnded)

      cleanupRef.current = () => {
        cancelAnimationFrame(raf)
        stream.getTracks().forEach((t) => t.stop())
        void ctx.close()
        if (meterRef.current) meterRef.current.style.transform = 'scaleX(0)'
      }
      setState({ status: 'live', sampleRate: ctx.sampleRate, stream })
    } catch (err) {
      void ctx.close()
      if (!unmountedRef.current)
        setState({
          status: 'error',
          message: mediaErrorMessage(err, getT()),
        })
    } finally {
      busyRef.current = false
    }
  }, [meterRef])

  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      cleanupRef.current?.()
      cleanupRef.current = null
    }
  }, [])

  return { state, start, stop }
}
