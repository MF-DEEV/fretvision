import { useCallback, useEffect, useRef, useState } from 'react'
import { loadString, saveString } from '../media/storage'
import type { NotesToShow } from '../vision/drawOverlay'
import { type CountIn, type LoopRange, PracticeClock } from './clock'
import { fingerBeats, type Fingered } from './fingering'
import { Metronome } from './metronome'
import { barEndMs, type Song } from './score'

export type PracticeView = {
  beat: number
  bar: number
  playing: boolean
  counting: CountIn | null // the count-in beat while counting in
  holding: boolean // wait mode: the clock waits for the player
  ends: number // times the song played to its end (it then stops at the top)
  wraps: number // loop passes completed
}

const COUNT_IN_KEY = 'fretvision.countIn'
const METRONOME_KEY = 'fretvision.metronome'
const WAIT_KEY = 'fretvision.wait'

const START: PracticeView = {
  beat: 0,
  bar: 1,
  playing: false,
  counting: null,
  holding: false,
  ends: 0,
  wraps: 0,
}

const sameView = (a: PracticeView, b: PracticeView) =>
  a.beat === b.beat &&
  a.bar === b.bar &&
  a.playing === b.playing &&
  a.holding === b.holding &&
  a.ends === b.ends &&
  a.wraps === b.wraps &&
  a.counting?.beat === b.counting?.beat &&
  a.counting?.of === b.counting?.of

// beat shown after beat i (-1: none): the loop goes back to its start; the song goes to
// the top only when it starts over by itself, while one that stops at its end has nothing
// after its last beat (the first beat is not about to be played)
export function nextBeatIndex(clock: PracticeClock, i: number): number {
  const s = clock.song
  if (!s) return -1
  const loopEnd = clock.loop ? barEndMs(s, clock.loop.last) : Infinity
  const n = s.beats[i + 1]
  if (n && n.startMs < loopEnd - 1e-6) return i + 1
  if (!clock.loop && clock.stopAtEnd) return -1
  const start = clock.loopMs()?.start ?? 0
  return s.beats.findIndex((b) => b.startMs >= start - 1e-6)
}

// what the overlay draws: notes now, notes next and how far the ring has closed
export function notesFor(
  clock: PracticeClock,
  fingered: Fingered[][],
): NotesToShow | null {
  const s = clock.song
  if (!s?.beats.length) return null
  const i = clock.currentBeat()
  const b = s.beats[i]
  const running = clock.phase === 'playing' && clock.holding === null
  const progress = running
    ? Math.min(1, Math.max(0, (clock.time - b.startMs) / b.durationMs))
    : 0
  const j = nextBeatIndex(clock, i)
  return {
    now: fingered[i] ?? [],
    next: j >= 0 && j !== i ? (fingered[j] ?? []) : [],
    progress,
  }
}

