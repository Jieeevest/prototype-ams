import type { ReactNode } from 'react'
import { store, type Data } from '../../data'
import type { Control, ControlAttribute, Kke, KkeSample, Kkpt } from '../../data/types'
import { fail } from '../../fieldwork'
import { controlOf } from '../../kke'
import { RISK_LEVELS } from '../mapa/common'
import { toast } from '../../../../components/ui/Toast'
import { pushHistory } from '../../../../lib/workflow'

export type Ctl = Partial<Control> & { risikoKontrol?: string }

export type SelectOptions = Array<string | [string, string]>

export interface KkeCtx {
  d: Data
  e: Kke
  c: Ctl
  edit: boolean
  f: {
    v: (key: string, fallback?: string | number) => string
    txt: (key: string, label: string, opts?: { rows?: number; type?: string }) => ReactNode
    sel: (key: string, label: string, options: SelectOptions, fallback?: string) => ReactNode
  }
}

export type Attribute = ControlAttribute

export function cancelBlocker(list: Kke[], kke: Kke) {
  if (kke.kind !== 'ToD') return
  const toe = list.find((x) => x.kind === 'ToE' && x.kkpa === kke.kkpa && x.ctl === kke.ctl && x.status !== 'Canceled')
  return toe ? `Cancel ${toe.id} (ToE) first: a ToD cannot be canceled while its ToE is active.` : undefined
}

export function cancelReset(list: Kke[], kke: Kke) {
  if (kke.kind === 'ToD') return { ctlStatus: 'New' }
  const tod = list.find((x) => x.kind === 'ToD' && x.kkpa === kke.kkpa && x.ctl === kke.ctl && x.status !== 'Canceled')
  return { ctlStatus: tod?.status === 'Approved' ? 'ToD Approved' : 'In Progress', resetTod: tod?.id }
}

export interface SampleTableRow {
  sop: string
  brd?: string
  pop?: number
  n?: number[]
  notInSop?: boolean
  rule?: string
  cover?: 'q4' | 'dec'
}

export const SAMPLE_TABLE: SampleTableRow[] = [
  { sop: 'Tahunan', brd: 'Tahunan', pop: 1, n: [1, 1, 1] },
  {
    sop: 'Semesteran',
    pop: 2,
    notInSop: true,
    rule: 'Tidak ada di tabel SOP; diinterpolasi antara Tahunan dan Kuartalan',
  },
  { sop: 'Kuartalan', brd: 'Triwulan', pop: 4, n: [2, 3, 3], cover: 'q4' },
  { sop: 'Bulanan', brd: 'Bulanan', pop: 12, n: [2, 4, 5], cover: 'dec' },
  { sop: 'Mingguan', brd: 'Mingguan', pop: 52, n: [5, 10, 15], cover: 'dec' },
  { sop: 'Harian', brd: 'Harian', pop: 250, n: [15, 28, 40], cover: 'dec' },
  {
    sop: 'Lebih dari sekali dalam satu hari',
    brd: 'Beberapa kali dalam sehari',
    pop: 251,
    n: [30, 45, 60],
    cover: 'dec',
  },
  { sop: 'Ad Hoc/Berdasarkan kejadian', rule: 'Tergantung jumlah transaksi: interpolasi pada jumlah populasi' },
  { sop: 'Otomatis', rule: '1 sampel untuk setiap skenario' },
]

export const frequencyRow = (frequency?: string) => SAMPLE_TABLE.find((r) => r.sop === frequency)

export function frequencyLabel(frequency?: string) {
  const row = frequencyRow(frequency)
  return row
    ? row.notInSop
      ? `${row.sop} (tidak ada di daftar BRD dan SOP)`
      : row.brd ? row.brd === row.sop ? row.sop : `${row.brd} (SOP: ${row.sop})` : `${row.sop} (SOP; tidak ada di daftar BRD)`
    : frequency ?? '-'
}

export const RISK_INDEX: Record<string, number> = { Rendah: 0, Sedang: 1, Tinggi: 2 }

type TabledRow = SampleTableRow & { n: number[]; pop: number }

const SAMPLE_ROWS = SAMPLE_TABLE.filter((r): r is TabledRow => !!r.n && !!r.pop)

const decimal = (value: number) => (Math.round(value * 10) / 10).toString().replace('.', ',')

export interface SampleSize {
  n: number
  working: string
  row?: string
  conservative?: number
  question?: string
}

