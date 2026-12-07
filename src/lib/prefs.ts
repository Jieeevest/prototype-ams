import { useState, useSyncExternalStore } from 'react'

function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Preference only lives for this session.
  }
}

function createFlag<T>(initial: T, apply: (value: T) => void, persist: (value: T) => void) {
  let value = initial
  const listeners = new Set<() => void>()
  apply(value)
  return {
    get: () => value,
    set(next: T) {
      value = next
      persist(next)
      apply(next)
      listeners.forEach((l) => l())
    },
    subscribe(l: () => void) {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
  }
}

export const storedValue = (key: string, fallback: string) =>
  createFlag(
    read(key) ?? fallback,
    () => {},
    (value: string) => write(key, value),
  )

export const reviewMode = createFlag(
  read('ams-review') !== 'off',
  (on) => {
    if (on) document.documentElement.removeAttribute('data-review')
    else document.documentElement.setAttribute('data-review', 'off')
  },
  (on) => write('ams-review', on ? 'on' : 'off'),
)

export const useReviewMode = () => useSyncExternalStore(reviewMode.subscribe, reviewMode.get)

export type BridexMode = 'nusantara' | 'cakrawala'

export const bridexMode = createFlag<BridexMode>(
  read('ams-bridex-mode') === 'cakrawala' ? 'cakrawala' : 'nusantara',
  (mode) => document.documentElement.setAttribute('data-mode', mode),
  (mode) => write('ams-bridex-mode', mode),
)

export const useBridexMode = () => useSyncExternalStore(bridexMode.subscribe, bridexMode.get)

export const bridexLabel = (mode: BridexMode) => (mode === 'cakrawala' ? 'Cakrawala' : 'Nusantara')

export function toggleBridexMode() {
  bridexMode.set(bridexMode.get() === 'nusantara' ? 'cakrawala' : 'nusantara')
  return bridexMode.get()
}

export function useStoredState<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const raw = read(key)
    if (raw == null) return initial
    try {
      return JSON.parse(raw) as T
    } catch {
      return initial
    }
  })
  return [
    value,
    (next: T) => {
      setValue(next)
      write(key, JSON.stringify(next))
    },
  ]
}

const SEEN_KEY = 'ams-notif-seen'

export function readSeen(): string[] {
  try {
    return JSON.parse(read(SEEN_KEY) ?? '[]') ?? []
  } catch {
    return []
  }
}

export function writeSeen(keys: string[]) {
  write(SEEN_KEY, JSON.stringify(keys.slice(-300)))
}
