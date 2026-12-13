// Offline replay of the live tracker over recorded clips, scored against the labels
//   bun scripts/track-replay.ts --det <dir> [--clips IMG_4310,IMG_4313] [--seg IMG_4310:35-50]
//     [--follow-ms 25] [--search-ms 140] [--json out.json] [--tracker src/vision/tracker.ts]
//     [--rounds n] [--scale 0.6667]
// Frames come from ml/data/proxy/<clip>.mp4 (1080p30) through ffmpeg, the network's guesses
// from ml/detect_clip.py (<det>/<clip>.json). Time is simulated: a step costs follow-ms or
// search-ms, and the next frame is the first one shown after it ends, as in the app.
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Vec2 } from '../src/geometry/fretboard.ts'
import { cpuWarp } from '../src/vision/refine.ts'
import type { TrackPhase, TrackResult } from '../src/vision/tracker.ts'

const ROOT = resolve(import.meta.dirname, '..')
const DATA = join(ROOT, 'ml', 'data')
const FPS = 30
const LABEL_STEP = 3 // proxy frames per label (labels every 0.1 s)
const FRAME_RIGHT = 0.9 // evaluate.py: share of visible points on their own fret
const MOTION_PX_S = 150 // a label frame this fast is motion
const MOTION_PAD = 5 // labels (0.5 s) around motion that count as the motion window
const OFF_PX = 6 // a locked frame whose median point error is above this is off (~2 mm)
// consecutive labels here flip between two fret assignments (the neck's size jumps by
// a semitone ratio back and forth), so they cannot judge frets
const UNRELIABLE = new Set(['IMG_4312'])

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : def
}

type Label = { pts: Vec2[]; vis: boolean[]; sure: boolean }
type Step = {
  frame: number
  done: number // ms, when the result reaches the screen
  phase: TrackPhase
  nut: string | null
  miss: string | null
  searched: boolean
  warps: number // rectified views the step asked for (the main cost of a step)
  ms: number // CPU time of the step here
  right: boolean | null // on a sure label frame while locked: right frets?
  err: number | null // and the median point error, px
}

function loadLabels(clip: string): Map<number, Label> {
  const out = new Map<number, Label>()
  const dir = join(DATA, 'labels', clip)
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue
    const l = JSON.parse(readFileSync(join(dir, f), 'utf8'))
    if (l.status !== 'labeled' || l.points.length !== 26) continue
    out.set(l.t, {
      pts: l.points.map((p: number[]) => [p[0], p[1]] as Vec2),
      vis: l.points.map((p: number[]) => p[2] > 0),
      sure: l.source === 'manual' || l.reviewed || l.quality !== null,
    })
  }
  return out
}

// t -> median point speed (px/s) from the labels 0.1 s before and after
function speeds(labels: Map<number, Label>): Map<number, number> {
  const out = new Map<number, number>()
  for (const t of labels.keys()) {
    const a = labels.get(t - 1)
    const b = labels.get(t + 1)
    if (!a || !b) continue
    const d = a.pts
      .map((p, i) => Math.hypot(p[0] - b.pts[i][0], p[1] - b.pts[i][1]))
      .sort((x, y) => x - y)
    out.set(t, d[13] / 0.2)
  }
  return out
}

function medianError(pts: Vec2[], lab: Label): number {
  const e = pts
    .map((p, i) => Math.hypot(p[0] - lab.pts[i][0], p[1] - lab.pts[i][1]))
    .filter((_, i) => lab.vis[i])
    .sort((a, b) => a - b)
  return e.length ? e[e.length >> 1] : 0
}

// right frets as in evaluate.py: each visible point closer than half a fret spacing
function rightFrets(pts: Vec2[], lab: Label): boolean {
  let n = 0
  let ok = 0
  for (let i = 0; i < 26; i++) {
    if (!lab.vis[i]) continue
    const sp = Math.min(
      ...[i - 2, i + 2]
        .filter((j) => j >= 0 && j < 26)
        .map((j) =>
          Math.hypot(
            lab.pts[i][0] - lab.pts[j][0],
            lab.pts[i][1] - lab.pts[j][1],
          ),
        ),
    )
    const e = Math.hypot(pts[i][0] - lab.pts[i][0], pts[i][1] - lab.pts[i][1])
    n++
    if (e < 0.5 * sp) ok++
  }
  return n > 0 && ok / n >= FRAME_RIGHT
}