function interpolateSample(population: number, risk: string): SampleSize {
  const col = RISK_INDEX[risk]
  if (population <= 1) return { n: 1, working: 'Populasi 1: 1 sampel', row: 'Tahunan' }
  const last = SAMPLE_ROWS[SAMPLE_ROWS.length - 1]
  if (population >= last.pop) {
    return { n: last.n[col], working: `Populasi ${population} di atas 250: baris ${last.sop}, risiko ${risk}`, row: last.sop }
  }
  const exact = SAMPLE_ROWS.find((r) => r.pop === population)
  if (exact) {
    return {
      n: exact.n[col],
      working: `Populasi ${population} sama dengan asumsi ${exact.sop}: ${exact.n[col]} sampel`,
      row: exact.sop,
    }
  }
  const at = SAMPLE_ROWS.findIndex((r) => r.pop > population)
  const lower = SAMPLE_ROWS[at - 1]
  const upper = SAMPLE_ROWS[at]
  const [c, l, u, d] = [lower.n[col], lower.pop, upper.pop, upper.n[col]]
  const f = c + (population - l) / (u - l) * (d - c)
  const p = Math.ceil(f - 1e-9)
  return {
    n: p,
    working: `${c} + ((${population} − ${l}) / (${u} − ${l})) × (${d} − ${c}) = ${decimal(f)} → ${p} sampel (interpolasi ${lower.sop}–${upper.sop}, risiko ${risk})`,
    row: lower.sop,
    conservative: d,
  }
}

export function sampleSize(
  frequency: string | undefined,
  risk: string,
  opts: { population?: number; scenarios?: number; conservative?: boolean } = {},
): SampleSize {
  const row = frequencyRow(frequency)
  const population = opts.population && opts.population > 0 ? opts.population : undefined
  if (!row) return { n: 0, working: 'Frekuensi kontrol belum diisi di master data' }
  if (row.sop === 'Otomatis') {
    const scenarios = Math.max(1, opts.scenarios ?? 1)
    return { n: scenarios, working: `Otomatis: 1 sampel × ${scenarios} skenario = ${scenarios}`, row: row.sop }
  }
  if (row.sop === 'Ad Hoc/Berdasarkan kejadian' || row.notInSop) {
    const pop = row.notInSop ? row.pop : population
    if (!pop) return { n: 0, working: 'Ad Hoc: isi Jumlah Populasi untuk menghitung sampel', row: row.sop }
    const base = interpolateSample(pop, risk)
    const picked = opts.conservative && base.conservative
      ? { ...base, n: base.conservative, working: `${base.working}; pendekatan konservatif dipakai: ${base.conservative}` }
      : base
    return row.notInSop
      ? {
        ...picked,
        working: `Semesteran (asumsi populasi 2): ${picked.working}`,
        question: 'Semesteran tidak ada di tabel SOP Modul 4 maupun daftar BRD; BRI perlu menetapkan jumlah sampelnya.',
      }
      : picked
  }
  const n = row.n![RISK_INDEX[risk]]
  return population && population < n
    ? { n: population, working: `${row.sop}, risiko ${risk}: ${n} sampel, dibatasi jumlah populasi ${population}`, row: row.sop }
    : { n, working: `${row.sop}, risiko ${risk}: ${n} sampel (tabel SOP)`, row: row.sop }
}

export function coverageWarnings(frequency: string | undefined, dates: string[]) {
  const cover = frequencyRow(frequency)?.cover
  if (!cover || !dates.length) return []
  const months = dates.map((x) => +x.slice(5, 7)).filter((m) => m > 0)
  return cover === 'q4' && !months.some((m) => m >= 10)
    ? ['Sampel kuartalan belum mencakup Kuartal IV (SOP Modul 4).']
    : cover === 'dec' && !months.includes(12) ? ['Sampel belum mencakup kejadian bulan Desember (SOP Modul 4).'] : []
}

export const SAMPLING_TECHNIQUES = [
  'Pemilihan Acak (Random)',
  'Pemilihan Sistematik',
  'Monetary Unit Sampling',
  'Pemilihan Sembarang (Haphazard)',
  'Lainnya',
]

export const POPULATION_SOURCES = ['Big Data', 'Nota Dinas', 'Listing Manual', 'Report Sistem']

export const needsValidation = (source?: string) => !!source && source !== 'Report Sistem'

export const HOMOGENEITY_ITEMS = [
  'Kesamaan ELC termasuk lingkungan pengendalian',
  'Kesamaan personel yang mengawasi atau memantau langsung pengoperasian pengendalian',
  'Keseragaman kebijakan dan prosedur pelaksanaan pengendalian',
  'Keseragaman kompetensi personel pelaksana pengendalian',
  'Keseragaman pelatihan personel pelaksana pengendalian',
  'Pengendalian bersifat straight forward, tidak banyak bergantung pada pertimbangan profesional',
  'Kesamaan karakteristik operasional dan eksposur risiko antar lokasi',
]

export const periodOf = (date: string) => +date.slice(5, 7) >= 10 ? 'ye' : 'int'

export const hasException = (sample: KkeSample) => Object.values(sample.marks).includes('Tidak')

const isTested = (sample: KkeSample, attrIds: string[]) => attrIds.length > 0 && attrIds.every((id) => !!sample.marks[id])

export interface SampleStats {
  diambil: number
  diuji: number
  bermasalah: number
}

