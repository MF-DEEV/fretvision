import { AnimatePresence, motion } from 'motion/react'
import { cn } from '@/lib/utils'
import type { CountIn } from '../song/clock'

const IN = { duration: 0.24, ease: [0.23, 1, 0.32, 1] as const }
const OUT = { duration: 0.18, ease: [0.4, 0, 1, 1] as const }
// the old digit is mostly gone before the new one shows, so two never stack up
const DIGIT_IN = { ...IN, delay: 0.06 }
const DIGIT_OUT = { duration: 0.12, ease: [0.4, 0, 1, 1] as const }

// "1-2-3-4" before the start: big digits in the middle of the camera image, each one
// slides up into place and leaves upwards (only fades with reduced motion)
export function CountInOverlay({ counting }: { counting: CountIn | null }) {
  return (
    <div
      aria-hidden="true"
      data-testid="count-in"
      data-beat={counting?.beat ?? ''}
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {counting && (
          <motion.span
            key={counting.beat}
            initial={{ opacity: 0, y: 56 }}
            animate={{ opacity: 1, y: 0, transition: DIGIT_IN }}
            exit={{ opacity: 0, y: -72, transition: DIGIT_OUT }}
            className="font-mono text-[clamp(6rem,24vmin,13rem)] leading-none font-semibold text-white tabular-nums [paint-order:stroke_fill] [-webkit-text-stroke:6px_rgba(0,0,0,0.85)]"
          >
            {counting.beat}
          </motion.span>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {counting && (
          <motion.div
            key="dots"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: IN }}
            exit={{ opacity: 0, transition: OUT }}
            className="flex gap-2"
          >
            {Array.from({ length: counting.of }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'size-2.5 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.7)] transition-colors duration-(--dur-micro)',
                  i < counting.beat ? 'bg-white' : 'bg-transparent',
                )}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
