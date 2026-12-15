import { memo } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { ShimmeringText } from '@animate-ui/react/primitives/texts/shimmering'
import { SlidersHorizontal } from '@/components/animate-ui/icons/hugeicons/sliders-horizontal'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { BrushRule } from '@/components/sumi/BrushRule'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { Tuning } from '../audio/tuning'
import { useT } from '../i18n'
import { isStandard, stringNames, tuningSummary } from './tuningSetting'

export type Calibrating = { strings: number; preview: Tuning | null }

const SWAP = { duration: 0.2, ease: [0.23, 1, 0.32, 1] as const }

export type TuningPanelProps = {
  tuning: Tuning
  calibrating: Calibrating | null
  micReady: boolean
  onCalibrate: () => void
  onSave: () => void
  onCancel: () => void
  onStandard: () => void
}

// The tuning and its calibration from the open strings: in the header popover, the
// settings sheet and the first-run wizard
export function TuningPanel({
  tuning,
  calibrating,
  micReady,
  onCalibrate,
  onSave,
  onCancel,
  onStandard,
}: TuningPanelProps) {
  const t = useT()
  const shown = calibrating?.preview ?? tuning
  return (
    <div className="flex flex-col gap-3">
      <div className="relative isolate flex flex-col gap-0.5 rounded-sm px-3 py-2">
        <BrushFrame
          seed="tuning-summary"
          weight={1.4}
          inset={1}
          className="text-line"
        />
        <span data-testid="tuning-summary">{tuningSummary(shown, t)}</span>
        <span className="font-mono text-xs text-muted-foreground">
          {stringNames(shown)}
        </span>
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        {calibrating ? (
          <motion.div
            key="calibrating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: SWAP }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            className="flex flex-col gap-3"
          >
            <p className="m-0 text-sm">{t.tuning.calibrateHint}</p>
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      'relative h-2 w-5 transition-colors duration-(--dur-state)',
                      i < calibrating.strings
                        ? 'text-foreground'
                        : 'text-line-strong',
                    )}
                  >
                    <BrushRule
                      seed={`tuning-string:${i}`}
                      weight={3}
                      className="text-current"
                    />
                  </span>
                ))}
              </div>
              <span
                className="font-mono text-xs text-muted-foreground"
                data-testid="tuning-progress"
                aria-live="polite"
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
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={onCancel}>
                {t.common.cancel}
              </Button>
              <Button
                size="sm"
                onClick={onSave}
                disabled={!calibrating.preview}
              >
                {t.common.save}
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: SWAP }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            className="flex justify-end gap-2"
          >
            {/* back to standard tuning throws the calibration away: a seal */}
            {!isStandard(tuning) && (
              <Button
                variant="destructive"
                size="sm"
                onClick={onStandard}
                data-testid="tuning-standard"
              >
                {t.tuning.standard}
              </Button>
            )}
            <Button size="sm" onClick={onCalibrate} data-testid="calibrate">
              {micReady ? t.tuning.calibrate : t.tuning.micAndCalibrate}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// The guitar's tuning for the sound check, and a short calibration from the open
// strings, in a small popover in the practice header
export const TuningControl = memo(function TuningControl({
  open,
  onOpenChange,
  ...panel
}: TuningPanelProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useT()
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <AnimateIcon animateOnHover asChild>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="gap-2 px-2.5 sm:px-3"
            aria-label={t.tuning.aria(tuningSummary(panel.tuning, t))}
            data-testid="tuning"
          >
            <SlidersHorizontal size={18} />
            <span className="hidden xl:inline">{t.tuning.button}</span>
          </Button>
        </PopoverTrigger>
      </AnimateIcon>
      <PopoverContent align="end" className="flex flex-col gap-3">
        <div>
          <h2 className="m-0 font-display text-base leading-tight font-semibold tracking-[0.015em]">
            {t.tuning.title}
          </h2>
          <p className="m-0 mt-1 text-xs text-muted-foreground">
            {t.tuning.intro}
          </p>
        </div>
        <TuningPanel {...panel} />
      </PopoverContent>
    </Popover>
  )
})
