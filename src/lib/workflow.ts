import { formatDate, nowStamp } from './format'
import { collection, currentRole, currentUser, roleOf, store } from './store'
import type { BaseData, HistoryEntry, WfCollection, Workflow, WorkflowStep } from './types'

export interface EditLock {
  user: string
  name: string
  at: string
}

export interface WfRecord {
  id: string
  nomor?: string
  name?: string
  judul?: string
  kind?: string
  ctl?: string
  status: string
  step: number
  history?: HistoryEntry[]
  editLock?: EditLock
  [key: string]: unknown
}

export interface WfEntry {
  c: WfCollection
  rec: WfRecord
}

export type WfAction = 'submit' | 'approve' | 'reject' | 'reset'

const keyResolvers: Record<string, (rec: WfRecord) => string> = {}

export function registerWorkflowKeys(resolvers: Record<string, (rec: WfRecord) => string>) {
  Object.assign(keyResolvers, resolvers)
}

export const wfKey = (c: WfCollection, rec: WfRecord) => keyResolvers[c.type]?.(rec) ?? c.type

export function wfEntries(d: BaseData): WfEntry[] {
  return d.wfCollections.flatMap((c) =>
    collection<WfRecord>(d, c.coll)
      .filter((rec) => !c.kind || rec.kind === c.kind)
      .map((rec) => ({ c, rec })),
  )
}

type KeyOf = (c: WfCollection, rec: WfRecord) => string

export function currentStep(d: BaseData, c: WfCollection, rec: WfRecord, keyOf: KeyOf = wfKey): WorkflowStep | undefined {
  return rec.step >= 0 ? d.workflows[keyOf(c, rec)]?.steps[rec.step] : undefined
}

export function waitingOn(d: BaseData, role = currentRole(d), keyOf: KeyOf = wfKey) {
  return wfEntries(d).flatMap(({ c, rec }) => {
    const step = currentStep(d, c, rec, keyOf)
    return step && step.role === role && !step.auto ? [{ c, rec, step }] : []
  })
}

export function queueCounts(d: BaseData) {
  const counts: Record<string, number> = {}
  for (const { c, rec } of wfEntries(d)) {
    const step = currentStep(d, c, rec)
    if (step && !step.auto) counts[step.role] = (counts[step.role] ?? 0) + 1
  }
  return counts
}

export function docHref(c: WfCollection, rec: WfRecord) {
  const id = c.hrefField ? String(rec[c.hrefField]) : rec.id
  return c.href.replace(/^#/, '') + id
}

export function entriesAt(d: BaseData, pathname: string, search: string) {
  const query = new URLSearchParams(search)
  return wfEntries(d).filter(({ c, rec }) => {
    const [path, params] = docHref(c, rec).split('?')
    return path === pathname && [...new URLSearchParams(params)].every(([k, v]) => query.get(k) === v)
  })
}

export const isFinalStep = (d: BaseData, c: WfCollection, rec: WfRecord) =>
  rec.step >= 0 && rec.step === (d.workflows[wfKey(c, rec)]?.steps.length ?? 0) - 1

export function laterStep(d: BaseData, c: WfCollection, rec: WfRecord, role: string) {
  const steps = d.workflows[wfKey(c, rec)]?.steps ?? []
  return rec.step < 0 ? -1 : steps.findIndex((s, i) => i > rec.step && s.role === role && !s.auto)
}

export const isReviewerRole = (d: BaseData, role: string) =>
  Object.values(d.workflows).some((wf) => wf.steps.some((s) => s.role === role && !s.auto))

export function reviewCycle(history: HistoryEntry[] = []) {
  const sent = history.findIndex((h) => /^Submit/.test(h.action))
  const prior = history.findIndex((h, i) => i > sent && /^Submit/.test(h.action))
  const back =
    sent < 0 ? -1 : history.findIndex((h, i) => i > sent && (prior < 0 || i < prior) && /^Reject/.test(h.action))
  return {
    submit: sent >= 0 ? history[sent] : undefined,
    decisions: history.slice(0, Math.max(sent, 0)).filter((h) => /^Approve/.test(h.action)).reverse(),
    returned: back >= 0 ? history[back] : undefined,
    changes: back >= 0 ? history.slice(sent + 1, back).filter((h) => !/^(Submit|Approve|Reject|Reset)/.test(h.action)) : [],
  }
}

export function reviewDesk(d: BaseData, role = currentRole(d)) {
  const since = (x: { rec: WfRecord }) => x.rec.history?.[0]?.at ?? ''
  const oldest = <T extends { rec: WfRecord }>(list: T[]) => list.sort((a, b) => since(a).localeCompare(since(b)))
  const mine = waitingOn(d, role)
  const all = wfEntries(d)
  return {
    review: oldest(mine.filter((x) => !isFinalStep(d, x.c, x.rec))),
    final: oldest(mine.filter((x) => isFinalStep(d, x.c, x.rec))),
    upcoming: oldest(
      all.flatMap(({ c, rec }) => {
        const step = currentStep(d, c, rec)
        return step && step.role !== role && laterStep(d, c, rec, role) >= 0 ? [{ c, rec, step }] : []
      }),
    ),
    returned: oldest(
      all.flatMap(({ c, rec }) => {
        const back = rec.status === 'Rejected' ? rec.history?.find((h) => /^Reject/.test(h.action)) : undefined
        return back?.role === role ? [{ c, rec, back }] : []
      }),
    ),
  }
}

export function collectionOf(d: BaseData, coll: string, rec: WfRecord) {
  return wfEntries(d).find((e) => e.rec === rec && e.c.coll === coll)?.c
}

export function waitLabel(d: BaseData, coll: string, rec: WfRecord) {
  const c = collectionOf(d, coll, rec)
  const step = c && currentStep(d, c, rec)
  if (step) return `Waits on ${roleOf(d, step.role).name}`
  if (rec.status === 'Rejected') return 'Sent back to the Maker'
  if (rec.status === 'New' || rec.status === 'Draft') return 'Draft with the Maker'
  const last = rec.history?.[0]
  return last ? `${last.action.replace(/ \(.*\)$/, '')} by ${last.user}, ${formatDate(last.at.slice(0, 10))}` : ''
}

export function listWorkflow(d: BaseData, coll: string) {
  const role = currentRole(d)
  return {
    mine(row: object) {
      const rec = row as WfRecord
      const c = collectionOf(d, coll, rec)
      return !!c && currentStep(d, c, rec)?.role === role
    },
    waitLine: (row: object) => waitLabel(d, coll, row as WfRecord),
  }
}

export const isBlank = (value: unknown) =>
  value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && value.length === 0)

