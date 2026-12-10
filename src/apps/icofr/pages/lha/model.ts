import { dcpReportOf } from '../../kke'
import { kkpeLevel, type DeficiencyLevel } from '../../ptd'
import type { Data } from '../../data'
import type { Ap, Kkpa, Kke, Kkpe, Kkpt, Lha, Mapa } from '../../data/types'

export type LhaTipe = 'Interim' | 'Year-End' | 'DCP'
export type Distribusi = NonNullable<Lha['distribusi']>[number]
export type Rating = { rating: number; label: string; weight: number; max: number }

export const lhaTitle = (tipe: string) => (tipe === 'DCP' ? 'LHA DCP' : `LHA Non-DCP ${tipe}`)

export const ratingClasses: Rating[] = [
  { max: 1, rating: 1, label: 'Sangat Efektif', weight: 0.2 },
  { max: 1.8, rating: 2, label: 'Efektif', weight: 0.4 },
  { max: 3.2499, rating: 3, label: 'Cukup Efektif', weight: 0.6 },
  { max: 4, rating: 4, label: 'Kurang Efektif', weight: 0.8 },
  { max: 5, rating: 5, label: 'Tidak Efektif', weight: 1 },
]

const RISK_WEIGHT: Record<string, number> = { Low: 0.33, Moderate: 0.67, High: 1 }
const WEIGHT = { eff: 0.7, risk: 0.3 }
const KUANTDEF: Record<string, number> = { CD: 3, SD: 4, MW: 5 }
const REMEDIASI: Record<string, number> = { Completed: 0, Done: 2, 'On Progress': 3, 'Not Started': 4, 'N/A': 0 }
const RAO_BANDS = [0, 2, 5, 9]
const LEVEL_RANK: Record<string, number> = { CD: 1, SD: 2, MW: 3 }
const DAMPAK_LEVELS = ['Sangat Rendah', 'Rendah', 'Sedang', 'Tinggi', 'Sangat Tinggi']

export const RAO_COLUMNS = ['People', 'Process', 'System', 'External']
export const CAUSE_GROUPS = ['People', 'Process', 'System']
export const systemGroup = (kategori: string) => (kategori === 'Technology' ? 'System' : kategori)

export const ratingOf = (score: number) => {
  const rounded = Math.round(score * 100) / 100
  return ratingClasses.find((c) => rounded <= c.max) ?? ratingClasses[ratingClasses.length - 1]
}

export function likelihoodOf(failed: number, sampled: number) {
  if (!sampled || failed <= 0) return 0
  const share = failed / sampled
  return share <= 0.1 ? 1 : share <= 0.25 ? 2 : share <= 0.5 ? 3 : share <= 0.8 ? 4 : 5
}

const riskBand = (impact: number, likelihood: number) => {
  const avg = (impact + likelihood) / 2
  return avg >= 4 ? 'High' : avg >= 3 ? 'Moderate' : 'Low'
}

type Score = { likelihood: number; impact: number }
const scoreOf = (s: Score) => (s.likelihood + s.impact) / 2

export interface SopInput {
  ctl: string
  tod?: Score
  toe?: Score
  risk: string
}

export function sopRating(inputs: SopInput[]) {
  const rows = inputs
    .filter((r) => r.tod || r.toe)
    .map((r) => {
      const b = r.tod ? scoreOf(r.tod) : undefined
      const c = r.toe ? scoreOf(r.toe) : undefined
      const parts = [b, c].filter((x): x is number => x !== undefined)
      const d = parts.reduce((s, x) => s + x, 0) / parts.length
      const e = ratingOf(d)
      const f = e.weight
      const h = RISK_WEIGHT[r.risk]
      return { ...r, b, c, d, e, f, h, j: d * (f * WEIGHT.eff + h * WEIGHT.risk) }
    })
  const denom = rows.reduce((s, r) => s + r.f * WEIGHT.eff + r.h * WEIGHT.risk, 0)
  if (!rows.length || !denom) return { rows, k: null as number | null, cls: null as Rating | null }
  const k = rows.reduce((s, r) => s + r.j, 0) / denom
  return { rows, k: k as number | null, cls: ratingOf(k) as Rating | null }
}

export interface WpInput {
  ctl: string
  tod?: string
  toe?: string
  failed: number
  sampled: number
  level?: DeficiencyLevel | string
  lini2?: string
}