// RGBA frames of the proxy from frame `from` on, one at a time
async function* frames(
  clip: string,
  from: number,
  to: number,
  w: number,
  h: number,
) {
  const size = w * h * 4
  const ff = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-ss',
      String(from / FPS),
      '-i',
      join(DATA, 'proxy', `${clip}.mp4`),
      '-frames:v',
      String(to - from),
      '-vf',
      `scale=${w}:${h}`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-',
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  )
  let buf = Buffer.alloc(size)
  let fill = 0
  let index = from
  for await (const chunk of ff.stdout as AsyncIterable<Buffer>) {
    let off = 0
    while (off < chunk.length) {
      const n = Math.min(size - fill, chunk.length - off)
      chunk.copy(buf, fill, off, off + n)
      fill += n
      off += n
      if (fill === size) {
        yield { index, data: new Uint8Array(buf.buffer, buf.byteOffset, size) }
        index++
        buf = Buffer.alloc(size)
        fill = 0
      }
    }
  }
}

type TrackerCtor = new (
  detect: () => Promise<Vec2[] | null>,
  rounds?: number,
  now?: () => number,
) => {
  step: (w: ReturnType<typeof cpuWarp>) => Promise<TrackResult>
  locked: boolean
  miss?: string | null
}

async function replay(
  Tracker: TrackerCtor,
  clip: string,
  det: { width: number; height: number; points: (Vec2[] | null)[] },
  from: number,
  to: number,
  cost: { follow: number; search: number },
  labels: Map<number, Label>,
  rounds: number | undefined,
  scale: number,
) {
  let simT = 0
  // the frames, the guesses and the results live at `scale`, the labels at 1080p
  const tracker = new Tracker(
    async () =>
      det.points[cur]?.map(([x, y]): Vec2 => [x * scale, y * scale]) ?? null,
    rounds,
    () => simT,
  )
  const w = Math.round(det.width * scale)
  const h = Math.round(det.height * scale)
  let cur = from
  let next = from
  const steps: Step[] = []
  for await (const f of frames(clip, from, to, w, h)) {
    if (f.index < next) continue
    cur = f.index
    simT = (f.index * 1000) / FPS
    const searched = !tracker.locked
    const view = cpuWarp({ data: f.data, width: w, height: h })
    let warps = 0
    const warp: typeof view = (h) => {
      warps++
      return view(h)
    }
    const t0 = performance.now()
    const r = await tracker.step(warp)
    const ms = performance.now() - t0
    const pts = r.points?.map(([x, y]): Vec2 => [x / scale, y / scale])
    const done = simT + (searched ? cost.search : cost.follow)
    const lab =
      f.index % LABEL_STEP === 0 && !UNRELIABLE.has(clip)
        ? labels.get(f.index / LABEL_STEP)
        : undefined
    const judge = r.phase === 'locked' && r.points && lab?.sure
    steps.push({
      frame: f.index,
      done,
      phase: r.phase,
      nut: r.nut,
      miss: r.phase === 'unsure' ? (tracker.miss ?? null) : null,
      searched,
      warps,
      ms,
      right: judge ? rightFrets(pts!, lab!) : null,
      err: judge ? medianError(pts!, lab!) : null,
    })
    next = Math.max(f.index + 1, Math.ceil((done * FPS) / 1000))
  }
  return steps
}

const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null

