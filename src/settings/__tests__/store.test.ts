import { describe, expect, it, vi } from 'vitest'
import {
  createStore,
  DEFAULT_SETTINGS,
  markTutorialDone,
  parseSettings,
  serializeSettings,
  SETTINGS_VERSION,
  tutorialDone,
} from '../store'

describe('settings: parsing and versions', () => {
  it('uses the defaults the overlay had before (fingers and strings on)', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.overlay).toEqual({
      fingerNumbers: true,
      noteNames: false,
      fretNumbers: false,
      strings: true,
    })
    expect(DEFAULT_SETTINGS.handedness).toBe('right')
  })

  it('round-trips through JSON', () => {
    const s = {
      mirror: false,
      overlay: {
        fingerNumbers: false,
        noteNames: true,
        fretNumbers: true,
        strings: false,
      },
      handedness: 'left' as const,
    }
    expect(parseSettings(serializeSettings(s))).toEqual(s)
    expect(JSON.parse(serializeSettings(s)).v).toBe(SETTINGS_VERSION)
  })

  it('takes the mirror from the older single key', () => {
    expect(parseSettings(null, '0').mirror).toBe(false)
    expect(parseSettings(null, '1').mirror).toBe(true)
    // the settings object wins once it exists
    const saved = serializeSettings({ ...DEFAULT_SETTINGS, mirror: true })
    expect(parseSettings(saved, '0').mirror).toBe(true)
  })

  it('falls back field by field on bad values', () => {
    const raw = JSON.stringify({
      v: SETTINGS_VERSION,
      mirror: 'yes',
      overlay: { noteNames: true, strings: 0 },
      handedness: 'both',
    })
    expect(parseSettings(raw)).toEqual({
      ...DEFAULT_SETTINGS,
      overlay: { ...DEFAULT_SETTINGS.overlay, noteNames: true },
    })
  })

  it('ignores garbage and versions it does not know', () => {
    expect(parseSettings('{nope')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS)
    const future = JSON.stringify({
      v: SETTINGS_VERSION + 1,
      mirror: false,
    })
    expect(parseSettings(future)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('createStore', () => {
  it('loads lazily, saves on change and tells subscribers', () => {
    const load = vi.fn(() => 1)
    const save = vi.fn()
    const s = createStore(load, save)
    expect(load).not.toHaveBeenCalled()
    expect(s.get()).toBe(1)
    const fn = vi.fn()
    const off = s.subscribe(fn)
    s.set((n) => n + 1)
    expect(s.get()).toBe(2)
    expect(save).toHaveBeenLastCalledWith(2)
    expect(fn).toHaveBeenCalledTimes(1)
    s.set(2) // no change, no save
    expect(save).toHaveBeenCalledTimes(1)
    off()
    s.set(3)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledTimes(1)
  })
})

describe('tutorial flag', () => {
  it('holds for the session even where storage is blocked', () => {
    expect(tutorialDone()).toBe(false)
    markTutorialDone()
    expect(tutorialDone()).toBe(true)
  })
})
