import {
  addTransitionType,
  startTransition,
  useEffect,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate, useParams } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number'
import { PageTransitionShared } from '@/components/animate-ui/components/page-transition'
import { ChevronLeftRight } from '@/components/animate-ui/icons/chevron-left-right'
import { ArrowLeft01 } from '@/components/animate-ui/icons/hugeicons/arrow-left-01'
import { Camera } from '@/components/animate-ui/icons/hugeicons/camera'
import { Gauge } from '@/components/animate-ui/icons/hugeicons/gauge'
import { Mic } from '@/components/animate-ui/icons/hugeicons/mic'
import { MicOff } from '@/components/animate-ui/icons/hugeicons/mic-off'
import { Pause } from '@/components/animate-ui/icons/hugeicons/pause'
import { Play } from '@/components/animate-ui/icons/hugeicons/play'
import { SkipBack } from '@/components/animate-ui/icons/hugeicons/skip-back'
import { SkipForward } from '@/components/animate-ui/icons/hugeicons/skip-forward'
import { Target01 } from '@/components/animate-ui/icons/hugeicons/target-01'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { rememberSong } from '../app/lastSong'
import { songsOf, useSongs } from '../app/songs-context'
import { sharedTitleName } from '../library/songs'
import { loadString, saveString } from '../media/storage'
import { useCamera } from '../media/useCamera'
import { useMicLevel } from '../media/useMicLevel'
import { useVideoFps } from '../media/useVideoFps'
import { usePractice } from '../song/usePractice'
import {
  type DetectionState,
  useFretDetection,
} from '../vision/useFretDetection'
import { ActionButton, Stat, StateToggle } from './controls'
import {
  clampTempo,
  practiceKeyAction,
  TEMPO_MAX,
  TEMPO_MIN,
  TEMPO_STEP,
} from './keys'
import { StageNotices } from './StageNotices'
import { useSong } from './useSong'

const MIRROR_KEY = 'fretvision.mirror'
const NECK_KEY = 'fretvision.neck'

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

const PHASE_TEXT = {
  searching: 'szukam',
  locked: 'złapany',
  unsure: 'niepewny',
} as const

// ids never contain "%" (they are file names), so decoding twice is harmless
const decodeId = (raw: string | undefined) =>
  raw?.includes('%') ? decodeURIComponent(raw) : raw

