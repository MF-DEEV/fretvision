import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { BrushCheck, BrushCross } from '@/components/sumi/BrushMarks'
import { BrushRule } from '@/components/sumi/BrushRule'
import { Enso } from '@/components/sumi/Enso'
import { cn } from '@/lib/utils'
import { BrandMark } from '../app/BrandMark'
import { useT } from '../i18n'
import type { Step } from './bootSteps'
import { ProgressRule } from './ink'

const IN = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
const OUT = { duration: 0.18, ease: [0.4, 0, 1, 1] as const }
const HOLD_MS = 450 // every row shows its dot for a moment before the card leaves

// Shown once per visit while the camera, the tab and both models start: real download
// progress for the models, then every row gets its painted check and the card leaves.
export function PracticeBoot({
  steps,
  onDone,
}: {
  steps: Step[]
  onDone: () => void
}) {
  const t = useT()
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
            aria-label={t.boot.label}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: IN }}
            exit={{ opacity: 0, scale: 0.98, transition: OUT }}
            className="grain relative w-full max-w-sm rounded-sm bg-surface/95 p-5 shadow-[0_24px_80px_-24px_rgb(0_0_0/0.9)]"
          >
            <BrushFrame seed="practice-boot" weight={1.7} drawIn />
            <header className="mb-4 flex items-center gap-3">
              <BrandMark small className="size-7" />
              <div className="min-w-0">
                <h2 className="m-0 font-display text-[1.0625rem] leading-tight font-semibold tracking-[0.015em]">
                  {t.boot.title}
                </h2>
                <p className="m-0 mt-0.5 text-xs text-subtle">{t.boot.note}</p>
              </div>
            </header>
            <ol className="m-0 flex list-none flex-col gap-1 p-0">
              {steps.map((s, i) => (
                <BootRow key={s.id} step={s} index={i + 1} />
              ))}
            </ol>
            <p className="sr-only" aria-live="polite">
              {current ? `${current.label}: ${current.text}` : t.boot.ready}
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
      <span className="font-mono text-label text-subtle tabular-nums">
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
          <span className="hidden font-mono text-label text-subtle tabular-nums sm:inline">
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
      {step.progress !== undefined &&
        step.state === 'busy' &&
        (step.progress === null ? (
          // size unknown: a short stroke of ink travels along the grey one
          <span
            aria-hidden="true"
            className="absolute inset-x-2 bottom-0.5 h-0 overflow-x-clip"
          >
            <BrushRule
              seed={`boot:${step.id}`}
              weight={1.5}
              className="text-line-strong"
            />
            <span className="boot-indeterminate absolute inset-y-0 left-0 block w-1/3">
              <BrushRule
                seed={`boot:${step.id}:run`}
                weight={1.5}
                className="text-foreground"
              />
            </span>
          </span>
        ) : (
          <ProgressRule
            seed={`boot:${step.id}`}
            value={step.progress}
            className="inset-x-2 bottom-0.5 h-0"
            trackClassName="text-line-strong"
          />
        ))}
    </li>
  )
}

// the ink language: a quiet ensō waits, an ensō painting itself works, a check is
// done, a cross failed
function StepGlyph({ state }: { state: Step['state'] }) {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-4 shrink-0 place-items-center text-foreground data-[state=off]:text-subtle data-[state=wait]:text-subtle"
      data-state={state}
    >
      {state === 'busy' ? (
        <Enso size={16} seed="boot-step" weight={1.6} loading />
      ) : state === 'done' ? (
        <BrushCheck size={16} seed="boot-step" weight={2} drawIn />
      ) : state === 'fail' ? (
        <BrushCross size={14} seed="boot-step" weight={1.8} drawIn />
      ) : (
        <Enso size={13} seed="boot-step:wait" weight={1.3} />
      )}
    </span>
  )
}
