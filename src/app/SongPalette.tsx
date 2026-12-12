import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Pin } from '@/components/animate-ui/icons/hugeicons/pin'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { practicePath, type SongEntry, splitPinned } from '../library/songs'
import { PaletteContext } from './palette-context'
import { songsOf, useSongs } from './songs-context'

// ⌘K / Ctrl+K anywhere: find a song and open it for practice
export function SongPalette({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { state, pinned } = useSongs()
  const navigate = useNavigate()
  const groups = splitPinned(songsOf(state), pinned)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo(() => ({ open, setOpen }), [open])

  const pick = (song: SongEntry) => {
    setOpen(false)
    navigate(practicePath(song.id))
  }

  const item = (song: SongEntry, isPinned: boolean) => (
    <CommandItem
      key={song.id}
      value={song.id}
      keywords={[song.name, song.artist ?? '']}
      onSelect={() => pick(song)}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-foreground">{song.name}</span>
        {song.artist && (
          <span className="truncate text-xs text-muted-foreground">
            {song.artist}
          </span>
        )}
      </span>
      {isPinned && (
        <Pin size={16} className="text-subtle" aria-label="przypięta" />
      )}
      {song.tempo !== null && (
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {song.tempo} BPM
        </span>
      )}
    </CommandItem>
  )

  return (
    <PaletteContext.Provider value={value}>
      {children}
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        className="sm:max-w-lg"
        title="Szukaj piosenki"
        description="Wpisz tytuł albo wykonawcę i wybierz piosenkę do ćwiczenia"
      >
        <Command loop>
          <CommandInput placeholder="Tytuł albo wykonawca…" />
          <CommandList className="max-h-80 p-1">
            <CommandEmpty className="px-4 py-8 text-muted-foreground">
              {state.status === 'loading'
                ? 'Wczytuję piosenki…'
                : 'Nic tu nie pasuje. Spróbuj samego tytułu albo wykonawcy.'}
            </CommandEmpty>
            {groups.pinned.length > 0 && (
              <CommandGroup heading="Przypięte">
                {groups.pinned.map((s) => item(s, true))}
              </CommandGroup>
            )}
            {groups.rest.length > 0 && (
              <CommandGroup heading="Wszystkie">
                {groups.rest.map((s) => item(s, false))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </PaletteContext.Provider>
  )
}
