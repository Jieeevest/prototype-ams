import { MONTHS_SHORT } from '../../../../lib/format'
import type { Data } from '../../data'
import type { Kke, Mapa, Project } from '../../data/types'
import { kesiapan } from '../../kesiapan'
import { activeOnly, kkesOf } from '../../kke'
import { PROTOTYPE_DATE } from '../../lookups'
import { kkpaOfMapa } from '../../project'
import { deficiencyLevel } from '../../ptd'
import { DONE_REMEDIATION } from '../../workflow'

export type StageState = 'done' | 'current' | 'todo'

export interface Stage {
  id: string
  label: string
  full: string
  value: string
  pct?: number
  state: StageState
  href: string
}

const FINISHED = ['Approved', 'Closed']
const stateOf = (status?: string): StageState => (!status ? 'todo' : FINISHED.includes(status) ? 'done' : 'current')
const ratioState = (done: number, total: number): StageState => (!total ? 'todo' : done === total ? 'done' : 'current')
const pctOf = (done: number, total: number) => (total ? Math.round((100 * done) / total) : undefined)

export function stages(d: Data, project: Project, mapa?: Mapa): Stage[] {
  const kkpa = kkpaOfMapa(d, mapa?.id)
  const inScope = mapa?.controls.filter((c) => c.scope === 'In Scope') ?? []
  const ready = mapa ? inScope.filter((c) => ['Siap TOD', 'Siap TOE'].includes(kesiapan(d, mapa.id, c.ctl).status)).length : 0
  const wpTotal = kkpa?.controls.length ?? 0
  const wpDone = kkpa ? kkpa.controls.filter((c) => kkpa.ctlStatus[c] === 'ToE Approved').length : 0
  const findings = d.kkpt.filter((t) => !!mapa && t.mapa === mapa.id)
  const approved = findings.filter((t) => t.status === 'Approved').length
  const ptd = d.ptd.find((x) => x.mapa === mapa?.id)
  const lha = d.lha.find((x) => x.mapa === mapa?.id)
  const list: Stage[] = [
    {
      id: 'mapa',
      label: 'MAPA',
      full: 'Memorandum Analisis Perencanaan Audit',
      value: mapa?.status ?? 'Not started',
      state: stateOf(mapa?.status),
      href: mapa ? `/icofr/mapa/${mapa.id}` : '/icofr/projects',
    },
    {
      id: 'kesiapan',
      label: 'Kesiapan Uji',
      full: 'Cek Kesiapan Pengujian Kontrol',
      value: inScope.length ? `${ready} of ${inScope.length} ready` : 'No controls yet',
      pct: pctOf(ready, inScope.length),
      state: ratioState(ready, inScope.length),
      href: mapa ? `/icofr/mapa/${mapa.id}?step=kesiapan` : '/icofr/projects',
    },
    {
      id: 'kkpa',
      label: 'KKPA',
      full: 'Kertas Kerja Pelaksanaan Audit',
      value: wpTotal ? `${wpDone} of ${wpTotal} tested` : (kkpa?.status ?? 'Not started'),
      pct: pctOf(wpDone, wpTotal),
      state: ratioState(wpDone, wpTotal),
      href: kkpa ? `/icofr/kkpa/${kkpa.id}` : '/icofr/kkpa',
    },
    {
      id: 'kkpt',
      label: 'Matriks Defisiensi',
      full: 'Matriks Defisiensi dan RPM',
      value: findings.length ? `${approved} of ${findings.length} approved` : 'None yet',
      pct: pctOf(approved, findings.length),
      state: ratioState(approved, findings.length),
      href: '/icofr/kkpt',
    },
  ]
  if (project.kind === 'Year-End')
    list.push({
      id: 'ptd',
      label: 'PTD',
      full: 'Penentuan Tingkat Defisiensi',
      value: ptd?.status ?? 'Not started',
      state: stateOf(ptd?.status),
      href: ptd ? `/icofr/ptd/${ptd.id}` : '/icofr/ptd',
    })
  list.push({
    id: 'lha',
    label: 'LHA',
    full: 'Laporan Hasil Audit',
    value: lha?.status ?? 'Not started',
    state: stateOf(lha?.status),
    href: lha ? `/icofr/lha/${lha.id}` : '/icofr/lha',
  })
  const current = list.find((s) => s.state !== 'done')
  return list.map((s) => (s === current && s.state === 'todo' ? { ...s, state: 'current' as StageState } : s))
}

export type TestBucket = 'passed' | 'failed' | 'pending' | 'none'

export interface TestRow {
  ctl: string
  name: string
  bucket: TestBucket
  findings: string[]
  tod?: Kke
  toe?: Kke
}

function bucketOf(list: Kke[]): TestBucket {
  if (!list.length) return 'none'
  if (list.some((k) => k.status === 'Approved' && k.hasil === 'Tidak Efektif')) return 'failed'
  if (list.some((k) => k.kind === 'ToE' && k.status === 'Approved' && k.hasil === 'Efektif')) return 'passed'
  return 'pending'
}

