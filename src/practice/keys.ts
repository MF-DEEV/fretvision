// Practice shortcuts: Space start/pause, ← → previous/next note, − + tempo

export type PracticeAction = 'toggle' | 'prev' | 'next' | 'slower' | 'faster'

// the part of a DOM element the guard looks at (keeps it testable without a DOM)
export type KeyTarget = {
  tagName?: string
  isContentEditable?: boolean
  getAttribute?: (name: string) => string | null
  closest?: (selector: string) => unknown
}

export type KeyInput = {
  key: string
  target: KeyTarget | null
  metaKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  defaultPrevented?: boolean
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
// widgets that use the arrow keys themselves
const ARROW_ROLES = new Set([
  'slider',
  'combobox',
  'listbox',
  'option',
  'menu',
  'menuitem',
  'radio',
  'tab',
  'spinbutton',
])
// Space presses these natively, the shortcut must not fire twice
const SPACE_TAGS = new Set(['BUTTON', 'A', 'SUMMARY'])
const SPACE_ROLES = new Set(['button', 'switch', 'checkbox', 'link'])

function inOverlay(t: KeyTarget): boolean {
  return !!t.closest?.('[role="dialog"], [role="alertdialog"], [role="menu"]')
}

export function practiceKeyAction(e: KeyInput): PracticeAction | null {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return null
  const t = e.target ?? {}
  const tag = (t.tagName ?? '').toUpperCase()
  const role = t.getAttribute?.('role') ?? ''
  if (TYPING_TAGS.has(tag) || t.isContentEditable || inOverlay(t)) return null

  switch (e.key) {
    case ' ':
      if (SPACE_TAGS.has(tag) || SPACE_ROLES.has(role) || ARROW_ROLES.has(role))
        return null
      return 'toggle'
    case 'ArrowLeft':
    case 'ArrowRight':
      if (ARROW_ROLES.has(role)) return null
      return e.key === 'ArrowLeft' ? 'prev' : 'next'
    case '-':
    case '_':
      return 'slower'
    case '+':
    case '=':
      return 'faster'
    default:
      return null
  }
}

export const TEMPO_MIN = 40
export const TEMPO_MAX = 120
export const TEMPO_STEP = 5

export const clampTempo = (t: number) =>
  Math.min(
    TEMPO_MAX,
    Math.max(TEMPO_MIN, Math.round(t / TEMPO_STEP) * TEMPO_STEP),
  )
