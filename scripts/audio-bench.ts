// Synthetic note-check benchmark: precision/recall, verdicts and latency
//   bun run bench:audio [--n 600] [--seed 1] [--export dir]
// --export writes every trial as a 22.05 kHz WAV plus truth.json (for other detectors)
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  makeTrial,
  runTrial,
  summarize,
  trueVerdict,
  type TrialResult,
} from '../src/audio/__tests__/benchmark.ts'
import { STANDARD_TUNING } from '../src/audio/pitch.ts'
import { encodeWav } from '../src/audio/synth.ts'

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : def
}
const n = Number(arg('n', '600'))
const seed0 = Number(arg('seed', '1'))
const exportDir = arg('export', '')

const results: TrialResult[] = []
const truth: unknown[] = []
const t0 = performance.now()
let cpuMs = 0
for (let i = 0; i < n; i++) {
  const trial = makeTrial(seed0 + i)
  const s = performance.now()
  results.push(runTrial(trial))
  cpuMs += performance.now() - s
  if (exportDir) {
    mkdirSync(exportDir, { recursive: true })
    const audio = trial.render()
    // plain decimation after a moving-average low-pass is enough for a 22.05 kHz copy
    const ratio = trial.sampleRate / 22050
    const out = new Float32Array(Math.floor(audio.length / ratio))
    for (let j = 0; j < out.length; j++) {
      const c = j * ratio
      const a = Math.floor(c)
      let s2 = 0
      let cnt = 0
      for (let k = a - 1; k <= a + 1; k++)
        if (k >= 0 && k < audio.length) {
          s2 += audio[k]
          cnt++
        }
      out[j] = s2 / cnt
    }
    writeFileSync(join(exportDir, `${trial.seed}.wav`), encodeWav(out, 22050))
    truth.push({
      seed: trial.seed,
      onsetS: trial.onsetS,
      variant: trial.variant,
      expected: trial.expected.map(
        (x) => STANDARD_TUNING[x.string - 1] + x.fret,
      ),
      truth: trial.truth,
      played: trial.played.length,
    })
  }
}
if (exportDir)
  writeFileSync(join(exportDir, 'truth.json'), JSON.stringify(truth))

const s = summarize(results)
const f = (x: number) => (x * 100).toFixed(1) + '%'
console.log(
  `${s.trials} trials, ${((performance.now() - t0) / 1000).toFixed(1)} s`,
)
console.log(`notes: precision ${f(s.notePrecision)}, recall ${f(s.noteRecall)}`)
console.log(
  `'hit' verdicts: precision ${f(s.hitPrecision)}, recall ${f(s.hitRecall)}`,
)
console.log(
  `flawed plays not judged hit: ${f(s.rejectionAll)} (` +
    Object.entries(s.rejection)
      .map(([k, v]) => `${k} ${f(v)}`)
      .join(', ') +
    ')',
)
console.log(
  `exact verdict: ${f(s.verdictAccuracy)}, covered notes: ${f(s.coveredShare)}`,
)
console.log(
  `decision latency after the pluck: p50 ${s.latencyMs.p50.toFixed(0)} ms, p90 ${s.latencyMs.p90.toFixed(0)} ms (hits: p50 ${s.hitLatencyMs.p50.toFixed(0)}, p90 ${s.hitLatencyMs.p90.toFixed(0)})`,
)
console.log(`detector CPU: ${(cpuMs / n).toFixed(1)} ms per 1.5-2 s trial`)
if (process.argv.includes('--verbose'))
  for (const r of results)
    if (r.verdict !== trueVerdict(r.trial))
      console.log(
        r.trial.seed,
        r.trial.variant,
        'expected',
        r.trial.expected.map((x) => `${x.string}.${x.fret}`).join(' '),
        'played',
        r.trial.played.map((x) => `${x.string}.${x.fret}`).join(' '),
        '->',
        r.verdict,
        r.heard.map((h) => (h ? '+' : '-')).join(''),
      )