export function controlTesting(d: Data, mapa?: Mapa) {
  const kkpa = kkpaOfMapa(d, mapa?.id)
  if (!kkpa) return null
  const kke = activeOnly(kkesOf(d, kkpa.id))
  const rows: TestRow[] = kkpa.controls.map((ctl) => {
    const mine = kke.filter((k) => k.ctl === ctl)
    return {
      ctl,
      name: d.controls.find((c) => c.id === ctl)?.name ?? ctl,
      bucket: bucketOf(mine),
      findings: d.kkpt.filter((f) => f.kkpa === kkpa.id && f.ctl === ctl).map((f) => f.id),
      tod: mine.find((k) => k.kind === 'ToD'),
      toe: mine.find((k) => k.kind === 'ToE'),
    }
  })
  const count = (b: TestBucket) => rows.filter((r) => r.bucket === b).length
  return { kkpa, rows, counts: { passed: count('passed'), failed: count('failed'), pending: count('pending'), none: count('none') } }
}

export function deficiencies(d: Data, mapa?: Mapa) {
  const rows = d.kkpt
    .filter((t) => !!mapa && t.mapa === mapa.id)
    .map((t) => {
      const kkpe = d.kkpe.find((k) => (k.kkpts ?? []).includes(t.id))
      return { id: t.id, nomor: t.nomor, name: t.name, status: t.status, remediasi: t.remediasi, level: kkpe ? deficiencyLevel(kkpe.kotak).level : null }
    })
  const open = rows.filter((r) => r.remediasi !== DONE_REMEDIATION)
  const count = (l: string | null) => open.filter((r) => r.level === l).length
  return { rows, open, levels: { MW: count('MW'), SD: count('SD'), CD: count('CD'), none: count(null) } }
}

export type CoverageDim = 'bp' | 'risk' | 'owner'

export function coverage(d: Data, dim: CoverageDim, mapa?: Mapa, tested?: Set<string>) {
  const inScope = mapa?.controls.filter((c) => c.scope === 'In Scope') ?? []
  const groups = new Map<string, { label: string; total: number; tested: number }>()
  for (const mc of inScope) {
    const ctl = d.controls.find((c) => c.id === mc.ctl)
    const key =
      dim === 'bp'
        ? (d.businessProcesses.find((b) => b.id === ctl?.bp)?.name ?? ctl?.bp ?? 'Unmapped')
        : dim === 'risk'
          ? (d.risks.find((r) => r.id === ctl?.risk)?.category ?? 'Unmapped')
          : (ctl?.owner ?? 'Unmapped')
    const g = groups.get(key) ?? { label: key, total: 0, tested: 0 }
    g.total++
    if (tested?.has(mc.ctl)) g.tested++
    groups.set(key, g)
  }
  const sorted = [...groups.values()].sort((a, b) => b.total - a.total)
  const top = sorted.slice(0, 6)
  const rest = sorted.slice(6)
  if (rest.length)
    top.push({
      label: `Other (${rest.length})`,
      total: rest.reduce((n, g) => n + g.total, 0),
      tested: rest.reduce((n, g) => n + g.tested, 0),
    })
  return { inScope: inScope.length, groups: top }
}

const monthKey = (at: string) => at.slice(0, 7)

export function findingTrend(d: Data, mapa?: Mapa) {
  const rows = d.kkpt.filter((t) => !!mapa && t.mapa === mapa.id)
  const opened = rows.map((t) => t.history?.[t.history.length - 1]?.at).filter((x): x is string => !!x)
  const closedAt = rows
    .filter((t) => t.remediasi === DONE_REMEDIATION)
    .map((t) => t.history?.[0]?.at)
    .filter((x): x is string => !!x)
  const months = [...new Set([...opened, ...closedAt].map(monthKey))].sort()
  if (months.length < 3) return { rows: rows.length, dated: opened.length, points: null }
  let open = 0
  const points = months.map((m) => {
    const n = opened.filter((x) => monthKey(x) === m).length
    const c = closedAt.filter((x) => monthKey(x) === m).length
    open += n - c
    const [y, mo] = m.split('-').map(Number)
    return { label: `${MONTHS_SHORT[mo - 1]} ${String(y).slice(2)}`, values: [n, c, open] }
  })
  return { rows: rows.length, dated: opened.length, points }
}

export function remediation(d: Data, mapa?: Mapa) {
  const kkpts = new Set(d.kkpt.filter((t) => !!mapa && t.mapa === mapa.id).map((t) => t.id))
  const recs = new Set(d.rekomendasi.filter((r) => kkpts.has(r.kkpt)).map((r) => r.id))
  const plans = d.ap.filter((a) => recs.has(a.rek)).sort((a, b) => (a.deadline < b.deadline ? -1 : 1))
  const daysTo = (date: string) => Math.round((new Date(date).getTime() - new Date(PROTOTYPE_DATE).getTime()) / 864e5)
  const rows = plans.map((a) => {
    const done = a.remediasi === DONE_REMEDIATION
    const days = a.deadline ? daysTo(a.deadline) : null
    const kind = done ? 'done' : days != null && days < 0 ? 'overdue' : a.remediasi === 'Sedang Dalam Tahap Remediasi' ? 'progress' : 'notStarted'
    return { ap: a, days, kind: kind as 'done' | 'overdue' | 'progress' | 'notStarted' }
  })
  const count = (k: string) => rows.filter((r) => r.kind === k).length
  return {
    rows,
    total: rows.length,
    done: count('done'),
    progress: count('progress'),
    overdue: count('overdue'),
    notStarted: count('notStarted'),
    upcoming: rows.filter((r) => r.kind !== 'done' && r.days != null && r.days >= 0 && r.days <= 30).length,
  }
}
