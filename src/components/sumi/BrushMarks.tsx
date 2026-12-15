import { type CSSProperties, useMemo } from 'react'
import { cn } from '@/lib/utils'
import { checkPath, crossPaths } from './brush'
import { InkLayer, type Reveal } from './InkLayer'

export type BrushMarkProps = Reveal & {
  size?: number
  seed?: string
  // brush diameter in px; about an eighth of the size by default
  weight?: number
  // a dark outline in px, for a mark over the camera picture
  halo?: number
  className?: string
  style?: CSSProperties
}

// A check painted in one movement: a press down, then a flick up to a point
export function BrushCheck({
  size = 20,
  seed = 'check',
  weight,
  halo,
  className,
  style,
  duration = 360,
  ...reveal
}: BrushMarkProps) {
  const ink = useMemo(
    () => checkPath({ width: size, height: size }, seed, weight),
    [size, seed, weight],
  )
  return (
    <InkLayer
      inks={[ink]}
      width={size}
      height={size}
      duration={duration}
      halo={halo}
      className={cn('shrink-0', className)}
      style={style}
      {...reveal}
    />
  )
}

// A cross of two strokes
export function BrushCross({
  size = 20,
  seed = 'cross',
  weight,
  halo,
  className,
  style,
  duration = 360,
  ...reveal
}: BrushMarkProps) {
  const inks = useMemo(
    () => crossPaths({ width: size, height: size }, seed, weight),
    [size, seed, weight],
  )
  return (
    <InkLayer
      inks={inks}
      width={size}
      height={size}
      duration={duration}
      halo={halo}
      className={cn('shrink-0', className)}
      style={style}
      {...reveal}
    />
  )
}