export function missingFields(rec: object, fields: Array<[path: string, label: string]>) {
  return fields
    .filter(([path]) => isBlank(path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], rec)))
    .map(([, label]) => label)
}

export const lockedByOther = (lock: EditLock | undefined, userId: string) => !!lock && lock.user !== userId

export const UPLOAD_RULES = { types: ['pdf', 'docx', 'xlsx', 'pptx', 'jpg', 'png', 'zip'], maxMb: 25 }

export function uploadError(fileName: string, sizeMb: number) {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  if (!UPLOAD_RULES.types.includes(ext)) return `File type .${ext || '?'} is not allowed. Allowed: ${UPLOAD_RULES.types.join(', ')}.`
  if (sizeMb > UPLOAD_RULES.maxMb) return `The file is ${sizeMb} MB; the limit is ${UPLOAD_RULES.maxMb} MB.`
}

export function autoAdvance(rec: WfRecord, wf: Workflow | undefined, at: string, note?: string) {
  const index = wf?.steps.findIndex((s) => s.auto) ?? -1
  if (!wf || index < 0 || rec.step !== index) return
  const step = wf.steps[index]
  rec.status = step.onApprove ?? 'In Review'
  rec.step = index + 1 < wf.steps.length ? index + 1 : -1
  rec.history = [{ at, role: step.role, user: 'Sistem AMS', action: `${rec.status} (otomatis)`, note }, ...(rec.history ?? [])]
  return `${String(rec.nomor ?? rec.id)} is now ${rec.status}`
}

export function pushHistory(d: BaseData, rec: { history?: HistoryEntry[] }, action: string, note = '') {
  rec.history = [{ at: nowStamp(), role: currentRole(d), user: currentUser(d).name, action, note }, ...(rec.history ?? [])]
}

type SideEffect = (d: BaseData, action: WfAction, rec: WfRecord) => string | false | void | undefined
type TransitionHook = (d: BaseData, action: WfAction, rec: WfRecord, key: string, at: string) => string | false | void | undefined

const sideEffects: Record<string, SideEffect> = {}
const transitionHooks: TransitionHook[] = []

export function registerSideEffects(effects: Record<string, SideEffect>, hooks: TransitionHook[] = []) {
  Object.assign(sideEffects, effects)
  transitionHooks.push(...hooks)
}

export interface ApproverPicks {
  picks: Record<string, string>
  reason: string
}

export interface TransitionResult {
  status: string
  next?: string
  extra?: string
}

