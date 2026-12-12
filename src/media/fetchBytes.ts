// Downloads a file and reports how much of it has arrived, so a 44 MB model can show
// real progress. total is null when the server sends no Content-Length.
export type Progress = (loaded: number, total: number | null) => void

// A missing file under a single-page-app server comes back as index.html with status 200
export function isFile(res: Response): boolean {
  return res.ok && !res.headers.get('Content-Type')?.startsWith('text/html')
}

export async function fetchBytes(
  url: string,
  onProgress?: Progress,
  everyMs = 100,
): Promise<Uint8Array> {
  const res = await fetch(url)
  if (!isFile(res)) throw new Error(`HTTP ${res.status}, no file: ${url}`)
  const total = Number(res.headers.get('Content-Length')) || null
  if (!res.body || !onProgress) return new Uint8Array(await res.arrayBuffer())
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0
  let last = 0
  onProgress(0, total)
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.length
    const now = performance.now()
    if (now - last >= everyMs) {
      last = now
      onProgress(loaded, total)
    }
  }
  onProgress(loaded, total ?? loaded)
  if (chunks.length === 1) return chunks[0]
  const out = new Uint8Array(loaded)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  return out
}

// 0..1 for a progress bar; unknown sizes stay at null
export function fraction(loaded: number, total: number | null): number | null {
  return total ? Math.min(1, loaded / total) : null
}
