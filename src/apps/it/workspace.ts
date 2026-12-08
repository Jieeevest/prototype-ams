import { formatDate } from '../../lib/format'
import { daysBetween, docState, taskGroup, type Snapshot, type TaskGroup } from '../../lib/tasks'
import type { Data } from './data'
import type { KkpaKke, KkpaKkeAttr, Kkpt } from './data/types'

// This module is read from the ICoFR bundle on /apps, so it imports types only: ./data would configure the IT store there.

type Sheet = { rows: Array<{ results: Record<string, string | undefined> }> }

function concluded(sheet: Sheet, attrs: KkpaKkeAttr[]) {
  const scoped = attrs.filter((a) => a.inScope).map((a) => a.id)
  if (!sheet.rows.length || !scoped.length) return false
  const results = sheet.rows.flatMap((r) => scoped.map((id) => r.results[id]))
  return results.includes('Non-efektif') || results.every((r) => r === 'Efektif')
}

const tested = (kkes: KkpaKke[]) => kkes.filter((k) => concluded(k.tod as unknown as Sheet, k.attrs)).length

const started = (kkes: KkpaKke[]) =>
  kkes.some((k) => [k.tod, ...k.toe].some((s) => (s as unknown as Sheet).rows.some((r) => Object.values(r.results).some(Boolean))))

const openPlans = (kkpts: Kkpt[]) =>
  kkpts.filter((k) => k.status === 'Approved').flatMap((k) => k.recs.flatMap((r) => r.actionPlans.filter((ap) => ap.status !== 'Memadai').map((ap) => ({ k, ap }))))

export function itTasks(d: Data, me: string, today: string): TaskGroup[] {
  const live = new Map(d.mapa.filter((m) => !['Closed', 'Canceled'].includes(m.status)).map((m) => [m.id, m]))
  const fieldworkEnd = (mapaId: string) => live.get(mapaId)?.schedule.find((s) => s.name === 'Pelaksanaan Audit')?.end
  const mine = d.kkpt.filter((k) => k.auditor === me || k.kta === me)
  const groups = [
    taskGroup(
      { id: 'kkpa', label: 'KKPA', icon: 'nv-test', href: '/it/kkpa' },
      d.kkpa.filter((k) => k.auditor === me && live.has(k.mapa)),
      (k) => k.status === 'Approved',
      (k) => {
        const due = fieldworkEnd(k.mapa)
        return {
          id: k.id,
          title: k.name,
          sub: k.nomor,
          ref: `${tested(k.kkes)} of ${k.kkes.length} controls tested`,
          status: docState(k, started(k.kkes)),
          due,
          dueIn: daysBetween(today, due),
          dueKind: 'milestone',
          href: `/it/kkpa/${k.id}`,
        }
      },
    ),
    taskGroup(
      { id: 'kkpt', label: 'KKPT', icon: 'nv-finding', href: '/it/kkpt' },
      d.kkpt.filter((k) => k.auditor === me),
      (k) => k.status === 'Approved',
      (k) => ({ id: k.id, title: k.name, sub: k.nomor, ref: `Control ${k.ctl}`, status: docState(k), href: `/it/kkpt/${k.id}` }),
    ),
    taskGroup(
      { id: 'ap', label: 'RPM', icon: 'nv-action', href: '/it/rpm' },
      mine.filter((k) => k.status === 'Approved').flatMap((k) => k.recs.flatMap((r) => r.actionPlans.map((ap) => ({ k, ap })))),
      ({ ap }) => ap.status === 'Memadai',
      ({ k, ap }) => ({
        id: `${k.id}:${ap.id}`,
        title: ap.title,
        sub: ap.nomor,
        ref: ap.status,
        status: 'Monitoring',
        due: ap.end,
        dueIn: daysBetween(today, ap.end),
        dueKind: 'deadline',
        href: `/it/rpm/${k.id}`,
      }),
    ),
  ]
  return groups.filter((g) => g.total)
}

export function itSnapshot(d: Data, today: string): Snapshot {
  const kkes = d.kkpa.flatMap((k) => k.kkes)
  const done = tested(kkes)
  const plans = openPlans(d.kkpt)
  const late = plans.filter(({ ap }) => ap.end < today).length
  const openFindings = d.kkpt.filter((k) => k.status !== 'Approved' || plans.some((p) => p.k.id === k.id)).length
  return {
    metrics: [
      {
        label: 'Control tests',
        icon: 'nv-test',
        value: `${done}/${kkes.length}`,
        note: `TOD concluded across ${d.kkpa.length} KKPA`,
        href: '/it/kkpa',
        progress: kkes.length ? done / kkes.length : 0,
      },
      { label: 'Open findings', icon: 'alert', value: String(openFindings), note: `${d.kkpt.length} KKPT in total`, href: '/it/kkpt', tone: openFindings ? 'warn' : 'ok' },
      {
        label: 'Overdue action plans',
        icon: 'clock',
        value: String(late),
        note: `${plans.length} still open as of ${formatDate(today)}`,
        href: '/it/rpm',
        tone: late ? 'bad' : 'ok',
      },
    ],
  }
}
