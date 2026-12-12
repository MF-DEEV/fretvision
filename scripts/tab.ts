// Prints an alphaTex or Guitar Pro file as ASCII tab to check transcriptions
import { readFileSync } from 'node:fs'
import { importer, model } from '@coderline/alphatab'

const path = process.argv[2]
if (!path) {
  console.error('usage: bun run tab <file.alphatex|.gp|.gp5>')
  process.exit(1)
}

const score = path.endsWith('.alphatex')
  ? importer.ScoreLoader.loadAlphaTex(readFileSync(path, 'utf8'))
  : importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(readFileSync(path)))

console.log(`${score.artist} - ${score.title}, ${score.tempo} BPM`)
const staff = score.tracks[0].staves[0]
const strings = staff.tuning.length
const names = staff.tuning.map((v) => model.Tuning.getTextForTuning(v, false))

staff.bars.forEach((bar, i) => {
  const beats = bar.voices[0].beats
  const rows = Array.from({ length: strings }, () => '')
  const durs: string[] = []
  for (const beat of beats) {
    const cells = Array.from({ length: strings }, () => '--')
    for (const n of beat.notes) {
      const row = strings - n.string // alphaTab: string 1 = lowest
      cells[row] = String(n.fret).padStart(2, '-')
    }
    cells.forEach((c, r) => (rows[r] += c + '-'))
    durs.push(String(beat.duration).padStart(2, ' ') + ' ')
  }
  const sig = `${bar.masterBar.timeSignatureNumerator}/${bar.masterBar.timeSignatureDenominator}`
  console.log(`\nbar ${i + 1} (${sig})`)
  rows.forEach((r, k) => console.log(`${names[k].padEnd(2)}|-${r}|`))
  console.log(`dur  ${durs.join('')}`)
})