export function wpRating(inputs: WpInput[]) {
  const rows = inputs
    .filter((r) => r.tod || r.toe)
    .map((r) => {
      const likelihood = likelihoodOf(r.failed, r.sampled)
      const designFailed = r.tod && r.tod !== 'Efektif'
      const todImpact = r.tod === 'Tidak Efektif' ? 5 : r.tod === 'Tidak Dapat Disimpulkan' ? 3 : 0
      const toeImpact = r.toe === 'Tidak Efektif' ? 3 : r.toe === 'Tidak Dapat Disimpulkan' ? 2 : 0
      const testing = designFailed ? (todImpact + likelihood) / 2 : ((toeImpact + likelihood) / 2) * 0.5
      const combined = r.level
        ? WEIGHT.eff * KUANTDEF[r.level] + WEIGHT.risk * (REMEDIASI[r.lini2 ?? 'Not Started'] ?? 4)
        : 0
      return { ...r, testing, combined, final: Math.max(testing, combined) }
    })
  if (!rows.length) return { rows, score: null as number | null, cls: null as Rating | null }
  const score = rows.reduce((s, r) => s + r.final, 0) / rows.length
  return { rows, score: score as number | null, cls: ratingOf(score) as Rating | null }
}

export function raoRating(counts: number[]) {
  const total = counts.reduce((s, c) => s + Math.max(0, c || 0), 0)
  const rating = RAO_BANDS.filter((b) => total > b).length + 1
  return { total, rating, cls: ratingClasses[rating - 1] }
}

export const highestLevel = (levels: Array<string | undefined | null>) =>
  levels.filter((l): l is string => !!l).sort((a, b) => LEVEL_RANK[b] - LEVEL_RANK[a])[0] as DeficiencyLevel | undefined

export function distribusiFor(tipe: string, level: string | undefined, tujuan: string[]): Distribusi[] {
  const external = {
    name: 'Praktisi Eksternal (Auditor Eksternal)',
    peran: 'Informasi',
    isi: 'LHA lengkap dan dokumen pendukung, bila melakukan asurans ICOFR',
  }
  const list = (items: Array<Omit<Distribusi, 'on'>>) => items.map((i) => ({ ...i, on: true }))
  if (tipe === 'DCP')
    return list([
      { name: 'Head of Group Penanggung Jawab Draf', peran: 'Tujuan', isi: 'LHA DCP lengkap' },
      { name: 'Dewan Komisaris', peran: 'Tindasan', isi: 'LHA DCP lengkap' },
      { name: 'Komite Audit', peran: 'Tindasan', isi: 'LHA DCP lengkap' },
      { name: 'Direksi Terkait', peran: 'Tindasan', isi: 'LHA DCP lengkap' },
      external,
    ])
  const out: Array<Omit<Distribusi, 'on'>> = tujuan.map((name) => ({ name, peran: 'Tujuan', isi: 'LHA lengkap' }))
  out.push(
    { name: 'Direktur Bidang / Direktur Pembina', peran: 'Tindasan', isi: 'Ringkasan eksekutif' },
    { name: 'Kepala SKAI', peran: 'Tindasan', isi: 'Ringkasan eksekutif dengan LHA lengkap' },
  )
  if (tipe === 'Year-End' && level) {
    out.push({ name: 'Direktur Utama dan Direksi Terkait', peran: 'Tindasan', isi: 'LHA lengkap' })
    out.push({ name: 'Asesmen Manajemen (Lini Pertama)', peran: 'Tindasan', isi: 'LHA lengkap' })
    if (level !== 'CD') {
      out.push({ name: 'Dewan Komisaris', peran: 'Tindasan', isi: 'LHA lengkap' })
      out.push({ name: 'Komite Audit', peran: 'Tindasan', isi: 'LHA lengkap' })
    }
  }
  out.push(external)
  return list(out)
}

export function auditeeUnits(d: Data, mapaId: string) {
  const mapa = d.mapa.find((m) => m.id === mapaId)
  return [
    ...new Set(
      (mapa?.controls ?? []).map((c) => d.controls.find((x) => x.id === c.ctl)?.owner).filter((o): o is string => !!o),
    ),
  ]
}

export function kkpesOfMapa(d: Data, mapaId: string): Kkpe[] {
  const ptds = d.ptd.filter((p) => p.mapa === mapaId).map((p) => p.id)
  return d.kkpe.filter((k) => ptds.includes(k.ptd))
}

