import { memo, useId } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AnimateIcon } from '@animate-ui/react/icons'
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number'
import { CircleQuestionMark } from '@/components/animate-ui/icons/hugeicons/circle-question-mark'
import { Gauge } from '@/components/animate-ui/icons/hugeicons/gauge'
import { Hourglass } from '@/components/animate-ui/icons/hugeicons/hourglass'
import { Expand } from '@/components/animate-ui/icons/hugeicons/expand'
import { Shrink } from '@/components/animate-ui/icons/hugeicons/shrink'
import { Pause } from '@/components/animate-ui/icons/hugeicons/pause'
import { Play } from '@/components/animate-ui/icons/hugeicons/play'
import { Repeat } from '@/components/animate-ui/icons/hugeicons/repeat'
import { SkipBack } from '@/components/animate-ui/icons/hugeicons/skip-back'
import { SkipForward } from '@/components/animate-ui/icons/hugeicons/skip-forward'
import { Timer } from '@/components/animate-ui/icons/hugeicons/timer'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Toggle } from '@/components/ui/toggle'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useT } from '../i18n'
import type { LoopRange } from '../song/clock'
import {
  ActionButton,
  ControlGroup,
  Divider,
  Hint,
  StateDot,
  StateToggle,
} from './controls'
import { TEMPO_MAX, TEMPO_MIN, TEMPO_STEP } from './keys'

// One button whose icon turns from play into pause
function PlayButton({
  playing,
  onClick,
  disabled,
}: {
  playing: boolean
  onClick: () => void
  disabled: boolean
}) {
  const t = useT()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <AnimateIcon animateOnHover asChild>
          <Button
            size="icon-lg"
            className="rounded-full"
            aria-label={playing ? t.transport.pause : t.transport.play}
            aria-pressed={playing}
            aria-keyshortcuts="Space"
            data-testid="play"
            onClick={onClick}
            disabled={disabled}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={playing ? 'pause' : 'play'}
                className="grid place-items-center"
                initial={{ opacity: 0, scale: 0.6, rotate: -45 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.6, rotate: 45 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              >
                {playing ? <Pause size={22} /> : <Play size={22} />}
              </motion.span>
            </AnimatePresence>
          </Button>
        </AnimateIcon>
      </TooltipTrigger>
      <TooltipContent side="top">
        {playing ? t.transport.pause : t.transport.play}
        <Kbd>{t.keyNames.space}</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

function TempoControl({
  tempo,
  onTempo,
}: {
  tempo: number
  onTempo: (t: number) => void
}) {
  const t = useT()
  return (
    <div className="flex items-center gap-3" data-tour="tempo">
      <Tooltip>
        <TooltipTrigger asChild>
          <AnimateIcon animateOnHover asChild>
            <span className="flex h-11 cursor-default items-center gap-1.5 text-muted-foreground">
              <Gauge size={18} />
              <span className="hidden label-mono text-micro sm:inline">
                {t.transport.tempo}
              </span>
            </span>
          </AnimateIcon>
        </TooltipTrigger>
        <Hint label={t.transport.tempoHint} shortcut={['−', '+']} />
      </Tooltip>
      <Slider
        aria-label={t.transport.tempo}
        aria-keyshortcuts="Minus Plus"
        className="w-28 md:w-36"
        min={TEMPO_MIN}
        max={TEMPO_MAX}
        step={TEMPO_STEP}
        value={[tempo]}
        onValueChange={([v]) => onTempo(v)}
      />
      <span
        data-testid="tempo"
        className="inline-flex w-12 items-baseline justify-end font-mono text-row text-foreground tabular-nums"
        aria-hidden="true"
      >
        <SlidingNumber number={tempo} initiallyStable />
        <span className="ml-0.5 text-xs text-subtle">%</span>
      </span>
    </div>
  )
}

function LoopControl({
  loop,
  onToggle,
  disabled,
}: {
  loop: LoopRange | null
  onToggle: () => void
  disabled: boolean
}) {
  const t = useT()
  const range = loop ? t.units.barRange(loop.first, loop.last) : null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <AnimateIcon animateOnHover asChild>
          <Toggle
            variant="outline"
            pressed={!!loop}
            onPressedChange={onToggle}
            disabled={disabled}
            aria-label={range ? t.transport.loopAria(range) : t.transport.loop}
            aria-keyshortcuts="BracketLeft BracketRight"
            data-testid="loop"
            data-tour="loop"
            className="gap-2 px-2.5 transition-[color,background-color,border-color,scale] active:scale-[0.97] sm:px-3"
          >
            <Repeat size={18} />
            <span className="relative grid overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={range ?? 'off'}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  className={
                    range
                      ? 'font-mono text-xs tabular-nums'
                      : 'hidden xl:inline'
                  }
                >
                  {range ?? t.transport.loop}
                </motion.span>
              </AnimatePresence>
            </span>
            <StateDot on={!!loop} seed="loop" />
          </Toggle>
        </AnimateIcon>
      </TooltipTrigger>
      <Hint
        label={loop ? t.transport.loopOff : t.transport.loopHint}
        shortcut={['[', ']']}
      />
    </Tooltip>
  )
}

function WaitSwitch({
  on,
  onChange,
  disabled,
}: {
  on: boolean
  onChange: (on: boolean) => void
  disabled: boolean
}) {
  const id = useId()
  const t = useT()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <label
          htmlFor={id}
          data-tour="wait"
          className="relative isolate flex h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors duration-(--dur-micro) select-none hover:text-foreground has-data-[state=checked]:text-foreground"
        >
          <InkSwatch
            seed="wait-switch"
            variant="wash"
            overflowX={0}
            overflowY={0}
            className="sumi-wash"
          />
          <Switch
            id={id}
            checked={on}
            onCheckedChange={onChange}
            disabled={disabled}
            aria-keyshortcuts="W"
            data-testid="wait-mode"
          />
          <span className="hidden sm:inline">{t.transport.wait}</span>
          <span className="sm:hidden">{t.transport.waitShort}</span>
        </label>
      </TooltipTrigger>
      <Hint label={t.transport.waitHint} shortcut="W" />
    </Tooltip>
  )
}

