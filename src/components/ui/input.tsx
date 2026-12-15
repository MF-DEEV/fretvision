import * as React from 'react'
import { cn } from 'cn'
import { useElementSize } from '@/components/sumi/useElementSize'
import { frameImage } from '@/components/sumi/utils'

// Sumi: an <input> holds no children, so its brush frame is a background image
// painted for its real size: grey at rest, lighter with focus (plus the focus
// outline). Inside an input group the group draws the frame instead.
function Input({
  className,
  type,
  style,
  ref,
  ...props
}: React.ComponentProps<'input'>) {
  const own = React.useRef<HTMLInputElement>(null)
  const { width, height } = useElementSize(own)
  const framed =
    (props as Record<string, unknown>)['data-slot'] !== 'input-group-control'
  const seed = `input:${props.name ?? props.id ?? props.placeholder ?? ''}`
  const frames = React.useMemo(
    () =>
      framed && width && height
        ? ({
            '--sumi-frame': frameImage(width, height, seed, '#3d3d3d'),
            '--sumi-frame-focus': frameImage(width, height, seed, '#858585'),
          } as React.CSSProperties)
        : undefined,
    [framed, width, height, seed],
  )
  const setRef = React.useCallback(
    (node: HTMLInputElement | null) => {
      own.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )
  return (
    <input
      ref={setRef}
      type={type}
      data-slot="input"
      className={cn(
        'h-8 w-full min-w-0 rounded-lg border border-transparent bg-transparent bg-(image:--sumi-frame) bg-no-repeat px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:bg-(image:--sumi-frame-focus) disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm',
        className,
      )}
      style={{ ...frames, ...style }}
      {...props}
    />
  )
}

export { Input }
