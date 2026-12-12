// Practice shortcuts (docs/DESIGN.md "Skróty"): Space start/pause, ← → previous/next
// note, [ ] loop start/end, − + tempo, W wait for me, M metronome, F full screen,
// ? the list; Enter confirms the beat the clock waits on

export type PracticeAction =
  | 'toggle'
  | 'prev'
  | 'next'
  | 'slower'
  | 'faster'
  | 'loopStart'
  | 'loopEnd'
  | 'wait'
  | 'metronome'
  | 'fullscreen'
  | 'help'
  | 'confirm'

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
  // the focused control got focus from a click, not from Tab: Space and Enter then
  // stay shortcuts (a mouse user expects Space to start, not to press it again)
  pointerFocus?: boolean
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
// Space and Enter press these natively, the shortcut must not fire twice
const SPACE_TAGS = new Set(['BUTTON', 'A', 'SUMMARY'])
const SPACE_ROLES = new Set(['button', 'switch', 'checkbox', 'link'])
const ENTER_ROLES = new Set([...SPACE_ROLES, 'tab', 'option', 'menuitem'])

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
      if (
        !e.pointerFocus &&
        (SPACE_TAGS.has(tag) || SPACE_ROLES.has(role) || ARROW_ROLES.has(role))
      )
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
    case '[':
      return 'loopStart'
    case ']':
      return 'loopEnd'
    case 'w':
    case 'W':
      return 'wait'
    case 'm':
    case 'M':
      return 'metronome'
    case 'f':
    case 'F':
      return 'fullscreen'
    case '?':
      return 'help'
    case 'Enter':
      if (!e.pointerFocus && (SPACE_TAGS.has(tag) || ENTER_ROLES.has(role)))
        return null
      return 'confirm'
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
