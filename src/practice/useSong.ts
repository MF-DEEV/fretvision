import { useEffect, useState } from 'react'
import type { model } from '@coderline/alphatab'
import type { Song } from '../song/score'
import { songApiPath } from '../library/songs'

export type SongLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; song: Song; score: model.Score }

// Loads the alphaTex text and parses it with alphaTab (imported lazily, it is big). The
// parsed score is kept too: the tab strip renders that very object.
export function useSong(songId: string | undefined): SongLoad {
  const [loaded, setLoaded] = useState<{ id: string; load: SongLoad } | null>(
    null,
  )

  useEffect(() => {
    if (!songId) return
    let cancelled = false
    Promise.all([
      fetch(songApiPath(songId)).then((r) =>
        r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`)),
      ),
      import('../song/importScore'),
    ])
      .then(([text, m]) => {
        if (!cancelled)
          setLoaded({
            id: songId,
            load: { status: 'ready', ...m.loadAlphaTex(text) },
          })
      })
      .catch(() => {
        if (!cancelled) setLoaded({ id: songId, load: { status: 'error' } })
      })
    return () => {
      cancelled = true
    }
  }, [songId])

  if (!songId) return { status: 'error' }
  return loaded?.id === songId ? loaded.load : { status: 'loading' }
}
