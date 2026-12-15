import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLMotionProps } from 'motion/react'
import { cn } from 'cn'
import { Button as ButtonPrimitive } from '@animate-ui/react/primitives/buttons/button'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { textOf } from '@/components/sumi/utils'

// Sumi: the look is a brush shape painted behind the label (see ButtonInk); the
// button itself stays a plain transparent rectangle, which keeps the hit area and
// the focus outline
const buttonVariants = cva(
  "group/button relative isolate inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[color,opacity] duration-(--dur-micro) ease-(--ease-out-ui) outline-none select-none disabled:pointer-events-none disabled:opacity-40 aria-disabled:opacity-40 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: 'text-primary-foreground',
        outline: 'text-foreground',
        secondary: 'text-foreground',
        ghost:
          'text-muted-foreground hover:text-foreground aria-expanded:text-foreground',
        destructive: 'text-foreground',
        link: 'text-foreground',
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

type Variant = NonNullable<VariantProps<typeof buttonVariants>['variant']>
type Size = NonNullable<VariantProps<typeof buttonVariants>['size']>

const ICON = new Set<Size>(['icon', 'icon-xs', 'icon-sm', 'icon-lg'])

// One gesture per variant: white ink (default), grey ink (secondary), a brush frame
// (outline, destructive), a wash on hover (ghost, icon buttons), a brush underline
// on hover (link). Pressing darkens the ink a touch while the button scales to 0.97.
function ButtonInk({
  variant,
  size,
  seed,
}: {
  variant: Variant
  size: Size
  seed: string
}) {
  const icon = ICON.has(size)
  const small = size === 'xs' || size === 'sm' || size === 'icon-xs'
  const overflowX = icon ? 2 : small ? 4 : 6
  const overflowY = icon ? 2 : 3
  switch (variant) {
    case 'default':
      return (
        <InkSwatch
          seed={seed}
          overflowX={overflowX}
          overflowY={overflowY}
          className="text-foreground transition-colors duration-(--dur-micro) ease-(--ease-out-ui) group-hover/button:text-[#e6e6e6] group-active/button:text-[#d4d4d4]"
        />
      )
    case 'secondary':
      return (
        <InkSwatch
          seed={seed}
          overflowX={overflowX}
          overflowY={overflowY}
          className="text-line-strong transition-colors duration-(--dur-micro) ease-(--ease-out-ui) group-hover/button:text-[#474747] group-active/button:text-[#333333] group-aria-expanded/button:text-[#474747]"
        />
      )
    case 'outline':
    case 'destructive':
      return (
        <>
          <BrushFrame
            seed={seed}
            weight={small ? 1.3 : 1.5}
            inset={1}
            className="text-line-strong transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-hover/button:text-subtle group-focus-visible/button:text-subtle group-aria-expanded/button:text-subtle"
          />
          <InkSwatch
            seed={`${seed}:wash`}
            overflowX={overflowX - 2}
            overflowY={overflowY - 2}
            className="sumi-wash"
          />
        </>
      )
    case 'link':
      return (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 bottom-0.5 h-2 sumi-underline"
        >
          <BrushRule seed={seed} weight={1.5} className="text-current" />
        </span>
      )
    default:
      return (
        <InkSwatch
          seed={`${seed}:wash`}
          overflowX={overflowX}
          overflowY={overflowY}
          className="sumi-wash"
        />
      )
  }
}

// Presses down to 0.97 on Animate UI's spring
function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  children,
  ...props
}: HTMLMotionProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const v = variant ?? 'default'
  const s = size ?? 'default'
  // a stable seed: the label, else the test id, else the aria-label
  const attrs = props as Record<string, unknown>
  const label =
    textOf(children as React.ReactNode) ||
    String(attrs['data-testid'] ?? attrs['aria-label'] ?? attrs.title ?? '')
  const ink = <ButtonInk variant={v} size={s} seed={`button:${v}:${label}`} />
  // with asChild the ink goes inside the child element, before its own content
  const content =
    asChild && React.isValidElement(children) ? (
      React.cloneElement(
        children,
        undefined,
        ink,
        (children.props as { children?: React.ReactNode }).children,
      )
    ) : (
      <>
        {ink}
        {children as React.ReactNode}
      </>
    )
  const primitiveProps = {
    'data-slot': 'button',
    'data-variant': variant,
    'data-size': size,
    className: cn(buttonVariants({ variant, size, className })),
    ...props,
    asChild,
    children: content,
  } as React.ComponentProps<typeof ButtonPrimitive>
  return <ButtonPrimitive {...primitiveProps} />
}

export { Button, buttonVariants }
