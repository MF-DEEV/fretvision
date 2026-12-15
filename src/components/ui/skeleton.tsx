import * as React from 'react'
import { cn } from 'cn'
import { InkSwatch } from '@/components/sumi/InkSwatch'

// Sumi: a placeholder is a grey ink wash breathing slowly (still with reduced motion).
// The box keeps the size the caller gives it; its own background stays clear.
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  const id = React.useId()
  return (
    <div
      data-slot="skeleton"
      className={cn(
        'relative isolate rounded-md',
        className,
        'bg-transparent!',
      )}
      {...props}
    >
      <InkSwatch
        seed={`skeleton:${id}`}
        overflowX={2}
        overflowY={1}
        className="sumi-skeleton text-raised"
      />
    </div>
  )
}

export { Skeleton }
