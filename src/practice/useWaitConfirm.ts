import { type RefObject, useEffect } from 'react'
import type { NoteCheck } from '../hand/fingerCheck'
import type { Practice } from '../song/usePractice'
import { beatReady, ReadyTimer } from './waitConfirm'

// Wait mode with the finger check: once every note of the beat the clock waits on has
// looked right for a moment, the beat counts as played
export function useWaitConfirm(
  practice: Pick<Practice, 'clock' | 'notesRef' | 'confirmBeat' | 'waitMode'>,
  checks: RefObject<readonly NoteCheck[] | null>,
) {
  const { clock, notesRef, confirmBeat, waitMode } = practice
  useEffect(() => {
    if (!waitMode) return
    const timer = new ReadyTimer()
    let raf = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const held = clock.holding
      const ready =
        held !== null && beatReady(checks.current, notesRef.current?.now ?? [])
      if (timer.update(held, ready, now)) {
        timer.reset()
        confirmBeat()
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [waitMode, clock, notesRef, confirmBeat, checks])
}
