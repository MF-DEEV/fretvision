import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BrushCheck, BrushCross } from '../BrushMarks'
import { Enso } from '../Enso'
import { InkStone } from '../InkStone'

// useReducedMotion stands in for the OS setting
const motion = vi.hoisted(() => ({ reduced: false }))
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: () => motion.reduced,
}))

beforeEach(() => {
  motion.reduced = false
})

describe('draw-ins', () => {
  it('paint in through a mask when motion is fine', () => {
    for (const html of [
      renderToStaticMarkup(<Enso size={48} drawIn />),
      renderToStaticMarkup(<BrushCheck size={24} drawIn />),
      renderToStaticMarkup(<BrushCross size={24} drawIn />),
    ]) {
      expect(html).toContain('<mask')
      expect(html).toContain('sumi-draw')
    }
    // a cross paints its two strokes one after the other
    const cross = renderToStaticMarkup(<BrushCross size={24} drawIn />)
    expect(cross.match(/<mask/g)).toHaveLength(2)
  })

  it('are fully drawn, without a mask, with reduced motion', () => {
    motion.reduced = true
    for (const html of [
      renderToStaticMarkup(<Enso size={48} drawIn />),
      renderToStaticMarkup(<BrushCheck size={24} drawIn />),
      renderToStaticMarkup(<BrushCross size={24} drawIn />),
    ]) {
      expect(html).not.toContain('<mask')
      expect(html).not.toContain('sumi-draw')
      expect(html).toMatch(/<path d="M[^"]+" fill="currentColor"/)
    }
  })

  it('a static shape has no mask at all', () => {
    const html = renderToStaticMarkup(<Enso size={48} />)
    expect(html).not.toContain('<mask')
    expect(renderToStaticMarkup(<InkStone size={12} />)).not.toContain('<mask')
  })
})

describe('loaders', () => {
  it('loop while motion is fine', () => {
    const html = renderToStaticMarkup(<Enso size={24} loading />)
    expect(html).toContain('sumi-loop')
    expect(html).not.toContain('sumi-pulse')
  })

  it('rest as a whole ensō that only pulses with reduced motion', () => {
    motion.reduced = true
    const html = renderToStaticMarkup(<Enso size={24} loading />)
    expect(html).toContain('sumi-pulse')
    expect(html).not.toContain('sumi-loop')
    expect(html).not.toContain('<mask')
  })
})

describe('progress', () => {
  it('shows that much of the stroke, also with reduced motion', () => {
    for (const reduced of [false, true]) {
      motion.reduced = reduced
      const html = renderToStaticMarkup(<Enso size={40} progress={0.25} />)
      expect(html).toContain('<mask')
      expect(html).toContain('stroke-dashoffset:0.75')
    }
  })

  it('draws nothing at 0 and everything at 1, clamped', () => {
    expect(renderToStaticMarkup(<Enso size={40} progress={0} />)).not.toContain(
      '<path',
    )
    expect(
      renderToStaticMarkup(<Enso size={40} progress={-1} />),
    ).not.toContain('<path')
    expect(renderToStaticMarkup(<Enso size={40} progress={2} />)).toContain(
      'stroke-dashoffset:0',
    )
  })
})

describe('decorations', () => {
  it('are hidden from assistive tech and the pointer', () => {
    const html = renderToStaticMarkup(<InkStone size={12} halo={2} />)
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('pointer-events-none')
    expect(html).toContain('paint-order="stroke"')
  })

  it('keep the colour of their element, whatever a descendant utility sets', () => {
    // a list item's `**:text-…` must not turn a faint wash into opaque ink
    const html = renderToStaticMarkup(<Enso size={24} />)
    expect(html).toMatch(/<path [^>]*style="color:inherit"/)
  })
})
