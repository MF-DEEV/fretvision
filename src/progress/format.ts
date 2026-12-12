// Polish wording for counts, durations and dates in the stats

// "1 sesja", "2 sesje", "5 sesji"
export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n)
  if (a === 1) return one
  const last = a % 10
  const teen = a % 100 >= 12 && a % 100 <= 14
  return last >= 2 && last <= 4 && !teen ? few : many
}

export const counted = (n: number, one: string, few: string, many: string) =>
  `${n} ${plural(n, one, few, many)}`

// minutes and seconds of a duration, for counting up in two parts
export function splitDuration(ms: number): { min: number; sec: number } {
  const s = Math.max(0, Math.round(ms / 1000))
  return { min: Math.floor(s / 60), sec: s % 60 }
}

// "45 s", "3 min", "1 godz. 20 min"
export function shortDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  const min = Math.round(s / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const rest = min % 60
  return rest ? `${h} godz. ${rest} min` : `${h} godz.`
}

export const percent = (x: number) => `${Math.round(x * 100)}%`

const MONTHS = [
  'sty',
  'lut',
  'mar',
  'kwi',
  'maj',
  'cze',
  'lip',
  'sie',
  'wrz',
  'paź',
  'lis',
  'gru',
]

const dayStart = (t: number) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

// "dziś", "wczoraj", "3 dni temu", then "12 gru" (with the year when it differs)
export function dayLabel(at: number, now = Date.now()): string {
  const days = Math.round((dayStart(now) - dayStart(at)) / 86400000)
  if (days <= 0) return 'dziś'
  if (days === 1) return 'wczoraj'
  if (days < 7) return `${days} dni temu`
  const d = new Date(at)
  const year =
    d.getFullYear() === new Date(now).getFullYear() ? '' : ` ${d.getFullYear()}`
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year}`
}

export const clockTime = (at: number) => {
  const d = new Date(at)
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}
