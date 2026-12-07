import { toast } from '../../../../components/ui/Toast'
import { pushHistory, type WfRecord } from '../../../../lib/workflow'
import { store, type Data } from '../../data'
import type { HistoryEntry } from '../../../../lib/types'
import type { Control, KkpaKkeToeDecision, KkpaSettings, Kkpt } from '../../data/types'
import { emptyPopulation, sampleSize, stepState } from '../../lookups'

export const RESULTS = ['Efektif', 'Non-efektif']

export const TECHNIQUES = [
  'Inquiry',
  'Observasi',
  'Inspeksi',
  'Reperformance',
  'Vouching',
  'Tracing',
  'Rekonsiliasi',
  'Konfirmasi Independen',
  'Analytical Procedures',
  'Scanning',
  'Recalculate',
]

export const SAMPLING_TECHNIQUES = [
  'Random',
  'Monetary unit',
  'Stratified',
  'Attribute',
  'Variable',
  'Judgment',
  'Discovery',
  'Targeted testing',
  'Accept-reject testing',
]

export type Conclusion = 'Efektif' | 'Non-efektif' | undefined
export type SheetKind = 'tod' | 'toe'

export interface Attr {
  id: string
  desc: string
  inScope: boolean
  added?: boolean
  outReason?: string
}

export interface SampleRow {
  id: string
  ref: string
  results: Record<string, string | undefined>
}

export interface Sheet {
  population: number
  periodStart: string
  periodEnd: string
  popDesc: string
  technique: string
  rows: SampleRow[]
  unit?: string
  sampling?: string
  adj?: number
  adjReason?: string
  compensating?: string
  compDesc?: string
  explanation?: string
}

export interface Kke {
  ctl: string
  level: string
  attrs: Attr[]
  tod: Sheet
  toe: Sheet[]
  toeDecision?: KkpaKkeToeDecision
  kkpt?: { tod?: string; toe?: string }
}

export interface KkpaRecord extends WfRecord {
  id: string
  nomor: string
  name: string
  mapa: string
  bp: string
  auditor: string
  kta: string
  byKta: boolean
  controls: string[]
  kkes: Kke[]
  status: string
  step: number
  history: HistoryEntry[]
}

export type ControlRef = Partial<Control> & { id: string }

export const kkpaRecords = (d: Data) => d.kkpa as unknown as KkpaRecord[]

export const controlRef = (controls: Control[], id: string): ControlRef => controls.find((c) => c.id === id) ?? { id }

export const asList = <T>(value: T[] | unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])

export function addAttribute(attrs: Attr[], desc: string): Attr[] {
  if (!desc.trim()) throw Error('An attribute needs a description.')
  return [...attrs, { id: `A${attrs.length + 1}`, desc: desc.trim(), added: true, inScope: true }]
}

export function setAttributeOutOfScope(attrs: Attr[], id: string, reason: string): Attr[] {
  if (!reason.trim()) throw Error('Out of scope needs a reason.')
  return attrs.map((a) => (a.id === id ? { ...a, inScope: false, outReason: reason.trim() } : a))
}

export const emptySheet = (unit: string): Sheet => ({ ...emptyPopulation(), rows: [], unit })

function baseSampleSize(ctl: ControlRef, level: string, population: number, kind: SheetKind, settings: KkpaSettings) {
  const size = kind === 'tod' && settings.todModel === 'SOP' ? 1 : sampleSize(ctl as Control, level)
  return Math.max(0, Math.min(size, population))
}

export function sheetSampleSize(sheet: Sheet, ctl: ControlRef, level: string, kind: SheetKind, settings: KkpaSettings) {
  if (sheet.adj !== undefined && sheet.adj !== null) {
    if (!sheet.adjReason?.trim()) throw Error('An adjusted sample size needs a reason.')
    return sheet.adj
  }
  return baseSampleSize(ctl, level, sheet.population, kind, settings)
}

export function pickSamples(sheet: Sheet, count: number): Sheet {
  const rows = Array.from({ length: count }, (_, n) => sheet.rows[n] ?? { id: `S${n + 1}`, ref: `Sampel ${n + 1}`, results: {} })
  return { ...sheet, rows }
}

export function recordResult(sheet: Sheet, rowId: string, attrId: string, result: string): Sheet {
  if (result && !RESULTS.includes(result)) throw Error(`Unknown result ${result}.`)
  return { ...sheet, rows: sheet.rows.map((r) => (r.id === rowId ? { ...r, results: { ...r.results, [attrId]: result } } : r)) }
}

export function sheetConclusion(sheet: Sheet, attrs: Attr[]): Conclusion {
  const scoped = attrs.filter((a) => a.inScope).map((a) => a.id)
  if (!sheet.rows.length || !scoped.length) return
  const results = sheet.rows.flatMap((r) => scoped.map((id) => r.results[id]))
  return results.includes('Non-efektif') ? 'Non-efektif' : results.every((r) => r === 'Efektif') ? 'Efektif' : undefined
}