export function sampleStats(samples: KkeSample[], attrIds: string[], scope?: string, lokasi?: string): SampleStats {
  const rows = samples.filter((s) => (!scope || s.scope === scope) && (lokasi === undefined || s.lokasi === lokasi))
  return { diambil: rows.length, diuji: rows.filter((s) => isTested(s, attrIds)).length, bermasalah: rows.filter(hasException).length }
}

export function statsResult(stats: SampleStats) {
  return stats.bermasalah > 0 ? 'Tidak Efektif' : stats.diambil > 0 && stats.diuji === stats.diambil ? 'Efektif' : 'Belum Diuji'
}

export function pickSamples<T>(rows: T[], count: number, technique: string, interval?: number, seed = 7): T[] {
  if (count <= 0 || !rows.length) return []
  if (technique === 'Pemilihan Sistematik') {
    const step = Math.max(1, interval || Math.floor(rows.length / count))
    const picked: T[] = []
    for (let at = Math.min(step - 1, rows.length - 1); at < rows.length && picked.length < count; at += step) {
      picked.push(rows[at])
    }
    return picked
  }
  let state = seed
  const order = rows.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    state = (state * 1103515245 + 12345) % 2147483648
    const j = state % (i + 1)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order.slice(0, count).sort((a, b) => a - b).map((i) => rows[i])
}

export function locationResults(lokasi: NonNullable<Kke['lokasi']>, samples: KkeSample[], attrIds: string[]) {
  return lokasi.map((loc) => {
    const int = sampleStats(samples, attrIds, 'int', loc.divisi)
    const ye = sampleStats(samples, attrIds, 'ye', loc.divisi)
    const total = { diambil: int.diambil + ye.diambil, diuji: int.diuji + ye.diuji, bermasalah: int.bermasalah + ye.bermasalah }
    return {
      divisi: loc.divisi,
      rencana: loc.sampel,
      int: { ...int, hasil: statsResult(int) },
      ye: { ...ye, hasil: statsResult(ye) },
      hasil: statsResult(total),
    }
  })
}

export const rollUp = (results: string[]) =>
  results.length
    ? results.includes('Tidak Efektif') ? 'Tidak Efektif' : results.every((r) => r === 'Efektif') ? 'Efektif' : 'Belum Diuji'
    : 'Belum Diuji'

export const ALLOCATION_TYPES = [
  'Perubahan normal',
  'Perubahan darurat',
  'Direct change',
  'User baru',
  'User mutasi/resign',
  'User privileged',
]

export function prorate(total: number, rows: Array<{ populasi: number }>) {
  const sum = rows.reduce((acc, r) => acc + Math.max(0, r.populasi), 0)
  if (!sum || total <= 0) return rows.map(() => 0)
  const shares = rows.map((r) => total * Math.max(0, r.populasi) / sum)
  const floors = shares.map(Math.floor)
  let left = total - floors.reduce((acc, v) => acc + v, 0)
  const byRemainder = shares.map((v, i): [number, number] => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0])
  for (const [, i] of byRemainder) {
    if (left <= 0) break
    floors[i]++
    left--
  }
  return floors
}

interface ChecklistItem {
  id: string
  label: string
}

