import { createContext, useContext } from 'react'
import type { SongEntry } from '../library/songs'

export type SongsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; songs: SongEntry[] }

export type SongsContextValue = {
  state: SongsState
  reload: () => void
  pinned: string[]
  togglePin: (id: string) => void
}

export const SongsContext = createContext<SongsContextValue | null>(null)

export function useSongs(): SongsContextValue {
  const value = useContext(SongsContext)
  if (!value) throw new Error('useSongs needs a SongsProvider')
  return value
}

export const songsOf = (state: SongsState): SongEntry[] =>
  state.status === 'ready' ? state.songs : []
