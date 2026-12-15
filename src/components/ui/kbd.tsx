import { cn } from 'cn'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { textOf } from '@/components/sumi/utils'

// Sumi: a key is a small dab of grey ink (darker grey inside a white tooltip)
function Kbd({ className, children, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none relative isolate inline-flex h-5 w-fit min-w-5 items-center justify-center gap-1 rounded-sm px-1 font-sans text-xs font-medium text-muted-foreground select-none in-data-[slot=tooltip-content]:text-background [&_svg:not([class*='size-'])]:size-3",
        className,
      )}
      {...props}
    >
      <InkSwatch
        seed={`kbd:${textOf(children)}`}
        overflowX={2}
        overflowY={1}
        className="text-line in-data-[slot=tooltip-content]:text-muted-foreground"
      />
      {children}
    </kbd>
  )
}

function KbdGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <kbd
      data-slot="kbd-group"
      className={cn('inline-flex items-center gap-1', className)}
      {...props}
    />
  )
}

export { Kbd, KbdGroup }
