// Where things are on the rendered tab, as plain numbers (pixels of the tab surface):
// bars to click, the cursor for a song time, loop highlights and the scroll position.
import { beatAt, type Song } from '../../song/score'

export type Box = { x: number; y: number; w: number; h: number }

export type TabSystem = {
  y: number // band of the whole system, for clicks and highlights
  h: number
  staffY: number // the six lines, for the cursor
  staffH: number
  firstBar: number
  lastBar: number
}

export type TabBar = { bar: number; system: number; x: number; w: number }

export type TabLayout = {
  width: number
  height: number
  systems: TabSystem[]
  bars: TabBar[] // index = bar - 1
  beats: { x: number; bar: number }[] // index = song beat index
}

export type CursorSpot = { x: number; y: number; h: number; system: number }

// The bar under a point; a click a little above or below a system still counts for it
export function barAtPoint(
  layout: TabLayout,
  x: number,
  y: number,
): number | null {
  const { systems } = layout
  if (!systems.length) return null
  let s = 0
  for (let i = 1; i < systems.length; i++) {
    const prevEnd = systems[i - 1].y + systems[i - 1].h
    const mid = (prevEnd + systems[i].y) / 2
    if (y >= mid) s = i
  }
  const sys = systems[s]
  if (y < sys.y - 40 || y > sys.y + sys.h + 40) return null
  const bars = layout.bars.filter((b) => b.system === s)
  if (!bars.length) return null
  if (x < bars[0].x) return bars[0].bar
  for (const b of bars) if (x < b.x + b.w) return b.bar
  return bars.at(-1)!.bar
}

// Cursor for song time t: glides from one beat's notes to the next beat's, and to the
// end of the bar when the next beat starts a new line
export function cursorAt(
  layout: TabLayout,
  song: Song,
  t: number,
  holding: number | null = null,
): CursorSpot | null {
  const n = Math.min(song.beats.length, layout.beats.length)
  if (!n) return null
  let i = holding ?? beatAt(song, t)
  if (i < 0) i = t < (song.beats[0]?.startMs ?? 0) ? 0 : n - 1
  i = Math.min(n - 1, i)
  const b = song.beats[i]
  const here = layout.beats[i]
  const bar = layout.bars[here.bar - 1]
  if (!bar) return null
  const sys = layout.systems[bar.system]
  const p =
    holding !== null || b.durationMs <= 0
      ? 0
      : Math.min(1, Math.max(0, (t - b.startMs) / b.durationMs))
  const next = layout.beats[i + 1]
  const nextBar = next ? layout.bars[next.bar - 1] : undefined
  const to = next && nextBar?.system === bar.system ? next.x : bar.x + bar.w - 2
  return {
    x: here.x + (to - here.x) * p,
    y: sys.staffY,
    h: sys.staffH,
    system: bar.system,
  }
}

// One highlight box per system the bar range touches
export function loopRects(
  layout: TabLayout,
  first: number,
  last: number,
): Box[] {
  const lo = Math.min(first, last)
  const hi = Math.max(first, last)
  const out: Box[] = []
  layout.systems.forEach((sys, s) => {
    const bars = layout.bars.filter(
      (b) => b.system === s && b.bar >= lo && b.bar <= hi,
    )
    if (!bars.length) return
    const x = bars[0].x
    const end = bars.at(-1)!
    out.push({ x, y: sys.y, w: end.x + end.w - x, h: sys.h })
  })
  return out
}

// Page layout: keep the playing system at the top, the next ones below it
export function scrollTopFor(
  layout: TabLayout,
  system: number,
  pad = 4,
): number {
  const sys = layout.systems[system]
  return sys ? Math.max(0, sys.y - pad) : 0
}

// One long line: jump on when the cursor nears the right edge (or left the view)
export function scrollLeftFor(
  x: number,
  current: number,
  viewport: number,
): number {
  if (x >= current + viewport * 0.1 && x <= current + viewport * 0.75)
    return current
  return Math.max(0, x - viewport * 0.2)
}
