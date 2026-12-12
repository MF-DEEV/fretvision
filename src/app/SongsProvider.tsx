import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { loadString, saveString } from '../media/storage'
import { parsePinned, parseSongList, togglePinned } from '../library/songs'
import { SongsContext, type SongsState } from './songs-context'

const PINNED_KEY = 'fretvision.pinned'

// Song list from the dev server (songs/public and songs/private) and the pinned ids
export function SongsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SongsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [pinned, setPinned] = useState(() =>
    parsePinned(loadString(PINNED_KEY)),
  )

  useEffect(() => {
    const ctrl = new AbortController()
    fetch('/api/songs', { signal: ctrl.signal })
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)),
      )
      .then((data: unknown) =>
        setState({ status: 'ready', songs: parseSongList(data) }),
      )
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ status: 'error' })
      })
    return () => ctrl.abort()
  }, [attempt])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((a) => a + 1)
  }, [])

  const togglePin = useCallback((id: string) => {
    setPinned((current) => {
      const next = togglePinned(current, id)
      saveString(PINNED_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const value = useMemo(
    () => ({ state, reload, pinned, togglePin }),
    [state, reload, pinned, togglePin],
  )
  return <SongsContext.Provider value={value}>{children}</SongsContext.Provider>
}