export const TYPE_CHECKLISTS: Record<string, ChecklistItem[]> = {
  ITGC: [
    { id: 'itgc1', label: 'Access to Program and Data: hak akses hanya untuk pengguna berwenang' },
    {
      id: 'itgc2',
      label: 'Program Development: pengembangan melalui permintaan, pengujian, dan implementasi yang disetujui',
    },
    { id: 'itgc3', label: 'Program Changes: perubahan diminta, diuji, dan disetujui sebelum implementasi' },
    { id: 'itgc4', label: 'Computer Operations: data diproses lengkap dan akurat, insiden diselesaikan' },
  ],
  EUC: [
    { id: 'euc1', label: 'Version Control: log history tersedia dan file sama dengan versi terakhir' },
    { id: 'euc2', label: 'Access Control: daftar pengguna, persetujuan akses, dan reviu berkala' },
    { id: 'euc3', label: 'Change Control: sampel perubahan terdokumentasi, disetujui, dan diuji' },
    { id: 'euc4', label: 'Data Integrity: masukan lengkap dan akurat, 1 skenario dihitung ulang, rumus terkunci' },
    { id: 'euc5', label: 'Availability: hasil back up, pemantauan, dan uji restorasi' },
  ],
  MRC: [
    { id: 'mrc1', label: 'Kewajaran ekspektasi, asumsi kunci, dan justifikasi Control Owner' },
    { id: 'mrc2', label: 'Kriteria atau batasan untuk menyelidiki deviasi sudah ditetapkan' },
    { id: 'mrc3', label: 'Tindak lanjut atas deviasi sudah ditetapkan dan didokumentasikan' },
    { id: 'mrc4', label: 'Prosedur evaluasi akurasi, kelengkapan, dan validitas informasi sudah ditetapkan' },
    { id: 'mrc5', label: 'Bukti pendukung dasar kesimpulan didokumentasikan' },
  ],
  IPE: [
    { id: 'ipe1', label: 'Data sumber laporan lengkap dan akurat' },
    { id: 'ipe2', label: 'Parameter laporan diverifikasi setiap kali diekstraksi' },
    { id: 'ipe3', label: 'ITGC atas aplikasi pengekstraksi efektif sampai akhir tahun' },
  ],
  Otomatis: [
    { id: 'oto1', label: 'Konfigurasi dan parameter sistem sesuai rancangan dan disetujui' },
    { id: 'oto2', label: 'Satu sampel per skenario diuji (termasuk skenario gagal)' },
    { id: 'oto3', label: 'ITGC atas aplikasi efektif sepanjang periode pengujian' },
    { id: 'oto4', label: 'Tidak ada perubahan program sejak baseline, atau perubahan sudah diuji ulang' },
  ],
  Spesialis: [
    { id: 'sp1', label: 'Kompetensi dan kapabilitas spesialis dievaluasi' },
    { id: 'sp2', label: 'Objektivitas spesialis terhadap Bank dievaluasi' },
    { id: 'sp3', label: 'Ruang lingkup dan tujuan pekerjaan spesialis dipahami' },
    { id: 'sp4', label: 'Data, asumsi, dan metode spesialis dievaluasi kewajarannya' },
    { id: 'sp5', label: 'Kesimpulan spesialis konsisten dengan bukti audit lain' },
  ],
  'Pihak ketiga': [
    { id: 'tp1', label: 'Laporan SOC 1 Type 2 tersedia' },
    { id: 'tp2', label: 'Periode laporan SOC mencakup periode pelaporan' },
    { id: 'tp3', label: 'Bridge letter tersedia untuk periode yang tidak tercakup' },
    { id: 'tp4', label: 'Opini auditor jasa tanpa modifikasian' },
    { id: 'tp5', label: 'Kompetensi dan independensi auditor jasa dievaluasi' },
    { id: 'tp6', label: 'Pengecualian dalam laporan SOC dievaluasi dampaknya' },
    { id: 'tp7', label: 'Complementary user entity controls diidentifikasi dan diuji' },
    { id: 'tp8', label: 'Subservice organization (carve-out atau inclusive) dievaluasi' },
  ],
  'IPE query': [
    { id: 'ipe4', label: 'Query direviu: sumber data, parameter, dan formula sesuai' },
    { id: 'ipe5', label: 'Akurasi dan kelengkapan setiap ekstraksi diperiksa (total baris, data pendukung)' },
  ],
}

export const IPE_TYPES = ['Laporan standar', 'Laporan custom', 'Laporan query']

export function typeChecklists(ctl: Ctl, ipeType?: string, extra: { spesialis?: string; pihakKetiga?: string } = {}) {
  const out: Array<{ title: string; items: ChecklistItem[] }> = []
  const nature = ctl.nature ?? ''
  if (ctl.level === 'ITGC' || ctl.scope === 'ITGC') out.push({ title: 'ITGC: empat komponen', items: TYPE_CHECKLISTS.ITGC })
  if (/EUC/.test(nature)) out.push({ title: 'EUC: lima pengendalian', items: TYPE_CHECKLISTS.EUC })
  if (/MRC/.test(nature)) out.push({ title: 'MRC: lima faktor', items: TYPE_CHECKLISTS.MRC })
  if (/IPE/.test(nature))
    out.push({ title: `IPE: ${ipeType ?? 'Laporan standar'}`, items: TYPE_CHECKLISTS[ipeType === 'Laporan query' ? 'IPE query' : 'IPE'] })
  if (/Otomatis/.test(nature)) out.push({ title: 'Pengendalian otomatis', items: TYPE_CHECKLISTS.Otomatis })
  if (extra.spesialis === 'Ya') out.push({ title: 'Pengendalian yang menggunakan spesialis', items: TYPE_CHECKLISTS.Spesialis })
  if (extra.pihakKetiga === 'Ya') out.push({ title: 'Pengendalian di pihak ketiga (SOC)', items: TYPE_CHECKLISTS['Pihak ketiga'] })
  return out
}

export const isAutomated = (ctl: Ctl) => /Otomatis/.test(ctl.nature ?? '')

export interface GateInput {
  kind: string
  md: {
    ctl: string
    ctlActive: boolean
    ctlPending: boolean
    bpActive: boolean
    scActive: boolean
    appsInactive: string[]
    inAu: boolean
  }
  gate?: string
  notulenMissing: boolean
  rencana: number
  diuji: number
  yeDiuji: number
  lokasiTotal: number
  lokasiCount: number
  appsMissing: boolean
  testOfOne: boolean
  dcp: boolean
  missing: string[]
  coverage: string[]
}

