import { type ReactNode, useState } from 'react'
import { ArrowLeft01 } from '@/components/animate-ui/icons/hugeicons/arrow-left-01'
import { Mic } from '@/components/animate-ui/icons/hugeicons/mic'
import { Music3 } from '@/components/animate-ui/icons/hugeicons/music-3'
import { Play } from '@/components/animate-ui/icons/hugeicons/play'
import { Repeat } from '@/components/animate-ui/icons/hugeicons/repeat'
import { Search01 } from '@/components/animate-ui/icons/hugeicons/search-01'
import { Settings02 } from '@/components/animate-ui/icons/hugeicons/settings-02'
import { ChartLine } from '@/components/animate-ui/icons/hugeicons/chart-line'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CommandDialog,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { Kbd } from '@/components/ui/kbd'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
} from '@/components/ui/sidebar'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { BrandMark, Wordmark } from '@/app/BrandMark'
import { BrushFrame } from '../BrushFrame'
import { DryFrame } from '../DryFrame'
import { BrushCheck, BrushCross } from '../BrushMarks'
import { BrushRule } from '../BrushRule'
import { Enso } from '../Enso'
import { InkStone } from '../InkStone'
import { InkSwatch } from '../InkSwatch'

// The Sumi review page (sumi.html, dev only): every brush primitive at several seeds
// and sizes, then every restyled base component in its states, on the app background.

const SEEDS = ['ume', 'take', 'matsu']
const STATES = ['rest', 'hover', 'press', 'focus', 'disabled'] as const
type State = (typeof STATES)[number]

function Section({
  id,
  title,
  note,
  children,
}: {
  id: string
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="relative flex flex-col gap-6 py-12">
      <BrushRule
        seed={`section:${id}`}
        weight={2}
        className="top-0 text-line-strong"
      />
      <header className="flex flex-col gap-1.5">
        <h2 className="m-0 font-display text-2xl font-medium tracking-[0.015em]">
          {title}
        </h2>
        {note && (
          <p className="m-0 max-w-2xl text-sm text-muted-foreground">{note}</p>
        )}
      </header>
      {children}
    </section>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <span className="label-mono">{children}</span>
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <Label>{label}</Label>
      <div className="flex min-h-12 flex-wrap items-center gap-4">
        {children}
      </div>
    </div>
  )
}

const demo = (state: State) =>
  state === 'rest' || state === 'disabled' ? {} : { 'data-demo': state }

