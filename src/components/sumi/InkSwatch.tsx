import { type CSSProperties, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { swatchPath } from './brush'
import { InkLayer, type Reveal } from './InkLayer'
import { useElementSize } from './useElementSize'

export type InkSwatchProps = Reveal & {
  seed?: string
  // how far the ink reaches past the host on each side, px
  overflowX?: number
  overflowY?: number
  // px the dry strands reach past the body (keep it inside the overflow and padding)
  dryLength?: number
  className?: string
  style?: CSSProperties
}

// A filled brush swatch behind the (positioned, isolated) host: one fat stroke like
// the logo's barre, a little larger than the host, round head, dry frayed tail. Hosts
// close to square get an ink stone. Ink is currentColor, the text colour by default;
// the host keeps its rectangular hit area.
export function InkSwatch({
  seed = 'swatch',
  overflowX = 6,
  overflowY = 3,
  dryLength,
  className,
  style,
  ...reveal
}: InkSwatchProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const { width, height } = useElementSize(ref)
  const ink = useMemo(
    () =>
      width && height
        ? swatchPath({ width, height }, seed, {
            overflowX,
            overflowY,
            dryLength,
          })
        : null,
    [width, height, seed, overflowX, overflowY, dryLength],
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
