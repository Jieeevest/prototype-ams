import type { StepMark } from '../../components/ui/Steps'
import type { Data } from './data'
import type { Control, Kkpt, KkptImpact, KkptRec, KkptRecActionPlan, MapaEntrance, MapaObject, Risk } from './data/types'

export const today = () => new Date().toISOString().slice(0, 10)

export const RISK_LEVELS = ['Rendah', 'Sedang', 'Tinggi']

export const SAMPLES_BY_FREQUENCY: Record<string, number[]> = {
  Tahunan: [1, 1, 1],
  Triwulanan: [2, 3, 3],
  Bulanan: [2, 4, 5],
  Mingguan: [5, 10, 15],
  Harian: [15, 28, 40],
  'Beberapa kali per hari': [30, 45, 60],
  'Ad hoc': [15, 28, 40],
}

export const MANNING = { fteHours: 1200, planningDays: 10, hoursPerDay: 8 }

export function riskLevelOf(residual?: unknown) {
  const text = String(residual ?? '')
  return /Tinggi/.test(text) ? 'Tinggi' : /Ringan/.test(text) ? 'Rendah' : 'Sedang'
}

export function sampleSize(ctl: Pick<Control, 'nature' | 'freq'>, level: string) {
  return ctl.nature === 'Otomatis' ? 1 : (SAMPLES_BY_FREQUENCY[String(ctl.freq)] ?? SAMPLES_BY_FREQUENCY.Harian)[RISK_LEVELS.indexOf(level)]
}

export function controlLevels(scope: string[], risks: Array<Pick<Risk, 'bps' | 'assets' | 'controls' | 'residualRisk'>>) {
  const levels = new Map<string, string>()
  const list = (value: unknown) => (Array.isArray(value) ? (value as string[]) : [])
  for (const risk of risks) {
    if (![...list(risk.bps), ...list(risk.assets)].some((id) => scope.includes(id))) continue
    const level = riskLevelOf(risk.residualRisk)
    for (const ctl of list(risk.controls)) {
      const known = levels.get(ctl)
      if (!known || RISK_LEVELS.indexOf(level) > RISK_LEVELS.indexOf(known)) levels.set(ctl, level)
    }
  }
  return [...levels].map(([id, level]) => ({ id, level }))
}

const round1 = (value: number) => Math.round(value * 10) / 10

export function manningTotals(rows: Array<{ samples: number; minutes: number }>, planningDays: number) {
  const samples = rows.reduce((sum, r) => sum + r.samples, 0)
  const hours = round1(rows.reduce((sum, r) => sum + r.samples * r.minutes, 0) / 60)
  const mandays = round1(hours / MANNING.hoursPerDay)
  const totalMandays = round1(mandays + planningDays)
  return { controls: rows.length, samples, hours, mandays, totalMandays, manhours: round1(totalMandays * MANNING.hoursPerDay) }
}

export const stepState = (done?: unknown, warn = false): StepMark | undefined => (warn ? 'warn' : done ? 'done' : undefined)

export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

export const doneShare = (states: Record<string, StepMark | undefined>, skip: string[] = []) => {
  const keys = Object.keys(states).filter((k) => !skip.includes(k))
  return percent(keys.filter((k) => states[k] === 'done').length, keys.length)
}

export const emptyPopulation = () => ({
  population: 0,
  periodStart: '',
  periodEnd: '',
  popDesc: '',
  technique: '',
  rows: [] as Array<Record<string, unknown>>,
})

export function repeatOf(k: Pick<Kkpt, 'year' | 'ctl' | 'owner'>, all: Kkpt[]) {
  const prior = all.find((x) => x.status === 'Approved' && x.year < k.year && x.ctl === k.ctl && x.owner === k.owner)
  return prior ? { ya: true, ref: prior.nomor } : { ya: false }
}

export function likelihoodScore(k: Pick<Kkpt, 'source' | 'likelihoodScore' | 'counts'>) {
  if (k.source === 'TOD') return k.likelihoodScore
  if (!k.counts.tested) return undefined
  const failed = (k.counts.failed / k.counts.tested) * 100
  return failed <= 10 ? 1 : failed <= 25 ? 2 : failed <= 50 ? 3 : failed <= 75 ? 4 : 5
}

