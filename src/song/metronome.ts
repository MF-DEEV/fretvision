// Metronome and count-in clicks with Web Audio. The practice clock decides when; this
// only looks a little ahead and books each click on the audio timeline, so the clicks
// stay exact even when a frame is late.
import type { Click, PracticeClock } from './clock'

export const LOOKAHEAD_MS = 120
export const INTERVAL_MS = 25

type Stamp = { contextTime: number; performanceTime: number }

// Audio time (s) at which a click due at wall time `wall` (ms) must start. The output
// timestamp pairs the context clock with performance.now(), so the click is heard when
// the cursor gets there; before the first output the current time is the best guess.
export function audioTimeFor(
  wall: number,
  stamp: Stamp | null,
  fallback: { currentTime: number; now: number },
): number {
  if (stamp && stamp.performanceTime > 0)
    return stamp.contextTime + (wall - stamp.performanceTime) / 1000
  return fallback.currentTime + (wall - fallback.now) / 1000
}

// Clicks not booked yet: later than the last one booked (each click is booked once)
export function newClicks(clicks: Click[], lastBooked: number): Click[] {
  return clicks.filter((c) => c.wall > lastBooked + 1)
}

export type Booked = { wall: number; audioTime: number; accent: boolean }

export class Metronome {
  private ctx: AudioContext | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private lastBooked = -Infinity
  private epoch = -1
  private pending: { node: OscillatorNode; at: number }[] = []
  private clock: PracticeClock
  onBook: ((b: Booked) => void) | null = null

  constructor(clock: PracticeClock) {
    this.clock = clock
  }

  // needs a user gesture the first time (browsers keep audio locked until then)
  private context(): AudioContext | null {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' })
      } catch {
        return null
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  // call on a key press or click that may need sound soon (unlocks audio)
  prime() {
    if (this.clock.metronome || this.clock.countInEnabled) this.context()
  }

  start() {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), INTERVAL_MS)
    this.tick()
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.cancel()
  }

  private cancel() {
    const now = this.ctx?.currentTime ?? 0
    for (const p of this.pending)
      if (p.at > now)
        try {
          p.node.stop()
        } catch {
          // already stopped
        }
    this.pending = []
    this.lastBooked = -Infinity
  }

  tick(wall = performance.now()) {
    const clock = this.clock
    if (clock.epoch !== this.epoch) {
      this.cancel()
      this.epoch = clock.epoch
    }
    if (!clock.playing) return
    const clicks = newClicks(
      clock.upcomingClicks(wall, LOOKAHEAD_MS),
      this.lastBooked,
    )
    if (!clicks.length) return
    const ctx = this.context()
    if (!ctx) return
    const stamp = ctx.getOutputTimestamp?.() as Stamp | undefined
    const fallback = { currentTime: ctx.currentTime, now: wall }
    for (const c of clicks) {
      const at = Math.max(
        ctx.currentTime,
        audioTimeFor(c.wall, stamp ?? null, fallback),
      )
      this.click(ctx, at, c.accent)
      this.lastBooked = c.wall
      this.onBook?.({ wall: c.wall, audioTime: at, accent: c.accent })
    }
    const now = ctx.currentTime
    this.pending = this.pending.filter((p) => p.at > now - 0.1)
  }

  // a short woodblock-like blip, higher and louder on beat one
  private click(ctx: AudioContext, at: number, accent: boolean) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(accent ? 1760 : 1175, at)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(accent ? 0.6 : 0.35, at + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05)
    osc.connect(gain).connect(ctx.destination)
    osc.start(at)
    osc.stop(at + 0.06)
    this.pending.push({ node: osc, at })
  }

  dispose() {
    this.stop()
    void this.ctx?.close()
    this.ctx = null
  }
}
