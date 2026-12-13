// Note check on your own recordings, with a note transcription as the reference (Basic
// Pitch onsets were used for Dawid's iPhone clips). Plucks are notes starting within
// 50 ms; each is checked as played, and with one note a semitone, an octave or another
// interval (2-7 semitones) off. A verdict counts for a pluck if its onset is within
// -100..+80 ms of the reference, the best one wins (wait mode moves on at any hit).
//   bun scripts/audio-clips.ts --labels notes.json --dir <folder with <clip>.wav>
//     [--shift 4 --cents 15]  the guitar's real tuning against standard
//     [--mode cal|std|auto]   tuning calibrated / standard assumed / learned while playing
// notes.json: { "<clip>": [{ "t": seconds, "midi": 56, "onset": 0.8 }, ...] }
import { readFileSync } from 'node:fs'
import { TuningWatch } from '../src/audio/autoTuning.ts'
import { NoteDetector } from '../src/audio/detector.ts'
import { decodeWav, mulberry32 } from '../src/audio/synth.ts'

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : def
}
const labelsFile = arg('labels', '')
const dir = arg('dir', '')
if (!labelsFile || !dir) {
  console.error(
    'usage: bun scripts/audio-clips.ts --labels notes.json --dir <wavs>',
  )
  process.exit(1)
}
const labels = JSON.parse(readFileSync(labelsFile, 'utf8')) as Record<
  string,
  { t: number; midi: number; onset: number }[]
>
const shift = Number(arg('shift', '4'))
const cents = Number(arg('cents', '15'))
const mode = arg('mode', 'cal') as 'cal' | 'std' | 'auto'
const OPEN = [64, 59, 55, 50, 45, 40].map((m) => m + shift)

type Variant = 'correct' | 'semitone' | 'octave' | 'other'
const variants: Variant[] =
  mode === 'cal' ? ['correct', 'semitone', 'octave', 'other'] : ['correct']
const stats: Record<string, [number, number]> = {}
const add = (k: string, ok: boolean) => {
  stats[k] ??= [0, 0]
  stats[k][0] += ok ? 1 : 0
  stats[k][1]++
}
const rank: Record<string, number> = { hit: 3, partial: 2, miss: 1, silence: 0 }

for (const [clip, notes] of Object.entries(labels)) {
  const groups: { t: number; played: number[] }[] = []
  for (const n of notes.filter((x) => x.onset >= 0.5)) {
    const g = groups.at(-1)
    if (g && n.t - g.t <= 0.05) {
      if (!g.played.includes(n.midi)) g.played.push(n.midi)
    } else groups.push({ t: n.t, played: [n.midi] })
  }
  // room for the analysis window around each pluck
  const plucks = groups.filter(
    (g, i) =>
      (!groups[i + 1] || groups[i + 1].t - g.t >= 0.15) &&
      (!groups[i - 1] || g.t - groups[i - 1].t >= 0.15),
  )
  const wav = decodeWav(new Uint8Array(readFileSync(`${dir}/${clip}.wav`)))
  const fs = wav.sampleRate
  const rng = mulberry32(clip.length * 131 + plucks.length)
  for (const variant of variants) {
    const beats = plucks.map((u) => {
      const played = [...u.played].sort((a, b) => a - b)
      let expected = [...played]
      if (variant !== 'correct') {
        const v = Math.floor(rng() * played.length)
        const sign = rng() < 0.5 ? -1 : 1
        const step =
          variant === 'semitone'
            ? 1
            : variant === 'octave'
              ? 12
              : [2, 3, 4, 5, 7][Math.floor(rng() * 5)]
        const wrong = played[v] + sign * step
        if (!played.includes(wrong)) expected[v] = wrong
      }
      // the tab is written for standard tuning, the guitar sounds `shift` higher
      if (mode !== 'cal') expected = expected.map((m) => m - shift)
      return { t: u.t, played, expected }
    })
    const det = new NoteDetector({
      sampleRate: fs,
      a4: mode === 'cal' ? 440 * 2 ** (cents / 1200) : 440,
    })
    const watch = new TuningWatch()
    let learned = 0
    let learnedCents = 0
    let learnedAt = -1
    const got = new Map<number, string>()
    let next = 0
    for (let i = 0; i < wav.samples.length; i += 512) {
      // arm each beat shortly before its pluck, after the previous one
      while (next < beats.length) {
        const b = beats[next]
        const armAt = Math.max(next ? beats[next - 1].t + 0.04 : 0, b.t - 0.11)
        if (i / fs < armAt) break
        det.setExpected(
          b.expected.map((m) => m + learned),
          { id: next },
        )
        next++
      }
      for (const e of det.process(wav.samples.subarray(i, i + 512))) {
        if (e.type !== 'result' || e.onsetSample === null) continue
        if (mode === 'auto') {
          // what the practice screen does: apply an offset several notes agree on
          const g = watch.add({
            verdict: e.verdict,
            expected: e.notes.map((n) => n.midi),
            heard: e.heard,
          })
          if (g?.sure) {
            learned += g.semitones
            learnedCents += g.cents
            det.setA4(440 * 2 ** (learnedCents / 1200))
            watch.reset()
            if (learnedAt < 0) learnedAt = e.id
            console.log(
              `  ${clip}: ${g.semitones} st ${g.cents} c after ${beats[e.id].t.toFixed(1)} s -> ${learned} st ${learnedCents} c`,
            )
          }
        }
        const dt = e.onsetSample / fs - beats[e.id].t
        if (dt < -0.1 || dt > 0.08) continue
        const prev = got.get(e.id)
        if (prev && rank[prev] >= rank[e.verdict]) continue
        got.set(e.id, e.verdict)
      }
    }
    beats.forEach((b, i) => {
      const v = got.get(i) ?? 'silence'
      const hit = v === 'hit'
      const kind =
        b.played.length > 1
          ? 'chord'
          : OPEN.includes(b.played[0])
            ? 'open string'
            : 'single'
      if (variant !== 'correct') return add(`${variant} off -> not hit`, !hit)
      add(`played right -> hit: ${kind}`, hit)
      add('played right -> hit: all', hit)
      add(`got a verdict: ${kind}`, v !== 'silence')
      if (mode === 'auto' && learnedAt >= 0 && i > learnedAt)
        add(`after learning -> hit: ${kind}`, hit)
    })
  }
}
const f = ([a, b]: [number, number]) =>
  `${((100 * a) / Math.max(1, b)).toFixed(1)}% (${a}/${b})`
console.log(
  `mode ${mode}, guitar ${shift} semitones ${cents} cents off standard`,
)
for (const k of Object.keys(stats).sort()) console.log(`  ${k}: ${f(stats[k])}`)