export function financialImpact(loss?: number, revenue?: number) {
  if (!loss || !revenue || loss <= 0 || revenue <= 0) return undefined
  const share = (loss / revenue) * 100
  return share <= 0.1 ? 1 : share <= 0.5 ? 2 : share <= 1 ? 3 : share <= 5 ? 4 : 5
}

export function impactScore(impact: KkptImpact) {
  const fin = financialImpact(impact.loss, impact.revenue)
  const others = Object.entries(impact.types ?? {})
    .filter(([type, score]) => type !== 'Keuangan' && score > 0)
    .map(([, score]) => score)
  const nonFin = others.length ? Math.max(...others) : undefined
  const scores = [fin, nonFin].filter((x): x is number => x !== undefined)
  return { fin, nonFin, score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : undefined }
}

export function findingCategory(impact?: number, likelihood?: number) {
  if (impact === undefined || likelihood === undefined) return undefined
  const mean = (impact + likelihood) / 2
  return mean >= 4 ? 'Major' : mean >= 2.5 ? 'Moderate' : 'Minor'
}

export const MONITOR_WINDOW_DAYS = 30

export function monitoringStatus(ap: Pick<KkptRecActionPlan, 'status' | 'end'>, today: string) {
  return ap.status === 'Dalam Pemantauan' && ap.end < today ? 'Tidak Memadai' : ap.status
}

export function evaluateActionPlan(ap: KkptRecActionPlan, conclusion: string, today: string): KkptRecActionPlan {
  return conclusion === 'Memadai' ? { ...ap, status: 'Memadai' } : { ...ap, status: ap.end < today ? 'Tidak Memadai' : 'Dalam Pemantauan' }
}

export function renegotiateActionPlan(ap: KkptRecActionPlan, agreed: { newDesc: string; newEnd: string }): KkptRecActionPlan {
  return {
    ...ap,
    desc: agreed.newDesc.trim() || ap.desc,
    end: agreed.newEnd || ap.end,
    status: ap.status === 'Memadai' ? ap.status : 'Dalam Pemantauan',
  }
}

export function recStatus(plans: KkptRecActionPlan[], today: string) {
  const statuses = plans.map((ap) => monitoringStatus(ap, today))
  return statuses.length && statuses.every((s) => s === 'Memadai') ? 'Memadai' : statuses.includes('Memadai') ? 'Partially Closed' : 'Open'
}

export const recsClosed = (recs: KkptRec[], today: string) =>
  recs.length > 0 && recs.every((r) => recStatus(r.actionPlans, today) === 'Memadai')

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10)

export interface PlanRow {
  k: Kkpt
  r: KkptRec
  ap: KkptRecActionPlan
}

export const dueSoon = (rows: PlanRow[], today: string) =>
  rows.filter((x) => x.ap.status !== 'Memadai' && x.ap.end <= addDays(today, MONITOR_WINDOW_DAYS))

export function setOutOfScope(objects: MapaObject[], id: string, reason: string, assetsOf: Record<string, string[]>) {
  if (!reason.trim()) throw Error('Out of scope needs a reason.')
  const target = objects.find((o) => o.id === id)
  if (!target) return objects
  const linked = target.kind === 'bp' ? (assetsOf[target.ref] ?? []) : []
  return objects.map((o) =>
    o.id === id
      ? { ...o, inScope: false, outReason: reason.trim() }
      : o.sheet === target.sheet && o.kind === 'it' && o.inScope && (linked.includes(o.ref) || (o.via && linked.includes(o.via)))
        ? { ...o, inScope: false, outReason: `${reason.trim()} (ikut ${target.ref})` }
        : o,
  )
}

export const canApproveMinutes = (meeting: Pick<MapaEntrance, 'notulenBy' | 'approvedBy'>, user: string) =>
  !!meeting.notulenBy && meeting.notulenBy === user && !meeting.approvedBy

export function approveMinutes<M extends MapaEntrance>(meeting: M, notulen: string, approvedBy: string, at: string): M {
  if (!meeting.attendees.length) throw Error('Check in at least one attendee first.')
  if (!notulen.trim()) throw Error('Write the minutes.')
  if (!approvedBy.trim()) throw Error('Name the Auditee head who approved the berita acara.')
  return { ...meeting, notulen: notulen.trim(), approvedBy: approvedBy.trim(), approvedAt: at }
}

