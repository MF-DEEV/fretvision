import * as React from 'react'
import { cn } from 'cn'
import { Popover as PopoverPrimitive } from '@animate-ui/react/primitives/radix-ui'
import { BrushFrame } from '@/components/sumi/BrushFrame'

function Popover({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

// Sumi: surface with grain inside a quiet grey brush frame
function PopoverContent({
  className,
  align = 'center',
  sideOffset = 6,
  children,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'grain relative z-50 w-72 origin-(--radix-popover-content-transform-origin) rounded-sm bg-popover p-4 text-sm text-popover-foreground outline-none',
          className,
        )}
        {...props}
      >
        <BrushFrame seed="popover" weight={1.6} />
        {children}
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverContent, PopoverTrigger }
