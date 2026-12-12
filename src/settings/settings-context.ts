import { createContext, useContext } from 'react'

// Opens the settings sheet of the library screens (sidebar, phone headers)
export const SettingsOpenContext = createContext<(() => void) | null>(null)

export const useOpenSettings = () => useContext(SettingsOpenContext)
