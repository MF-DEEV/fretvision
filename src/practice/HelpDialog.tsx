import { Tabs } from 'radix-ui'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { MarksLegend } from '../tutorial/MarksLegend'
import { SHORTCUTS } from './shortcuts'

export type HelpTab = 'marks' | 'keys'

const TAB =
  'flex h-11 flex-1 items-center justify-center rounded-[10px] text-sm text-muted-foreground transition-colors duration-(--dur-state) ease-(--ease-out-ui) hover:text-foreground data-[state=active]:bg-raised data-[state=active]:text-foreground'

// Help on the practice screen: what the marks on the neck mean, the keys, and the tour
export function HelpDialog({
  open,
  onOpenChange,
  tab,
  onTab,
  onTour,
  onCloseAutoFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tab: HelpTab
  onTab: (tab: HelpTab) => void
  onTour: () => void
  onCloseAutoFocus?: (e: Event) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg"
        data-testid="help-dialog"
        data-tab={tab}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Pomoc</DialogTitle>
          <DialogDescription>
            Co znaczą znaczki na gryfie i które klawisze działają.
          </DialogDescription>
        </DialogHeader>
        <Tabs.Root
          value={tab}
          onValueChange={(v) => onTab(v === 'keys' ? 'keys' : 'marks')}
          className="flex flex-col gap-4"
        >
          <Tabs.List
            aria-label="Pomoc"
            className="flex gap-1 rounded-xl border border-line bg-black/25 p-1"
          >
            <Tabs.Trigger
              value="marks"
              className={TAB}
              data-testid="help-marks"
            >
              Jak czytać znaczki
            </Tabs.Trigger>
            <Tabs.Trigger value="keys" className={TAB} data-testid="help-keys">
              Skróty
            </Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="marks" className="outline-none">
            <MarksLegend />
          </Tabs.Content>
          <Tabs.Content
            value="keys"
            className="outline-none"
            data-testid="shortcuts"
          >
            <p className="m-0 mb-3 text-meta text-muted-foreground">
              Działają na całym ekranie ćwiczenia, poza polami tekstowymi.
            </p>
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
                  <dd className="m-0 text-sm text-muted-foreground">
                    {s.label}
                  </dd>
                </div>
              ))}
            </dl>
          </Tabs.Content>
        </Tabs.Root>
        <div className="-mx-4 -mb-4 flex justify-end border-t border-line p-4">
          <Button variant="outline" data-testid="tour-restart" onClick={onTour}>
            Przejdź samouczek jeszcze raz
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
