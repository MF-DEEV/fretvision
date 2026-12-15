import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { ease } from '@animate-ui/react/utils/motion'
import { Effect } from '@animate-ui/react/primitives/effects/effect'
import {
  PinnedList,
  PinnedListItem,
  PinnedListItems,
  PinnedListLabel,
  PinnedListPinned,
  PinnedListTrigger,
  PinnedListUnpinned,
} from '@animate-ui/react/primitives/pinned-list'
import { PageTransitionShared } from '@/components/animate-ui/components/page-transition'
import { ArrowRight01 } from '@/components/animate-ui/icons/hugeicons/arrow-right-01'
import { Pin } from '@/components/animate-ui/icons/hugeicons/pin'
import { Play } from '@/components/animate-ui/icons/hugeicons/play'
import { PinOff } from '@/components/animate-ui/icons/hugeicons/pin-off'
import { Refresh } from '@/components/animate-ui/icons/hugeicons/refresh'
import { Search01 } from '@/components/animate-ui/icons/hugeicons/search-01'
import { Button as Press } from '@animate-ui/react/primitives/buttons/button'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { DryFrame } from '@/components/sumi/DryFrame'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Kbd } from '@/components/ui/kbd'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Skeleton } from '@/components/ui/skeleton'
import { BrandMark } from '../app/BrandMark'
import { EmptyNeck } from '../app/EmptyNeck'
import { useFirstView } from '../app/firstView'
import { HeaderRule } from '../app/HeaderRule'
import { lastSong } from '../app/lastSong'
import { usePalette } from '../app/palette-context'
import { modKey } from '../app/platform'
import { useSongs } from '../app/songs-context'
import { useT } from '../i18n'
import { SongStats } from '../progress/SongStats'
import { SettingsButton } from '../settings/SettingsButton'
import {
  practicePath,
  sharedTitleName,
  type SongEntry,
  splitPinned,
} from './songs'
import { fretRange } from './songShape'
import { SongFingerprint } from './SongFingerprint'

const STAGGER_MS = 40
const GROUP_LABEL = 'flex items-baseline gap-2 px-3 pb-3 label-mono'
const ENTER = { duration: 0.26, ease: ease.out }

// rows stagger in once, on the first load; later mounts (a pinned row moving) don't
let entranceDone = false

