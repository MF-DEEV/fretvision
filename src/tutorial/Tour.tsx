import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Dialog } from 'radix-ui'
import { AnimateIcon } from '@animate-ui/react/icons'
import { RotateCcw } from '@/components/animate-ui/icons/hugeicons/rotate-ccw'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { Button } from '@/components/ui/button'
import { ProgressRule } from '../practice/ink'
import { useT } from '../i18n'
import type { Fingered } from '../song/fingering'
import { describeBeat } from './describe'
import { NeckSample } from './NeckSample'
import {
  padRect,
  placeCard,
  type Rect,
  type Size,
  unionRect,
} from './placement'
import { beatSample, TOUR_SAMPLES, type Sample } from './samples'
import { stepText, TOUR_STEPS, type TourStep } from './steps'

const EASE = [0.23, 1, 0.32, 1] as const
const CARD_W = 360
const DIM = 'rgba(0,0,0,0.62)'

export type TourEnd = 'skip' | 'done' | 'try'

type Found = { rect: Rect | null; target: string | null; view: Size }

const visible = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 ? r : null
}

// Where the step's target is now; null when none of its targets is on screen
function measure(step: TourStep): Found {
  const view = { w: window.innerWidth, h: window.innerHeight }
  const rects: Rect[] = []
  let target: string | null = null
  for (const t of step.targets) {
    const els = document.querySelectorAll(`[data-tour="${t}"]`)
    const hit = [...els].map(visible).find(Boolean)
    if (!hit) continue
    target ??= t
    rects.push({ x: hit.x, y: hit.y, w: hit.width, h: hit.height })
    if (!step.union) break
  }
  const box = unionRect(rects)
  return { rect: box && padRect(box, view), target, view }
}

const same = (a: Found, b: Found) =>
  a.target === b.target &&
  a.view.w === b.view.w &&
  a.view.h === b.view.h &&
  (a.rect === b.rect ||
    (!!a.rect &&
      !!b.rect &&
      Math.abs(a.rect.x - b.rect.x) < 0.5 &&
      Math.abs(a.rect.y - b.rect.y) < 0.5 &&
      Math.abs(a.rect.w - b.rect.w) < 0.5 &&
      Math.abs(a.rect.h - b.rect.h) < 0.5))

