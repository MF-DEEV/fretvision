import { memo, useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { Tabs, TabsList, TabsTrigger } from '@animate-ui/react/primitives/tabs'
import { Repeat } from '@/components/animate-ui/icons/hugeicons/repeat'
import { Toggle } from '@/components/ui/toggle'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { type Messages, useT } from '../i18n'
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

const spoken = (notes: readonly Fingered[], t: Messages) =>
  notes
    .map((n) =>
      n.fret === 0
        ? t.panel.openString(n.string)
        : t.panel.fretted(n.string, n.fret, n.finger),
    )
    .join('; ')

// the finger as on the camera image: white dot with its number, ring for an open string
function FingerMark({ n, small }: { n: Fingered; small?: boolean }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center',
        small ? 'size-4.5' : 'size-6',
      )}
    >
      {n.finger === 0 ? (
        <span className="size-[70%] rounded-full border-2 border-current" />
      ) : (
        <span
          className={cn(
            'grid size-full place-items-center rounded-full bg-current font-sans font-bold',
            small ? 'text-[0.625rem]' : 'text-xs',
          )}
        >
          <span className="text-background">{n.finger}</span>
        </span>
      )}
    </span>
  )
}

// A vertical slice of tab: six strings, the fret on each and the finger to use
function NotesSlice({ notes }: { notes: readonly Fingered[] }) {
  const t = useT()
  if (!notes.length)
    return <p className="m-0 py-1 text-sm text-subtle">{t.panel.rest}</p>
  return (
    <ol
      className="m-0 grid list-none gap-0.5 p-0"
      aria-label={spoken(notes, t)}
    >
      {STRING_NAMES.map((name, i) => {
        const n = notes.find((x) => x.string === i + 1)
        return (
          <li
            key={name + i}
            aria-hidden="true"
            className="grid h-6 grid-cols-[1.25rem_1fr_auto] items-center gap-2 font-mono text-sm tabular-nums"
          >
            <span className="text-subtle">{name}</span>
            <span className="relative flex h-full items-center">
              <span className="h-px w-full bg-white/20" />
              {n && (
                <span className="absolute left-3 bg-surface px-1 font-semibold text-foreground">
                  {n.fret}
                </span>
              )}
            </span>
            <span className="text-foreground">{n && <FingerMark n={n} />}</span>
          </li>
        )
      })}
    </ol>
  )
}

// The notes coming next, on one line: string, fret, finger
// end: nothing comes after these notes (the last beat of a song that stops there)
function NotesLine({
  notes,
  end = false,
}: {
  notes: readonly Fingered[]
  end?: boolean
}) {
  const t = useT()
  if (!notes.length)
    return (
      <p className="m-0 text-sm text-subtle">
        {end ? t.panel.songEnd : t.panel.rest}
      </p>
    )
  return (
    <ul
      className="m-0 flex list-none flex-wrap gap-1.5 p-0"
      aria-label={spoken(notes, t)}
    >
      {notes.map((n) => (
        <li
          key={`${n.string}.${n.fret}`}
          aria-hidden="true"
          className="flex h-7 items-center gap-1.5 rounded-md border border-line px-2 font-mono text-xs text-muted-foreground tabular-nums"
        >
          <span className="text-subtle">{STRING_NAMES[n.string - 1]}</span>
          <span className="font-semibold">{n.fret}</span>
          <FingerMark n={n} small />
        </li>
      ))}
    </ul>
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
    <section
      aria-label={title}
      data-testid={testId}
      data-tour={testId}
      data-beat={beat}
    >
      <h3 className="m-0 mb-1.5 label-mono">{title}</h3>
      <AutoHeight deps={[notes.length === 0]}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={beat}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: FADE }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
          >
            {size === 'lg' ? (
              <NotesSlice notes={notes} />
            ) : (
              <NotesLine notes={notes} end={beat < 0} />
            )}
          </motion.div>
        </AnimatePresence>
      </AutoHeight>
    </section>
  )
}