export function transition(coll: string, id: string, action: WfAction, note: string, approvers?: ApproverPicks): TransitionResult {
  let result: TransitionResult = { status: '' }
  store.update((d) => {
    const rec = collection<WfRecord>(d, coll).find((r) => r.id === id)
    if (!rec) return
    const c = d.wfCollections.find((wc) => wc.coll === coll && (!wc.kind || wc.kind === rec.kind))
    if (!c) return
    const key = wfKey(c, rec)
    const wf = d.workflows[key]
    if (action === 'submit') {
      rec.status = 'In Review'
      rec.step = 0
      if (approvers && Object.keys(approvers.picks).length) {
        rec.approvers = approvers.picks
        rec.approverReason = approvers.reason
      }
      pushHistory(d, rec, 'Submit for Approval', approvers?.reason ? `${note}${note ? '. ' : ''}Change approver: ${approvers.reason}` : note)
    } else if (action === 'approve') {
      const step = wf.steps[rec.step]
      pushHistory(d, rec, `Approve${step.label ? ` (${step.label})` : ''}`, note)
      if (rec.step >= wf.steps.length - 1) {
        rec.status = step.onApprove ?? 'Approved'
        rec.step = -1
      } else {
        rec.status = step.onApprove ?? 'In Review'
        rec.step += 1
      }
    } else if (action === 'reject') {
      pushHistory(d, rec, 'Reject', note)
      rec.status = 'Rejected'
      rec.step = -1
    } else {
      pushHistory(d, rec, 'Reset', note)
      rec.status = 'New'
      rec.step = -1
      delete rec.approvers
      delete rec.approverReason
    }
    const at = nowStamp()
    const extra = [sideEffects[key]?.(d, action, rec), ...transitionHooks.map((h) => h(d, action, rec, key, at))].filter(Boolean).join('. ')
    const next = rec.step >= 0 ? wf.steps[rec.step] : undefined
    result = {
      status: rec.status,
      next: next ? (d.roles.find((r) => r.code === next.role)?.name ?? next.role) : undefined,
      extra: extra || undefined,
    }
  })
  return result
}

export function canSubmit(d: BaseData, key: string, rec: { status: string; editLock?: EditLock }) {
  return (
    (d.workflows[key]?.maker ?? []).includes(currentRole(d)) &&
    ['New', 'Rejected', 'Draft'].includes(rec.status) &&
    !lockedByOther(rec.editLock, currentUser(d).id)
  )
}

export function setEditLock(id: string, on: boolean) {
  store.update((d) => {
    for (const coll of new Set(d.wfCollections.map((c) => c.coll))) {
      const rec = collection<WfRecord>(d, coll).find((r) => r.id === id)
      if (!rec) continue
      if (!on) delete rec.editLock
      else rec.editLock ||= { user: currentUser(d).id, name: currentUser(d).name, at: nowStamp() }
      return
    }
  })
}

export interface WorkflowHooks {
  canReset(role: string, key: string, rec: WfRecord): boolean
  gaps?: Record<string, string[]>
  reviewChecks?: { intro: string; items: string[] }
}

let workflowHooks: WorkflowHooks = { canReset: () => false }

export function registerWorkflowHooks(hooks: WorkflowHooks) {
  workflowHooks = hooks
}

export const getWorkflowHooks = () => workflowHooks

const KNOWN_STATUS = ['Draft', 'In Review', 'Validated', 'Approved', 'Rejected', 'Not effective', 'Closed']

export function statusDisplay(status: string): { status: string; label?: string } {
  if (KNOWN_STATUS.includes(status)) return { status }
  if (status === 'New') return { status: 'Draft', label: 'New' }
  if (/^Validated/.test(status)) return { status: 'Validated', label: status }
  if (status === 'Canceled') return { status: 'Draft', label: 'Canceled' }
  return { status: 'In Review', label: status }
}

export const ACTION_DIALOG: Record<
  WfAction,
  { title: string; label: string; button: string; required: boolean; tone: 'primary' | 'danger' }
> = {
  submit: { title: 'Submit for Approval', label: 'Note to the approver', button: 'Submit', required: false, tone: 'primary' },
  approve: { title: 'Approve', label: 'Review notes (optional)', button: 'Approve', required: false, tone: 'primary' },
  reject: { title: 'Send back', label: 'What must change (required)', button: 'Send back', required: true, tone: 'danger' },
  reset: {
    title: 'Reset status',
    label: 'Reset reason / Change Approver Reason (required)',
    button: 'Reset',
    required: true,
    tone: 'danger',
  },
}

export const ACTION_PAST: Record<WfAction, string> = { submit: 'Submitted', approve: 'Approved', reject: 'Sent back', reset: 'Reset' }

export function recentActivity(d: BaseData) {
  return wfEntries(d)
    .flatMap(({ c, rec }) => (rec.history ?? []).map((h) => ({ c, rec, h, key: `${c.coll}:${rec.id}:${h.at}:${h.action}` })))
    .sort((a, b) => (a.h.at < b.h.at ? 1 : a.h.at > b.h.at ? -1 : 0))
    .slice(0, 24)
}

export function workflowOf(d: BaseData, coll: string, rec: WfRecord): { key: string; wf: Workflow } | undefined {
  const c = d.wfCollections.find((wc) => wc.coll === coll && (!wc.kind || wc.kind === rec.kind))
  if (!c) return undefined
  const key = wfKey(c, rec)
  return { key, wf: d.workflows[key] }
}
