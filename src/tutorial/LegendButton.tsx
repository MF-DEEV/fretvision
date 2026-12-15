import { useId, useRef, useState } from 'react'
import { BrushRule } from '@/components/sumi/BrushRule'
import { Enso } from '@/components/sumi/Enso'
import { InkStone } from '@/components/sumi/InkStone'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useT } from '../i18n'
import { MarksLegend } from './MarksLegend'

// a stone and an ensō: "play now" and "next", the two marks people ask about
function MarksGlyph() {
  return (
    <span aria-hidden="true" className="flex h-3.5 shrink-0 items-center gap-1">
      <InkStone size={13} seed="legend-glyph" />
      <span className="relative grid size-3.5 place-items-center">
        <Enso size={14} seed="legend-glyph" weight={1.5} />
        <InkStone
          size={4}
          seed="legend-glyph:dot"
          className="absolute inset-0 m-auto"
        />
      </span>
    </span>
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
          // a label of dark ink on the picture, like the stage notices
          className="pointer-events-auto gap-2 px-3.5 text-foreground [&>[data-slot=ink-swatch]]:text-black/75 hover:[&>[data-slot=ink-swatch]]:text-black/90 aria-expanded:[&>[data-slot=ink-swatch]]:text-black/90"
        >
          <InkSwatch
            seed="legend-chip"
            variant="wash"
            overflowX={2}
            overflowY={0}
          />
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
        <div className="relative -mx-4 mt-3 -mb-4 px-2 py-1">
          <BrushRule
            seed="legend-footer"
            weight={1.5}
            className="inset-x-4 top-0"
          />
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
