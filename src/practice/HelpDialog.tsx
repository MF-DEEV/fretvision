import { Tabs } from 'radix-ui'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { useT } from '../i18n'
import { MarksLegend } from '../tutorial/MarksLegend'
import { shortcuts } from './shortcuts'

export type HelpTab = 'marks' | 'keys'

// the open tab sits on grey ink that wipes in (data-active drives .sumi-select), the
// other gets the wash on hover
const TAB =
  'relative isolate flex h-11 flex-1 cursor-pointer items-center justify-center rounded-[10px] text-sm text-muted-foreground transition-colors duration-(--dur-state) ease-(--ease-out-ui) hover:text-foreground data-[state=active]:text-foreground'

function TabInk({ seed }: { seed: string }) {
  return (
    <>
      <InkSwatch
        seed={seed}
        overflowX={2}
        overflowY={0}
        className="sumi-wash"
      />
      <InkSwatch
        seed={seed}
        overflowX={2}
        overflowY={0}
        className="sumi-select text-line-strong"
      />
    </>
  )
}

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
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg"
        data-testid="help-dialog"
        data-tab={tab}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{t.help.title}</DialogTitle>
          <DialogDescription>{t.help.description}</DialogDescription>
        </DialogHeader>
        <Tabs.Root
          value={tab}
          onValueChange={(v) => onTab(v === 'keys' ? 'keys' : 'marks')}
          className="flex flex-col gap-4"
        >
          <Tabs.List aria-label={t.help.title} className="flex gap-3">
            <Tabs.Trigger
              value="marks"
              className={TAB}
              data-testid="help-marks"
              data-active={tab === 'marks'}
            >
              <TabInk seed="help:marks" />
              {t.help.marks}
            </Tabs.Trigger>
            <Tabs.Trigger
              value="keys"
              className={TAB}
              data-testid="help-keys"
              data-active={tab === 'keys'}
            >
              <TabInk seed="help:keys" />
              {t.help.keys}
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
              {t.help.keysNote}
            </p>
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
                  <dd className="m-0 text-sm text-muted-foreground">
                    {s.label}
                  </dd>
                </div>
              ))}
            </dl>
          </Tabs.Content>
        </Tabs.Root>
        <div className="relative -mx-4 -mb-4 flex justify-end p-4">
          <BrushRule
            seed="help-footer"
            weight={1.5}
            className="inset-x-4 top-0"
          />
          <Button variant="outline" data-testid="tour-restart" onClick={onTour}>
            {t.help.tour}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