function StateGrid({
  rows,
}: {
  rows: { label: string; render: (state: State) => ReactNode }[]
}) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2">
      <table className="border-separate border-spacing-x-6 border-spacing-y-4">
        <thead>
          <tr>
            <th />
            {STATES.map((s) => (
              <th key={s} className="text-left font-normal">
                <Label>{s}</Label>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="pr-2 align-middle">
                <Label>{row.label}</Label>
              </td>
              {STATES.map((s) => (
                <td key={s} className="align-middle">
                  {row.render(s)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Swatches() {
  const boxes: [number, number][] = [
    [88, 36],
    [132, 44],
    [200, 48],
    [320, 44],
    [44, 44],
    [28, 20],
  ]
  return (
    <div className="flex flex-col gap-8">
      {[
        ['white ink', 'text-foreground'],
        ['grey ink', 'text-line-strong'],
        ['quiet ink', 'text-line'],
      ].map(([label, tone]) => (
        <Cell key={label} label={label}>
          {boxes.map(([w, h]) =>
            SEEDS.slice(0, w > 200 ? 1 : 2).map((seed) => (
              <span
                key={`${w}${seed}`}
                className="relative isolate inline-block"
                style={{ width: w, height: h }}
              >
                <InkSwatch seed={`${seed}:${w}`} className={tone} />
              </span>
            )),
          )}
        </Cell>
      ))}
      <Cell label="wash variant: a row 708×72, a bar 96×110, a square, a tall strip (any shape, never a stone)">
        {(
          [
            [708, 72],
            [96, 110],
            [64, 64],
            [40, 160],
          ] as [number, number][]
        ).map(([w, h]) => (
          <span
            key={`${w}x${h}`}
            className="relative isolate inline-block max-w-full"
            style={{ width: w, height: h }}
          >
            <InkSwatch
              seed={`wash:${w}x${h}`}
              variant="wash"
              overflowX={4}
              overflowY={0}
              className="text-white/[0.13]"
            />
          </span>
        ))}
      </Cell>
    </div>
  )
}

function Frames() {
  return (
    <div className="grid gap-8 sm:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
      {[
        ['card 280×160', 160, 'text-line-strong', 1.6],
        ['card, subtle ink', 120, 'text-subtle', 1.6],
        ['input 44', 44, 'text-line-strong', 1.5],
        ['heavier', 96, 'text-foreground', 2.4],
      ].map(([label, h, tone, weight], i) => (
        <div key={String(label)} className="flex flex-col gap-3">
          <Label>{String(label)}</Label>
          <div
            className="relative isolate flex items-center justify-center bg-surface text-sm text-muted-foreground"
            style={{ height: Number(h) }}
          >
            <BrushFrame
              seed={`frame:${i}`}
              weight={Number(weight)}
              className={String(tone)}
            />
            {Number(h) > 60 && 'content'}
          </div>
        </div>
      ))}
      <div className="flex flex-col gap-3">
        <Label>dry frame (drop zone, nothing here yet)</Label>
        <div className="relative isolate flex h-24 items-center justify-center text-sm text-muted-foreground">
          <DryFrame seed="showcase-dry" />
          drop a song here
        </div>
      </div>
    </div>
  )
}

function Rules() {
  return (
    <div className="flex flex-col gap-8">
      {[
        ['weight 1.5, line-strong', 1.5, 'text-line-strong', 0],
        ['weight 2, subtle', 2, 'text-subtle', 0],
        ['weight 3, white, dry', 3, 'text-foreground', 2],
        ['weight 5, white, dry', 5, 'text-foreground', 3],
      ].map(([label, weight, tone, dry]) => (
        <div key={String(label)} className="flex flex-col gap-3">
          <Label>{String(label)}</Label>
          {SEEDS.slice(0, 2).map((seed) => (
            <div key={seed} className="relative h-3">
              <BrushRule
                seed={`${seed}:${label}`}
                weight={Number(weight)}
                dry={Number(dry)}
                className={String(tone)}
              />
            </div>
          ))}
        </div>
      ))}
      <div className="flex h-40 gap-10">
        {SEEDS.map((seed, i) => (
          <div key={seed} className="relative w-3">
            <BrushRule
              seed={`v:${seed}`}
              orientation="vertical"
              weight={1.5 + i}
              className={i === 2 ? 'text-foreground' : 'text-line-strong'}
            />
          </div>
        ))}
        <p className="m-0 self-center text-sm text-muted-foreground">
          vertical rules (the tab cursor, the sheet edge)
        </p>
      </div>
    </div>
  )
}

function Ensos({ replay }: { replay: number }) {
  const [progress, setProgress] = useState(0.62)
  return (
    <div className="flex flex-col gap-8">
      <Cell label="small: 10 · 12 · 14 px (status dots), then halo on a light ground">
        {[10, 12, 14].map((size) =>
          SEEDS.map((seed) => (
            <Enso
              key={`s${size}${seed}`}
              size={size}
              seed={`${seed}:${size}`}
            />
          )),
        )}
        <span className="flex h-12 items-center gap-3 bg-[#a3a3a3] px-3 text-foreground">
          <Enso size={14} seed="halo-dot" weight={1.9} halo={1.5} />
          <Enso size={32} seed="halo" halo={1.5} />
          <BrushCheck size={24} seed="halo" halo={1.5} />
          <BrushCross size={24} seed="halo" halo={1.5} />
          <span className="relative h-10 w-3">
            <BrushRule
              seed="halo-cursor"
              orientation="vertical"
              weight={3}
              halo={1}
              className="text-current"
            />
          </span>
        </span>
      </Cell>
      <Cell label="sizes and seeds">
        {[16, 24, 40, 64, 120].map((size) =>
          SEEDS.slice(0, size > 64 ? 3 : 2).map((seed) => (
            <Enso key={`${size}${seed}`} size={size} seed={`${seed}:${size}`} />
          )),
        )}
      </Cell>
      <Cell label="progress 0 · .25 · .5 · .75 · 1">
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <span key={p} className="grid size-14 place-items-center bg-surface">
            <Enso size={48} seed="countdown" progress={p} />
          </span>
        ))}
        <span className="flex items-center gap-3">
          <Enso size={48} seed="countdown" progress={progress} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            aria-label="Ensō progress"
            className="accent-[#f5f5f5]"
          />
        </span>
      </Cell>
      <Cell label="loader · draw-in (replays with the button above)">
        <Enso size={24} seed="loader-s" loading />
        <Enso size={40} seed="loader" loading />
        <Enso
          key={`d${replay}`}
          size={64}
          seed="draw"
          drawIn
          className="text-foreground"
        />
        <Enso
          key={`e${replay}`}
          size={64}
          seed="draw-2"
          drawIn
          delay={200}
          className="text-subtle"
        />
      </Cell>
    </div>
  )
}

function Stones() {
  return (
    <div className="flex flex-col gap-8">
      <Cell label="sizes and seeds">
        {[8, 12, 16, 24, 40, 56].map((size) =>
          SEEDS.map((seed) => (
            <InkStone
              key={`${size}${seed}`}
              size={size}
              seed={`${seed}:${size}`}
            />
          )),
        )}
      </Cell>
      <Cell label="tones · halo on a light ground">
        <InkStone size={24} seed="tone-1" className="text-subtle" />
        <InkStone size={24} seed="tone-2" className="text-line-strong" />
        <span className="grid h-12 w-24 place-items-center bg-[#a3a3a3]">
          <span className="flex gap-2 text-foreground">
            <InkStone size={22} seed="halo-1" halo={2} />
            <InkStone size={22} seed="halo-2" halo={2} />
          </span>
        </span>
      </Cell>
    </div>
  )
}

function Marks({ replay }: { replay: number }) {
  return (
    <Cell label="check · cross · sizes 16 / 24 / 40 / 64, draw-in at the end">
      {[16, 24, 40, 64].map((size) => (
        <BrushCheck key={`c${size}`} size={size} seed={`check:${size}`} />
      ))}
      {[16, 24, 40, 64].map((size) => (
        <BrushCross key={`x${size}`} size={size} seed={`cross:${size}`} />
      ))}
      <BrushCheck key={`dc${replay}`} size={48} seed="check:draw" drawIn />
      <BrushCross
        key={`dx${replay}`}
        size={48}
        seed="cross:draw"
        drawIn
        delay={200}
        className="text-subtle"
      />
    </Cell>
  )
}

// The button vocabulary: one brush gesture per role, never shared
const ROLES: {
  role: string
  label: string
  render: (state: State) => ReactNode
}[] = [
  {
    role: '1 primary',
    label: 'Włącz mikrofon',
    render: (s) => (
      <Button disabled={s === 'disabled'} {...demo(s)}>
        <Mic size={18} />
        Włącz mikrofon
      </Button>
    ),
  },
  {
    role: '1 primary, back',
    label: 'Back to the song',
    render: (s) => (
      <Button inkDir="back" disabled={s === 'disabled'} {...demo(s)}>
        Back to the song
      </Button>
    ),
  },
  {
    role: '2 secondary',
    label: 'Slower',
    render: (s) => (
      <Button variant="secondary" disabled={s === 'disabled'} {...demo(s)}>
        Slower
      </Button>
    ),
  },
  {
    role: '2 secondary, back',
    label: 'Wstecz',
    render: (s) => (
      <Button
        variant="secondary"
        inkDir="back"
        disabled={s === 'disabled'}
        {...demo(s)}
      >
        <ArrowLeft01 size={18} />
        Wstecz
      </Button>
    ),
  },
  {
    role: '3 ghost',
    label: 'Pomiń',
    render: (s) => (
      <Button variant="ghost" disabled={s === 'disabled'} {...demo(s)}>
        Pomiń
      </Button>
    ),
  },
  {
    role: '4 destructive',
    label: 'Reset tuning',
    render: (s) => (
      <Button variant="destructive" disabled={s === 'disabled'} {...demo(s)}>
        Reset tuning
      </Button>
    ),
  },
  {
    role: '5 outline',
    label: 'Choose a song',
    render: (s) => (
      <Button variant="outline" disabled={s === 'disabled'} {...demo(s)}>
        Choose a song
      </Button>
    ),
  },
  {
    role: '6 icon',
    label: 'Settings',
    render: (s) => (
      <span className="flex items-center gap-3">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Settings"
          disabled={s === 'disabled'}
          {...demo(s)}
        >
          <Settings02 />
        </Button>
        <Button
          size="icon-lg"
          className="rounded-full"
          aria-label="Play"
          disabled={s === 'disabled'}
          {...demo(s)}
        >
          <Play size={22} />
        </Button>
      </span>
    ),
  },
  {
    role: '7 toggle (on)',
    label: 'Mirror',
    render: (s) => (
      <span className="flex items-center gap-2">
        <Toggle
          pressed
          aria-label="Mirror"
          disabled={s === 'disabled'}
          {...demo(s)}
        >
          Mirror
        </Toggle>
        <Toggle
          pressed={false}
          aria-label="Mic"
          disabled={s === 'disabled'}
          {...demo(s)}
        >
          Mic
        </Toggle>
      </span>
    ),
  },
  {
    role: '9 labels',
    label: 'kbd, badge',
    render: (s) => (
      <span
        className={cn(
          'flex items-center gap-3',
          s === 'disabled' && 'opacity-40',
        )}
      >
        <Kbd>⌘ K</Kbd>
        <Kbd className="h-6 min-w-6 font-mono text-sm">Space</Kbd>
        <Badge>In progress</Badge>
      </span>
    ),
  },
]

function Buttons() {
  return (
    <div className="flex flex-col gap-10">
      <StateGrid
        rows={ROLES.map(({ role, render }) => ({ label: role, render }))}
      />
      <Cell label="8 nav: sidebar item (active, rest, hover) and the mobile bar">
        <NavDemo />
      </Cell>
      <Cell label="9 tooltip (a block of white ink)">
        <div className="flex h-20 items-end gap-24 pb-1">
          <Tooltip open>
            <TooltipTrigger asChild>
              <Button size="icon" variant="ghost" aria-label="Help">
                <Settings02 size={20} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" avoidCollisions={false}>
              Help <Kbd>?</Kbd>
            </TooltipContent>
          </Tooltip>
        </div>
      </Cell>
      <Cell label="sizes">
        <Button size="xs">Extra small</Button>
        <Button size="sm">Small</Button>
        <Button>Default</Button>
        <Button size="lg">Large button</Button>
        <Button size="sm" variant="outline">
          Small outline
        </Button>
      </Cell>
      <Cell label="icon buttons · rest, hover, press">
        {(['rest', 'hover', 'press'] as const).map((s) => (
          <Button
            key={s}
            size="icon"
            variant="ghost"
            aria-label="Settings"
            {...demo(s)}
          >
            <Settings02 />
          </Button>
        ))}
        <Button size="icon-lg" className="rounded-full" aria-label="Play">
          <Play size={22} />
        </Button>
        <Button size="icon" variant="outline" aria-label="Loop">
          <Repeat size={18} />
        </Button>
        <Button size="icon-sm" variant="secondary" aria-label="Search">
          <Search01 size={16} />
        </Button>
      </Cell>
    </div>
  )
}

function Toggles() {
  const [lang, setLang] = useState('en')
  const [speed, setSpeed] = useState('100')
  return (
    <div className="flex flex-col gap-10">
      <StateGrid
        rows={[
          {
            label: 'off',
            render: (s) => (
              <Toggle
                pressed={false}
                disabled={s === 'disabled'}
                aria-label="Loop"
                {...demo(s)}
              >
                <Repeat size={18} /> Loop
              </Toggle>
            ),
          },
          {
            label: 'on',
            render: (s) => (
              <Toggle
                pressed
                disabled={s === 'disabled'}
                aria-label="Loop"
                {...demo(s)}
              >
                <Repeat size={18} /> Loop
              </Toggle>
            ),
          },
          {
            label: 'outline off',
            render: (s) => (
              <Toggle
                variant="outline"
                pressed={false}
                disabled={s === 'disabled'}
                aria-label="Metronome"
                {...demo(s)}
              >
                Metronome
              </Toggle>
            ),
          },
          {
            label: 'outline on',
            render: (s) => (
              <Toggle
                variant="outline"
                pressed
                disabled={s === 'disabled'}
                aria-label="Metronome"
                {...demo(s)}
              >
                Metronome
              </Toggle>
            ),
          },
        ]}
      />
      <Cell label="toggle group (click: the ink wipes in)">
        <ToggleGroup
          type="single"
          value={lang}
          onValueChange={(v) => v && setLang(v)}
          spacing={0}
          className="grid w-64 grid-cols-2"
          aria-label="Language"
        >
          <ToggleGroupItem value="pl" className="h-11">
            Polski
          </ToggleGroupItem>
          <ToggleGroupItem value="en" className="h-11">
            English
          </ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          type="single"
          value={speed}
          onValueChange={(v) => v && setSpeed(v)}
          variant="outline"
          aria-label="Speed"
        >
          {['50', '75', '100'].map((v) => (
            <ToggleGroupItem key={v} value={v} className="font-mono">
              {v}%
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Cell>
    </div>
  )
}

function Controls() {
  const [on, setOn] = useState(true)
  const [tempo, setTempo] = useState([72])
  return (
    <div className="flex flex-col gap-10">
      <Cell label="switch · off · on · disabled · small">
        <Switch aria-label="Off" checked={false} />
        <Switch aria-label="Mirror" checked={on} onCheckedChange={setOn} />
        <Switch aria-label="Disabled" disabled />
        <Switch aria-label="Disabled on" disabled checked />
        <Switch aria-label="Small" size="sm" defaultChecked />
      </Cell>
      <Cell label="slider · tempo (drag) · disabled">
        <span className="flex w-72 items-center gap-4">
          <Slider
            aria-label="Tempo"
            value={tempo}
            onValueChange={setTempo}
            min={40}
            max={120}
          />
          <span className="w-10 font-mono text-sm tabular-nums">
            {tempo[0]}
          </span>
        </span>
        <span className="w-56">
          <Slider aria-label="Volume" defaultValue={[30]} disabled />
        </span>
        <span className="h-40">
          <Slider
            aria-label="Vertical"
            orientation="vertical"
            defaultValue={[60]}
          />
        </span>
      </Cell>
      <StateGrid
        rows={[
          {
            label: 'input',
            render: (s) => (
              <Input
                className="h-11 w-48"
                placeholder="Song title"
                disabled={s === 'disabled'}
                {...(s === 'focus' ? { 'data-demo': 'focus' } : {})}
              />
            ),
          },
          {
            label: 'input group',
            render: (s) => (
              <InputGroup
                className="h-11 w-56"
                {...(s === 'focus' ? { 'data-demo': 'focus' } : {})}
              >
                <InputGroupInput
                  placeholder="Search songs"
                  disabled={s === 'disabled'}
                />
                <InputGroupAddon>
                  <Search01 size={16} />
                </InputGroupAddon>
              </InputGroup>
            ),
          },
          {
            label: 'select',
            render: (s) => (
              <Select defaultValue="cam-1" disabled={s === 'disabled'}>
                <SelectTrigger
                  className="w-52"
                  aria-label="Camera"
                  {...(s === 'rest' || s === 'disabled' ? {} : demo(s))}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="cam-1">FaceTime HD Camera</SelectItem>
                  <SelectItem value="cam-2">iPhone camera</SelectItem>
                  <SelectSeparator />
                  <SelectItem value="cam-3">OBS Virtual Camera</SelectItem>
                </SelectContent>
              </Select>
            ),
          },
        ]}
      />
    </div>
  )
}

function Labels() {
  return (
    <div className="flex flex-col gap-10">
      <Cell label="kbd">
        <Kbd>⌘ K</Kbd>
        <Kbd>⌘ B</Kbd>
        <Kbd className="h-6 min-w-6 font-mono text-sm">Space</Kbd>
        <Kbd className="h-6 min-w-6 font-mono text-sm">[</Kbd>
        <Kbd className="h-6 min-w-6 font-mono text-sm">]</Kbd>
        <Kbd className="font-mono">↵</Kbd>
        <Kbd className="font-mono">esc</Kbd>
      </Cell>
      <Cell label="badge · default secondary outline destructive ghost link">
        <Badge>In progress</Badge>
        <Badge variant="secondary">Draft</Badge>
        <Badge variant="outline">Classical</Badge>
        <Badge variant="destructive">Missing</Badge>
        <Badge variant="ghost">Ghost</Badge>
        <Badge variant="link">Link</Badge>
      </Cell>
      <Cell label="tooltip (pinned open) · with a kbd">
        <div className="flex h-24 items-end gap-24 pb-1">
          <Tooltip open>
            <TooltipTrigger asChild>
              <Button size="icon" variant="ghost" aria-label="Play">
                <Play size={20} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" avoidCollisions={false}>
              Play <Kbd>Space</Kbd>
            </TooltipContent>
          </Tooltip>
          <Tooltip open>
            <TooltipTrigger asChild>
              <Button size="icon" variant="ghost" aria-label="Progress">
                <ChartLine size={20} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" avoidCollisions={false}>
              Progress
            </TooltipContent>
          </Tooltip>
        </div>
      </Cell>
      <Cell label="separator · skeleton">
        <div className="flex w-72 flex-col gap-4">
          <span className="text-sm">Above</span>
          <Separator seed="showcase-a" />
          <span className="text-sm">Below</span>
          <div className="flex h-10 items-center gap-4">
            <span className="text-sm">Left</span>
            <Separator orientation="vertical" seed="showcase-v" />
            <span className="text-sm">Right</span>
          </div>
        </div>
        <div className="flex w-72 items-center gap-4">
          <Skeleton className="h-8 w-[5.25rem] rounded-md bg-raised" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/4 bg-raised" />
            <Skeleton className="h-3 w-1/2 bg-raised" />
          </div>
        </div>
      </Cell>
    </div>
  )
}

function Panels() {
  const [palette, setPalette] = useState(false)
  return (
    <div className="flex flex-col gap-10">
      <Cell label="open them: dialog · sheet · popover · command palette">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Session summary</DialogTitle>
              <DialogDescription>
                Romanza, 54 seconds at 60 bpm. Most notes landed on time.
              </DialogDescription>
            </DialogHeader>
            <p className="m-0 font-display text-5xl font-medium">96%</p>
            <DialogFooter>
              <Button variant="ghost">Close</Button>
              <Button>Practice again</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">Open sheet</Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Settings</SheetTitle>
              <SheetDescription>
                Camera, overlay, tuning and shortcuts.
              </SheetDescription>
            </SheetHeader>
            <div className="relative flex flex-col gap-3 px-4 py-5">
              <BrushRule
                seed="sheet-section"
                weight={1.5}
                className="top-0 text-line"
              />
              <Label>Language</Label>
              <ToggleGroup
                type="single"
                defaultValue="pl"
                spacing={0}
                className="grid w-full grid-cols-2"
              >
                <ToggleGroupItem value="pl" className="h-11">
                  Polski
                </ToggleGroupItem>
                <ToggleGroupItem value="en" className="h-11">
                  English
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </SheetContent>
        </Sheet>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline">Open popover</Button>
          </PopoverTrigger>
          <PopoverContent>
            <p className="m-0 font-display text-base font-semibold">Tuning</p>
            <p className="m-0 mt-1 text-sm text-muted-foreground">
              Play each open string once.
            </p>
          </PopoverContent>
        </Popover>
        <Button variant="outline" onClick={() => setPalette(true)}>
          Search <Kbd>⌘ K</Kbd>
        </Button>
        <CommandDialog open={palette} onOpenChange={setPalette}>
          <Command loop>
            <CommandInput placeholder="Find a song" />
            <CommandList>
              <CommandEmpty>Nothing found.</CommandEmpty>
              <CommandGroup heading="Songs">
                {['Romanza', 'Lágrima', 'Malagueña', 'Greensleeves'].map(
                  (s) => (
                    <CommandItem key={s} value={s}>
                      {s}
                      <CommandShortcut>↵</CommandShortcut>
                    </CommandItem>
                  ),
                )}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup heading="Pages">
                <CommandItem value="progress">Progress</CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </CommandDialog>
      </Cell>
      <Cell label="popover pinned open (a non-modal panel, as the dialogs and sheets draw)">
        <div className="h-36 w-80">
          <Popover open>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm">
                Anchor
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="start"
              avoidCollisions={false}
              onOpenAutoFocus={(e) => e.preventDefault()}
            >
              <p className="m-0 font-display text-base font-semibold">Tuning</p>
              <p className="m-0 mt-1 text-sm text-muted-foreground">
                Play each open string once, the app listens.
              </p>
            </PopoverContent>
          </Popover>
        </div>
      </Cell>
      <Cell label="empty">
        <Empty className="max-w-md">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ChartLine size={22} />
            </EmptyMedia>
            <EmptyTitle>Nothing practised yet</EmptyTitle>
            <EmptyDescription className="text-muted-foreground">
              Your sessions show up here once you play a song.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline">Back to the library</Button>
          </EmptyContent>
        </Empty>
      </Cell>
    </div>
  )
}

// the sidebar's items in their three looks, and the mobile bar's
function NavDemo() {
  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="w-60 bg-sidebar p-2">
        <SidebarProvider className="min-h-0">
          <Sidebar collapsible="none" className="w-full">
            <SidebarMenu className="gap-1">
              <SidebarMenuItem>
                <SidebarMenuButton isActive>
                  <Search01 />
                  <span>Library (active)</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <Music3 />
                  <span>Practice</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton data-demo="hover">
                  <ChartLine />
                  <span>Progress (hover)</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </Sidebar>
        </SidebarProvider>
      </div>
      <div className="relative isolate flex rounded-sm bg-surface p-1">
        <BrushFrame seed="mobile-nav-demo" weight={1.6} />
        {(
          [
            ['Library', true],
            ['Progress', false],
          ] as const
        ).map(([label, current]) => (
          <span
            key={label}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'relative isolate flex h-14 w-24 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-md pb-2 text-xs',
              current ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {current ? (
              <Search01 className="size-5" />
            ) : (
              <ChartLine className="size-5" />
            )}
            {label}
            <span className="sumi-select pointer-events-none absolute bottom-1 left-1/2 h-2 w-6 -translate-x-1/2">
              <BrushRule
                seed={`mobile-nav-demo:${label}`}
                weight={2.4}
                className="text-foreground"
              />
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

function SidebarDemo() {
  return (
    <div className="relative h-[26rem] w-64 bg-background">
      <BrushRule
        seed="sidebar:left"
        orientation="vertical"
        weight={2}
        className="left-auto right-0 z-10 translate-x-1/2 text-line"
      />
      <SidebarProvider className="min-h-0">
        <Sidebar collapsible="none" className="relative h-[26rem]">
          <SidebarHeader className="h-16 justify-center px-2">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton className="gap-3">
                  <BrandMark small className="size-6!" />
                  <Wordmark className="h-[15px] w-auto!" />
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>
          <SidebarSeparator />
          <SidebarContent>
            <SidebarGroup className="px-2 py-3">
              <SidebarMenu className="gap-1">
                <SidebarMenuItem>
                  <SidebarMenuButton>
                    <Play />
                    <span>Practice</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive>
                    <Search01 />
                    <span>Library</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton data-demo="hover">
                    <ChartLine />
                    <span>Progress (hover)</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
          <SidebarSeparator />
          <SidebarFooter className="p-2">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <Settings02 />
                  <span>Settings</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
      </SidebarProvider>
    </div>
  )
}

function Type() {
  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 font-display text-5xl font-medium tracking-[0.01em]">
        Romanza 96%
      </p>
      <p className="m-0 font-display text-3xl font-medium tracking-[0.015em]">
        Your library · Session summary
      </p>
      <p className="m-0 font-display text-xl font-semibold tracking-[0.015em]">
        Settings · Tuning · Nothing practised yet
      </p>
      <p className="m-0 font-display text-[32px] leading-tight font-medium tracking-[0.015em]">
        Ustawienia · Postępy · Ćwiczenie · Strojenie · Łączę się z kamerą
      </p>
      <p className="m-0 font-display text-lg font-semibold tracking-[0.015em]">
        Ustawienia · Postępy · Ćwiczenie · Strojenie · Łączę się z kamerą ·
        Settings · Tuning
      </p>
      <p className="m-0 text-sm text-muted-foreground">
        Shippori Mincho has no ą ę ł ń ś ź ż: they come from Source Serif 4
        (Latin Extended subset).
      </p>
      <p className="m-0 max-w-xl text-sm text-muted-foreground">
        Body text stays IBM Plex Sans; numbers and keys JetBrains Mono:{' '}
        <span className="font-mono text-foreground">72 bpm · 3/4</span>.{' '}
        <span className="label-mono">Label mono stays</span>
      </p>
    </div>
  )
}

export default function Showcase() {
  const [replay, setReplay] = useState(0)
  return (
    <div className="showcase grain relative min-h-full bg-background">
      <div className="mx-auto flex max-w-6xl flex-col px-4 pb-24 sm:px-10">
        <header className="flex flex-col gap-4 pt-16 pb-12">
          <span className="flex items-center gap-3 text-foreground">
            <BrandMark className="size-10" />
            <Wordmark className="h-6" />
          </span>
          <h1 className="m-0 font-display text-4xl font-medium tracking-[0.015em] sm:text-5xl">
            Sumi
          </h1>
          <p className="m-0 max-w-2xl text-base text-muted-foreground">
            Brush primitives and the restyled base components. Every shape is
            seeded: it looks the same on every reload. Hover and click anything;
            the columns marked hover, press and focus pin that state.
          </p>
          <div>
            <Button variant="outline" onClick={() => setReplay((r) => r + 1)}>
              Replay draw-ins
            </Button>
          </div>
        </header>

        <Section
          id="type"
          title="Type"
          note="Shippori Mincho 500/600 for display, Source Serif 4 for the Polish letters; Plex and JetBrains Mono stay."
        >
          <Type />
        </Section>
        <Section
          id="swatch"
          title="Ink swatch"
          note="Behind primary buttons, selected toggles, tooltips, keys and badges. Round head, a slight rise, a frayed dry tail; near-square hosts get a stone."
        >
          <Swatches />
        </Section>
        <Section
          id="rule"
          title="Brush rule"
          note="Dividers, header rules, the slider track, the tab cursor."
        >
          <Rules />
        </Section>
        <Section
          id="frame"
          title="Brush frame"
          note="Four strokes that do not quite meet. Cards, dialogs, inputs, outline buttons."
        >
          <Frames />
        </Section>
        <Section
          id="enso"
          title="Ensō"
          note="Loaders, the countdown ring, empty states. progress draws it along the brush's path."
        >
          <Ensos replay={replay} />
        </Section>
        <Section
          id="stone"
          title="Ink stone"
          note="Thumbs, status dots, finger dots."
        >
          <Stones />
        </Section>
        <Section
          id="marks"
          title="Check and cross"
          note="Verdicts and success."
        >
          <Marks replay={replay} />
        </Section>
        <Section
          id="buttons"
          title="Button roles"
          note="One gesture per role, the same shape for the same action on every screen. 1 primary: white ink with a dry tail (only role that gets it; disabled it dims to grey). 2 secondary: a grey underline always under the label, white on hover, mirrored for back. 3 ghost: text only, a thinner underline paints in on hover. 4 destructive: a seal with a broken corner. 5 outline: the four-stroke frame. 6 icon: a stone of wash; play is the white stone. 7 toggles: a soft wash block. 8 nav: a short upright mark. 9 tooltips, badges: wash blocks; keys: small seals. Press scales to 0.97 and darkens the ink."
        >
          <Buttons />
        </Section>
        <Section
          id="toggles"
          title="Toggle and toggle group"
          note="The selected item sits on grey ink that wipes in; the others get the wash."
        >
          <Toggles />
        </Section>
        <Section
          id="controls"
          title="Switch, slider, input, select"
          note="Switch: a brush track and a stone. Slider: grey stroke, white ink range, a stone thumb. Fields: a grey brush frame that lightens with focus."
        >
          <Controls />
        </Section>
        <Section id="labels" title="Kbd, badge, tooltip, separator, skeleton">
          <Labels />
        </Section>
        <Section
          id="panels"
          title="Dialog, sheet, popover, command, empty"
          note="Surface with grain inside a quiet grey brush frame, titles in Mincho."
        >
          <Panels />
        </Section>
        <Section
          id="sidebar"
          title="Sidebar"
          note="Active item on #262626 ink, hover wash, brush separators, a brush edge."
        >
          <SidebarDemo />
        </Section>
      </div>
    </div>
  )
}
