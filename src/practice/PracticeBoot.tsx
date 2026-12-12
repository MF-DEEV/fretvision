import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { BrandMark } from '../app/BrandMark'
import type { Step } from './bootSteps'

const IN = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
const OUT = { duration: 0.18, ease: [0.4, 0, 1, 1] as const }
const HOLD_MS = 450 // every row shows its dot for a moment before the card leaves

// Shown once per visit while the camera, the tab and both models start: real download
// progress for the models, then every row turns into a dot and the card leaves.
export function PracticeBoot({
  steps,
  onDone,
}: {
  steps: Step[]
  onDone: () => void
}) {
  const settled = steps.every((s) => s.state !== 'busy' && s.state !== 'wait')
  const failed = steps.some((s) => s.state === 'fail' && s.id === 'camera')
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (gone || !settled) return
    const t = setTimeout(() => setGone(true), failed ? 0 : HOLD_MS)
    return () => clearTimeout(t)
  }, [gone, settled, failed])
  useEffect(() => {
    if (gone) onDone()
  }, [gone, onDone])
  const current = steps.find((s) => s.state === 'busy' || s.state === 'wait')

  return (
    <AnimatePresence>
      {!gone && (
        <motion.div
          key="boot"
          data-testid="practice-boot"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: IN }}
          exit={{ opacity: 0, transition: OUT }}
          className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-black/55 p-4"
        >
          <motion.section
            aria-label="Przygotowanie ćwiczenia"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: IN }}
            exit={{ opacity: 0, scale: 0.98, transition: OUT }}
            className="grain relative w-full max-w-sm overflow-hidden rounded-2xl border border-line-strong bg-surface/95 p-5 shadow-[0_24px_80px_-24px_rgb(0_0_0/0.9)]"
          >
            <header className="mb-4 flex items-center gap-3 [--brand-ink:var(--surface)]">
              <BrandMark small className="size-7" />
              <div className="min-w-0">
                <h2 className="m-0 text-[15px] leading-tight font-semibold">
                  Przygotowuję ćwiczenie
                </h2>
                <p className="m-0 mt-0.5 text-xs text-subtle">
                  Za pierwszym razem pobieram modele, potem idzie szybciej.
                </p>
              </div>
            </header>
            <ol className="m-0 flex list-none flex-col gap-1 p-0">
              {steps.map((s, i) => (
                <BootRow key={s.id} step={s} index={i + 1} />
              ))}
            </ol>
            <p className="sr-only" aria-live="polite">
              {current ? `${current.label}: ${current.text}` : 'Gotowe'}
            </p>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function BootRow({ step, index }: { step: Step; index: number }) {
  const muted = step.state === 'off' || step.state === 'wait'
  return (
    <li
      data-state={step.state}
      className="relative grid min-h-10 grid-cols-[1.75rem_1fr_auto] items-center gap-x-2 rounded-lg px-2"
    >
      <span className="font-mono text-[11px] text-subtle tabular-nums">
        {String(index).padStart(2, '0')}
      </span>
      <span
        className={cn(
          'text-sm transition-colors duration-(--dur-state)',
          muted ? 'text-subtle' : 'text-foreground',
        )}
      >
        {step.label}
      </span>
      <span className="flex items-center gap-2.5">
        {step.size && (
          <span className="hidden font-mono text-[11px] text-subtle tabular-nums sm:inline">
            {step.size}
          </span>
        )}
        <span
          className={cn(
            'min-w-[4.5rem] text-right font-mono text-xs tabular-nums',
            step.state === 'fail' ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {step.text}
        </span>
        <StepGlyph state={step.state} />
      </span>
      {step.progress !== undefined && step.state === 'busy' && (
        <span
          aria-hidden="true"
          className="absolute inset-x-2 bottom-0.5 h-px overflow-hidden bg-line-strong"
        >
          <span
            className={cn(
              'block h-full origin-left bg-foreground transition-transform duration-(--dur-state) ease-(--ease-out-ui)',
              step.progress === null && 'boot-indeterminate w-1/3',
            )}
            style={
              step.progress === null
                ? undefined
                : { transform: `scaleX(${step.progress})` }
            }
          />
        </span>
      )}
    </li>
  )
}

// the finger-mark language: a ring waits, a filling ring works, a dot is done
function StepGlyph({ state }: { state: Step['state'] }) {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-3 shrink-0 place-items-center rounded-full border-[1.5px] border-current text-foreground data-[state=off]:text-subtle data-[state=wait]:text-subtle"
      data-state={state}
    >
      {state === 'busy' && (
        <span className="boot-spin absolute -inset-[1.5px] rounded-full border-[1.5px] border-transparent border-t-foreground" />
      )}
      <span
        className={cn(
          'size-1.5 rounded-full bg-current transition-[scale,opacity] duration-(--dur-state) ease-(--ease-out-ui)',
          state === 'done' ? 'scale-100 opacity-100' : 'scale-0 opacity-0',
        )}
      />
      {state === 'fail' && (
        <span className="absolute h-[1.5px] w-2 rotate-45 bg-current" />
      )}
    </span>
  )
}
