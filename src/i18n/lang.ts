// The interface language: Polish or English. A choice made in the settings wins,
// otherwise the browser's language decides (pl, pl-PL... is Polish, the rest English)
export type Lang = 'pl' | 'en'

export const LANGS: readonly Lang[] = ['pl', 'en']

export const isLang = (v: unknown): v is Lang => v === 'pl' || v === 'en'

export const browserLang = (language: string | null | undefined): Lang =>
  language?.trim().toLowerCase().startsWith('pl') ? 'pl' : 'en'

export const resolveLang = (
  chosen: Lang | undefined,
  language: string | null | undefined,
): Lang => chosen ?? browserLang(language)

// each language named in itself, the same whatever the interface language is
export const LANG_NAMES: Record<Lang, string> = { pl: 'Polski', en: 'English' }
