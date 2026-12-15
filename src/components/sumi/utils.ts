import { isValidElement, type ReactNode } from 'react'
import { framePaths } from './brush'

// The plain text inside React children, for seeding a shape from a label
export function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement(node))
    return textOf((node.props as { children?: ReactNode }).children)
  return ''
}

// A brush frame drawn inside a box as a CSS background image, for elements that
// can't hold children (an <input>). The lines sit `margin` px inside the edge.
export function frameImage(
  width: number,
  height: number,
  seed: string,
  color: string,
  { weight = 1.5, margin = 2.5 }: { weight?: number; margin?: number } = {},
): string {
  if (width < margin * 4 || height < margin * 4) return 'none'
  const d = framePaths({ width, height }, seed, { weight, margin })
    .map((ink) => ink.d)
    .join(' ')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><path fill="${color}" d="${d}"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
