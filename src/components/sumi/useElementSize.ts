import { type RefObject, useLayoutEffect, useState } from 'react'

export type Size = { width: number; height: number }

const ZERO: Size = { width: 0, height: 0 }

// One ResizeObserver for every brush decoration. Its reports are collected and handed
// out once per animation frame, rounded to whole pixels, so a resize drag or a sidebar
// collapse re-paints each shape at most once a frame.
const listeners = new Map<Element, (size: Size) => void>()
let observer: ResizeObserver | null = null
let pending = new Map<Element, Size>()
let frame = 0

function flush() {
  frame = 0
  const batch = pending
  pending = new Map()
  batch.forEach((size, element) => listeners.get(element)?.(size))
}

function observe(element: Element, listener: (size: Size) => void) {
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      const box = entry.borderBoxSize?.[0]
      pending.set(entry.target, {
        width: Math.round(box ? box.inlineSize : entry.contentRect.width),
        height: Math.round(box ? box.blockSize : entry.contentRect.height),
      })
    }
    if (!frame) frame = requestAnimationFrame(flush)
  })
  listeners.set(element, listener)
  observer.observe(element)
  return () => {
    listeners.delete(element)
    pending.delete(element)
    observer?.unobserve(element)
  }
}

// layout size, not the visual one: a pressed button scaled to 0.97 keeps its shape
function measure(element: HTMLElement): Size {
  return {
    width: Math.round(element.offsetWidth),
    height: Math.round(element.offsetHeight),
  }
}

// The element's size in whole CSS pixels. The first measure happens before paint, so
// a decoration never shows up a frame late; later changes arrive once per frame.
export function useElementSize(ref: RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState<Size>(ZERO)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const update = (next: Size) =>
      setSize((current) =>
        current.width === next.width && current.height === next.height
          ? current
          : next,
      )
    update(measure(element))
    if (typeof ResizeObserver === 'undefined') return
    return observe(element, update)
  }, [ref])
  return size
}