export type TransportProps = {
  disabled: boolean
  playing: boolean
  onToggle: () => void
  onStep: (dir: 1 | -1) => void
  loop: LoopRange | null
  onLoopToggle: () => void
  tempo: number
  onTempo: (t: number) => void
  waitMode: boolean
  onWaitMode: (on: boolean) => void
  metronome: boolean
  onMetronome: (on: boolean) => void
  countIn: boolean
  onCountIn: (on: boolean) => void
  onHelp: () => void
  fullscreen: boolean
  onFullscreen: () => void
}

// Playback controls, every one with a tooltip naming its key
export const Transport = memo(function Transport(p: TransportProps) {
  const t = useT()
  return (
    <footer className="relative flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 bg-surface px-2 py-2 md:gap-x-4 md:px-4">
      <BrushRule
        seed="practice:transport"
        weight={2}
        drawIn
        delay={120}
        className="top-0 text-line"
      />
      <div className="flex items-center gap-1" data-tour="transport-play">
        <ActionButton
          label={t.transport.prev}
          shortcut="←"
          onClick={() => p.onStep(-1)}
          disabled={p.disabled}
        >
          <SkipBack size={20} />
        </ActionButton>
        <PlayButton
          playing={p.playing}
          onClick={p.onToggle}
          disabled={p.disabled}
        />
        <ActionButton
          label={t.transport.next}
          shortcut="→"
          onClick={() => p.onStep(1)}
          disabled={p.disabled}
        >
          <SkipForward size={20} />
        </ActionButton>
      </div>

      <Divider seed="transport:a" className="hidden h-7 md:block" />

      <LoopControl
        loop={p.loop}
        onToggle={p.onLoopToggle}
        disabled={p.disabled}
      />
      <TempoControl tempo={p.tempo} onTempo={p.onTempo} />

      <Divider seed="transport:b" className="hidden h-7 md:block" />

      <ControlGroup label={t.transport.aids}>
        <WaitSwitch
          on={p.waitMode}
          onChange={p.onWaitMode}
          disabled={p.disabled}
        />
        <Divider seed="aids:a" />
        <StateToggle
          grouped
          label={t.transport.metronome}
          hint={t.transport.metronome}
          shortcut="M"
          testId="metronome"
          labelClassName="hidden xl:inline"
          pressed={p.metronome}
          onPressedChange={p.onMetronome}
          icon={<Timer size={18} />}
        />
        <Divider seed="aids:b" />
        <StateToggle
          grouped
          label={t.transport.countIn}
          hint={t.transport.countInHint}
          testId="count-in-toggle"
          labelClassName="hidden xl:inline"
          pressed={p.countIn}
          onPressedChange={p.onCountIn}
          icon={<Hourglass size={18} />}
        />
      </ControlGroup>

      <div className="ml-auto flex items-center gap-1">
        <ActionButton
          label={t.transport.help}
          shortcut="?"
          onClick={p.onHelp}
          data-testid="help"
          data-tour="help"
        >
          <CircleQuestionMark size={20} />
        </ActionButton>
        <ActionButton
          label={
            p.fullscreen ? t.transport.exitFullscreen : t.transport.fullscreen
          }
          shortcut="F"
          onClick={p.onFullscreen}
        >
          {p.fullscreen ? <Shrink size={20} /> : <Expand size={20} />}
        </ActionButton>
      </div>
    </footer>
  )
})
