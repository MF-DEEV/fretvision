import { useCallback, useEffect, useRef, useState } from 'react'
import type { NotesToShow } from '../vision/drawOverlay'
import { fingerBeats, type Fingered } from './fingering'
import { beatAt, type Song } from './score'

export type PracticeView = { beat: number; bar: number; playing: boolean }

// Song clock: plays at tempoPct of the written tempo and publishes the notes to show
// through a ref, so the 60 fps overlay never waits for React
export function usePractice(song: Song | null, tempoPct: number) {
  const [view, setView] = useState<PracticeView>({
    beat: 0,
    bar: 1,
    playing: false,
  })
  const notesRef = useRef<NotesToShow | null>(null)
  const timeRef = useRef(0)
  const playingRef = useRef(false)
  const fingered = useRef<Fingered[][]>([])

  const publish = useCallback(
    (t: number, playing: boolean) => {
      if (!song || !song.beats.length) {
        notesRef.current = null
        return
      }
      const i = Math.max(0, beatAt(song, t))
      const b = song.beats[i]
      const progress = playing
        ? Math.min(1, Math.max(0, (t - b.startMs) / b.durationMs))
        : 0
      notesRef.current = {
        now: fingered.current[i] ?? [],
        next: fingered.current[i + 1] ?? [],
        progress,
      }
      setView((v) =>
        v.beat === i && v.playing === playing
          ? v
          : { beat: i, bar: b.bar, playing },
      )
    },
    [song],
  )

  // a new song starts from the top, paused
  const [shownSong, setShownSong] = useState(song)
  if (song !== shownSong) {
    setShownSong(song)
    setView({ beat: 0, bar: 1, playing: false })
  }
  useEffect(() => {
    fingered.current = song ? fingerBeats(song.beats) : []
    timeRef.current = 0
    playingRef.current = false
    notesRef.current = song?.beats.length
      ? {
          now: fingered.current[0],
          next: fingered.current[1] ?? [],
          progress: 0,
        }
      : null
  }, [song])

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = now - last
      last = now
      if (playingRef.current && song) {
        timeRef.current += (dt * tempoPct) / 100
        if (timeRef.current >= song.lengthMs) {
          timeRef.current = 0 // loop the song
        }
        publish(timeRef.current, true)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [song, tempoPct, publish])

  const toggle = useCallback(() => {
    playingRef.current = !playingRef.current
    publish(timeRef.current, playingRef.current)
  }, [publish])

  const step = useCallback(
    (dir: 1 | -1) => {
      if (!song) return
      const i = Math.max(0, beatAt(song, timeRef.current))
      const j = Math.min(song.beats.length - 1, Math.max(0, i + dir))
      timeRef.current = song.beats[j].startMs
      publish(timeRef.current, playingRef.current)
    },
    [song, publish],
  )

  return { view, notesRef, toggle, step }
}
