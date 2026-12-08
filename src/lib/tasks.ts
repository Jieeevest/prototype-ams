import { actionKind } from '../components/ui/History'
import type { HistoryEntry } from './types'

export interface TaskItem {
  id: string
  title: string
  sub: string
  ref?: string
  status: string
  dueIn?: number | null
  due?: string
  // A deadline is set on the document itself; a milestone is inferred from the MAPA schedule, so it never counts as late.
  dueKind?: 'deadline' | 'milestone'
  href: string
}

export interface TaskGroup {
  id: string
  label: string
  icon: string
  href: string
  total: number
  done: number
  inReview: number
  open: TaskItem[]
  inReviewItems: TaskItem[]
  completed: TaskItem[]
}

export type StageState = 'done' | 'current' | 'todo'

export interface Metric {
  label: string
  value: string
  note?: string
  href: string
  tone?: 'bad' | 'warn' | 'ok'
  progress?: number
  icon?: string
}

export interface Snapshot {
  headline?: { title: string; sub: string; status?: string; href: string; stages: Array<{ label: string; state: StageState }> }
  metrics: Metric[]
}

const DAY = 864e5

export const daysBetween = (from: string, to?: string | null) =>
  to ? Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY) : null

export function docState(rec: { status: string; history?: HistoryEntry[] }, started?: boolean) {
  if (rec.status === 'In Review') return 'In review'
  const last = rec.history?.[0]
  if (last && actionKind(last.action) === 'reject') return 'Need revision'
  if (started === undefined) return 'Draft'
  return started ? 'In progress' : 'Not started'
}

const dueRank = (t: TaskItem) => t.dueIn ?? Number.MAX_SAFE_INTEGER

export function taskGroup<T>(
  base: Omit<TaskGroup, 'total' | 'done' | 'inReview' | 'open' | 'inReviewItems' | 'completed'>,
  list: T[],
  isDone: (rec: T) => boolean,
  item: (rec: T) => TaskItem,
): TaskGroup {
  const pending = list.filter((r) => !isDone(r)).map(item)
  const open = pending.filter((t) => t.status !== 'In review').sort((a, b) => dueRank(a) - dueRank(b))
  const inReviewItems = pending.filter((t) => t.status === 'In review')
  const completed = list.filter(isDone).map((r) => ({ ...item(r), status: 'Completed', dueIn: null }))
  return { ...base, total: list.length, done: completed.length, inReview: inReviewItems.length, open, inReviewItems, completed }
}

const isDeadline = (t: TaskItem) => t.dueKind === 'deadline' && t.dueIn != null

export const lateCount = (g: TaskGroup) => g.open.filter((t) => isDeadline(t) && t.dueIn! < 0).length

export const soonCount = (g: TaskGroup) => g.open.filter((t) => isDeadline(t) && t.dueIn! >= 0 && t.dueIn! <= 7).length
