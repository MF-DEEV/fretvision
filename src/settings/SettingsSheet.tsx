import { type ReactNode, useId, useRef } from 'react'
import { useNavigate } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import { ShimmeringText } from '@animate-ui/react/primitives/texts/shimmering'
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number'
import { Refresh } from '@/components/animate-ui/icons/hugeicons/refresh'
import { Camera } from '@/components/animate-ui/icons/hugeicons/camera'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import type { FingerCheckState } from '../hand/useFingerCheck'
import { type Messages, setLang, useLang, useT } from '../i18n'
import { LANG_NAMES, LANGS } from '../i18n/lang'
import type { CameraInfo } from '../media/devices'
import { useCameraList } from '../media/useCameraList'
import { useMicLevel } from '../media/useMicLevel'
import { shortcuts } from '../practice/shortcuts'
import { TuningPanel, type TuningPanelProps } from '../practice/TuningControl'
import type { DetectionState } from '../vision/useFretDetection'
import {
  type Handedness,
  type OverlaySettings,
  updateOverlay,
  updateSettings,
  useSettings,
} from './store'
import { useCalibration } from './useCalibration'

export type CameraControl = {
  cameras: CameraInfo[]
  activeId: string | null
  select: (id: string) => void
}

export type ModelInfo = { detection: DetectionState; hand: FingerCheckState }

const SECTION =
  'flex flex-col gap-2 border-b border-line px-4 py-5 last:border-b-0'
const HEADING = 'm-0 label-mono'

const OVERLAY_ROWS: (keyof OverlaySettings)[] = [
  'fingerNumbers',
  'noteNames',
  'fretNumbers',
  'strings',
]