const ROW = 44 // px, one section row (h-11)
const GAP = 2 // px, gap-0.5

// Song parts as Animate UI Tabs (roles, arrow keys) with a highlight that slides on a
// transform. Animate UI's TabsHighlight (a layoutId) hit a motion 15.0.2 projection
// error here ("reading 'x'" in isCorrecting) when other updates ran during its glide.
// Kept apart from the notes below, so it re-renders only when the part or loop changes.
const SectionTabs = memo(function SectionTabs({
  sections,
  activeSection,
  loop,
  onSection,
  onLoopSection,
  tabStripId,
}: {
  sections: SongSection[]
  activeSection: string | null
  loop: LoopRange | null
  onSection: (s: SongSection) => void
  onLoopSection: (s: SongSection) => void
  tabStripId: string
}) {
  const t = useT()
  const active = sections.findIndex((s) => s.id === activeSection)
  const listRef = useRef<HTMLElement>(null)
  // a long song: the part playing now stays in view while the list scrolls
  useEffect(() => {
    const row = listRef.current?.querySelectorAll('[role="tab"]')[active]
    row?.scrollIntoView?.({ block: 'nearest' })
  }, [active])
  return (
    <section
      ref={listRef}
      aria-labelledby="sections-title"
      className="min-h-28 shrink overflow-y-auto p-4"
    >
      <h2 id="sections-title" className="m-0 mb-2 label-mono">
        {t.panel.sections}
      </h2>
      <Tabs
        value={activeSection ?? ''}
        onValueChange={(id) => {
          const s = sections.find((x) => x.id === id)
          if (s) onSection(s)
        }}
        orientation="vertical"
      >
        <TabsList
          className="relative flex flex-col gap-0.5"
          aria-label={t.panel.sectionsLabel}
        >
          {active >= 0 && (
            <span
              aria-hidden="true"
              data-testid="section-highlight"
              className="pointer-events-none absolute inset-x-0 top-0 h-11 rounded-lg bg-raised transition-transform duration-(--dur-state) ease-(--ease-out-ui)"
              style={{ transform: `translateY(${active * (ROW + GAP)}px)` }}
            />
          )}
          {sections.map((s) => {
            const looped = sameLoop(loop, s)
            return (
              <div key={s.id} className="relative">
                <div className="flex items-center rounded-lg transition-colors duration-(--dur-micro) hover:bg-white/[0.03]">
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
                          aria-label={t.panel.loopSection(s.name)}
                          data-testid="section-loop"
                          className="size-11 shrink-0 px-0 text-subtle active:scale-[0.97] aria-pressed:bg-transparent aria-pressed:text-foreground"
                        >
                          <Repeat size={18} />
                        </Toggle>
                      </AnimateIcon>
                    </TooltipTrigger>
                    <TooltipContent side="left">
                      {looped ? t.panel.loopOff : t.panel.loopThis}
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            )
          })}
        </TabsList>
      </Tabs>
    </section>
  )
})

// Song parts (clicking one jumps there) and the notes to play now and next. Inline
// beside the camera on wide screens, in a sheet on phones.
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
  const t = useT()
  return (
    <div className="flex h-full min-h-0 flex-col">
      <SectionTabs
        sections={sections}
        activeSection={activeSection}
        loop={loop}
        onSection={onSection}
        onLoopSection={onLoopSection}
        tabStripId={tabStripId}
      />

      <div className="flex shrink-0 flex-col gap-4 border-t border-line p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 label-mono">{t.panel.chord}</h2>
          <span className="font-mono text-xs text-subtle tabular-nums">
            {t.units.barRange(bar, bar)}
          </span>
        </div>
        <NotesCard
          title={t.panel.now}
          beat={beat}
          notes={now}
          size="lg"
          testId="notes-now"
        />
        <NotesCard
          title={t.panel.next}
          beat={nextBeat}
          notes={next}
          size="sm"
          testId="notes-next"
        />
      </div>
    </div>
  )
})