export function kkpasOf(d: Data, l: Lha): Kkpa[] {
  return d.kkpa.filter(
    (k) =>
      k.mapa === l.mapa &&
      (l.tipe === 'DCP'
        ? k.tipePengujian === 'DCP'
        : k.tipePengujian !== 'DCP' && (l.tipe !== 'Interim' || /Interim/.test(String(k.periode ?? '')))),
  )
}

export function findingsOf(d: Data, l: Lha, tipeDefisiensi?: string): Kkpt[] {
  const ids = kkpasOf(d, l).map((k) => k.id)
  return d.kkpt.filter((k) => ids.includes(k.kkpa) && (!tipeDefisiensi || k.tipeDefisiensi === tipeDefisiensi))
}

export function actionPlansOf(d: Data, kkptId: string): Ap[] {
  const reks = d.rekomendasi.filter((r) => r.kkpt === kkptId && r.status !== 'Canceled').map((r) => r.id)
  return d.ap.filter((a) => reks.includes(a.rek) && a.status !== 'Canceled')
}

export function levelCounts(d: Data, mapaId: string) {
  const counts = { CD: 0, SD: 0, MW: 0 }
  for (const k of kkpesOfMapa(d, mapaId)) {
    const level = kkpeLevel(k)
    if (level) counts[level] += k.kkpts.length
  }
  return counts
}

export function approvedKke(d: Data, mapaId: string, ctl: string, kind: string): Kke | undefined {
  const kkpas = d.kkpa.filter((k) => k.mapa === mapaId).map((k) => k.id)
  return d.kke.find((k) => k.ctl === ctl && k.kind === kind && kkpas.includes(k.kkpa) && k.status === 'Approved')
}

export function testedControls(d: Data, mapaId: string) {
  const mapa = d.mapa.find((m) => m.id === mapaId)
  return (mapa?.controls ?? []).map((c) => {
    const ctl = d.controls.find((x) => x.id === c.ctl)
    const risk = d.risks.find((r) => r.id === ctl?.risk)
    return {
      ctl: c.ctl,
      unit: ctl?.owner ?? '-',
      tod: approvedKke(d, mapaId, c.ctl, 'ToD')?.hasil,
      toe: approvedKke(d, mapaId, c.ctl, 'ToE')?.hasil,
      kkpts: d.kkpt.filter((k) => k.mapa === mapaId && k.ctl === c.ctl),
      risk: risk ? riskBand(risk.impact ?? 0, risk.likelihood ?? 0) : 'Moderate',
    }
  })
}

export type TestedControl = ReturnType<typeof testedControls>[number]

export const scoreFrom = (result: string | undefined, kkpt?: Kkpt): Score | undefined => {
  if (!result) return undefined
  if (result === 'Efektif') return { likelihood: 0, impact: 0 }
  const idx = DAMPAK_LEVELS.indexOf(kkpt?.dampak?.kesimpulan ?? '')
  return { likelihood: likelihoodOf(kkpt?.kemungkinan?.bermasalah ?? 1, kkpt?.kemungkinan?.sampel ?? 1), impact: idx >= 0 ? idx + 1 : 3 }
}

export const groupByUnit = (rows: TestedControl[]) =>
  [...new Set(rows.map((r) => r.unit))].map((unit) => [unit, rows.filter((r) => r.unit === unit)] as const)

export function attachments(d: Data, l: Lha) {
  const mapa = d.mapa.find((m) => m.id === l.mapa)
  const kkpas = kkpasOf(d, l).map((k) => k.id)
  const kkeCount = d.kke.filter((k) => kkpas.includes(k.kkpa)).length
  const ptd = d.ptd.find((p) => p.mapa === l.mapa)
  const actionPlans = findingsOf(d, l).flatMap((k) => actionPlansOf(d, k.id)).length
  return [
    {
      no: 'L1',
      name: 'Evaluasi penentuan ruang lingkup',
      isi: `${mapa?.scope.length ?? 0} proses, ${mapa?.controls.length ?? 0} kontrol`,
      href: `/icofr/mapa/${l.mapa}`,
    },
    { no: 'L2', name: 'Paparan LHA', isi: l.nomor, href: `/icofr/lha/${l.id}` },
    { no: 'L3', name: 'Register hasil pengujian', isi: `${kkeCount} KKE ToD/ToE`, href: undefined },
    { no: 'L4', name: 'Temuan defisiensi rancangan (DE)', isi: `${findingsOf(d, l, 'OD').length} Matriks Defisiensi OD`, href: undefined },
    {
      no: 'L5',
      name: 'Masukan tambahan',
      isi: `${(d.comments ?? []).filter((c) => c.rec === l.mapa || kkpas.includes(c.rec)).length} komentar reviu`,
      href: undefined,
    },
    { no: 'L6', name: 'Temuan defisiensi operasi (OE)', isi: `${findingsOf(d, l, 'OE').length} Matriks Defisiensi OE`, href: undefined },
    { no: 'L7', name: 'Hasil remediasi', isi: `${actionPlans} action plan`, href: '/icofr/rpm/monitoring' },
    {
      no: 'L8',
      name: 'Ringkasan kuantifikasi defisiensi (DoD)',
      isi: `${kkpesOfMapa(d, l.mapa).length} KKPE`,
      href: ptd ? `/icofr/ptd/${ptd.id}` : undefined,
    },
    {
      no: 'L9',
      name: 'Laporan kuantifikasi defisiensi',
      isi: ptd ? `${ptd.nomor} (${ptd.status})` : 'Belum ada PTD',
      href: ptd ? `/icofr/ptd/${ptd.id}` : undefined,
    },
  ]
}