export function toeConclusion(sheets: Sheet[], attrs: Attr[]): Conclusion {
  if (!sheets.length) return
  const all = sheets.map((s) => sheetConclusion(s, attrs))
  return all.includes('Non-efektif') ? 'Non-efektif' : all.every((c) => c === 'Efektif') ? 'Efektif' : undefined
}

export function toeNeeded(kke: Kke, ctl: ControlRef, settings: KkpaSettings) {
  return settings.toeGate === 'SOP' ? ctl.key === 'Ya' && sheetConclusion(kke.tod, kke.attrs) === 'Efektif' : kke.toeDecision?.needed
}

export function kkpaErrors(kkpa: Pick<KkpaRecord, 'kkes'>, controls: Control[], settings: KkpaSettings) {
  if (!kkpa.kkes.length) return ['The KKPA has no control.']
  return kkpa.kkes.flatMap((kke) => {
    const ctl = controlRef(controls, kke.ctl)
    const errors: string[] = []
    const tod = sheetConclusion(kke.tod, kke.attrs)
    if (!tod) errors.push(`${kke.ctl}: test of design has no conclusion yet.`)
    if (tod === 'Non-efektif' && !kke.kkpt?.tod) errors.push(`${kke.ctl}: the ineffective TOD needs a KKPT.`)
    const needed = toeNeeded(kke, ctl, settings)
    if (needed === undefined) errors.push(`${kke.ctl}: decide whether TOE is needed, with a note on the inherent risk.`)
    if (needed) {
      if (!kke.toe.length) {
        errors.push(`${kke.ctl}: pick at least one TOE location.`)
      } else {
        const toe = toeConclusion(kke.toe, kke.attrs)
        if (!toe) errors.push(`${kke.ctl}: test of operating effectiveness has no conclusion yet.`)
        if (toe === 'Non-efektif' && !kke.kkpt?.toe) errors.push(`${kke.ctl}: the ineffective TOE needs a KKPT.`)
      }
    }
    return errors
  })
}

export function kkpaCounts(kkpa: Pick<KkpaRecord, 'kkes'>) {
  const tod = kkpa.kkes.map((k) => sheetConclusion(k.tod, k.attrs))
  const toe = kkpa.kkes.map((k) => toeConclusion(k.toe, k.attrs))
  return {
    total: kkpa.kkes.length,
    todOk: tod.filter((c) => c === 'Efektif').length,
    todBad: tod.filter((c) => c === 'Non-efektif').length,
    toeOk: toe.filter((c) => c === 'Efektif').length,
    toeBad: toe.filter((c) => c === 'Non-efektif').length,
  }
}

export function kkeStatus(kke: Kke, kkpaStatus: string) {
  if (kkpaStatus === 'Approved') return 'Approved'
  return [kke.tod, ...kke.toe].some((s) => s.rows.some((r) => Object.values(r.results).some(Boolean))) ? 'In Progress' : 'New'
}

export function kkeStepState(kke: Kke, ctl: ControlRef, settings: KkpaSettings) {
  const errors = kkpaErrors({ kkes: [kke] }, [ctl as Control], settings)
  return stepState(!errors.length, errors.some((e) => e.includes('needs a KKPT')))
}

export function sheetCounts(sheets: Sheet[]) {
  const tested = (r: SampleRow) => Object.values(r.results).some(Boolean)
  const failed = (r: SampleRow) => Object.values(r.results).includes('Non-efektif')
  return {
    population: sheets.reduce((sum, s) => sum + s.population, 0),
    tested: sheets.reduce((sum, s) => sum + s.rows.filter(tested).length, 0),
    failed: sheets.reduce((sum, s) => sum + s.rows.filter(failed).length, 0),
  }
}

export function blankFinding(base: Pick<Kkpt, 'id' | 'nomor' | 'kkpa' | 'mapa' | 'ctl' | 'source' | 'year' | 'auditor' | 'kta' | 'byKta' | 'owner' | 'counts'>): Kkpt {
  return {
    ...base,
    name: '',
    fraudType: 'Non-Fraud',
    fraudAnalysis: '',
    condition: '',
    criteria: '',
    cause: ['', '', ''],
    causeNarrative: '',
    impact: { types: {}, note: '' },
    likelihoodNote: '',
    recs: [],
    status: 'New',
    step: -1,
    history: [],
  }
}

export function updateKke(
  kkpaId: string,
  ctl: string,
  action: string,
  change: (kke: Kke, d: Data, kkpa: KkpaRecord) => Kke,
  note = '',
) {
  let error: string | undefined
  store.update((d) => {
    const kkpa = kkpaRecords(d).find((k) => k.id === kkpaId)
    const index = kkpa?.kkes.findIndex((k) => k.ctl === ctl) ?? -1
    if (!kkpa || index < 0) return
    try {
      kkpa.kkes[index] = change(kkpa.kkes[index], d, kkpa)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      return
    }
    pushHistory(d, kkpa, action, note ? `${ctl}: ${note}` : ctl)
  })
  return error
}

export const reportError = (error?: string) => error && toast({ tone: 'err', message: error })
