// The practice clock: the one source of truth for where the song is. No React, no DOM,
// every method takes the wall time (performance.now()) so tests can drive it by hand.
import { barEndMs, barStartMs, beatAt, type Song } from './score'

export type LoopRange = { first: number; last: number } // 1-based bars, inclusive
export type ClockPhase = 'paused' | 'counting' | 'playing'
export type Click = { wall: number; accent: boolean; countIn: boolean }
export type CountIn = { beat: number; of: number } // beat is 1-based

const EPS = 1e-6
const MAX_SEGMENTS = 64 // loop wraps handled in one step, guards against tiny loops
// a click due this long ago still sounds (the scheduler may first look a frame late,
// e.g. right after the start, and a late downbeat beats a missing one)
export const LATE_MS = 40

// Metronome grid: one click per beat of the time signature, accent on beat one
export function clickGrid(song: Song): { ms: number; accent: boolean }[] {
  const quarter = 60000 / song.tempo
  const out: { ms: number; accent: boolean }[] = []
  for (const m of song.measures) {
    const len = (quarter * 4) / m.denominator
    for (let k = 0; k < m.numerator; k++) {
      const ms = m.startMs + k * len
      if (ms >= m.startMs + m.durationMs - EPS) break // short pickup bar
      out.push({ ms, accent: k === 0 })
    }
  }
  return out
}

export class PracticeClock {
  song: Song | null = null
  time = 0 // song ms
  phase: ClockPhase = 'paused'
  rate = 1 // tempo as a fraction of the written one
  loop: LoopRange | null = null
  waitMode = false
  countInEnabled = false
  metronome = false
  holding: number | null = null // beat the clock waits on in wait mode
  epoch = 0 // bumped on every jump, so clicks already scheduled can be dropped
  // at the end of the song (outside a loop): stop and go back to the top instead of
  // starting over on its own
  stopAtEnd = false
  ends = 0 // times the song played to its end and stopped (stopAtEnd)
  wraps = 0 // times playing went from the loop end (or song end) back to the start

  private released = -1 // beat confirmed last, so the clock does not wait on it again
  private lastWall: number | null = null
  private countStart = 0
  private countBeats = 0
  private countBeatMs = 0
  private grid: { ms: number; accent: boolean }[] = []

  setSong(song: Song | null) {
    this.song = song
    this.grid = song ? clickGrid(song) : []
    this.time = song?.beats[0]?.startMs ?? 0
    this.phase = 'paused'
    this.loop = null
    this.holding = null
    this.released = -1
    this.lastWall = null
    this.epoch++
  }

  get playing() {
    return this.phase !== 'paused'
  }

  // song length, or 0 when there is nothing to play
  private get length() {
    return this.song?.beats.length ? this.song.lengthMs : 0
  }

  loopMs(): { start: number; end: number } | null {
    if (!this.loop || !this.song) return null
    return {
      start: barStartMs(this.song, this.loop.first),
      end: barEndMs(this.song, this.loop.last),
    }
  }

  // where playing from t stops: the loop end while inside the loop, else the song end
  private segmentEnd(t: number): number {
    const loop = this.loopMs()
    if (loop && t < loop.end - EPS) return loop.end
    return this.length
  }

  private wrapTarget(): number {
    return this.loopMs()?.start ?? this.song?.beats[0]?.startMs ?? 0
  }

  // first beat with notes at or after t, before end, not confirmed yet
  private holdTarget(t: number, end: number, released: number) {
    const song = this.song
    if (!song) return null
    let i = Math.max(0, beatAt(song, t))
    if (song.beats[i] && song.beats[i].startMs < t - EPS) i++
    for (; i < song.beats.length; i++) {
      const b = song.beats[i]
      if (b.startMs >= end - EPS) return null
      if (i > released && b.notes.length) return b
    }
    return null
  }

  private quarterWallMs() {
    return 60000 / ((this.song?.tempo ?? 120) * this.rate)
  }

