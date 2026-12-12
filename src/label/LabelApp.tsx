import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  FRETS,
  KEYPOINTS,
  acrossNeck,
  kpIndex,
  type NeckFit,
  type Pin,
  type Vec2,
} from '../geometry/fretboard'
import {
  fitPins,
  fretLabel,
  labelPoints,
  nextPlacement,
  pinName,
  pinsFromPoints,
  setPin,
} from './editing'
import {
  KEY_EVERY,
  LABEL_VERSION,
  frameName,
  type ClipInfo,
  type FrameLabel,
  type LabelSource,
  type LabelStatus,
  type LabelSummary,
} from './types'

type Filter = 'key' | 'all' | 'review'
const REVIEW_PX = 6 // forward/backward disagreement worth a human look
const HIT_PX = 12
const LOUPE = 200
const LOUPE_ZOOM = 4
// string inset from the edge as a fraction of neck width, nut -> 12th fret
const STRING_INSET: [number, number] = [0.077, 0.097]

type Editor = {
  pins: Pin[]
  status: LabelStatus | null
  source: LabelSource
  basePoints: FrameLabel['points']
  reviewed: boolean
  quality: number | null
  exists: boolean
  dirty: boolean
  loaded: boolean
}

const EMPTY: Editor = {
  pins: [],
  status: null,
  source: 'manual',
  basePoints: [],
  reviewed: false,
  quality: null,
  exists: false,
  dirty: false,
  loaded: false,
}

type View = { scale: number; ox: number; oy: number }

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json() as Promise<T>
}

function editorFromLabel(l: FrameLabel): Editor {
  return {
    pins: l.source === 'manual' ? l.pins : [],
    status: l.status,
    source: l.source,
    basePoints: l.source === 'propagated' ? l.points : [],
    reviewed: l.reviewed,
    quality: l.quality,
    exists: true,
    dirty: false,
    loaded: true,
  }
}

const summaryColor = (s?: LabelSummary) => {
  if (!s) return 'todo'
  if (s.status === 'empty' || s.status === 'skip') return 'muted'
  if (s.status === 'partial') return 'warn'
  if (s.source === 'propagated')
    return s.reviewed || (s.quality ?? 99) <= REVIEW_PX ? 'auto' : 'warn'
  return 'done'
}

