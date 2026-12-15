import {
  addTransitionType,
  memo,
  type RefObject,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate, useParams } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { PageTransitionShared } from '@/components/animate-ui/components/page-transition'
import { ChevronLeftRight } from '@/components/animate-ui/icons/chevron-left-right'
import { ArrowLeft01 } from '@/components/animate-ui/icons/hugeicons/arrow-left-01'
import { Camera } from '@/components/animate-ui/icons/hugeicons/camera'
import { Mic } from '@/components/animate-ui/icons/hugeicons/mic'
import { MicOff } from '@/components/animate-ui/icons/hugeicons/mic-off'
import { PanelRightClose } from '@/components/animate-ui/icons/hugeicons/panel-right-close'
import { PanelRightOpen } from '@/components/animate-ui/icons/hugeicons/panel-right-open'
import { Settings02 } from '@/components/animate-ui/icons/hugeicons/settings-02'
import { Target01 } from '@/components/animate-ui/icons/hugeicons/target-01'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { BrushRule } from '@/components/sumi/BrushRule'
import { Enso } from '@/components/sumi/Enso'
import { InkStone } from '@/components/sumi/InkStone'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { EmptyNeck } from '../app/EmptyNeck'
import { rememberSong } from '../app/lastSong'
import { songsOf, useSongs } from '../app/songs-context'
import type {
  HeardEvent,
  NoteCheckResult,
  NoteCheckStatus,
} from '../audio/useNoteCheck'
import { useNoteCheck } from '../audio/useNoteCheck'
import { STANDARD, type Tuning } from '../audio/tuning'
import type { NoteCheck } from '../hand/fingerCheck'
import type { FingerCheckState } from '../hand/useFingerCheck'
import { useFingerCheck } from '../hand/useFingerCheck'
import { getT, type Messages, useT } from '../i18n'
import { sharedTitleName } from '../library/songs'
import type { CameraInfo } from '../media/devices'
import { loadString, saveString } from '../media/storage'
import { useCamera } from '../media/useCamera'
import { useMicLevel } from '../media/useMicLevel'
import { useVideoFps } from '../media/useVideoFps'
import type { LoopRange } from '../song/clock'
import { type SongSection, sectionOf, songSections } from '../song/sections'
import { nextBeatIndex, usePractice } from '../song/usePractice'
import {
  type DetectionState,
  type NeckLock,
  type OverlayDraw,
  useFretDetection,
} from '../vision/useFretDetection'
import {
  ActionButton,
  ControlGroup,
  Divider,
  Stat,
  StateToggle,
} from './controls'
import { bootSteps } from './bootSteps'
import { CountInOverlay } from './CountInOverlay'
import { PracticeBoot } from './PracticeBoot'
import { clampTempo, practiceKeyAction, TEMPO_STEP } from './keys'
import { HelpDialog, type HelpTab } from './HelpDialog'
import { SidePanel } from './SidePanel'
import { StageNotices } from './StageNotices'
import { TabStrip } from './tab/TabStrip'
import { Transport } from './Transport'
import { useFullscreen } from './useFullscreen'
import { ProgressRule } from './ink'
import { mergeChecks, type SoundMarks, soundChecks } from './noteMarks'
import { type Calibrating, TuningControl } from './TuningControl'
import { TuningCalibration } from './tuningSetting'
import { SettingsSheet } from '../settings/SettingsSheet'
import {
  markTutorialDone,
  tuningStore,
  tutorialDone,
  updateSettings,
  useSettings,
  useTuning,
} from '../settings/store'
import { fingerBeats } from '../song/fingering'
import { describeBeat } from '../tutorial/describe'
import { type CoachPhase, FirstBeatCoach } from '../tutorial/FirstBeatCoach'
import { LegendButton } from '../tutorial/LegendButton'
import { Tour, type TourEnd } from '../tutorial/Tour'
import { SessionSummaryDialog } from './SessionSummary'
import { useSession } from './useSession'
import { useMediaQuery } from './useMediaQuery'
import { useSong } from './useSong'
import { useWaitConfirm } from './useWaitConfirm'
import { useTuningWatch } from './useTuningWatch'

const NECK_KEY = 'fretvision.neck'
const PANEL_KEY = 'fretvision.panel'
const BEAT_ID = 100000 // sound check ids: visit * BEAT_ID + beat index
const PANEL_IN = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
const PANEL_OUT = { duration: 0.18, ease: [0.4, 0, 1, 1] as const }

function modelText(d: DetectionState, t: Messages): string {
  switch (d.status) {
    case 'off':
      return t.status.off
    case 'loading':
      return t.status.loading
    case 'missing':
      return t.status.missing
    case 'error':
      return t.status.error
    case 'running':
      return d.ms === null ? d.backend : `${d.backend} ${d.ms} ms`
  }
}

