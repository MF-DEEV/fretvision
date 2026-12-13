import { describe, expect, it } from 'vitest'
import { en } from '../../i18n/en'
import { pl } from '../../i18n/pl'
import { dayLabel, shortDuration, splitDuration } from '../format'
import {
  addSession,
  emptyProgress,
  MIN_JUDGED_FOR_BEST,
  parseProgress,
  PROGRESS_VERSION,
  RECENT_KEPT,
  recentSessions,
  recordOf,
  serializeProgress,
  type SessionRecord,
} from '../progress'
import { summarize } from '../session'

function rec(p: Partial<SessionRecord> = {}): SessionRecord {
  return {
    at: 1_000_000,
    ms: 60_000,
    tempo: 60,
    visits: 20,
    judged: 10,
    right: 8,
    streak: 5,
    loop: null,
    end: 'song',
    ...p,
  }
}

describe('progress: adding sessions', () => {
  it('sums sessions and time and keeps the newest first', () => {
    let p = emptyProgress()
    p = addSession(p, 'a', rec({ at: 10, ms: 1000 }))
    p = addSession(p, 'a', rec({ at: 30, ms: 2000 }))
    p = addSession(p, 'a', rec({ at: 20, ms: 500 }))
    const a = p.songs.a
    expect(a.sessions).toBe(3)
    expect(a.totalMs).toBe(3500)
    expect(a.lastAt).toBe(30)
    expect(a.recent.map((r) => r.at)).toEqual([30, 20, 10])
  })

  it('keeps the best accuracy, only from sessions with enough judged beats', () => {
    let p = emptyProgress()
    p = addSession(p, 'a', rec({ judged: 10, right: 7 }))
    expect(p.songs.a.best).toBeCloseTo(0.7, 9)
    p = addSession(p, 'a', rec({ judged: 10, right: 6 }))
    expect(p.songs.a.best).toBeCloseTo(0.7, 9)
    // 100% from three beats does not beat it
    p = addSession(
      p,
      'a',
      rec({ judged: MIN_JUDGED_FOR_BEST - 1, right: MIN_JUDGED_FOR_BEST - 1 }),
    )
    expect(p.songs.a.best).toBeCloseTo(0.7, 9)
    p = addSession(p, 'a', rec({ judged: 20, right: 19 }))
    expect(p.songs.a.best).toBeCloseTo(0.95, 9)
  })

  it('has no best accuracy when nothing was measured (mic off)', () => {
    const p = addSession(emptyProgress(), 'a', rec({ judged: 0, right: 0 }))
    expect(p.songs.a.best).toBeNull()
    expect(p.songs.a.sessions).toBe(1)
  })

  it(`keeps the last ${RECENT_KEPT} sessions`, () => {
    let p = emptyProgress()
    for (let i = 0; i < RECENT_KEPT + 5; i++)
      p = addSession(p, 'a', rec({ at: i }))
    expect(p.songs.a.recent).toHaveLength(RECENT_KEPT)
    expect(p.songs.a.recent[0].at).toBe(RECENT_KEPT + 4)
    expect(p.songs.a.sessions).toBe(RECENT_KEPT + 5)
  })

  it('does not change the data it was given', () => {
    const p = emptyProgress()
    addSession(p, 'a', rec())
    expect(p.songs).toEqual({})
  })

  it('builds a record from a summary', () => {
    const s = summarize([
      {
        id: 1,
        beat: 0,
        bar: 1,
        fretted: true,
        micLive: true,
        audio: 'right',
        fingers: null,
      },
    ])
    const r = recordOf(s, {
      at: 5,
      ms: 1234.6,
      tempo: 80,
      loop: [2, 3],
      end: 'loop',
    })
    expect(r).toEqual({
      at: 5,
      ms: 1235,
      tempo: 80,
      loop: [2, 3],
      end: 'loop',
      visits: 1,
      judged: 1,
      right: 1,
      streak: 1,
    })
  })

  it('lists recent sessions across songs', () => {
    let p = emptyProgress()
    p = addSession(p, 'a', rec({ at: 1 }))
    p = addSession(p, 'b', rec({ at: 3 }))
    p = addSession(p, 'a', rec({ at: 2 }))
    expect(recentSessions(p).map((r) => [r.songId, r.at])).toEqual([
      ['b', 3],
      ['a', 2],
      ['a', 1],
    ])
    expect(recentSessions(p, 1)).toHaveLength(1)
  })
})

