import {
  addTransitionType,
  memo,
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
import { Target01 } from '@/components/animate-ui/icons/hugeicons/target-01'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { rememberSong } from '../app/lastSong'
import { songsOf, useSongs } from '../app/songs-context'
import type { FingerCheckState } from '../hand/useFingerCheck'
import { useFingerCheck } from '../hand/useFingerCheck'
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
  useFretDetection,
} from '../vision/useFretDetection'
import { ActionButton, Stat, StateToggle } from './controls'
import { CountInOverlay } from './CountInOverlay'
import { clampTempo, practiceKeyAction, TEMPO_STEP } from './keys'
import { ShortcutsDialog } from './ShortcutsDialog'
import { SidePanel } from './SidePanel'
import { StageNotices } from './StageNotices'
import { TabStrip } from './tab/TabStrip'
import { Transport } from './Transport'
import { useFullscreen } from './useFullscreen'
import { useMediaQuery } from './useMediaQuery'
import { useSong } from './useSong'
import { useWaitConfirm } from './useWaitConfirm'

const MIRROR_KEY = 'fretvision.mirror'
const NECK_KEY = 'fretvision.neck'
const PANEL_KEY = 'fretvision.panel'
const PANEL_IN = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
const PANEL_OUT = { duration: 0.18, ease: [0.4, 0, 1, 1] as const }

function modelText(d: DetectionState): string {
  switch (d.status) {
    case 'off':
      return 'wył.'
    case 'loading':
      return 'ładuję…'
    case 'missing':
      return 'brak pliku'
    case 'error':
      return 'błąd'
    case 'running':
      return d.ms === null ? d.backend : `${d.backend} ${d.ms} ms`
  }
}

function handText(h: FingerCheckState): string {
  switch (h.status) {
    case 'off':
      return 'wył.'
    case 'loading':
      return 'ładuję…'
    case 'missing':
      return 'brak pliku'
    case 'error':
      return 'błąd'
    case 'running':
      return h.ms === null
        ? h.delegate.toLowerCase()
        : `${h.delegate.toLowerCase()} ${Math.round(h.ms)} ms`
  }
}

const PHASE_TEXT = {
  searching: 'szukam',
  locked: 'złapany',
  unsure: 'niepewny',
} as const

// ids never contain "%" (they are file names), so decoding twice is harmless
const decodeId = (raw: string | undefined) =>
  raw?.includes('%') ? decodeURIComponent(raw) : raw

const sameLoop = (l: LoopRange | null, s: SongSection) =>
  !!l && l.first === s.first && l.last === s.last

