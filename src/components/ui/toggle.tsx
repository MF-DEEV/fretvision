import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import { Toggle as TogglePrimitive } from '@animate-ui/react/primitives/radix-ui'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { textOf } from '@/components/sumi/utils'

// The pressed look follows aria-pressed: a Tooltip trigger wrapped around a toggle
// replaces its data-state with the tooltip's own (closed / delayed-open)
const toggleVariants = cva(
  "group/toggle relative isolate inline-flex items-center justify-center gap-1 rounded-lg border border-transparent text-sm font-medium whitespace-nowrap cursor-pointer text-muted-foreground transition-[color] duration-(--dur-micro) outline-none hover:text-foreground disabled:pointer-events-none disabled:opacity-40 aria-invalid:border-destructive aria-pressed:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: '',
        outline: '',
      },
      size: {
        default: 'h-11 min-w-11 gap-2 px-3',
        sm: "h-7 min-w-7 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 min-w-9 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

// Sumi: the selected item sits on a soft block of grey ink (a wash, no round head, no
// long tail) that wipes in along the brush's direction; the others get a faint wash
// on hover. The outline variant adds a quiet brush frame that steps aside while the
// ink is down. Wash and ink share a seed, so the wash hides exactly under the ink.
function ToggleInk({
  seed,
  variant,
}: {
  seed: string
  variant: VariantProps<typeof toggleVariants>['variant']
}) {
  return (
    <>
      {variant === 'outline' && (
        <BrushFrame
          seed={`${seed}:frame`}
          weight={1.4}
          inset={1}
          className="text-line-strong transition-opacity duration-(--dur-state) group-aria-checked/toggle:opacity-0 group-aria-pressed/toggle:opacity-0 group-data-[state=on]/toggle:opacity-0"
        />
      )}
      <InkSwatch
        seed={seed}
        variant="wash"
        overflowX={3}
        overflowY={1}
        className="sumi-wash"
      />
      <InkSwatch
        seed={seed}
        variant="wash"
        overflowX={3}
        overflowY={1}
        className="sumi-select text-line-strong"
      />
    </>
  )
}

function inkSeed(kind: string, children: React.ReactNode, props: object) {
  const attrs = props as Record<string, unknown>
  return `${kind}:${
    textOf(children) ||
    String(attrs['data-testid'] ?? attrs['aria-label'] ?? attrs.value ?? '')
  }`
}

function Toggle({
  className,
  variant = 'default',
  size = 'default',
  children,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    >
      <ToggleInk seed={inkSeed('toggle', children, props)} variant={variant} />
      {children}
    </TogglePrimitive.Root>
  )
}

export { Toggle, ToggleInk, inkSeed, toggleVariants }
