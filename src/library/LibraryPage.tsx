import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { ease } from '@animate-ui/react/utils/motion'
import { Effect } from '@animate-ui/react/primitives/effects/effect'
import {
  Highlight,
  HighlightItem,
} from '@animate-ui/react/primitives/effects/highlight'
import {
  PinnedList,
  PinnedListItem,
  PinnedListItems,
  PinnedListLabel,
  PinnedListPinned,
  PinnedListTrigger,
  PinnedListUnpinned,
  usePinnedList,
} from '@animate-ui/react/primitives/pinned-list'
import { PageTransitionShared } from '@/components/animate-ui/components/page-transition'
import { Music3 } from '@/components/animate-ui/icons/hugeicons/music-3'
import { Pin } from '@/components/animate-ui/icons/hugeicons/pin'
import { PinOff } from '@/components/animate-ui/icons/hugeicons/pin-off'
import { Refresh } from '@/components/animate-ui/icons/hugeicons/refresh'
import { Search01 } from '@/components/animate-ui/icons/hugeicons/search-01'
import { Button as Press } from '@animate-ui/react/primitives/buttons/button'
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
import { usePalette } from '../app/palette-context'
import { modKey } from '../app/platform'
import { useSongs } from '../app/songs-context'
import { SongStats } from '../progress/SongStats'
import { SettingsButton } from '../settings/SettingsButton'
import {
  practicePath,
  sharedTitleName,
  type SongEntry,
  songCount,
  splitPinned,
} from './songs'

const STAGGER_MS = 40
const GROUP_LABEL =
  'px-3 pb-2 text-xs font-medium tracking-wider text-subtle uppercase'
const ENTER = { duration: 0.26, ease: ease.out }

// rows stagger in once, on the first load; later mounts (a pinned row moving) don't
let entranceDone = false