  // Moves the song forward to wall time `wall`. Older or equal times are ignored, so
  // every frame loop can call it with its own timestamp.
  advance(wall: number) {
    if (this.lastWall === null) this.lastWall = wall
    if (wall <= this.lastWall) return
    let from = this.lastWall
    this.lastWall = wall
    if (this.phase === 'counting') {
      const end = this.countStart + this.countBeats * this.countBeatMs
      if (wall < end) return
      this.phase = 'playing'
      from = end
      this.settle()
    }
    if (this.phase !== 'playing' || this.holding !== null) return
    this.run((wall - from) * this.rate)
  }

  private run(songMs: number) {
    let remaining = songMs
    for (let n = 0; remaining > EPS && n < MAX_SEGMENTS; n++) {
      const end = this.segmentEnd(this.time)
      if (end <= 0) return
      const hold = this.waitMode
        ? this.holdTarget(this.time, end, this.released)
        : null
      const stop = hold ? hold.startMs : end
      if (this.time + remaining < stop - EPS) {
        this.time += remaining
        return
      }
      remaining -= Math.max(0, stop - this.time)
      this.time = stop
      if (hold) {
        this.holding = hold.index
        return
      }
      const loop = this.loopMs()
      const atLoopEnd = !!loop && Math.abs(end - loop.end) < EPS
      this.time = this.wrapTarget()
      this.released = -1
      if (this.stopAtEnd && !atLoopEnd) {
        this.phase = 'paused'
        this.holding = null
        this.ends++
        this.epoch++
        return
      }
      this.wraps++
    }
  }

  // in wait mode, stop right away when the clock already sits on a beat to play
  private settle() {
    this.holding = null
    if (!this.waitMode || this.phase !== 'playing') return
    const hold = this.holdTarget(
      this.time,
      this.segmentEnd(this.time),
      this.released,
    )
    if (hold && hold.startMs <= this.time + EPS) {
      this.time = hold.startMs
      this.holding = hold.index
    }
  }

  play(wall: number) {
    if (!this.length || this.phase !== 'paused') return
    this.lastWall = wall
    this.epoch++
    if (this.countInEnabled && this.song) {
      const bar = this.song.measures[this.currentBar() - 1]
      this.countBeats = bar?.numerator ?? 4
      this.countBeatMs = (this.quarterWallMs() * 4) / (bar?.denominator ?? 4)
      this.countStart = wall
      this.phase = 'counting'
      return
    }
    this.phase = 'playing'
    this.settle()
  }

  pause(wall: number) {
    this.advance(wall)
    this.phase = 'paused'
    this.holding = null
    this.epoch++
  }

  toggle(wall: number) {
    if (this.playing) this.pause(wall)
    else this.play(wall)
  }

  seek(ms: number, wall: number) {
    if (!this.song || !this.length) return
    this.advance(wall)
    this.time = Math.min(this.length - 1, Math.max(0, ms))
    this.released = -1
    this.epoch++
    this.settle()
  }

  seekBar(bar: number, wall: number) {
    if (this.song) this.seek(barStartMs(this.song, bar), wall)
  }

  // previous / next beat, like the arrow keys
  step(dir: 1 | -1, wall: number) {
    const song = this.song
    if (!song?.beats.length) return
    this.advance(wall)
    const i = this.currentBeat()
    const j = Math.min(song.beats.length - 1, Math.max(0, i + dir))
    this.seek(song.beats[j].startMs, wall)
  }

  setLoop(range: LoopRange | null, wall: number) {
    this.advance(wall)
    const song = this.song
    this.epoch++
    if (!range || !song) {
      this.loop = null
      return
    }
    const clamp = (b: number) => Math.min(song.bars, Math.max(1, Math.round(b)))
    const a = clamp(range.first)
    const b = clamp(range.last)
    this.loop = { first: Math.min(a, b), last: Math.max(a, b) }
    const loop = this.loopMs()!
    if (this.time < loop.start - EPS || this.time >= loop.end - EPS)
      this.seek(loop.start, wall)
  }

