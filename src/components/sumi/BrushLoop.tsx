import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { loopPath } from './brush'
import { InkLayer, type Reveal } from './InkLayer'
import { useElementSize } from './useElementSize'

export type BrushLoopProps = Reveal & {
  seed?: string
  // brush diameter in px
  weight?: number
  // the gap and the dry end on the left: a loop that points back
  reverse?: boolean
  // px the loop's line sits inside the host's edge (negative: outside it)
  inset?: number
  className?: string
  style?: CSSProperties
}

const MARGIN = 5

// An open brush loop around the (positioned, isolated) host: one stroke that goes
// most of the way round and leaves a small gap with a dry end, forward by default.
// The secondary button's look. Ink is currentColor, subtle by default.
export function BrushLoop({
  seed = 'loop',
  weight = 2,
  reverse = false,
  inset = 0,
  className,
  style,
  duration = 520,
  ...reveal
}: BrushLoopProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const ink = useMemo(
    () =>
      width > MARGIN * 3 && height > MARGIN * 3
        ? loopPath({ width, height }, seed, { weight, margin: MARGIN, reverse })
        : null,
    [width, height, seed, weight, reverse],
  )
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-slot="brush-loop"
      className={cn('pointer-events-none absolute -z-1 text-subtle', className)}
      style={{ inset: inset - MARGIN, ...style }}
    >
      {ink && (
        <InkLayer
          inherit
          inks={[ink]}
          width={width}
          height={height}
          duration={duration}
          {...reveal}
        />
      )}
    </span>
  )
}
