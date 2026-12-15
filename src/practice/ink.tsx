import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { BrushRule } from '@/components/sumi/BrushRule'
import {
  type Box,
  ensoPath,
  rulePath,
  strokePath,
  swatchPath,
} from '@/components/sumi/brush'
import { InkLayer } from '@/components/sumi/InkLayer'
import { useElementSize } from '@/components/sumi/useElementSize'

// Brush shapes the practice screen needs beyond the shared primitives: ink with a
// dark halo for marks over the camera picture or the tab, shapes for a box whose size
// is already known (no ResizeObserver round trip), and the logo's barre stood upright.

// An open ensō with a dark outline, for marks over the camera picture
export function HaloEnso({
  size,
  seed,
  weight,
  halo = 1.5,
  className,
}: {
  size: number
  seed: string
  weight?: number
  halo?: number
  className?: string
}) {
  const ink = useMemo(
    () => ensoPath({ width: size, height: size }, seed, { weight }),
    [size, seed, weight],
  )
  return (
    <InkLayer
      inks={[ink]}
      width={size}
      height={size}
      halo={halo}
      className={cn('shrink-0', className)}
    />
  )
}

// A filled swatch for a box of known size: the loop range and the hovered bar on the
// tab. Painted a little past the box, behind whatever sits there.
export function Wash({
  box,
  seed,
  overflowX = 4,
  overflowY = 0,
  className,
}: {
  box: { x: number; y: number; w: number; h: number }
  seed: string
  overflowX?: number
  overflowY?: number
  className?: string
}) {
  const width = Math.round(box.w + overflowX * 2)
  const height = Math.round(box.h + overflowY * 2)
  const ink = useMemo(
    () =>
      width > 2 && height > 2
        ? swatchPath({ width, height }, seed, {
            overflowX,
            overflowY,
            dryLength: Math.max(6, overflowX * 2),
          })
        : null,
    [width, height, seed, overflowX, overflowY],
  )
  if (!ink) return null
  return (
    <InkLayer
      inks={[ink]}
      width={width}
      height={height}
      className={cn('absolute', className)}
      style={{ left: box.x - overflowX, top: box.y - overflowY }}
    />
  )
}

// The tab cursor: one upright stroke, head at the top, tail at the bottom, with a thin
// dark outline so it reads over the tab's own lines and digits. It is painted for the
// cursor's height (which changes only with the layout), never per frame.
export function CursorStroke({ seed = 'tab-cursor' }: { seed?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const ink = useMemo(
    () =>
      width && height
        ? rulePath({ width, height }, seed, {
            weight: 3,
            orientation: 'vertical',
          })
        : null,
    [width, height, seed],
  )
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-1/2 w-3 -translate-x-1/2"
    >
      {ink && (
        <InkLayer
          inks={[ink]}
          width={width}
          height={height}
          halo={1}
          style={{ color: 'inherit' }}
        />
      )}
    </span>
  )
}

// The logo's barre stood upright: one fat stroke of white ink across the rows of the
// strings a finger holds down, round where the brush lands, a short dry tail
export function BarreStroke({
  width,
  height,
  seed,
  className,
  style,
}: {
  width: number
  height: number
  seed: string
  className?: string
  style?: CSSProperties
}) {
  const ink = useMemo(() => {
    const box: Box = { width, height }
    const size = width * 0.82
    return strokePath(
      {
        from: [width / 2, size / 2 + 0.5],
        to: [width / 2, height - 0.5],
        size,
        thinning: 0.4,
        smoothing: 0.7,
        streamline: 0.4,
        breathe: 0.08,
        wobble: 0.01,
        wobbleMax: 1,
        head: 0,
        tail: Math.min(size * 0.25, 5),
        tailEasing: (t) => Math.sqrt(t),
        press: 0.05,
        lift: 0.12,
        grain: 0.03,
        dry: 3,
        dryLength: 4,
        dryStyle: 'strands',
      },
      box,
      seed,
    )
  }, [width, height, seed])
  return (
    <InkLayer
      inks={[ink]}
      width={width}
      height={height}
      className={className}
      style={style}
    />
  )
}

// A grey rule with the same stroke in white ink laid over it up to `value` (0..1): the
// song, tour and download progress. The white is revealed by a clip, never stretched.
export function ProgressRule({
  seed,
  value,
  weight = 1.5,
  className,
  trackClassName = 'text-line',
  inkClassName = 'text-foreground',
  testId,
}: {
  seed: string
  value: number
  testId?: string
  weight?: number
  className?: string
  trackClassName?: string
  inkClassName?: string
}) {
  const shown = Math.min(1, Math.max(0, value))
  return (
    <span
      aria-hidden="true"
      data-testid={testId}
      data-value={shown.toFixed(3)}
      className={cn('pointer-events-none absolute', className)}
    >
      <BrushRule seed={seed} weight={weight} className={trackClassName} />
      <span
        className="absolute inset-0 transition-[clip-path] duration-(--dur-state) ease-(--ease-out-ui)"
        style={{ clipPath: `inset(-12px ${(1 - shown) * 100}% -12px -12px)` }}
      >
        <BrushRule seed={seed} weight={weight} className={inkClassName} />
      </span>
    </span>
  )
}
