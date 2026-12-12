// Note check on real recordings: GuitarSet (https://zenodo.org/records/3371780), the
// mono microphone tracks with per-string note annotations. Every annotated pluck
// (notes starting within 35 ms) is a beat; it is checked as played, and with one note
// a semitone off, an octave off, or with an extra note that was not played.
// Annotated onsets come from hexaphonic pitch tracking and some sit up to ~65 ms after
// the audible attack, so a verdict counts for a beat if its onset is within -100..+80 ms,
// and the best verdict wins (wait mode advances on any hit).
//   bun scripts/audio-guitarset.ts --dir <folder with annotation/ and audio_mono-mic/>
//     [--limit 60] [--events out.json]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { NoteDetector } from '../src/audio/detector.ts'
import { decodeWav, mulberry32 } from '../src/audio/synth.ts'

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : def
}
const dir = arg('dir', '')
if (!dir) {
  console.error(
    'usage: bun scripts/audio-guitarset.ts --dir <GuitarSet folder>',
  )
  process.exit(1)
}
const limit = Number(arg('limit', '1000'))
const eventsOut = arg('events', '')

type Variant = 'correct' | 'semitone' | 'octave' | 'extra'
type Beat = {
  track: string
  t: number // seconds
  played: number[]
  variant: Variant
  expected: number[]
  truth: boolean[] // per expected note: was it played
}

type Jams = {
  annotations: {
    namespace: string
    data: { time: number; duration: number; value: number }[]
  }[]
}

const tracks = readdirSync(join(dir, 'annotation'))
  .filter((f) => f.endsWith('.jams'))
  .sort()
// spread the subset over players and styles (tracks come in comp/solo pairs)
const step = Math.max(1, Math.floor(tracks.length / limit))
const chosen = tracks
  .filter((_, i) => Math.floor(i / 2) % step === 0)
  .slice(0, limit)

const variants: Variant[] = ['correct', 'semitone', 'octave', 'extra']
const beats: Beat[] = []
const results: {
  beat: Beat
  verdict: string
  heard: boolean[]
  latencyMs: number | null
}[] = []
let audioSeconds = 0
let cpuMs = 0

for (const name of chosen) {
  const jams = JSON.parse(
    readFileSync(join(dir, 'annotation', name), 'utf8'),
  ) as Jams
  const notes = jams.annotations
    .filter((a) => a.namespace === 'note_midi')
    .flatMap((a) =>
      a.data.map((d) => ({ t: d.time, midi: Math.round(d.value) })),
    )
    .sort((a, b) => a.t - b.t)
  // plucks: notes starting within 60 ms of the first one (a strum takes that long)
  const groups: { t: number; played: number[] }[] = []
  for (const n of notes) {
    const g = groups.at(-1)
    if (g && n.t - g.t <= 0.06) {
      if (!g.played.includes(n.midi)) g.played.push(n.midi)
    } else groups.push({ t: n.t, played: [n.midi] })
  }
  // keep plucks with room for the analysis window before the next one
  const usable = groups.filter((g, i) => {
    const next = groups[i + 1]
    const prev = groups[i - 1]
    return (!next || next.t - g.t >= 0.15) && (!prev || g.t - prev.t >= 0.15)
  })
  const wav = decodeWav(
    new Uint8Array(
      readFileSync(
        join(dir, 'audio_mono-mic', name.replace('.jams', '_mic.wav')),
      ),
    ),
  )
  audioSeconds += wav.samples.length / wav.sampleRate
  const rng = mulberry32(name.length * 131 + usable.length)
  for (const variant of variants) {
    const trackBeats: Beat[] = usable.map((g) => {
      const played = [...g.played].sort((a, b) => a - b)
      let expected = [...played]
      const victim = Math.floor(rng() * played.length)
      const dir2 = rng() < 0.5 ? -1 : 1
      if (variant === 'semitone' || variant === 'octave') {
        const shifted =
          played[victim] + dir2 * (variant === 'semitone' ? 1 : 12)
        if (shifted >= 40 && !played.includes(shifted))
          expected[victim] = shifted
      } else if (variant === 'extra') {
        // a note the chord does not have, not an octave of one of its notes
        let extra = 0
        for (let k = 0; k < 20; k++) {
          const c = 40 + Math.floor(rng() * 40)
          if (!played.some((p) => (c - p) % 12 === 0)) {
            extra = c
            break
          }
        }
        if (extra) expected.push(extra)
      }
      expected = expected.sort((a, b) => a - b)
      return {
        track: name,
        t: g.t,
        played,
        variant,
        expected,
        truth: expected.map((m) => played.includes(m)),
      }
    })
    beats.push(...trackBeats)
    const fs = wav.sampleRate
    const det = new NoteDetector({ sampleRate: fs })
    const t0 = performance.now()
    let next = 0
    const got = new Map<number, (typeof results)[number]>()
    const block = 512
    for (let i = 0; i < wav.samples.length; i += block) {
      // arm each beat shortly before its pluck, after the previous one
      while (next < trackBeats.length) {
        const b = trackBeats[next]
        const prevT = next > 0 ? trackBeats[next - 1].t : -1
        const armAt = Math.max(prevT + 0.04, b.t - 0.11)
        if (i / fs < armAt) break
        det.setExpected(b.expected, { id: next })
        next++
      }
      for (const e of det.process(wav.samples.subarray(i, i + block))) {
        if (e.type !== 'result' || e.onsetSample === null) continue
        const b = trackBeats[e.id]
        const dt = e.onsetSample / fs - b.t
        if (dt < -0.1 || dt > 0.08) continue
        const prev = got.get(e.id)
        const rank = { hit: 3, partial: 2, miss: 1, silence: 0 }
        if (prev && rank[prev.verdict as keyof typeof rank] >= rank[e.verdict])
          continue
        got.set(e.id, {
          beat: b,
          verdict: e.verdict,
          heard: e.notes.map((n) => n.heard),
          latencyMs: (e.decidedSample / fs - b.t) * 1000,
        })
      }
    }
    cpuMs += performance.now() - t0
    trackBeats.forEach((b, i) =>
      results.push(
        got.get(i) ?? {
          beat: b,
          verdict: 'silence',
          heard: b.expected.map(() => false),
          latencyMs: null,
        },
      ),
    )
  }
}

