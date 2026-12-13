import { describe, expect, it } from 'vitest'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import { stepText, TOUR_STEPS } from '../steps'

// every source file, to find the data-tour names the steps point at
const files = import.meta.glob(
  ['../../**/*.{ts,tsx}', '!../../**/__tests__/**'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

const LANGS = { pl, en }

describe('tour steps', () => {
  const code = Object.values(files).join('\n')

  it('point only at elements that exist', () => {
    expect(Object.keys(files).length).toBeGreaterThan(50)
    expect(code).not.toContain('data-tour="nowhere"')
    const names = new Set(TOUR_STEPS.flatMap((s) => s.targets))
    for (const n of names)
      expect(
        code.includes(`data-tour="${n}"`) ||
          code.includes(`tour="${n}"`) ||
          (n.startsWith('notes-') && code.includes('data-tour={testId}')),
        n,
      ).toBe(true)
  })

  it('have unique ids and short, dash-free text in both languages', () => {
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(TOUR_STEPS.length)
    for (const [lang, t] of Object.entries(LANGS))
      for (const s of TOUR_STEPS) {
        const text = stepText(s, t, {
          target: s.targets[0] ?? null,
          firstBeat: 'x',
        })
        expect(text.title, `${lang} ${s.id}`).not.toBe('')
        expect(text.body.length, `${lang} ${s.id}`).toBeLessThan(260)
        expect(`${text.title} ${text.body} ${text.still ?? ''}`).not.toMatch(
          /—/,
        )
      }
  })

  it('have the reduced-motion note where Polish has one', () => {
    for (const s of TOUR_STEPS)
      expect(en.tour.steps[s.id].still === null, s.id).toBe(
        pl.tour.steps[s.id].still === null,
      )
  })

  it('tell where the first beat is shown', () => {
    const first = TOUR_STEPS.find((s) => s.id === 'first')!
    const body = (t: typeof pl, target: string, firstBeat: string) =>
      stepText(first, t, { target, firstBeat }).body
    const beat = 'próg 7 na najcieńszej strunie palcem wskazującym (1)'
    expect(body(pl, 'notes-now', beat)).toContain('„Teraz”')
    expect(body(pl, 'stage', beat)).toContain(beat)
    expect(body(pl, 'stage', '')).toContain('co pokazują znaczki')
    const enBeat = 'fret 7 on the thinnest string with your index finger (1)'
    expect(body(en, 'notes-now', enBeat)).toContain('“Now”')
    expect(body(en, 'stage', enBeat)).toContain(`play ${enBeat}.`)
    expect(body(en, 'stage', '')).toContain('what the marks on the neck show')
  })
})
