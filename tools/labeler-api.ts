// Dev-only API for the labeling tool: frames and labels live in ml/data
import fs from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { KEYPOINTS } from '../src/geometry/fretboard.ts'
import {
  LABEL_VERSION,
  frameName,
  type ClipInfo,
  type FrameLabel,
  type LabelSummary,
} from '../src/label/types.ts'
import { songShape, type SongShape } from '../src/library/songShape.ts'

const DATA = fileURLToPath(new URL('../ml/data', import.meta.url))
const SONGS = fileURLToPath(new URL('../songs', import.meta.url))
const SONG_DIRS = ['public', 'private']

type SongListItem = {
  id: string
  title: string // "Title · Artist", kept for older callers
  name: string
  artist: string | null
  tempo: number | null // written BPM
  shape: SongShape | null // where on the neck it is played, for the library
}

async function listSongs() {
  const out: SongListItem[] = []
  for (const dir of SONG_DIRS) {
    const files = await fs
      .readdir(path.join(SONGS, dir))
      .catch(() => [] as string[])
    for (const f of files.filter((x) => x.endsWith('.alphatex')).sort()) {
      const text = await fs.readFile(path.join(SONGS, dir, f), 'utf8')
      const title = /\\title\s+"([^"]*)"/.exec(text)?.[1] ?? f
      const artist = /\\artist\s+"([^"]*)"/.exec(text)?.[1]
      const tempo = Number(/\\tempo\s+(\d+)/.exec(text)?.[1])
      out.push({
        id: `${dir}/${f.replace(/\.alphatex$/, '')}`,
        title: artist ? `${title} · ${artist}` : title,
        name: title,
        artist: artist ?? null,
        tempo: tempo > 0 ? tempo : null,
        shape: songShape(text),
      })
    }
  }
  return out
}
const CLIP_RE = /^[\w.-]+$/
const STATUSES = new Set(['labeled', 'partial', 'empty', 'skip'])

const framesDir = (clip: string) => path.join(DATA, 'frames', clip)
const labelsDir = (clip: string) => path.join(DATA, 'labels', clip)
const labelPath = (clip: string, t: number) =>
  path.join(labelsDir(clip), `${frameName(clip, t)}.json`)

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

async function listClips(): Promise<ClipInfo[]> {
  const root = path.join(DATA, 'frames')
  const dirs = await fs.readdir(root).catch(() => [] as string[])
  const out: ClipInfo[] = []
  for (const d of dirs.sort()) {
    try {
      const m = JSON.parse(
        await fs.readFile(path.join(root, d, 'manifest.json'), 'utf8'),
      )
      out.push({
        clip: m.clip,
        count: m.count,
        width: m.width,
        height: m.height,
        fps: m.fps,
      })
    } catch {
      // not extracted yet
    }
  }
  return out
}

async function listSummaries(
  clip: string,
): Promise<Record<number, LabelSummary>> {
  const files = await fs.readdir(labelsDir(clip)).catch(() => [] as string[])
  const out: Record<number, LabelSummary> = {}
  await Promise.all(
    files
      .filter((f) => f.endsWith('.json'))
      .map(async (f) => {
        try {
          const l: FrameLabel = JSON.parse(
            await fs.readFile(path.join(labelsDir(clip), f), 'utf8'),
          )
          out[l.t] = {
            status: l.status,
            source: l.source,
            quality: l.quality,
            reviewed: l.reviewed,
          }
        } catch {
          // skip unreadable files
        }
      }),
  )
  return out
}

export function validateLabel(
  l: unknown,
  clip: string,
  t: number,
): l is FrameLabel {
  if (!l || typeof l !== 'object') return false
  const o = l as Partial<FrameLabel>
  const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  return (
    o.version === LABEL_VERSION &&
    o.clip === clip &&
    o.t === t &&
    STATUSES.has(o.status as string) &&
    (o.source === 'manual' ||
      o.source === 'propagated' ||
      o.source === 'auto') &&
    Array.isArray(o.pins) &&
    o.pins.every(
      (p: { id: number; x: number; y: number }) =>
        Number.isInteger(p.id) &&
        p.id >= 0 &&
        p.id < KEYPOINTS &&
        finite(p.x) &&
        finite(p.y),
    ) &&
    Array.isArray(o.points) &&
    (o.points.length === 0 || o.points.length === KEYPOINTS) &&
    o.points.every(
      (p: unknown) => Array.isArray(p) && p.length === 3 && p.every(finite),
    ) &&
    (o.status !== 'labeled' || o.points.length === KEYPOINTS)
  )
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x')
  const parts = url.pathname.split('/').filter(Boolean)

  // GET /data/frames/<clip>/<clip>_t00000.jpg
  if (parts[0] === 'data' && parts[1] === 'frames' && parts.length === 4) {
    const [, , clip, file] = parts
    if (!CLIP_RE.test(clip) || !/^[\w.-]+\.jpg$/.test(file))
      return send(res, 400, { error: 'bad path' })
    try {
      const buf = await fs.readFile(path.join(framesDir(clip), file))
      res.setHeader('Content-Type', 'image/jpeg')
      res.setHeader('Cache-Control', 'max-age=3600')
      return res.end(buf)
    } catch {
      return send(res, 404, { error: 'no frame' })
    }
  }

  if (parts[0] !== 'api') return false
  if (parts[1] === 'songs') {
    if (parts.length === 2) return send(res, 200, await listSongs())
    const [dir, name] = parts.slice(2)
    if (parts.length !== 4 || !SONG_DIRS.includes(dir) || !CLIP_RE.test(name))
      return send(res, 400, { error: 'bad song' })
    try {
      const text = await fs.readFile(
        path.join(SONGS, dir, `${name}.alphatex`),
        'utf8',
      )
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      return res.end(text)
    } catch {
      return send(res, 404, { error: 'no song' })
    }
  }
  if (parts[1] === 'clips' && parts.length === 2)
    return send(res, 200, await listClips())

  const clip = parts[2]
  if (
    parts[1] !== 'clips' ||
    !clip ||
    !CLIP_RE.test(clip) ||
    parts[3] !== 'labels'
  )
    return send(res, 404, { error: 'not found' })

  if (parts.length === 4) return send(res, 200, await listSummaries(clip))

  const t = Number(parts[4])
  if (parts.length !== 5 || !Number.isInteger(t) || t < 0)
    return send(res, 400, { error: 'bad frame' })
  const file = labelPath(clip, t)

  switch (req.method) {
    case 'GET':
      try {
        return send(res, 200, JSON.parse(await fs.readFile(file, 'utf8')))
      } catch {
        return send(res, 200, null) // no label yet
      }
    case 'PUT': {
      let body: unknown
      try {
        body = JSON.parse(await readBody(req))
      } catch {
        return send(res, 400, { error: 'bad json' })
      }
      if (!validateLabel(body, clip, t))
        return send(res, 422, { error: 'invalid label' })
      await fs.mkdir(labelsDir(clip), { recursive: true })
      const tmp = `${file}.tmp`
      await fs.writeFile(tmp, JSON.stringify(body, null, 1))
      await fs.rename(tmp, file)
      return send(res, 200, { ok: true })
    }
    case 'DELETE':
      await fs.rm(file, { force: true })
      return send(res, 200, { ok: true })
    default:
      return send(res, 405, { error: 'method' })
  }
}

export function labelerApi(): Plugin {
  return {
    name: 'fretvision-labeler-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        handle(req, res)
          .then((handled) => {
            if (handled === false) next()
          })
          .catch((err) => send(res, 500, { error: String(err) }))
      })
    },
  }
}
