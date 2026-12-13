// Counts, durations and dates in the stats, in the interface language
import type { Messages } from '../i18n'

// minutes and seconds of a duration, for counting up in two parts
export function splitDuration(ms: number): { min: number; sec: number } {
  const s = Math.max(0, Math.round(ms / 1000))
  return { min: Math.floor(s / 60), sec: s % 60 }
}

// "45 s", "3 min", "1 godz. 20 min" / "1 h 20 min"
export function shortDuration(ms: number, t: Messages): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  const min = Math.round(s / 60)
  if (min < 60) return `${min} min`
  return t.time.hours(Math.floor(min / 60), min % 60)
}

export const percent = (x: number) => `${Math.round(x * 100)}%`

const dayStart = (t: number) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

// "dziś", "wczoraj", "3 dni temu", then "12 gru" (with the year when it differs);
// "today", "yesterday", "3 days ago", "12 Dec"
export function dayLabel(at: number, t: Messages, now = Date.now()): string {
  const days = Math.round((dayStart(now) - dayStart(at)) / 86400000)
  if (days <= 0) return t.time.today
  if (days === 1) return t.time.yesterday
  if (days < 7) return t.time.daysAgo(days)
  const d = new Date(at)
  const year =
    d.getFullYear() === new Date(now).getFullYear() ? null : d.getFullYear()
  return t.time.date(d.getDate(), d.getMonth(), year)
}

export const clockTime = (at: number) => {
  const d = new Date(at)
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}