function score(
  steps: Step[],
  labels: Map<number, Label>,
  from: number,
  to: number,
) {
  const sp = speeds(labels)
  const motion = new Set<number>()
  for (const [t, v] of sp)
    if (v >= MOTION_PX_S)
      for (let k = t - MOTION_PAD; k <= t + MOTION_PAD; k++) motion.add(k)
  // the state on screen at every label time, from the last result that arrived by then
  const tEnd = (to * 1000) / FPS
  let k = -1
  const shown: { t: number; phase: TrackPhase | 'none'; motion: boolean }[] = []
  for (let f = from; f < to; f += 1) {
    if (f % LABEL_STEP) continue
    const t = (f * 1000) / FPS
    while (k + 1 < steps.length && steps[k + 1].done <= t) k++
    shown.push({
      t,
      phase: k >= 0 ? steps[k].phase : 'none',
      motion: motion.has(f / LABEL_STEP),
    })
  }
  const first = steps.find((s) => s.phase === 'locked')
  const after = first ? shown.filter((s) => s.t >= first.done) : []
  const share = (
    xs: typeof shown,
    p: (s: (typeof shown)[number]) => boolean,
  ) => (xs.length ? xs.filter(p).length / xs.length : null)
  // losses: the overlay goes (searching after locked or unsure); recovery: next lock
  const losses: { t: number; motion: boolean; recover: number | null }[] = []
  const drops: number[] = []
  for (let i = 1; i < steps.length; i++) {
    const a = steps[i - 1]
    const b = steps[i]
    if (a.phase === 'locked' && b.phase === 'unsure') drops.push(b.done)
    if (a.phase !== 'searching' && b.phase === 'searching') {
      const back = steps.slice(i).find((s) => s.phase === 'locked')
      const lt = Math.floor(steps[i].frame / LABEL_STEP)
      let m = false
      for (let d = -MOTION_PAD; d <= MOTION_PAD && !m; d++)
        m = motion.has(lt + d)
      losses.push({
        t: b.done,
        motion: m,
        recover: back ? back.done - b.done : null,
      })
    }
  }
  const judged = steps.filter((s) => s.right !== null)
  const errs = judged.map((s) => s.err!).sort((a, b) => a - b)
  const minutes = first ? (tEnd - first.done) / 60000 : 0
  const rec = losses
    .map((l) => l.recover)
    .filter((x): x is number => x !== null)
    .sort((a, b) => a - b)
  const misses = steps.filter((s) => s.phase === 'unsure')
  const motionShown = after.filter((s) => s.motion)
  return {
    seconds: (to - from) / FPS,
    first_lock_s: first ? (first.done - (from * 1000) / FPS) / 1000 : null,
    locked: share(after, (s) => s.phase === 'locked'),
    shown: share(after, (s) => s.phase !== 'searching'),
    motion_seconds: motionShown.length / 10,
    motion_locked: share(motionShown, (s) => s.phase === 'locked'),
    motion_shown: share(motionShown, (s) => s.phase !== 'searching'),
    losses: losses.length,
    losses_motion: losses.filter((l) => l.motion).length,
    losses_per_min: minutes ? losses.length / minutes : null,
    drops_per_min: minutes ? drops.length / minutes : null,
    recover_median_s: rec.length ? rec[rec.length >> 1] / 1000 : null,
    recover_p90_s: rec.length ? rec[Math.floor(rec.length * 0.9)] / 1000 : null,
    unrecovered: losses.filter((l) => l.recover === null).length,
    judged: judged.length,
    wrong: judged.length
      ? judged.filter((s) => !s.right).length / judged.length
      : null,
    wrong_frames: judged.filter((s) => !s.right).length,
    err_median_px: errs.length ? errs[errs.length >> 1] : null,
    err_p95_px: errs.length ? errs[Math.floor(errs.length * 0.95)] : null,
    off_frames: errs.filter((e) => e > OFF_PX).length,
    steps: steps.length,
    searches: steps.filter((s) => s.searched).length,
    follow_warps: mean(steps.filter((s) => !s.searched).map((s) => s.warps)),
    follow_ms: mean(steps.filter((s) => !s.searched).map((s) => s.ms)),
    search_warps: mean(steps.filter((s) => s.searched).map((s) => s.warps)),
    miss_fit: misses.filter((s) => s.miss === 'fit').length,
    miss_slide: misses.filter((s) => s.miss === 'slide').length,
    miss_scale: misses.filter((s) => s.miss === 'scale').length,
  }
}

type Summary = ReturnType<typeof score>

