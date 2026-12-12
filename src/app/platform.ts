// ⌘ on Apple keyboards, Ctrl elsewhere
const apple =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

export const modKey = apple ? '⌘' : 'Ctrl'
