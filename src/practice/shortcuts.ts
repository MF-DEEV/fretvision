import type { Messages } from '../i18n'

// The practice shortcuts as listed in the help dialog and the settings sheet
export const shortcuts = (t: Messages): { keys: string[]; label: string }[] => [
  { keys: [t.keyNames.space], label: t.shortcuts.toggle },
  { keys: ['←', '→'], label: t.shortcuts.step },
  { keys: ['[', ']'], label: t.shortcuts.loop },
  { keys: ['−', '+'], label: t.shortcuts.tempo },
  { keys: ['W'], label: t.shortcuts.wait },
  { keys: ['Enter'], label: t.shortcuts.confirm },
  { keys: ['M'], label: t.shortcuts.metronome },
  { keys: ['F'], label: t.shortcuts.fullscreen },
  { keys: ['?'], label: t.shortcuts.help },
]
