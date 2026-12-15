import { describe, expect, it } from 'vitest'
import { pathBounds } from '@/components/sumi/brush'
import { dashedFramePaths } from '../dashedFrame'

const BOXES = [
  { width: 700, height: 60 },
  { width: 376, height: 48 },
  { width: 704, height: 420 },
]

describe('dashed brush frame', () => {
  it('paints the same dabs for the same seed and size', () => {
    for (const box of BOXES)
      expect(dashedFramePaths(box, 'pin-hint')).toEqual(
        dashedFramePaths(box, 'pin-hint'),
      )
  })

  it('paints different dabs for another seed', () => {
    const a = dashedFramePaths(BOXES[0], 'pin-hint').map((ink) => ink.d)
    const b = dashedFramePaths(BOXES[0], 'library-empty').map((ink) => ink.d)
    expect(a).not.toEqual(b)
  })

  it('keeps every dab inside the box', () => {
    for (const box of BOXES)
      for (const ink of dashedFramePaths(box, 'frame')) {
        const { x0, y0, x1, y1 } = pathBounds(ink.d)
        expect(x0).toBeGreaterThanOrEqual(0)
        expect(y0).toBeGreaterThanOrEqual(0)
        expect(x1).toBeLessThanOrEqual(box.width)
        expect(y1).toBeLessThanOrEqual(box.height)
      }
  })

  it('leaves dry gaps: dabs cover only part of each side', () => {
    const box = BOXES[0]
    const inks = dashedFramePaths(box, 'gaps', { dash: 16, gap: 9 })
    // a perimeter of about 1500 px in dabs of about 16 px with gaps of about 9
    expect(inks.length).toBeGreaterThan(30)
    expect(inks.length).toBeLessThan(90)
  })
})
