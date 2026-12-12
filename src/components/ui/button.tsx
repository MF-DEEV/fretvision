import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLMotionProps } from 'motion/react'
import { cn } from 'cn'
import { Button as ButtonPrimitive } from '@animate-ui/react/primitives/buttons/button'

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,opacity] duration-(--dur-micro) ease-(--ease-out-ui) outline-none select-none disabled:pointer-events-none disabled:opacity-40 aria-disabled:opacity-40 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/85',
        outline:
          'border-line-strong bg-transparent text-foreground hover:bg-raised aria-expanded:bg-raised',
        secondary:
          'bg-raised text-foreground hover:bg-[#222222] aria-expanded:bg-[#222222]',
        ghost:
          'text-muted-foreground hover:bg-raised hover:text-foreground aria-expanded:bg-raised aria-expanded:text-foreground',
        destructive:
          'border-line-strong bg-transparent text-foreground hover:bg-raised',
        link: 'text-foreground underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 gap-2 px-4',
        xs: "h-8 gap-1 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-9 gap-1.5 rounded-md px-3 text-sm [&_svg:not([class*='size-'])]:size-4",
        lg: 'h-12 gap-2 px-5 text-base',
        icon: 'size-11',
        'icon-xs': "size-8 rounded-md [&_svg:not([class*='size-'])]:size-4",
        'icon-sm': "size-9 rounded-md [&_svg:not([class*='size-'])]:size-4",
        'icon-lg': 'size-12',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

// Presses down to 0.97 on Animate UI's spring; hover only lightens (DESIGN.md, Zasady ruchu)
function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: HTMLMotionProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const primitiveProps = {
    'data-slot': 'button',
    'data-variant': variant,
    'data-size': size,
    className: cn(buttonVariants({ variant, size, className })),
    ...props,
    asChild,
  } as React.ComponentProps<typeof ButtonPrimitive>
  return <ButtonPrimitive {...primitiveProps} />
}

export { Button, buttonVariants }