if (eventsOut) writeFileSync(eventsOut, JSON.stringify(beats))

let tp = 0
let fp = 0
let fn = 0
const by: Record<string, [number, number]> = {}
const bySize: Record<string, [number, number]> = {}
const byStyle: Record<string, [number, number, number]> = {} // hits, judged, all
const lat: number[] = []
for (const r of results) {
  r.beat.truth.forEach((t, i) => {
    if (t && r.heard[i]) tp++
    else if (!t && r.heard[i]) fp++
    else if (t) fn++
  })
  const hit = r.verdict === 'hit'
  const ok = r.beat.variant === 'correct' ? hit : !hit
  by[r.beat.variant] ??= [0, 0]
  by[r.beat.variant][0] += ok ? 1 : 0
  by[r.beat.variant][1]++
  if (r.beat.variant === 'correct') {
    const k =
      r.beat.played.length === 1
        ? '1'
        : r.beat.played.length <= 3
          ? '2-3'
          : '4-6'
    bySize[k] ??= [0, 0]
    bySize[k][0] += hit ? 1 : 0
    bySize[k][1]++
    if (hit && r.latencyMs !== null) lat.push(r.latencyMs)
    const style = r.beat.track.includes('_comp') ? 'comp' : 'solo'
    byStyle[style] ??= [0, 0, 0]
    byStyle[style][0] += hit ? 1 : 0
    byStyle[style][1] += r.verdict === 'silence' ? 0 : 1
    byStyle[style][2]++
  }
}
const f = (a: number, b: number) =>
  `${((100 * a) / Math.max(1, b)).toFixed(1)}%`
lat.sort((a, b) => a - b)
console.log(
  `${chosen.length} tracks, ${(audioSeconds / 60).toFixed(1)} min of audio, ${results.length / variants.length} plucks x ${variants.length} variants`,
)
console.log(`notes: precision ${f(tp, tp + fp)}, recall ${f(tp, tp + fn)}`)
console.log(
  `played right -> hit: ${f(...by.correct)} (1 note ${f(...(bySize['1'] ?? [0, 0]))}, 2-3 notes ${f(...(bySize['2-3'] ?? [0, 0]))}, 4-6 notes ${f(...(bySize['4-6'] ?? [0, 0]))})`,
)
for (const [k, [h, j, n]] of Object.entries(byStyle))
  console.log(
    `  ${k}: ${f(j, n)} of right plays got a verdict (no onset: legato or missed), ${f(h, j)} of those hit`,
  )
console.log(
  `flawed -> not hit: semitone ${f(...by.semitone)}, octave ${f(...by.octave)}, extra note ${f(...by.extra)}`,
)
console.log(
  `latency of hits after the annotated onset: p50 ${lat[lat.length >> 1]?.toFixed(0)} ms, p90 ${lat[Math.floor(lat.length * 0.9)]?.toFixed(0)} ms`,
)
console.log(
  `detector: ${((audioSeconds * variants.length) / (cpuMs / 1000)).toFixed(0)}x real time`,
)
