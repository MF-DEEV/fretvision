// A song's fingerprint for the library: where on the neck it is played and how often,
// read straight from the alphaTex text so the list never loads alphaTab.

export type SongShape = {
  bars: number
  meter: [number, number] | null // the first \ts
  notes: number // every fretted or open note
  maxFret: number
  // [string 1-6 (1 = high e), fret, how many times]
  positions: [number, number, number][]
}

const NOTE = /(?<![\w.:])(\d{1,2})\.([1-6])(?![\d])/g

export function songShape(text: string): SongShape | null {
  // the metadata block ends with a line holding a single dot
  const header = /^\s*\.\s*$/m.exec(text)
  const meter = /\\ts\s+(\d+)\s+(\d+)/.exec(text)
  let body = header ? text.slice(header.index + header[0].length) : text
  body = body
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\{[^}]*\}/g, ' ') // effects and tuplets: {tu 3}, {h}, {tabs}
    .replace(/"[^"]*"/g, ' ') // names of tracks and sections
    .replace(/\\[a-zA-Z]+(?:\s+[a-gA-G][#b]?\d)+/g, ' ') // \tuning e5 b4 ...
    .replace(/\\[a-zA-Z]+(?:\s+\d+(?![\d.]))*/g, ' ') // \ts 3 4, \tempo 90, \track
  const counts = new Map<string, number>()
  let notes = 0
  let maxFret = 0
  let bars = 0
  for (const bar of body.split('|')) {
    let any = /(?:^|\s)r(?:\.\d+)?(?=\s|$)/.test(bar)
    for (const m of bar.matchAll(NOTE)) {
      const fret = Number(m[1])
      const string = Number(m[2])
      if (fret > 24) continue
      any = true
      notes++
      maxFret = Math.max(maxFret, fret)
      const key = `${string}:${fret}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    if (any) bars++
  }
  if (!notes) return null
  const positions = [...counts].map(([key, count]) => {
    const [string, fret] = key.split(':').map(Number)
    return [string, fret, count] as [number, number, number]
  })
  positions.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  return {
    bars,
    meter: meter ? [Number(meter[1]), Number(meter[2])] : null,
    notes,
    maxFret,
    positions,
  }
}

const isInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v)

// the shape arrives over JSON; anything odd is dropped rather than drawn
export function parseShape(v: unknown): SongShape | null {
  if (!v || typeof v !== 'object') return null
  const s = v as Partial<SongShape>
  const meterOk =
    s.meter === null ||
    (Array.isArray(s.meter) && s.meter.length === 2 && s.meter.every(isInt))
  const positionsOk =
    Array.isArray(s.positions) &&
    s.positions.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 3 &&
        p.every(isInt) &&
        p[0] >= 1 &&
        p[0] <= 6 &&
        p[1] >= 0 &&
        p[1] <= 24 &&
        p[2] > 0,
    )
  if (
    !isInt(s.bars) ||
    !isInt(s.notes) ||
    !isInt(s.maxFret) ||
    !meterOk ||
    !positionsOk
  )
    return null
  return s as SongShape
}

// "1 takt", "3 takty", "8 taktów"
export function barCount(n: number): string {
  const tens = n % 100
  const ones = n % 10
  if (n === 1) return '1 takt'
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return `${n} takty`
  return `${n} taktów`
}

export const shownFrets = (shape: SongShape) =>
  Math.min(19, Math.max(12, shape.maxFret + 1))

// "progi 0–12": the lowest and highest fret the song uses
export function fretRange(shape: SongShape): string {
  const frets = shape.positions.map((p) => p[1])
  const lo = Math.min(...frets)
  return lo === shape.maxFret ? `próg ${lo}` : `progi ${lo}–${shape.maxFret}`
}
