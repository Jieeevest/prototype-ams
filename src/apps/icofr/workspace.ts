import { formatDate } from '../../lib/format'
import { daysBetween, docState, taskGroup, type Snapshot, type StageState, type TaskGroup } from '../../lib/tasks'
import type { Data } from './data'
import type { Kkpa, Mapa, Project } from './data/types'
import { activeOnly, kkesOf } from './kke'
import { PROTOTYPE_DATE } from './lookups'
import { kkpaOfMapa, mapaOfProject } from './project'
import { deficiencyLevel } from './ptd'
import { DONE_REMEDIATION } from './workflow'

const ENDED = ['Closed', 'Canceled']
const FINISHED = ['Approved', 'Closed']
const PHASE: Record<string, string> = { ToD: 'Rancangan', ToE: 'Operasi' }

const dueIn = (date?: string | null) => daysBetween(PROTOTYPE_DATE, date || null)

function testingDue(m: Mapa | undefined, kkpa: Kkpa, kind: string) {
  const tahap = kkpa.periode === 'Year-End' ? 'Year-end' : 'Interim'
  const milestone = m?.milestones.find((x) =>
    kkpa.periode === 'DCP' ? x.name.startsWith('Pengujian DCP') && x.end : x.name.includes(PHASE[kind] ?? '') && x.name.endsWith(tahap),
  )
  return milestone?.end || m?.end
}

const remediationOpen = (d: Data) => d.ap.filter((a) => a.status !== 'Canceled' && a.remediasi !== DONE_REMEDIATION)

export function icofrTasks(d: Data, me: string): TaskGroup[] {
  const live = new Map(d.mapa.filter((m) => !ENDED.includes(m.status)).map((m) => [m.id, m]))
  const kkpas = new Map(d.kkpa.filter((k) => live.has(k.mapa)).map((k) => [k.id, k]))
  const ctlName = (id: string) => d.controls.find((c) => c.id === id)?.name ?? id
  const recs = new Set(d.rekomendasi.filter((r) => [r.makerAuditor, r.checkerAuditor, r.signerAuditor].includes(me)).map((r) => r.id))
  const groups = [
    taskGroup(
      { id: 'kke', label: 'KKE ToD/ToE', icon: 'nv-test', href: '/icofr/kkpa' },
      d.kke.filter((k) => k.ata === me && k.status !== 'Canceled' && kkpas.has(k.kkpa)),
      (k) => k.status === 'Approved',
      (k) => {
        const kkpa = kkpas.get(k.kkpa)!
        const due = testingDue(live.get(kkpa.mapa), kkpa, k.kind)
        return {
          id: k.id,
          title: `${k.kind}: ${ctlName(k.ctl)}`,
          sub: kkpa.nomor,
          ref: `Control ${k.ctl}`,
          status: docState(k, !!k.hasil),
          due,
          dueIn: dueIn(due),
          dueKind: 'milestone',
          href: `/icofr/kke/${k.id}`,
        }
      },
    ),
    taskGroup(
      { id: 'kkpa', label: 'KKPA', icon: 'nv-memo', href: '/icofr/kkpa' },
      [...kkpas.values()].filter((k) => k.kta === me),
      (k) => k.status === 'Approved',
      (k) => ({
        id: k.id,
        title: k.name,
        sub: k.nomor,
        ref: `${k.controls.length} controls`,
        status: docState(k),
        due: live.get(k.mapa)?.end,
        dueIn: dueIn(live.get(k.mapa)?.end),
        dueKind: 'milestone',
        href: `/icofr/kkpa/${k.id}`,
      }),
    ),
    taskGroup(
      { id: 'kkpt', label: 'Matriks Defisiensi', icon: 'nv-finding', href: '/icofr/kkpt' },
      d.kkpt.filter((t) => {
        const k = kkpas.get(t.kkpa)
        return !!k && (k.ata === me || k.kta === me)
      }),
      (t) => t.status === 'Approved',
      (t) => ({
        id: t.id,
        title: t.name,
        sub: t.nomor,
        ref: `Control ${t.ctl}`,
        status: docState(t),
        href: `/icofr/kkpt/${t.id}`,
      }),
    ),
    taskGroup(
      { id: 'mapa', label: 'MAPA', icon: 'nv-plan', href: '/icofr/mapa' },
      [...live.values()].filter((m) => m.kta === me || m.ma === me),
      (m) => m.status === 'Approved',
      (m) => {
        const start = m.milestones.find((x) => x.start)?.start || m.start
        return {
          id: m.id,
          title: m.name,
          sub: m.nomor,
          ref: 'Entrance meeting',
          status: docState(m),
          due: start,
          dueIn: dueIn(start),
          dueKind: 'milestone',
          href: `/icofr/mapa/${m.id}`,
        }
      },
    ),
    taskGroup(
      { id: 'ap', label: 'Action plans', icon: 'nv-action', href: '/icofr/rpm' },
      d.ap.filter((a) => recs.has(a.rek) && a.status !== 'Canceled'),
      (a) => a.remediasi === DONE_REMEDIATION,
      (a) => ({
        id: a.id,
        title: a.name,
        sub: a.rek,
        ref: a.remediasi,
        status: a.status === 'In Review' ? 'In review' : 'Monitoring',
        due: a.deadline,
        dueIn: dueIn(a.deadline),
        dueKind: 'deadline',
        href: `/icofr/rpm/ap/${a.id}`,
      }),
    ),
  ]
  return groups.filter((g) => g.total)
}

