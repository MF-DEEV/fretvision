import { AnimatePresence, motion } from 'motion/react'
import { Enso } from '@/components/sumi/Enso'
import { InkStone } from '@/components/sumi/InkStone'
import type { CountIn } from '../song/clock'

const IN = { duration: 0.24, ease: [0.23, 1, 0.32, 1] as const }
const OUT = { duration: 0.18, ease: [0.4, 0, 1, 1] as const }
// the old digit is mostly gone before the new one shows, so two never stack up
const DIGIT_IN = { ...IN, delay: 0.06 }
const DIGIT_OUT = { duration: 0.12, ease: [0.4, 0, 1, 1] as const }

// "1-2-3-4" before the start: big Mincho digits in the middle of the camera image, each
// one slides up into place and leaves upwards (only fades with reduced motion). Under
// them one mark per beat: an open ensō, a stone of ink once counted.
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
            className="font-display text-[clamp(6.5rem,26vmin,14rem)] leading-none font-semibold text-white tabular-nums [paint-order:stroke_fill] [-webkit-text-stroke:6px_rgba(0,0,0,0.85)]"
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
            className="flex gap-2.5 text-white"
          >
            {Array.from({ length: counting.of }, (_, i) => (
              <span
                key={i}
                className="relative grid size-3.5 place-items-center"
              >
                {i < counting.beat ? (
                  <InkStone size={15} seed={`count:${i}`} halo={1.5} />
                ) : (
                  <Enso size={14} seed={`count:${i}`} weight={1.9} halo={1.5} />
                )}
              </span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
