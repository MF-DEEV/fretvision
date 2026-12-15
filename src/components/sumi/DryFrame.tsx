import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import {
  DRY_MARGIN as MARGIN,
  type DashedFrameOptions,
  dashedFramePaths,
} from './brush'
import { InkLayer, type Reveal } from './InkLayer'
import { useElementSize } from './useElementSize'

export type DryFrameProps = Reveal &
  DashedFrameOptions & {
    seed?: string
    // px the frame's lines sit inside the host's edge (negative: outside it)
    inset?: number
    className?: string
    style?: CSSProperties
  }

// A dry dashed brush frame around a (positioned, isolated) host: short dabs with dry
// gaps, the brush running low on ink. A place to drop something, or nothing here yet.
// Painted for the host's real size behind its content; ink is currentColor,
// line-strong by default.
export function DryFrame({
  seed = 'dry-frame',
  weight = 1.4,
  dash = 16,
  gap = 9,
  inset = 0,
  className,
  style,
  duration = 480,
  ...reveal
}: DryFrameProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const inks = useMemo(
    () =>
      width > MARGIN * 4 && height > MARGIN * 4
        ? dashedFramePaths({ width, height }, seed, { weight, dash, gap })
        : [],
    [width, height, seed, weight, dash, gap],
  )
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-slot="dry-frame"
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
