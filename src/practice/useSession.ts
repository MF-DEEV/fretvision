import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import type { NoteCheck } from '../hand/fingerCheck'
import {
  MIN_SESSION_MS,
  recordOf,
  type SessionEnd,
  saveSession,
} from '../progress/progress'
import {
  type AudioVerdict,
  SessionRecorder,
  type SessionSummary,
} from '../progress/session'
import type { LoopRange } from '../song/clock'
import type { Song } from '../song/score'
import type { Practice } from '../song/usePractice'
import { beatReady } from './waitConfirm'

export type ShownSummary = {
  end: 'song' | 'loop'
  summary: SessionSummary
  ms: number
  tempo: number
  loop: LoopRange | null
}

// beats with notes inside the loop: a loop pass is full when it played all of them
function loopBeats(song: Song | null, loop: LoopRange | null): number[] {
  if (!song || !loop) return []
  return song.beats
    .filter((b) => b.notes.length && b.bar >= loop.first && b.bar <= loop.last)
    .map((b) => b.index)
}

// Records the practice session as it happens and ends it at the end of the song, or on
// a pause after at least one full pass of the loop; then it is saved to the song's
// history and its summary shown. A session left unfinished (another song, back to the
// library, the tab closed) is saved too when it lasted long enough.
export function useSession({
  songId,
  song,
  practice,
  soundId,
  micLive,
  fingerChecks,
  tempo,
}: {
  songId: string | undefined
  song: Song | null
  practice: Pick<Practice, 'view' | 'clock' | 'notesRef' | 'loop'>
  soundId: number
  micLive: boolean
  fingerChecks: RefObject<readonly NoteCheck[] | null>
  tempo: number
}) {
  const [recorder] = useState(() => new SessionRecorder())
  const [shown, setShown] = useState<ShownSummary | null>(null)
  const { view, clock, notesRef, loop } = practice
  const latest = useRef({ tempo, loop, songId })
  useEffect(() => {
    latest.current = { tempo, loop, songId }
  })

  const commit = useCallback(
    (end: SessionEnd, id: string | undefined) => {
      const summary = recorder.summary()
      const ms = recorder.playMs
      const { tempo, loop } = latest.current
      const worth = end === 'stop' ? ms >= MIN_SESSION_MS : summary.visits > 0
      if (id && worth)
        saveSession(
          id,
          recordOf(summary, {
            at: Date.now(),
            ms,
            tempo,
            loop: loop ? [loop.first, loop.last] : null,
            end,
          }),
        )
      recorder.reset()
      return worth ? { summary, ms, tempo, loop } : null
    },
    [recorder],
  )

  const finish = useCallback(
    (end: 'song' | 'loop') => {
      const done = commit(end, latest.current.songId)
      if (done) setShown({ end, ...done })
    },
    [commit],
  )

  // beat visits, loop passes, the end of the song and a pause in a loop
  const seen = useRef({ wraps: view.wraps, ends: view.ends, playing: false })
  const loopKey = loop ? `${loop.first}-${loop.last}` : ''
  useEffect(() => {
    const s = seen.current
    const wasPlaying = s.playing
    s.playing = view.playing
    if (view.wraps !== s.wraps) {
      s.wraps = view.wraps
      recorder.wrap(loopBeats(song, clock.loop))
    }
    if (view.ends !== s.ends) {
      s.ends = view.ends
      recorder.close()
      return finish('song')
    }
    if (wasPlaying && !view.playing && clock.loop && recorder.fullPasses > 0) {
      recorder.close()
      return finish('loop')
    }
    const beat = song?.beats[view.beat]
    if (!beat || !view.playing || view.counting || !beat.notes.length)
      return recorder.close()
    recorder.visit({
      id: soundId,
      beat: beat.index,
      bar: beat.bar,
      fretted: beat.notes.some((n) => n.fret > 0),
      micLive,
    })
  }, [view, soundId, song, clock, micLive, recorder, finish])

  // a new loop or a jump: the pass so far no longer covers the loop
  useEffect(() => recorder.breakPass(), [loopKey, recorder])

  // playing time and what the fingers show, every frame
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = now - last
      last = now
      if (clock.phase === 'paused') return
      // a hidden tab stops the frames: never count that gap as playing
      recorder.addTime(Math.min(dt, 250))
      if (clock.phase !== 'playing') return
      const checks = fingerChecks.current
      if (!checks?.length) return
      recorder.fingers(
        beatReady(checks, notesRef.current?.now ?? []),
        checks.some((c) => c.at !== null),
      )
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [clock, recorder, fingerChecks, notesRef])

  // leaving the song (or the tab) keeps an unfinished session that lasted long enough
  useEffect(() => {
    const id = songId
    const onHide = () => commit('stop', id)
    window.addEventListener('pagehide', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      commit('stop', id)
    }
  }, [songId, commit])

  const onSound = useCallback(
    (id: number, verdict: AudioVerdict) => recorder.audio(id, verdict),
    [recorder],
  )

  const close = useCallback(() => setShown(null), [])

  return { summary: shown, close, onSound }
}
