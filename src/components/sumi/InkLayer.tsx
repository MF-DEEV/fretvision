import { type CSSProperties, useId } from 'react'
import { useReducedMotion } from 'motion/react'
import { cn } from '@/lib/utils'
import type { Ink } from './brush'

export type Reveal = {
  // paint the strokes in once, when the shape first appears (never with reduced motion)
  drawIn?: boolean
  // the whole draw-in in ms; strokes of a multi-stroke shape follow each other
  duration?: number
  delay?: number
}

type InkLayerProps = Reveal & {
  inks: Ink[]
  width: number
  height: number
  // 0..1: show that much of every stroke, along the brush's path
  progress?: number
  // a loader: paint, hold, fade, again (a slow pulse with reduced motion)
  loop?: boolean
  // a dark outline of this width around the ink, so it reads on any background
  halo?: number
  // take the ink colour from the parent element even when a descendant utility
  // (`**:text-…` on a list item) tries to recolour the SVG
  inherit?: boolean
  className?: string
  style?: CSSProperties
}

// Draws brush shapes as plain filled paths in currentColor. A reveal (draw-in,
// progress, loop) masks each stroke with a fat line along its spine whose dash grows
// from the head to the tail, so the ink appears in the order a brush lays it down.
export function InkLayer({
  inks,
  width,
  height,
  drawIn = false,
  duration = 420,
  delay = 0,
  progress,
  loop = false,
  halo = 0,
  inherit = false,
  className,
  style,
}: InkLayerProps) {
  const id = useId()
  const reduce = useReducedMotion() ?? false
  if (!width || !height) return null
  const controlled = progress !== undefined
  const masked = controlled || (!reduce && (drawIn || loop))
  const shown = controlled ? Math.min(1, Math.max(0, progress)) : 1
  const each =
    inks.length > 1 ? (duration / inks.length) * 1.4 : Math.max(1, duration)
  const gap =
    inks.length > 1 ? (duration - each) / Math.max(1, inks.length - 1) : 0
  // paths always take the SVG's colour, never one a descendant utility gives them
  const outline = halo
    ? {
        strokeWidth: halo * 2,
        strokeLinejoin: 'round' as const,
        paintOrder: 'stroke',
        style: { stroke: 'var(--bg)', color: 'inherit' },
      }
    : { style: { color: 'inherit' } }
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn(
        'pointer-events-none block overflow-visible',
        loop && reduce && 'sumi-pulse',
        className,
      )}
      style={{ width, height, ...(inherit && { color: 'inherit' }), ...style }}
    >
      {inks.map((ink, i) => {
        if (!masked)
          return <path key={i} d={ink.d} fill="currentColor" {...outline} />
        if (shown <= 0) return null
        const maskId = `${id}-${i}`
        const pad = Math.ceil(ink.reach)
        return (
          <g key={i}>
            <mask
              id={maskId}
              maskUnits="userSpaceOnUse"
              x={-pad}
              y={-pad}
              width={width + pad * 2}
              height={height + pad * 2}
            >
              <path
                d={ink.spine}
                pathLength={1}
                fill="none"
                stroke="#fff"
                strokeWidth={ink.reach}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1 1"
                className={
                  controlled ? undefined : loop ? 'sumi-loop' : 'sumi-draw'
                }
                style={
                  controlled
                    ? { strokeDashoffset: 1 - shown }
                    : loop
                      ? { animationDelay: `${delay + gap * i}ms` }
                      : {
                          animationDuration: `${each}ms`,
                          animationDelay: `${delay + gap * i}ms`,
                        }
                }
              />
            </mask>
            <path
              d={ink.d}
              fill="currentColor"
              mask={`url(#${maskId})`}
              {...outline}
            />
          </g>
        )
      })}
    </svg>
  )
}
