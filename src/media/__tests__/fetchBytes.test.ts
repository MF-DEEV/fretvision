import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchBytes, fraction } from '../fetchBytes'

function serve(chunks: number[][], headers: Record<string, string> = {}) {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) c.enqueue(new Uint8Array(ch))
      c.close()
    },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status: 200, headers })),
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchBytes', () => {
  it('joins the chunks and reports progress up to the total', async () => {
    serve([[1, 2], [3], [4, 5, 6]], { 'Content-Length': '6' })
    const seen: [number, number | null][] = []
    const bytes = await fetchBytes('/m', (l, t) => seen.push([l, t]), 0)
    expect([...bytes]).toEqual([1, 2, 3, 4, 5, 6])
    expect(seen[0]).toEqual([0, 6])
    expect(seen.at(-1)).toEqual([6, 6])
    expect(seen.map((s) => s[0])).toEqual(
      [...seen.map((s) => s[0])].sort((a, b) => a - b),
    )
  })

  it('ends with the byte count when the size is unknown', async () => {
    serve([[1], [2, 3]])
    const seen: [number, number | null][] = []
    await fetchBytes('/m', (l, t) => seen.push([l, t]), 0)
    expect(seen[0]).toEqual([0, null])
    expect(seen.at(-1)).toEqual([3, 3])
  })

  it('rejects a missing file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('no', { status: 404 })),
    )
    await expect(fetchBytes('/nope', () => {})).rejects.toThrow('404')
  })
})

describe('fraction', () => {
  it('clamps to 0..1 and stays null without a total', () => {
    expect(fraction(5, 10)).toBe(0.5)
    expect(fraction(12, 10)).toBe(1)
    expect(fraction(5, null)).toBeNull()
  })
})
