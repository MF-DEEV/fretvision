import { useState } from 'react'
import { Link } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { Button as Press } from '@animate-ui/react/primitives/buttons/button'
import { Effect } from '@animate-ui/react/primitives/effects/effect'
import { CountingNumber } from '@animate-ui/react/primitives/texts/counting-number'
import { ChartLine } from '@/components/animate-ui/icons/hugeicons/chart-line'
import { LibraryBig } from '@/components/animate-ui/icons/library-big'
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
import { SidebarTrigger } from '@/components/ui/sidebar'
import { useFirstView } from '../app/firstView'
import { HeaderRule } from '../app/HeaderRule'
import { songsOf, useSongs } from '../app/songs-context'
import { type Messages, useT } from '../i18n'
import { practicePath, type SongEntry } from '../library/songs'
import { SettingsButton } from '../settings/SettingsButton'
import {
  clockTime,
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
const GROUP_LABEL = 'm-0 px-3 pb-3 label-mono'
// the thin stroke between two rows of a list (the host is the positioned row)
const ROW_RULE = 'inset-x-3 top-auto bottom-0 translate-y-1/2 text-line'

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
  const t = useT()
  const songs = songsOf(state)
  const entries = Object.entries(data.songs).sort(
    (a, b) => b[1].lastAt - a[1].lastAt,
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <title>{`${t.progress.title}${t.common.appSuffix}`}</title>
      <header className="relative flex h-16 shrink-0 items-center gap-2 px-3 md:gap-3 md:px-5">
        <HeaderRule seed="progress-header" />
        <SidebarTrigger className="hidden md:inline-flex" />
        <h1 className="font-display text-xl leading-none font-semibold tracking-[0.015em]">
          {t.progress.title}
        </h1>
        <SettingsButton className="ml-auto md:hidden" />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-3 pt-8 pb-28 md:px-8 md:pt-12 md:pb-16">
          {entries.length === 0 ? (
            <NoProgress />
          ) : (
            <>
              <Totals data={data} />
              <section aria-labelledby="songs-title">
                <h2 id="songs-title" className={GROUP_LABEL}>
                  {t.progress.songs}
                </h2>
                <ul className="m-0 flex list-none flex-col p-0">
                  {entries.map(([id, p], i) => (
                    <SongRow
                      key={id}
                      id={id}
                      p={p}
                      index={i}
                      last={i === entries.length - 1}
                      song={nameOf(songs, id)}
                    />
                  ))}
                </ul>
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
  const t = useT()
  const first = useFirstView('progress-totals')
  const all = Object.values(data.songs)
  const sessions = all.reduce((n, s) => n + s.sessions, 0)
  const ms = all.reduce((n, s) => n + s.totalMs, 0)
  const { min } = splitDuration(ms)
  const hours = Math.floor(min / 60)
  const items = [
    {
      id: 'sessions',
      label: t.progress.sessions,
      value: <CountingNumber number={sessions} />,
      testId: 'total-sessions',
    },
    {
      id: 'time',
      label: t.progress.time,
      value:
        hours > 0 ? (
          <>
            <CountingNumber number={hours} />
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              {t.progress.hoursUnit}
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
      id: 'songs',
      label: t.progress.songs,
      value: <CountingNumber number={all.length} />,
      testId: 'total-songs',
    },
  ]
  return (
    <dl className="m-0 grid grid-cols-3 gap-3 md:gap-4">
      {items.map((it, i) => (
        <Effect
          key={it.id}
          fade
          slide={{ direction: 'up', offset: 8 }}
          delay={i * 60}
          transition={ENTER}
        >
          <div className="relative isolate flex h-full flex-col gap-2.5 rounded-sm p-3 md:p-5">
            <BrushFrame
              seed={`progress-total:${it.id}`}
              drawIn={first}
              delay={120 + i * 90}
            />
            <dt className="label-mono">{it.label}</dt>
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
  last,
  song,
}: {
  id: string
  p: SongProgress
  index: number
  last: boolean
  song: { name: string; artist: string | null; known: boolean }
}) {
  const first = useFirstView(`progress-song:${id}`)
  const t = useT()
  const sessions = t.units.sessions(p.sessions)
  const body = (
    <span className="flex min-h-[4.5rem] w-full items-center gap-4 px-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-foreground">
          {song.name}
        </span>
        <span className="block truncate text-sm text-muted-foreground">
          {[song.artist, t.progress.last(dayLabel(p.lastAt, t))]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="hidden shrink-0 flex-col items-end font-mono text-xs text-subtle tabular-nums sm:flex">
        <span>{sessions}</span>
        <span>{shortDuration(p.totalMs, t)}</span>
      </span>
      <span className="flex w-20 shrink-0 items-center justify-end gap-1.5 font-mono text-sm text-muted-foreground tabular-nums">
        {p.best === null ? (
          <span className="text-xs text-subtle">{t.common.noScore}</span>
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
    <li data-testid="progress-song" data-song={id} className="relative">
      <Effect
        fade
        slide={{ direction: 'up', offset: 12 }}
        delay={120 + index * STAGGER_MS}
        transition={ENTER}
      >
        {song.known ? (
          <Press asChild>
            <Link
              to={practicePath(id)}
              className="relative isolate flex rounded-lg"
              aria-label={t.progress.rowLabel(
                song.name,
                sessions,
                shortDuration(p.totalMs, t),
                p.best === null ? null : percent(p.best),
              )}
            >
              <InkSwatch
                seed={`progress-row:${id}`}
                variant="wash"
                overflowX={4}
                overflowY={0}
                className="sumi-wash"
              />
              {body}
            </Link>
          </Press>
        ) : (
          <div>{body}</div>
        )}
      </Effect>
      {!last && (
        <BrushRule
          seed={`progress-rule:${id}`}
          weight={1.5}
          drawIn={first}
          delay={240 + index * STAGGER_MS}
          className={ROW_RULE}
        />
      )}
    </li>
  )
}

function sessionWhat(r: SessionRecord, t: Messages) {
  if (r.loop) return t.progress.loop(r.loop[0], r.loop[1])
  return r.end === 'song' ? t.progress.toEnd : t.progress.stopped
}

function Recent({ data, songs }: { data: ProgressData; songs: SongEntry[] }) {
  const [limit, setLimit] = useState(8)
  const t = useT()
  const all = recentSessions(data, 50)
  const shown = all.slice(0, limit)
  const first = useFirstView('progress-recent')
  return (
    <section aria-labelledby="recent-title">
      <h2 id="recent-title" className={GROUP_LABEL}>
        {t.progress.recent}
      </h2>
      <ol className="m-0 flex list-none flex-col p-0">
        {shown.map((r, i) => {
          const acc = accuracyOf(r)
          return (
            <li
              key={`${r.songId}-${r.at}`}
              data-testid="recent-session"
              className="relative"
            >
              {i < shown.length - 1 && (
                <BrushRule
                  seed={`recent-rule:${r.songId}:${r.at}`}
                  weight={1.5}
                  drawIn={first && i < 8}
                  delay={280 + i * STAGGER_MS}
                  className={ROW_RULE}
                />
              )}
              <Effect fade delay={200 + i * STAGGER_MS} transition={ENTER}>
                <div className="flex min-h-16 items-center gap-3 px-3 py-2.5 text-sm">
                  <span className="w-14 shrink-0 font-mono text-xs text-subtle tabular-nums sm:w-20">
                    {dayLabel(r.at, t)}
                    <span className="block">{clockTime(r.at)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      {nameOf(songs, r.songId).name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {t.progress.tempo(sessionWhat(r, t), r.tempo)}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                    {shortDuration(r.ms, t)}
                  </span>
                  <span className="w-20 shrink-0 text-right font-mono tabular-nums">
                    {acc === null ? (
                      <span className="text-xs text-subtle">
                        {t.common.noScore}
                      </span>
                    ) : (
                      <>
                        {percent(acc)}
                        <span className="block text-xs text-subtle">
                          {t.progress.streak(r.streak)}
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
          className="mt-3"
          onClick={() => setLimit((l) => l + 8)}
        >
          {t.progress.older}
        </Button>
      )}
    </section>
  )
}

function NoProgress() {
  const t = useT()
  return (
    <Empty
      className="relative isolate rounded-none py-20"
      data-testid="progress-empty"
    >
      <DryFrame seed="progress-empty" />
      <EmptyHeader>
        <EmptyMedia variant="icon" className="mb-4 text-foreground">
          <ChartLine size={22} />
        </EmptyMedia>
        <EmptyTitle className="text-xl font-semibold">
          {t.progress.emptyTitle}
        </EmptyTitle>
        <EmptyDescription className="text-muted-foreground">
          {t.progress.emptyBody}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <AnimateIcon animateOnHover asChild>
          <Button variant="outline" asChild>
            <Link to="/">
              <LibraryBig size={18} />
              {t.progress.toLibrary}
            </Link>
          </Button>
        </AnimateIcon>
      </EmptyContent>
    </Empty>
  )
}
