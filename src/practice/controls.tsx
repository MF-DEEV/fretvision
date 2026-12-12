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

function Hint({ label, shortcut }: { label: string; shortcut?: string }) {
  return (
    <TooltipContent side="top">
      {label}
      {shortcut && <Kbd className="font-mono">{shortcut}</Kbd>}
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
}: {
  label: string
  hint: string
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  icon: ReactNode
  disabled?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <AnimateIcon animateOnHover asChild>
          <Toggle
            variant="outline"
            pressed={pressed}
            onPressedChange={onPressedChange}
            disabled={disabled}
            aria-label={label}
            className="gap-2 px-2.5 sm:px-3"
          >
            {icon}
            <span className="hidden lg:inline">{label}</span>
            <StateDot on={pressed} />
          </Toggle>
        </AnimateIcon>
      </TooltipTrigger>
      <Hint label={hint} />
    </Tooltip>
  )
}

export function Stat({
  label,
  value,
  testId,
  className,
}: {
  label: string
  value: string
  testId?: string
  className?: string
}) {
  return (
    <div className={cn('flex items-baseline gap-1.5', className)}>
      <dt className="text-subtle">{label}</dt>
      <dd
        data-testid={testId}
        className="m-0 min-w-[3ch] font-mono text-foreground tabular-nums"
      >
        {value}
      </dd>
    </div>
  )
}