  setTempo(pct: number, wall: number) {
    this.advance(wall)
    const rate = pct / 100
    if (rate === this.rate) return
    if (this.phase === 'counting') {
      // keep the count-in where it is, in beats
      const done = (wall - this.countStart) / this.countBeatMs
      this.countBeatMs *= this.rate / rate
      this.countStart = wall - done * this.countBeatMs
    }
    this.rate = rate
    this.epoch++
  }

  setWaitMode(on: boolean, wall: number) {
    this.advance(wall)
    this.waitMode = on
    this.released = -1
    this.epoch++
    this.settle()
  }

  setCountIn(on: boolean) {
    this.countInEnabled = on
  }

  setMetronome(on: boolean) {
    this.metronome = on
    this.epoch++
  }

  // The beat the player was asked for has been played: go on. False when not waiting.
  confirmBeat(wall: number): boolean {
    this.advance(wall)
    if (this.holding === null) return false
    this.released = this.holding
    this.holding = null
    this.lastWall = wall
    return true
  }

  currentBeat(): number {
    if (!this.song?.beats.length) return 0
    return this.holding ?? Math.max(0, beatAt(this.song, this.time))
  }

  currentBar(): number {
    return this.song?.beats[this.currentBeat()]?.bar ?? 1
  }

  countIn(wall: number): CountIn | null {
    if (this.phase !== 'counting') return null
    const beat = Math.floor((wall - this.countStart) / this.countBeatMs) + 1
    return {
      beat: Math.min(this.countBeats, Math.max(1, beat)),
      of: this.countBeats,
    }
  }

  // a copy moved to `wall`, for looking ahead without touching this clock
  private at(wall: number): PracticeClock {
    const c = Object.assign(new PracticeClock(), this)
    c.advance(wall)
    return c
  }

  // Clicks due in [wall - LATE_MS, wall + horizon]: the count-in, then (metronome on) every beat
  // of the bar, across loop wraps, up to where wait mode will hold.
  upcomingClicks(wall: number, horizon: number): Click[] {
    if (!this.song || this.phase === 'paused') return []
    const c = this.at(wall)
    const out: Click[] = []
    const until = wall + horizon
    let w = wall
    if (c.phase === 'counting') {
      for (let k = 0; k < c.countBeats; k++) {
        const at = c.countStart + k * c.countBeatMs
        if (at >= wall - LATE_MS && at <= until)
          out.push({ wall: at, accent: k === 0, countIn: true })
      }
      w = c.countStart + c.countBeats * c.countBeatMs
    } else if (c.holding !== null) return out
    if (!c.metronome || w > until) return out

    let t = c.time
    let released = c.released
    // a beat just confirmed already clicked when the clock arrived on it
    const skip =
      c.phase === 'playing' && released >= 0
        ? (this.song.beats[released]?.startMs ?? NaN)
        : NaN
    for (let n = 0; n < MAX_SEGMENTS; n++) {
      const end = c.segmentEnd(t)
      if (end <= 0) break
      const hold = c.waitMode ? c.holdTarget(t, end, released) : null
      const stop = hold ? hold.startMs : end
      const late = n === 0 && c.phase === 'playing' ? LATE_MS * c.rate : 0
      for (const g of c.grid) {
        if (g.ms < t - late - EPS) continue
        if (hold ? g.ms > stop + EPS : g.ms >= stop - EPS) break
        const at = w + (g.ms - t) / c.rate
        if (at > until) break
        if (n === 0 && Math.abs(g.ms - skip) < EPS) continue
        if (at >= wall - LATE_MS - EPS)
          out.push({ wall: at, accent: g.accent, countIn: false })
      }
      const stopWall = w + (stop - t) / c.rate
      if (hold || stopWall > until) break
      const loop = c.loopMs()
      if (c.stopAtEnd && !(loop && Math.abs(end - loop.end) < EPS)) break
      w = stopWall
      t = c.wrapTarget()
      released = -1
    }
    return out
  }
}