function handText(h: FingerCheckState, t: Messages): string {
  switch (h.status) {
    case 'off':
      return t.status.off
    case 'loading':
      return t.status.loading
    case 'missing':
      return t.status.missing
    case 'error':
      return t.status.error
    case 'running':
      return h.ms === null
        ? h.delegate.toLowerCase()
        : `${h.delegate.toLowerCase()} ${Math.round(h.ms)} ms`
  }
}

function soundText(s: NoteCheckStatus, t: Messages): string {
  switch (s.status) {
    case 'off':
      return '-'
    case 'starting':
      return t.status.loading
    case 'error':
      return t.status.error
    case 'live':
      return `${Math.round(s.sampleRate / 1000)} kHz`
  }
}

// "07" next to "/12": the count keeps its width while it runs
const pad = (n: number, of: number) =>
  String(n).padStart(String(of).length, '0')

// the neck state as a mark: an open ensō while searching, a small stone in it while
// unsure, a full stone when held
function PhaseGlyph({
  phase,
}: {
  phase: 'searching' | 'locked' | 'unsure' | null
}) {
  return (
    <span
      aria-hidden="true"
      data-phase={phase ?? 'off'}
      className="group/phase relative grid size-2.5 shrink-0 place-items-center text-foreground data-[phase=off]:text-subtle"
    >
      <Enso
        size={12}
        weight={1.5}
        sweep={0.95}
        seed="phase"
        className="absolute inset-0 m-auto transition-opacity duration-(--dur-state) ease-(--ease-out-ui) group-data-[phase=locked]/phase:opacity-0"
      />
      <InkStone
        size={10}
        seed="phase"
        className="absolute inset-0 m-auto scale-0 opacity-0 transition-[scale,opacity] duration-(--dur-state) ease-(--ease-out-ui) group-data-[phase=locked]/phase:scale-100 group-data-[phase=locked]/phase:opacity-100 group-data-[phase=unsure]/phase:scale-45 group-data-[phase=unsure]/phase:opacity-100"
      />
    </span>
  )
}

// ids never contain "%" (they are file names), so decoding twice is harmless
const decodeId = (raw: string | undefined) =>
  raw?.includes('%') ? decodeURIComponent(raw) : raw

const sameLoop = (l: LoopRange | null, s: SongSection) =>
  !!l && l.first === s.first && l.last === s.last

