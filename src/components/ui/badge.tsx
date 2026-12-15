import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import { Slot } from 'radix-ui'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { textOf } from '@/components/sumi/utils'

// Sumi: a badge is a small block of ink (a wash): grey by default, darker grey for
// secondary, white for destructive; a brush frame for outline, a wash or an underline
// on hover
const badgeVariants = cva(
  'group/badge relative isolate inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive [&>svg]:pointer-events-none [&>svg]:size-3!',
  {
    variants: {
      variant: {
        default: 'text-foreground',
        secondary: 'text-muted-foreground',
        destructive: 'text-background',
        outline: 'text-foreground',
        ghost: 'text-muted-foreground hover:text-foreground',
        link: 'text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

function Badge({
  className,
  variant = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span'
  const seed = `badge:${variant}:${textOf(props.children)}`
  const v = variant ?? 'default'
  const ink =
    v === 'outline' ? (
      <BrushFrame seed={seed} weight={1.2} inset={1} />
    ) : v === 'link' ? (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 -bottom-1 h-2 sumi-underline"
      >
        <BrushRule seed={seed} weight={1.2} className="text-current" />
      </span>
    ) : (
      <InkSwatch
        seed={seed}
        variant="wash"
        overflowX={2}
        overflowY={1}
        className={cn(
          v === 'default' && 'text-line-strong',
          v === 'secondary' && 'text-line',
          v === 'destructive' && 'text-foreground',
          v === 'ghost' && 'sumi-wash',
        )}
      />
    )

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    >
      {asChild ? <Slot.Slottable>{props.children}</Slot.Slottable> : null}
      {ink}
      {asChild ? null : props.children}
    </Comp>
  )
}

export { Badge, badgeVariants }
