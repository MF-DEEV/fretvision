import { type CSSProperties, useMemo } from 'react'
import { cn } from '@/lib/utils'
import { ensoPath } from './brush'
import { InkLayer, type Reveal } from './InkLayer'

export type EnsoProps = Reveal & {
  size?: number
  seed?: string
  // brush diameter in px; about a twelfth of the size by default
  weight?: number
  // 0..1 of a turn the brush travels; an ensō stays a little open
  sweep?: number
  // 0..1: draw this much of the circle (a countdown, a progress ring)
  progress?: number
  // a loader: paints itself, rests, fades and paints again
  loading?: boolean
  // a dark outline in px, for an ensō over a picture or other ink
  halo?: number
  className?: string
  style?: CSSProperties
}

// An almost closed brush circle with a dry tail. Static, drawn by `progress`, or
// looping as a loader (a static ensō with a slow pulse when motion is reduced).
export function Enso({
  size = 24,
  seed = 'enso',
  weight,
  sweep,
  progress,
  loading = false,
  halo,
  className,
  style,
  duration = 900,
  ...reveal
}: EnsoProps) {
  const ink = useMemo(
    () => ensoPath({ width: size, height: size }, seed, { weight, sweep }),
    [size, seed, weight, sweep],
  )
  return (
    <InkLayer
      inks={[ink]}
      width={size}
      height={size}
      progress={progress}
      loop={loading}
      halo={halo}
      duration={duration}
      className={cn('shrink-0', className)}
      style={style}
      {...reveal}
    />
  )
}
