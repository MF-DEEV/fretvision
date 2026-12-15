import { BrushRule } from '@/components/sumi/BrushRule'
import { cn } from '@/lib/utils'
import { useFirstView } from './firstView'

// The quiet stroke along the bottom (or top) edge of a page header, the sidebar's
// brand row and its footer. The host must be positioned. It paints itself in once
// per page load, then it is simply there.
export function HeaderRule({
  seed,
  edge = 'bottom',
  delay,
  className,
}: {
  seed: string
  edge?: 'top' | 'bottom'
  delay?: number
  className?: string
}) {
  const first = useFirstView(`header-rule:${seed}`)
  return (
    <BrushRule
      seed={seed}
      weight={2}
      drawIn={first}
      duration={480}
      delay={delay}
      className={cn(
        'text-line',
        edge === 'bottom'
          ? 'top-auto bottom-0 translate-y-1/2'
          : 'top-0 -translate-y-1/2',
        className,
      )}
    />
  )
}
