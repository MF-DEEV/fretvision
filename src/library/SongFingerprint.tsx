import { memo, useId } from 'react'
import { cn } from '@/lib/utils'
import { type SongShape, shownFrets } from './songShape'

const H = 48
const NUT = 13 // x of the nut; open strings ring to its left
const STRING_Y = [7, 13.8, 20.6, 27.4, 34.2, 41] // high e on top, as in the tab
const INLAYS = [3, 5, 7, 9, 15, 17]

// fret wires at their real spacing (each fret 2^(1/12) closer than the last), with
// the last shown fret at the right edge
function fretXs(frets: number, width = 160): number[] {
  const span = 1 - 2 ** (-frets / 12)
  return Array.from(
    { length: frets + 1 },
    (_, n) => NUT + ((width - 2 - NUT) * (1 - 2 ** (-n / 12))) / span,
  )
}

// The neck as the song uses it: every string and fret it touches, brighter and larger
// the more often. Open strings are rings beside the nut, like on the camera image.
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
  // fretted notes and open strings are scaled apart: open strings dominate the counts
  const top = (open: boolean) =>
    Math.max(
      1,
      ...shape.positions.filter((p) => (p[1] === 0) === open).map((p) => p[2]),
    )
  const topFretted = top(false)
  const topOpen = top(true)
  const cell = (f: number) => (xs[f - 1] + xs[f]) / 2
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
        {INLAYS.filter((f) => f < xs.length).map((f) => (
          <circle key={f} cx={cell(f)} cy={24} r={1.3} />
        ))}
        {xs.length > 12 && (
          <>
            <circle cx={cell(12)} cy={17.2} r={1.3} />
            <circle cx={cell(12)} cy={30.8} r={1.3} />
          </>
        )}
      </g>
      <g stroke="#fff">
        {xs.slice(1).map((x) => (
          <line
            key={x}
            x1={x}
            x2={x}
            y1={4}
            y2={44}
            strokeOpacity="0.18"
            strokeWidth="0.8"
          />
        ))}
        <line
          x1={NUT}
          x2={NUT}
          y1={3.5}
          y2={44.5}
          strokeOpacity="0.5"
          strokeWidth="2"
        />
        {STRING_Y.map((y, i) => (
          <line
            key={y}
            x1={NUT}
            x2={W - 2}
            y1={y}
            y2={y}
            strokeOpacity="0.3"
            strokeWidth={0.55 + i * 0.12}
          />
        ))}
      </g>
      <g>
        {shape.positions.map(([string, fret, count]) => {
          const k = Math.sqrt(count / (fret === 0 ? topOpen : topFretted))
          const r = 2 + 1.8 * k
          const y = STRING_Y[string - 1]
          const style = animate
            ? { animationDelay: `${120 + fret * 22}ms` }
            : undefined
          return fret === 0 ? (
            <circle
              key={`${string}.0`}
              className={animate ? 'fp-dot' : undefined}
              style={style}
              cx={6}
              cy={y}
              r={2.3}
              fill="none"
              stroke="#fff"
              strokeWidth="1.2"
              strokeOpacity={0.5 + 0.5 * k}
            />
          ) : (
            <circle
              key={`${string}.${fret}`}
              className={animate ? 'fp-dot' : undefined}
              style={style}
              cx={cell(Math.min(fret, xs.length - 1))}
              cy={y}
              r={r}
              fill="#fff"
              fillOpacity={0.5 + 0.5 * k}
            />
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