// follows the target while the layout moves (panel sliding in, window resized)
function useTarget(step: TourStep): Found {
  const [seen, setSeen] = useState(step)
  const [found, setFound] = useState<Found>(() => measure(step))
  // a new step is measured right away, so its first render already knows the target
  if (seen !== step) {
    setSeen(step)
    setFound(measure(step))
  }
  useLayoutEffect(() => {
    let raf = 0
    const tick = () => {
      const next = measure(step)
      setFound((f) => (same(f, next) ? f : next))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [step])
  return found
}

const pad2 = (n: number) => String(n).padStart(2, '0')

export type TourProps = {
  open: boolean
  onEnd: (how: TourEnd) => void
  firstBeat: { now: Fingered[]; next: Fingered[] }
  waitMode: boolean
  onWaitMode: (on: boolean) => void
}

// Coach marks over the practice screen: the rest of the screen dims, a window framed
// in white brush strokes shows the control the card talks about. Modal (focus stays in the card), Esc
// or "Pomiń" ends it, ← → walk the steps.
export function Tour(props: TourProps) {
  return (
    <AnimatePresence>
      {props.open && <TourLayer key="tour" {...props} />}
    </AnimatePresence>
  )
}

function TourLayer({ onEnd, firstBeat, waitMode, onWaitMode }: TourProps) {
  const t = useT()
  const reduce = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [replay, setReplay] = useState(0)
  const [moved, setMoved] = useState(false) // past the first step at least once
  const step = TOUR_STEPS[index]
  const last = index === TOUR_STEPS.length - 1
  const { rect, target, view } = useTarget(step)
  const cardRef = useRef<HTMLDivElement>(null)
  const primaryRef = useRef<HTMLButtonElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  // the portal mounts its content a frame later, so the card is watched once it exists
  const [cardEl, setCardEl] = useState<HTMLDivElement | null>(null)
  const setCard = useCallback((el: HTMLDivElement | null) => {
    cardRef.current = el
    setCardEl(el)
  }, [])
  useLayoutEffect(() => {
    if (!cardEl) return
    const ro = new ResizeObserver(() =>
      setSize({ w: cardEl.offsetWidth, h: cardEl.offsetHeight }),
    )
    ro.observe(cardEl)
    return () => ro.disconnect()
  }, [cardEl])

  const firstText = useMemo(
    () => describeBeat(firstBeat.now, t),
    [firstBeat, t],
  )
  const text = stepText(step, t, { target, firstBeat: firstText })
  const body = text.body
  const sample: Sample | null = useMemo(() => {
    if (step.sample === 'first')
      return beatSample(firstBeat.now, firstBeat.next)
    return step.sample ? TOUR_SAMPLES[step.sample] : null
  }, [step, firstBeat])

  const go = useCallback((to: number) => {
    setIndex(Math.max(0, Math.min(TOUR_STEPS.length - 1, to)))
    setReplay(0)
    setMoved(true)
  }, [])

  // a new step is read out (not the first: the dialog itself is); the focus stays on
  // the button that moved it, or goes to the main one when that button is gone
  const spoken = moved
    ? t.tour.spoken(index + 1, TOUR_STEPS.length, text.title, body)
    : ''
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const card = cardRef.current
      const at = document.activeElement
      if (card && (!at || at === card || !card.contains(at)))
        primaryRef.current?.focus()
    })
    return () => cancelAnimationFrame(raf)
  }, [index])

  const place = size ? placeCard(rect, { w: CARD_W, h: size.h }, view) : null
  const move = reduce ? { duration: 0 } : { duration: 0.26, ease: EASE }
  const fade = (ms: number) => ({ duration: reduce ? 0.12 : ms / 1000 })
  const narrow = view.w < 640

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onEnd('skip')}>
      <Dialog.Portal forceMount>
        <motion.div
          aria-hidden="true"
          data-testid="tour-spotlight"
          className="pointer-events-none fixed top-0 left-0 z-50 isolate rounded-sm"
          initial={{ opacity: 0 }}
          animate={{
            opacity: 1,
            x: rect ? rect.x : view.w / 2,
            y: rect ? rect.y : view.h / 2,
            width: rect ? rect.w : 0,
            height: rect ? rect.h : 0,
            transition: { ...move, opacity: fade(260) },
          }}
          exit={{ opacity: 0, transition: fade(180) }}
          style={{ boxShadow: `0 0 0 200vmax ${DIM}` }}
        >
          {rect && (
            <BrushFrame
              seed="tour-spotlight"
              weight={1.8}
              inset={-1}
              className="text-white/85"
            />
          )}
        </motion.div>
        <Dialog.Content
          forceMount
          asChild
          aria-modal="true"
          data-testid="tour"
          data-step={step.id}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            primaryRef.current?.focus()
          }}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' && !last) {
              e.preventDefault()
              go(index + 1)
            } else if (e.key === 'ArrowLeft' && index > 0) {
              e.preventDefault()
              go(index - 1)
            }
          }}
        >
          <motion.div
            ref={setCard}
            className="fixed top-0 left-0 z-50 outline-none"
            style={{ width: place?.w ?? CARD_W }}
            initial={{ opacity: 0, x: place?.x ?? 0, y: (place?.y ?? 0) + 8 }}
            animate={
              place
                ? {
                    opacity: 1,
                    x: place.x,
                    y: place.y,
                    transition: { ...move, opacity: fade(260) },
                  }
                : { opacity: 0 }
            }
            exit={{ opacity: 0, transition: fade(180) }}
          >
            <div className="grain relative isolate max-h-[calc(100svh-2rem)] overflow-x-hidden overflow-y-auto rounded-sm bg-surface text-sm text-foreground">
              <BrushFrame
                seed="tour-card"
                weight={1.6}
                inset={2}
                className="text-line-strong"
              />
              <div className="flex flex-col gap-3 p-4">
                <div className="flex h-5 items-center gap-3">
                  <span className="label-mono">{t.tour.label}</span>
                  {/* how far along: a stroke of ink growing over a grey one */}
                  <span className="relative h-2 flex-1">
                    <ProgressRule
                      seed="tour-progress"
                      value={(index + 1) / TOUR_STEPS.length}
                      weight={1.8}
                      className="inset-0"
                      trackClassName="text-line-strong"
                    />
                  </span>
                  <span
                    className="font-mono text-xs text-subtle tabular-nums"
                    data-testid="tour-count"
                  >
                    {pad2(index + 1)}/{pad2(TOUR_STEPS.length)}
                  </span>
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={step.id}
                    className="flex flex-col gap-3"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: fade(160) }}
                    exit={{ opacity: 0, transition: fade(100) }}
                  >
                    {sample && (
                      <div className="relative">
                        <NeckSample
                          sample={sample}
                          height={narrow ? 84 : 104}
                          replay={replay}
                          label={t.tour.example(text.title)}
                          className="overflow-hidden rounded-sm bg-black"
                        />
                        {sample.duration > 0 && !reduce && (
                          <AnimateIcon animateOnHover asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={t.tour.replay}
                              data-testid="tour-replay"
                              className="absolute top-0 right-0 rounded-sm bg-black/60"
                              onClick={() => setReplay((r) => r + 1)}
                            >
                              <RotateCcw size={18} />
                            </Button>
                          </AnimateIcon>
                        )}
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <Dialog.Title className="m-0 font-display text-[1.0625rem] leading-snug font-semibold tracking-[0.015em] text-balance">
                        {text.title}
                      </Dialog.Title>
                      <Dialog.Description className="m-0 text-meta text-pretty text-muted-foreground">
                        {body}
                        {reduce && text.still ? ` ${text.still}` : ''}
                      </Dialog.Description>
                    </div>
                    {step.action === 'wait-on' && (
                      <Button
                        variant="outline"
                        className="self-start"
                        data-testid="tour-wait-on"
                        aria-pressed={waitMode}
                        disabled={waitMode}
                        onClick={() => {
                          onWaitMode(true)
                          // the button turns disabled: the focus moves on
                          primaryRef.current?.focus()
                        }}
                      >
                        {waitMode ? t.tour.waitIsOn : t.tour.waitOn}
                      </Button>
                    )}
                  </motion.div>
                </AnimatePresence>
                <div className="flex items-center gap-2 pt-1">
                  {last ? (
                    <Button
                      variant="secondary"
                      inkDir="back"
                      data-testid="tour-back"
                      onClick={() => go(index - 1)}
                    >
                      {t.common.back}
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      className="-ml-2"
                      data-testid="tour-skip"
                      onClick={() => onEnd('skip')}
                    >
                      {t.common.skip}
                    </Button>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    {index > 0 && !last && (
                      <Button
                        variant="secondary"
                        inkDir="back"
                        data-testid="tour-back"
                        onClick={() => go(index - 1)}
                      >
                        {t.common.back}
                      </Button>
                    )}
                    {last ? (
                      <>
                        <Button
                          variant="ghost"
                          data-testid="tour-done"
                          onClick={() => onEnd('done')}
                        >
                          {t.tour.notNow}
                        </Button>
                        <Button
                          ref={primaryRef}
                          data-testid="tour-try"
                          onClick={() => onEnd('try')}
                        >
                          {t.tour.try}
                        </Button>
                      </>
                    ) : (
                      <Button
                        ref={primaryRef}
                        data-testid="tour-next"
                        onClick={() => go(index + 1)}
                      >
                        {t.common.next}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              <p className="sr-only" aria-live="polite">
                {spoken}
              </p>
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
