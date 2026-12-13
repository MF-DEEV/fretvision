// Polish and English texts for the interface. `useT()` gives a component the
// dictionary of the current language and re-renders it when the language changes;
// `getT()` is for code outside React (hooks' error messages, callbacks).
//
// The language is the `lang` field of the settings object (localStorage key
// `fretvision.settings`, "pl" or "en"); without it the browser's language decides.
// A script can force English before the app loads:
//   localStorage.setItem('fretvision.settings', JSON.stringify({ v: 1, lang: 'en' }))
import { useSyncExternalStore } from 'react'
import { settingsStore, updateSettings } from '../settings/store'
import { en } from './en'
import { type Lang, resolveLang } from './lang'
import { type Messages, pl } from './pl'

export type { Lang } from './lang'
export type { Messages } from './pl'

export const DICTIONARIES: Record<Lang, Messages> = { pl, en }

const browserLanguage = () =>
  typeof navigator === 'undefined' ? undefined : navigator.language

const chosen = () => settingsStore.get().lang

export const currentLang = (): Lang => resolveLang(chosen(), browserLanguage())

export const getT = (): Messages => DICTIONARIES[currentLang()]

export function useLang(): Lang {
  // only the language field: other settings changing do not re-render the caller
  const lang = useSyncExternalStore(settingsStore.subscribe, chosen, chosen)
  return resolveLang(lang, browserLanguage())
}

export const useT = (): Messages => DICTIONARIES[useLang()]

export const setLang = (lang: Lang) => updateSettings({ lang })

// <html lang> follows the language from the start, for screen readers and hyphenation
export function syncHtmlLang(): () => void {
  const apply = () => {
    document.documentElement.lang = currentLang()
  }
  apply()
  return settingsStore.subscribe(apply)
}
