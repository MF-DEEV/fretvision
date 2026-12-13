import type { ReactNode } from 'react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Toggle } from '@/components/ui/toggle'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export function Hint({
  label,
  shortcut,
}: {
  label: string
  shortcut?: string | string[]
}) {
  const keys = typeof shortcut === 'string' ? [shortcut] : (shortcut ?? [])
  return (
    <TooltipContent side="top">
      {label}
      {keys.map((k) => (
        <Kbd key={k} className="font-mono">
          {k}
        </Kbd>
      ))}
    </TooltipContent>
  )
}

// Icon button with a tooltip naming it and its key; the icon plays its move on hover
export function ActionButton({
  label,
  shortcut,
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button> & {
  label: string
  shortcut?: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <AnimateIcon animateOnHover asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            aria-keyshortcuts={shortcut}
            className={className}
            {...props}
          >
            {children}
          </Button>
        </AnimateIcon>
      </TooltipTrigger>
      <Hint label={label} shortcut={shortcut} />
    </Tooltip>
  )
}

// On/off as shape, never colour: a ring that fills (DESIGN.md "◉ kamera ◉ gryf")
export function StateDot({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-2.5 shrink-0 place-items-center rounded-full border border-current"
    >
      <span
        className={cn(
          'size-1.5 rounded-full bg-current transition-[scale,opacity] duration-(--dur-state) ease-(--ease-out-ui)',
          on ? 'scale-100 opacity-100' : 'scale-0 opacity-0',
        )}
      />
    </span>
  )
}

export function StateToggle({
  label,
  hint,
  pressed,
  onPressedChange,
  icon,
  disabled,
  shortcut,
  labelClassName = 'hidden lg:inline',
  testId,
  grouped = false,
}: {
  label: string
  hint: string
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  icon: ReactNode
  disabled?: boolean
  shortcut?: string
  labelClassName?: string
  testId?: string
  grouped?: boolean // inside a ControlGroup: no border of its own
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <AnimateIcon animateOnHover asChild>
          <Toggle
            variant={grouped ? 'default' : 'outline'}
            pressed={pressed}
            onPressedChange={onPressedChange}
            disabled={disabled}
            aria-label={label}
            aria-keyshortcuts={shortcut}
            data-testid={testId}
            className={cn(
              'gap-2 px-2.5 transition-[color,background-color,border-color,scale] active:scale-[0.97] sm:px-3',
              grouped && 'rounded-[10px]',
            )}
          >
            {icon}
            <span className={labelClassName}>{label}</span>
            <StateDot on={pressed} />
          </Toggle>
        </AnimateIcon>
      </TooltipTrigger>
      <Hint label={hint} shortcut={shortcut} />
    </Tooltip>
  )
}

export function Stat({
  label,
  value,
  testId,
  className,
  glyph,
}: {
  label: string
  value: string
  testId?: string
  className?: string
  glyph?: ReactNode // a small state mark before the value
}) {
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <dt className="label-mono text-micro">{label}</dt>
      <dd
        data-testid={testId}
        className="m-0 flex min-w-[3ch] items-center gap-1.5 font-mono text-xs text-foreground tabular-nums"
      >
        {glyph}
        {value}
      </dd>
    </div>
  )
}

// Related toggles in one frame with hairline dividers, instead of a border each
export function ControlGroup({
  label,
  children,
  className,
  tour,
}: {
  label: string
  children: ReactNode
  className?: string
  tour?: string // data-tour: the tutorial points at it
}) {
  return (
    <div
      role="group"
      aria-label={label}
      data-tour={tour}
      className={cn(
        'flex items-center rounded-xl border border-line bg-black/25',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Divider({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('h-5 w-px shrink-0 bg-line', className)}
    />
  )
}
