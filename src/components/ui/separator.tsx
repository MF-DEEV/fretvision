'use client'

import * as React from 'react'
import { cn } from 'cn'
import { Separator as SeparatorPrimitive } from 'radix-ui'
import { BrushRule } from '@/components/sumi/BrushRule'

// Sumi: one thin brush stroke over the separator's 1 px line box (the box keeps the
// layout, the stroke is painted over it). `seed` picks the stroke; by default each
// separator gets its own from its place in the tree.
function Separator({
  className,
  orientation = 'horizontal',
  decorative = true,
  seed,
  ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root> & { seed?: string }) {
  const id = React.useId()
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        'relative shrink-0 text-line-strong data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch',
        className,
      )}
      {...props}
    >
      <BrushRule
        seed={seed ?? `separator:${id}`}
        orientation={orientation ?? 'horizontal'}
        weight={1.5}
        className="text-current"
      />
    </SeparatorPrimitive.Root>
  )
}

export { Separator }
