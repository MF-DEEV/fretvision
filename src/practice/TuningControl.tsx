import { memo } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { ShimmeringText } from '@animate-ui/react/primitives/texts/shimmering'
import { SlidersHorizontal } from '@/components/animate-ui/icons/hugeicons/sliders-horizontal'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { Tuning } from '../audio/tuning'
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
  const shown = calibrating?.preview ?? tuning
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5 rounded-lg border border-line px-3 py-2">
        <span data-testid="tuning-summary">{tuningSummary(shown)}</span>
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
            <p className="m-0 text-sm">
              Zagraj po kolei puste struny, od najgrubszej. Możesz też uderzyć
              wszystkie naraz.
            </p>
            <div className="flex items-center gap-3">
              <div className="flex gap-1" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      'h-1.5 w-5 rounded-full transition-colors duration-(--dur-state)',
                      i < calibrating.strings
                        ? 'bg-foreground'
                        : 'bg-line-strong',
                    )}
                  />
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
                  text="Słucham…"
                  className="text-xs"
                  color="var(--subtle)"
                  shimmeringColor="var(--text)"
                />
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={onCancel}>
                Anuluj
              </Button>
              <Button
                size="sm"
                onClick={onSave}
                disabled={!calibrating.preview}
              >
                Zapisz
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
            {!isStandard(tuning) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onStandard}
                data-testid="tuning-standard"
              >
                Standardowy
              </Button>
            )}
            <Button size="sm" onClick={onCalibrate} data-testid="calibrate">
              {micReady ? 'Dostrój' : 'Włącz mikrofon i dostrój'}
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
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <AnimateIcon animateOnHover asChild>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="gap-2 px-2.5 sm:px-3"
            aria-label={`Strój gitary: ${tuningSummary(panel.tuning)}`}
            data-testid="tuning"
          >
            <SlidersHorizontal size={18} />
            <span className="hidden xl:inline">Strój</span>
          </Button>
        </PopoverTrigger>
      </AnimateIcon>
      <PopoverContent align="end" className="flex flex-col gap-3">
        <div>
          <h2 className="m-0 text-sm font-medium">Strój gitary</h2>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            Mikrofon porównuje z nim to, co grasz.
          </p>
        </div>
        <TuningPanel {...panel} />
      </PopoverContent>
    </Popover>
  )
})
