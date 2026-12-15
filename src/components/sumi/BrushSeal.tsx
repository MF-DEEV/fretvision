import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { sealPaths } from './brush'
import { InkLayer, type Reveal } from './InkLayer'
import { useElementSize } from './useElementSize'

export type BrushSealProps = Reveal & {
  seed?: string
  // brush diameter in px; heavier than a frame
  weight?: number
  // px the seal's lines sit inside the host's edge (negative: outside it)
  inset?: number
  className?: string
  style?: CSSProperties
}

// A seal around the (positioned, isolated) host, the outline of a hanko stamp:
// square, heavier than a frame, unevenly inked, one corner broken. The destructive
// button's look, and a key's (small). Ink is currentColor, the text colour by default.
export function BrushSeal({
  seed = 'seal',
  weight = 2.4,
  inset = 0,
  className,
  style,
  duration = 420,
  ...reveal
}: BrushSealProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const margin = Math.max(2.5, weight * 1.6)
  const inks = useMemo(
    () =>
      width > margin * 3 && height > margin * 3
        ? sealPaths({ width, height }, seed, { weight, margin })
        : [],
    [width, height, seed, weight, margin],
  )
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-slot="brush-seal"
      className={cn(
        'pointer-events-none absolute -z-1 text-foreground',
        className,
      )}
      style={{ inset: inset - margin, ...style }}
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
