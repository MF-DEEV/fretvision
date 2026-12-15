import { memo, useId } from 'react'
import { cn } from '@/lib/utils'
import {
  ensoPath,
  hashSeed,
  stonePath,
  strokePath,
} from '@/components/sumi/brush'
import { type SongShape, shownFrets } from './songShape'

const H = 48
const NUT = 13 // x of the nut; open strings ring to its left
const STRING_Y = [7, 13.8, 20.6, 27.4, 34.2, 41] // high e on top, as in the tab
const INLAYS = [3, 5, 7, 9, 15, 17]
// a few hands paint the necks: songs share one of these, so a long list does not
// paint a neck per row
const HANDS = 3

// fret wires at their real spacing (each fret 2^(1/12) closer than the last), with
// the last shown fret at the right edge
function fretXs(frets: number, width = 160): number[] {
  const span = 1 - 2 ** (-frets / 12)
  return Array.from(
    { length: frets + 1 },
    (_, n) => NUT + ((width - 2 - NUT) * (1 - 2 ** (-n / 12))) / span,
  )
}

// Brush shapes in viewBox units, painted once per neck and per dot size and kept for
// every row (bounded: the oldest go first)
const painted = new Map<string, unknown>()
function once<T>(key: string, make: () => T): T {
  if (painted.has(key)) return painted.get(key) as T
  const value = make()
  painted.set(key, value)
  if (painted.size > 400) painted.delete(painted.keys().next().value!)
  return value
}

function line(
  from: [number, number],
  to: [number, number],
  size: number,
  box: { width: number; height: number },
  seed: string,
) {
  return strokePath(
    {
      from,
      to,
      size,
      wobble: 0.004,
      wobbleMax: size * 0.35,
      head: size * 1.2,
      tail: Math.min(16, Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.22),
      press: 0.2,
      lift: 0.2,
      // hairline strings across a wide box: 0.01 px, not the default 0.1
      digits: 2,
    },
    box,
    `fingerprint:${seed}`,
  ).d
}

// the strings, the nut and the fret wires, thin brush strokes like the camera overlay
function neck(width: number, xs: number[], hand: number) {
  return once(`neck ${width} ${xs.length} ${hand}`, () => {
    const box = { width, height: H }
    return {
      frets: xs
        .slice(1)
        .map((x, i) =>
          line([x, 4], [x, 44], 0.9, box, `${hand} fret ${i % 5}`),
        ),
      nut: line([NUT, 3.5], [NUT, 44.5], 2.2, box, `${hand} nut`),
      strings: STRING_Y.map((y, i) =>
        line(
          [NUT, y],
          [width - 2, y],
          0.66 + i * 0.14,
          box,
          `${hand} string ${i}`,
        ),
      ),
    }
  })
}

// an ink stone of radius r centred on (0, 0) (sizes snap to a tenth of a unit)
function stone(r: number, seed: string) {
  const q = Math.round(r * 10) / 10
  return once(`stone ${q} ${seed}`, () => {
    const box = (2 * q) / 0.86
    return {
      d: stonePath({ width: box, height: box }, `fingerprint:${seed}`).d,
      at: box / 2,
    }
  })
}

// an open string's little ensō, radius 2.3 like the old ring
function ring(seed: string) {
  return once(`ring ${seed}`, () => {
    const box = 2 * (2.3 + 0.95 * 1.2 + 0.5)
    return {
      d: ensoPath({ width: box, height: box }, `fingerprint:${seed}`, {
        weight: 1.2,
      }).d,
      at: box / 2,
    }
  })
}

// The neck as the song uses it: every string and fret it touches, brighter and larger
// the more often. Open strings are ensō rings beside the nut, like on the camera image;
// the rest is painted in ink: brush strings and frets, stones for the fretted notes.
export const SongFingerprint = memo(function SongFingerprint({
  shape,
  animate = false,
  width: W = 160,
  className,
}: {
  shape: SongShape
  animate?: boolean // dots grow in from the nut on the first appearance
  width?: number // viewBox width: 160 beside a title, wider as a strip under it
  className?: string
}) {
  const scan = useId()
  const xs = fretXs(shownFrets(shape), W)
  const hand =
    hashSeed(shape.positions.map((p) => p.join('.')).join(' ')) % HANDS
  const ink = neck(W, xs, hand)
  // fretted notes and open strings are scaled apart: open strings dominate the counts
  const top = (open: boolean) =>
    Math.max(
      1,
      ...shape.positions.filter((p) => (p[1] === 0) === open).map((p) => p[2]),
    )
  const topFretted = top(false)
  const topOpen = top(true)
  const cell = (f: number) => (xs[f - 1] + xs[f]) / 2
  const inlay = stone(1.3, 'inlay')
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      data-slot="song-fingerprint"
      className={cn('fingerprint block h-auto overflow-hidden', className)}
    >
      <defs>
        <linearGradient id={scan} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g fill="#fff" fillOpacity="0.09">
        {[
          ...INLAYS.filter((f) => f < xs.length).map((f) => [cell(f), 24]),
          ...(xs.length > 12
            ? [
                [cell(12), 17.2],
                [cell(12), 30.8],
              ]
            : []),
        ].map(([x, y]) => (
          <path
            key={`${x} ${y}`}
            d={inlay.d}
            transform={`translate(${x - inlay.at} ${y - inlay.at})`}
          />
        ))}
      </g>
      <g fill="#fff">
        {ink.frets.map((d, i) => (
          <path key={i} d={d} fillOpacity="0.2" />
        ))}
        <path d={ink.nut} fillOpacity="0.5" />
        {ink.strings.map((d, i) => (
          <path key={i} d={d} fillOpacity="0.32" />
        ))}
      </g>
      <g fill="#fff">
        {shape.positions.map(([string, fret, count]) => {
          const k = Math.sqrt(count / (fret === 0 ? topOpen : topFretted))
          const y = STRING_Y[string - 1]
          const style = animate
            ? { animationDelay: `${120 + fret * 22}ms` }
            : undefined
          const seed = `${string}.${fret}`
          // the place goes on a group: the grow-in animates the path's own transform
          const mark =
            fret === 0
              ? { ...ring(seed), x: 6, opacity: 0.5 + 0.5 * k }
              : {
                  ...stone(2 + 1.8 * k, seed),
                  x: cell(Math.min(fret, xs.length - 1)),
                  opacity: 0.5 + 0.5 * k,
                }
          return (
            <g
              key={seed}
              transform={`translate(${mark.x - mark.at} ${y - mark.at})`}
            >
              <path
                className={animate ? 'fp-dot' : undefined}
                style={style}
                d={mark.d}
                fillOpacity={mark.opacity}
              />
            </g>
          )
        })}
      </g>
      <rect
        className="fp-scan"
        x={-24}
        y={0}
        width={24}
        style={{ '--fp-travel': `${W + 24}px` } as React.CSSProperties}
        height={H}
        fill={`url(#${scan})`}
      />
    </svg>
  )
})
