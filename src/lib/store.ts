import { useSyncExternalStore } from 'react'
import type { BaseData, Role, User } from './types'

export type Data = BaseData

export interface StoreConfig {
  key: string
  seed: BaseData
  config: string[]
  defaultRole: string
  migrate?: (data: BaseData) => void
}

export interface Store<T extends BaseData = BaseData> {
  get(): T
  update(mutate: (draft: T) => void): void
  setRole(role: string): void
  reset(): void
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

let settings: StoreConfig | undefined
let state: BaseData | undefined
const listeners = new Set<() => void>()

function configured() {
  if (!settings) throw new Error('The AMS store is used before configureStore was called.')
  return settings
}

function merge(saved: Record<string, unknown>): BaseData {
  const { seed, config, migrate } = configured()
  const source = seed as unknown as Record<string, unknown>
  const out: Record<string, unknown> = { ...saved }
  for (const key of config) out[key] = clone(source[key])
  for (const key of Object.keys(source)) if (!(key in out)) out[key] = clone(source[key])
  migrate?.(out as unknown as BaseData)
  return out as unknown as BaseData
}

function load(): BaseData {
  const { key, seed } = configured()
  stamp = 0
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const saved = merge(JSON.parse(raw))
      stamp = Number(localStorage.getItem(stampOf(key))) || 0
      return saved
    }
  } catch {
    // Unreadable storage falls back to the sample data.
  }
  return clone(seed)
}

const read = () => (state ??= load())

const API = '/api/store/'
const stampOf = (key: string) => `${key}:at`
let pushTimer: ReturnType<typeof setTimeout> | undefined
// Kept in memory so a failed localStorage write cannot freeze it: a frozen stamp let stale copies overwrite the server.
let stamp = 0

function dropOldVersions(key: string) {
  // Old store versions are never read again, and left behind they fill the localStorage quota.
  const family = key.replace(/\d+$/, '')
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(family) && k !== key && k !== stampOf(key)) localStorage.removeItem(k)
  } catch {
    // Storage blocked: nothing to clean.
  }
}

function save(next: BaseData, at: number) {
  const { key } = configured()
  state = next
  stamp = at
  try {
    localStorage.setItem(key, JSON.stringify(next))
    localStorage.setItem(stampOf(key), String(at))
  } catch {
    // Storage full or blocked: keep working in memory.
  }
  listeners.forEach((l) => l())
}

function push() {
  const { key } = configured()
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    const value = { ...read(), session: undefined }
    stamp ||= Date.now()
    fetch(API + key, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ at: stamp, value }),
    }).catch(() => undefined)
  }, 400)
}

function commit(next: BaseData) {
  save(next, Date.now())
  push()
}

async function hydrate(key: string) {
  const res = await fetch(API + key).catch(() => undefined)
  if (!res?.headers.get('content-type')?.includes('application/json')) return
  if (res.status === 404) {
    if (localStorage.getItem(key)) push()
    return
  }
  if (!res.ok) return
  const remote = (await res.json()) as { at: number; value: Record<string, unknown> }
  read()
  if (stamp > remote.at) return push()
  save({ ...merge(remote.value), session: read().session }, remote.at)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function configureStore(config: StoreConfig) {
  settings = config
  state = undefined
  dropOldVersions(config.key)
  window.addEventListener('storage', (e) => {
    if (e.key !== config.key) return
    state = load()
    listeners.forEach((l) => l())
  })
  void hydrate(config.key)
}

export function useData() {
  return useSyncExternalStore(subscribe, read)
}

export const store: Store = {
  get: read,
  update(mutate) {
    const draft = clone(read())
    mutate(draft)
    commit(draft)
  },
  setRole(role) {
    const d = read()
    commit({ ...d, session: { ...d.session, role } })
  },
  reset() {
    commit(clone(configured().seed))
  },
}

export const currentRole = (d: BaseData) => d.session?.role ?? settings?.defaultRole ?? ''

export const roleOf = (d: BaseData, code: string): Role => d.roles.find((r) => r.code === code) ?? { code, name: code, lini: '' }

export const currentUser = (d: BaseData): User => {
  const role = currentRole(d)
  return d.users.find((u) => u.role === role) ?? { id: '', name: role, role, unit: '-', jabatan: '' }
}

const SIGNED_IN = 'ams-signed-in'

function setSignedIn(on: boolean) {
  try {
    if (on) localStorage.setItem(SIGNED_IN, '1')
    else localStorage.removeItem(SIGNED_IN)
  } catch {
    // Storage blocked: the session flag below still holds for this app.
  }
}

function signedInFlag() {
  try {
    return localStorage.getItem(SIGNED_IN) === '1'
  } catch {
    return false
  }
}

export function signIn() {
  setSignedIn(true)
  store.update((d) => {
    d.session = { ...d.session, loggedIn: true, role: currentRole(d) }
  })
}

export function signOut() {
  setSignedIn(false)
  store.update((d) => {
    d.session = { ...d.session, loggedIn: false }
  })
}

export function isSignedIn(d: BaseData) {
  if (signedInFlag()) return true
  if (!d.session?.loggedIn) return false
  setSignedIn(true)
  return true
}

export function resetData() {
  const session = store.get().session
  store.reset()
  store.update((d) => {
    d.session = { ...session }
  })
}

export function collection<T = Record<string, unknown>>(d: object, name: string): T[] {
  return ((d as Record<string, unknown>)[name] as T[] | undefined) ?? []
}
