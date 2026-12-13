import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  MotionGrid,
  MotionGridCells,
  type Frames,
} from '@animate-ui/react/primitives/motion-grid'
import { ShimmeringText } from '@animate-ui/react/primitives/texts/shimmering'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import type { CameraState } from '../media/useCamera'
import type { MicState } from '../media/useMicLevel'
import type { DetectionState } from '../vision/useFretDetection'
import { noteName } from '../audio/pitch'
import { useT } from '../i18n'
import type { TuningNote } from './useTuningWatch'

const PILL =
  'pointer-events-auto flex items-center gap-3 rounded-xl border border-line-strong bg-black/80 px-4 py-2.5 text-sm text-foreground'
const SHIMMER = { color: 'var(--muted)', shimmeringColor: 'var(--text)' }
const ENTER = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
const EXIT = { duration: 0.18, ease: [0, 0, 0.58, 1] as const }
const SCAN_MS = 4000

// a column of dots sweeping across, like the network scanning the frame
const SCAN: Frames = Array.from({ length: 4 }, (_, c) =>
  Array.from({ length: 3 }, (_, r) => [c, r] as [number, number]),
)

function Notice({
  id,
  place,
  children,
  role = 'status',
}: {
  id: string
  place: 'top' | 'center' | 'bottom'
  children: React.ReactNode
  role?: 'status' | 'alert'
}) {
  const from = place === 'top' ? -10 : place === 'bottom' ? 10 : 0
  return (
    <motion.div
      key={id}
      role={role}
      initial={{ opacity: 0, y: from }}
      animate={{ opacity: 1, y: 0, transition: ENTER }}
      exit={{ opacity: 0, y: from, transition: EXIT }}
      className={PILL}
    >
      {children}
    </motion.div>
  )
}

// the grid sweeps only for the first seconds of a search, then the text alone stays
function useScanning(searching: boolean) {
  const [expired, setExpired] = useState(false)
  const [wasSearching, setWasSearching] = useState(searching)
  if (searching !== wasSearching) {
    setWasSearching(searching)
    setExpired(false)
  }
  useEffect(() => {
    if (!searching) return
    const t = setTimeout(() => setExpired(true), SCAN_MS)
    return () => clearTimeout(t)
  }, [searching])
  return searching && !expired
}

