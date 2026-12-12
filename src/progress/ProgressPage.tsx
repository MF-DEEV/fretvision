import { useState } from 'react'
import { Link } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { Button as Press } from '@animate-ui/react/primitives/buttons/button'
import { Effect } from '@animate-ui/react/primitives/effects/effect'
import {
  Highlight,
  HighlightItem,
} from '@animate-ui/react/primitives/effects/highlight'
import { CountingNumber } from '@animate-ui/react/primitives/texts/counting-number'
import { ChartLine } from '@/components/animate-ui/icons/hugeicons/chart-line'
import { LibraryBig } from '@/components/animate-ui/icons/library-big'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { songsOf, useSongs } from '../app/songs-context'
import { practicePath, type SongEntry } from '../library/songs'
import { SettingsButton } from '../settings/SettingsButton'
import {
  clockTime,
  counted,
  dayLabel,
  percent,
  shortDuration,
  splitDuration,
} from './format'
import {
  accuracyOf,
  type ProgressData,
  recentSessions,
  type SessionRecord,
  type SongProgress,
  useProgress,
} from './progress'
import { AccuracyMeter } from './SongStats'

const ENTER = { duration: 0.26, ease: [0.23, 1, 0.32, 1] as const }
const STAGGER_MS = 40
const GROUP_LABEL =
  'm-0 px-3 pb-2 text-xs font-medium tracking-wider text-subtle uppercase'

function nameOf(songs: SongEntry[], id: string) {
  const s = songs.find((x) => x.id === id)
  return {
    name: s?.name ?? id.split('/').pop() ?? id,
    artist: s?.artist ?? null,
    known: !!s,
  }
}

