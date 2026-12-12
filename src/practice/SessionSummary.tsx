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
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { counted, plural, splitDuration } from '../progress/format'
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
      <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-3">
        <span className="flex items-center gap-1.5 text-xs text-subtle">
          {icon}
          {label}
        </span>
        <span
          className="font-mono text-2xl leading-none font-semibold text-foreground tabular-nums"
          data-testid={testId}
        >
          {children}
        </span>
      </div>
    </Effect>
  )
}

const unit = 'ml-1 text-sm font-normal text-muted-foreground'

// Shown at the end of the song or of a loop (docs/DESIGN.md "5. Podsumowanie sesji")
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
  const { summary: s, ms, tempo, loop } = shown
  const time = splitDuration(ms)
  const measured = s.accuracy !== null
  const where = loop
    ? loop.first === loop.last
      ? `takt ${loop.first}`
      : `takty ${loop.first}–${loop.last}`
    : null

  let note: string
  if (s.listened === 0)
    note =
      'Mikrofon był wyłączony, więc nie mam z czego policzyć trafności. Włącz go przy następnym podejściu.'
  else if (!measured)
    note =
      'Mikrofon nie usłyszał żadnej nuty, którą dałoby się ocenić. Zagraj głośniej albo usiądź bliżej mikrofonu.'
  else
    note = `Ocenione ${s.judged} z ${counted(s.visits, 'uderzenia', 'uderzeń', 'uderzeń')}: ${s.byMic} ze słuchu${
      s.byFingers ? `, ${s.byFingers} z kamery` : ''
    }.${
      s.judged < s.visits
        ? ' Reszta przeszła bez oceny i nie liczy się do wyniku.'
        : ''
    }`

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg">
          {shown.end === 'song' ? 'Piosenka zagrana' : 'Pętla zagrana'}
        </DialogTitle>
        <DialogDescription>
          {songName}
          {where ? `, ${where}` : ''}, tempo {tempo}%
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-3 gap-2">
        <Stat
          index={0}
          icon={<Clock01 size={14} />}
          label="Czas"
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
          label="Trafność"
          testId="summary-accuracy"
        >
          {measured ? (
            <>
              <Count n={Math.round(s.accuracy! * 100)} index={1} />
              <span className={unit}>%</span>
            </>
          ) : (
            <span className="font-sans text-base font-normal text-muted-foreground">
              brak
            </span>
          )}
        </Stat>
        <Stat
          index={2}
          icon={<Flame size={14} />}
          label="Najdłuższa seria"
          testId="summary-streak"
        >
          {measured ? (
            <Count n={s.streak} index={2} />
          ) : (
            <span className="font-sans text-base font-normal text-muted-foreground">
              brak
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
          <h3
            id="hardest-title"
            className="m-0 text-xs font-medium tracking-wider text-subtle uppercase"
          >
            Najtrudniejsze takty
          </h3>
          {s.hardest.length ? (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {s.hardest.map((b, i) => (
                <li key={b.bar}>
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
                        aria-label={`Zapętl takt ${b.bar}: ${counted(b.misses, 'pomyłka', 'pomyłki', 'pomyłek')} na ${b.judged}`}
                        className="group flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border border-line px-3 text-left text-sm transition-colors duration-(--dur-micro) hover:border-line-strong hover:bg-raised"
                      >
                        <span className="font-mono text-foreground tabular-nums">
                          Takt {b.bar}
                        </span>
                        <span className="flex-1 font-mono text-xs text-muted-foreground tabular-nums">
                          {b.misses}{' '}
                          {plural(b.misses, 'pomyłka', 'pomyłki', 'pomyłek')} na{' '}
                          {b.judged}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-subtle transition-colors duration-(--dur-micro) group-hover:text-foreground">
                          <Repeat size={14} />
                          Zapętl
                        </span>
                      </Press>
                    </AnimateIcon>
                  </Effect>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-sm text-muted-foreground">
              Ani jednej pomyłki w ocenionych taktach.
            </p>
          )}
        </section>
      )}

      <DialogFooter className="bg-transparent">
        <AnimateIcon animateOnHover asChild>
          <Button
            variant="outline"
            onClick={onSlower}
            disabled={tempo <= TEMPO_MIN}
            data-testid="summary-slower"
          >
            <Gauge size={18} />
            Wolniej o 10%
          </Button>
        </AnimateIcon>
        <AnimateIcon animateOnHover asChild>
          <Button onClick={onAgain} autoFocus data-testid="summary-again">
            <RotateCcw size={18} />
            Jeszcze raz
          </Button>
        </AnimateIcon>
      </DialogFooter>
    </>
  )
}
