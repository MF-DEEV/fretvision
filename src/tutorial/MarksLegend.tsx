import { useReducedMotion } from 'motion/react'
import { cn } from '@/lib/utils'
import { useSettings } from '../settings/store'
import { NeckSample } from './NeckSample'
import { LEGEND_SAMPLES } from './samples'

type Row = {
  id: keyof typeof LEGEND_SAMPLES
  title: string
  text: string
  still?: string // the text with reduced motion, where the mark looks different
}

// What each mark on the camera image means (docs/DESIGN.md, Obraz z kamery)
const LEGEND_ROWS: Row[] = [
  {
    id: 'dot',
    title: 'Graj tutaj',
    text: 'Przyciśnij strunę w tym miejscu. Cyfra to palec: 1 wskazujący, 2 środkowy, 3 serdeczny, 4 mały.',
  },
  {
    id: 'open',
    title: 'Pusta struna',
    text: 'Pierścień tuż za siodełkiem. Szarpnij strunę bez przyciskania.',
  },
  {
    id: 'next',
    title: 'Następna nuta',
    text: 'Biały łuk domyka się wtedy, gdy trzeba zagrać. Kropka w środku to miejsce palca.',
    still: 'Numer w pierścieniu to palec, którym zagrasz za chwilę.',
  },
  {
    id: 'correct',
    title: 'Dobrze',
    text: 'Palec stoi na miejscu albo mikrofon usłyszał tę nutę.',
  },
  {
    id: 'wrong',
    title: 'Nie to miejsce',
    text: 'Pojawia się na chwilę, gdy palec jest gdzie indziej, leży na pustej strunie albo mikrofon nie usłyszał nuty. Potem wraca biała kropka: zagraj jeszcze raz.',
  },
  {
    id: 'dim',
    title: 'Przygaszone',
    text: 'Gitara rusza się za szybko. Znaczki zostają tam, gdzie ostatnio dobrze było widać gryf.',
  },
]

// The marks with a drawn example each, made by the overlay's own drawing code
export function MarksLegend({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean // the popover on the camera image: smaller examples
}) {
  const reduce = useReducedMotion()
  const { overlay } = useSettings()
  return (
    <ul
      data-testid="marks-legend"
      className={cn('m-0 grid list-none gap-3 p-0', className)}
    >
      {LEGEND_ROWS.map((r) => (
        <li
          key={r.id}
          data-mark={r.id}
          className={cn(
            'grid items-center gap-3',
            compact ? 'grid-cols-[5.5rem_1fr]' : 'grid-cols-[7rem_1fr]',
          )}
        >
          <NeckSample
            sample={LEGEND_SAMPLES[r.id]}
            height={compact ? 48 : 56}
            fingerNumbers={overlay.fingerNumbers}
            label={r.title}
            className="overflow-hidden rounded-[10px] border border-line bg-black"
          />
          <div className="min-w-0">
            <p className="m-0 text-sm font-medium text-foreground">{r.title}</p>
            <p className="m-0 mt-0.5 text-meta text-pretty text-muted-foreground">
              {reduce && r.still ? r.still : r.text}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}