export default function LibraryPage() {
  const { state, reload } = useSongs()
  const { setOpen } = usePalette()
  const t = useT()

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <title>{`${t.library.title}${t.common.appSuffix}`}</title>
      <header className="relative flex h-16 shrink-0 items-center gap-2 px-3 md:gap-3 md:px-5">
        <HeaderRule seed="library-header" />
        <SidebarTrigger className="hidden md:inline-flex" />
        <BrandMark small className="size-6 md:hidden" />
        <span className="flex items-baseline gap-3">
          <h1 className="font-display text-xl leading-none font-semibold tracking-[0.015em]">
            {t.library.title}
          </h1>
          {state.status === 'ready' && (
            <span className="hidden font-mono text-sm leading-none text-subtle tabular-nums sm:inline">
              {t.library.songs(state.songs.length)}
            </span>
          )}
        </span>
        <AnimateIcon animateOnHover asChild>
          <Press
            type="button"
            onClick={() => setOpen(true)}
            className="group/search relative isolate ml-auto flex h-11 w-11 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors duration-(--dur-micro) hover:text-foreground sm:w-72 sm:justify-start sm:px-3"
            aria-label={t.library.search}
            aria-keyshortcuts="Meta+K Control+K"
          >
            <BrushFrame
              seed="library-search"
              weight={1.5}
              inset={1}
              className="text-line-strong transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-hover/search:text-subtle group-focus-visible/search:text-subtle"
            />
            <InkSwatch
              seed="library-search:wash"
              variant="wash"
              overflowX={2}
              overflowY={0}
              className="sumi-wash"
            />
            <Search01 size={18} />
            <span className="hidden sm:inline">{t.library.searchShort}</span>
            <Kbd className="ml-auto hidden font-mono sm:inline-flex">
              {modKey} K
            </Kbd>
          </Press>
        </AnimateIcon>
        <SettingsButton className="md:hidden" />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-3 pt-8 pb-28 md:px-8 md:pt-12 md:pb-16">
          {state.status === 'loading' && <LoadingRows />}
          {state.status === 'error' && (
            <LibraryEmpty
              title={t.library.errorTitle}
              description={t.library.errorBody}
              action={t.common.retry}
              onAction={reload}
              variant="error"
            />
          )}
          {state.status === 'ready' && state.songs.length === 0 && (
            <LibraryEmpty
              title={t.library.emptyTitle}
              description={t.library.emptyBody}
              action={t.library.emptyAction}
              onAction={reload}
              variant="empty"
            />
          )}
          {state.status === 'ready' && state.songs.length > 0 && (
            <>
              <ContinueCard songs={state.songs} />
              <SongList songs={state.songs} />
              <p className="mt-14 px-3 text-meta leading-relaxed text-pretty text-subtle">
                {t.library.foldersBefore}
                <InkCode>songs/public</InkCode>
                {t.library.foldersAnd}
                <InkCode>songs/private</InkCode>
                {t.library.foldersAfter}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function SongList({ songs }: { songs: SongEntry[] }) {
  const { pinned, togglePin } = useSongs()
  const t = useT()
  const groups = splitPinned(songs, pinned)
  const order = new Map(
    [...groups.pinned, ...groups.rest].map((s, i) => [s.id, i]),
  )

  return (
    <PinnedList onPinnedChange={togglePin} className="flex flex-col gap-10">
      <PinnedListPinned>
        <PinnedListLabel className={GROUP_LABEL}>
          {t.library.pinned}
          <Count n={groups.pinned.length} />
        </PinnedListLabel>
        <AnimatePresence initial={false} mode="popLayout">
          {groups.pinned.length === 0 && (
            <motion.p
              key="pin-hint"
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: ENTER }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              className="relative isolate mx-1 flex min-h-12 items-center gap-2.5 px-3.5 text-meta text-subtle"
            >
              <DryFrame seed="pin-hint" className="text-line-strong" />
              <Pin size={16} className="shrink-0" />
              {t.library.pinHint}
            </motion.p>
          )}
        </AnimatePresence>
        <PinnedListItems className={ROWS}>
          {groups.pinned.map((s) => (
            <SongRow key={s.id} song={s} pinned index={order.get(s.id)!} />
          ))}
        </PinnedListItems>
      </PinnedListPinned>
      <PinnedListUnpinned>
        <PinnedListLabel
          hide={groups.rest.length === 0}
          className={GROUP_LABEL}
        >
          {t.library.all}
          <Count n={groups.rest.length} />
        </PinnedListLabel>
        <PinnedListItems className={ROWS}>
          {groups.rest.map((s) => (
            <SongRow
              key={s.id}
              song={s}
              pinned={false}
              index={order.get(s.id)!}
            />
          ))}
        </PinnedListItems>
      </PinnedListUnpinned>
    </PinnedList>
  )
}

// rows sit one under another with a thin brush stroke between them (none under the last)
const ROWS = 'flex flex-col [&>*:last-child_.row-rule]:hidden'

function SongRow({
  song,
  pinned,
  index,
}: {
  song: SongEntry
  pinned: boolean
  index: number
}) {
  // decided once per mount, so a row moving between groups appears in place
  const [stagger] = useState(() => !entranceDone)
  const t = useT()

  const shape = song.shape
  const details = [
    shape && t.units.bars(shape.bars),
    shape?.meter && `${shape.meter[0]}/${shape.meter[1]}`,
  ].filter(Boolean)

  // the row's look: an ink wash behind the link on hover and press, and one thin
  // stroke under it that paints itself in with the row's entrance
  const row = (
    <div className="song-row relative flex items-start gap-1 pr-1 sm:items-center">
      <AnimateIcon animateOnHover asChild>
        <Press asChild>
          <Link
            to={practicePath(song.id)}
            className="group/row relative isolate flex min-h-[4.5rem] min-w-0 flex-1 flex-col gap-2.5 rounded-lg px-3 py-3.5 sm:flex-row sm:items-center sm:gap-5"
          >
            <InkSwatch
              seed={`song-row:${song.id}`}
              variant="wash"
              overflowX={4}
              overflowY={0}
              className="sumi-wash"
            />
            <span className="hidden w-40 shrink-0 flex-col gap-1.5 sm:flex">
              {shape && (
                <>
                  <SongFingerprint
                    shape={shape}
                    animate={stagger}
                    className="w-full opacity-85 transition-opacity duration-(--dur-state) group-hover/row:opacity-100"
                  />
                  <span
                    aria-hidden="true"
                    className="pl-[8%] font-mono text-micro leading-none tracking-wide text-subtle"
                  >
                    {t.units.frets(...fretRange(shape))}
                  </span>
                </>
              )}
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-4">
              <PageTransitionShared
                name={sharedTitleName(song.id)}
                className="min-w-0 flex-1"
              >
                <span className="block truncate text-row leading-snug font-medium text-foreground">
                  {song.name}
                </span>
                <span className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-meta text-muted-foreground">
                  {song.artist && (
                    <span className="truncate">{song.artist}</span>
                  )}
                  {details.map((d) => (
                    <span
                      key={d as string}
                      className="hidden shrink-0 font-mono text-xs text-subtle before:mr-1.5 before:content-['·'_/_''] first:before:hidden sm:inline"
                    >
                      {d}
                    </span>
                  ))}
                  {shape && (
                    <span className="sr-only">{`, ${t.units.frets(...fretRange(shape))}`}</span>
                  )}
                </span>
              </PageTransitionShared>
              {/* right-aligned meta: per-song practice stats go first in this group */}
              <span
                data-slot="song-meta"
                className="flex shrink-0 items-center gap-4"
              >
                <SongStats songId={song.id} />
                {song.tempo !== null && (
                  <span className="flex w-10 flex-col items-end font-mono tabular-nums">
                    <span className="sr-only">{`, ${song.tempo} BPM`}</span>
                    <span
                      aria-hidden="true"
                      className="text-row leading-tight text-foreground"
                    >
                      {song.tempo}
                    </span>
                    <span
                      aria-hidden="true"
                      className="label-mono text-micro leading-tight"
                    >
                      BPM
                    </span>
                  </span>
                )}
                <ArrowRight01
                  size={18}
                  className="hidden -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,translate] duration-(--dur-state) ease-(--ease-out-ui) group-hover/row:translate-x-0 group-hover/row:opacity-100 group-focus-visible/row:translate-x-0 group-focus-visible/row:opacity-100 sm:block"
                />
              </span>
            </span>
            {shape && (
              <SongFingerprint
                shape={shape}
                width={320}
                animate={stagger}
                className="w-full opacity-85 sm:hidden"
              />
            )}
          </Link>
        </Press>
      </AnimateIcon>
      <AnimateIcon animateOnHover asChild>
        <PinnedListTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={pinned}
            aria-label={
              pinned ? t.library.unpin(song.name) : t.library.pin(song.name)
            }
            className="mt-1.5 text-subtle hover:text-foreground aria-pressed:text-foreground sm:mt-0"
          >
            {pinned ? <PinOff size={20} /> : <Pin size={20} />}
          </Button>
        </PinnedListTrigger>
      </AnimateIcon>
      <BrushRule
        seed={`song-rule:${song.id}`}
        weight={1.5}
        drawIn={stagger}
        delay={160 + index * STAGGER_MS}
        className="row-rule inset-x-3 top-auto bottom-0 translate-y-1/2 text-line"
      />
    </div>
  )

  return (
    <PinnedListItem id={song.id} customTrigger>
      {stagger ? (
        <Effect
          fade
          slide={{ direction: 'up', offset: 12 }}
          delay={index * STAGGER_MS}
          transition={ENTER}
          onAnimationComplete={() => {
            entranceDone = true
          }}
        >
          {row}
        </Effect>
      ) : (
        row
      )}
    </PinnedListItem>
  )
}

// The song practised last, large, with one clear way back into it
function ContinueCard({ songs }: { songs: SongEntry[] }) {
  // read once per mount: the practice screen updates it while the library is away
  const [song] = useState(() => lastSong(songs))
  const t = useT()
  const first = useFirstView('continue-card')
  if (!song) return null
  const shape = song.shape
  const details = [
    song.tempo !== null && `${song.tempo} BPM`,
    shape && t.units.bars(shape.bars),
    shape?.meter && `${shape.meter[0]}/${shape.meter[1]}`,
  ].filter(Boolean)
  return (
    <Effect fade slide={{ direction: 'up', offset: 12 }} transition={ENTER}>
      <section aria-labelledby="continue-title" className="mb-12">
        <h2 id="continue-title" className={GROUP_LABEL}>
          {t.library.last}
        </h2>
        <AnimateIcon animateOnHover asChild>
          <Press asChild>
            <Link
              to={practicePath(song.id)}
              className="song-row group/row relative isolate flex flex-col gap-6 rounded-sm p-5 sm:p-7"
            >
              <BrushFrame
                seed="continue-card"
                weight={1.7}
                drawIn={first}
                delay={120}
                className="text-line-strong transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-hover/row:text-subtle group-focus-visible/row:text-subtle"
              />
              <span className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <span className="min-w-0">
                  <span className="block truncate font-display text-[1.625rem] leading-tight font-semibold tracking-[0.01em] text-foreground">
                    {song.name}
                  </span>
                  <span className="mt-1.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm text-muted-foreground">
                    {song.artist && <span>{song.artist}</span>}
                    {details.map((d) => (
                      <span
                        key={d as string}
                        className="font-mono text-xs text-subtle before:mr-1.5 before:content-['·'_/_''] first:before:hidden"
                      >
                        {d}
                      </span>
                    ))}
                  </span>
                </span>
                <span className="relative isolate inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start px-5 text-sm font-medium text-primary-foreground">
                  <InkSwatch
                    seed="continue-action"
                    className="text-foreground transition-colors duration-(--dur-micro) ease-(--ease-out-ui) group-hover/row:text-[#e6e6e6] group-active/row:text-[#d4d4d4]"
                  />
                  <Play size={18} />
                  {t.library.continue}
                </span>
              </span>
              {shape && (
                <SongFingerprint
                  shape={shape}
                  width={480}
                  className="w-full opacity-90"
                />
              )}
            </Link>
          </Press>
        </AnimateIcon>
      </section>
    </Effect>
  )
}

function LoadingRows() {
  const t = useT()
  return (
    <div className="flex flex-col gap-1 pt-7" aria-busy="true">
      <span className="sr-only">{t.library.loading}</span>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex min-h-[4.5rem] items-center gap-3 px-2 sm:gap-5 sm:px-3"
        >
          <Skeleton className="h-8 w-[5.25rem] rounded-md bg-raised sm:h-11 sm:w-36" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2 bg-raised" />
            <Skeleton className="h-3 w-1/3 bg-raised" />
          </div>
          <Skeleton className="h-7 w-10 bg-raised" />
        </div>
      ))}
    </div>
  )
}