export function gateChecks(g: GateInput) {
  const errors = g.missing.map((m) => `${m} wajib diisi.`)
  const warnings = [...g.coverage]
  const md = g.md
  const inactive = [
    !md.ctlActive && `kontrol ${md.ctl}`,
    !md.bpActive && 'business process',
    !md.scActive && 'sub-cycle',
    ...md.appsInactive.map((a) => `IT asset ${a}`),
  ].filter(Boolean)
  if (inactive.length) errors.push(`Ruang lingkup tidak aktif di master data: ${inactive.join(', ')}.`)
  if (md.ctlPending) {
    warnings.push(
      `Master data kontrol ${md.ctl} sedang diubah (menunggu persetujuan); ruang lingkup KKPA bisa berbeda dari data terkini.`,
    )
  }
  if (!md.inAu) {
    warnings.push('Sub-cycle kontrol ini tidak ada di Audit Universe aktif; ruang lingkup KKPA berbeda dari data terkini.')
  }
  if (g.gate) errors.push(g.gate)
  if (g.notulenMissing) errors.push('Hasil ToD Lini 3 berbeda dari Lini 2: unggah Notulen Kesepakatan.')
  if (g.kind === 'ToE' && !g.testOfOne && !g.dcp) {
    const plan = g.rencana ?? 0
    if ((g.lokasiCount ?? 0) > 0 && (g.lokasiTotal ?? 0) < plan) {
      errors.push(`Total sampel per lokasi (${g.lokasiTotal}) lebih kecil dari rencana jumlah sampel ToE (${plan}).`)
    }
    if ((g.diuji ?? 0) < plan) {
      errors.push(`Jumlah sampel yang diuji (${g.diuji ?? 0}) lebih kecil dari rencana jumlah sampel (${plan}).`)
    }
    if (!g.yeDiuji) errors.push('Kertas Kerja Elektronik ToE Year-End belum terdokumentasi.')
  }
  if (g.appsMissing) errors.push('ToE ITAC/ITGC tidak efektif: pilih seluruh aplikasi yang terdampak.')
  return { errors, warnings }
}

export const REMEDIATION_STATUS = ['Completed', 'Done', 'On Progress', 'Not Started', 'N/A']

export const REMEDIATION_CONCLUSIONS = ['Remediated', 'Belum Dapat Disimpulkan', 'Tidak Efektif']

export const NO_POPULATION = 'Efektif, tidak ada populasi'

export const TESTER_STATUS = ['Siap di review', 'Membutuhkan Konsultasi', 'Telah di review']

export const REVIEW_STATUS = ['Sedang di review', 'Belum di review']

export const FINAL_STATUS = ['Final review', 'Belum dapat disimpulkan']

export const FOLLOW_UP_STATUS = ['Belum ditindaklanjuti', 'Ditindaklanjuti sebagian', 'Telah ditindaklanjuti']

export function followUpLabel(notes: Array<{ status: string }>) {
  return notes.length
    ? notes.every((n) => n.status === 'Telah ditindaklanjuti')
      ? 'Seluruh catatan telah ditindaklanjuti'
      : 'Terdapat catatan reviu outstanding'
    : 'Tidak ada catatan reviu'
}

export const KEY_OPTIONS: SelectOptions = [['Ya', 'Key Control'], ['Tidak', 'Non-Key Control']]

export const attributesOf = (kke: Kke, ctl?: Ctl): Attribute[] => [...ctl?.attributes ?? [], ...kke.extraAttrs ?? []]

export const hasNonEffectiveAttr = (kke: Kke, scope: string) =>
  Object.values(kke.attrRes?.[scope] ?? {}).some((r) => r.hasil === 'Non-efektif')

export const attributeIds = (kke: Kke, ctl?: Ctl) => attributesOf(kke, ctl).map((a) => a.id)

export const samplesOf = (kke: Kke, scope: string) => (kke.samples ?? []).filter((s) => s.scope === scope)

export const evidenceMissing = (sample: KkeSample, attr: string) =>
  sample.marks[attr] === 'Tidak' && (!sample.bukti?.[attr]?.alasan?.trim() || !sample.bukti?.[attr]?.docs?.length)

export const samplesMissingEvidence = (kke: Kke, scopes: string[]) =>
  (kke.samples ?? []).filter((s) => scopes.includes(s.scope) && Object.keys(s.marks).some((attr) => evidenceMissing(s, attr)))

export const sampleHref = (kke: Kke, sample: KkeSample) => `/icofr/kke/${kke.id}/sampel/${sample.scope}/${encodeURIComponent(sample.ref)}`

export function riskLevelOf(ctl: Ctl | undefined, kke: Kke) {
  const level = String(ctl?.riskRating ?? ctl?.risikoKontrol ?? kke.risikoKontrol ?? '')
  return RISK_LEVELS.includes(level) ? level : 'Rendah'
}

