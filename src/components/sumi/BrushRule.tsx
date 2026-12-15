import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { rulePath } from './brush'
import { InkLayer, type Reveal } from './InkLayer'
import { useElementSize } from './useElementSize'

export type BrushRuleProps = Reveal & {
  seed?: string
  orientation?: 'horizontal' | 'vertical'
  // brush diameter in px
  weight?: number
  // breathing period in px; rules that share it and the seed share their texture
  period?: number
  // dry hairs at the tail
  dry?: number
  // a dark outline in px, so the stroke reads over a picture or other lines
  halo?: number
  className?: string
  style?: CSSProperties
}

// One brush stroke along its container (which must be positioned): a divider, a
// header or footer rule, a vertical cursor. Absolutely placed and centred across the
// container, so it never changes layout. Ink is currentColor, line-strong by default.
export function BrushRule({
  seed = 'rule',
  orientation = 'horizontal',
  weight = 2,
  period,
  dry = 0,
  halo,
  className,
  style,
  ...reveal
}: BrushRuleProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const horizontal = orientation === 'horizontal'
  const cross = Math.ceil(weight * 2.6 + 4)
  const ink = useMemo(
    () =>
      width && height
        ? rulePath({ width, height }, seed, {
            weight,
            orientation,
            period,
            dry,
          })
        : null,
    [width, height, seed, weight, orientation, period, dry],
  )
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-slot="brush-rule"
      className={cn(
        'pointer-events-none absolute text-line-strong',
        horizontal
          ? 'inset-x-0 top-1/2 -translate-y-1/2'
          : 'inset-y-0 left-1/2 -translate-x-1/2',
        className,
      )}
      style={{ [horizontal ? 'height' : 'width']: cross, ...style }}
    >
      {ink && (
        <InkLayer
          inherit
          inks={[ink]}
          halo={halo}
          width={width}
          height={height}
          {...reveal}
        />
      )}
    </span>
  )
}