export default function LabelApp() {
  const [clips, setClips] = useState<ClipInfo[]>([])
  const [clip, setClip] = useState<string | null>(null)
  const [summaries, setSummaries] = useState<Record<number, LabelSummary>>({})
  const [filter, setFilter] = useState<Filter>('key')
  const [t, setT] = useState(0)
  const [ed, setEd] = useState<Editor>(EMPTY)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [nearFret, setNearFret] = useState(0)
  const [farFret, setFarFret] = useState(FRETS)
  const [overlay, setOverlay] = useState(true)
  const [help, setHelp] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [pointer, setPointer] = useState<Vec2 | null>(null) // canvas CSS px
  const [size, setSize] = useState({ w: 0, h: 0 })

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<number | null>(null)
  const historyRef = useRef<Pin[][]>([])
  const listRef = useRef<HTMLDivElement>(null)

  const info = clips.find((c) => c.clip === clip) ?? null

  // ---- data loading
  useEffect(() => {
    api<ClipInfo[]>('/api/clips')
      .then((list) => {
        setClips(list)
        if (list.length) setClip((c) => c ?? list[0].clip)
        else
          setMessage('Brak klatek. Uruchom: cd ml && uv run python extract.py')
      })
      .catch((e) => setMessage(`Nie mogę pobrać listy klipów: ${e}`))
  }, [])

  useEffect(() => {
    if (!clip) return
    let cancelled = false
    api<Record<number, LabelSummary>>(`/api/clips/${clip}/labels`)
      .then((s) => {
        if (!cancelled) setSummaries(s)
      })
      .catch((e) => !cancelled && setMessage(String(e)))
    return () => {
      cancelled = true
    }
  }, [clip])

  const frames = useMemo(() => {
    if (!info) return []
    const all = Array.from({ length: info.count }, (_, i) => i)
    if (filter === 'key') return all.filter((i) => i % KEY_EVERY === 0)
    if (filter === 'review')
      return all.filter((i) => {
        const s = summaries[i]
        return (
          s?.source === 'propagated' &&
          s.status === 'labeled' &&
          !s.reviewed &&
          (s.quality === null || s.quality > REVIEW_PX)
        )
      })
    return all
  }, [info, filter, summaries])

  // load the label and image of the current frame
  useEffect(() => {
    if (!clip || !info) return
    let cancelled = false
    fetch(`/api/clips/${clip}/labels/${t}`)
      .then(async (r) => {
        if (cancelled) return
        if (!r.ok) throw new Error(`${r.status}`)
        const label = (await r.json()) as FrameLabel | null
        if (!cancelled)
          setEd(label ? editorFromLabel(label) : { ...EMPTY, loaded: true })
      })
      .catch((e) => !cancelled && setMessage(`Błąd odczytu etykiety: ${e}`))

    const image = new Image()
    image.decoding = 'async'
    image.onload = () => !cancelled && setImg(image)
    image.onerror = () => !cancelled && setMessage('Nie mogę wczytać klatki')
    image.src = `/data/frames/${clip}/${frameName(clip, t)}.jpg`
    return () => {
      cancelled = true
    }
  }, [clip, info, t])

  // warm the cache for the next frame in the list
  useEffect(() => {
    const next = frames[frames.indexOf(t) + 1]
    if (clip && next !== undefined)
      new Image().src = `/data/frames/${clip}/${frameName(clip, next)}.jpg`
  }, [clip, frames, t])

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [t, filter])

  // ---- derived geometry
  const fit: NeckFit | null = useMemo(() => fitPins(ed.pins), [ed.pins])
  const shown: Vec2[] = useMemo(() => {
    if (fit) return fit.points
    if (ed.pins.length === 0 && ed.basePoints.length === KEYPOINTS)
      return ed.basePoints.map(([x, y]): Vec2 => [x, y])
    return []
  }, [fit, ed.pins.length, ed.basePoints])
  const pinned = useMemo(() => new Set(ed.pins.map((p) => p.id)), [ed.pins])
  const placing =
    !ed.loaded || ed.status === 'empty' || ed.status === 'skip' || shown.length
      ? null
      : nextPlacement(ed.pins, nearFret, farFret)

  // ---- persistence
  const buildLabel = useCallback(
    (e: Editor): FrameLabel | null => {
      if (!clip || !info) return null
      const base = {
        version: LABEL_VERSION,
        clip,
        t,
        width: info.width,
        height: info.height,
        quality: null,
        reviewed: false,
      } as const
      if (e.status === 'empty' || e.status === 'skip')
        return {
          ...base,
          status: e.status,
          source: 'manual',
          pins: [],
          points: [],
        }
      const f = fitPins(e.pins)
      if (f)
        return {
          ...base,
          status: 'labeled',
          source: 'manual',
          pins: e.pins,
          points: labelPoints(f, info.width, info.height),
        }
      if (e.pins.length)
        return {
          ...base,
          status: 'partial',
          source: 'manual',
          pins: e.pins,
          points: [],
        }
      if (e.source === 'propagated' && e.basePoints.length)
        return {
          ...base,
          status: 'labeled',
          source: 'propagated',
          pins: [],
          points: e.basePoints,
          quality: e.quality,
          reviewed: e.reviewed,
        }
      return null
    },
    [clip, info, t],
  )

  const saveEditor = useCallback(
    async (e: Editor): Promise<boolean> => {
      if (!clip || !e.dirty || !e.loaded) return true
      const label = buildLabel(e)
      try {
        if (label)
          await api(`/api/clips/${clip}/labels/${t}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(label),
          })
        else if (e.exists)
          await api(`/api/clips/${clip}/labels/${t}`, { method: 'DELETE' })
        setSummaries((s) => {
          const copy = { ...s }
          if (label)
            copy[t] = {
              status: label.status,
              source: label.source,
              quality: label.quality,
              reviewed: label.reviewed,
            }
          else delete copy[t]
          return copy
        })
        return true
      } catch (err) {
        setMessage(`Nie zapisano: ${err}`)
        return false
      }
    },
    [buildLabel, clip, t],
  )

  const openFrame = useCallback((nt: number) => {
    historyRef.current = []
    dragRef.current = null
    setEd(EMPTY)
    setImg(null)
    setT(nt)
  }, [])

  // saves e, then moves to nt when it is a different, valid frame
  const commit = useCallback(
    async (e: Editor, nt?: number) => {
      const ok = await saveEditor(e)
      if (!ok) return setEd(e)
      if (info && nt !== undefined && nt !== t && nt >= 0 && nt < info.count)
        openFrame(nt)
      else setEd({ ...e, dirty: false, exists: buildLabel(e) !== null })
    },
    [buildLabel, info, openFrame, saveEditor, t],
  )

  const neighbour = useCallback(
    (dir: 1 | -1): number | undefined => {
      const i = frames.indexOf(t)
      if (i >= 0) return frames[i + dir]
      return dir > 0
        ? frames.find((f) => f > t)
        : [...frames].reverse().find((f) => f < t)
    },
    [frames, t],
  )

  const changeClip = useCallback(
    async (next: string) => {
      if (!(await saveEditor(ed))) return
      setSummaries({})
      setClip(next)
      openFrame(0)
    },
    [ed, openFrame, saveEditor],
  )

  const edit = useCallback((next: (e: Editor) => Editor, snapshot = true) => {
    setEd((e) => {
      if (!e.loaded) return e
      if (snapshot) historyRef.current.push(e.pins)
      return { ...next(e), dirty: true }
    })
  }, [])

  const copyPrevious = useCallback(async () => {
    if (!clip) return
    const prev = [...frames]
      .reverse()
      .find((f) => f < t && summaries[f]?.status === 'labeled')
    if (prev === undefined)
      return setMessage('Brak wcześniejszej zaznaczonej klatki')
    const l = await api<FrameLabel>(`/api/clips/${clip}/labels/${prev}`)
    const pins = l.source === 'manual' ? l.pins : pinsFromPoints(l.points)
    edit((e) => ({
      ...e,
      pins,
      status: null,
      source: 'manual',
      basePoints: [],
    }))
  }, [clip, edit, frames, summaries, t])

  // ---- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'SELECT' || tag === 'INPUT' || e.metaKey || e.ctrlKey) return
      const k = e.key
      if (k === 'ArrowRight' || k === 'Enter' || k === 'd') {
        e.preventDefault()
        const auto = ed.source === 'propagated' && !ed.pins.length
        let next = ed
        // accepted keyframes become manual anchors for propagation
        if (auto && filter === 'key')
          next = {
            ...ed,
            pins: pinsFromPoints(ed.basePoints),
            source: 'manual',
            basePoints: [],
            status: null,
            dirty: true,
          }
        else if (auto && !ed.reviewed)
          next = { ...ed, reviewed: true, dirty: true }
        void commit(next, neighbour(1))
      } else if (k === 'ArrowLeft' || k === 'a') {
        e.preventDefault()
        void commit(ed, neighbour(-1))
      } else if ((k === 'e' || k === 'x') && ed.loaded)
        void commit(
          {
            ...ed,
            status: k === 'e' ? 'empty' : 'skip',
            pins: [],
            dirty: true,
          },
          neighbour(1),
        )
      else if (k === 'Backspace' || k === 'z') {
        e.preventDefault()
        const prev = historyRef.current.pop()
        if (prev) setEd((x) => ({ ...x, pins: prev, dirty: true }))
      } else if (k === 'r')
        edit((x) => ({
          ...x,
          pins: [],
          status: null,
          basePoints: [],
          source: 'manual',
        }))
      else if (k === 'c') void copyPrevious()
      else if (k === 'v') setOverlay((o) => !o)
      else if (k === '[') setFarFret((f) => Math.max(nearFret + 1, f - 1))
      else if (k === ']') setFarFret((f) => Math.min(FRETS, f + 1))
      else if (k === '?' || k === 'h') setHelp((h) => !h)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [commit, copyPrevious, ed, edit, filter, nearFret, neighbour])

  // ---- canvas sizing and view transform
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) =>
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const view: View | null = useMemo(() => {
    if (!img || !size.w || !size.h) return null
    const scale = Math.min(
      size.w / img.naturalWidth,
      size.h / img.naturalHeight,
    )
    return {
      scale,
      ox: (size.w - img.naturalWidth * scale) / 2,
      oy: (size.h - img.naturalHeight * scale) / 2,
    }
  }, [img, size])

  const toImage = useCallback(
    ([x, y]: Vec2): Vec2 =>
      view ? [(x - view.ox) / view.scale, (y - view.oy) / view.scale] : [0, 0],
    [view],
  )

  // ---- drawing
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(size.w * dpr)
    canvas.height = Math.round(size.h * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.w, size.h)
    if (!img || !view) return

    const drawScene = (tf: (p: Vec2) => Vec2, s: number) => {
      if (!overlay) return
      if (shown.length === KEYPOINTS) {
        const pts = shown.map(tf)
        ctx.lineWidth = 1.5
        // strings (only a visual check, not labeled)
        if (fit) {
          ctx.setLineDash([4, 4])
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'
          for (let i = 0; i < 6; i++) {
            ctx.beginPath()
            for (let f = 0; f <= FRETS; f++) {
              const inset =
                STRING_INSET[0] +
                ((STRING_INSET[1] - STRING_INSET[0]) * f) / FRETS
              const frac = inset + ((1 - 2 * inset) * i) / 5
              const [x, y] = tf(acrossNeck(fit.h, f, frac))
              if (f === 0) ctx.moveTo(x, y)
              else ctx.lineTo(x, y)
            }
            ctx.stroke()
          }
          ctx.setLineDash([])
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'
        for (const side of [0, 1] as const) {
          ctx.beginPath()
          for (let f = 0; f <= FRETS; f++) {
            const [x, y] = pts[kpIndex(f, side)]
            if (f === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }
        for (let f = 0; f <= FRETS; f++) {
          const [ax, ay] = pts[kpIndex(f, 0)]
          const [bx, by] = pts[kpIndex(f, 1)]
          ctx.strokeStyle =
            f === 0 || f === 12
              ? 'rgba(255,214,10,0.95)'
              : 'rgba(255,255,255,0.7)'
          ctx.beginPath()
          ctx.moveTo(ax, ay)
          ctx.lineTo(bx, by)
          ctx.stroke()
        }
        pts.forEach(([x, y], id) => {
          const isPin = pinned.has(id)
          ctx.beginPath()
          ctx.arc(x, y, isPin ? 5 : 3.5, 0, Math.PI * 2)
          ctx.fillStyle = isPin ? '#ffd60a' : 'rgba(0,0,0,0.6)'
          ctx.fill()
          ctx.lineWidth = 1.5
          ctx.strokeStyle = isPin ? '#000' : '#fff'
          ctx.stroke()
        })
        // fret numbers next to the bass edge
        ctx.font = `${Math.max(10, 11 * Math.min(1.5, s))}px ui-sans-serif, system-ui`
        ctx.fillStyle = '#fff'
        for (const f of [0, 3, 5, 7, 9, 12]) {
          const [x, y] = pts[kpIndex(f, 0)]
          const [tx, ty] = pts[kpIndex(f, 1)]
          const dx = x - tx
          const dy = y - ty
          const len = Math.hypot(dx, dy) || 1
          ctx.fillText(
            String(f),
            x + (dx / len) * 14 - 4,
            y + (dy / len) * 14 + 4,
          )
        }
      } else {
        for (const p of ed.pins) {
          const [x, y] = tf([p.x, p.y])
          ctx.beginPath()
          ctx.arc(x, y, 5, 0, Math.PI * 2)
          ctx.fillStyle = '#ffd60a'
          ctx.fill()
          ctx.strokeStyle = '#000'
          ctx.stroke()
        }
      }
    }

    const tf = ([x, y]: Vec2): Vec2 => [
      view.ox + x * view.scale,
      view.oy + y * view.scale,
    ]
    ctx.drawImage(
      img,
      view.ox,
      view.oy,
      img.naturalWidth * view.scale,
      img.naturalHeight * view.scale,
    )
    drawScene(tf, 1)

    // magnifier next to the cursor
    if (pointer) {
      const [px, py] = pointer
      const [ix, iy] = toImage(pointer)
      const z = view.scale * LOUPE_ZOOM
      let lx = px + 24
      let ly = py + 24
      if (lx + LOUPE > size.w) lx = px - 24 - LOUPE
      if (ly + LOUPE > size.h) ly = py - 24 - LOUPE
      ctx.save()
      ctx.beginPath()
      ctx.rect(lx, ly, LOUPE, LOUPE)
      ctx.clip()
      ctx.fillStyle = '#000'
      ctx.fillRect(lx, ly, LOUPE, LOUPE)
      const ltf = ([x, y]: Vec2): Vec2 => [
        lx + LOUPE / 2 + (x - ix) * z,
        ly + LOUPE / 2 + (y - iy) * z,
      ]
      const [dx, dy] = ltf([0, 0])
      ctx.drawImage(img, dx, dy, img.naturalWidth * z, img.naturalHeight * z)
      drawScene(ltf, LOUPE_ZOOM)
      ctx.strokeStyle = 'rgba(255,60,60,0.9)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(lx + LOUPE / 2, ly + LOUPE / 2 - 10)
      ctx.lineTo(lx + LOUPE / 2, ly + LOUPE / 2 + 10)
      ctx.moveTo(lx + LOUPE / 2 - 10, ly + LOUPE / 2)
      ctx.lineTo(lx + LOUPE / 2 + 10, ly + LOUPE / 2)
      ctx.stroke()
      ctx.restore()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1
      ctx.strokeRect(lx + 0.5, ly + 0.5, LOUPE - 1, LOUPE - 1)
    }
  }, [ed.pins, fit, img, overlay, pinned, pointer, shown, size, toImage, view])

  // ---- pointer interaction
  const hitTest = useCallback(
    (p: Vec2): number | null => {
      if (!view || !overlay) return null
      let best: number | null = null
      let bestD = HIT_PX
      const candidates: [number, Vec2][] = shown.length
        ? shown.map((q, id) => [id, q])
        : ed.pins.map((q) => [q.id, [q.x, q.y]])
      for (const [id, [x, y]] of candidates) {
        const d = Math.hypot(
          view.ox + x * view.scale - p[0],
          view.oy + y * view.scale - p[1],
        )
        if (d < bestD) {
          bestD = d
          best = id
        }
      }
      return best
    },
    [ed.pins, overlay, shown, view],
  )

  const localPoint = (e: ReactPointerEvent): Vec2 => {
    const r = (e.target as HTMLCanvasElement).getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!view || e.button !== 0 || !ed.loaded) return
    const p = localPoint(e)
    const [x, y] = toImage(p)
    const hit = hitTest(p)
    if (hit !== null && e.altKey) {
      if (pinned.has(hit))
        edit((ed0) => ({ ...ed0, pins: ed0.pins.filter((q) => q.id !== hit) }))
      return
    }
    if (hit !== null) {
      dragRef.current = hit
      e.currentTarget.setPointerCapture(e.pointerId)
      edit((ed0) => {
        const base = ed0.pins.length ? ed0.pins : pinsFromPoints(ed0.basePoints)
        return {
          ...ed0,
          source: 'manual',
          basePoints: [],
          status: null,
          pins: setPin(base, { id: hit, x, y }),
        }
      })
      return
    }
    if (placing !== null)
      edit((ed0) => ({
        ...ed0,
        status: null,
        pins: setPin(ed0.pins, { id: placing, x, y }),
      }))
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const p = localPoint(e)
    setPointer(p)
    const id = dragRef.current
    if (id === null) return
    const [x, y] = toImage(p)
    edit((ed0) => ({ ...ed0, pins: setPin(ed0.pins, { id, x, y }) }), false)
  }

  const onPointerUp = () => {
    dragRef.current = null
  }

  // ---- render
  const keyDone = info
    ? Array.from(
        { length: Math.ceil(info.count / KEY_EVERY) },
        (_, i) => i * KEY_EVERY,
      ).filter(
        (f) =>
          summaries[f]?.source === 'manual' &&
          summaries[f].status !== 'partial',
      ).length
    : 0
  const keyTotal = info ? Math.ceil(info.count / KEY_EVERY) : 0

  let hint: string
  if (ed.status === 'empty') hint = 'Oznaczona jako: brak gitary'
  else if (ed.status === 'skip') hint = 'Oznaczona jako: pominięta'
  else if (placing !== null) hint = `Kliknij: ${pinName(placing)}`
  else if (fit)
    hint = `Dopasowanie: ${fit.rmsError.toFixed(1)} px błędu przypiętych punktów. Przeciągnij punkt, żeby poprawić.`
  else if (shown.length)
    hint = ed.reviewed
      ? 'Automatyczna, sprawdzona'
      : ed.quality === null
        ? 'Automatyczna, liczona tylko z jednej strony. Enter = dobra, przeciągnij punkt = popraw.'
        : `Automatyczna, rozjazd ${ed.quality.toFixed(1)} px. Enter = dobra, przeciągnij punkt = popraw.`
  else hint = ''

  return (
    <div className="lab">
      <header className="lab-bar">
        <span className="brand">fretvision · zaznaczanie</span>
        <label className="field">
          <span>Klip</span>
          <select
            value={clip ?? ''}
            onChange={(e) => void changeClip(e.target.value)}
          >
            {clips.map((c) => (
              <option key={c.clip} value={c.clip}>
                {c.clip}
              </option>
            ))}
          </select>
        </label>
        <div className="seg" role="group" aria-label="Które klatki">
          {(
            [
              ['key', 'Kluczowe'],
              ['review', 'Do sprawdzenia'],
              ['all', 'Wszystkie'],
            ] as const
          ).map(([f, name]) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {name}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Od</span>
          <select
            value={nearFret}
            onChange={(e) => setNearFret(Number(e.target.value))}
          >
            {Array.from({ length: farFret }, (_, f) => (
              <option key={f} value={f}>
                {fretLabel(f)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>do</span>
          <select
            value={farFret}
            onChange={(e) => setFarFret(Number(e.target.value))}
          >
            {Array.from(
              { length: FRETS - nearFret },
              (_, i) => nearFret + 1 + i,
            ).map((f) => (
              <option key={f} value={f}>
                {fretLabel(f)}
              </option>
            ))}
          </select>
        </label>
        <span className="progress" data-testid="progress">
          Kluczowe: {keyDone}/{keyTotal}
        </span>
        <button
          type="button"
          className="ghost"
          onClick={() => setHelp((h) => !h)}
        >
          Skróty
        </button>
      </header>

      <aside className="lab-list" ref={listRef}>
        {frames.length === 0 && <p className="empty">Nic tu nie ma</p>}
        {frames.map((f) => (
          <button
            key={f}
            type="button"
            aria-current={f === t}
            className={`frame-item ${summaryColor(summaries[f])}`}
            onClick={() => void commit(ed, f)}
          >
            <span>{(f / (info?.fps ?? 10)).toFixed(1)} s</span>
            <i aria-hidden="true" />
          </button>
        ))}
      </aside>

      <main className="lab-stage" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          style={{ width: size.w, height: size.h }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => setPointer(null)}
          data-testid="label-canvas"
        />
        {!img && <p className="lab-notice">Ładuję klatkę…</p>}
        {help && (
          <div className="lab-help" role="dialog" aria-label="Skróty">
            <h2>Jak zaznaczać</h2>
            <p>
              Kliknij 4 punkty tam, gdzie siodełko i wybrany próg stykają się z
              krawędzią podstrunnicy: najpierw po stronie grubej struny, potem
              cienkiej. Reszta progów dopasuje się sama. Przeciągnij dowolny
              punkt, żeby go poprawić (zostanie przypięty).
            </p>
            <dl>
              <dt>Enter / →</dt>
              <dd>zapisz i dalej</dd>
              <dt>←</dt>
              <dd>poprzednia</dd>
              <dt>C</dt>
              <dd>skopiuj punkty z poprzedniej zaznaczonej</dd>
              <dt>Z / Backspace</dt>
              <dd>cofnij</dd>
              <dt>R</dt>
              <dd>wyczyść klatkę</dd>
              <dt>E</dt>
              <dd>brak gitary w kadrze</dd>
              <dt>X</dt>
              <dd>pomiń (rozmazana, nie da się)</dd>
              <dt>Alt + klik</dt>
              <dd>odepnij punkt</dd>
              <dt>[ ]</dt>
              <dd>zmień dalszy próg</dd>
              <dt>V</dt>
              <dd>pokaż / ukryj nakładkę</dd>
            </dl>
            <button
              type="button"
              className="ghost"
              onClick={() => setHelp(false)}
            >
              Zamknij
            </button>
          </div>
        )}
      </main>

      <footer className="lab-status">
        <span>
          {info ? `${(t / info.fps).toFixed(1)} s · klatka ${t}` : ''}
          {ed.dirty ? ' · niezapisane' : ''}
        </span>
        <span className="hint" data-testid="hint">
          {hint}
        </span>
        {message && (
          <button
            type="button"
            className="msg"
            onClick={() => setMessage(null)}
          >
            {message} ✕
          </button>
        )}
      </footer>
    </div>
  )
}
