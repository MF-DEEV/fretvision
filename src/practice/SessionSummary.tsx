import type { ReactNode } from 'react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { Button as Press } from '@animate-ui/react/primitives/buttons/button'
import { Effect } from '@animate-ui/react/primitives/effects/effect'
import { CountingNumber } from '@animate-ui/react/primitives/texts/counting-number'
import { Clock01 } from '@/components/animate-ui/icons/hugeicons/clock-01'
import { Flame } from '@/components/animate-ui/icons/hugeicons/flame'
import { Gauge } from '@/components/animate-ui/icons/hugeicons/gauge'
import { Repeat } from '@/components/animate-ui/icons/hugeicons/repeat'
import { RotateCcw } from '@/components/animate-ui/icons/hugeicons/rotate-ccw'
import { Target01 } from '@/components/animate-ui/icons/hugeicons/target-01'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useT } from '../i18n'
import { splitDuration } from '../progress/format'
import { TEMPO_MIN } from './keys'
import type { ShownSummary } from './useSession'

const ENTER = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
// the numbers count up from zero in under a second, after their card came in
const COUNT = { duration: 0.9, ease: [0.23, 1, 0.32, 1] as const }

function Count({ n, index }: { n: number; index: number }) {
  return (
    <CountingNumber number={n} transition={COUNT} delay={160 + index * 60} />
  )
}

function Stat({
  icon,
  label,
  children,
  testId,
  index,
}: {
  icon: ReactNode
  label: string
  children: ReactNode
  testId: string
  index: number
}) {
  return (
    <Effect
      fade
      slide={{ direction: 'up', offset: 8 }}
      delay={80 + index * 60}
      transition={ENTER}
    >
      <div className="relative flex h-full flex-col justify-between gap-2.5 px-1 py-1 sm:px-3">
        {index > 0 && (
          <BrushRule
            seed={`summary-col:${index}`}
            orientation="vertical"
            weight={1.5}
            className="left-0 text-line"
          />
        )}
        <span className="flex items-center gap-1.5 text-xs text-subtle max-sm:pl-2">
          {icon}
          {label}
        </span>
        <span
          className="font-display text-[1.75rem] leading-none font-semibold whitespace-nowrap text-foreground tabular-nums max-sm:pl-2 sm:text-[2.5rem]"
          data-testid={testId}
        >
          {children}
        </span>
      </div>
    </Effect>
  )
}

const unit =
  'ml-1 font-sans text-sm leading-none font-normal text-muted-foreground'

