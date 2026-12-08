import { pushHistory } from '../../../../lib/workflow'
import { store } from '../../data'
import type { Kkpt, KkptRec, KkptRecActionPlan } from '../../data/types'
import { impactScore, likelihoodScore, stepState } from '../../lookups'

export const LEVELS = ['Sangat Rendah', 'Rendah', 'Sedang', 'Tinggi', 'Sangat Tinggi']

export const IMPACT_TYPES = [
  'Keuangan',
  'Kepatuhan',
  'Hukum',
  'Reputasi',
  'Kinerja Unit Kerja',
  'Teknologi Informasi',
  'Kesehatan & Keselamatan Kerja',
]

export const CAUSES: Record<string, Record<string, string[]>> = {
  Manusia: {
    'Kompetensi kurang': ['Pelatihan belum diberikan', 'Rotasi tanpa serah terima'],
    Kelalaian: ['Beban kerja tinggi', 'Tidak ada reviu atasan'],
  },
  Proses: {
    'Prosedur tidak dijalankan': ['Pengecualian tanpa persetujuan', 'Pemantauan tidak berjalan'],
    'Prosedur belum ada': ['Kebijakan belum diturunkan', 'Prosedur kedaluwarsa'],
  },
  Sistem: {
    'Kontrol sistem belum ada': ['Konfigurasi tidak membatasi', 'Fitur belum dikembangkan'],
    'Kegagalan sistem': ['Gangguan antarmuka', 'Data tidak sinkron'],
  },
}

export const SCORE_OPTIONS = LEVELS.map((level, i): [string, string] => [String(i + 1), `${i + 1} (${level})`])

export const scoreText = (score?: number) => (score ? `${score} (${LEVELS[score - 1]})` : '-')

export interface ActionPlanInput {
  title: string
  desc: string
  output: string
  start: string
  end: string
}

export function addActionPlan(rec: KkptRec, input: ActionPlanInput): KkptRec {
  if (!input.title.trim()) throw Error('An action plan needs a title.')
  if (!input.start || !input.end) throw Error('Set the start and end dates.')
  if (input.end < input.start) throw Error('The end date is before the start date.')
  const n = rec.actionPlans.length + 1
  const plan: KkptRecActionPlan = {
    ...input,
    title: input.title.trim(),
    id: `A${n}`,
    nomor: `${rec.nomor}/A${n}`,
    status: 'Dalam Pemantauan',
  }
  return { ...rec, actionPlans: [...rec.actionPlans, plan] }
}

export function planSpan(rec: KkptRec): { start?: string; end?: string } {
  return rec.actionPlans.length
    ? { start: rec.actionPlans.map((p) => p.start).sort()[0], end: rec.actionPlans.map((p) => p.end).sort().reverse()[0] }
    : {}
}

export function findingErrors(k: Kkpt) {
  const errors: string[] = []
  if (!k.name.trim()) errors.push('Write the finding title.')
  if (k.fraudType === 'Fraud' && !k.fraudAnalysis.trim()) errors.push('A Fraud finding needs a fraud analysis.')
  if (!k.condition.trim()) errors.push('Write the condition.')
  if (!k.criteria.trim()) errors.push('Write the criteria.')
  if (!k.cause[0]) errors.push('Pick the root cause.')
  if (impactScore(k.impact).score === undefined) errors.push('Score at least one impact type.')
  if (likelihoodScore(k) === undefined) errors.push('The likelihood has no score.')
  if (!k.recs.length) errors.push('Add at least one recommendation.')
  for (const rec of k.recs) {
    if (!rec.actionPlans.length) errors.push(`${rec.id}: add at least one action plan.`)
    if (!(rec.maker && rec.checker && rec.signer)) errors.push(`${rec.id}: the KTA sets the Maker, Checker and Signer Auditor.`)
  }
  return errors
}

export function findingSteps(k: Kkpt) {
  return {
    info: stepState(!!k.name.trim() && (k.fraudType !== 'Fraud' || !!k.fraudAnalysis.trim())),
    ana: stepState(!!(k.condition.trim() && k.criteria.trim() && k.cause[0])),
    score: stepState(impactScore(k.impact).score !== undefined && likelihoodScore(k) !== undefined),
    rec: stepState(k.recs.length > 0 && k.recs.every((r) => r.actionPlans.length && r.maker && r.checker && r.signer)),
  }
}

export function updateFinding(id: string, action: string, change: (k: Kkpt) => void, note = '') {
  let error: string | undefined
  store.update((d) => {
    const k = d.kkpt.find((x) => x.id === id)
    if (!k) return
    try {
      change(k)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      return
    }
    pushHistory(d, k, action, note)
  })
  return error
}
