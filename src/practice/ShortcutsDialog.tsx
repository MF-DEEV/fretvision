import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['Spacja'], label: 'Start i pauza' },
  { keys: ['←', '→'], label: 'Poprzednia i następna nuta' },
  { keys: ['[', ']'], label: 'Początek i koniec pętli w bieżącym takcie' },
  { keys: ['−', '+'], label: 'Tempo o 5%' },
  { keys: ['W'], label: 'Czekaj na mnie' },
  { keys: ['Enter'], label: 'Zagrane, idź dalej (gdy kursor czeka)' },
  { keys: ['M'], label: 'Metronom' },
  { keys: ['F'], label: 'Obraz z kamery na pełnym ekranie' },
  { keys: ['?'], label: 'Ta lista' },
]

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="shortcuts">
        <DialogHeader>
          <DialogTitle>Skróty klawiszowe</DialogTitle>
          <DialogDescription>
            Działają wszędzie na ekranie ćwiczenia, poza polami tekstowymi.
          </DialogDescription>
        </DialogHeader>
        <dl className="m-0 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5">
          {SHORTCUTS.map((s) => (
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
      </DialogContent>
    </Dialog>
  )
}