export const hasRiskLevel = (ctl?: Ctl) => RISK_LEVELS.includes(String(ctl?.riskRating ?? ctl?.risikoKontrol ?? ''))

export function samplePlan(d: Data, kke: Kke) {
  const ctl = controlOf(d, kke.ctl)
  const tod = d.kke.find((x) => x.kind === 'ToD' && x.kkpa === kke.kkpa && x.ctl === kke.ctl && x.status !== 'Canceled')
  const size = sampleSize(ctl?.frequency, riskLevelOf(ctl, kke), {
    population: +(kke.populasi ?? 0) || 0,
    scenarios: tod?.skenario?.length,
    conservative: kke.metodeUkuran === 'Konservatif',
  })
  return { ...size, rencana: size.n + (+String(kke.adjust ?? 0) || 0) }
}

export function todResult(kke: Kke, ctl?: Ctl) {
  if (kke.rem) return kke.rem.kesimpulan || 'Belum Diuji'
  if (kke.keyControl === 'Tidak') return 'Tidak Diuji (Non-Key)'
  const points = kke.points ?? []
  if (points.some((p) => !p)) return 'Belum Diuji'
  const samples = samplesOf(kke, 'tod')
  return points.includes('Tidak') || hasNonEffectiveAttr(kke, 'tod') || Object.values(kke.ck ?? {}).includes('Tidak') ||
    samples.some(hasException) || (kke.skenario ?? []).some((s) => s.hasil === 'Tidak Efektif')
    ? 'Tidak Efektif'
    : samples.length && sampleStats(samples, attributeIds(kke, ctl)).diuji < samples.length ? 'Belum Diuji' : 'Efektif'
}

export function periodResult(kke: Kke, scope: 'int' | 'ye', ctl?: Ctl) {
  if (samplesOf(kke, scope).length) {
    return hasNonEffectiveAttr(kke, scope) ? 'Tidak Efektif' : statsResult(sampleStats(kke.samples ?? [], attributeIds(kke, ctl), scope))
  }
  const period = (scope === 'int' ? kke.interim : kke.ye) ?? { sampel: 0, bermasalah: 0 }
  return +period.sampel ? +period.bermasalah > 0 || hasNonEffectiveAttr(kke, scope) ? 'Tidak Efektif' : 'Efektif' : 'Belum Diuji'
}

export function sampleTotals(kke: Kke, ctl?: Ctl) {
  if (kke.samples?.length) {
    const stats = sampleStats(kke.samples, attributeIds(kke, ctl))
    return { sampel: stats.diuji, diambil: stats.diambil, bermasalah: stats.bermasalah }
  }
  const sampel = (+(kke.interim?.sampel ?? 0) || 0) + (+(kke.ye?.sampel ?? 0) || 0)
  return { sampel, diambil: sampel, bermasalah: (+(kke.interim?.bermasalah ?? 0) || 0) + (+(kke.ye?.bermasalah ?? 0) || 0) }
}

function dcpResult(dcp: NonNullable<Kke['dcp']>, attrIds: string[]) {
  const cells = dcp.laporan.flatMap((l) => attrIds.map((id) => dcp.cells[`${id}|${l.id}`] ?? ''))
  return cells.includes('Tidak') ? 'Tidak Efektif' : cells.length && cells.every(Boolean) ? 'Efektif' : 'Belum Diuji'
}

function toeResult(kke: Kke, ctl?: Ctl) {
  if (kke.dcp) return dcpResult(kke.dcp, attributeIds(kke, ctl))
  if (kke.testOfOne === 'Ya' && kke.tooItgc === 'Ya' && kke.tooChange === 'Ya') return 'Efektif'
  if (kke.tanpaPopulasi === 'Ya' && !+(kke.populasi ?? 0)) return NO_POPULATION
  const totals = sampleTotals(kke, ctl)
  return totals.bermasalah > 0 || hasNonEffectiveAttr(kke, 'int') || hasNonEffectiveAttr(kke, 'ye')
    ? 'Tidak Efektif'
    : kke.samples?.length ? totals.sampel === totals.diambil ? 'Efektif' : 'Belum Diuji' : totals.sampel ? 'Efektif' : 'Belum Diuji'
}

export function recompute(kke: Kke, ctl?: Ctl) {
  if (kke.kind === 'ToD') {
    kke.hasil = todResult(kke, ctl)
    return
  }
  if (kke.samples?.length) {
    const attrIds = attributeIds(kke, ctl)
    for (const scope of ['int', 'ye'] as const) {
      const stats = sampleStats(kke.samples, attrIds, scope)
      const next = {
        ...(scope === 'int' ? kke.interim : kke.ye) ?? { sampel: 0, bermasalah: 0 },
        sampel: stats.diuji,
        bermasalah: stats.bermasalah,
      }
      if (scope === 'int') kke.interim = next
      else kke.ye = next
    }
  }
  kke.hasil = toeResult(kke, ctl)
}

