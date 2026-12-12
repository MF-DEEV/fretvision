import { describe, expect, it } from 'vitest'
import type { NoteCheck } from '../../hand/fingerCheck'
import type { Fingered } from '../../song/fingering'
import {
  beatReady,
  noteReady,
  ReadyTimer,
  WAIT_HOLD_MS,
  WAIT_STRING_TOLERANCE,
} from '../waitConfirm'

const note = (string: number, fret: number, finger: number): Fingered => ({
  string,
  fret,
  finger,
})
const check = (
  n: Fingered,
  verdict: NoteCheck['verdict'],
  at: NoteCheck['at'] = null,
): NoteCheck => ({ note: n, verdict, at, occupiedBy: null, since: 0 })

describe('noteReady', () => {
  const n = note(3, 5, 2)
  it('takes a correct note', () => {
    expect(noteReady(check(n, 'correct'))).toBe(true)
  })
  it('lets the string be one off, the fret and finger must match', () => {
    expect(WAIT_STRING_TOLERANCE).toBe(1)
    const at = (string: number, fret: number, finger: 1 | 2 | 3 | 4) => ({
      finger,
      string,
      fret,
    })
    expect(noteReady(check(n, 'wrong-place', at(4, 5, 2)))).toBe(true)
    expect(noteReady(check(n, 'wrong-place', at(2, 5, 2)))).toBe(true)
    expect(noteReady(check(n, 'wrong-place', at(5, 5, 2)))).toBe(false)
    expect(noteReady(check(n, 'wrong-place', at(3, 6, 2)))).toBe(false)
    expect(noteReady(check(n, 'wrong-place', at(3, 5, 3)))).toBe(false)
    expect(noteReady(check(n, 'wrong-place', at(4, 5, 2)), 0)).toBe(false)
  })
  it('never takes a missing finger', () => {
    expect(noteReady(check(n, 'missing'))).toBe(false)
  })
  it('does not trust a finger "on" an open string, it may be the neighbour', () => {
    const open = note(5, 0, 0)
    const blocker = { finger: 1 as const, string: 5, fret: 2 }
    expect(noteReady(check(open, 'wrong-place', blocker))).toBe(true)
    expect(noteReady(check(open, 'wrong-place', blocker), 0)).toBe(false)
  })
})

describe('beatReady', () => {
  const a = note(1, 7, 1)
  const b = note(6, 0, 0)
  it('needs every note of the beat', () => {
    expect(beatReady([check(a, 'correct'), check(b, 'correct')], [a, b])).toBe(
      true,
    )
    expect(beatReady([check(a, 'missing'), check(b, 'correct')], [a, b])).toBe(
      false,
    )
    expect(beatReady([check(a, 'correct')], [a, b])).toBe(false)
  })
  it('leaves a beat of open strings to the microphone', () => {
    const open = note(2, 0, 0)
    expect(beatReady([check(open, 'correct')], [open])).toBe(false)
    expect(beatReady([check(a, 'correct'), check(b, 'correct')], [a, b])).toBe(
      true,
    )
  })
  it('ignores checks of other notes (an older beat) and empty input', () => {
    expect(beatReady([check(note(2, 1, 1), 'correct')], [a])).toBe(false)
    expect(beatReady(null, [a])).toBe(false)
    expect(beatReady([check(a, 'correct')], [])).toBe(false)
  })
})

describe('ReadyTimer', () => {
  it('fires once a beat has looked ready long enough without a break', () => {
    const t = new ReadyTimer()
    expect(t.update(3, true, 0)).toBe(false)
    expect(t.update(3, true, WAIT_HOLD_MS - 1)).toBe(false)
    expect(t.update(3, true, WAIT_HOLD_MS)).toBe(true)
  })
  it('starts over after a break or on another beat', () => {
    const t = new ReadyTimer()
    t.update(3, true, 0)
    t.update(3, false, 100)
    expect(t.update(3, true, 150)).toBe(false)
    expect(t.update(3, true, 150 + WAIT_HOLD_MS)).toBe(true)
    expect(t.update(4, true, 1000)).toBe(false)
    expect(t.update(null, true, 2000)).toBe(false)
  })
})