export default function PracticePage() {
  const songId = decodeId(useParams().songId)
  const navigate = useNavigate()
  const { state: songsState } = useSongs()
  const entry = songsOf(songsState).find((s) => s.id === songId)

  const videoRef = useRef<HTMLVideoElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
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
  const detection = useFretDetection(videoRef, overlayRef, live && neck, {
    notes: practice.notesRef,
    mirror: mirrorRef,
  })

  useEffect(() => {
    mirrorRef.current = mirror
  }, [mirror])

  useEffect(() => {
    if (songId) rememberSong(songId)
  }, [songId])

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
      if (action === 'toggle') practice.toggle()
      else if (action === 'prev') practice.step(-1)
      else if (action === 'next') practice.step(1)
      else
        setTempo((t) =>
          clampTempo(t + (action === 'faster' ? TEMPO_STEP : -TEMPO_STEP)),
        )
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [practice])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = state.status === 'live' ? state.stream : null
  }, [state])

  useEffect(() => saveString(MIRROR_KEY, mirror ? '1' : '0'), [mirror])
  useEffect(() => saveString(NECK_KEY, neck ? '1' : '0'), [neck])

  const goBack = () =>
    startTransition(() => {
      addTransitionType('nav-back')
      navigate('/')
    })

  const settings = live ? state.settings : null
  const micLive = mic.state.status === 'live'
  const name = entry?.name ?? song?.title ?? ''
  const artist = entry?.artist ?? song?.artist ?? null

  return (
    <div className="flex h-svh flex-col bg-background">
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b px-2 py-2 md:flex-nowrap md:px-4">
        <ActionButton label="Wróć do biblioteki" onClick={goBack}>
          <ArrowLeft01 size={22} />
        </ActionButton>
        <PageTransitionShared
          name={sharedTitleName(songId ?? '')}
          className="min-w-0 flex-1 basis-40"
        >
          <h1 className="truncate text-base leading-tight font-semibold">
            {name ||
              (songLoad.status === 'error' ? 'Nie ma takiej piosenki' : ' ')}
          </h1>
          <p className="truncate text-sm text-muted-foreground">
            {artist ?? ' '}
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
                className="min-w-0 flex-1 gap-2 md:w-56 md:flex-none"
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
            hint="Szukaj gryfu i rysuj palce"
            pressed={neck}
            onPressedChange={setNeck}
            icon={<Target01 size={18} />}
          />
          <StateToggle
            label="Mikrofon"
            hint="Słuchaj gitary przez mikrofon"
            pressed={micLive}
            disabled={mic.state.status === 'starting'}
            onPressedChange={(on) => (on ? void mic.start() : mic.stop())}
            icon={micLive ? <Mic size={18} /> : <MicOff size={18} />}
          >
            <span
              role="meter"
              aria-label="Poziom mikrofonu"
              aria-valuemin={0}
              aria-valuemax={1}
              className="block h-1.5 w-8 overflow-hidden rounded-full bg-line-strong sm:w-10 lg:w-14"
            >
              <span
                ref={meterRef}
                className="block h-full origin-left scale-x-0 bg-foreground"
              />
            </span>
          </StateToggle>
        </div>
      </header>

      <main className="relative min-h-0 flex-1 overflow-hidden bg-black">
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
        />
      </main>

      <section
        aria-label="Pasek tabulatury"
        data-slot="tab-strip"
        className="flex h-12 shrink-0 items-center justify-center gap-2 border-t border-dashed border-line-strong px-4 text-center text-xs text-subtle md:h-16 md:text-sm"
      >
        {songLoad.status === 'error'
          ? 'Nie mogę wczytać tej piosenki. Wróć do biblioteki i wybierz inną.'
          : 'Tu pojawi się pasek tabulatury z kursorem (etap F5)'}
      </section>

      <footer className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-t bg-surface px-2 py-2 md:px-4">
        <div className="flex items-center gap-1">
          <ActionButton
            label="Poprzednia nuta"
            shortcut="←"
            onClick={() => practice.step(-1)}
            disabled={!song}
          >
            <SkipBack size={20} />
          </ActionButton>
          <PlayButton
            playing={practice.view.playing}
            onClick={practice.toggle}
            disabled={!song}
          />
          <ActionButton
            label="Następna nuta"
            shortcut="→"
            onClick={() => practice.step(1)}
            disabled={!song}
          >
            <SkipForward size={20} />
          </ActionButton>
        </div>

        <TempoControl tempo={tempo} onTempo={setTempo} />

        <span
          className="font-mono text-sm text-muted-foreground tabular-nums"
          data-testid="position"
        >
          {song
            ? `takt ${practice.view.bar}/${song.bars} · ${practice.view.beat + 1}/${song.beats.length}`
            : '-'}
        </span>

        <dl className="m-0 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs md:ml-auto">
          <Stat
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
            label="Dźwięk"
            value={
              mic.state.status === 'live'
                ? `${Math.round(mic.state.sampleRate / 1000)} kHz`
                : '-'
            }
          />
          <Stat label="Model" testId="model" value={modelText(detection)} />
          <Stat
            label="Gryf"
            testId="phase"
            value={
              detection.status === 'running' ? PHASE_TEXT[detection.phase] : '-'
            }
          />
        </dl>
      </footer>
    </div>
  )
}

// One button whose icon turns from play into pause (DESIGN.md, kontrolki odtwarzania)
function PlayButton({
  playing,
  onClick,
  disabled,
}: {
  playing: boolean
  onClick: () => void
  disabled: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <AnimateIcon animateOnHover asChild>
          <Button
            size="icon-lg"
            className="rounded-full"
            aria-label={playing ? 'Pauza' : 'Start'}
            aria-pressed={playing}
            aria-keyshortcuts="Space"
            onClick={onClick}
            disabled={disabled}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={playing ? 'pause' : 'play'}
                className="grid place-items-center"
                initial={{ opacity: 0, scale: 0.6, rotate: -45 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.6, rotate: 45 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              >
                {playing ? <Pause size={22} /> : <Play size={22} />}
              </motion.span>
            </AnimatePresence>
          </Button>
        </AnimateIcon>
      </TooltipTrigger>
      <TooltipContent side="top">
        {playing ? 'Pauza' : 'Start'}
        <Kbd>Spacja</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

function TempoControl({
  tempo,
  onTempo,
}: {
  tempo: number
  onTempo: (t: number) => void
}) {
  return (
    <AnimateIcon animateOnHover asChild>
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Gauge size={18} />
          <span className="hidden sm:inline">Tempo</span>
        </span>
        <Slider
          aria-label="Tempo"
          className="w-32 md:w-44"
          min={TEMPO_MIN}
          max={TEMPO_MAX}
          step={TEMPO_STEP}
          value={[tempo]}
          onValueChange={([v]) => onTempo(v)}
        />
        <span
          className="inline-flex w-11 items-baseline justify-end font-mono text-sm text-foreground tabular-nums"
          aria-hidden="true"
        >
          <SlidingNumber number={tempo} initiallyStable />
          <span className="text-muted-foreground">%</span>
        </span>
      </div>
    </AnimateIcon>
  )
}
