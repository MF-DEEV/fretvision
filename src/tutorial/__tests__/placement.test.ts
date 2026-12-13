import { describe, expect, it } from 'vitest'
import { GAP, MARGIN, padRect, placeCard, unionRect } from '../placement'

const wide = { w: 1440, h: 900 }
const phone = { w: 400, h: 860 }
const card = { w: 360, h: 220 }

describe('tutorial card placement', () => {
  it('goes below a control near the top, centred on it', () => {
    const p = placeCard({ x: 850, y: 8, w: 380, h: 46 }, card, wide)
    expect(p.side).toBe('bottom')
    expect(p.y).toBe(8 + 46 + GAP)
    expect(p.x).toBe(850 + 190 - 180)
  })

  it('goes above a control at the bottom and stays inside the window', () => {
    const p = placeCard({ x: 4, y: 840, w: 200, h: 52 }, card, wide)
    expect(p.side).toBe('top')
    expect(p.y).toBe(840 - GAP - card.h)
    expect(p.x).toBe(MARGIN)
  })

  it('sits beside a tall panel when neither above nor below fits', () => {
    const p = placeCard({ x: 1160, y: 60, w: 270, h: 800 }, card, wide)
    expect(p.side).toBe('left')
    expect(p.x).toBe(1160 - GAP - card.w)
  })

  it('goes inside a highlight that fills the screen', () => {
    const p = placeCard({ x: 0, y: 0, w: 1440, h: 900 }, card, wide)
    expect(p.side).toBe('inside')
    expect(p.y + card.h).toBeLessThanOrEqual(900 - MARGIN)
  })

  it('takes the middle without a highlight', () => {
    const p = placeCard(null, card, wide)
    expect(p.side).toBe('center')
    expect(p.x).toBe((1440 - 360) / 2)
  })

  it('docks on a phone to the edge that hides less of the highlight', () => {
    const top = placeCard({ x: 8, y: 50, w: 230, h: 50 }, card, phone)
    expect(top.side).toBe('dock-bottom')
    expect(top.w).toBe(400 - 2 * MARGIN)
    const bottom = placeCard({ x: 8, y: 700, w: 230, h: 100 }, card, phone)
    expect(bottom.side).toBe('dock-top')
    expect(bottom.y).toBe(MARGIN)
  })

  it('never puts the card above the window when it is taller than the room', () => {
    const p = placeCard(null, { w: 360, h: 2000 }, phone)
    expect(p.y).toBe(MARGIN)
  })
})

describe('highlight boxes', () => {
  it('pads a box and keeps it in the window', () => {
    expect(padRect({ x: 2, y: 10, w: 100, h: 50 }, wide)).toEqual({
      x: 0,
      y: 4,
      w: 108,
      h: 62,
    })
    expect(padRect({ x: 1400, y: 880, w: 40, h: 20 }, wide)).toEqual({
      x: 1394,
      y: 874,
      w: 46,
      h: 26,
    })
  })

  it('joins several boxes', () => {
    expect(unionRect([])).toBeNull()
    expect(
      unionRect([
        { x: 10, y: 800, w: 100, h: 50 },
        { x: 300, y: 820, w: 200, h: 44 },
      ]),
    ).toEqual({ x: 10, y: 800, w: 490, h: 64 })
  })
})