export default function PracticePage() {
  const songId = decodeId(useParams().songId)
  const navigate = useNavigate()
  const { state: songsState } = useSongs()
  const entry = songsOf(songsState).find((s) => s.id === songId)

  const videoRef = useRef<HTMLVideoElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const neckRef = useRef<NeckLock | null>(null)
  const tabStripId = useId()
  const [mirror, setMirror] = useState(() => loadString(MIRROR_KEY) !== '0')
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
  const fingers = useFingerCheck(videoRef, live && neck, {
    neck: neckRef,
    notes: practice.notesRef,
  })
  const detection = useFretDetection(videoRef, overlayRef, live && neck, {
    notes: practice.notesRef,
    mirror: mirrorRef,
    neck: neckRef,
    checks: fingers.checks,
  })
  useWaitConfirm(practice, fingers.checks)

  const wide = useMediaQuery('(min-width: 1024px)')
  const [panelOpen, setPanelOpen] = useState(
    () => loadString(PANEL_KEY) !== '0',
  )
  const [sheetOpen, setSheetOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [fullscreen, toggleFullscreen] = useFullscreen(stageRef)

  const sections = useMemo(() => (song ? songSections(song) : []), [song])
  const { view, loop, clock, setLoop, seekBar } = practice
  const activeSection = sectionOf(sections, view.bar)

  useEffect(() => {
    mirrorRef.current = mirror
  }, [mirror])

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
    toggle,
    step,
    loopStartHere,
    loopEndHere,
    setWaitMode,
    setMetronome,
    setCountIn,
    confirmBeat,
  } = practice
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = practiceKeyAction({
        key: e.key,
        target: e.target instanceof Element ? e.target : null,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        defaultPrevented: e.defaultPrevented,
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
          return setHelpOpen(true)
        case 'confirm':
          confirmBeat()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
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

  useEffect(() => saveString(MIRROR_KEY, mirror ? '1' : '0'), [mirror])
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
  const onPanel = useCallback(() => {
    if (wide) setPanelOpen((o) => !o)
    else setSheetOpen(true)
  }, [wide])

  const settings = live ? state.settings : null
  const micLive = mic.state.status === 'live'
  const name = entry?.name ?? song?.title ?? ''
  const artist = entry?.artist ?? song?.artist ?? null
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
      <PracticeHeader
        songId={songId ?? ''}
        name={
          name || (songLoad.status === 'error' ? 'Nie ma takiej piosenki' : ' ')
        }
        artist={artist}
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
        onMic={(on) => (on ? void mic.start() : mic.stop())}
        meterRef={meterRef}
        panelOpen={wide ? panelOpen : sheetOpen}
        onPanel={onPanel}
        hasSong={!!song}
      />

      <div className="flex min-h-0 flex-1">
        <main
          ref={stageRef}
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
            mic={mic.state}
            onRetryCamera={activeId ? () => selectCamera(activeId) : null}
            waiting={view.holding}
          />
          <CountInOverlay counting={view.counting} />
        </main>

        <AnimatePresence initial={false}>
          {wide && panelOpen && panel && (
            <motion.aside
              key="panel"
              aria-label="Panel ćwiczenia"
              data-testid="side-panel"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0, transition: PANEL_IN }}
              exit={{ opacity: 0, x: 24, transition: PANEL_OUT }}
              className="flex w-72 shrink-0 flex-col border-l bg-surface"
            >
              {panel}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <section
        aria-label="Pasek tabulatury"
        id={tabStripId}
        data-slot="tab-strip"
        className="shrink-0 border-t bg-surface"
      >
        <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-3 py-1 text-xs md:px-4">
          <span className="font-medium tracking-wide text-subtle uppercase">
            Tabulatura
          </span>
          <span
            className="font-mono text-muted-foreground tabular-nums"
            data-testid="position"
          >
            {song
              ? `takt ${view.bar}/${song.bars} · ${view.beat + 1}/${song.beats.length}`
              : '-'}
          </span>
          <dl className="m-0 ml-auto flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <Stat
              className="hidden md:flex"
              label="Obraz"
              value={
                settings?.width && settings.height
                  ? `${settings.width}×${settings.height}`
                  : '-'
              }
            />
            <Stat
              label="FPS"
              testId="fps"
              value={fps === null ? '-' : String(fps)}
            />
            <Stat
              className="hidden md:flex"
              label="Dźwięk"
              value={
                mic.state.status === 'live'
                  ? `${Math.round(mic.state.sampleRate / 1000)} kHz`
                  : '-'
              }
            />
            <Stat
              className="hidden sm:flex"
              label="Model"
              testId="model"
              value={modelText(detection)}
            />
            <Stat
              label="Gryf"
              testId="phase"
              value={
                detection.status === 'running'
                  ? PHASE_TEXT[detection.phase]
                  : '-'
              }
            />
            <Stat
              className="hidden lg:flex"
              label="Ręka"
              testId="hand"
              value={handText(fingers.state)}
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
            <p className="m-0 grid size-full place-items-center px-4 text-center text-sm text-subtle">
              {songLoad.status === 'error'
                ? 'Nie mogę wczytać tej piosenki. Wróć do biblioteki i wybierz inną.'
                : ''}
            </p>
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
        onHelp={() => setHelpOpen(true)}
        fullscreen={fullscreen}
        onFullscreen={toggleFullscreen}
      />

      {!wide && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="right" className="gap-0">
            <SheetHeader className="border-b">
              <SheetTitle>Sekcje i chwyty</SheetTitle>
              <SheetDescription className="sr-only">
                Części piosenki i nuty do zagrania teraz i za chwilę
              </SheetDescription>
            </SheetHeader>
            {panel}
          </SheetContent>
        </Sheet>
      )}
      <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  )
}

const PracticeHeader = memo(function PracticeHeader({
  songId,
  name,
  artist,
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
}: {
  songId: string
  name: string
  artist: string | null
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
}) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b px-2 py-2 md:flex-nowrap md:px-4">
      <ActionButton label="Wróć do biblioteki" onClick={onBack}>
        <ArrowLeft01 size={22} />
      </ActionButton>
      <PageTransitionShared
        name={sharedTitleName(songId)}
        className="min-w-0 flex-1 basis-40"
      >
        <h1 className="truncate text-base leading-tight font-semibold">
          {name}
        </h1>
        <p className="truncate text-sm text-muted-foreground">
          {artist ?? ' '}
        </p>
      </PageTransitionShared>

      <div className="flex w-full items-center gap-2 md:w-auto">
        <Select
          value={activeId ?? ''}
          onValueChange={selectCamera}
          disabled={cameras.length === 0}
        >
          <AnimateIcon animateOnHover asChild>
            <SelectTrigger
              aria-label="Kamera"
              className="min-w-0 flex-1 gap-2 md:w-48 md:flex-none xl:w-56"
            >
              <Camera size={18} className="shrink-0 text-muted-foreground" />
              <SelectValue placeholder="Brak kamery" />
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

        <StateToggle
          label="Lustro"
          hint="Odbij obraz jak w lustrze"
          pressed={mirror}
          onPressedChange={setMirror}
          icon={<ChevronLeftRight size={18} />}
        />
        <StateToggle
          label="Gryf"
          hint="Szukaj gryfu, pokazuj palce i sprawdzaj chwyt"
          pressed={neck}
          onPressedChange={setNeck}
          icon={<Target01 size={18} />}
        />
        <StateToggle
          label="Mikrofon"
          hint="Słuchaj gitary przez mikrofon"
          pressed={micLive}
          disabled={micStarting}
          onPressedChange={onMic}
          icon={micLive ? <Mic size={18} /> : <MicOff size={18} />}
        />
        <span
          role="meter"
          aria-label="Poziom mikrofonu"
          aria-valuemin={0}
          aria-valuemax={1}
          className="block h-1.5 w-8 shrink-0 overflow-hidden rounded-full bg-line-strong sm:w-10 lg:w-14"
        >
          <span
            ref={meterRef}
            className="block h-full origin-left scale-x-0 bg-foreground"
          />
        </span>
        <ActionButton
          label={panelOpen ? 'Schowaj panel' : 'Pokaż sekcje i chwyty'}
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
      </div>
    </header>
  )
})