// The settings sheet (docs/DESIGN.md "4. Ustawienia"). On the practice screen it drives
// the live camera, shares its microphone for the tuning and shows the models live; in
// the library it only remembers the choices for the next practice.
export function SettingsSheet({
  open,
  onOpenChange,
  camera,
  tuning,
  model,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  camera?: CameraControl
  tuning?: TuningPanelProps
  model?: ModelInfo
}) {
  const navigate = useNavigate()
  const t = useT()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        data-testid="settings"
      >
        <SheetHeader className="border-b border-line">
          <SheetTitle>{t.settings.title}</SheetTitle>
          <SheetDescription>{t.settings.description}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <LanguageSection />
          <CameraSection camera={camera} open={open} />
          <OverlaySection />
          <HandSection />
          <section className={SECTION} aria-labelledby="settings-tuning">
            <h3 id="settings-tuning" className={HEADING}>
              {t.tuning.title}
            </h3>
            <p className="m-0 text-sm text-muted-foreground">
              {t.settings.tuningIntro}
            </p>
            {tuning ? <TuningPanel {...tuning} /> : <OwnTuning />}
          </section>
          <ModelSection model={model} />
          <ShortcutsSection />
          <section className={SECTION}>
            <h3 className={HEADING}>{t.settings.firstSteps}</h3>
            <p className="m-0 text-sm text-muted-foreground">
              {t.settings.firstStepsHint}
            </p>
            <AnimateIcon animateOnHover asChild>
              <Button
                variant="outline"
                className="self-start"
                data-testid="rerun-wizard"
                onClick={() => {
                  onOpenChange(false)
                  navigate('/start')
                }}
              >
                <Refresh size={18} />
                {t.settings.rerun}
              </Button>
            </AnimateIcon>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// Polski or English; each name is written in its own language. Until one is picked
// the browser's language decides, and that one shows as selected.
function LanguageSection() {
  const t = useT()
  const lang = useLang()
  const index = LANGS.indexOf(lang)
  return (
    <section className={SECTION} aria-labelledby="settings-language">
      <h3 id="settings-language" className={HEADING}>
        {t.settings.language}
      </h3>
      <ToggleGroup
        type="single"
        value={lang}
        onValueChange={(v) => {
          if (v === 'pl' || v === 'en') setLang(v)
        }}
        aria-labelledby="settings-language"
        spacing={0}
        className="relative grid w-full grid-cols-2 rounded-lg border border-line p-1"
        data-testid="language"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-md bg-raised transition-transform duration-(--dur-state) ease-(--ease-out-ui)"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
        {LANGS.map((l) => (
          <ToggleGroupItem
            key={l}
            value={l}
            lang={l}
            data-testid={`language-${l}`}
            className="relative h-11 rounded-md bg-transparent text-muted-foreground transition-[color,scale] hover:bg-transparent hover:text-foreground active:scale-[0.97] aria-checked:bg-transparent aria-checked:text-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground"
          >
            {LANG_NAMES[l]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="m-0 text-xs text-muted-foreground">
        {t.settings.languageHint}
      </p>
    </section>
  )
}

// a whole row is the switch's label, so the target is the row, not the 32 px switch
function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  testId,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (on: boolean) => void
  testId?: string
}) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-(--dur-micro) select-none hover:bg-raised active:bg-raised"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm text-foreground">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        data-testid={testId}
      />
    </label>
  )
}

function CameraSection({
  camera,
  open,
}: {
  camera?: CameraControl
  open: boolean
}) {
  const { mirror } = useSettings()
  const t = useT()
  // without the practice screen's live camera: list them and remember the choice
  const own = useCameraList(open && !camera)
  const c = camera ?? own
  return (
    <section className={SECTION} aria-labelledby="settings-camera">
      <h3 id="settings-camera" className={HEADING}>
        {t.common.camera}
      </h3>
      <Select
        value={c.activeId ?? ''}
        onValueChange={c.select}
        disabled={c.cameras.length === 0}
      >
        <AnimateIcon animateOnHover asChild>
          <SelectTrigger
            aria-label={t.common.camera}
            className="w-full gap-2"
            data-testid="settings-camera"
          >
            <Camera size={18} className="shrink-0 text-muted-foreground" />
            <SelectValue placeholder={t.common.noCameraFound} />
          </SelectTrigger>
        </AnimateIcon>
        <SelectContent position="popper">
          {c.cameras.map((cam) => (
            <SelectItem key={cam.deviceId} value={cam.deviceId}>
              {cam.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!camera && c.cameras.length > 0 && !own.named && (
        <p className="m-0 text-xs text-muted-foreground">
          {t.settings.cameraNames}
        </p>
      )}
      <SwitchRow
        label={t.common.mirror}
        hint={t.common.mirrorHint}
        checked={mirror}
        onChange={(on) => updateSettings({ mirror: on })}
        testId="settings-mirror"
      />
    </section>
  )
}

function OverlaySection() {
  const { overlay } = useSettings()
  const t = useT()
  return (
    <section className={SECTION} aria-labelledby="settings-overlay">
      <h3 id="settings-overlay" className={HEADING}>
        {t.settings.overlay}
      </h3>
      {OVERLAY_ROWS.map((key) => (
        <SwitchRow
          key={key}
          label={t.settings[key]}
          hint={t.settings[`${key}Hint`]}
          checked={overlay[key]}
          onChange={(on) => updateOverlay({ [key]: on })}
          testId={`overlay-${key}`}
        />
      ))}
    </section>
  )
}

const HANDS: Handedness[] = ['right', 'left']

export function HandChoice({ className }: { className?: string }) {
  const { handedness } = useSettings()
  const t = useT()
  const index = HANDS.indexOf(handedness)
  return (
    <ToggleGroup
      type="single"
      value={handedness}
      onValueChange={(v) =>
        v && updateSettings({ handedness: v as Handedness })
      }
      aria-label={t.settings.guitar}
      spacing={0}
      className={cn(
        'relative grid w-full grid-cols-2 rounded-lg border border-line p-1',
        className,
      )}
      data-testid="handedness"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-md bg-raised transition-transform duration-(--dur-state) ease-(--ease-out-ui)"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {HANDS.map((h) => (
        <ToggleGroupItem
          key={h}
          value={h}
          className="relative h-11 rounded-md bg-transparent text-muted-foreground transition-[color,scale] hover:bg-transparent hover:text-foreground active:scale-[0.97] aria-checked:bg-transparent aria-checked:text-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground"
        >
          {t.settings[h]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function HandSection() {
  const { handedness } = useSettings()
  const t = useT()
  return (
    <section className={SECTION} aria-labelledby="settings-hand">
      <h3 id="settings-hand" className={HEADING}>
        {t.settings.guitar}
      </h3>
      <HandChoice />
      <p className="m-0 text-xs text-muted-foreground" aria-live="polite">
        {handedness === 'left' ? t.settings.leftHint : t.settings.rightHint}
      </p>
    </section>
  )
}

// Calibration in the library: opens the microphone only for it, closes with the sheet
function OwnTuning() {
  const meterRef = useRef<HTMLSpanElement>(null)
  const mic = useMicLevel(meterRef)
  const stream = mic.state.status === 'live' ? mic.state.stream : null
  const cal = useCalibration(stream)
  const startMic = mic.start
  const t = useT()
  return (
    <div className="flex flex-col gap-3">
      <TuningPanel
        tuning={cal.tuning}
        calibrating={cal.calibrating}
        micReady={!!stream}
        onCalibrate={async () => {
          if (!stream) await startMic()
          cal.start()
        }}
        onSave={cal.save}
        onCancel={cal.cancel}
        onStandard={cal.standard}
      />
      <span
        role="meter"
        aria-label={t.common.micLevel}
        aria-valuemin={0}
        aria-valuemax={1}
        className={cn(
          'block h-1.5 overflow-hidden rounded-full bg-line-strong transition-opacity duration-(--dur-state)',
          stream ? 'opacity-100' : 'opacity-0',
        )}
      >
        <span
          ref={meterRef}
          className="block h-full origin-left scale-x-0 bg-foreground"
        />
      </span>
      {mic.state.status === 'error' && (
        <p className="m-0 text-sm" role="alert">
          {t.common.micError(mic.state.message)}
        </p>
      )}
    </div>
  )
}

function ModelRow({
  label,
  state,
  ms,
  testId,
}: {
  label: string
  state: ReactNode
  ms: number | null
  testId: string
}) {
  return (
    <div className="flex min-h-11 items-center gap-3" data-testid={testId}>
      <span className="flex-1 text-sm">{label}</span>
      <span className="font-mono text-sm text-muted-foreground">{state}</span>
      <span className="inline-flex w-20 items-baseline justify-end gap-1 font-mono text-sm text-foreground tabular-nums">
        {ms === null ? (
          <span className="text-subtle">-</span>
        ) : (
          <>
            <SlidingNumber number={ms} initiallyStable />
            <span className="text-xs text-subtle">ms</span>
          </>
        )}
      </span>
    </div>
  )
}

const BACKEND = { webgpu: 'WebGPU', wasm: 'WASM' } as const

function statusText(
  s: DetectionState | FingerCheckState,
  live: string,
  t: Messages,
): ReactNode {
  switch (s.status) {
    case 'off':
      return t.settings.off
    case 'loading':
      return (
        <ShimmeringText
          text={t.settings.loading}
          color="var(--muted)"
          shimmeringColor="var(--text)"
        />
      )
    case 'missing':
      return t.settings.missing
    case 'error':
      return t.settings.error
    case 'running':
      return live
  }
}

function ModelSection({ model }: { model?: ModelInfo }) {
  const t = useT()
  return (
    <section className={SECTION} aria-labelledby="settings-model">
      <h3 id="settings-model" className={HEADING}>
        {t.settings.models}
      </h3>
      {model ? (
        <>
          <ModelRow
            label={t.settings.neck}
            testId="model-neck"
            state={statusText(
              model.detection,
              model.detection.status === 'running'
                ? BACKEND[model.detection.backend]
                : '',
              t,
            )}
            ms={
              model.detection.status === 'running' ? model.detection.ms : null
            }
          />
          <ModelRow
            label={t.settings.hand}
            testId="model-hand"
            state={statusText(
              model.hand,
              model.hand.status === 'running' ? model.hand.delegate : '',
              t,
            )}
            ms={
              model.hand.status === 'running' && model.hand.ms !== null
                ? Math.round(model.hand.ms)
                : null
            }
          />
          <p className="m-0 text-xs text-muted-foreground">
            {t.settings.perFrame}
          </p>
        </>
      ) : (
        <p className="m-0 text-sm text-muted-foreground">
          {t.settings.modelsLater}
        </p>
      )}
    </section>
  )
}

function ShortcutsSection() {
  const t = useT()
  return (
    <section className={SECTION} aria-labelledby="settings-keys">
      <h3 id="settings-keys" className={HEADING}>
        {t.settings.keys}
      </h3>
      <dl className="m-0 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5">
        {shortcuts(t).map((s) => (
          <div key={s.label} className="contents">
            <dt className="flex gap-1">
              {s.keys.map((k) => (
                <Kbd key={k} className="h-6 min-w-6 font-mono text-sm">
                  {k}
                </Kbd>
              ))}
            </dt>
            <dd className="m-0 text-sm text-muted-foreground">{s.label}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
