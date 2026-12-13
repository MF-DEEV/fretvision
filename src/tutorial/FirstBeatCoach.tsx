import { useEffect } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { Cancel01 } from '@/components/animate-ui/icons/hugeicons/cancel-01'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'

export type CoachPhase = 'waiting' | 'done'

const EASE = [0.23, 1, 0.32, 1] as const
export const DONE_MS = 6000

// The first exercise after the tour: wait mode holds the song on its first beat and
// this card says what to play; once the cursor moves on it says so and goes away
export function FirstBeatCoach({
  phase,
  text,
  micLive,
  onMic,
  onClose,
}: {
  phase: CoachPhase
  text: string // describeBeat of the first beat
  micLive: boolean
  onMic: () => void
  onClose: () => void
}) {
  const reduce = useReducedMotion()
  useEffect(() => {
    if (phase !== 'done') return
    const t = setTimeout(onClose, DONE_MS)
    return () => clearTimeout(t)
  }, [phase, onClose])
  return (
    <motion.section
      aria-label="Pierwsze uderzenie"
      data-testid="first-beat"
      data-phase={phase}
      initial={{ opacity: 0, y: reduce ? 0 : -8 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: reduce ? 0.12 : 0.26, ease: EASE },
      }}
      exit={{ opacity: 0, transition: { duration: reduce ? 0.12 : 0.18 } }}
      className="pointer-events-auto absolute top-4 right-4 left-18 z-10 flex flex-col gap-2 rounded-xl border border-line-strong bg-black/85 p-4 pr-12 text-sm text-foreground sm:left-auto sm:w-[22rem]"
    >
      <h2 className="m-0 label-mono">Pierwsze uderzenie</h2>
      <p className="m-0 text-pretty" role="status">
        {phase === 'waiting'
          ? `Zagraj ${text || 'to, co pokazują znaczki'}. Kursor stoi i czeka na Ciebie.`
          : 'Jest. Tak samo poczeka na każdą kolejną nutę. Spacja zatrzymuje piosenkę.'}
      </p>
      {phase === 'waiting' && !micLive && (
        <>
          <p className="m-0 flex flex-wrap items-center gap-1.5 text-meta text-muted-foreground">
            Mikrofon jest wyłączony, więc ocenia tylko kamera. Dalej przepuszcza
            też <Kbd className="font-mono">Enter</Kbd>
          </p>
          <Button
            variant="outline"
            className="self-start"
            data-testid="first-beat-mic"
            onClick={onMic}
          >
            Włącz mikrofon
          </Button>
        </>
      )}
      <AnimateIcon animateOnHover asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Zamknij"
          data-testid="first-beat-close"
          className="absolute top-1 right-1"
          onClick={onClose}
        >
          <Cancel01 size={18} />
        </Button>
      </AnimateIcon>
    </motion.section>
  )
}
