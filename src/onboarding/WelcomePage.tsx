import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { Root as ProgressRoot } from '@animate-ui/react/primitives/radix-ui/progress'
import { ShimmeringText } from '@animate-ui/react/primitives/texts/shimmering'
import { ArrowLeft01 } from '@/components/animate-ui/icons/hugeicons/arrow-left-01'
import { ArrowRight01 } from '@/components/animate-ui/icons/hugeicons/arrow-right-01'
import { Camera } from '@/components/animate-ui/icons/hugeicons/camera'
import { Cancel01 } from '@/components/animate-ui/icons/hugeicons/cancel-01'
import { Mic } from '@/components/animate-ui/icons/hugeicons/mic'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { BrushCheck } from '@/components/sumi/BrushMarks'
import { BrushRule } from '@/components/sumi/BrushRule'
import { Enso } from '@/components/sumi/Enso'
import { InkStone } from '@/components/sumi/InkStone'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useT } from '../i18n'
import {
  isStandard,
  stringNames,
  tuningSummary,
} from '../practice/tuningSetting'
import { useCamera } from '../media/useCamera'
import { useMicLevel } from '../media/useMicLevel'
import { HandChoice } from '../settings/SettingsSheet'
import {
  markOnboardingDone,
  updateSettings,
  useSettings,
  useTuning,
} from '../settings/store'
import { useCalibration } from '../settings/useCalibration'
import type { NotesToShow } from '../vision/drawOverlay'
import { useFretDetection } from '../vision/useFretDetection'

const STEPS = ['camera', 'neck', 'mic', 'done'] as const
const ENTER = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
const EXIT = { duration: 0.14, ease: [0.4, 0, 1, 1] as const }

type Outcome = {
  camera: string | null // the camera in use, by name
  neck: boolean // the neck was found
  tuned: boolean // the tuning was measured here
}

