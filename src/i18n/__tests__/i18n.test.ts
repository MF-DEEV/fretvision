import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  parseSettings,
  serializeSettings,
  SETTINGS_KEY,
  SETTINGS_VERSION,
} from '../../settings/store'
import { en } from '../en'
import { browserLang, resolveLang } from '../lang'
import { pl } from '../pl'
import { enPlural, plPlural } from '../plural'

describe('language: default and override', () => {
  it('follows the browser: pl* is Polish, anything else English', () => {
    expect(browserLang('pl')).toBe('pl')
    expect(browserLang('pl-PL')).toBe('pl')
    expect(browserLang('PL-pl')).toBe('pl')
    expect(browserLang('en-US')).toBe('en')
    expect(browserLang('de-DE')).toBe('en')
    expect(browserLang('')).toBe('en')
    expect(browserLang(undefined)).toBe('en')
    expect(browserLang(null)).toBe('en')
  })

  it('lets a choice in the settings win over the browser', () => {
    expect(resolveLang(undefined, 'pl-PL')).toBe('pl')
    expect(resolveLang(undefined, 'en-GB')).toBe('en')
    expect(resolveLang('en', 'pl-PL')).toBe('en')
    expect(resolveLang('pl', 'en-US')).toBe('pl')
  })
})

describe('language: stored with the settings', () => {
  it('round-trips the choice and keeps no choice as none', () => {
    const base = parseSettings(null)
    expect(base.lang).toBeUndefined()
    expect(parseSettings(serializeSettings({ ...base, lang: 'en' })).lang).toBe(
      'en',
    )
    expect(parseSettings(serializeSettings({ ...base, lang: 'pl' })).lang).toBe(
      'pl',
    )
    expect(JSON.parse(serializeSettings(base))).not.toHaveProperty('lang')
  })

  it('drops anything that is not pl or en, keeping the other fields', () => {
    const raw = JSON.stringify({
      v: SETTINGS_VERSION,
      lang: 'de',
      mirror: false,
    })
    const s = parseSettings(raw)
    expect(s.lang).toBeUndefined()
    expect(s.mirror).toBe(false)
  })

  it('reads the one-line object a script writes to force English', () => {
    const s = parseSettings(JSON.stringify({ v: 1, lang: 'en' }))
    expect(s.lang).toBe('en')
    expect(s.mirror).toBe(true) // the rest falls back to the defaults
  })
})

describe('language: the running app', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  // a fresh app on a device with this storage and browser language
  async function boot(saved: Record<string, string>, language: string) {
    const storage = new Map(Object.entries(saved))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    })
    vi.stubGlobal('navigator', { language })
    vi.stubGlobal('document', { documentElement: { lang: 'pl' } })
    vi.resetModules()
    return { i18n: await import('../index'), storage }
  }

  it('starts in the browser language when nothing was chosen', async () => {
    const { i18n } = await boot({}, 'pl-PL')
    expect(i18n.currentLang()).toBe('pl')
    expect(i18n.getT().library.title).toBe('Biblioteka')
    const other = await boot({}, 'en-US')
    expect(other.i18n.currentLang()).toBe('en')
    expect(other.i18n.getT().library.title).toBe('Library')
  })

  it('takes English forced by a script before the app loads', async () => {
    const { i18n } = await boot(
      { [SETTINGS_KEY]: JSON.stringify({ v: 1, lang: 'en' }) },
      'pl-PL',
    )
    expect(i18n.currentLang()).toBe('en')
    expect(i18n.getT().library.title).toBe('Library')
  })

  it('saves a choice, keeps it on the next start and sets <html lang>', async () => {
    const { i18n, storage } = await boot({}, 'pl-PL')
    const stop = i18n.syncHtmlLang()
    expect(document.documentElement.lang).toBe('pl')
    i18n.setLang('en')
    expect(i18n.currentLang()).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    stop()
    const saved = storage.get(SETTINGS_KEY)!
    expect(JSON.parse(saved)).toMatchObject({ v: SETTINGS_VERSION, lang: 'en' })
    const next = await boot({ [SETTINGS_KEY]: saved }, 'pl-PL')
    expect(next.i18n.currentLang()).toBe('en')
  })
})

describe('plural forms', () => {
  it('has three in Polish', () => {
    const p = (n: number) => plPlural(n, 'piosenka', 'piosenki', 'piosenek')
    expect(p(1)).toBe('piosenka')
    expect(p(-1)).toBe('piosenka')
    for (const n of [2, 3, 4, 22, 23, 24, 102, 1004])
      expect(p(n), `${n}`).toBe('piosenki')
    for (const n of [0, 5, 11, 12, 13, 14, 15, 21, 25, 112, 113, 114])
      expect(p(n), `${n}`).toBe('piosenek')
  })

  it('has two in English', () => {
    const p = (n: number) => enPlural(n, 'song', 'songs')
    expect(p(1)).toBe('song')
    expect(p(-1)).toBe('song')
    for (const n of [0, 2, 5, 11, 21, 112]) expect(p(n), `${n}`).toBe('songs')
  })

  it('reads naturally in the counted phrases', () => {
    expect(pl.summary.misses(1, 4)).toBe('1 pomyłka na 4')
    expect(pl.summary.misses(3, 8)).toBe('3 pomyłki na 8')
    expect(pl.summary.misses(5, 9)).toBe('5 pomyłek na 9')
    expect(en.summary.misses(1, 4)).toBe('1 mistake out of 4')
    expect(en.summary.misses(3, 8)).toBe('3 mistakes out of 8')
    expect(pl.summary.judged(10, 20, 9, 1)).toBe(
      'Ocenione 10 z 20 uderzeń: 9 ze słuchu, 1 z kamery.',
    )
    expect(pl.summary.judged(1, 1, 1, 0)).toBe(
      'Ocenione 1 z 1 uderzenia: 1 ze słuchu.',
    )
    expect(en.summary.judged(10, 20, 9, 1)).toBe(
      'Judged 10 of 20 beats: 9 by the microphone, 1 by the camera.',
    )
    expect(en.summary.judged(1, 1, 1, 0)).toBe(
      'Judged 1 of 1 beat: 1 by the microphone.',
    )
    expect(en.units.semitoneWord(1)).toBe('semitone')
    expect(en.units.centWord(-14)).toBe('cents')
    expect(pl.units.semitoneWord(4)).toBe('półtony')
    expect(pl.units.centWord(14)).toBe('centów')
  })
})

// every plain string in a dictionary, with its path
function strings(v: unknown, path = ''): [string, string][] {
  if (typeof v === 'string') return [[path, v]]
  if (Array.isArray(v)) return v.flatMap((x, i) => strings(x, `${path}[${i}]`))
  if (v && typeof v === 'object')
    return Object.entries(v).flatMap(([k, x]) =>
      strings(x, path ? `${path}.${k}` : k),
    )
  return []
}

describe('dictionaries', () => {
  it('keep Polish out of the English texts', () => {
    for (const [path, s] of strings(en))
      expect(s, path).not.toMatch(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ„]/)
  })

  it('use no em dashes and no exclamation marks', () => {
    for (const [path, s] of [...strings(pl), ...strings(en)]) {
      expect(s, path).not.toMatch(/—/)
      expect(s, path).not.toMatch(/!/)
    }
  })

  it('have the same plain strings filled in', () => {
    const plPaths = strings(pl).map(([p]) => p)
    const enPaths = strings(en).map(([p]) => p)
    expect(enPaths).toEqual(plPaths)
    for (const [path, s] of strings(en))
      expect(s.length, path).toBeGreaterThan(0)
  })
})