function combine(rows: Summary[]) {
  const sum = (k: keyof Summary) =>
    rows.reduce((a, r) => a + ((r[k] as number) ?? 0), 0)
  const wavg = (k: keyof Summary, w: keyof Summary) => {
    const ws = rows.reduce(
      (a, r) => a + (r[k] === null ? 0 : (r[w] as number)),
      0,
    )
    return ws
      ? rows.reduce(
          (a, r) => a + ((r[k] as number) ?? 0) * (r[w] as number),
          0,
        ) / ws
      : null
  }
  const minutes = rows.reduce(
    (a, r) =>
      a + (r.losses_per_min ? r.losses / r.losses_per_min : r.seconds / 60),
    0,
  )
  return {
    seconds: sum('seconds'),
    locked: wavg('locked', 'seconds'),
    shown: wavg('shown', 'seconds'),
    motion_seconds: sum('motion_seconds'),
    motion_locked: wavg('motion_locked', 'motion_seconds'),
    motion_shown: wavg('motion_shown', 'motion_seconds'),
    losses: sum('losses'),
    losses_motion: sum('losses_motion'),
    losses_per_min: minutes ? sum('losses') / minutes : null,
    wrong: wavg('wrong', 'judged'),
    wrong_frames: sum('wrong_frames'),
    off_frames: sum('off_frames'),
    judged: sum('judged'),
    miss_fit: sum('miss_fit'),
    miss_slide: sum('miss_slide'),
    miss_scale: sum('miss_scale'),
  }
}

async function main() {
  const detDir = arg('det', '')
  if (!detDir)
    throw new Error('--det <dir> with <clip>.json from ml/detect_clip.py')
  const segs = arg('seg', '')
    ? arg('seg', '')
        .split(',')
        .map((s) => {
          const [clip, range] = s.split(':')
          const [a, b] = range.split('-').map(Number)
          return { clip, from: Math.round(a * FPS), to: Math.round(b * FPS) }
        })
    : arg('clips', 'IMG_4308,IMG_4309,IMG_4310,IMG_4311,IMG_4312,IMG_4313')
        .split(',')
        .map((clip) => ({ clip, from: 0, to: Infinity }))
  const cost = {
    follow: Number(arg('follow-ms', '25')),
    search: Number(arg('search-ms', '140')),
  }
  const scale = Number(arg('scale', '1')) // 0.6667: the 1280x720 fake camera
  const rounds = arg('rounds', '') ? Number(arg('rounds', '')) : undefined // tracker default
  const trackerPath = resolve(
    arg('tracker', join(ROOT, 'src/vision/tracker.ts')),
  )
  const { FretTracker } = (await import(trackerPath)) as {
    FretTracker: TrackerCtor
  }
  const out: Record<string, unknown> = {}
  const rows: Summary[] = []
  for (const s of segs) {
    const det = JSON.parse(readFileSync(join(detDir, `${s.clip}.json`), 'utf8'))
    const to = Math.min(s.to, det.points.length)
    const labels = loadLabels(s.clip)
    const t0 = performance.now()
    const steps = await replay(
      FretTracker,
      s.clip,
      det,
      s.from,
      to,
      cost,
      labels,
      rounds,
      scale,
    )
    const sum = score(steps, labels, s.from, to)
    rows.push(sum)
    const key = `${s.clip}:${(s.from / FPS).toFixed(1)}-${(to / FPS).toFixed(1)}`
    out[key] = {
      summary: sum,
      steps: steps.map((x) => [
        x.frame,
        x.phase[0],
        x.miss ?? '',
        x.right,
        x.err === null ? null : +x.err.toFixed(2),
      ]),
    }
    const r = (v: number | null, d = 3) => (v === null ? '-' : v.toFixed(d))
    console.log(
      `${key} locked ${r(sum.locked)} shown ${r(sum.shown)} | motion ${r(sum.motion_seconds, 1)}s locked ${r(sum.motion_locked)} shown ${r(sum.motion_shown)} | losses ${sum.losses} (${sum.losses_motion} in motion, ${r(sum.losses_per_min, 2)}/min) recover med ${r(sum.recover_median_s, 2)}s p90 ${r(sum.recover_p90_s, 2)}s unrec ${sum.unrecovered} | wrong ${r(sum.wrong, 4)} (${sum.wrong_frames}/${sum.judged}) err med ${r(sum.err_median_px, 2)} p95 ${r(sum.err_p95_px, 2)} off ${sum.off_frames} | misses fit ${sum.miss_fit} slide ${sum.miss_slide} scale ${sum.miss_scale} | first lock ${r(sum.first_lock_s, 2)}s | follow ${r(sum.follow_warps, 2)} views ${r(sum.follow_ms, 1)} ms, search ${r(sum.search_warps, 1)} views | ${((performance.now() - t0) / 1000).toFixed(0)}s cpu`,
    )
  }
  const all = combine(rows)
  console.log('ALL', JSON.stringify(all))
  out.all = all
  const json = arg('json', '')
  if (json) writeFileSync(json, JSON.stringify(out))
}

await main()
