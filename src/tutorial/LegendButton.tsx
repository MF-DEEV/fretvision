import { useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useT } from '../i18n'
import { MarksLegend } from './MarksLegend'

// a dot and a ring: "play now" and "next", the two marks people ask about
function MarksGlyph() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 14"
      className="h-3.5 w-6 shrink-0"
      fill="none"
    >
      <circle cx="6" cy="7" r="5" fill="currentColor" />
      <circle cx="18" cy="7" r="4.25" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="18" cy="7" r="1.25" fill="currentColor" />
    </svg>
  )
}

// "Jak czytać znaczki" in the corner of the camera image, always there; the legend
// opens beside it without stopping the song
export function LegendButton({ onTour }: { onTour: () => void }) {
  const t = useT()
  const titleId = useId()
  const [open, setOpen] = useState(false)
  // the legend closes first, then the tour takes the focus
  const tourNext = useRef(false)
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        // the legend opens over the page, which a full-screen stage would hide
        if (o && document.fullscreenElement) void document.exitFullscreen()
        setOpen(o)
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          data-tour="legend-button"
          data-testid="legend-open"
          aria-label={t.legend.title}
          className="pointer-events-auto gap-2 rounded-xl border border-line-strong bg-black/70 px-3 text-foreground hover:bg-black/85 aria-expanded:bg-black/85"
        >
          <MarksGlyph />
          <span className="max-sm:hidden">{t.legend.button}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        collisionPadding={16}
        aria-labelledby={titleId}
        onCloseAutoFocus={(e) => {
          if (!tourNext.current) return
          tourNext.current = false
          e.preventDefault()
          onTour()
        }}
        data-testid="legend"
        className="max-h-[calc(100svh-8rem)] w-[min(23rem,calc(100vw-2rem))] overflow-y-auto"
      >
        <h2 id={titleId} className="m-0 mb-3 label-mono">
          {t.legend.title}
        </h2>
        <MarksLegend compact />
        <div className="-mx-4 mt-3 -mb-4 border-t border-line px-2 py-1">
          <Button
            variant="ghost"
            className="w-full justify-start"
            data-testid="legend-tour"
            onClick={() => {
              tourNext.current = true
              setOpen(false)
            }}
          >
            {t.legend.tour}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
