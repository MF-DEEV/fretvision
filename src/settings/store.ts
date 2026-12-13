// App settings kept on this device: one small versioned JSON object, read once and
// shared by every screen through a tiny external store
import { useSyncExternalStore } from 'react'
import { STANDARD, type Tuning } from '../audio/tuning'
import { isLang, type Lang } from '../i18n/lang'
import { loadString, saveString } from '../media/storage'
import {
  parseTuning,
  serializeTuning,
  TUNING_KEY,
} from '../practice/tuningSetting'

export type Store<T> = {
  get: () => T
  set: (next: T | ((current: T) => T)) => void
  subscribe: (fn: () => void) => () => void
}

export function createStore<T>(load: () => T, save: (value: T) => void) {
  let value: { v: T } | null = null
  const subs = new Set<() => void>()
  const store: Store<T> = {
    get: () => (value ??= { v: load() }).v,
    set(next) {
      const v =
        typeof next === 'function' ? (next as (c: T) => T)(store.get()) : next
      if (value && Object.is(value.v, v)) return
      value = { v }
      save(v)
      subs.forEach((fn) => fn())
    },
    subscribe(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
  }
  return store
}

export const useStore = <T>(store: Store<T>): T =>
  useSyncExternalStore(store.subscribe, store.get, store.get)

// What the camera overlay draws besides the dots (docs/DESIGN.md "4. Ustawienia")
export type OverlaySettings = {
  fingerNumbers: boolean // 1-4 on the dots
  noteNames: boolean // the note's name next to its dot
  fretNumbers: boolean // 3, 5, 7, 9, 12 beside the neck
  strings: boolean // dashed string lines
}

export type Handedness = 'right' | 'left'

export type Settings = {
  mirror: boolean
  overlay: OverlaySettings
  handedness: Handedness
  // the interface language picked in the settings; absent: the browser's language
  // decides (pl* Polish, anything else English). Added without a version bump: older
  // objects simply have no choice yet, and older code ignores the field.
  lang?: Lang
}

export const SETTINGS_KEY = 'fretvision.settings'
export const SETTINGS_VERSION = 1
const LEGACY_MIRROR_KEY = 'fretvision.mirror'

// the overlay as it looked before these settings existed
export const DEFAULT_SETTINGS: Settings = {
  mirror: true,
  overlay: {
    fingerNumbers: true,
    noteNames: false,
    fretNumbers: false,
    strings: true,
  },
  handedness: 'right',
}

const bool = (v: unknown, fallback: boolean) =>
  typeof v === 'boolean' ? v : fallback

// Anything unreadable falls back to the defaults field by field; a newer version than
// this code knows is ignored rather than half-read
export function parseSettings(
  raw: string | null,
  legacyMirror: string | null = null,
): Settings {
  const base: Settings = {
    ...DEFAULT_SETTINGS,
    mirror: legacyMirror === '0' ? false : DEFAULT_SETTINGS.mirror,
  }
  if (!raw) return base
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return base
  }
  if (!data || typeof data !== 'object') return base
  const d = data as Record<string, unknown>
  if (d.v !== SETTINGS_VERSION) return base
  const o = (d.overlay ?? {}) as Record<string, unknown>
  const def = DEFAULT_SETTINGS.overlay
  return {
    mirror: bool(d.mirror, base.mirror),
    overlay: {
      fingerNumbers: bool(o.fingerNumbers, def.fingerNumbers),
      noteNames: bool(o.noteNames, def.noteNames),
      fretNumbers: bool(o.fretNumbers, def.fretNumbers),
      strings: bool(o.strings, def.strings),
    },
    handedness: d.handedness === 'left' ? 'left' : 'right',
    ...(isLang(d.lang) ? { lang: d.lang } : {}),
  }
}

export const serializeSettings = (s: Settings) =>
  JSON.stringify({ v: SETTINGS_VERSION, ...s })

export const settingsStore = createStore<Settings>(
  () => parseSettings(loadString(SETTINGS_KEY), loadString(LEGACY_MIRROR_KEY)),
  (s) => saveString(SETTINGS_KEY, serializeSettings(s)),
)

export const useSettings = () => useStore(settingsStore)

export function updateSettings(patch: Partial<Settings>) {
  settingsStore.set((s) => ({ ...s, ...patch }))
}

export function updateOverlay(patch: Partial<OverlaySettings>) {
  settingsStore.set((s) => ({ ...s, overlay: { ...s.overlay, ...patch } }))
}

// The guitar's tuning stays under its own key (the practice screen wrote it first)
export const tuningStore = createStore<Tuning>(
  () => parseTuning(loadString(TUNING_KEY)),
  (t) => saveString(TUNING_KEY, serializeTuning(t)),
)

export const useTuning = () => useStore(tuningStore)
export const resetTuning = () => tuningStore.set(STANDARD)

// First run: the wizard shows until it is finished or closed once. Without storage the
// flag lives for the session, so a blocked localStorage never traps anyone in it.
export const ONBOARDING_KEY = 'fretvision.onboarding'
let onboardedThisSession = false

export function onboardingDone(): boolean {
  return onboardedThisSession || loadString(ONBOARDING_KEY) === 'done'
}

export function markOnboardingDone() {
  onboardedThisSession = true
  saveString(ONBOARDING_KEY, 'done')
}

// The practice-screen tutorial: shown the first time a song opens, same rules as above
export const TUTORIAL_KEY = 'fretvision.tutorial'
let tutorialThisSession = false

export function tutorialDone(): boolean {
  return tutorialThisSession || loadString(TUTORIAL_KEY) === 'done'
}

export function markTutorialDone() {
  tutorialThisSession = true
  saveString(TUTORIAL_KEY, 'done')
}
