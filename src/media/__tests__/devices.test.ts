import { describe, expect, it } from 'vitest'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import { mediaErrorMessage, pickCamera, rms, rmsToLevel } from '../devices'

const mac = { deviceId: 'mac', label: 'MacBook Pro Camera' }
const phone = { deviceId: 'phone', label: 'iPhone (Dawid) Camera' }
const desk = { deviceId: 'desk', label: 'iPhone (Dawid) Desk View Camera' }

describe('pickCamera', () => {
  it('returns null with no cameras', () => {
    expect(pickCamera([], 'mac')).toBeNull()
  })
  it('keeps a saved camera that is still connected', () => {
    expect(pickCamera([mac, phone], 'mac')).toBe('mac')
  })
  it('prefers the iPhone when nothing is saved', () => {
    expect(pickCamera([mac, phone], null)).toBe('phone')
  })
  it('falls back to the iPhone when the saved camera is gone', () => {
    expect(pickCamera([mac, phone], 'old')).toBe('phone')
  })
  it('skips Desk View', () => {
    expect(pickCamera([desk, mac, phone], null)).toBe('phone')
    expect(pickCamera([desk, mac], null)).toBe('desk')
  })
  it('uses the first camera without an iPhone', () => {
    expect(pickCamera([mac], null)).toBe('mac')
  })
})

describe('rmsToLevel', () => {
  it('clamps silence, NaN and negatives to 0', () => {
    expect(rmsToLevel(0)).toBe(0)
    expect(rmsToLevel(Number.NaN)).toBe(0)
    expect(rmsToLevel(-1)).toBe(0)
    expect(rmsToLevel(0.0001)).toBe(0)
  })
  it('maps full scale to 1 and -30 dB to the middle', () => {
    expect(rmsToLevel(1)).toBe(1)
    expect(rmsToLevel(2)).toBe(1)
    expect(rmsToLevel(10 ** (-30 / 20))).toBeCloseTo(0.5)
  })
})

describe('rms', () => {
  it('handles empty buffers', () => {
    expect(rms(new Float32Array())).toBe(0)
  })
  it('computes RMS of a square wave', () => {
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5)
  })
})

describe('mediaErrorMessage', () => {
  it('translates known DOMException names', () => {
    expect(
      mediaErrorMessage(new DOMException('x', 'NotAllowedError'), pl),
    ).toMatch(/zgody/)
    expect(
      mediaErrorMessage(new DOMException('x', 'NotReadableError'), pl),
    ).toMatch(/zajęte/)
  })
  it('speaks English with the English dictionary', () => {
    expect(
      mediaErrorMessage(new DOMException('x', 'NotAllowedError'), en),
    ).toMatch(/not allowed/)
    expect(mediaErrorMessage(new DOMException('x', 'NotFoundError'), en)).toBe(
      'Device not found.',
    )
  })
  it('falls back to the error message', () => {
    expect(mediaErrorMessage(new Error('boom'), pl)).toBe('boom')
    expect(mediaErrorMessage('raw', en)).toBe('raw')
  })
})
