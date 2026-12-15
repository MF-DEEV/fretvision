import { type CSSProperties, useMemo } from 'react'
import { cn } from '@/lib/utils'
import { stonePath } from './brush'
import { InkLayer } from './InkLayer'

export type InkStoneProps = {
  size?: number
  seed?: string
  // a dark outline in px, for a stone over ink or a picture
  halo?: number
  className?: string
  style?: CSSProperties
}

// An irregular round blob of ink, the logo's stones: thumbs, status dots, finger dots
export function InkStone({
  size = 12,
  seed = 'stone',
  halo,
  className,
  style,
}: InkStoneProps) {
  const ink = useMemo(
    () => stonePath({ width: size, height: size }, seed),
    [size, seed],
  )
  return (
    <InkLayer
      inks={[ink]}
      width={size}
      height={size}
      halo={halo}
      className={cn('shrink-0', className)}
      style={style}
    />
  )
}
