import { describe, expect, it } from 'vitest'
import { stepBody, TOUR_STEPS } from '../steps'

// every source file, to find the data-tour names the steps point at
const files = import.meta.glob(
  ['../../**/*.{ts,tsx}', '!../../**/__tests__/**'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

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

  it('have unique ids and short, dash-free text', () => {
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(TOUR_STEPS.length)
    for (const s of TOUR_STEPS) {
      const body = stepBody(s, { target: s.targets[0] ?? null, firstBeat: 'x' })
      expect(body.length, s.id).toBeLessThan(260)
      expect(`${s.title} ${body} ${s.still ?? ''}`).not.toMatch(/—/)
    }
  })

  it('tell where the first beat is shown', () => {
    const first = TOUR_STEPS.find((s) => s.id === 'first')!
    const beat = 'próg 7 na najcieńszej strunie palcem wskazującym (1)'
    expect(stepBody(first, { target: 'notes-now', firstBeat: beat })).toContain(
      '„Teraz”',
    )
    expect(stepBody(first, { target: 'stage', firstBeat: beat })).toContain(
      beat,
    )
    expect(stepBody(first, { target: 'stage', firstBeat: '' })).toContain(
      'na początku piosenki',
    )
  })
})
