import { loadString, saveString } from '../media/storage'
import type { SongEntry } from '../library/songs'

const LAST_SONG_KEY = 'fretvision.lastSong'

export const rememberSong = (id: string) => saveString(LAST_SONG_KEY, id)

// where "Ćwicz" leads: the song practised last, else the first one
export function practiceTarget(songs: SongEntry[]): SongEntry | null {
  const last = loadString(LAST_SONG_KEY)
  return songs.find((s) => s.id === last) ?? songs[0] ?? null
}

// the song practised last, only if it is still in the library (no fallback)
export function lastSong(songs: SongEntry[]): SongEntry | null {
  const last = loadString(LAST_SONG_KEY)
  return songs.find((s) => s.id === last) ?? null
}
