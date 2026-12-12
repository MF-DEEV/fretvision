// One practice session: which beats were played and what the microphone and the camera
// said about them. Plain data and arithmetic, so the rules below are easy to test.
//
// Accuracy, precisely:
// - the unit is a beat visit: the cursor playing one beat that has notes (a rest is no
//   visit; a beat played again, e.g. on the next loop pass, is a new visit);
// - a visit can only be judged while the microphone listens: with the mic off nothing
//   is measured, and the summary says so instead of showing a number;
// - the microphone's first verdict on the visit decides: 'hit' is right, 'partial' and
//   'miss' are wrong ('silence' and no pluck at all are no verdict);
// - with no verdict from the microphone, the finger check decides, but only for beats
//   with a fretted note: right if every note looked right at some moment during the
//   visit (the same rule "Czekaj na mnie" uses), wrong if the fingers were seen on the
//   board but never all in place; fingers never seen means no verdict;
// - a visit with no verdict from either is left out of accuracy (it counts towards
//   "judged X of Y" only as one of the Y);
// - accuracy = right / judged; the longest streak counts judged visits in a row that
//   were right, skipping the ones without a verdict;
// - the hardest bars are the ones with the most wrong visits (then the higher share of
//   wrong ones, then the earlier bar); bars without a mistake are not listed.

export type AudioVerdict = 'hit' | 'partial' | 'miss' | 'silence'

export type BeatVisit = {
  id: number // the sound check id of the visit
  beat: number
  bar: number
  fretted: boolean // has a note the fingers can show (fret > 0)
  micLive: boolean // the microphone listened when the visit began
  audio: 'right' | 'wrong' | null
  fingers: 'right' | 'wrong' | null
}

export type VisitResult = 'right' | 'wrong' | null

export function visitResult(v: BeatVisit): VisitResult {
  if (!v.micLive) return null
  return v.audio ?? (v.fretted ? v.fingers : null)
}

export type HardBar = { bar: number; misses: number; judged: number }

export type SessionSummary = {
  visits: number // beat visits with notes
  listened: number // of those, with the microphone on
  judged: number
  right: number
  byMic: number // judged by the microphone
  byFingers: number // judged by the finger check
  accuracy: number | null // right / judged, null when nothing was judged
  streak: number
  hardest: HardBar[]
}

export const HARDEST_SHOWN = 3

export function summarize(visits: readonly BeatVisit[]): SessionSummary {
  let judged = 0
  let right = 0
  let byMic = 0
  let byFingers = 0
  let listened = 0
  let run = 0
  let streak = 0
  const bars = new Map<number, HardBar>()
  for (const v of visits) {
    if (v.micLive) listened++
    const r = visitResult(v)
    if (r === null) continue
    judged++
    if (v.audio !== null) byMic++
    else byFingers++
    const b = bars.get(v.bar) ?? { bar: v.bar, misses: 0, judged: 0 }
    b.judged++
    if (r === 'right') {
      right++
      run++
      streak = Math.max(streak, run)
    } else {
      b.misses++
      run = 0
    }
    bars.set(v.bar, b)
  }
  const hardest = [...bars.values()]
    .filter((b) => b.misses > 0)
    .sort(
      (a, b) =>
        b.misses - a.misses ||
        b.misses / b.judged - a.misses / a.judged ||
        a.bar - b.bar,
    )
    .slice(0, HARDEST_SHOWN)
  return {
    visits: visits.length,
    listened,
    judged,
    right,
    byMic,
    byFingers,
    accuracy: judged ? right / judged : null,
    streak,
    hardest,
  }
}

const MAX_VISITS = 20000 // a few hours of dense playing; older visits are dropped

// Collects the visits of one session as the practice screen reports them
export class SessionRecorder {
  visits: BeatVisit[] = []
  playMs = 0
  fullPasses = 0 // loop passes that went through every beat of the loop
  private byId = new Map<number, BeatVisit>()
  private open: BeatVisit | null = null
  private passBeats = new Set<number>()

  get empty() {
    return this.visits.length === 0 && this.playMs === 0
  }

  // the cursor reached a beat while playing; the same id again is the same visit
  visit(v: Omit<BeatVisit, 'audio' | 'fingers'>) {
    if (this.open?.id === v.id) return
    const known = this.byId.get(v.id)
    if (known) {
      this.open = known
      this.passBeats.add(known.beat)
      return
    }
    const visit: BeatVisit = { ...v, audio: null, fingers: null }
    this.visits.push(visit)
    this.byId.set(v.id, visit)
    this.passBeats.add(v.beat)
    this.open = visit
    if (this.visits.length > MAX_VISITS) {
      const old = this.visits.shift()!
      this.byId.delete(old.id)
    }
  }

  // no beat is being played (paused, or between songs)
  close() {
    this.open = null
  }

  // a sound check result; only the first verdict of a visit counts
  audio(id: number, verdict: AudioVerdict) {
    const v = this.byId.get(id)
    if (!v || v.audio !== null || verdict === 'silence') return
    v.audio = verdict === 'hit' ? 'right' : 'wrong'
  }

  // one look at the fingers during the open visit: ready = every note in place,
  // seen = a fingertip of the fretting hand was on the board
  fingers(ready: boolean, seen: boolean) {
    const v = this.open
    if (!v || !v.fretted || v.fingers === 'right') return
    if (ready) v.fingers = 'right'
    else if (seen) v.fingers = 'wrong'
  }

  addTime(ms: number) {
    if (ms > 0 && Number.isFinite(ms)) this.playMs += ms
  }

  // The loop went back to its start: the pass was full if it played every beat with
  // notes in the loop (loopBeats). Call it before the visit of the beat wrapped onto.
  wrap(loopBeats: readonly number[]) {
    if (loopBeats.length && loopBeats.every((b) => this.passBeats.has(b)))
      this.fullPasses++
    this.passBeats = new Set()
  }

  // the loop changed or the cursor jumped: the pass so far is no longer whole
  breakPass() {
    this.passBeats = new Set()
  }

  summary(): SessionSummary {
    return summarize(this.visits)
  }

  reset() {
    this.visits = []
    this.byId.clear()
    this.open = null
    this.playMs = 0
    this.fullPasses = 0
    this.passBeats = new Set()
  }
}
