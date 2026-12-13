import { useCallback, useEffect, useRef, useState } from 'react'
import type { HeardEvent } from '../audio/useNoteCheck'
import { useNoteCheck } from '../audio/useNoteCheck'
import { STANDARD, type Tuning } from '../audio/tuning'
import type { Calibrating } from '../practice/TuningControl'
import { TuningCalibration } from '../practice/tuningSetting'
import { tuningStore, useTuning } from './store'

// Tuning calibration away from the practice screen (settings in the library, first-run
// wizard): listens on a microphone stream of its own, the same steps as in practice
// (pluck or strum the open strings, saved once all six were heard)
export function useCalibration(stream: MediaStream | null) {
  const tuning = useTuning()
  const calibRef = useRef<TuningCalibration | null>(null)
  const [calibrating, setCalibrating] = useState<Calibrating | null>(null)
  const [saved, setSaved] = useState<Tuning | null>(null)

  const save = useCallback((t: Tuning) => {
    tuningStore.set(t)
    setSaved(t)
  }, [])
  const end = useCallback(() => {
    calibRef.current = null
    setCalibrating(null)
  }, [])

  const onHeard = useCallback(
    (e: HeardEvent) => {
      const cal = calibRef.current
      if (!cal) return
      cal.add(e.heard)
      const est = cal.estimate()
      const strings = est?.perString.filter((m) => m !== null).length ?? 0
      if (est && strings === 6) {
        save(est.tuning)
        end()
      } else setCalibrating({ strings, preview: est?.tuning ?? null })
    },
    [save, end],
  )

  const sound = useNoteCheck(stream, null, { tuning, onHeard })

  const start = useCallback(() => {
    calibRef.current = new TuningCalibration(tuning.cents)
    setSaved(null)
    setCalibrating({ strings: 0, preview: null })
  }, [tuning.cents])

  const saveNow = useCallback(() => {
    const est = calibRef.current?.estimate()
    if (est) save(est.tuning)
    end()
  }, [save, end])

  const standard = useCallback(() => save(STANDARD), [save])

  // leaving mid-calibration (Dalej, Pomiń, closing the wizard) keeps what was already
  // measured from three strings up; Anuluj clears it first
  useEffect(
    () => () => {
      const est = calibRef.current?.estimate()
      const strings = est?.perString.filter((m) => m !== null).length ?? 0
      if (est && strings >= 3) tuningStore.set(est.tuning)
    },
    [],
  )

  return {
    tuning,
    calibrating,
    saved, // the tuning saved by the last calibration here
    start,
    save: saveNow,
    cancel: end,
    standard,
    listening: sound.state,
  }
}
