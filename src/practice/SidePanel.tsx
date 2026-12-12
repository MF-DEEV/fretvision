import { memo } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import {
  Tabs,
  TabsHighlight,
  TabsHighlightItem,
  TabsList,
  TabsTrigger,
} from '@animate-ui/react/primitives/tabs'
import { Repeat } from '@/components/animate-ui/icons/hugeicons/repeat'
import { Toggle } from '@/components/ui/toggle'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { LoopRange } from '../song/clock'
import type { Fingered } from '../song/fingering'
import type { SongSection } from '../song/sections'

const STRING_NAMES = ['e', 'B', 'G', 'D', 'A', 'E'] // 1 = high E
const FADE = { duration: 0.16, ease: [0.23, 1, 0.32, 1] as const }

const sameLoop = (l: LoopRange | null, s: SongSection) =>
  !!l && l.first === s.first && l.last === s.last

function barsLabel(s: SongSection) {
  return s.first === s.last ? `${s.first}` : `${s.first}–${s.last}`
}

// A vertical slice of tab: six strings, the fret on each and the finger to use, drawn
// like the dots on the camera image (white dot with a number, ring for an open string)
function NotesSlice({
  notes,
  size,
}: {
  notes: readonly Fingered[]
  size: 'lg' | 'sm'
}) {
  if (!notes.length)
    return <p className="m-0 py-1 text-sm text-subtle">Pauza, nic nie grasz</p>
  const lg = size === 'lg'
  return (
    <ol
      className={cn('m-0 grid list-none p-0', lg ? 'gap-0.5' : 'gap-0')}
      aria-label={notes
        .map((n) =>
          n.fret === 0
            ? `struna ${n.string} pusta`
            : `struna ${n.string}, próg ${n.fret}, palec ${n.finger}`,
        )
        .join('; ')}
    >
      {STRING_NAMES.map((name, i) => {
        const n = notes.find((x) => x.string === i + 1)
        return (
          <li
            key={name + i}
            aria-hidden="true"
            className={cn(
              'grid grid-cols-[1.25rem_1fr_auto] items-center gap-2 font-mono tabular-nums',
              lg ? 'h-6 text-sm' : 'h-4.5 text-xs',
            )}
          >
            <span className="text-subtle">{name}</span>
            <span className="relative flex h-full items-center">
              <span className="h-px w-full bg-white/20" />
              {n && (
                <span
                  className={cn(
                    'absolute left-3 bg-surface px-1 font-semibold',
                    lg ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {n.fret}
                </span>
              )}
            </span>
            <span
              className={cn(
                'grid place-items-center',
                lg ? 'size-6' : 'size-4.5',
              )}
            >
              {n &&
                (n.finger === 0 ? (
                  <span className="size-[70%] rounded-full border-2 border-foreground" />
                ) : (
                  <span
                    className={cn(
                      'grid size-full place-items-center rounded-full font-sans font-bold',
                      lg
                        ? 'bg-foreground text-xs text-background'
                        : 'bg-muted-foreground text-[0.625rem] text-background',
                    )}
                  >
                    {n.finger}
                  </span>
                ))}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function NotesCard({
  title,
  beat,
  notes,
  size,
  testId,
}: {
  title: string
  beat: number
  notes: readonly Fingered[]
  size: 'lg' | 'sm'
  testId: string
}) {
  return (
    <section aria-label={title} data-testid={testId} data-beat={beat}>
      <h3 className="m-0 mb-1.5 text-xs font-medium tracking-wide text-subtle uppercase">
        {title}
      </h3>
      <AutoHeight deps={[notes.length === 0]}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={beat}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: FADE }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
          >
            <NotesSlice notes={notes} size={size} />
          </motion.div>
        </AnimatePresence>
      </AutoHeight>
    </section>
  )
}

// Song parts (Tabs with a sliding highlight: clicking one jumps there) and the notes to
// play now and next. Inline beside the camera on wide screens, in a sheet on phones.
export const SidePanel = memo(function SidePanel({
  sections,
  activeSection,
  loop,
  onSection,
  onLoopSection,
  beat,
  bar,
  now,
  next,
  nextBeat,
  tabStripId,
}: {
  sections: SongSection[]
  activeSection: string | null
  loop: LoopRange | null
  onSection: (s: SongSection) => void
  onLoopSection: (s: SongSection) => void
  beat: number
  bar: number
  now: readonly Fingered[]
  next: readonly Fingered[]
  nextBeat: number
  tabStripId: string
}) {
  return (
    <div className="flex min-h-0 flex-col gap-5 overflow-y-auto p-4">
      <section aria-labelledby="sections-title">
        <h2
          id="sections-title"
          className="m-0 mb-2 text-xs font-medium tracking-wide text-subtle uppercase"
        >
          Sekcje
        </h2>
        <Tabs
          value={activeSection ?? ''}
          onValueChange={(id) => {
            const s = sections.find((x) => x.id === id)
            if (s) onSection(s)
          }}
          orientation="vertical"
        >
          <TabsHighlight className="inset-0 rounded-lg bg-raised">
            <TabsList
              className="flex flex-col gap-0.5"
              aria-label="Sekcje piosenki"
            >
              {sections.map((s) => {
                const looped = sameLoop(loop, s)
                return (
                  <TabsHighlightItem key={s.id} value={s.id}>
                    <div className="flex items-center rounded-lg">
                      <TabsTrigger
                        value={s.id}
                        aria-controls={tabStripId}
                        data-testid="section"
                        whileTap={{ scale: 0.97 }}
                        className="flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-left text-sm text-muted-foreground transition-colors duration-(--dur-micro) hover:text-foreground data-[state=active]:text-foreground"
                      >
                        <span className="truncate">{s.name}</span>
                        <span className="shrink-0 font-mono text-xs text-subtle tabular-nums">
                          {barsLabel(s)}
                        </span>
                      </TabsTrigger>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <AnimateIcon animateOnHover asChild>
                            <Toggle
                              size="default"
                              pressed={looped}
                              onPressedChange={() => onLoopSection(s)}
                              aria-label={`Zapętl: ${s.name}`}
                              data-testid="section-loop"
                              className="size-11 shrink-0 px-0 text-subtle active:scale-[0.97] data-[state=on]:bg-transparent data-[state=on]:text-foreground"
                            >
                              <Repeat size={18} />
                            </Toggle>
                          </AnimateIcon>
                        </TooltipTrigger>
                        <TooltipContent side="left">
                          {looped ? 'Wyłącz pętlę' : 'Zapętl tę sekcję'}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </TabsHighlightItem>
                )
              })}
            </TabsList>
          </TabsHighlight>
        </Tabs>
      </section>

      <div className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 text-xs font-medium tracking-wide text-subtle uppercase">
            Chwyt
          </h2>
          <span className="font-mono text-xs text-subtle tabular-nums">
            takt {bar}
          </span>
        </div>
        <NotesCard
          title="Teraz"
          beat={beat}
          notes={now}
          size="lg"
          testId="notes-now"
        />
        <NotesCard
          title="Dalej"
          beat={nextBeat}
          notes={next}
          size="sm"
          testId="notes-next"
        />
      </div>
    </div>
  )
})