export interface Module {
  slug: string
  label: string
  full?: string
  meaning: string
  icon: string
  stage: string
  brd: string[]
  step: number
  built: boolean
}

export const MODULES: Module[] = [
  {
    slug: 'au',
    label: 'Audit Universe',
    meaning: 'Processes and IT assets',
    icon: 'nv-universe',
    stage: 'Planning',
    brd: ['01 Proses Audit Universe'],
    step: 4,
    built: true,
  },
  {
    slug: 'pat',
    label: 'PAT',
    full: 'Perencanaan Audit Tahunan',
    meaning: 'Annual plan',
    icon: 'nv-plan',
    stage: 'Planning',
    brd: ['02 Proses PAT'],
    step: 5,
    built: true,
  },
  {
    slug: 'mapa',
    label: 'MAPA',
    full: 'Memorandum Analisis Perencanaan Audit',
    meaning: 'Planning memo',
    icon: 'nv-memo',
    stage: 'Fieldwork',
    brd: ['03 Proses MAPA'],
    step: 6,
    built: true,
  },
  {
    slug: 'kkpa',
    label: 'KKPA',
    full: 'Kertas Kerja Pelaksanaan Audit',
    meaning: 'Control testing',
    icon: 'nv-test',
    stage: 'Fieldwork',
    brd: ['04 Proses KKPA'],
    step: 6,
    built: true,
  },
  {
    slug: 'kkpt',
    label: 'KKPT',
    full: 'Kertas Kerja Pengembangan Temuan',
    meaning: 'Finding papers',
    icon: 'nv-finding',
    stage: 'Fieldwork',
    brd: ['05 Proses KKPT'],
    step: 7,
    built: true,
  },
  {
    slug: 'lha',
    label: 'LHA',
    full: 'Laporan Hasil Audit',
    meaning: 'Audit report',
    icon: 'nv-report',
    stage: 'Fieldwork',
    brd: ['06 Proses LHA'],
    step: 7,
    built: true,
  },
  {
    slug: 'rpm',
    label: 'RPM',
    full: 'Realisasi Perbaikan Manajemen',
    meaning: 'Action plans',
    icon: 'nv-action',
    stage: 'Follow-up',
    brd: ['07 Proses RPM'],
    step: 7,
    built: true,
  },
  {
    slug: 'ref',
    label: 'Master Data',
    meaning: 'Risks, controls, assets',
    icon: 'nv-data',
    stage: 'Library and reference',
    brd: [
      '08 MD Risiko',
      '09 MD Kontrol',
      '10 MD Business Process',
      '11 MD User',
      '12 MD IT Asset',
      '13 MD Regulasi',
      '14 MD Kebijakan Perusahaan',
      '15 MD Homogenitas IT Asset',
      '16 MD Unit Kerja',
      '17 MD Divisi Kantor Cabang',
    ],
    step: 3,
    built: true,
  },
]

export type RatedKkpt = Kkpt & { category?: string; repeat?: boolean }

export function findingSummary(kkpts: RatedKkpt[]) {
  const approved = kkpts.filter((k) => k.status === 'Approved')
  const deadlines = approved
    .flatMap((k) => k.recs.flatMap((r) => r.actionPlans.map((ap) => ap.end)))
    .filter(Boolean)
    .sort()
  const count = (category: string) => approved.filter((k) => k.category === category).length
  return {
    major: count('Major'),
    moderate: count('Moderate'),
    minor: count('Minor'),
    repeat: approved.filter((k) => k.repeat).length,
    rpmDeadline: deadlines[deadlines.length - 1],
  }
}

export const rated = (d: Data, k: Kkpt): RatedKkpt => ({
  ...k,
  category: findingCategory(impactScore(k.impact).score, likelihoodScore(k)),
  repeat: repeatOf(k, d.kkpt).ya,
})

export const actionPlanRows = (d: Data): PlanRow[] =>
  d.kkpt
    .filter((k) => k.status === 'Approved' || k.status === 'Closed')
    .flatMap((k) => k.recs.flatMap((r) => r.actionPlans.map((ap) => ({ k, r, ap }))))
