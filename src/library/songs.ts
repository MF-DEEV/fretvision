// Song list helpers shared by the library, the palette and the practice screen
import { parseShape, type SongShape } from './songShape'

// what GET /api/songs returns (name, artist and tempo are newer, so optional)
export type SongRef = {
  id: string
  title: string
  name?: string
  artist?: string | null
  tempo?: number | null
  shape?: unknown
}

export type SongEntry = {
  id: string
  name: string
  artist: string | null
  tempo: number | null
  shape?: SongShape // the neck fingerprint drawn in the library
}

const SEPARATOR = ' · '

export function toEntry(ref: SongRef): SongEntry {
  const shape = parseShape(ref.shape)
  if (ref.name !== undefined) {
    return {
      id: ref.id,
      name: ref.name,
      artist: ref.artist ?? null,
      tempo: ref.tempo ?? null,
      ...(shape && { shape }),
    }
  }
  // older API: "Title · Artist" in one string
  const cut = ref.title.lastIndexOf(SEPARATOR)
  return {
    id: ref.id,
    name: cut > 0 ? ref.title.slice(0, cut) : ref.title,
    artist: cut > 0 ? ref.title.slice(cut + SEPARATOR.length) : null,
    tempo: ref.tempo ?? null,
  }
}

export function parseSongList(data: unknown): SongEntry[] {
  if (!Array.isArray(data)) return []
  return data
    .filter(
      (r): r is SongRef =>
        !!r &&
        typeof r === 'object' &&
        typeof (r as SongRef).id === 'string' &&
        typeof (r as SongRef).title === 'string',
    )
    .map(toEntry)
}

// ids look like "private/the-day-that-never-comes": one URL segment when encoded
export const practicePath = (id: string) =>
  `/practice/${encodeURIComponent(id)}`

export const songApiPath = (id: string) =>
  `/api/songs/${id.split('/').map(encodeURIComponent).join('/')}`

// view-transition-name must be a CSS identifier
export const sharedTitleName = (id: string) =>
  `song-title-${id.replace(/[^a-zA-Z0-9_-]/g, '-')}`

export function parsePinned(raw: string | null): string[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value)
      ? [...new Set(value.filter((v): v is string => typeof v === 'string'))]
      : []
  } catch {
    return []
  }
}

export function togglePinned(pinned: string[], id: string): string[] {
  return pinned.includes(id) ? pinned.filter((p) => p !== id) : [...pinned, id]
}

// pinned songs keep the library order, so pinning never reshuffles the group
export function splitPinned(songs: SongEntry[], pinned: string[]) {
  const set = new Set(pinned)
  return {
    pinned: songs.filter((s) => set.has(s.id)),
    rest: songs.filter((s) => !set.has(s.id)),
  }
}

// "1 piosenka", "2 piosenki", "5 piosenek"
export function songCount(n: number): string {
  const tens = n % 100
  const ones = n % 10
  if (n === 1) return '1 piosenka'
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return `${n} piosenki`
  return `${n} piosenek`
}

export const songLabel = (s: Pick<SongEntry, 'name' | 'artist'>) =>
  s.artist ? `${s.name}${SEPARATOR}${s.artist}` : s.name
