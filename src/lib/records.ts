import { collection } from './store'
import type { WfAction, WfRecord } from './workflow'

interface Listed {
  id: string
  name?: unknown
  additional?: unknown
  active?: unknown
}

export const byId = <T extends { id: string }>(list: T[], id?: string | null) => list.find((x) => x.id === id)

export const listed = <T extends { id: string }>(d: object, coll: string) =>
  collection<T & Listed>(d, coll).filter((r) => !r.additional)

export const isActive = (rec: { id: string; active?: unknown }) => rec.active !== 'Tidak Aktif'

export const text = (value: unknown) => (value == null ? '' : String(value))

export const nameOf = (d: object, coll: string) => (id: unknown) =>
  text(collection<Listed>(d, coll).find((r) => r.id === id)?.name ?? text(id))

export function masterDataActivation(action: WfAction, rec: WfRecord) {
  const pending = rec.pendingActive as string | undefined
  if (!pending) return
  if (action === 'approve' && rec.status === 'Approved') {
    rec.active = pending
    delete rec.pendingActive
    return pending === 'Tidak Aktif' ? 'Deactivated' : 'Reactivated'
  }
  if (action === 'reject' || action === 'reset') {
    delete rec.pendingActive
    return 'Status change dropped'
  }
}
