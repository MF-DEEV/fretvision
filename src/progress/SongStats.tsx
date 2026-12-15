import { InkStone } from '@/components/sumi/InkStone'
import { cn } from '@/lib/utils'
import { useT } from '../i18n'
import { percent } from './format'
import { useProgress } from './progress'

// Three ink stones for the best accuracy, white ink for each third reached: 18% one,
// 62% two, 96% all three (the exact number always sits next to them)
export function AccuracyMeter({
  value,
  className,
}: {
  value: number
  className?: string
}) {
  const filled = Math.min(3, Math.max(0, Math.round(value * 3)))
  return (
    <span aria-hidden="true" className={cn('flex gap-[3px]', className)}>
      {[0, 1, 2].map((i) => (
        <InkStone
          key={i}
          size={8}
          seed={`accuracy:${i}`}
          className={cn(
            'transition-colors duration-(--dur-state)',
            i < filled ? 'text-foreground' : 'text-line-strong',
          )}
        />
      ))}
    </span>
  )
}

// A song's practice record for its library row: nothing at all until it has one
export function SongStats({
  songId,
  className,
}: {
  songId: string
  className?: string
}) {
  const p = useProgress().songs[songId]
  const t = useT()
  if (!p) return null
  const sessions = t.units.sessions(p.sessions)
  return (
    <span
      className={cn(
        'flex shrink-0 flex-col items-end font-mono tabular-nums',
        className,
      )}
      data-testid="song-stats"
    >
      <span className="sr-only">
        {p.best === null
          ? t.stats.unmeasured(sessions)
          : t.stats.best(sessions, percent(p.best))}
      </span>
      <span
        aria-hidden="true"
        className="flex items-center gap-1.5 text-row leading-tight text-foreground"
      >
        {p.best === null ? (
          <span className="text-meta text-subtle">{t.common.noScore}</span>
        ) : (
          <>
            <AccuracyMeter value={p.best} />
            {percent(p.best)}
          </>
        )}
      </span>
      <span aria-hidden="true" className="label-mono text-micro leading-tight">
        {sessions}
      </span>
    </span>
  )
}
