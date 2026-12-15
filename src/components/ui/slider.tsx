'use client'

import * as React from 'react'
import { cn } from 'cn'
import { Slider as SliderPrimitive } from '@animate-ui/react/primitives/radix-ui'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkStone } from '@/components/sumi/InkStone'
import { useElementSize } from '@/components/sumi/useElementSize'

// Sumi: the track is a grey brush stroke, the range the same stroke in white ink (one
// seed and one breathing period, so the white reads as ink laid over the grey) and the
// thumb an ink stone with a dark halo; the thumb keeps its 44 px hit area
function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  'aria-label': ariaLabel,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root>) {
  const _values = React.useMemo(
    () =>
      Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max],
    [value, defaultValue, min, max],
  )
  const trackRef = React.useRef<HTMLSpanElement>(null)
  const track = useElementSize(trackRef)
  const vertical = props.orientation === 'vertical'
  const seed = `slider:${ariaLabel ?? props.name ?? ''}`
  const period = (vertical ? track.height : track.width) || undefined
  const rule = {
    seed,
    period,
    weight: 3.5,
    orientation: vertical ? ('vertical' as const) : ('horizontal' as const),
  }

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        'relative flex h-11 w-full cursor-pointer touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col',
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        ref={trackRef}
        data-slot="slider-track"
        className="relative grow data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
      >
        <BrushRule {...rule} />
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="absolute select-none data-horizontal:h-full data-vertical:w-full"
        >
          <BrushRule {...rule} className="text-foreground" />
        </SliderPrimitive.Range>
      </SliderPrimitive.Track>
      {Array.from({ length: _values.length }, (_, index) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={index}
          aria-label={ariaLabel}
          className="relative block size-5 shrink-0 text-foreground select-none after:absolute after:-inset-3 disabled:pointer-events-none disabled:opacity-50"
        >
          <InkStone
            size={22}
            seed={`${seed}:thumb:${index}`}
            halo={2}
            className="-m-px"
          />
        </SliderPrimitive.Thumb>
      ))}
    </SliderPrimitive.Root>
  )
}

export { Slider }
