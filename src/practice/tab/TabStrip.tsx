import { memo, useEffect, useRef, useState } from 'react'
import type { model } from '@coderline/alphatab'
import { ShimmeringText } from '@animate-ui/react/primitives/texts/shimmering'
import { cn } from '@/lib/utils'
import { useT } from '../../i18n'
import type { LoopRange, PracticeClock } from '../../song/clock'
import type { Song } from '../../song/score'
import { BrushRule } from '@/components/sumi/BrushRule'
import { Wash } from '../ink'
import { useMediaQuery } from '../useMediaQuery'
import type { TabMode, TabView } from './alphaTabView'
import {
  barAtPoint,
  type Box,
  cursorAt,
  loopRects,
  scrollLeftFor,
  scrollTopFor,
  type TabLayout,
} from './tabLayout'

const WIDE = '(min-width: 768px)'
const DRAG_PX = 10 // a press that moves less than this is a click

type Drag = { start: number; current: number; x0: number; moved: boolean }

function useTabMode(): TabMode {
  return useMediaQuery(WIDE) ? 'page' : 'horizontal'
}

const reduced = () =>
  typeof matchMedia === 'function' &&
  matchMedia('(prefers-reduced-motion: reduce)').matches

// A wash of grey ink over bars: the loop range, the bar under the pointer. Painted for
// each box's own size (one box per line of tab the range touches).
function Washes({
  boxes,
  seed,
  className,
}: {
  boxes: Box[]
  seed: string
  className: string
}) {
  return boxes.map((b, i) => (
    <Wash
      key={i}
      box={b}
      seed={`${seed}:${i}`}
      className={cn('pointer-events-none', className)}
    />
  ))
}

