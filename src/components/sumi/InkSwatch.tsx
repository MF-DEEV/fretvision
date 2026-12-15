import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { swatchPath, washPath } from './brush'
import { InkLayer, type Reveal } from './InkLayer'
import { useElementSize } from './useElementSize'

export type InkSwatchProps = Reveal & {
  seed?: string
  // how far the ink reaches past the host on each side, px
  overflowX?: number
  overflowY?: number
  // px of the dry end, where the bristles run out (about a fifth of the length)
  dryLength?: number
  // 'wash': stays a brushed swatch at any aspect ratio (never a stone): a tall host
  // is painted as a block of overlapping passes with finer bristles, a tall narrow
  // one top to bottom. For washes behind rows, bars and ranges.
  variant?: 'swatch' | 'wash'
  // paint right to left (a primary action that points back)
  reverse?: boolean
  className?: string
  style?: CSSProperties
}

// A filled brush swatch behind the (positioned, isolated) host, like the logo's barre:
// a little larger than the host, round head, a body of bristles that run dry one by
// one at the right end. Small hosts get one clean stroke, near-square ones a stone,
// tall ones a stroke from the top down (or, as a wash, a brushed block). Ink is
// currentColor, the text colour by default; the host keeps its rectangular hit area.
export function InkSwatch({
  seed = 'swatch',
  overflowX = 6,
  overflowY = 3,
  dryLength,
  variant = 'swatch',
  reverse = false,
  className,
  style,
  ...reveal
}: InkSwatchProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const ink = useMemo(
    () =>
      width && height
        ? (variant === 'wash' ? washPath : swatchPath)(
            { width, height },
            seed,
            {
              overflowX,
              overflowY,
              dryLength,
              reverse,
            },
          )
        : null,
    [width, height, seed, overflowX, overflowY, dryLength, variant, reverse],
  )
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-slot="ink-swatch"
      className={cn(
        'pointer-events-none absolute -z-1 text-foreground',
        className,
      )}
      style={{
        inset: `${-overflowY}px ${-overflowX}px`,
        ...style,
      }}
    >
      {ink && (
        <InkLayer
          inherit
          inks={[ink]}
          width={width}
          height={height}
          {...reveal}
        />
      )}
    </span>
  )
}