export function createKkpt(d: Data, kkeId: string, input: { name: string; tipeTemuan: string; kategori: string; kondisi: string }) {
  const kke = d.kke.find((x) => x.id === kkeId)!
  const kkpa = d.kkpa.find((x) => x.id === kke.kkpa)!
  const ctl = controlOf(d, kke.ctl)
  const risk = d.risks?.find((x) => x.id === ctl?.risk)
  const suffix = kkpa.id.split('-').pop()
  let seq = 1
  while (d.kkpt.some((x) => x.id === `KKPT-${suffix}.${seq}`)) seq++
  const id = `KKPT-${suffix}.${seq}`
  const totals = sampleTotals(kke)
  const kemungkinan = kke.kind === 'ToD'
    ? { populasi: 1, sampel: 1, bermasalah: 1 }
    : { populasi: +(kke.populasi ?? 0) || 0, sampel: totals.sampel, bermasalah: totals.bermasalah }
  d.kkpt.push({
    id,
    nomor: `KKPT/2027/${kkpa.id.split('-').slice(2).join('-')}.${seq}`,
    name: input.name,
    mapa: kkpa.mapa,
    kkpa: kkpa.id,
    ctl: kke.ctl,
    kke: kke.id,
    tipeDefisiensi: kke.kind === 'ToD' ? 'OD' : 'OE',
    tipeTemuan: input.tipeTemuan || 'Non-Fraud',
    berulang: 'Tidak',
    kategori: input.kategori,
    tipeRisiko: risk?.category ?? '',
    lokasi: ctl?.owner ?? '',
    attrDefisien: '',
    kondisi: input.kondisi,
    kriteria: '',
    penyebab: [],
    dampak: { jenis: [], totalKerugian: 0, pendapatan: 0, upahPokok: 0, skorFin: '', skorNonFin: '', kesimpulan: '' },
    kemungkinan,
    konfirmasi: 'Belum Terkonfirmasi',
    status: 'New',
    remediasi: 'Tidak Dilakukan Remediasi',
    step: -1,
    history: [],
  } as unknown as Kkpt)
  return id
}

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

const MONTHS_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const pad2 = (n: number) => String(n).padStart(2, '0')

export function updateKke(id: string, mutate: (kke: Kke, d: Data) => void) {
  store.update((d) => {
    const kke = d.kke.find((x) => x.id === id)
    if (kke) {
      mutate(kke, d)
      recompute(kke, controlOf(d, kke.ctl))
    }
  })
}

export function generatePopulation(ctl: Ctl, count: number) {
  const n = Math.max(1, Math.min(count, 60))
  return Array.from({ length: n }, (_, i) => {
    const day = Math.floor((i + .5) * 365 / n)
    const date = new Date(Date.UTC(2027, 0, 1 + day))
    const month = date.getUTCMonth()
    return {
      ref: `${ctl.id}-P${pad2(i + 1)}`,
      tanggal: `2027-${pad2(month + 1)}-${pad2(date.getUTCDate())}`,
      uraian: `Kejadian pengendalian ${i + 1}, ${MONTHS_LONG[month]} 2027`,
      nilai: 1e6 * (7 + i * 13 % 41),
    }
  })
}

export const defaultPopulationSize = (kke: Kke, ctl: Ctl) =>
  +(kke.populasi ?? 0) || Math.min(frequencyRow(ctl.frequency)?.pop ?? 24, 60) || 24

export function testerOptions(d: Data, kke: Kke): Array<[string, string]> {
  const kkpa = d.kkpa.find((x) => x.id === kke.kkpa)
  const mapa = d.mapa.find((x) => x.id === kkpa?.mapa)
  return [kkpa?.ata, kke.ata, ...mapa?.team ?? []]
    .filter((id, i, all): id is string => !!id && all.indexOf(id) === i)
    .map((id) => [id, d.users.find((u) => u.id === id)?.name ?? id])
}

export function locationOptions(d: Data, ctl: Ctl) {
  const divisi = d.divisi ?? []
  const unitKerja = d.unitKerja ?? []
  const owner = divisi.find((x) => x.name === ctl.owner)
  const bp = d.businessProcesses.find((x) => x.id === ctl.bp)
  const appOwners = (d.itAssets ?? []).filter((a) => bp?.apps?.includes(a.id)).map((a) => a.owner ?? '')
  return [ctl.owner ?? '', ...unitKerja.filter((u) => u.parent === owner?.id).map((u) => u.name), ...appOwners]
    .filter((name, i, all) => !!name && all.indexOf(name) === i)
}

export function picOf(d: Data, kke: Kke, name: string) {
  const found = [...d.divisi ?? [], ...(d.unitKerja ?? []).map((u) => ({ name: u.name, pic: u.manager }))].find((x) => x.name === name)
  return found?.pic ? found.pic : name === kke.divisiPelaksana ? String(kke.namaPelaksana ?? '') : ''
}

