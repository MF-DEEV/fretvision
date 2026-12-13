// Where the tutorial card goes next to the highlighted part of the screen (pure, tested)

export type Rect = { x: number; y: number; w: number; h: number }
export type Size = { w: number; h: number }
export type Side =
  | 'bottom'
  | 'top'
  | 'right'
  | 'left'
  | 'inside'
  | 'center'
  | 'dock-top'
  | 'dock-bottom'
export type Placement = { x: number; y: number; w: number; side: Side }

export const MARGIN = 16 // px from the window edge
export const GAP = 12 // px between the highlight and the card
export const NARROW = 640 // px: below this the card docks to the top or bottom edge
export const PAD = 6 // px of room around the highlighted element

// lo wins when the range is empty (a card wider than the room)
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))

// the part of the window two boxes share, in px²
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

// The highlight: the element's box with a little room, kept inside the window
export function padRect(r: Rect, view: Size, pad = PAD): Rect {
  const x = Math.max(0, r.x - pad)
  const y = Math.max(0, r.y - pad)
  return {
    x,
    y,
    w: Math.min(view.w, r.x + r.w + pad) - x,
    h: Math.min(view.h, r.y + r.h + pad) - y,
  }
}

// One box around several (a group of controls highlighted together)
export function unionRect(rects: readonly Rect[]): Rect | null {
  if (!rects.length) return null
  const x = Math.min(...rects.map((r) => r.x))
  const y = Math.min(...rects.map((r) => r.y))
  const r = Math.max(...rects.map((r) => r.x + r.w))
  const b = Math.max(...rects.map((r) => r.y + r.h))
  return { x, y, w: r - x, h: b - y }
}

// Narrow windows: the card spans the width and sits on the edge that hides less of
// the highlight. Wide ones: below, above, right or left of it, centred on it where it
// fits, else inside a big highlight at its bottom left; no highlight: the centre.
export function placeCard(
  target: Rect | null,
  card: Size,
  view: Size,
): Placement {
  if (view.w < NARROW) {
    const w = Math.max(0, view.w - 2 * MARGIN)
    const bottom = { x: MARGIN, y: view.h - MARGIN - card.h, w, h: card.h }
    const top = { x: MARGIN, y: MARGIN, w, h: card.h }
    if (target && overlap(top, target) < overlap(bottom, target))
      return { x: top.x, y: top.y, w, side: 'dock-top' }
    return {
      x: bottom.x,
      y: Math.max(MARGIN, bottom.y),
      w,
      side: 'dock-bottom',
    }
  }
  const w = Math.min(card.w, view.w - 2 * MARGIN)
  const maxX = view.w - MARGIN - w
  const maxY = view.h - MARGIN - card.h
  if (!target)
    return {
      x: clamp((view.w - w) / 2, MARGIN, maxX),
      y: clamp((view.h - card.h) / 2, MARGIN, maxY),
      w,
      side: 'center',
    }
  const cx = clamp(target.x + target.w / 2 - w / 2, MARGIN, maxX)
  const cy = clamp(target.y + target.h / 2 - card.h / 2, MARGIN, maxY)
  const below = target.y + target.h + GAP
  if (below + card.h <= view.h - MARGIN)
    return { x: cx, y: below, w, side: 'bottom' }
  const above = target.y - GAP - card.h
  if (above >= MARGIN) return { x: cx, y: above, w, side: 'top' }
  const right = target.x + target.w + GAP
  if (right + w <= view.w - MARGIN) return { x: right, y: cy, w, side: 'right' }
  const left = target.x - GAP - w
  if (left >= MARGIN) return { x: left, y: cy, w, side: 'left' }
  return {
    x: clamp(target.x + MARGIN, MARGIN, maxX),
    y: clamp(target.y + target.h - MARGIN - card.h, MARGIN, maxY),
    w,
    side: 'inside',
  }
}