export const DISCLAIMER =
  'Laporan ini disusun untuk kepentingan internal BRI dan pihak yang tercantum sebagai penerima. Laporan tidak dimaksudkan untuk digunakan oleh pihak lain dan tidak boleh digandakan atau disebarkan tanpa persetujuan SKAI. Hasil pengujian didasarkan pada sampel dan informasi yang tersedia pada saat pengujian.'

export const getPath = (obj: unknown, path: string) =>
  path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj)

export function setPath(obj: object, path: string, value: unknown) {
  const keys = path.split('.')
  const last = keys.pop() as string
  let cur = obj as Record<string, unknown>
  for (const k of keys) {
    cur = (cur[k] ??= {}) as Record<string, unknown>
  }
  cur[last] = value
}

export function draftSections(l: Lha, edits: Record<string, string>) {
  const out = JSON.parse(JSON.stringify({ sections: l.sections ?? {}, sha: l.sha ?? {} })) as Pick<Lha, 'sections' | 'sha'>
  for (const [path, value] of Object.entries(edits)) {
    if (/^(sections|sha)\./.test(path)) setPath(out, path, value)
  }
  return out
}

export function newLha(d: Data, mapa: Mapa, tipe: string, id: string, code: string): Lha {
  const bps = d.businessProcesses.filter((b) => mapa.bps.includes(b.id)).map((b) => b.name ?? b.id)
  const ctls = mapa.controls.map((c) => c.ctl)
  const year = (d.pat.find((p) => p.id === mapa.pat)?.periode ?? mapa.start ?? '').slice(0, 4) || '2027'
  const dist = distribusiFor(tipe, highestLevel(kkpesOfMapa(d, mapa.id).map((k) => kkpeLevel(k))), auditeeUnits(d, mapa.id))
  return {
    id,
    mapa: mapa.id,
    tipe,
    tahap: 'Draft',
    nomor: `LHA/${year}/ICOFR/${mapa.nomor.split('/').pop()}-${code}`,
    sections: {
      ruangLingkup: `Pengujian ${tipe === 'DCP' ? `disclosure control and procedure untuk ${dcpReportOf(d, mapa.id).nama}` : `efektivitas rancangan dan operasi periode ${tipe}`} ${year} atas ${ctls.length} pengendalian.\nProses bisnis: ${bps.join('; ') || '-'}.\nPengendalian: ${ctls.join(', ') || '-'}.`,
      pendekatan:
        tipe === 'DCP'
          ? 'Penelusuran angka pengungkapan ke laporan sumber dan reviu checklist pengungkapan sesuai SOP Modul 4 Bagian 6.'
          : 'Pengujian rancangan (walkthrough) lalu pengujian operasi atas sampel sesuai Teknik Sampling KKPA, mengacu pada SOP Modul 4 Bagian 4 dan 5.',
      ringkasan: '',
      ...(tipe === 'Year-End' ? { asumsi: '', hasilRemediasi: '', kendala: '' } : {}),
    },
    sha: {
      dituju: dist.find((x) => x.peran === 'Tujuan')?.name ?? '',
      periode: `${tipe} ${year}`,
      tujuan: `Menyampaikan hasil audit ICoFR ${tipe} ${year}: ${mapa.name}.`,
    },
    distribusi: dist,
    penerima: [],
    dio: null,
    status: 'New',
    step: -1,
    history: [],
  }
}
