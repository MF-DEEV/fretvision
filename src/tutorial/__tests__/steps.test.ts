import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { stepBody, TOUR_STEPS } from '../steps'

// every file under src, to find the data-tour names the steps point at
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return f === '__tests__' ? [] : sources(p)
    return /\.tsx?$/.test(f) ? [readFileSync(p, 'utf8')] : []
  })
}

describe('tour steps', () => {
  const code = sources(join(import.meta.dirname, '..', '..')).join('\n')

  it('point only at elements that exist', () => {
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
