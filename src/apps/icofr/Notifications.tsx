import { useState } from 'react'
import { useNavigate } from 'react-router'
import { NotificationsMenu, type ActivityItem, type WaitingItem } from '../../components/shell/Notifications'
import { toast } from '../../components/ui/Toast'
import { readSeen, writeSeen } from '../../lib/prefs'
import { currentRole, roleOf } from '../../lib/store'
import { docHref, recentActivity, waitingOn, wfKey } from '../../lib/workflow'
import { useData, type Data } from './data'
import { DOC_ICONS } from './workflow'

function rpmWaiting(d: Data): WaitingItem[] {
  const role = currentRole(d)
  const item = (id: string, docType: string, docNo: string, title: string, step: string, href: string, at?: string): WaitingItem => ({
    id: `rpm:${id}`,
    docType,
    docNo,
    title,
    step,
    stepAt: 1,
    stepCount: 1,
    icon: 'nv-action',
    at,
    href,
  })
  if (role === 'ATA')
    return [
      ...d.ndpr
        .filter((n) => n.status === 'Approved' && n.dio && n.replied !== 'Ya')
        .map((n) =>
          item(`ndpr:${n.id}`, 'NDPR', n.id, `${n.id} · ${n.triwulan ?? ''}`, 'Catat balasan auditee (NDTPR)', '/icofr/rpm/monitoring'),
        ),
      ...d.ndpr
      .filter(
        (n) =>
          n.replied === 'Ya' &&
          (n.aps ?? []).some(
            (id) => !d.ap.find((a) => a.id === id)?.history?.some((h) => h.action === 'Evaluasi NDTPR' && n.ndtpr && h.note?.startsWith(n.ndtpr)),
          ),
      )
      .map((n) =>
        item(`ndtpr:${n.id}`, 'NDTPR', n.ndtpr ?? n.id, `Balasan auditee atas ${n.id}`, 'Evaluasi NDTPR dan status action plan', `/icofr/rpm/ap/${(n.aps ?? [])[0]}`),
      ),
    ]
  return []
}

export function Notifications() {
  const d = useData()
  const navigate = useNavigate()
  const [seen, setSeen] = useState(readSeen)
  const controlName = (id: string) => d.controls.find((c) => c.id === id)?.name ?? id

  const waiting: WaitingItem[] = [
    ...waitingOn(d).map(({ c, rec, step }) => {
      const last = rec.history?.[0]
      const kind = rec.kind ? `${rec.kind}${rec.ctl ? ` · ${rec.ctl} ${controlName(rec.ctl)}` : ''}` : ''
      return {
        id: `${c.coll}:${rec.id}`,
        docType: c.label,
        docNo: rec.nomor ?? rec.id,
        title: rec.name ?? rec.judul ?? (kind || rec.nomor || rec.id),
        step: step.label ?? 'Approval',
        stepAt: (rec.step || 0) + 1,
        stepCount: d.workflows[wfKey(c, rec)].steps.length,
        icon: DOC_ICONS[c.type] ?? 'file',
        from: last?.user,
        at: last?.at,
        href: docHref(c, rec),
      }
    }),
    ...rpmWaiting(d),
  ]

  const recent = recentActivity(d)
  const activity: ActivityItem[] = recent.map((e) => ({
    id: e.key,
    user: e.h.user,
    action: e.h.action,
    docType: e.c.label,
    docNo: e.rec.nomor ?? e.rec.id,
    note: e.h.note || undefined,
    at: e.h.at,
    href: docHref(e.c, e.rec),
    unread: !seen.includes(e.key),
  }))

  const roleName = roleOf(d, currentRole(d)).name
  const remember = (keys: string[]) => {
    setSeen(keys)
    writeSeen(keys)
  }

  return (
    <NotificationsMenu
      roleName={roleName}
      waiting={waiting}
      activity={activity}
      approvalsHref="/icofr/inbox"
      emptyText={`Nothing waits on ${roleName}. Switch role in the top bar to see another queue.`}
      onOpen={(href, id) => {
        if (recent.some((e) => e.key === id) && !seen.includes(id)) remember([...seen, id])
        navigate(href)
      }}
      onMarkAllRead={() => {
        remember([...seen, ...recent.map((e) => e.key).filter((k) => !seen.includes(k))])
        toast({ tone: 'info', message: 'All activity marked as read.' })
      }}
    />
  )
}
