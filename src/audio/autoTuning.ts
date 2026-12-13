// Learns a guitar's offset from the tab (skipped calibration, capo) from judged plucks
import type { HeardPitch, Verdict } from './detector'
import type { Tuning } from './tuning'

export type JudgedPluck = {
  verdict: Verdict
  expected: readonly number[] // MIDI the detector listened for
  heard: readonly HeardPitch[] // what started at the pluck
}

export type OffsetGuess = {
  semitones: number // to add to every string of the current tuning
  cents: number // to add to the current cents
  plucks: number // how many plucks it explains
  notes: number // ... with how many different expected notes
  sure: boolean // several different notes agree: safe to apply without asking
  // latest such pluck: what the tab asked for and what sounded
  example: { expected: number; heard: number } | null
}

export type WatchOptions = {
  window?: number // plucks remembered
  maxShift?: number // largest interval considered, semitones
  minLevel?: number // a heard pitch must have this share of the pluck
  minPlucks?: number // plucks one interval must explain to be suggested
  surePlucks?: number // ... to be applied without asking
  sureNotes?: number // ... coming from this many different expected notes
  centsPlucks?: number // hits needed before the cents are corrected
  centsMin?: number // smallest cents drift worth correcting
  hintPlucks?: number // plucks of one replayed note before hinting at the tuning
}

type Vote = { n: number; keys: Set<string>; cents: number[] }

type Seen = {
  key: string
  low: number // lowest expected pitch
  hit: boolean
  shifts: Map<number, number[]> // interval -> cents of the pitches it matched
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2
    ? s[s.length >> 1]
    : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

export class TuningWatch {
  private seen: Seen[] = []
  private hitCents: number[] = []
  private readonly o: Required<WatchOptions>

  constructor(o: WatchOptions = {}) {
    this.o = {
      window: 12,
      maxShift: 7,
      minLevel: 0.15,
      minPlucks: 3,
      surePlucks: 4,
      sureNotes: 3,
      centsPlucks: 12,
      centsMin: 15,
      hintPlucks: 4,
      ...o,
    }
  }

  reset(): void {
    this.seen = []
    this.hitCents = []
  }

  // One judged pluck; returns a guess once the plucks agree on an offset
  add(p: JudgedPluck): OffsetGuess | null {
    if (p.verdict === 'silence' || !p.expected.length) return null
    const heard = p.heard.filter((h) => h.level >= this.o.minLevel)
    const hit = p.verdict === 'hit'
    if (!heard.length && !hit) return null
    const byMidi = new Map(heard.map((h) => [h.midi, h]))
    const loudest = heard.reduce<HeardPitch | null>(
      (a, h) => (!a || h.level > a.level ? h : a),
      null,
    )
    const shifts = new Map<number, number[]>()
    const { maxShift } = this.o
    // explains a miss: the loudest pitch and every expected note moved by it were heard
    if (!hit && loudest)
      for (let d = -maxShift; d <= maxShift; d++) {
        if (d === 0 || !p.expected.includes(loudest.midi - d)) continue
        const matched = p.expected
          .map((e) => byMidi.get(e + d))
          .filter((h): h is HeardPitch => !!h)
        if (matched.length < p.expected.length) continue
        shifts.set(
          d,
          matched.flatMap((h) => (h.cents === null ? [] : [h.cents])),
        )
      }
    if (hit)
      for (const e of p.expected) {
        const c = byMidi.get(e)?.cents
        if (c !== null && c !== undefined) this.hitCents.push(c)
      }
    while (this.hitCents.length > 2 * this.o.centsPlucks) this.hitCents.shift()
    this.seen.push({
      key: [...p.expected].sort((a, b) => a - b).join(','),
      low: Math.min(...p.expected),
      hit,
      shifts,
    })
    if (this.seen.length > this.o.window) this.seen.shift()
    return this.guess()
  }

  private guess(): OffsetGuess | null {
    const votes = new Map<number, Vote>()
    for (const s of this.seen)
      for (const [d, cents] of s.shifts) {
        const v = votes.get(d) ?? { n: 0, keys: new Set(), cents: [] }
        v.n++
        v.keys.add(s.key)
        v.cents.push(...cents)
        votes.set(d, v)
      }
    // plucks something accounts for: hits, or misses some interval explains
    const told = this.seen.filter((s) => s.hit || s.shifts.size).length
    const hits = this.seen.filter((s) => s.hit).length
    let best: [number, Vote] | null = null
    let tie = false
    for (const [d, v] of votes) {
      if (!best || v.n > best[1].n) {
        best = [d, v]
        tie = false
      } else if (v.n === best[1].n) tie = true
    }
    // one interval explaining half the recent plucks and well more than the hits
    if (best && !tie) {
      const [d, v] = best
      const n = Math.max(this.o.minPlucks, 1.5 * hits, 0.5 * told)
      const sure = v.n >= this.o.surePlucks && v.keys.size >= this.o.sureNotes
      // asking or hinting only while nothing is hit, one note only after a few tries
      const quiet = hits === 0 && (v.keys.size > 1 || v.n >= this.o.hintPlucks)
      if (v.n >= n && (sure || quiet)) {
        const last = this.seen.findLast((s) => s.shifts.has(d))
        return {
          semitones: d,
          cents: v.cents.length ? Math.round(median(v.cents)) : 0,
          plucks: v.n,
          notes: v.keys.size,
          sure,
          example: last ? { expected: last.low, heard: last.low + d } : null,
        }
      }
    }
    // the right notes, consistently sharp or flat: correct the cents
    if (hits > 0.5 * told && this.hitCents.length >= this.o.centsPlucks) {
      const c = Math.round(median(this.hitCents))
      if (Math.abs(c) >= this.o.centsMin)
        return {
          semitones: 0,
          cents: c,
          plucks: this.hitCents.length,
          notes: 0,
          sure: true,
          example: null,
        }
    }
    return null
  }
}

// The tuning moved by semitones and cents; cents past 50 roll into the next semitone
export function transposeTuning(
  t: Tuning,
  semitones: number,
  cents = 0,
): Tuning {
  let total = t.cents + cents
  let shift = semitones
  while (total > 50) {
    total -= 100
    shift++
  }
  while (total < -50) {
    total += 100
    shift--
  }
  return { open: t.open.map((m) => m + shift), cents: Math.round(total) }
}
