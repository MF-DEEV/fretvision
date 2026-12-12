import { cn } from '@/lib/utils'

const STRINGS = [10, 20, 30, 40, 50, 60]
const FRETS = [40, 92, 140, 184]

// A small neck drawn for empty and error states, in the mark's language: "empty"
// waits with the ring of the next note, "error" has a snapped string, "search" shows
// a dashed ring where nothing matched. Plays once on mount, never loops.
export function EmptyNeck({
  variant = 'empty',
  className,
}: {
  variant?: 'empty' | 'error' | 'search'
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 220 70"
      aria-hidden="true"
      data-variant={variant}
      className={cn('empty-neck h-auto w-44 text-foreground', className)}
    >
      <g stroke="currentColor" fill="none">
        <line
          x1={12}
          x2={12}
          y1={6}
          y2={64}
          strokeOpacity="0.55"
          strokeWidth="3"
        />
        {FRETS.map((x) => (
          <line
            key={x}
            x1={x + 12}
            x2={x + 12}
            y1={6}
            y2={64}
            strokeOpacity="0.16"
            strokeWidth="1.5"
          />
        ))}
        {STRINGS.map((y, i) =>
          variant === 'error' && i === 3 ? (
            <g
              key={y}
              className="neck-snap"
              strokeOpacity="0.7"
              strokeWidth={1 + i * 0.2}
            >
              <path d={`M12 ${y}H96q8 0 12 8`} />
              <path d={`M216 ${y}H132q-8 0 -12 -8`} />
            </g>
          ) : (
            <line
              key={y}
              className="neck-string"
              style={{ animationDelay: `${i * 30}ms` }}
              x1={12}
              x2={216}
              y1={y}
              y2={y}
              strokeOpacity="0.38"
              strokeWidth={1 + i * 0.2}
            />
          ),
        )}
        {variant === 'empty' && (
          <circle
            className="neck-ring"
            cx={128}
            cy={30}
            r={8}
            strokeWidth="2.5"
            pathLength={1}
          />
        )}
        {variant === 'search' && (
          <circle
            cx={128}
            cy={30}
            r={8}
            strokeWidth="2"
            strokeDasharray="3 4"
            strokeOpacity="0.7"
          />
        )}
      </g>
      {variant === 'empty' && (
        <circle
          className="neck-dot"
          cx={78}
          cy={40}
          r={6}
          fill="currentColor"
        />
      )}
    </svg>
  )
}
