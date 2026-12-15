import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLMotionProps } from 'motion/react'
import { cn } from 'cn'
import { Button as ButtonPrimitive } from '@animate-ui/react/primitives/buttons/button'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { BrushRule } from '@/components/sumi/BrushRule'
import { BrushSeal } from '@/components/sumi/BrushSeal'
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
        // disabled, the primary keeps its stroke, only dimmed: grey ink, muted label
        default:
          'text-primary-foreground disabled:text-background/70 disabled:opacity-100 aria-disabled:text-background/70 aria-disabled:opacity-100',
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

// One gesture per role, and the same action has the same shape on every screen:
// - default (primary: Next, Start, turn the mic on): white ink, the dry-tailed
//   stroke; only this role gets it. Disabled it keeps the stroke, dimmed to grey.
//   inkDir="back" paints it right to left.
// - secondary (Back, Cancel, alternatives): no outline, a short tapered grey
//   underline always under the label; on hover it turns white and a faint wash
//   appears. inkDir="back" mirrors it, its dry end on the left.
// - ghost (Skip, Later, dismiss): text only at rest, a thinner underline paints in
//   left to right on hover and focus; as an icon button, a stone of wash.
// - destructive (Remove, Reset): a seal, a heavier square frame like a hanko stamp
//   outline with one corner broken.
// - outline (neutral choices): the four-stroke frame.
// - link: the thinner underline, like ghost.
// Pressing darkens the ink a touch while the button scales to 0.97.
function ButtonInk({
  variant,
  size,
  seed,
  back,
}: {
  variant: Variant
  size: Size
  seed: string
  back: boolean
}) {
  const icon = ICON.has(size)
  const small = size === 'xs' || size === 'sm' || size === 'icon-xs'
  const overflowX = icon ? 2 : small ? 4 : 6
  const overflowY = icon ? 2 : 3
  const wash = (
    <InkSwatch
      seed={`${seed}:wash`}
      variant="wash"
      overflowX={-4}
      overflowY={-4}
      className="sumi-wash"
    />
  )
  if (icon && variant !== 'default')
    // icon buttons of every role: a stone of wash on hover, press and focus
    return (
      <InkSwatch
        seed={`${seed}:wash`}
        overflowX={overflowX}
        overflowY={overflowY}
        className="sumi-wash"
      />
    )
  switch (variant) {
    case 'default':
      return (
        <InkSwatch
          seed={seed}
          overflowX={overflowX}
          overflowY={overflowY}
          reverse={back}
          className="text-foreground transition-colors duration-(--dur-micro) ease-(--ease-out-ui) group-hover/button:text-[#e6e6e6] group-active/button:text-[#d4d4d4] group-disabled/button:text-subtle group-aria-disabled/button:text-subtle"
        />
      )
    case 'secondary':
      // under the label, inset by the button's own padding; always there
      return (
        <>
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute bottom-[5px] h-2',
              size === 'xs' ? 'inset-x-2' : small ? 'inset-x-3' : 'inset-x-4',
              size === 'lg' && 'inset-x-5',
              back && '-scale-x-100',
            )}
          >
            <BrushRule
              seed={seed}
              weight={small ? 1.8 : 2.1}
              className="text-subtle transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-hover/button:text-foreground group-focus-visible/button:text-foreground group-active/button:text-foreground group-aria-expanded/button:text-foreground"
            />
          </span>
          {wash}
        </>
      )
    case 'outline':
      return (
        <>
          <BrushFrame
            seed={seed}
            weight={small ? 1.3 : 1.5}
            inset={1}
            className="text-line-strong transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-hover/button:text-subtle group-focus-visible/button:text-subtle group-aria-expanded/button:text-subtle"
          />
          {wash}
        </>
      )
    case 'destructive':
      return (
        <>
          <BrushSeal
            seed={seed}
            weight={small ? 1.9 : 2.3}
            inset={1}
            className="text-muted-foreground transition-colors duration-(--dur-state) ease-(--ease-out-ui) group-hover/button:text-foreground group-focus-visible/button:text-foreground group-active/button:text-foreground"
          />
          {wash}
        </>
      )
    case 'link':
    case 'ghost':
      // under the label: inset by the button's own padding
      return (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute bottom-[5px] h-2 sumi-underline',
            size === 'xs' ? 'inset-x-2' : small ? 'inset-x-3' : 'inset-x-4',
            size === 'lg' && 'inset-x-5',
          )}
        >
          <BrushRule seed={seed} weight={1.3} className="text-current" />
        </span>
      )
  }
}

// Presses down to 0.97 on Animate UI's spring
function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  inkDir = 'forward',
  children,
  ...props
}: HTMLMotionProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    // which way the ink points: a primary's dry tail, a secondary loop's gap
    inkDir?: 'forward' | 'back'
  }) {
  const v = variant ?? 'default'
  const s = size ?? 'default'
  // a stable seed: the label, else the test id, else the aria-label
  const attrs = props as Record<string, unknown>
  const label =
    textOf(children as React.ReactNode) ||
    String(attrs['data-testid'] ?? attrs['aria-label'] ?? attrs.title ?? '')
  const ink = (
    <ButtonInk
      variant={v}
      size={s}
      seed={`button:${v}:${label}`}
      back={inkDir === 'back'}
    />
  )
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