// First run: camera, neck, microphone,
// done. Every step can be skipped and the wizard closed at any time, so nobody gets
// stuck without a camera or a microphone.
export default function WelcomePage() {
  const navigate = useNavigate()
  const t = useT()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [outcome, setOutcome] = useState<Outcome>({
    camera: null,
    neck: false,
    tuned: false,
  })
  const go = useCallback(
    (to: number) => {
      setDir(to >= step ? 1 : -1)
      setStep(Math.max(0, Math.min(STEPS.length - 1, to)))
    },
    [step],
  )
  const finish = useCallback(() => {
    markOnboardingDone()
    navigate('/', { replace: true })
  }, [navigate])

  const ready =
    step === 0
      ? outcome.camera !== null
      : step === 1
        ? outcome.neck
        : step === 2
          ? outcome.tuned
          : true
  const onCamera = useCallback(
    (camera: string | null) => setOutcome((o) => ({ ...o, camera })),
    [],
  )
  const onNeck = useCallback(
    () => setOutcome((o) => (o.neck ? o : { ...o, neck: true })),
    [],
  )
  const onTuned = useCallback(
    () => setOutcome((o) => (o.tuned ? o : { ...o, tuned: true })),
    [],
  )

  // a new step: the keyboard and the screen reader start at its title (the button that
  // was pressed may be gone or disabled now)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const shownStep = useRef(step)
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    titleRef.current?.focus({ preventScroll: true })
  }, [step])

  const pct = ((step + 1) / STEPS.length) * 100
  return (
    <div className="relative flex h-svh flex-col items-center bg-background px-4 py-4 sm:pt-[8vh] sm:pb-8">
      <title>{`${t.wizard.title}${t.common.appSuffix}`}</title>
      <FretLines />
      <main
        aria-labelledby="wizard-title"
        data-testid="wizard"
        data-step={step}
        className="grain relative flex max-h-full w-full max-w-xl flex-col rounded-sm bg-surface"
      >
        <BrushFrame seed="wizard" weight={1.7} drawIn />
        {/* the steps so far as one brush stroke that grows, over a grey one */}
        <ProgressRoot
          value={pct}
          aria-label={t.wizard.step(step + 1, STEPS.length)}
          className="relative mx-5 mt-5 h-3 shrink-0 sm:mx-6"
        >
          <BrushRule seed="wizard progress track" weight={2} />
          <span
            className="absolute inset-0 transition-[clip-path] duration-480 ease-(--ease-out-ui) motion-reduce:transition-none"
            style={{ clipPath: `inset(-4px ${100 - pct}% -4px -4px)` }}
          >
            <BrushRule
              seed="wizard progress"
              weight={3}
              dry={2}
              className="text-foreground"
            />
          </span>
        </ProgressRoot>

        <header className="flex shrink-0 items-start gap-3 px-5 pt-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="m-0 font-mono text-xs text-subtle tabular-nums">
              {t.wizard.step(step + 1, STEPS.length)}
            </p>
            <h1
              id="wizard-title"
              ref={titleRef}
              tabIndex={-1}
              className="m-0 mt-1 font-display text-xl font-semibold tracking-[0.015em]"
            >
              {t.wizard.titles[step]}
            </h1>
          </div>
          <AnimateIcon animateOnHover asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.wizard.close}
              onClick={finish}
              data-testid="wizard-close"
            >
              <Cancel01 size={20} />
            </Button>
          </AnimateIcon>
        </header>

        {/* a short window scrolls the step, the buttons below stay in view */}
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          <AutoHeight deps={[step]}>
            <div className="px-5 pt-4 pb-5 sm:px-6">
              <AnimatePresence mode="wait" initial={false} custom={dir}>
                <motion.div
                  key={step <= 1 ? 'camera' : step}
                  custom={dir}
                  initial={{ opacity: 0, x: 16 * dir }}
                  animate={{ opacity: 1, x: 0, transition: ENTER }}
                  exit={{ opacity: 0, x: -16 * dir, transition: EXIT }}
                >
                  {step <= 1 ? (
                    <CameraSteps
                      step={step}
                      onCamera={onCamera}
                      onNeck={onNeck}
                    />
                  ) : step === 2 ? (
                    <MicStep onTuned={onTuned} />
                  ) : (
                    <DoneStep outcome={outcome} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </AutoHeight>
        </div>

        <footer className="relative flex shrink-0 flex-wrap items-center gap-2 px-5 py-4 sm:px-6">
          <BrushRule
            seed="wizard footer"
            weight={1.5}
            className="inset-x-5 top-0 sm:inset-x-6"
          />
          {step > 0 && (
            <AnimateIcon animateOnHover asChild>
              <Button
                variant="secondary"
                inkDir="back"
                onClick={() => go(step - 1)}
                data-testid="wizard-back"
              >
                <ArrowLeft01 size={18} />
                {t.common.back}
              </Button>
            </AnimateIcon>
          )}
          <div className="ml-auto flex items-center gap-2">
            {step < STEPS.length - 1 && !ready && (
              <Button
                variant="ghost"
                onClick={() => go(step + 1)}
                data-testid="wizard-skip"
              >
                {t.common.skip}
              </Button>
            )}
            {step < STEPS.length - 1 ? (
              <AnimateIcon animateOnHover asChild>
                {/* the step's own action is the primary until it is done; only
                    then does Next take the white ink */}
                <Button
                  variant={ready ? 'default' : 'secondary'}
                  onClick={() => go(step + 1)}
                  disabled={!ready}
                  data-testid="wizard-next"
                >
                  {t.common.next}
                  <ArrowRight01 size={18} />
                </Button>
              </AnimateIcon>
            ) : (
              <AnimateIcon animateOnHover asChild>
                <Button onClick={finish} data-testid="wizard-finish">
                  {t.wizard.finish}
                  <ArrowRight01 size={18} />
                </Button>
              </AnimateIcon>
            )}
          </div>
        </footer>
      </main>
    </div>
  )
}

// quiet fret wires behind the card, spaced like a real neck (2^(-n/12)), each one
// brush stroke from the top of the window to the bottom
function FretLines() {
  const xs = useMemo(
    () =>
      Array.from({ length: 13 }, (_, n) => 100 * (1 - 2 ** (-n / 12)) * 1.9),
    [],
  )
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 hidden text-white/[0.05] sm:block"
    >
      {xs.map((x, i) => (
        <span
          key={x}
          className="absolute inset-y-0 w-3 -translate-x-1/2"
          style={{ left: `${4 + x}%` }}
        >
          <BrushRule
            seed={`wizard fret ${i}`}
            orientation="vertical"
            weight={i ? 1.4 : 2.6}
            className="text-current"
          />
        </span>
      ))}
    </div>
  )
}

