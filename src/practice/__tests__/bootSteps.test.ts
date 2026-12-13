import { describe, expect, it } from 'vitest'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import { bootSteps } from '../bootSteps'

const base = {
  camera: { status: 'starting' } as const,
  detection: { status: 'loading' } as const,
  hand: { status: 'loading' } as const,
  song: { status: 'loading' } as const,
  neck: true,
  t: pl,
}
const byId = (steps: ReturnType<typeof bootSteps>) =>
  Object.fromEntries(steps.map((s) => [s.id, s]))

describe('bootSteps', () => {
  it('lets the models wait for the camera while the neck overlay is on', () => {
    const s = byId(
      bootSteps({
        ...base,
        detection: { status: 'off' },
        hand: { status: 'off' },
      }),
    )
    expect(s.neck).toMatchObject({ state: 'wait', text: 'czekam' })
    expect(s.hand).toMatchObject({ state: 'wait', text: 'czekam' })
  })

  it('starts with everything busy or waiting', () => {
    const s = byId(bootSteps(base))
    expect(s.camera.state).toBe('busy')
    expect(s.song.state).toBe('busy')
    expect(s.neck).toMatchObject({ state: 'wait', text: 'czekam' })
  })

  it('shows the download share and size of a model', () => {
    const s = byId(
      bootSteps({
        ...base,
        detection: { status: 'loading', loaded: 11e6, total: 44e6 },
      }),
    )
    expect(s.neck).toMatchObject({
      state: 'busy',
      text: '25%',
      progress: 0.25,
      size: '11 / 44 MB',
    })
  })

  it('says it is starting the model once the bytes are in', () => {
    const s = byId(
      bootSteps({
        ...base,
        hand: { status: 'loading', loaded: 7.8e6, total: 7.8e6 },
      }),
    )
    expect(s.hand).toMatchObject({ state: 'busy', text: 'uruchamiam' })
  })

  it('writes small sizes with a decimal comma', () => {
    const s = byId(
      bootSteps({
        ...base,
        hand: { status: 'loading', loaded: 0.6e6, total: 7.8e6 },
      }),
    )
    expect(s.hand.size).toBe('0,6 / 7,8 MB')
  })

  it('speaks English with a decimal point', () => {
    const s = byId(
      bootSteps({
        ...base,
        t: en,
        detection: { status: 'off' },
        hand: { status: 'loading', loaded: 0.6e6, total: 7.8e6 },
      }),
    )
    expect(s.camera).toMatchObject({ label: 'Camera', text: 'starting' })
    expect(s.song).toMatchObject({ label: 'Tab', text: 'loading' })
    expect(s.neck).toMatchObject({ label: 'Neck model', text: 'waiting' })
    expect(s.hand).toMatchObject({ text: '7%', size: '0.6 / 7.8 MB' })
  })

  it('settles on done, off and failures', () => {
    const steps = bootSteps({
      camera: { status: 'error', message: 'x' },
      detection: { status: 'off' },
      hand: { status: 'missing' },
      song: {
        status: 'ready',
        song: {} as never,
        score: {} as never,
      },
      neck: false,
      t: pl,
    })
    expect(steps.map((s) => s.state)).toEqual(['fail', 'done', 'off', 'fail'])
  })
})