// Shown at the end of the song or of a loop
export function SessionSummaryDialog({
  shown,
  songName,
  onClose,
  onAgain,
  onSlower,
  onLoopBar,
}: {
  shown: ShownSummary | null
  songName: string
  onClose: () => void
  onAgain: () => void
  onSlower: () => void
  onLoopBar: (bar: number) => void
}) {
  return (
    <Dialog open={!!shown} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg" data-testid="summary">
        {shown && (
          <SummaryBody
            shown={shown}
            songName={songName}
            onAgain={onAgain}
            onSlower={onSlower}
            onLoopBar={onLoopBar}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function SummaryBody({
  shown,
  songName,
  onAgain,
  onSlower,
  onLoopBar,
}: {
  shown: ShownSummary
  songName: string
  onAgain: () => void
  onSlower: () => void
  onLoopBar: (bar: number) => void
}) {
  const t = useT()
  const { summary: s, ms, tempo, loop } = shown
  const time = splitDuration(ms)
  const measured = s.accuracy !== null
  const where = loop ? t.units.barRange(loop.first, loop.last) : null

  let note: string
  if (s.listened === 0) note = t.summary.micOff
  else if (!measured) note = t.summary.nothingHeard
  else
    note = `${t.summary.judged(s.judged, s.visits, s.byMic, s.byFingers)}${
      s.judged < s.visits ? t.summary.rest : ''
    }`

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">
          {shown.end === 'song' ? t.summary.song : t.summary.loop}
        </DialogTitle>
        <DialogDescription>
          {t.summary.where(songName, where, tempo)}
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-3 gap-0 py-1">
        <Stat
          index={0}
          icon={<Clock01 size={14} />}
          label={t.summary.time}
          testId="summary-time"
        >
          {time.min > 0 && (
            <>
              <Count n={time.min} index={0} />
              <span className={unit}>min</span>{' '}
            </>
          )}
          <Count n={time.sec} index={0} />
          <span className={unit}>s</span>
        </Stat>
        <Stat
          index={1}
          icon={<Target01 size={14} />}
          label={t.summary.accuracy}
          testId="summary-accuracy"
        >
          {measured ? (
            <>
              <Count n={Math.round(s.accuracy! * 100)} index={1} />
              <span className={unit}>%</span>
            </>
          ) : (
            <span className="font-sans text-base font-normal text-muted-foreground">
              {t.summary.none}
            </span>
          )}
        </Stat>
        <Stat
          index={2}
          icon={<Flame size={14} />}
          label={t.summary.streak}
          testId="summary-streak"
        >
          {measured ? (
            <Count n={s.streak} index={2} />
          ) : (
            <span className="font-sans text-base font-normal text-muted-foreground">
              {t.summary.none}
            </span>
          )}
        </Stat>
      </div>

      <p
        className="m-0 text-sm text-muted-foreground"
        data-testid="summary-note"
      >
        {note}
      </p>

      {measured && (
        <section
          aria-labelledby="hardest-title"
          className="flex flex-col gap-2"
        >
          <h3 id="hardest-title" className="m-0 label-mono">
            {t.summary.hardest}
          </h3>
          {s.hardest.length ? (
            <ul className="m-0 flex list-none flex-col p-0">
              {s.hardest.map((b, i) => (
                <li key={b.bar} className="relative">
                  {i > 0 && (
                    <BrushRule
                      seed={`hard-row:${i}`}
                      weight={1.3}
                      className="top-0 text-line"
                    />
                  )}
                  <Effect
                    fade
                    slide={{ direction: 'up', offset: 6 }}
                    delay={260 + i * 50}
                    transition={ENTER}
                  >
                    <AnimateIcon animateOnHover asChild>
                      <Press
                        type="button"
                        onClick={() => onLoopBar(b.bar)}
                        data-testid="hard-bar"
                        data-bar={b.bar}
                        aria-label={t.summary.loopBar(
                          b.bar,
                          b.misses,
                          b.judged,
                        )}
                        className="group relative isolate flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-sm px-3 text-left text-sm"
                      >
                        <InkSwatch
                          seed={`hard-bar:${b.bar}`}
                          variant="wash"
                          overflowX={0}
                          overflowY={0}
                          className="sumi-wash"
                        />
                        <span className="font-mono text-foreground tabular-nums">
                          {t.summary.bar(b.bar)}
                        </span>
                        <span className="flex-1 font-mono text-xs text-muted-foreground tabular-nums">
                          {t.summary.misses(b.misses, b.judged)}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-subtle transition-colors duration-(--dur-micro) group-hover:text-foreground">
                          <Repeat size={14} />
                          {t.summary.loopIt}
                        </span>
                      </Press>
                    </AnimateIcon>
                  </Effect>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-sm text-muted-foreground">
              {t.summary.clean}
            </p>
          )}
        </section>
      )}

      <DialogFooter className="bg-transparent">
        <AnimateIcon animateOnHover asChild>
          <Button
            variant="secondary"
            onClick={onSlower}
            disabled={tempo <= TEMPO_MIN}
            data-testid="summary-slower"
          >
            <Gauge size={18} />
            {t.summary.slower}
          </Button>
        </AnimateIcon>
        <AnimateIcon animateOnHover asChild>
          <Button onClick={onAgain} autoFocus data-testid="summary-again">
            <RotateCcw size={18} />
            {t.summary.again}
          </Button>
        </AnimateIcon>
      </DialogFooter>
    </>
  )
}