const stateOf = (status?: string): StageState => (!status ? 'todo' : FINISHED.includes(status) ? 'done' : 'current')

export function icofrSnapshot(d: Data, project?: Project): Snapshot {
  const mapa = mapaOfProject(d, project?.id)
  const kkpa = kkpaOfMapa(d, mapa?.id)
  const kke = kkpa ? activeOnly(kkesOf(d, kkpa.id)) : []
  const tested = kke.filter((k) => k.status === 'Approved').length
  const wpDone = kkpa ? kkpa.controls.filter((c) => kkpa.ctlStatus[c] === 'ToE Approved').length : 0
  const wpTotal = kkpa?.controls.length ?? 0
  const live = new Set(d.mapa.filter((m) => !ENDED.includes(m.status)).map((m) => m.id))
  const open = d.kkpt.filter((t) => live.has(t.mapa) && t.remediasi !== DONE_REMEDIATION)
  const levels = open.map((t) => {
    const kkpe = d.kkpe.find((k) => (k.kkpts ?? []).includes(t.id))
    return kkpe ? deficiencyLevel(kkpe.kotak).level : null
  })
  const count = (l: string | null) => levels.filter((x) => x === l).length
  const aps = remediationOpen(d)
  const late = aps.filter((a) => (dueIn(a.deadline) ?? 0) < 0).length
  return {
    headline: project && {
      title: project.name,
      sub: mapa ? mapa.nomor : 'No MAPA yet',
      status: mapa?.status,
      href: mapa ? `/icofr/mapa/${mapa.id}` : '/icofr/projects',
      stages: [
        { label: 'MAPA', state: stateOf(mapa?.status) },
        { label: 'Working paper', state: !wpTotal ? 'todo' : wpDone === wpTotal ? 'done' : 'current' },
        ...(project.kind === 'Year-End' ? [{ label: 'PTD', state: stateOf(d.ptd.find((x) => x.mapa === mapa?.id)?.status) }] : []),
        { label: 'LHA', state: stateOf(d.lha.find((x) => x.mapa === mapa?.id)?.status) },
      ],
    },
    metrics: [
      {
        label: 'Control tests',
        icon: 'nv-test',
        value: `${tested}/${kke.length}`,
        note: 'KKE approved in the active project',
        href: kkpa ? `/icofr/kkpa/${kkpa.id}` : '/icofr/kkpa',
        progress: kke.length ? tested / kke.length : 0,
      },
      {
        label: 'Open deficiencies',
        icon: 'alert',
        value: String(open.length),
        note:
          (
            [
              [count('MW'), 'Material Weakness'],
              [count('SD'), 'Significant Deficiency'],
              [count('CD'), 'Control Deficiency'],
              [count(null), 'not rated yet'],
            ] as const
          )
            .filter(([n]) => n)
            .map(([n, l]) => `${n} ${l}`)
            .join(', ') || 'None open',
        href: '/icofr/kkpt',
        tone: count('MW') ? 'bad' : open.length ? 'warn' : 'ok',
      },
      {
        label: 'Overdue action plans',
        icon: 'clock',
        value: String(late),
        note: `${aps.length} in remediation as of ${formatDate(PROTOTYPE_DATE)}`,
        href: '/icofr/rpm',
        tone: late ? 'bad' : 'ok',
      },
    ],
  }
}
