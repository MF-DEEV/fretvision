import { useReducedMotion } from 'motion/react'
import { cn } from '@/lib/utils'
import { useT } from '../i18n'
import { NeckSample } from './NeckSample'
import { LEGEND_SAMPLES, type LegendId } from './samples'

// What each mark on the camera image means (docs/DESIGN.md, Obraz z kamery); the
// words are in the dictionaries (`legend.rows`)
const LEGEND_ROWS: LegendId[] = [
  'dot',
  'open',
  'next',
  'correct',
  'wrong',
  'dim',
]

// The marks with a drawn example each, made by the overlay's own drawing code
export function MarksLegend({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean // the popover on the camera image: smaller examples
}) {
  const reduce = useReducedMotion()
  const t = useT()
  return (
    <ul
      data-testid="marks-legend"
      className={cn('m-0 grid list-none gap-3 p-0', className)}
    >
      {LEGEND_ROWS.map((id) => {
        const r = t.legend.rows[id]
        return (
          <li
            key={id}
            data-mark={id}
            className={cn(
              'grid items-center gap-3',
              compact ? 'grid-cols-[5.5rem_1fr]' : 'grid-cols-[7rem_1fr]',
            )}
          >
            <NeckSample
              sample={LEGEND_SAMPLES[id]}
              height={compact ? 48 : 56}
              label={r.title}
              className="overflow-hidden rounded-[10px] border border-line bg-black"
            />
            <div className="min-w-0">
              <p className="m-0 text-sm font-medium text-foreground">
                {r.title}
              </p>
              <p className="m-0 mt-0.5 text-meta text-pretty text-muted-foreground">
                {reduce && r.still ? r.still : r.text}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