function StatusLine({
  icon,
  children,
  testId,
}: {
  icon?: ReactNode
  children: ReactNode
  testId?: string
}) {
  return (
    <p
      className="m-0 flex min-h-6 items-center gap-2 text-sm"
      data-testid={testId}
      aria-live="polite"
    >
      {icon}
      {children}
    </p>
  )
}

// done: a white ink stone with a dark brush check, like a right note on the camera
function InkCheck({ size = 24, seed }: { size?: number; seed: string }) {
  return (
    <span
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <InkStone
        size={size}
        seed={seed}
        className="absolute inset-0 text-foreground"
      />
      <BrushCheck
        size={Math.round(size * 0.66)}
        seed={seed}
        drawIn
        delay={120}
        className="relative text-background"
      />
    </span>
  )
}

const NO_NOTES = { current: null as NotesToShow | null }

// Steps 1 and 2 share the camera, so it opens once and the preview stays put
function CameraSteps({
  step,
  onCamera,
  onNeck,
}: {
  step: number
  onCamera: (name: string | null) => void
  onNeck: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const t = useT()
  const { mirror, handedness } = useSettings()
  const mirrorRef = useRef(mirror)
  const flipRef = useRef(handedness === 'left')
  const { state, cameras, activeId, selectCamera } = useCamera()
  const live = state.status === 'live'
  const detection = useFretDetection(videoRef, canvasRef, live && step === 1, {
    notes: NO_NOTES,
    mirror: mirrorRef,
    flip: flipRef,
  })
  const locked = detection.status === 'running' && detection.phase === 'locked'
  const [found, setFound] = useState(false)
  if (locked && !found) setFound(true)

  useEffect(() => {
    mirrorRef.current = mirror
    flipRef.current = handedness === 'left'
  }, [mirror, handedness])
  useEffect(() => {
    const video = videoRef.current
    if (video) video.srcObject = live ? state.stream : null
  }, [live, state])
  const label = live
    ? (cameras.find((c) => c.deviceId === activeId)?.label ?? t.common.camera)
    : null
  useEffect(() => onCamera(label), [label, onCamera])
  useEffect(() => {
    if (found) onNeck()
  }, [found, onNeck])

  return (
    <div className="flex flex-col gap-4">
      <div className="relative isolate mx-auto w-full max-w-[calc(40svh*16/9)]">
        <BrushFrame
          seed="wizard camera"
          inset={-4}
          className={cn(
            'transition-colors duration-(--dur-state)',
            found && step === 1 ? 'text-subtle' : 'text-line-strong',
          )}
        />
        <div className="relative aspect-video w-full overflow-hidden rounded-[3px] bg-black">
          <div
            className="absolute inset-0"
            style={mirror ? { transform: 'scaleX(-1)' } : undefined}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 size-full object-contain"
              data-testid="wizard-preview"
            />
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full object-contain"
            />
          </div>
          <AnimatePresence>
            {state.status === 'starting' && (
              <motion.div
                key="starting"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: ENTER }}
                exit={{ opacity: 0, transition: EXIT }}
                className="absolute inset-0 grid place-items-center text-sm"
              >
                <ShimmeringText
                  text={t.common.cameraStarting}
                  color="var(--muted)"
                  shimmeringColor="var(--text)"
                />
              </motion.div>
            )}
            {state.status === 'error' && (
              <motion.div
                key="error"
                role="alert"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: ENTER }}
                exit={{ opacity: 0, transition: EXIT }}
                className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground"
                data-testid="wizard-camera-error"
              >
                <span className="flex max-w-xs flex-col items-center gap-2">
                  <Camera size={22} className="text-foreground" />
                  {state.message}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === 0 ? (
          <motion.div
            key="camera-body"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: ENTER }}
            exit={{ opacity: 0, transition: EXIT }}
            className="flex flex-col gap-3"
          >
            <p className="m-0 text-sm text-muted-foreground">
              {t.wizard.cameraBody}
            </p>
            <Select
              value={activeId ?? ''}
              onValueChange={selectCamera}
              disabled={cameras.length === 0}
            >
              <AnimateIcon animateOnHover asChild>
                <SelectTrigger
                  aria-label={t.common.camera}
                  className="w-full gap-2"
                  data-testid="wizard-camera"
                >
                  <Camera
                    size={18}
                    className="shrink-0 text-muted-foreground"
                  />
                  <SelectValue placeholder={t.common.noCameraFound} />
                </SelectTrigger>
              </AnimateIcon>
              <SelectContent position="popper">
                {cameras.map((c) => (
                  <SelectItem key={c.deviceId} value={c.deviceId}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 transition-colors duration-(--dur-micro) select-none hover:bg-raised">
              <span className="flex flex-1 flex-col">
                <span className="text-sm">{t.common.mirror}</span>
                <span className="text-xs text-muted-foreground">
                  {t.common.mirrorHint}
                </span>
              </span>
              <Switch
                checked={mirror}
                onCheckedChange={(on) => updateSettings({ mirror: on })}
                data-testid="wizard-mirror"
              />
            </label>
            <HandChoice />
            {state.status === 'error' && (
              <p className="m-0 text-sm text-muted-foreground">
                {t.wizard.noCamera}
              </p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="neck-body"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: ENTER }}
            exit={{ opacity: 0, transition: EXIT }}
            className="flex flex-col gap-3"
          >
            <p className="m-0 text-sm text-muted-foreground">
              {t.wizard.neckBody}
            </p>
            <NeckStatus cameraOk={live} detection={detection} found={found} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function NeckStatus({
  cameraOk,
  detection,
  found,
}: {
  cameraOk: boolean
  detection: ReturnType<typeof useFretDetection>
  found: boolean
}) {
  const t = useT()
  if (found)
    return (
      <StatusLine testId="wizard-neck" icon={<InkCheck seed="wizard neck" />}>
        {t.wizard.neckFound}
      </StatusLine>
    )
  if (!cameraOk)
    return <StatusLine testId="wizard-neck">{t.wizard.neckNoCamera}</StatusLine>
  switch (detection.status) {
    case 'loading':
    case 'off': {
      // the first time the model is downloaded: show how far it got
      const pct =
        detection.status === 'loading' && detection.total
          ? Math.min(
              99,
              Math.round((100 * (detection.loaded ?? 0)) / detection.total),
            )
          : null
      return (
        <StatusLine testId="wizard-neck">
          <ShimmeringText
            text={t.common.neckModelLoading}
            color="var(--muted)"
            shimmeringColor="var(--text)"
          />
          {pct !== null && (
            <span className="font-mono text-meta text-subtle tabular-nums">
              {pct}%
            </span>
          )}
        </StatusLine>
      )
    }
    case 'missing':
      return (
        <StatusLine testId="wizard-neck">{t.wizard.neckMissing}</StatusLine>
      )
    case 'error':
      return (
        <StatusLine testId="wizard-neck">
          {t.wizard.neckError(detection.message)}
        </StatusLine>
      )
    case 'running':
      return (
        <StatusLine testId="wizard-neck">
          <ShimmeringText
            text={
              detection.phase === 'unsure'
                ? t.wizard.almost
                : t.common.searchingNeck
            }
            color="var(--muted)"
            shimmeringColor="var(--text)"
          />
        </StatusLine>
      )
  }
}

function MicStep({ onTuned }: { onTuned: () => void }) {
  const meterRef = useRef<HTMLSpanElement>(null)
  const mic = useMicLevel(meterRef)
  const stream = mic.state.status === 'live' ? mic.state.stream : null
  const cal = useCalibration(stream)
  const tuning = useTuning()
  const t = useT()
  const { start, calibrating, saved } = cal
  const micStart = mic.start
  // listening for the open strings starts together with the microphone
  const turnOn = useCallback(async () => {
    await micStart()
    start()
  }, [micStart, start])
  useEffect(() => {
    if (saved) onTuned()
  }, [saved, onTuned])

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-muted-foreground">{t.wizard.micBody}</p>
      <div className="flex items-center gap-3">
        <span className="relative grid size-11 shrink-0 place-items-center text-muted-foreground">
          <Enso
            size={44}
            seed="wizard mic"
            className="absolute inset-0 text-line-strong"
          />
          <Mic size={20} />
        </span>
        {/* the level: white ink over a grey stroke. The hook sets an inline
            transform, so the bar starts from one too (a scale-x utility would set
            the separate `scale` property and multiply every level by zero) */}
        <span
          role="meter"
          aria-label={t.common.micLevel}
          aria-valuemin={0}
          aria-valuemax={1}
          className="relative block h-3 flex-1"
          data-testid="wizard-meter"
        >
          <BrushRule seed="wizard meter track" weight={4} />
          <span
            ref={meterRef}
            data-meter-level=""
            className="absolute inset-0 origin-left [transform:scaleX(0)]"
          >
            <BrushRule
              seed="wizard meter"
              weight={4}
              className="text-foreground"
            />
          </span>
        </span>
      </div>

      {mic.state.status === 'off' && (
        <AnimateIcon animateOnHover asChild>
          <Button
            className="self-start"
            onClick={() => void turnOn()}
            data-testid="wizard-mic"
          >
            <Mic size={18} />
            {t.common.micOn}
          </Button>
        </AnimateIcon>
      )}
      {mic.state.status === 'starting' && (
        <StatusLine>
          <ShimmeringText
            text={t.wizard.micStarting}
            color="var(--muted)"
            shimmeringColor="var(--text)"
          />
        </StatusLine>
      )}
      {mic.state.status === 'error' && (
        <div className="flex flex-col gap-2" role="alert">
          <p className="m-0 text-sm">{t.common.micError(mic.state.message)}</p>
          <p className="m-0 text-sm text-muted-foreground">{t.wizard.noMic}</p>
        </div>
      )}

      {stream && calibrating && (
        <div className="flex flex-col gap-3" data-testid="wizard-calibrating">
          <p className="m-0 text-sm">{t.wizard.calibrateHint}</p>
          <div className="flex items-center gap-3">
            <div className="flex gap-1" aria-hidden="true">
              {Array.from({ length: 6 }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    'relative h-2 w-6 transition-colors duration-(--dur-state)',
                    i < calibrating.strings
                      ? 'text-foreground'
                      : 'text-line-strong',
                  )}
                >
                  <BrushRule
                    seed={`wizard string ${i}`}
                    weight={3}
                    className="text-current"
                  />
                </span>
              ))}
            </div>
            <span
              className="font-mono text-xs text-muted-foreground tabular-nums"
              aria-live="polite"
              data-testid="wizard-strings"
            >
              {calibrating.strings}/6
            </span>
            {calibrating.strings === 0 && (
              <ShimmeringText
                text={t.common.listening}
                className="text-xs"
                color="var(--subtle)"
                shimmeringColor="var(--text)"
              />
            )}
          </div>
          {calibrating.preview && (
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={cal.save}
            >
              {t.wizard.saveSoFar}
            </Button>
          )}
        </div>
      )}

      {saved && (
        <div className="flex flex-col gap-2" data-testid="wizard-tuned">
          <StatusLine icon={<InkCheck seed="wizard tuned" />}>
            {t.wizard.saved(tuningSummary(tuning, t))}
          </StatusLine>
          <p className="m-0 font-mono text-xs text-muted-foreground">
            {stringNames(tuning)}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={start}
          >
            {t.wizard.again}
          </Button>
        </div>
      )}
    </div>
  )
}

