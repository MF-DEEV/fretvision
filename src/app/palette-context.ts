import { createContext, useContext } from 'react'

export type PaletteContextValue = {
  open: boolean
  setOpen: (open: boolean) => void
}

export const PaletteContext = createContext<PaletteContextValue | null>(null)

export function usePalette(): PaletteContextValue {
  const value = useContext(PaletteContext)
  if (!value) throw new Error('usePalette needs a SongPalette provider')
  return value
}
