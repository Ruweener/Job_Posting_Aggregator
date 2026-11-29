import { useSyncExternalStore } from 'react'

// "Applied" status lives in this browser's localStorage, not in the database: the API is public
// with no login, so a write endpoint would let anyone change it. The catch is that it's per
// browser: another browser or device won't see it.
//
// Stored as { "<posting id>": "<ISO date applied>" } under one key. The ".v1" suffix leaves room
// to change the format later without misreading old data.
const KEY = 'jobagg.applied.v1'

export type AppliedMap = Readonly<Record<string, string>>

function load(): AppliedMap {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as AppliedMap) : {}
  } catch {
    return {} // corrupted or blocked storage: start empty rather than crash the page
  }
}

// A tiny store: the current value plus a list of components to notify when it changes.
let current: AppliedMap = load()
const listeners = new Set<() => void>()

function save(next: AppliedMap) {
  current = next // a new object every time, so React sees the change
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage full or disabled: the change still works until the page is reloaded
  }
  listeners.forEach((notify) => notify())
}

// Another tab changed it: the browser fires "storage" in every OTHER tab of this site
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    current = load()
    listeners.forEach((notify) => notify())
  }
})

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

/** The applied map. useSyncExternalStore re-renders the component whenever save() runs. */
export function useApplied(): AppliedMap {
  return useSyncExternalStore(subscribe, () => current)
}

export function toggleApplied(id: number) {
  const { [id]: existing, ...rest } = current
  save(existing ? rest : { ...current, [id]: new Date().toISOString() })
}

/** Applied posting ids, sorted so the same set always produces the same request. */
export function appliedIds(map: AppliedMap): number[] {
  return Object.keys(map).map(Number).filter(Number.isInteger).sort((a, b) => a - b)
}
