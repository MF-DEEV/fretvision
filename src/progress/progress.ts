// Practice history per song, stored on this device: small, versioned, and only what was
// really measured (see session.ts for how a session is judged)
import { loadString, saveString } from '../media/storage'
import { createStore, useStore } from '../settings/store'
import type { SessionSummary } from './session'

export type SessionEnd = 'song' | 'loop' | 'stop' // played to the end, a loop, stopped

export type SessionRecord = {
  at: number // when it ended (epoch ms)
  ms: number // time spent playing
  tempo: number // percent of the written tempo
  visits: number
  judged: number
  right: number
  streak: number
  loop: [number, number] | null // first and last bar
  end: SessionEnd
}

export type SongProgress = {
  sessions: number
  totalMs: number
  best: number | null // best accuracy (0..1) of a session with enough judged beats
  lastAt: number
  recent: SessionRecord[] // newest first
}

export type ProgressData = {
  v: typeof PROGRESS_VERSION
  songs: Record<string, SongProgress>
}

export const PROGRESS_KEY = 'fretvision.progress'
export const PROGRESS_VERSION = 1
export const RECENT_KEPT = 10
// a best accuracy from a handful of beats says little, so it needs this many judged
export const MIN_JUDGED_FOR_BEST = 8
// shorter sessions (a click on play and back) are not worth a record
export const MIN_SESSION_MS = 5000

export const emptyProgress = (): ProgressData => ({
  v: PROGRESS_VERSION,
  songs: {},
})

export const accuracyOf = (r: Pick<SessionRecord, 'judged' | 'right'>) =>
  r.judged > 0 ? r.right / r.judged : null

const isNum = (v: unknown, min = 0): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min
const isInt = (v: unknown, min = 0): v is number =>
  isNum(v, min) && Number.isInteger(v)

function parseRecord(raw: unknown): SessionRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (
    !isNum(r.at) ||
    !isNum(r.ms) ||
    !isNum(r.tempo, 1) ||
    !isInt(r.visits) ||
    !isInt(r.judged) ||
    !isInt(r.right) ||
    !isInt(r.streak) ||
    r.judged > r.visits ||
    r.right > r.judged ||
    r.streak > r.right
  )
    return null
  const loop =
    Array.isArray(r.loop) &&
    r.loop.length === 2 &&
    isInt(r.loop[0], 1) &&
    isInt(r.loop[1], 1)
      ? ([r.loop[0], r.loop[1]] as [number, number])
      : null
  const end: SessionEnd = r.end === 'song' || r.end === 'loop' ? r.end : 'stop'
  return {
    at: r.at,
    ms: r.ms,
    tempo: r.tempo,
    visits: r.visits,
    judged: r.judged,
    right: r.right,
    streak: r.streak,
    loop,
    end,
  }
}

function parseSong(raw: unknown): SongProgress | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  if (!isInt(s.sessions, 1) || !isNum(s.totalMs) || !isNum(s.lastAt))
    return null
  const best = isNum(s.best) && s.best <= 1 ? s.best : null
  const recent = (Array.isArray(s.recent) ? s.recent : [])
    .map(parseRecord)
    .filter((r): r is SessionRecord => r !== null)
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT_KEPT)
  return {
    sessions: s.sessions,
    totalMs: s.totalMs,
    best,
    lastAt: s.lastAt,
    recent,
  }
}

// Unknown or newer versions start empty instead of being misread; broken songs and
// sessions are dropped one by one, the rest is kept
export function parseProgress(raw: string | null): ProgressData {
  if (!raw) return emptyProgress()
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return emptyProgress()
  }
  if (!data || typeof data !== 'object') return emptyProgress()
  const d = data as Record<string, unknown>
  if (d.v !== PROGRESS_VERSION || !d.songs || typeof d.songs !== 'object')
    return emptyProgress()
  const songs: Record<string, SongProgress> = {}
  for (const [id, value] of Object.entries(d.songs)) {
    const song = parseSong(value)
    if (song) songs[id] = song
  }
  return { v: PROGRESS_VERSION, songs }
}

export const serializeProgress = (p: ProgressData) => JSON.stringify(p)

export function recordOf(
  summary: SessionSummary,
  info: {
    at: number
    ms: number
    tempo: number
    loop: [number, number] | null
    end: SessionEnd
  },
): SessionRecord {
  return {
    ...info,
    ms: Math.round(info.ms),
    visits: summary.visits,
    judged: summary.judged,
    right: summary.right,
    streak: summary.streak,
  }
}

// adds a finished session to a song's history (pure: returns new objects)
export function addSession(
  data: ProgressData,
  songId: string,
  r: SessionRecord,
): ProgressData {
  const prev = data.songs[songId]
  const acc = r.judged >= MIN_JUDGED_FOR_BEST ? accuracyOf(r) : null
  const best =
    acc === null ? (prev?.best ?? null) : Math.max(acc, prev?.best ?? 0)
  const song: SongProgress = {
    sessions: (prev?.sessions ?? 0) + 1,
    totalMs: (prev?.totalMs ?? 0) + r.ms,
    best,
    lastAt: Math.max(prev?.lastAt ?? 0, r.at),
    recent: [r, ...(prev?.recent ?? [])]
      .sort((a, b) => b.at - a.at)
      .slice(0, RECENT_KEPT),
  }
  return { ...data, songs: { ...data.songs, [songId]: song } }
}

export const progressStore = createStore<ProgressData>(
  () => parseProgress(loadString(PROGRESS_KEY)),
  (p) => saveString(PROGRESS_KEY, serializeProgress(p)),
)

export const useProgress = () => useStore(progressStore)

export function saveSession(songId: string, r: SessionRecord) {
  progressStore.set((p) => addSession(p, songId, r))
}

// every song's recent sessions, newest first
export function recentSessions(
  data: ProgressData,
  limit = 8,
): (SessionRecord & { songId: string })[] {
  return Object.entries(data.songs)
    .flatMap(([songId, s]) => s.recent.map((r) => ({ ...r, songId })))
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
}
