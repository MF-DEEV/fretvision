import * as React from 'react'
import { cn } from 'cn'
import { Switch as SwitchPrimitive } from '@animate-ui/react/primitives/radix-ui'
import { InkStone } from '@/components/sumi/InkStone'
import { InkSwatch } from '@/components/sumi/InkSwatch'

// Sumi: the track is a short clean grey brush stroke (no dry end at this size) and the
// thumb an ink stone; switched on, the stroke turns white ink and the stone dark
function Switch({
  className,
  size = 'default',
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: 'sm' | 'default'
}) {
  const seed = `switch:${props.id ?? props.name ?? props['aria-label'] ?? ''}`
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        'peer group/switch relative isolate inline-flex shrink-0 items-center rounded-full border border-transparent outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 aria-invalid:border-destructive data-[size=default]:h-[18.4px] data-[size=default]:w-[32px] data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <InkSwatch
        seed={seed}
        overflowX={5}
        overflowY={1}
        className="text-line-strong transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-data-checked/switch:text-foreground"
      />
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none grid place-items-center text-foreground transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0 data-checked:text-background"
      >
        <InkStone size={size === 'sm' ? 10 : 13} seed={`${seed}:thumb`} />
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  )
}

export { Switch }