function DoneStep({ outcome }: { outcome: Outcome }) {
  const tuning = useTuning()
  const t = useT()
  const w = t.wizard
  const rows: { id: string; label: string; value: string; ok: boolean }[] = [
    {
      id: 'camera',
      label: w.camera,
      value: outcome.camera ?? w.cameraSkipped,
      ok: outcome.camera !== null,
    },
    {
      id: 'neck',
      label: w.neck,
      value: outcome.neck ? w.neckOk : w.neckNotYet,
      ok: outcome.neck,
    },
    {
      id: 'tuning',
      label: w.tuning,
      value: outcome.tuned
        ? tuningSummary(tuning, t)
        : isStandard(tuning)
          ? w.tuningDefault
          : w.tuningEarlier(tuningSummary(tuning, t)),
      ok: outcome.tuned,
    },
  ]
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-muted-foreground">{w.doneBody}</p>
      <ul
        className="m-0 flex list-none flex-col p-0"
        data-testid="wizard-summary"
      >
        {rows.map((r, i) => (
          <motion.li
            key={r.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { ...ENTER, delay: 0.06 * i },
            }}
            className="relative flex min-h-11 items-center gap-3 px-1"
          >
            {i > 0 && (
              <BrushRule
                seed={`wizard row ${r.id}`}
                weight={1.5}
                className="top-0"
              />
            )}
            <span aria-hidden="true" className="grid size-5 shrink-0">
              {r.ok ? (
                <InkCheck size={20} seed={`wizard ${r.id}`} />
              ) : (
                <Enso
                  size={20}
                  seed={`wizard ${r.id}`}
                  className="text-line-strong"
                />
              )}
            </span>
            <span className="w-16 shrink-0 text-sm">{r.label}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              {r.value}
            </span>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}
