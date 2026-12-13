// The guitar's tuning learned from what is played, for a player who skipped the
// calibration: an offset several notes agree on is applied at once (with undo), two
// notes ask first, one note replayed only suggests tuning; cents are corrected quietly
import { useCallback, useEffect, useRef, useState } from 'react'
import { transposeTuning, TuningWatch } from '../audio/autoTuning'
import { midiOf } from '../audio/pitch'
import type { Tuning } from '../audio/tuning'
import type { NoteCheckResult } from '../audio/useNoteCheck'
import { tuningStore } from '../settings/store'

export type TuningNote =
  | { kind: 'applied'; semitones: number; before: Tuning }
  | { kind: 'ask'; semitones: number; cents: number }
  | { kind: 'tune'; semitones: number; expected: number; heard: number }

const SHOW_MS = 9000

export function useTuningWatch(tuning: Tuning) {
  const watch = useRef<TuningWatch | null>(null)
  watch.current ??= new TuningWatch()
  const declined = useRef(new Set<number>())
  const [note, setNote] = useState<TuningNote | null>(null)

  // a tuning changed anywhere (here, calibration, reset) starts the watch over
  const key = `${tuning.open.join(',')}@${tuning.cents}`
  useEffect(() => {
    watch.current?.reset()
  }, [key])

  const apply = useCallback((semitones: number, cents: number) => {
    const before = tuningStore.get()
    tuningStore.set(transposeTuning(before, semitones, cents))
    setNote({ kind: 'applied', semitones, before })
  }, [])

  const onResult = useCallback(
    (r: NoteCheckResult) => {
      // judged against an older tuning (still in flight when it changed)
      const now = tuningStore.get().open
      if (r.notes.some((n) => n.string && n.midi !== midiOf(n, now))) return
      const g = watch.current?.add({
        verdict: r.verdict,
        expected: r.notes.map((n) => n.midi),
        heard: r.heard,
      })
      if (r.verdict === 'hit')
        setNote((n) => (n?.kind === 'applied' ? n : null))
      if (!g) return
      if (g.semitones === 0) {
        tuningStore.set((t) => transposeTuning(t, 0, g.cents))
        return
      }
      if (declined.current.has(g.semitones)) return
      if (g.sure) apply(g.semitones, g.cents)
      else if (g.notes >= 2)
        setNote({ kind: 'ask', semitones: g.semitones, cents: g.cents })
      else if (g.example)
        setNote({ kind: 'tune', semitones: g.semitones, ...g.example })
    },
    [apply],
  )

  const accept = useCallback(() => {
    if (note?.kind === 'ask') apply(note.semitones, note.cents)
  }, [note, apply])
  const undo = useCallback(() => {
    if (note?.kind !== 'applied') return
    declined.current.add(note.semitones)
    tuningStore.set(note.before)
    setNote(null)
  }, [note])
  const dismiss = useCallback(() => {
    if (note && note.kind !== 'applied') declined.current.add(note.semitones)
    setNote(null)
  }, [note])

  // the "applied" message goes away by itself
  useEffect(() => {
    if (note?.kind !== 'applied') return
    const t = setTimeout(() => setNote(null), SHOW_MS)
    return () => clearTimeout(t)
  }, [note])

  const clear = useCallback(() => setNote(null), [])

  return { note, onResult, accept, undo, dismiss, clear }
}
