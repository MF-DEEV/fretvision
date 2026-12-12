import { describe, expect, it } from 'vitest'
import { clampTempo, type KeyTarget, practiceKeyAction } from '../keys'

const el = (
  tagName: string,
  role: string | null = null,
  extra: Partial<KeyTarget> = {},
): KeyTarget => ({
  tagName,
  getAttribute: (name) => (name === 'role' ? role : null),
  closest: () => null,
  ...extra,
})
const press = (key: string, target: KeyTarget | null = el('BODY'), mods = {}) =>
  practiceKeyAction({ key, target, ...mods })

describe('practiceKeyAction', () => {
  it('maps Space, arrows and tempo keys on the page', () => {
    expect(press(' ')).toBe('toggle')
    expect(press('ArrowLeft')).toBe('prev')
    expect(press('ArrowRight')).toBe('next')
    expect(press('-')).toBe('slower')
    expect(press('+')).toBe('faster')
    expect(press('=')).toBe('faster')
    expect(press('a')).toBeNull()
  })
  it('maps the loop, wait, metronome, full screen, help and confirm keys', () => {
    expect(press('[')).toBe('loopStart')
    expect(press(']')).toBe('loopEnd')
    expect(press('w')).toBe('wait')
    expect(press('W')).toBe('wait')
    expect(press('m')).toBe('metronome')
    expect(press('f')).toBe('fullscreen')
    expect(press('?')).toBe('help')
    expect(press('Enter')).toBe('confirm')
  })
  it('leaves Enter to buttons, links and tabs', () => {
    expect(press('Enter', el('BUTTON'))).toBeNull()
    expect(press('Enter', el('A'))).toBeNull()
    expect(press('Enter', el('BUTTON', 'tab'))).toBeNull()
    expect(press('Enter', el('SPAN', 'switch'))).toBeNull()
    expect(press('Enter', el('INPUT'))).toBeNull()
    expect(press('m', el('INPUT'))).toBeNull()
  })
  it('keeps Space and Enter as shortcuts on a control focused by a click', () => {
    const click = { pointerFocus: true }
    expect(press(' ', el('BUTTON'), click)).toBe('toggle')
    expect(press(' ', el('SPAN', 'slider'), click)).toBe('toggle')
    expect(press('Enter', el('BUTTON', 'switch'), click)).toBe('confirm')
    expect(press('ArrowLeft', el('SPAN', 'slider'), click)).toBeNull()
    expect(press(' ', el('INPUT'), click)).toBeNull()
  })
  it('works without a target', () => {
    expect(press(' ', null)).toBe('toggle')
  })
  it('never fires while typing', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
      expect(press(' ', el(tag))).toBeNull()
      expect(press('ArrowRight', el(tag))).toBeNull()
    }
    expect(press(' ', el('DIV', null, { isContentEditable: true }))).toBeNull()
  })
  it('leaves Space to a focused button, but arrows still step', () => {
    expect(press(' ', el('BUTTON'))).toBeNull()
    expect(press(' ', el('A'))).toBeNull()
    expect(press(' ', el('SPAN', 'switch'))).toBeNull()
    expect(press('ArrowRight', el('BUTTON'))).toBe('next')
  })
  it('leaves arrows to widgets that use them', () => {
    expect(press('ArrowLeft', el('SPAN', 'slider'))).toBeNull()
    expect(press('ArrowRight', el('BUTTON', 'combobox'))).toBeNull()
    expect(press('ArrowRight', el('DIV', 'option'))).toBeNull()
    expect(press(' ', el('SPAN', 'slider'))).toBeNull()
  })
  it('stays quiet inside dialogs and with modifiers', () => {
    const inDialog = el('DIV', null, { closest: () => ({}) })
    expect(press(' ', inDialog)).toBeNull()
    expect(press('ArrowRight', el('BODY'), { metaKey: true })).toBeNull()
    expect(press('ArrowRight', el('BODY'), { altKey: true })).toBeNull()
    expect(press(' ', el('BODY'), { defaultPrevented: true })).toBeNull()
  })
})

describe('clampTempo', () => {
  it('keeps 40-120 % on a 5 % grid', () => {
    expect(clampTempo(35)).toBe(40)
    expect(clampTempo(125)).toBe(120)
    expect(clampTempo(62)).toBe(60)
    expect(clampTempo(63)).toBe(65)
  })
})