export function reuseTodSamples(d: Data, kke: Kke) {
  const reused = (d.kke.find((x) => x.kind === 'ToD' && x.kkpa === kke.kkpa && x.ctl === kke.ctl && x.status !== 'Canceled')?.samples ?? [])
    .filter((s) => s.scope === 'tod')
  if (!reused.length) return fail('The ToD has no sample rows to reuse.')
  updateKke(kke.id, (target, data) => {
    const refs = new Set((target.samples ?? []).map((s) => s.ref))
    target.samples = [
      ...target.samples ?? [],
      ...reused.filter((s) => !refs.has(s.ref)).map((s) => ({ ...s, scope: 'int', lokasi: target.lokasi?.[0]?.divisi as string })),
    ]
    target.reuseTod = 'Ya'
    pushHistory(data, target, 'Sampel ToD dipakai ulang', reused.map((s) => s.ref).join(', '))
  })
  toast({ tone: 'ok', message: 'ToD sample added to Interim.' })
}

export const YES_NO = ['Ya', 'Tidak']

export const isAtaRole = (role: string) => ['ATA', 'ATA2', 'KONS'].includes(role)

export const isReviewerRole = (role: string) => ['KTA', 'MA'].includes(role)

export const NODIN_TYPES = ['Nota Dinas Permintaan Populasi', 'Nota Dinas Permintaan Dokumen Pendukung']

export const nodinBlock = (kke: Kke) =>
  kke.kind === 'ToE' && !(kke.nodin ?? []).some((n) => n.jenis === NODIN_TYPES[0])
    ? 'Send the Nota Dinas Permintaan Populasi first (after the KTA reviews the test design).'
    : undefined

export const REVIEW_SECTIONS = ['Populasi dan Sampel', 'Pengujian', 'Kesimpulan']

const DRAFT_KEYS = 'divisiPelaksana.namaPelaksana.emailPelaksana.populasi.uraianPopulasi.popMulai.popAkhir.adjust.adjustJust.periodeSampel.testingProcedure.uraianTambah.teknikSampling.teknikPengujian.teknik.lokasiSampel.catatan.diskusi.walkthrough.keyControl.ata.sumberPopulasi.kelengkapan.pemilihSampel.interval.teknikLain.kriteriaSampel.kondisiUji.homog0.homog1.homog2.homog3.homog4.homog5.homog6.homogKonfirmasi.spesialis.pihakKetiga.risikoKontrol.metodeUkuran.ipeType.testOfOne.tooItgc.tooChange.wtFrekuensi.perbedaanRcm.kompensasi.kompensasiEval.socAda.socPeriode.socOpini.socCuec.reperformLini2.notulen.tanpaPopulasi'.split(
  '.',
)

export function applyDraft(kke: Kke, draft: Record<string, unknown>, ctl?: Ctl) {
  const target = kke as unknown as Record<string, unknown>
  for (const key of DRAFT_KEYS) {
    if (key in draft) target[key] = draft[key]
  }
  for (const [key, value] of Object.entries(draft)) {
    const m = /^ck\|(.+)$/.exec(key)
    if (m) kke.ck = { ...kke.ck ?? {}, [m[1]]: String(value) }
  }
  if (kke.kind === 'ToD') {
    kke.points = (kke.points ?? ['', '', '', '', '', '']).map((p, i) => `p${i}` in draft ? String(draft[`p${i}`]) : p)
    const notes = [...kke.pointNotes ?? []]
    for (let i = 0; i < 6; i++) {
      if (`pn${i}` in draft) notes[i] = String(draft[`pn${i}`])
    }
    kke.pointNotes = notes
  } else {
    for (const scope of ['int', 'ye'] as const) {
      if (!(`${scope}_ket` in draft)) continue
      const next = { ...(scope === 'int' ? kke.interim : kke.ye) ?? { sampel: 0, bermasalah: 0 }, ket: String(draft[`${scope}_ket`]) }
      if (scope === 'int') kke.interim = next
      else kke.ye = next
    }
  }
  recompute(kke, ctl)
}

export const NATURE_LABELS: Record<string, string> = {
  'Pengendalian Manual': 'Manual',
  'Pengendalian Otomatis': 'Otomatis',
  'Pengendalian (ITDM) - EUC': 'End-User Computing IT Dependent Manual (EUC ITDM)',
  'Pengendalian (ITDM) - IPE': 'Information Produced by Entity (IPE)',
  'Pengendalian MRC': 'Management Review Control (MRC)',
}

export const TYPE_LABELS: Record<string, string> = { Preventive: 'Preventif', Detective: 'Detektif' }

export const ASSERTION_LABELS: Record<string, string> = { RO: 'Rights and Obligations (R&O)', V: 'Valuation or Allocation (V/A)' }

export const sopLabel = (labels: Record<string, string>, value?: string) =>
  value ? labels[value] && labels[value] !== value ? `${labels[value]} (SOP: ${value})` : value : '-'
