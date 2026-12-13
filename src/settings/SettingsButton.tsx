import { AnimateIcon } from '@animate-ui/react/icons'
import { Settings02 } from '@/components/animate-ui/icons/hugeicons/settings-02'
import { Button } from '@/components/ui/button'
import { useT } from '../i18n'
import { useOpenSettings } from './settings-context'

// The gear in a page header (phones have no sidebar to open the settings from)
export function SettingsButton({ className }: { className?: string }) {
  const open = useOpenSettings()
  const t = useT()
  if (!open) return null
  return (
    <AnimateIcon animateOnHover asChild>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.common.settings}
        onClick={open}
        className={className}
        data-testid="settings-header"
      >
        <Settings02 size={20} />
      </Button>
    </AnimateIcon>
  )
}