// "Postępy": every song practised, with its record and the latest sessions; only real
// sessions from this device, nothing until there is one
export default function ProgressPage() {
  const data = useProgress()
  const { state } = useSongs()
  const songs = songsOf(state)
  const entries = Object.entries(data.songs).sort(
    (a, b) => b[1].lastAt - a[1].lastAt,
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b px-3 md:gap-3 md:px-5">
        <SidebarTrigger className="hidden md:inline-flex" />
        <h1 className="text-lg font-semibold tracking-tight">Postępy</h1>
        <SettingsButton className="ml-auto md:hidden" />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-3 pt-6 pb-28 md:px-8 md:pt-10 md:pb-12">
          {entries.length === 0 ? (
            <NoProgress />
          ) : (
            <>
              <Totals data={data} />
              <section aria-labelledby="songs-title">
                <h2 id="songs-title" className={GROUP_LABEL}>
                  Piosenki
                </h2>
                <Highlight
                  controlledItems
                  hover
                  className="inset-0 rounded-lg bg-raised"
                  exitDelay={120}
                >
                  <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                    {entries.map(([id, p], i) => (
                      <SongRow
                        key={id}
                        id={id}
                        p={p}
                        index={i}
                        song={nameOf(songs, id)}
                      />
                    ))}
                  </ul>
                </Highlight>
              </section>
              <Recent data={data} songs={songs} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Totals({ data }: { data: ProgressData }) {
  const all = Object.values(data.songs)
  const sessions = all.reduce((n, s) => n + s.sessions, 0)
  const ms = all.reduce((n, s) => n + s.totalMs, 0)
  const { min } = splitDuration(ms)
  const hours = Math.floor(min / 60)
  const items = [
    {
      label: 'Sesje',
      value: <CountingNumber number={sessions} />,
      testId: 'total-sessions',
    },
    {
      label: 'Czas ćwiczenia',
      value:
        hours > 0 ? (
          <>
            <CountingNumber number={hours} />
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              godz.
            </span>{' '}
            <CountingNumber number={min % 60} />
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              min
            </span>
          </>
        ) : (
          <>
            <CountingNumber number={min} />
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              min
            </span>
          </>
        ),
      testId: 'total-time',
    },
    {
      label: 'Piosenki',
      value: <CountingNumber number={all.length} />,
      testId: 'total-songs',
    },
  ]
  return (
    <dl className="m-0 grid grid-cols-3 gap-2">
      {items.map((it, i) => (
        <Effect
          key={it.label}
          fade
          slide={{ direction: 'up', offset: 8 }}
          delay={i * 60}
          transition={ENTER}
        >
          <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-3 md:p-4">
            <dt className="text-xs text-subtle">{it.label}</dt>
            <dd
              className="m-0 font-mono text-2xl leading-none font-semibold tabular-nums"
              data-testid={it.testId}
            >
              {it.value}
            </dd>
          </div>
        </Effect>
      ))}
    </dl>
  )
}

function SongRow({
  id,
  p,
  index,
  song,
}: {
  id: string
  p: SongProgress
  index: number
  song: { name: string; artist: string | null; known: boolean }
}) {
  const body = (
    <span className="flex min-h-16 w-full items-center gap-4 rounded-lg px-3 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-foreground">
          {song.name}
        </span>
        <span className="block truncate text-sm text-muted-foreground">
          {[song.artist, `ostatnio ${dayLabel(p.lastAt)}`]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="hidden shrink-0 flex-col items-end font-mono text-xs text-subtle tabular-nums sm:flex">
        <span>{counted(p.sessions, 'sesja', 'sesje', 'sesji')}</span>
        <span>{shortDuration(p.totalMs)}</span>
      </span>
      <span className="flex w-20 shrink-0 items-center justify-end gap-1.5 font-mono text-sm text-muted-foreground tabular-nums">
        {p.best === null ? (
          <span className="text-xs text-subtle">bez oceny</span>
        ) : (
          <>
            <AccuracyMeter value={p.best} />
            <span className="w-9 text-right text-foreground">
              {percent(p.best)}
            </span>
          </>
        )}
      </span>
    </span>
  )
  return (
    <li data-testid="progress-song" data-song={id}>
      <Effect
        fade
        slide={{ direction: 'up', offset: 12 }}
        delay={120 + index * STAGGER_MS}
        transition={ENTER}
      >
        <HighlightItem value={id}>
          {song.known ? (
            <Press asChild>
              <Link
                to={practicePath(id)}
                className="flex rounded-lg"
                aria-label={`${song.name}: ${counted(p.sessions, 'sesja', 'sesje', 'sesji')}, ${shortDuration(p.totalMs)}${p.best === null ? '' : `, najlepiej ${percent(p.best)}`}. Ćwicz dalej`}
              >
                {body}
              </Link>
            </Press>
          ) : (
            <div>{body}</div>
          )}
        </HighlightItem>
      </Effect>
    </li>
  )
}

function sessionWhat(r: SessionRecord) {
  if (r.loop)
    return r.loop[0] === r.loop[1]
      ? `pętla, takt ${r.loop[0]}`
      : `pętla, takty ${r.loop[0]}–${r.loop[1]}`
  return r.end === 'song' ? 'do końca' : 'przerwana'
}

function Recent({ data, songs }: { data: ProgressData; songs: SongEntry[] }) {
  const [limit, setLimit] = useState(8)
  const all = recentSessions(data, 50)
  const shown = all.slice(0, limit)
  return (
    <section aria-labelledby="recent-title">
      <h2 id="recent-title" className={GROUP_LABEL}>
        Ostatnie sesje
      </h2>
      <ol className="m-0 flex list-none flex-col p-0">
        {shown.map((r, i) => {
          const acc = accuracyOf(r)
          return (
            <li
              key={`${r.songId}-${r.at}`}
              data-testid="recent-session"
              className="border-b border-line last:border-b-0"
            >
              <Effect fade delay={200 + i * STAGGER_MS} transition={ENTER}>
                <div className="flex min-h-14 items-center gap-3 px-3 py-2 text-sm">
                  <span className="w-14 shrink-0 font-mono text-xs text-subtle tabular-nums sm:w-20">
                    {dayLabel(r.at)}
                    <span className="block">{clockTime(r.at)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      {nameOf(songs, r.songId).name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {sessionWhat(r)}, tempo {r.tempo}%
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                    {shortDuration(r.ms)}
                  </span>
                  <span className="w-20 shrink-0 text-right font-mono tabular-nums">
                    {acc === null ? (
                      <span className="text-xs text-subtle">bez oceny</span>
                    ) : (
                      <>
                        {percent(acc)}
                        <span className="block text-xs text-subtle">
                          seria {r.streak}
                        </span>
                      </>
                    )}
                  </span>
                </div>
              </Effect>
            </li>
          )
        })}
      </ol>
      {all.length > limit && (
        <Button
          variant="ghost"
          className="mt-2"
          onClick={() => setLimit((l) => l + 8)}
        >
          Pokaż starsze
        </Button>
      )}
    </section>
  )
}

function NoProgress() {
  return (
    <Empty
      className="rounded-xl border border-dashed border-line-strong py-16"
      data-testid="progress-empty"
    >
      <EmptyHeader>
        <EmptyMedia variant="icon" className="bg-raised text-foreground">
          <ChartLine size={22} />
        </EmptyMedia>
        <EmptyTitle>Na razie pusto</EmptyTitle>
        <EmptyDescription className="text-muted-foreground">
          Zagraj piosenkę do końca albo przećwicz pętlę. Czas, trafność i
          ostatnie sesje pojawią się tutaj.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <AnimateIcon animateOnHover asChild>
          <Button variant="outline" asChild>
            <Link to="/">
              <LibraryBig size={18} />
              Do biblioteki
            </Link>
          </Button>
        </AnimateIcon>
      </EmptyContent>
    </Empty>
  )
}
