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
import { BrushRule } from '@/components/sumi/BrushRule'
import { Kbd } from '@/components/ui/kbd'
import { useT } from '../i18n'
import { SongFingerprint } from '../library/SongFingerprint'
import { practicePath, type SongEntry, splitPinned } from '../library/songs'
import { EmptyNeck } from './EmptyNeck'
import { PaletteContext } from './palette-context'
import { songsOf, useSongs } from './songs-context'

const HEADING = '**:[[cmdk-group-heading]]:label-mono'

// ⌘K / Ctrl+K anywhere: find a song and open it for practice
export function SongPalette({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { state, pinned } = useSongs()
  const navigate = useNavigate()
  const t = useT()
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
      className="gap-4"
    >
      <span className="hidden w-16 shrink-0 opacity-70 group-data-[selected=true]/command-item:opacity-100 sm:block [&_[data-slot=song-fingerprint]]:h-auto! [&_[data-slot=song-fingerprint]]:w-full!">
        {song.shape && (
          <SongFingerprint shape={song.shape} className="w-full" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-foreground">{song.name}</span>
        {song.artist && (
          <span className="truncate text-xs text-muted-foreground">
            {song.artist}
          </span>
        )}
      </span>
      {isPinned && (
        <Pin
          size={16}
          className="text-subtle"
          aria-label={t.palette.pinnedMark}
        />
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
        title={t.palette.title}
        description={t.palette.description}
      >
        <Command loop>
          <CommandInput placeholder={t.palette.placeholder} />
          <CommandList className="max-h-80 p-1">
            <CommandEmpty className="flex flex-col items-center gap-4 px-4 py-8 text-muted-foreground">
              {state.status !== 'loading' && (
                <EmptyNeck variant="search" className="w-32" />
              )}
              {state.status === 'loading' ? t.palette.loading : t.palette.empty}
            </CommandEmpty>
            {groups.pinned.length > 0 && (
              <CommandGroup heading={t.palette.pinned} className={HEADING}>
                {groups.pinned.map((s) => item(s, true))}
              </CommandGroup>
            )}
            {groups.rest.length > 0 && (
              <CommandGroup heading={t.palette.all} className={HEADING}>
                {groups.rest.map((s) => item(s, false))}
              </CommandGroup>
            )}
          </CommandList>
          <footer className="relative flex items-center gap-4 px-4 py-3 text-xs text-subtle">
            <BrushRule
              seed="palette-footer"
              weight={1.5}
              className="inset-x-3 top-0 text-line"
            />
            <span className="flex items-center gap-1.5">
              <Kbd className="font-mono">↑</Kbd>
              <Kbd className="font-mono">↓</Kbd>
              {t.palette.move}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd className="font-mono">↵</Kbd>
              {t.palette.open}
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <Kbd className="font-mono">esc</Kbd>
              {t.palette.close}
            </span>
          </footer>
        </Command>
      </CommandDialog>
    </PaletteContext.Provider>
  )
}