export default function PracticePage() {
  const songId = decodeId(useParams().songId)
  const navigate = useNavigate()
  const t = useT()
  const { state: songsState } = useSongs()
  const entry = songsOf(songsState).find((s) => s.id === songId)

  const videoRef = useRef<HTMLVideoElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const neckRef = useRef<NeckLock | null>(null)
  const tabStripId = useId()
  const appSettings = useSettings()
  const { mirror, handedness } = appSettings
  const setMirror = useCallback(
    (on: boolean) => updateSettings({ mirror: on }),
    [],
  )
  const [neck, setNeck] = useState(() => loadString(NECK_KEY) !== '0')
  const { state, cameras, activeId, selectCamera } = useCamera()
  const mic = useMicLevel(meterRef)
  const live = state.status === 'live'
  const fps = useVideoFps(videoRef, live)
  const songLoad = useSong(songId)
  const song = songLoad.status === 'ready' ? songLoad.song : null
  const [tempo, setTempo] = useState(60)
  const practice = usePractice(song, tempo)
  const mirrorRef = useRef(mirror)
  const flipRef = useRef(handedness === 'left')
  const { clock, notesRef } = practice
  const fingers = useFingerCheck(videoRef, live && neck, {
    neck: neckRef,
    notes: notesRef,
    // the hand on the neck: the left one for a right-handed guitar
    fretHand: handedness === 'left' ? 'Right' : 'Left',
  })
  // the dots show the sound check where it judged a note, the finger check elsewhere
  const soundRef = useRef<SoundMarks | null>(null)
  const fingerChecks = fingers.checks
  const overlayChecks = useMemo<RefObject<readonly NoteCheck[] | null>>(
    () => ({
      get current() {
        return mergeChecks(
          soundChecks(
            soundRef.current,
            clock.currentBeat(),
            notesRef.current?.now ?? [],
          ),
          fingerChecks.current,
        )
      },
    }),
    [clock, notesRef, fingerChecks],
  )
  const tuning = useTuning()
  const overlayDrawRef = useRef<OverlayDraw | null>(null)
  const detection = useFretDetection(videoRef, overlayRef, live && neck, {
    notes: notesRef,
    mirror: mirrorRef,
    neck: neckRef,
    checks: overlayChecks,
    options: overlayDrawRef,
    flip: flipRef,
  })
  useWaitConfirm(practice, fingerChecks)

  const wide = useMediaQuery('(min-width: 1024px)')
  const [panelOpen, setPanelOpen] = useState(
    () => loadString(PANEL_KEY) !== '0',
  )
  const [sheetOpen, setSheetOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [helpTab, setHelpTab] = useState<HelpTab>('marks')
  const [tourOpen, setTourOpen] = useState(false)
  const [coach, setCoach] = useState<CoachPhase | null>(null)
  const [fullscreen, toggleFullscreen] = useFullscreen(stageRef)
  const [booted, setBooted] = useState(false)
  const onBooted = useCallback(() => setBooted(true), [])

  const sections = useMemo(() => (song ? songSections(song, t) : []), [song, t])
  const { view, loop, setLoop, seekBar, confirmBeat, toggle } = practice
  const activeSection = sectionOf(sections, view.bar)

  // Sound check on the level meter's stream (one microphone, opened once). Every visit
  // of a beat is a new expectation; its id carries the beat index.
  const micStream = mic.state.status === 'live' ? mic.state.stream : null
  const [tuningOpen, setTuningOpen] = useState(false)
  const calibRef = useRef<TuningCalibration | null>(null)
  const [calibrating, setCalibrating] = useState<Calibrating | null>(null)
  const [visit, setVisit] = useState({ beat: view.beat, n: 1, song })
  if (visit.beat !== view.beat || visit.song !== song)
    setVisit({ beat: view.beat, n: visit.n + 1, song })
  const soundId = visit.n * BEAT_ID + view.beat
  const session = useSession({
    songId,
    song,
    practice,
    soundId,
    micLive: mic.state.status === 'live',
    fingerChecks,
    tempo,
  })
  const [spoken, setSpoken] = useState('')
  const spokenAt = useRef({ at: 0, kind: '' })
  const { onSound } = session
  const tuningWatch = useTuningWatch(tuning)
  const watchResult = tuningWatch.onResult
  // a beat visit that got a hit keeps its checks when a later pluck misses
  const hitIdRef = useRef(-1)
  const onSoundResult = useCallback(
    (r: NoteCheckResult) => {
      if (r.id === hitIdRef.current && r.verdict !== 'hit') return
      if (r.verdict === 'hit') hitIdRef.current = r.id
      watchResult(r)
      soundRef.current = {
        beat: r.id % BEAT_ID,
        at: performance.now(),
        verdict: r.verdict,
        notes: r.notes.map((n) => ({
          string: n.string,
          fret: n.fret,
          heard: n.heard,
        })),
      }
      onSound(r.id, r.verdict)
      // screen readers hear the verdicts: a change (hit after a miss or the other way)
      // right away, the same verdict again at most once a second
      const now = performance.now()
      const kind = r.verdict === 'hit' ? 'hit' : 'miss'
      if (
        r.verdict !== 'silence' &&
        (kind !== spokenAt.current.kind || now - spokenAt.current.at > 1000)
      ) {
        spokenAt.current = { at: now, kind }
        const beat = (r.id % BEAT_ID) + 1
        const words = getT().practice
        setSpoken(kind === 'hit' ? words.hit(beat) : words.miss(beat))
      }
    },
    [onSound, watchResult],
  )
  // wait mode: a clean hit on the beat the clock waits on moves it on
  const onSoundHit = useCallback(
    (r: NoteCheckResult) => {
      if (clock.waitMode && clock.holding === r.id % BEAT_ID) confirmBeat()
    },
    [clock, confirmBeat],
  )
  const saveTuning = useCallback((t: Tuning) => tuningStore.set(t), [])
  const endCalibration = useCallback(() => {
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
        saveTuning(est.tuning)
        endCalibration()
      } else setCalibrating({ strings, preview: est?.tuning ?? null })
    },
    [saveTuning, endCalibration],
  )
  const sound = useNoteCheck(
    micStream,
    calibrating || !song ? null : (song.beats[view.beat]?.notes ?? null),
    {
      id: soundId,
      tuning,
      // while the song runs, a pluck a little before the beat still counts
      lookbackMs:
        view.playing && !view.holding && !practice.waitMode ? 150 : undefined,
      onResult: onSoundResult,
      onHit: onSoundHit,
      onHeard,
    },
  )
  const micStart = mic.start
  const onCalibrate = useCallback(async () => {
    if (clock.playing) toggle()
    if (!micStream) await micStart()
    calibRef.current = new TuningCalibration(tuning.cents)
    setCalibrating({ strings: 0, preview: null })
  }, [clock, toggle, micStream, micStart, tuning.cents])
  // the stage notice's Dostrój: the tuning popover, listening for the open strings
  const clearTuningNote = tuningWatch.clear
  const onCalibrateFromNotice = useCallback(() => {
    clearTuningNote()
    setTuningOpen(true)
    void onCalibrate()
  }, [clearTuningNote, onCalibrate])
  const onSaveCalibration = useCallback(() => {
    const est = calibRef.current?.estimate()
    if (est) saveTuning(est.tuning)
    endCalibration()
  }, [saveTuning, endCalibration])
  const onTuningOpen = useCallback(
    (open: boolean) => {
      setTuningOpen(open)
      if (!open) endCalibration()
    },
    [endCalibration],
  )
  const onStandardTuning = useCallback(() => saveTuning(STANDARD), [saveTuning])
  const tuningPanel = useMemo(
    () => ({
      tuning,
      calibrating,
      micReady: !!micStream,
      onCalibrate,
      onSave: onSaveCalibration,
      onCancel: endCalibration,
      onStandard: onStandardTuning,
    }),
    [
      tuning,
      calibrating,
      micStream,
      onCalibrate,
      onSaveCalibration,
      endCalibration,
      onStandardTuning,
    ],
  )
  const tuningControl = useMemo(
    () => (
      <TuningControl
        {...tuningPanel}
        open={tuningOpen}
        onOpenChange={onTuningOpen}
      />
    ),
    [tuningPanel, tuningOpen, onTuningOpen],
  )
  // the settings sheet shares the calibration; closing it stops a calibration
  const onSettingsOpen = useCallback(
    (open: boolean) => {
      setSettingsOpen(open)
      if (!open) endCalibration()
    },
    [endCalibration],
  )

  useEffect(() => {
    mirrorRef.current = mirror
  }, [mirror])
  useEffect(() => {
    flipRef.current = handedness === 'left'
  }, [handedness])
  useEffect(() => {
    const o = appSettings.overlay
    overlayDrawRef.current = {
      stringLines: o.strings,
      fretNumbers: o.fretNumbers,
      fingerNumbers: o.fingerNumbers,
      noteNames: o.noteNames,
      tuning: tuning.open,
    }
  }, [appSettings.overlay, tuning.open])

  useEffect(() => {
    if (songId) rememberSong(songId)
  }, [songId])

  // a click on a bar outside the loop leaves the loop
  const seekFromTab = useCallback(
    (bar: number) => {
      const l = clock.loop
      if (l && (bar < l.first || bar > l.last)) setLoop(null)
      seekBar(bar)
    },
    [clock, setLoop, seekBar],
  )
  const onSection = useCallback(
    (s: SongSection) => seekFromTab(s.first),
    [seekFromTab],
  )
  const onLoopSection = useCallback(
    (s: SongSection) =>
      setLoop(
        sameLoop(clock.loop, s) ? null : { first: s.first, last: s.last },
      ),
    [clock, setLoop],
  )
  // the loop button: off, or the section playing now
  const onLoopToggle = useCallback(() => {
    if (clock.loop) return setLoop(null)
    const s = sectionOf(sections, clock.currentBar())
    if (s) setLoop({ first: s.first, last: s.last })
  }, [clock, sections, setLoop])

  const {
    step,
    loopStartHere,
    loopEndHere,
    setWaitMode,
    setMetronome,
    setCountIn,
  } = practice
  useEffect(() => {
    // how the focus got where it is: a click or the Tab key
    let pointerFocus = false
    const onPointer = () => (pointerFocus = true)
    const onTab = (e: KeyboardEvent) => {
      if (e.key === 'Tab') pointerFocus = false
    }
    const onKey = (e: KeyboardEvent) => {
      const action = practiceKeyAction({
        key: e.key,
        target: e.target instanceof Element ? e.target : null,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        defaultPrevented: e.defaultPrevented,
        pointerFocus,
      })
      if (!action) return
      e.preventDefault()
      switch (action) {
        case 'toggle':
          return toggle()
        case 'prev':
          return step(-1)
        case 'next':
          return step(1)
        case 'slower':
        case 'faster':
          return setTempo((t) =>
            clampTempo(t + (action === 'faster' ? TEMPO_STEP : -TEMPO_STEP)),
          )
        case 'loopStart':
          return loopStartHere()
        case 'loopEnd':
          return loopEndHere()
        case 'wait':
          return setWaitMode(!clock.waitMode)
        case 'metronome':
          return setMetronome(!clock.metronome)
        case 'fullscreen':
          return toggleFullscreen()
        case 'help':
          setHelpTab('keys')
          return setHelpOpen(true)
        case 'confirm':
          confirmBeat()
      }
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onTab, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onTab, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [
    clock,
    toggle,
    step,
    loopStartHere,
    loopEndHere,
    setWaitMode,
    setMetronome,
    confirmBeat,
    toggleFullscreen,
  ])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = state.status === 'live' ? state.stream : null
  }, [state])

  useEffect(() => saveString(NECK_KEY, neck ? '1' : '0'), [neck])
  useEffect(() => saveString(PANEL_KEY, panelOpen ? '1' : '0'), [panelOpen])

  const goBack = useCallback(
    () =>
      startTransition(() => {
        addTransitionType('nav-back')
        navigate('/')
      }),
    [navigate],
  )
  const micStop = mic.stop
  const onMic = useCallback(
    (on: boolean) => (on ? void micStart() : micStop()),
    [micStart, micStop],
  )
  const retryCamera = useCallback(() => {
    if (activeId) selectCamera(activeId)
  }, [activeId, selectCamera])
  const openHelp = useCallback(() => {
    setHelpTab('marks')
    setHelpOpen(true)
  }, [])
  const onPanel = useCallback(() => {
    if (wide) setPanelOpen((o) => !o)
    else setSheetOpen(true)
  }, [wide])

  const settings = live ? state.settings : null
  const { seek } = practice
  const closeSummary = session.close
  const playAgain = useCallback(() => {
    closeSummary()
    const s = clock.song
    if (!s) return
    if (clock.loop) seekBar(clock.loop.first)
    else seek(s.beats[0]?.startMs ?? 0)
    if (!clock.playing) toggle()
  }, [closeSummary, clock, seekBar, seek, toggle])
  const playSlower = useCallback(() => {
    setTempo((t) => clampTempo(t - 10))
    playAgain()
  }, [playAgain])
  const loopHardBar = useCallback(
    (bar: number) => {
      closeSummary()
      setLoop({ first: bar, last: bar })
    },
    [closeSummary, setLoop],
  )

  // Tutorial: the first time a song opens, once the boot card is gone (asked once
  // per visit; the song is paused then)
  const [tourAsked, setTourAsked] = useState(false)
  if (booted && song && !tourAsked) {
    setTourAsked(true)
    if (!tutorialDone()) setTourOpen(true)
  }
  const firstBeat = useMemo(() => {
    const beats = song ? fingerBeats(song.beats) : []
    const at = beats.findIndex((b) => b.length > 0)
    const next = beats.slice(at + 1).find((b) => b.length > 0)
    return { at, now: beats[at] ?? [], next: next ?? [] }
  }, [song])
  // the song holds still while the tour talks
  const openTour = useCallback(() => {
    // the tour draws over the whole page, which a full-screen stage would hide
    if (document.fullscreenElement) void document.exitFullscreen()
    if (clock.playing) toggle()
    setCoach(null)
    setTourOpen(true)
  }, [clock, toggle])
  // help closes first and hands the focus to the tour instead of its button
  const tourAfterHelp = useRef(false)
  const tourFromHelp = useCallback(() => {
    tourAfterHelp.current = true
    setHelpOpen(false)
  }, [])
  const onHelpClosed = useCallback(
    (e: Event) => {
      if (!tourAfterHelp.current) return
      tourAfterHelp.current = false
      e.preventDefault()
      openTour()
    },
    [openTour],
  )
  // first exercise: wait mode holds the song on its first beat until it is played
  const startFirstBeat = useCallback(() => {
    const beat = clock.song?.beats[firstBeat.at]
    if (!beat) return
    if (clock.loop) setLoop(null)
    seek(beat.startMs)
    setWaitMode(true)
    if (!clock.playing) toggle()
    setCoach('waiting')
  }, [clock, firstBeat.at, setLoop, seek, setWaitMode, toggle])
  const onTourEnd = useCallback(
    (how: TourEnd) => {
      setTourOpen(false)
      markTutorialDone()
      if (how === 'try') startFirstBeat()
    },
    [startFirstBeat],
  )
  // done once the cursor leaves the first beat; gone when the song stops on it. It
  // counts only after the song was seen running on that beat (the seek lands later).
  const [coachArmed, setCoachArmed] = useState(false)
  if (coach !== 'waiting' && coachArmed) setCoachArmed(false)
  if (coach === 'waiting') {
    if (!coachArmed && view.playing && view.beat === firstBeat.at)
      setCoachArmed(true)
    if (coachArmed && view.beat > firstBeat.at) setCoach('done')
    else if (coachArmed && !view.playing) setCoach(null)
  }
  const closeCoach = useCallback(() => setCoach(null), [])
  const micOn = useCallback(() => void micStart(), [micStart])
  const camera = useMemo(
    () => ({ cameras, activeId, select: selectCamera }),
    [cameras, activeId, selectCamera],
  )
  const model = useMemo(
    () => ({ detection, hand: fingers.state }),
    [detection, fingers.state],
  )
  const openSettings = useCallback(() => setSettingsOpen(true), [])
  const micLive = mic.state.status === 'live'
  const name = entry?.name ?? song?.title ?? ''
  const artist = entry?.artist ?? song?.artist ?? null
  const meter = entry?.shape?.meter
  const details = [
    (entry?.tempo ?? song?.tempo) && `${entry?.tempo ?? song?.tempo} BPM`,
    meter && `${meter[0]}/${meter[1]}`,
  ]
    .filter(Boolean)
    .join(' · ')
  const notes = practice.notesRef.current
  // next beat for the panel: the same rule as the overlay ring
  const nextBeat = nextBeatIndex(clock, view.beat)

  const panel = song ? (
    <SidePanel
      sections={sections}
      activeSection={activeSection?.id ?? null}
      loop={loop}
      onSection={onSection}
      onLoopSection={onLoopSection}
      beat={view.beat}
      bar={view.bar}
      now={notes?.now ?? []}
      next={notes?.next ?? []}
      nextBeat={nextBeat}
      tabStripId={tabStripId}
    />
  ) : null

  return (
    <div className="flex h-svh flex-col bg-background">
      <title>{`${name || t.practice.title}${t.common.appSuffix}`}</title>
      <PracticeHeader
        songId={songId ?? ''}
        name={name || (songLoad.status === 'error' ? t.practice.notFound : ' ')}
        artist={artist}
        details={details}
        onBack={goBack}
        cameras={cameras}
        activeId={activeId}
        selectCamera={selectCamera}
        mirror={mirror}
        setMirror={setMirror}
        neck={neck}
        setNeck={setNeck}
        micLive={micLive}
        micStarting={mic.state.status === 'starting'}
        onMic={onMic}
        meterRef={meterRef}
        panelOpen={wide ? panelOpen : sheetOpen}
        onPanel={onPanel}
        hasSong={!!song}
        onSettings={openSettings}
      >
        {tuningControl}
      </PracticeHeader>

      <div className="flex min-h-0 flex-1">
        <main
          ref={stageRef}
          data-tour="stage"
          className="relative min-h-0 flex-1 overflow-hidden bg-black"
        >
          <div
            className="absolute inset-0"
            style={mirror ? { transform: 'scaleX(-1)' } : undefined}
            data-mirrored={mirror}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 size-full object-contain"
            />
            <canvas
              ref={overlayRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full object-contain"
            />
          </div>
          <StageNotices
            camera={state}
            detection={detection}
            mic={
              sound.state.status === 'error'
                ? { status: 'error', message: sound.state.message }
                : mic.state
            }
            onRetryCamera={activeId ? retryCamera : null}
            waiting={view.holding}
            spoken={spoken}
            booting={!booted}
            tuning={tuningWatch.note}
            onTuningAccept={tuningWatch.accept}
            onTuningUndo={tuningWatch.undo}
            onTuningDismiss={tuningWatch.dismiss}
            onTuningCalibrate={onCalibrateFromNotice}
          />
          <CountInOverlay counting={view.counting} />
          {booted && (
            <div className="pointer-events-none absolute top-4 left-4 z-10">
              <LegendButton onTour={openTour} />
            </div>
          )}
          <AnimatePresence>
            {coach && (
              <FirstBeatCoach
                key="first-beat"
                phase={coach}
                text={describeBeat(firstBeat.now, t)}
                micLive={micLive}
                onMic={micOn}
                onClose={closeCoach}
              />
            )}
          </AnimatePresence>
          {!booted && (
            <PracticeBoot
              steps={bootSteps({
                camera: state,
                detection,
                hand: fingers.state,
                song: songLoad,
                neck: neck && state.status !== 'error',
                t,
              })}
              onDone={onBooted}
            />
          )}
        </main>

        <AnimatePresence initial={false}>
          {wide && panelOpen && panel && (
            <motion.aside
              key="panel"
              aria-label={t.practice.panel}
              data-testid="side-panel"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0, transition: PANEL_IN }}
              exit={{ opacity: 0, x: 24, transition: PANEL_OUT }}
              className="relative flex w-72 shrink-0 flex-col bg-surface"
            >
              <BrushRule
                seed="practice:panel"
                orientation="vertical"
                weight={2}
                drawIn
                className="left-0 translate-x-0 text-line"
              />
              {panel}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <section
        aria-label={t.practice.tabStrip}
        id={tabStripId}
        data-slot="tab-strip"
        className="relative shrink-0 bg-surface"
      >
        <BrushRule
          seed="practice:strip"
          weight={2}
          drawIn
          delay={60}
          className="top-0 text-line"
        />
        <div className="relative flex min-h-9 flex-wrap items-center gap-x-5 gap-y-1 px-3 py-1.5 md:px-4">
          <span className="sr-only" data-testid="position">
            {song
              ? t.practice.position(
                  view.bar,
                  song.bars,
                  view.beat + 1,
                  song.beats.length,
                )
              : '-'}
          </span>
          <dl
            className="m-0 flex items-center gap-x-5 text-xs"
            aria-hidden="true"
          >
            <Stat
              label={t.status.bar}
              value={song ? `${pad(view.bar, song.bars)}/${song.bars}` : '-'}
            />
            <Stat
              label={t.status.note}
              value={
                song
                  ? `${pad(view.beat + 1, song.beats.length)}/${song.beats.length}`
                  : '-'
              }
            />
          </dl>
          {song ? (
            <ProgressRule
              seed="practice:stats"
              testId="song-progress"
              value={
                song.beats.length > 1 ? view.beat / (song.beats.length - 1) : 1
              }
              className="inset-x-0 bottom-0 h-0"
              inkClassName="text-foreground/60"
            />
          ) : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-0"
            >
              <BrushRule
                seed="practice:stats"
                weight={1.5}
                className="text-line"
              />
            </span>
          )}
          <dl className="m-0 ml-auto flex flex-wrap items-center gap-x-5 gap-y-1">
            <Stat
              className="hidden md:flex"
              label={t.status.video}
              value={
                settings?.width && settings.height
                  ? `${settings.width}×${settings.height}`
                  : '-'
              }
            />
            <Stat
              label={t.status.fps}
              testId="fps"
              value={fps === null ? '-' : String(fps)}
            />
            <Stat
              className="hidden md:flex"
              label={t.status.sound}
              testId="sound"
              value={soundText(sound.state, t)}
            />
            <Stat
              className="hidden sm:flex"
              label={t.status.model}
              testId="model"
              value={modelText(detection, t)}
            />
            <Stat
              label={t.status.neck}
              testId="phase"
              glyph={
                <PhaseGlyph
                  phase={
                    detection.status === 'running' ? detection.phase : null
                  }
                />
              }
              value={
                detection.status === 'running'
                  ? {
                      searching: t.status.searching,
                      locked: t.status.locked,
                      unsure: t.status.unsure,
                    }[detection.phase]
                  : '-'
              }
            />
            <Stat
              className="hidden lg:flex"
              label={t.status.hand}
              testId="hand"
              value={handText(fingers.state, t)}
            />
          </dl>
        </div>
        <div className="relative h-32 md:h-[clamp(8rem,27svh,15rem)]">
          {songLoad.status === 'ready' ? (
            <TabStrip
              song={songLoad.song}
              score={songLoad.score}
              clock={clock}
              loop={loop}
              onSeekBar={seekFromTab}
              onLoop={setLoop}
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-3 px-4 text-center text-sm text-subtle">
              {songLoad.status === 'error' && (
                <>
                  <EmptyNeck variant="error" className="w-28" />
                  <p className="m-0 text-pretty">{t.practice.songError}</p>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      <Transport
        disabled={!song}
        playing={view.playing}
        onToggle={toggle}
        onStep={step}
        loop={loop}
        onLoopToggle={onLoopToggle}
        tempo={tempo}
        onTempo={setTempo}
        waitMode={practice.waitMode}
        onWaitMode={setWaitMode}
        metronome={practice.metronome}
        onMetronome={setMetronome}
        countIn={practice.countIn}
        onCountIn={setCountIn}
        onHelp={openHelp}
        fullscreen={fullscreen}
        onFullscreen={toggleFullscreen}
      />

      {!wide && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="right" className="gap-0">
            <SheetHeader className="relative">
              <BrushRule
                seed="practice:sheet"
                weight={1.6}
                className="inset-x-4 top-auto bottom-0 translate-y-1/2 text-line"
              />
              <SheetTitle>{t.practice.sheetTitle}</SheetTitle>
              <SheetDescription className="sr-only">
                {t.practice.sheetDescription}
              </SheetDescription>
            </SheetHeader>
            {panel}
          </SheetContent>
        </Sheet>
      )}
      <HelpDialog
        open={helpOpen}
        onOpenChange={setHelpOpen}
        tab={helpTab}
        onTab={setHelpTab}
        onTour={tourFromHelp}
        onCloseAutoFocus={onHelpClosed}
      />
      <Tour
        open={tourOpen}
        onEnd={onTourEnd}
        firstBeat={firstBeat}
        waitMode={practice.waitMode}
        onWaitMode={setWaitMode}
      />
      <SettingsSheet
        open={settingsOpen}
        onOpenChange={onSettingsOpen}
        camera={camera}
        tuning={tuningPanel}
        model={model}
      />
      <SessionSummaryDialog
        shown={session.summary}
        songName={name}
        onClose={closeSummary}
        onAgain={playAgain}
        onSlower={playSlower}
        onLoopBar={loopHardBar}
      />
    </div>
  )
}

const PracticeHeader = memo(function PracticeHeader({
  songId,
  name,
  artist,
  details,
  onBack,
  cameras,
  activeId,
  selectCamera,
  mirror,
  setMirror,
  neck,
  setNeck,
  micLive,
  micStarting,
  onMic,
  meterRef,
  panelOpen,
  onPanel,
  hasSong,
  onSettings,
  children,
}: {
  songId: string
  name: string
  artist: string | null
  details: string // "80 BPM · 3/4"
  onBack: () => void
  cameras: CameraInfo[]
  activeId: string | null
  selectCamera: (id: string) => void
  mirror: boolean
  setMirror: (on: boolean) => void
  neck: boolean
  setNeck: (on: boolean) => void
  micLive: boolean
  micStarting: boolean
  onMic: (on: boolean) => void
  meterRef: React.RefObject<HTMLDivElement | null>
  panelOpen: boolean
  onPanel: () => void
  hasSong: boolean
  onSettings: () => void
  children: React.ReactNode
}) {
  const t = useT()
  return (
    <header className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 px-2 py-2 md:flex-nowrap md:px-4">
      <BrushRule
        seed="practice:header"
        weight={2}
        drawIn
        className="top-auto bottom-0 translate-y-1/2 text-line"
      />
      <ActionButton label={t.practice.back} onClick={onBack}>
        <ArrowLeft01 size={22} />
      </ActionButton>
      <PageTransitionShared
        name={sharedTitleName(songId)}
        className="min-w-0 flex-1 basis-40"
      >
        <h1 className="truncate font-display text-[1.0625rem] leading-tight font-semibold tracking-[0.015em]">
          {name}
        </h1>
        <p className="mt-0.5 flex min-w-0 items-baseline gap-1.5 truncate text-meta text-muted-foreground">
          <span className="truncate">{artist ?? ' '}</span>
          {details && (
            <span className="hidden shrink-0 font-mono text-xs text-subtle before:mr-1.5 before:content-['·'_/_''] sm:inline">
              {details}
            </span>
          )}
        </p>
      </PageTransitionShared>

      <div className="flex w-full items-center gap-2 md:w-auto md:gap-3">
        <Select
          value={activeId ?? ''}
          onValueChange={selectCamera}
          disabled={cameras.length === 0}
        >
          <AnimateIcon animateOnHover asChild>
            <SelectTrigger
              aria-label={t.common.camera}
              className="min-w-0 flex-1 gap-2 max-sm:*:data-[slot=select-value]:hidden md:w-48 md:flex-none xl:w-56"
            >
              <Camera size={18} className="shrink-0 text-muted-foreground" />
              <SelectValue
                placeholder={t.practice.noCamera}
                className="max-sm:hidden"
              />
            </SelectTrigger>
          </AnimateIcon>
          <SelectContent position="popper" align="end">
            {cameras.map((c) => (
              <SelectItem key={c.deviceId} value={c.deviceId}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <ControlGroup
          label={t.practice.viewGroup}
          className="shrink-0"
          tour="view-toggles"
        >
          <StateToggle
            grouped
            label={t.common.mirror}
            hint={t.practice.mirrorHint}
            pressed={mirror}
            onPressedChange={setMirror}
            icon={<ChevronLeftRight size={18} />}
          />
          <Divider seed="view:a" />
          <StateToggle
            grouped
            label={t.practice.neck}
            hint={t.practice.neckHint}
            pressed={neck}
            onPressedChange={setNeck}
            icon={<Target01 size={18} />}
          />
          <Divider seed="view:b" />
          <StateToggle
            grouped
            label={t.practice.mic}
            hint={t.practice.micHint}
            pressed={micLive}
            disabled={micStarting}
            onPressedChange={onMic}
            icon={micLive ? <Mic size={18} /> : <MicOff size={18} />}
          />
          <span
            role="meter"
            aria-label={t.common.micLevel}
            aria-valuemin={0}
            aria-valuemax={1}
            className="relative mr-3 ml-0.5 block h-2 w-6 shrink-0 sm:w-8 lg:w-10"
          >
            <BrushRule
              seed="mic-level"
              weight={2.5}
              className="text-line-strong"
            />
            <span
              ref={meterRef}
              className="absolute inset-0 block origin-left [transform:scaleX(0)]"
            >
              <BrushRule
                seed="mic-level"
                weight={2.5}
                className="text-foreground"
              />
            </span>
          </span>
        </ControlGroup>
        {children}
        <ActionButton
          label={panelOpen ? t.practice.hidePanel : t.practice.showPanel}
          onClick={onPanel}
          disabled={!hasSong}
          aria-expanded={panelOpen}
          data-testid="panel-toggle"
        >
          {panelOpen ? (
            <PanelRightClose size={20} />
          ) : (
            <PanelRightOpen size={20} />
          )}
        </ActionButton>
        <ActionButton
          label={t.common.settings}
          onClick={onSettings}
          data-testid="settings-open"
        >
          <Settings02 size={20} />
        </ActionButton>
      </div>
    </header>
  )
})
