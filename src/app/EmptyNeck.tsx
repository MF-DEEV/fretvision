import { useId } from 'react'
import { cn } from '@/lib/utils'
import {
  ensoPath,
  type Ink,
  stonePath,
  strokePath,
  type Vec,
} from '@/components/sumi/brush'

const STRINGS = [10, 20, 30, 40, 50, 60]
const FRETS = [40, 92, 140, 184]
const BOX = { width: 220, height: 70 }
const RING = { x: 128, y: 30, r: 8 }

const stroke = (from: Vec, to: Vec, size: number, seed: string) =>
  strokePath(
    {
      from,
      to,
      size,
      wobble: 0.006,
      wobbleMax: size * 0.4,
      head: size * 1.2,
      tail: Math.min(28, Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.25),
      press: 0.2,
      lift: 0.2,
    },
    BOX,
    `empty-neck:${seed}`,
  ).d

// an ensō of radius r (its centre line), in a box of its own around (0, 0)
function ring(
  seed: string,
  weight: number,
  sweep: number,
): Ink & { at: number } {
  const size = 2 * (RING.r + 0.95 * weight + 0.5)
  return {
    ...ensoPath({ width: size, height: size }, `empty-neck:${seed}`, {
      weight,
      sweep,
    }),
    at: size / 2,
  }
}

// The neck is the same picture every time: painted once, on first use
let painted: ReturnType<typeof paint> | null = null
const neck = () => (painted ??= paint())
function paint() {
  const strings = STRINGS.map((y, i) =>
    stroke([12, y], [216, y], 1.2 + i * 0.24, `string ${i}`),
  )
  const y = STRINGS[3]
  const snapped = [
    // the left half droops from where it broke, the right one curls up
    stroke([12, y], [100, y + 0.6], 1.92, 'snap left'),
    stroke([93, y + 0.2], [107, y + 8], 1.8, 'snap left end'),
    stroke([216, y], [130, y - 0.6], 1.92, 'snap right'),
    stroke([137, y - 0.2], [121, y - 8], 1.8, 'snap right end'),
  ]
  const stone = stonePath({ width: 14, height: 14 }, 'empty-neck:dot')
  return {
    nut: stroke([12, 6], [12, 64], 3.4, 'nut'),
    frets: FRETS.map((x) =>
      stroke([x + 12, 6], [x + 12, 64], 1.6, `fret ${x}`),
    ),
    strings,
    snapped,
    next: ring('next', 2.6, 0.92),
    search: ring('search', 2, 0.64),
    dot: stone.d,
  }
}

// A small neck drawn for empty and error states, in the mark's language and in ink:
// "empty" waits with the ensō of the next note painting itself closed and an ink
// stone, "error" has a snapped string, "search" an open, unfinished ensō where nothing
// matched. Plays once on mount, never loops.
export function EmptyNeck({
  variant = 'empty',
  className,
}: {
  variant?: 'empty' | 'error' | 'search'
  className?: string
}) {
  const mask = useId()
  const p = neck()
  return (
    <svg
      viewBox="0 0 220 70"
      aria-hidden="true"
      data-variant={variant}
      className={cn('empty-neck h-auto w-44 text-foreground', className)}
    >
      <g fill="currentColor">
        <path d={p.nut} fillOpacity="0.55" />
        {p.frets.map((d, i) => (
          <path key={i} d={d} fillOpacity="0.16" />
        ))}
        {p.strings.map((d, i) =>
          variant === 'error' && i === 3 ? (
            <g key={i} className="neck-snap" fillOpacity="0.7">
              {p.snapped.map((s, k) => (
                <path key={k} d={s} />
              ))}
            </g>
          ) : (
            <path
              key={i}
              d={d}
              className="neck-string"
              style={{ animationDelay: `${i * 30}ms` }}
              fillOpacity="0.38"
            />
          ),
        )}
        {variant === 'empty' && (
          <g
            transform={`translate(${RING.x - p.next.at} ${RING.y - p.next.at})`}
          >
            <mask id={mask} maskUnits="userSpaceOnUse">
              <path
                className="neck-ring"
                d={p.next.spine}
                pathLength={1}
                fill="none"
                stroke="#fff"
                strokeWidth={p.next.reach}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </mask>
            <path d={p.next.d} mask={`url(#${mask})`} />
          </g>
        )}
        {variant === 'search' && (
          <path
            d={p.search.d}
            fillOpacity="0.7"
            transform={`translate(${RING.x - p.search.at} ${RING.y - p.search.at})`}
          />
        )}
      </g>
      {variant === 'empty' && (
        <g transform="translate(71 33)">
          <path className="neck-dot" d={p.dot} fill="currentColor" />
        </g>
      )}
    </svg>
  )
}