// The song's tab drawn by alphaTab, with our own cursor on top of it. The cursor reads
// the practice clock every frame (no React render), clicks seek and drags set a loop.
export const TabStrip = memo(function TabStrip({
  song,
  score,
  clock,
  loop,
  onSeekBar,
  onLoop,
}: {
  song: Song
  score: model.Score
  clock: PracticeClock
  loop: LoopRange | null
  onSeekBar: (bar: number) => void
  onLoop: (range: LoopRange) => void
}) {
  const t = useT()
  const mode = useTabMode()
  const scrollRef = useRef<HTMLDivElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<TabView | null>(null)
  const layoutRef = useRef<TabLayout | null>(null)
  const modeRef = useRef(mode)
  const [layout, setLayout] = useState<TabLayout | null>(null)
  const [failed, setFailed] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [hover, setHover] = useState<number | null>(null)

  // alphaTab lives in its own chunk, loaded with the first tab
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    import('./alphaTabView')
      .then(({ createTabView }) => {
        if (cancelled) return
        viewRef.current = createTabView(host, score, modeRef.current, (l) => {
          layoutRef.current = l
          setLayout(l)
        })
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      viewRef.current?.destroy()
      viewRef.current = null
      layoutRef.current = null
      host.replaceChildren()
    }
  }, [score])

  useEffect(() => {
    modeRef.current = mode
    viewRef.current?.setMode(mode)
  }, [mode])

  // cursor and auto-scroll, every frame straight from the clock
  useEffect(() => {
    let raf = 0
    let lastX = NaN
    let lastY = NaN
    let lastH = NaN
    let lastSystem = -1
    let lastLayout: TabLayout | null = null
    let lastBeat = -1
    let wantLeft = -1
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const el = cursorRef.current
      const scroller = scrollRef.current
      const l = layoutRef.current
      if (!el || !scroller || !l) return
      clock.advance(now)
      const spot = cursorAt(l, song, clock.time, clock.holding)
      if (!spot) return
      if (spot.x !== lastX || spot.y !== lastY) {
        el.style.transform = `translate3d(${spot.x}px, ${spot.y - 6}px, 0)`
        lastX = spot.x
        lastY = spot.y
      }
      if (spot.h !== lastH) {
        el.style.height = `${spot.h + 12}px`
        lastH = spot.h
      }
      const beat = clock.currentBeat()
      if (beat !== lastBeat) {
        lastBeat = beat
        el.dataset.beat = String(beat)
        el.dataset.bar = String(song.beats[beat]?.bar ?? 1)
      }
      const behavior = reduced() ? 'auto' : 'smooth'
      if (modeRef.current === 'page') {
        if (spot.system !== lastSystem || l !== lastLayout) {
          lastSystem = spot.system
          lastLayout = l
          const top = scrollTopFor(l, spot.system)
          if (Math.abs(scroller.scrollTop - top) > 2)
            scroller.scrollTo({ top, behavior })
        }
      } else {
        // measured against where a running smooth scroll is going, not where it is,
        // so it is started once instead of again on every frame
        if (wantLeft >= 0 && Math.abs(scroller.scrollLeft - wantLeft) < 2)
          wantLeft = -1
        const base = wantLeft >= 0 ? wantLeft : scroller.scrollLeft
        const left = Math.min(
          scroller.scrollWidth - scroller.clientWidth,
          scrollLeftFor(spot.x, base, scroller.clientWidth),
        )
        if (Math.abs(left - base) > 1) {
          wantLeft = left
          scroller.scrollTo({ left, behavior })
        }
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [clock, song])

  const pointBar = (e: React.PointerEvent) => {
    const l = layoutRef.current
    const r = surfaceRef.current?.getBoundingClientRect()
    if (!l || !r) return null
    return barAtPoint(l, e.clientX - r.left, e.clientY - r.top)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const bar = pointBar(e)
    if (bar === null) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ start: bar, current: bar, x0: e.clientX, moved: false })
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const bar = pointBar(e)
    if (!drag) {
      if (e.pointerType === 'mouse') setHover(bar)
      return
    }
    const current = bar ?? drag.current
    const moved =
      drag.moved ||
      current !== drag.start ||
      Math.abs(e.clientX - drag.x0) > DRAG_PX
    if (current !== drag.current || moved !== drag.moved)
      setDrag({ ...drag, current, moved })
  }

  const onPointerUp = () => {
    if (!drag) return
    if (drag.moved)
      onLoop({
        first: Math.min(drag.start, drag.current),
        last: Math.max(drag.start, drag.current),
      })
    else onSeekBar(drag.start)
    setDrag(null)
  }

  const selecting = drag?.moved ? drag : null
  const shown = selecting
    ? { first: selecting.start, last: selecting.current }
    : loop
  const loopBoxes =
    layout && shown ? loopRects(layout, shown.first, shown.last) : []
  const hoverBoxes =
    layout && hover !== null && !drag ? loopRects(layout, hover, hover) : []

  return (
    <div
      ref={scrollRef}
      data-testid="tab-scroll"
      className={cn(
        'relative size-full overscroll-contain',
        mode === 'page'
          ? 'overflow-x-hidden overflow-y-auto'
          : 'overflow-x-auto overflow-y-hidden',
      )}
    >
      <div
        ref={surfaceRef}
        className="relative min-h-full"
        style={
          layout && mode === 'horizontal' ? { width: layout.width } : undefined
        }
      >
        <Washes
          boxes={hoverBoxes}
          seed={`hover:${hover}`}
          className="text-white/[0.045]"
        />
        <Washes
          boxes={loopBoxes}
          seed={`loop:${shown?.first}`}
          className={cn(
            'transition-colors duration-(--dur-state)',
            selecting ? 'text-white/[0.13]' : 'text-white/[0.1]',
          )}
        />
        <div
          ref={cursorRef}
          data-testid="tab-cursor"
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute top-0 left-0 w-0.5 -translate-x-px text-white will-change-transform',
            'transition-opacity duration-(--dur-state)',
            layout ? 'opacity-100' : 'opacity-0',
          )}
        >
          {/* one upright stroke, head at the top, with a thin dark outline so it
              reads over the tab's lines and digits; painted for the cursor's height
              (which changes only with the layout), never per frame */}
          <BrushRule
            seed="tab-cursor"
            orientation="vertical"
            weight={3}
            halo={1}
            className="text-current"
          />
        </div>
        <div
          ref={hostRef}
          data-testid="tab"
          className="tab-surface relative isolate"
        />
        <div
          role="presentation"
          className={cn(
            'absolute inset-0 z-10 cursor-pointer select-none',
            mode === 'page' ? 'touch-pan-y' : 'touch-pan-x',
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => setHover(null)}
        />
      </div>
      {!layout && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm">
          {failed ? (
            <span className="text-subtle">{t.tab.failed}</span>
          ) : (
            <ShimmeringText
              text={t.tab.drawing}
              color="var(--subtle)"
              shimmeringColor="var(--text)"
            />
          )}
        </div>
      )}
    </div>
  )
})