describe('progress: storage and versions', () => {
  it('round-trips through JSON', () => {
    const p = addSession(emptyProgress(), 'private/x', rec({ loop: [1, 4] }))
    expect(parseProgress(serializeProgress(p))).toEqual(p)
  })

  it('starts empty on nothing, garbage, or another version', () => {
    expect(parseProgress(null)).toEqual(emptyProgress())
    expect(parseProgress('{oops')).toEqual(emptyProgress())
    expect(parseProgress('[]')).toEqual(emptyProgress())
    const p = addSession(emptyProgress(), 'a', rec())
    const future = { ...p, v: PROGRESS_VERSION + 1 }
    expect(parseProgress(JSON.stringify(future))).toEqual(emptyProgress())
    expect(parseProgress(JSON.stringify({ ...p, v: undefined }))).toEqual(
      emptyProgress(),
    )
  })

  it('drops broken songs and sessions, keeps the rest', () => {
    const good = addSession(emptyProgress(), 'a', rec()).songs.a
    const raw = JSON.stringify({
      v: PROGRESS_VERSION,
      songs: {
        a: {
          ...good,
          recent: [
            ...good.recent,
            { ...rec(), right: 50 }, // more right than judged
            { ...rec(), ms: 'long' },
            null,
          ],
        },
        b: { sessions: 0, totalMs: 1, lastAt: 1, recent: [] }, // no sessions
        c: 'nope',
      },
    })
    const p = parseProgress(raw)
    expect(Object.keys(p.songs)).toEqual(['a'])
    expect(p.songs.a.recent).toHaveLength(1)
  })

  it('clamps an impossible best accuracy to none', () => {
    const good = addSession(emptyProgress(), 'a', rec()).songs.a
    const raw = JSON.stringify({
      v: PROGRESS_VERSION,
      songs: { a: { ...good, best: 3 } },
    })
    expect(parseProgress(raw).songs.a.best).toBeNull()
  })
})

describe('format', () => {
  it('counts sessions in both languages', () => {
    expect(pl.units.sessions(1)).toBe('1 sesja')
    expect(pl.units.sessions(3)).toBe('3 sesje')
    expect(pl.units.sessions(5)).toBe('5 sesji')
    expect(pl.units.sessions(12)).toBe('12 sesji')
    expect(pl.units.sessions(22)).toBe('22 sesje')
    expect(pl.units.sessions(0)).toBe('0 sesji')
    expect(en.units.sessions(1)).toBe('1 session')
    expect(en.units.sessions(0)).toBe('0 sessions')
    expect(en.units.sessions(22)).toBe('22 sessions')
  })

  it('writes durations', () => {
    expect(splitDuration(125_400)).toEqual({ min: 2, sec: 5 })
    expect(shortDuration(45_000, pl)).toBe('45 s')
    expect(shortDuration(180_000, pl)).toBe('3 min')
    expect(shortDuration(80 * 60_000, pl)).toBe('1 godz. 20 min')
    expect(shortDuration(120 * 60_000, pl)).toBe('2 godz.')
    expect(shortDuration(45_000, en)).toBe('45 s')
    expect(shortDuration(80 * 60_000, en)).toBe('1 h 20 min')
    expect(shortDuration(120 * 60_000, en)).toBe('2 h')
  })

  it('names days', () => {
    const now = new Date(2026, 11, 12, 18, 0).getTime()
    const at = (y: number, m: number, d: number, h = 0) =>
      new Date(y, m, d, h).getTime()
    expect(dayLabel(at(2026, 11, 12, 9), pl, now)).toBe('dziś')
    expect(dayLabel(at(2026, 11, 11, 23), pl, now)).toBe('wczoraj')
    expect(dayLabel(at(2026, 11, 9), pl, now)).toBe('3 dni temu')
    expect(dayLabel(at(2026, 10, 2), pl, now)).toBe('2 lis')
    expect(dayLabel(at(2025, 10, 2), pl, now)).toBe('2 lis 2025')
    expect(dayLabel(at(2026, 11, 12, 9), en, now)).toBe('today')
    expect(dayLabel(at(2026, 11, 11, 23), en, now)).toBe('yesterday')
    expect(dayLabel(at(2026, 11, 9), en, now)).toBe('3 days ago')
    expect(dayLabel(at(2026, 10, 2), en, now)).toBe('2 Nov')
    expect(dayLabel(at(2025, 10, 2), en, now)).toBe('2 Nov 2025')
  })
})