// Messages over the camera image: the stage stays calm, only state changes move
export function StageNotices({
  camera,
  detection,
  mic,
  onRetryCamera,
  waiting = false,
  spoken = '',
  booting = false,
  tuning = null,
  onTuningAccept,
  onTuningUndo,
  onTuningDismiss,
  onTuningCalibrate,
}: {
  camera: CameraState
  detection: DetectionState
  mic: MicState
  onRetryCamera: (() => void) | null
  waiting?: boolean // wait mode holds the clock until the beat is played
  spoken?: string // the latest verdict for screen readers ("Hit, note 5")
  booting?: boolean // the boot card shows the start-up, so no loading pills
  tuning?: TuningNote | null // the tuning learned from what was played
  onTuningAccept?: () => void
  onTuningUndo?: () => void
  onTuningDismiss?: () => void
  onTuningCalibrate?: () => void
}) {
  const t = useT()
  const running = detection.status === 'running'
  const searching = running && detection.phase === 'searching'
  const unsure = running && detection.phase === 'unsure'
  const scanning = useScanning(searching)

  let bottom: React.ReactNode = null
  if (detection.status === 'loading' && !booting)
    bottom = (
      <Notice key="loading" id="loading" place="bottom">
        <ShimmeringText text={t.common.neckModelLoading} {...SHIMMER} />
      </Notice>
    )
  else if (detection.status === 'loading') bottom = null
  else if (searching)
    bottom = (
      <Notice key="searching" id="searching" place="bottom">
        {scanning && (
          <MotionGrid
            gridSize={[4, 3]}
            frames={SCAN}
            duration={140}
            className="gap-0.5"
          >
            <MotionGridCells className="size-1 rounded-full bg-foreground/20 transition-colors duration-150 data-[active=true]:bg-foreground" />
          </MotionGrid>
        )}
        <ShimmeringText text={t.common.searchingNeck} {...SHIMMER} />
      </Notice>
    )
  else if (detection.status === 'missing')
    bottom = (
      <Notice key="missing" id="missing" place="bottom">
        {t.notices.modelMissing}
      </Notice>
    )
  else if (detection.status === 'error')
    bottom = (
      <Notice key="model-error" id="model-error" place="bottom" role="alert">
        {t.notices.modelError(detection.message)}
      </Notice>
    )
  else if (mic.status === 'error')
    bottom = (
      <Notice key="mic-error" id="mic-error" place="bottom" role="alert">
        {t.common.micError(mic.message)}
      </Notice>
    )
  else if (waiting)
    bottom = (
      <Notice key="waiting" id="waiting" place="bottom">
        <span data-testid="waiting">{t.notices.waiting}</span>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          {t.notices.orPress} <Kbd className="font-mono">Enter</Kbd>
        </span>
      </Notice>
    )

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-4">
      <div className="flex min-h-11 justify-center">
        <AnimatePresence mode="popLayout">
          {tuning?.kind === 'applied' && (
            <Notice key="tuning-applied" id="tuning-applied" place="top">
              <span data-testid="tuning-learned">
                {t.notices.tuningApplied(t.tuning.shift(tuning.semitones))}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={onTuningUndo}
                data-testid="tuning-undo"
              >
                {t.notices.undo}
              </Button>
            </Notice>
          )}
          {tuning?.kind === 'ask' && (
            <Notice key="tuning-ask" id="tuning-ask" place="top">
              <span data-testid="tuning-ask">
                {t.notices.tuningAsk(t.tuning.shift(tuning.semitones))}
              </span>
              <span className="flex gap-1">
                <Button
                  size="sm"
                  onClick={onTuningAccept}
                  data-testid="tuning-accept"
                >
                  {t.notices.adjust}
                </Button>
                <Button variant="ghost" size="sm" onClick={onTuningDismiss}>
                  {t.common.no}
                </Button>
              </span>
            </Notice>
          )}
          {tuning?.kind === 'tune' && (
            <Notice key="tuning-tune" id="tuning-tune" place="top">
              <span data-testid="tuning-tune">
                {t.notices.tuningTune(
                  noteName(tuning.heard),
                  noteName(tuning.expected),
                )}
              </span>
              <span className="flex gap-1">
                <Button
                  size="sm"
                  onClick={onTuningCalibrate}
                  data-testid="tuning-calibrate"
                >
                  {t.notices.calibrate}
                </Button>
                <Button variant="ghost" size="sm" onClick={onTuningDismiss}>
                  {t.common.no}
                </Button>
              </span>
            </Notice>
          )}
          {!tuning && unsure && (
            <Notice key="unsure" id="unsure" place="top">
              {t.notices.tooFast}
            </Notice>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {camera.status === 'starting' && !booting && (
          <Notice key="camera-starting" id="camera-starting" place="center">
            <ShimmeringText text={t.common.cameraStarting} {...SHIMMER} />
          </Notice>
        )}
        {camera.status === 'error' && (
          <motion.div
            key="camera-error"
            role="alert"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1, transition: ENTER }}
            exit={{ opacity: 0, transition: EXIT }}
            className="pointer-events-auto flex max-w-sm flex-col items-center gap-3 rounded-xl border border-line-strong bg-black/85 px-5 py-4 text-center text-sm"
          >
            <p className="m-0">{camera.message}</p>
            {onRetryCamera && (
              <Button variant="outline" onClick={onRetryCamera}>
                {t.common.retry}
              </Button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-h-11 justify-center">
        <AnimatePresence mode="wait">{bottom}</AnimatePresence>
      </div>

      <p className="sr-only" aria-live="polite">
        {running
          ? {
              searching: t.notices.spokenSearching,
              locked: t.notices.spokenLocked,
              unsure: t.notices.spokenUnsure,
            }[detection.phase]
          : ''}
      </p>
      <p className="sr-only" aria-live="polite" data-testid="spoken-verdict">
        {spoken}
      </p>
    </div>
  )
}
