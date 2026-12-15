import { memo, useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { Tabs, TabsList, TabsTrigger } from '@animate-ui/react/primitives/tabs'
import { Repeat } from '@/components/animate-ui/icons/hugeicons/repeat'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkStone } from '@/components/sumi/InkStone'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { Enso } from '@/components/sumi/Enso'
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
import { barreOf } from './barre'
import { BarreStroke } from './ink'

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

// the finger as on the camera image: a stone of white ink with its number, an open
// ensō for an open string. The shape is seeded by string and finger, so a note that
// comes back looks the same.
function FingerMark({
  n,
  small,
  halo,
}: {
  n: Fingered
  small?: boolean
  halo?: boolean // a dark rim, for a stone that sits on a barre
}) {
  const size = small ? 18 : 24
  const seed = `finger:${n.string}:${n.finger}`
  return (
    <span
      className={cn(
        'relative grid shrink-0 place-items-center',
        small ? 'size-4.5' : 'size-6',
      )}
    >
      {n.finger === 0 ? (
        <Enso
          size={Math.round(size * 0.8)}
          seed={seed}
          weight={1.8}
          sweep={0.94}
        />
      ) : (
        <>
          <InkStone
            size={size}
            seed={seed}
            halo={halo ? 2 : undefined}
            className="absolute inset-0"
          />
          <span
            className={cn(
              'relative font-sans leading-none font-bold text-background',
              small ? 'text-[0.625rem]' : 'text-xs',
            )}
          >
            {n.finger}
          </span>
        </>
      )}
    </span>
  )
}

const ROW_H = 24 // px, one string row (h-6)
const ROW_GAP = 2 // px, gap-0.5
const BARRE_TAIL = 8 // px the barre's dry tail reaches below its last string

// The six strings: names and brush strings, still while the song moves (the notes on
// them change, the strings don't)
function Strings() {
  return (
    <ol aria-hidden="true" className="m-0 grid list-none gap-0.5 p-0">
      {STRING_NAMES.map((name, i) => (
        <li
          key={name + i}
          className="grid h-6 grid-cols-[1.25rem_1fr_1.5rem] items-center gap-2 font-mono text-sm"
        >
          <span className="text-subtle">{name}</span>
          <span className="relative h-full">
            <BrushRule
              seed={`panel-string:${i}`}
              weight={i < 3 ? 1.1 : 1.45}
              className="text-subtle/55"
            />
          </span>
          <span />
        </li>
      ))}
    </ol>
  )
}

// A vertical slice of tab: six strings, the fret on each and the finger to use, drawn
// like the logo: brush strings, stones for the fingers and the barre laid across the
// strings it holds down
function NotesSlice({
  beat,
  notes,
}: {
  beat: number
  notes: readonly Fingered[]
}) {
  const t = useT()
  const barre = barreOf(notes)
  return (
    // room below the low E for a barre's dry tail
    <div className="relative pb-2">
      <Strings />
      <AnimatePresence initial={false}>
        <motion.ol
          key={beat}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: FADE }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          className="absolute inset-x-0 top-0 m-0 grid list-none gap-0.5 p-0"
          aria-label={spoken(notes, t)}
        >
          {barre && (
            <BarreStroke
              width={24}
              // the frayed tail runs on past the last string, so the ink stays full
              // under every number on it
              height={
                (barre.last - barre.first) * (ROW_H + ROW_GAP) +
                ROW_H +
                BARRE_TAIL
              }
              seed={`barre:${barre.first}-${barre.last}`}
              className="absolute right-0 text-foreground"
              style={{ top: (barre.first - 1) * (ROW_H + ROW_GAP) }}
            />
          )}
          {STRING_NAMES.map((name, i) => {
            const n = notes.find((x) => x.string === i + 1)
            const onBarre = !!barre && !!n && barre.strings.includes(n.string)
            const underBarre =
              !!barre && i + 1 >= barre.first && i + 1 <= barre.last
            return (
              <li
                key={name + i}
                aria-hidden="true"
                className="grid h-6 grid-cols-[1.25rem_1fr_1.5rem] items-center gap-2 font-mono text-sm tabular-nums"
              >
                <span />
                <span className="relative flex h-full items-center">
                  {n && (
                    <span className="absolute left-3 bg-surface px-1 font-semibold text-foreground">
                      {n.fret}
                    </span>
                  )}
                </span>
                <span className="relative grid place-items-center text-foreground">
                  {n &&
                    (onBarre ? (
                      <span className="font-sans text-xs leading-none font-bold text-background">
                        {n.finger}
                      </span>
                    ) : (
                      <FingerMark n={n} halo={underBarre} />
                    ))}
                </span>
              </li>
            )
          })}
        </motion.ol>
      </AnimatePresence>
    </div>
  )
}

// The notes coming next, on one line: string, fret, finger, each on a dab of grey ink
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
      className="m-0 flex list-none flex-wrap gap-2.5 p-0"
      aria-label={spoken(notes, t)}
    >
      {notes.map((n) => (
        <li
          key={`${n.string}.${n.fret}`}
          aria-hidden="true"
          className="relative isolate flex h-7 items-center gap-1.5 px-2 font-mono text-xs text-muted-foreground tabular-nums"
        >
          <InkSwatch
            seed={`next:${n.string}:${n.fret}`}
            variant="wash"
            overflowX={3}
            overflowY={1}
            dryLength={5}
            className="text-line"
          />
          <span className="text-subtle">{STRING_NAMES[n.string - 1]}</span>
          <span className="font-semibold text-foreground">{n.fret}</span>
          <span className="text-foreground">
            <FingerMark n={n} small />
          </span>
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
  const t = useT()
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
          {size === 'lg' ? (
            <motion.div
              // the strings stay while notes follow each other; a rest swaps them
              key={notes.length ? 'strings' : `rest:${beat}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: FADE }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            >
              {notes.length ? (
                <NotesSlice beat={beat} notes={notes} />
              ) : (
                <p className="m-0 py-1 text-sm text-subtle">{t.panel.rest}</p>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={beat}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: FADE }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            >
              <NotesLine notes={notes} end={beat < 0} />
            </motion.div>
          )}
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
              className="pointer-events-none absolute inset-x-0 top-0 isolate h-11 transition-transform duration-(--dur-state) ease-(--ease-out-ui)"
              style={{ transform: `translateY(${active * (ROW + GAP)}px)` }}
            >
              <InkSwatch
                seed="section-highlight"
                variant="wash"
                overflowX={2}
                overflowY={0}
                className="text-line"
              />
            </span>
          )}
          {sections.map((s) => {
            const looped = sameLoop(loop, s)
            return (
              <div key={s.id} className="relative">
                <div className="flex items-center">
                  <TabsTrigger
                    value={s.id}
                    aria-controls={tabStripId}
                    data-testid="section"
                    whileTap={{ scale: 0.97 }}
                    className="relative isolate flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-left text-sm text-muted-foreground transition-colors duration-(--dur-micro) hover:text-foreground data-[state=active]:text-foreground"
                  >
                    <InkSwatch
                      seed={`section:${s.id}`}
                      variant="wash"
                      overflowX={0}
                      overflowY={0}
                      className="sumi-wash"
                    />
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
                          className="size-11 shrink-0 px-0 text-subtle active:scale-[0.97] aria-pressed:text-foreground [&>.sumi-select]:hidden"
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

      <div className="relative flex shrink-0 flex-col gap-4 p-4">
        <BrushRule
          seed="panel:chord"
          weight={1.6}
          className="inset-x-4 top-0 text-line"
        />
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
