import { useState } from 'react'

const seen = new Set<string>()

// True only the first time a decoration with this key mounts in this page load, so
// a stroke paints itself in once and is simply there when the page comes back
export function useFirstView(key: string): boolean {
  const [first] = useState(() => {
    const fresh = !seen.has(key)
    seen.add(key)
    return fresh
  })
  return first
}