// a folder name on a small dab of grey ink, like a key
function InkCode({ children }: { children: string }) {
  return (
    <code className="relative isolate inline-block px-1.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
      <InkSwatch
        seed={`code:${children}`}
        variant="wash"
        overflowX={2}
        overflowY={1}
        className="text-line"
      />
      {children}
    </code>
  )
}

function Count({ n }: { n: number }) {
  return (
    <span className="font-normal text-subtle/70 tabular-nums">
      {String(n).padStart(2, '0')}
    </span>
  )
}

function LibraryEmpty({
  title,
  description,
  action,
  onAction,
  variant,
}: {
  title: string
  description: string
  action: string
  onAction: () => void
  variant: 'empty' | 'error'
}) {
  return (
    <Empty className="relative isolate rounded-none py-20">
      <DryFrame seed={`library-${variant}`} />
      <EmptyHeader>
        <EmptyMedia className="mb-5">
          <EmptyNeck variant={variant} />
        </EmptyMedia>
        <EmptyTitle className="text-xl font-semibold">{title}</EmptyTitle>
        <EmptyDescription className="text-muted-foreground">
          {description}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <AnimateIcon animateOnHover asChild>
          <Button onClick={onAction}>
            <Refresh size={18} />
            {action}
          </Button>
        </AnimateIcon>
      </EmptyContent>
    </Empty>
  )
}