export default function LibraryPage() {
  const { state, reload } = useSongs()
  const { setOpen } = usePalette()

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b px-3 md:gap-3 md:px-5">
        <SidebarTrigger className="hidden md:inline-flex" />
        <BrandMark className="size-5 shrink-0 md:hidden" />
        <h1 className="text-lg font-semibold tracking-tight">Biblioteka</h1>
        {state.status === 'ready' && (
          <span className="hidden font-mono text-sm text-subtle tabular-nums sm:inline">
            {songCount(state.songs.length)}
          </span>
        )}
        <AnimateIcon animateOnHover asChild>
          <Press
            type="button"
            onClick={() => setOpen(true)}
            className="ml-auto flex h-11 w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-surface text-sm text-muted-foreground transition-colors duration-(--dur-micro) hover:bg-raised hover:text-foreground sm:w-72 sm:justify-start sm:px-3"
            aria-label="Szukaj piosenki"
            aria-keyshortcuts="Meta+K Control+K"
          >
            <Search01 size={18} />
            <span className="hidden sm:inline">Szukaj piosenki…</span>
            <Kbd className="ml-auto hidden font-mono sm:inline-flex">
              {modKey} K
            </Kbd>
          </Press>
        </AnimateIcon>
        <SettingsButton className="md:hidden" />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-3 pt-6 pb-28 md:px-8 md:pt-10 md:pb-12">
          {state.status === 'loading' && <LoadingRows />}
          {state.status === 'error' && (
            <LibraryEmpty
              title="Nie mogę pobrać listy piosenek"
              description="Serwer deweloperski nie odpowiada. Sprawdź, czy działa bun run dev, i spróbuj jeszcze raz."
              action="Spróbuj ponownie"
              onAction={reload}
            />
          )}
          {state.status === 'ready' && state.songs.length === 0 && (
            <LibraryEmpty
              title="Biblioteka jest pusta"
              description="Wrzuć plik .alphatex do folderu songs/public albo songs/private i sprawdź jeszcze raz. Import z Guitar Pro i ze zrzutów ekranu dopiero powstaje."
              action="Sprawdź jeszcze raz"
              onAction={reload}
            />
          )}
          {state.status === 'ready' && state.songs.length > 0 && (
            <>
              <SongList songs={state.songs} />
              <p className="mt-10 px-3 text-sm text-subtle">
                Piosenki to pliki .alphatex z folderów songs/public i
                songs/private.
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
  const groups = splitPinned(songs, pinned)
  // the hover surface sits out a row's move between groups: a highlight inside a
  // moving PinnedList item trips motion 15.0.2's layer budget (projectionDelta undefined)
  const [moving, setMoving] = useState(false)
  const order = new Map(
    [...groups.pinned, ...groups.rest].map((s, i) => [s.id, i]),
  )

  return (
    <Highlight
      disabled={moving}
      controlledItems
      hover
      className="inset-0 rounded-lg bg-raised"
      exitDelay={120}
    >
      <PinnedList onPinnedChange={togglePin} className="flex flex-col gap-8">
        <MoveWatch onChange={setMoving} />
        <PinnedListPinned>
          <PinnedListLabel className={GROUP_LABEL}>Przypięte</PinnedListLabel>
          <AnimatePresence initial={false} mode="popLayout">
            {groups.pinned.length === 0 && (
              <motion.p
                key="pin-hint"
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: ENTER }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                className="mx-1 flex min-h-12 items-center gap-2.5 rounded-lg border border-dashed border-line px-3 text-sm text-subtle"
              >
                <Pin size={16} className="shrink-0" />
                Przypnij piosenkę, a zostanie na górze listy.
              </motion.p>
            )}
          </AnimatePresence>
          <PinnedListItems className="flex flex-col gap-0.5">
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
            Wszystkie
          </PinnedListLabel>
          <PinnedListItems className="flex flex-col gap-0.5">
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
    </Highlight>
  )
}

// true while a pinned row glides to its new group (with a fallback if it never lands)
function MoveWatch({ onChange }: { onChange: (moving: boolean) => void }) {
  const { movingId } = usePinnedList()
  useEffect(() => {
    onChange(movingId !== null)
    if (movingId === null) return
    const t = setTimeout(() => onChange(false), 1500)
    return () => clearTimeout(t)
  }, [movingId, onChange])
  return null
}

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

  const row = (
    <HighlightItem value={song.id}>
      <div className="flex items-center gap-1 rounded-lg pr-1">
        <Press asChild>
          <Link
            to={practicePath(song.id)}
            className="flex min-h-16 min-w-0 flex-1 items-center gap-4 rounded-lg px-3 py-2.5"
          >
            <PageTransitionShared
              name={sharedTitleName(song.id)}
              className="min-w-0 flex-1"
            >
              <span className="block truncate font-medium text-foreground">
                {song.name}
              </span>
              {song.artist && (
                <span className="block truncate text-sm text-muted-foreground">
                  {song.artist}
                </span>
              )}
            </PageTransitionShared>
            {song.tempo !== null && (
              <span className="shrink-0 font-mono text-sm text-muted-foreground tabular-nums">
                {song.tempo}
                <span className="ml-1 text-xs text-subtle">BPM</span>
              </span>
            )}
            {/* practice record, only once there is one (src/progress) */}
            <SongStats songId={song.id} />
          </Link>
        </Press>
        <AnimateIcon animateOnHover asChild>
          <PinnedListTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-pressed={pinned}
              aria-label={
                pinned ? `Odepnij: ${song.name}` : `Przypnij: ${song.name}`
              }
            >
              {pinned ? <PinOff size={20} /> : <Pin size={20} />}
            </Button>
          </PinnedListTrigger>
        </AnimateIcon>
      </div>
    </HighlightItem>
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

function LoadingRows() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      <span className="sr-only">Wczytuję piosenki…</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex min-h-16 items-center gap-4 px-3">
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2 bg-raised" />
            <Skeleton className="h-3 w-1/4 bg-raised" />
          </div>
          <Skeleton className="h-4 w-12 bg-raised" />
        </div>
      ))}
    </div>
  )
}

function LibraryEmpty({
  title,
  description,
  action,
  onAction,
}: {
  title: string
  description: string
  action: string
  onAction: () => void
}) {
  return (
    <Empty className="rounded-xl border border-dashed border-line-strong py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="bg-raised text-foreground">
          <Music3 size={22} />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription className="text-muted-foreground">
          {description}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <AnimateIcon animateOnHover asChild>
          <Button variant="outline" onClick={onAction}>
            <Refresh size={18} />
            {action}
          </Button>
        </AnimateIcon>
      </EmptyContent>
    </Empty>
  )
}
