import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { framePaths } from './brush'
import { InkLayer, type Reveal } from './InkLayer'
import { useElementSize } from './useElementSize'

export type BrushFrameProps = Reveal & {
  seed?: string
  // brush diameter in px
  weight?: number
  // px the frame's lines sit inside the host's edge (negative: outside it)
  inset?: number
  className?: string
  style?: CSSProperties
}

const MARGIN = 6

// Four strokes around the (positioned) host that don't quite meet at the corners.
// Painted for the host's real size, behind its content, never in its way. Ink is
// currentColor, line-strong by default.
export function BrushFrame({
  seed = 'frame',
  weight = 1.6,
  inset = 0,
  className,
  style,
  duration = 480,
  ...reveal
}: BrushFrameProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const inks = useMemo(
    () =>
      width > MARGIN * 2 && height > MARGIN * 2
        ? framePaths({ width, height }, seed, { weight, margin: MARGIN })
        : [],
    [width, height, seed, weight],
  )
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-slot="brush-frame"
      className={cn(
        'pointer-events-none absolute -z-1 text-line-strong',
        className,
      )}
      style={{ inset: inset - MARGIN, ...style }}
    >
      <InkLayer
        inherit
        inks={inks}
        width={width}
        height={height}
        duration={duration}
        {...reveal}
      />
    </span>
  )
}