// Song clock: plays at tempoPct of the written tempo and publishes the notes to show
// through a ref, so the 60 fps overlay never waits for React. React state changes only
// when the beat, the bar or the play state does.
export function usePractice(song: Song | null, tempoPct: number) {
  const [clock] = useState(() => {
    const c = new PracticeClock()
    c.rate = tempoPct / 100
    c.countInEnabled = loadString(COUNT_IN_KEY) === '1'
    c.metronome = loadString(METRONOME_KEY) === '1'
    c.waitMode = loadString(WAIT_KEY) === '1'
    c.stopAtEnd = true
    return c
  })
  const [metronomeOut] = useState(() => new Metronome(clock))
  const [view, setView] = useState<PracticeView>(START)
  const [loop, setLoopState] = useState<LoopRange | null>(null)
  const [countIn, setCountInState] = useState(clock.countInEnabled)
  const [metronome, setMetronomeState] = useState(clock.metronome)
  const [waitMode, setWaitState] = useState(clock.waitMode)
  const notesRef = useRef<NotesToShow | null>(null)
  const fingered = useRef<Fingered[][]>([])

  const publish = useCallback(
    (now: number) => {
      notesRef.current = notesFor(clock, fingered.current)
      if (!clock.song?.beats.length) return
      const i = clock.currentBeat()
      const next: PracticeView = {
        beat: i,
        bar: clock.song.beats[i].bar,
        playing: clock.playing,
        counting: clock.countIn(now),
        holding: clock.holding !== null,
        ends: clock.ends,
        wraps: clock.wraps,
      }
      setView((v) => (sameView(v, next) ? v : next))
    },
    [clock],
  )

  // a new song starts from the top, paused, without a loop
  const [shownSong, setShownSong] = useState(song)
  if (song !== shownSong) {
    setShownSong(song)
    setView({ ...START, ends: clock.ends, wraps: clock.wraps })
    setLoopState(null)
  }
  useEffect(() => {
    fingered.current = song ? fingerBeats(song.beats) : []
    clock.setSong(song)
    notesRef.current = notesFor(clock, fingered.current)
  }, [song, clock])

  useEffect(() => {
    clock.setTempo(tempoPct, performance.now())
  }, [clock, tempoPct])

  useEffect(() => {
    let raf = 0
    let ends = clock.ends
    const loop = (now: number) => {
      clock.advance(now)
      // the frame the song ended on still has to show the stop
      if (clock.playing || clock.ends !== ends) publish(now)
      ends = clock.ends
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [clock, publish])

  // clicks are booked only while something can sound
  const sounding = view.playing && (metronome || countIn)
  useEffect(() => {
    if (!sounding) return
    metronomeOut.start()
    return () => metronomeOut.stop()
  }, [sounding, metronomeOut])
  useEffect(() => () => metronomeOut.dispose(), [metronomeOut])

  // every action moves the clock first, then shows the result
  const act = useCallback(
    (fn: (now: number) => void) => {
      const now = performance.now()
      fn(now)
      publish(now)
    },
    [publish],
  )

  const toggle = useCallback(() => {
    metronomeOut.prime()
    act((now) => clock.toggle(now))
    // book the first click now: by the time an effect runs the downbeat has passed
    if (clock.playing && (clock.metronome || clock.countInEnabled))
      metronomeOut.start()
  }, [act, clock, metronomeOut])

  const step = useCallback(
    (dir: 1 | -1) => act((now) => clock.step(dir, now)),
    [act, clock],
  )

  const seek = useCallback(
    (ms: number) => act((now) => clock.seek(ms, now)),
    [act, clock],
  )

  const seekBar = useCallback(
    (bar: number) => act((now) => clock.seekBar(bar, now)),
    [act, clock],
  )

  const setLoop = useCallback(
    (range: LoopRange | null) => {
      act((now) => clock.setLoop(range, now))
      setLoopState(clock.loop)
    },
    [act, clock],
  )

  // [ and ]: the loop starts / ends at the bar playing now
  const loopStartHere = useCallback(() => {
    const s = clock.song
    if (!s) return
    const cur = clock.currentBar()
    const l = clock.loop
    setLoop({ first: cur, last: l && l.last >= cur ? l.last : s.bars })
  }, [clock, setLoop])

  const loopEndHere = useCallback(() => {
    if (!clock.song) return
    const cur = clock.currentBar()
    const l = clock.loop
    setLoop({ first: l && l.first <= cur ? l.first : 1, last: cur })
  }, [clock, setLoop])

  const setCountIn = useCallback(
    (on: boolean) => {
      clock.setCountIn(on)
      setCountInState(on)
      saveString(COUNT_IN_KEY, on ? '1' : '0')
      if (on) metronomeOut.prime()
    },
    [clock, metronomeOut],
  )

  const setMetronome = useCallback(
    (on: boolean) => {
      clock.setMetronome(on)
      setMetronomeState(on)
      saveString(METRONOME_KEY, on ? '1' : '0')
      if (on) metronomeOut.prime()
    },
    [clock, metronomeOut],
  )

  const setWaitMode = useCallback(
    (on: boolean) => {
      act((now) => clock.setWaitMode(on, now))
      setWaitState(on)
      saveString(WAIT_KEY, on ? '1' : '0')
    },
    [act, clock],
  )

  // Wait mode: the player played the beat the clock waits on. The finger check and the
  // microphone call this; Enter does it by hand. Returns false when nothing waits.
  const confirmBeat = useCallback(() => {
    let ok = false
    act((now) => {
      ok = clock.confirmBeat(now)
    })
    return ok
  }, [act, clock])

  return {
    view,
    notesRef,
    toggle,
    step,
    seek,
    seekBar,
    loop,
    setLoop,
    loopStartHere,
    loopEndHere,
    countIn,
    setCountIn,
    metronome,
    setMetronome,
    metronomeOut,
    waitMode,
    setWaitMode,
    confirmBeat,
    clock,
  }
}

export type Practice = ReturnType<typeof usePractice>
