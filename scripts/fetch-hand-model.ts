// Downloads the MediaPipe hand landmarker model into public/models (gitignored).
// The wasm runtime comes from the @mediapipe/tasks-vision package, only the model is fetched.
// usage: bun run models:hand
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const URL_ =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const SHA256 =
  'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
const OUT = 'public/models/hand_landmarker.task'

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

if (existsSync(OUT) && sha(readFileSync(OUT)) === SHA256) {
  console.log(`${OUT} is already there`)
  process.exit(0)
}
const res = await fetch(URL_)
if (!res.ok) throw new Error(`download failed: ${res.status} ${res.statusText}`)
const bytes = new Uint8Array(await res.arrayBuffer())
if (sha(bytes) !== SHA256)
  throw new Error(`unexpected checksum ${sha(bytes)}, model changed upstream?`)
mkdirSync('public/models', { recursive: true })
writeFileSync(OUT, bytes)
console.log(`saved ${OUT} (${(bytes.length / 1e6).toFixed(1)} MB)`)
