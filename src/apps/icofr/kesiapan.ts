import type { Tone } from '../../lib/tones'
import type { Data } from './data'
import type { Kke, LiniData, Mapa } from './data/types'

export type KesiapanStatus = 'Siap TOD' | 'Siap TOE' | 'Ditunda' | 'Kuantifikasi'

export const KESIAPAN_STATUSES: KesiapanStatus[] = ['Siap TOD', 'Siap TOE', 'Ditunda', 'Kuantifikasi']

export type KesiapanMode = 'SR500' | 'Checklist'

export const KESIAPAN_MODES: Array<{ id: KesiapanMode; label: string; description: string }> = [
  { id: 'SR500', label: 'SR 500', description: 'Setiap key control diuji. Kontrol siap ToD sampai ToD-nya ada; checklist kesiapan tidak menentukan kesiapan.' },
  { id: 'Checklist', label: 'Checklist kesiapan', description: 'Kesiapan mengikuti checklist kesiapan: klasifikasi, CSA, TOO, TOD Lini 2, gap dan remediasi.' },
]

export const isSr500 = (d: Data) => d.settings.kesiapanMode !== 'Checklist'

export const inScopeOf = (m: Mapa) => m.controls.filter((c) => (c.scope ?? 'In Scope') === 'In Scope').map((c) => c.ctl)

export const KESIAPAN_TONE: Record<KesiapanStatus, Tone> = {
  'Siap TOD': 'blue',
  'Siap TOE': 'green',
  Ditunda: 'amber',
  Kuantifikasi: 'orange',
}

export const BLOCKED_STATUSES: KesiapanStatus[] = ['Ditunda', 'Kuantifikasi']

export const KLASIFIKASI = ['Baru', 'Berubah', 'Tidak Berubah', 'Remediasi']
export const YES_NO = ['Ya', 'Tidak']
export const HASIL = ['Efektif', 'Tidak Efektif']
export const GAPS = ['Tidak ada', 'Gap desain', 'Gap operasional']
export const GAP_FASE = ['Interim', 'Year-End', 'DCP', 'Tahun sebelumnya']

export interface KesiapanInfo {
  status: KesiapanStatus
  rule: string
  missing: string[]
  position: Array<{ label: string; value: string }>
  next: string
  href: string
}

const isEffective = (hasil?: string) => hasil === 'Efektif' || hasil === 'Remediated'

export const liniDataOf = (d: Data, mapaId: string, ctl: string) => d.liniData.find((l) => l.mapa === mapaId && l.ctl === ctl)

export const blankLini = (mapa: string, ctl: string): LiniData => ({
  id: '',
  mapa,
  ctl,
  klasifikasi: '',
  siklusBaru: '',
  csa: '',
  csaHasil: '',
  too: '',
  tooHasil: '',
  tooTanggal: '',
  tod: '',
  todHasil: '',
  gap: 'Tidak ada',
  gapFase: '',
  kodeGap: '',
  remediasi: '',
  tooRemediasi: '',
  tooRemediasiHasil: '',
  tanggalEfektif: '',
  dokumen: '',
  inputBy: '',
  inputAt: '',
  verifiedBy: '',
  verifiedAt: '',
})

export function nextLiniId(d: Data) {
  let n = d.liniData.length + 1
  while (d.liniData.some((l) => l.id === `LD-${String(n).padStart(3, '0')}`)) n++
  return `LD-${String(n).padStart(3, '0')}`
}

export const todOf = (d: Data, mapaId: string, ctl: string): Kke | undefined => {
  const kkpas = new Set(d.kkpa.filter((k) => k.mapa === mapaId).map((k) => k.id))
  return d.kke.find((k) => k.kind === 'ToD' && k.ctl === ctl && kkpas.has(k.kkpa) && k.status !== 'Canceled')
}

const hasGap = (l: LiniData) => !!l.gap && l.gap !== 'Tidak ada'

const dash = (v?: string) => v || '-'

const test = (done: string, hasil: string) => (done === 'Ya' ? `Ya, ${dash(hasil)}` : dash(done))

function position(l: LiniData | undefined, tod: Kke | undefined): KesiapanInfo['position'] {
  if (!l) return [{ label: 'Checklist kesiapan', value: 'belum diinput' }]
  return [
    { label: 'Klasifikasi', value: dash(l.klasifikasi) },
    { label: 'Siklus baru', value: dash(l.siklusBaru) },
    { label: 'CSA Lini 1', value: test(l.csa, l.csaHasil) },
    { label: 'TOO Lini 2', value: test(l.too, l.tooHasil) },
    { label: 'TOD Lini 2', value: test(l.tod, l.todHasil) },
    { label: 'Gap', value: hasGap(l) ? `${l.gap}${l.gapFase ? `, ditemukan ${l.gapFase}` : ''}` : 'Tidak ada' },
    { label: 'Status remediasi', value: dash(l.remediasi) },
    { label: 'TOO remediasi', value: test(l.tooRemediasi, l.tooRemediasiHasil) },
    { label: 'ToD Lini 3', value: tod ? `${tod.id}, ${tod.status}, ${tod.hasil}` : 'belum ada' },
  ]
}

function afterTod(tod: Kke | undefined): Omit<KesiapanInfo, 'position' | 'href'> | undefined {
  if (tod?.status !== 'Approved') return undefined
  if (isEffective(tod.hasil))
    return {
      status: 'Siap TOE',
      rule: `ToD ${tod.id} sudah Approved dan efektif.`,
      missing: [],
      next: 'Kerjakan subform ToE di working paper yang sama (terbuka otomatis).',
    }
  return {
    status: 'Kuantifikasi',
    rule: `ToD ${tod.id} Approved dengan hasil ${tod.hasil}. ToE hanya dilakukan atas ToD yang efektif.`,
    missing: [],
    next: 'Buat Matriks Defisiensi dan kuantifikasi defisiensi desain. ToE tidak dilakukan.',
  }
}

function decideSr500(tod: Kke | undefined): Omit<KesiapanInfo, 'position' | 'href'> {
  return (
    afterTod(tod) ?? {
      status: 'Siap TOD',
      rule: 'SR 500: setiap key control diuji, jadi kontrol siap ToD.',
      missing: [],
      next: 'Kerjakan subform ToD; ToE terbuka bila ToD efektif.',
    }
  )
}

function decide(l: LiniData | undefined, tod: Kke | undefined): Omit<KesiapanInfo, 'position' | 'href'> {
  const wait = (rule: string, missing: string[], next: string) => ({ status: 'Ditunda' as const, rule, missing, next })
  if (!l)
    return wait(
      'Checklist kesiapan untuk kontrol ini belum ada, sehingga kesiapan uji tidak bisa dinilai.',
      ['Seluruh checklist kesiapan'],
      'ATA mengisi checklist kesiapan di MAPA, KTA memverifikasi.',
    )
  const remediated = l.remediasi === 'Completed' || l.remediasi === 'Done'
  if (hasGap(l) && !remediated)
    return {
      status: 'Kuantifikasi',
      rule: `Ada ${l.gap.toLowerCase()} yang belum diremediasi (status remediasi ${dash(l.remediasi)}), sehingga masuk kuantifikasi defisiensi dan tidak diuji ulang.`,
      missing: ['Status remediasi Completed atau Done'],
      next: 'Kuantifikasi defisiensi (PTD). Uji kembali setelah remediasi selesai.',
    }
  const after = afterTod(tod)
  if (after) return after
  if (hasGap(l) || l.klasifikasi === 'Remediasi') {
    const missing = [
      l.remediasi !== 'Completed' && 'Status remediasi Completed',
      l.tooRemediasi !== 'Ya' ? 'TOO remediasi dilakukan' : !isEffective(l.tooRemediasiHasil) && 'Hasil TOO remediasi Efektif',
    ].filter(Boolean) as string[]
    return missing.length
      ? wait(
          'Kontrol hasil remediasi diuji setelah remediasi Completed dan TOO remediasi Lini 2 efektif.',
          missing,
          'Lini 2 menuntaskan remediasi dan TOO remediasi; ATA memperbarui data, KTA memverifikasi.',
        )
      : {
          status: 'Siap TOD',
          rule: 'Remediasi Completed dan TOO remediasi Lini 2 efektif.',
          missing: [],
          next: 'Kerjakan subform ToD (pengujian remediasi); ToE terbuka bila ToD efektif.',
        }
  }
  if (l.siklusBaru === 'Ya') {
    if (l.tod === 'Ya' && isEffective(l.todHasil))
      return {
        status: 'Siap TOE',
        rule: 'Siklus baru dengan TOD Lini 2 efektif; Lini 3 langsung ke ToE.',
        missing: [],
        next: 'Kerjakan subform ToE; ToD Lini 3 tidak diperlukan.',
      }
    return wait(
      'Siklus baru baru bisa diuji bila TOD Lini 2 sudah dilakukan dan efektif.',
      [l.tod !== 'Ya' ? 'TOD Lini 2 dilakukan' : 'Hasil TOD Lini 2 Efektif'],
      'Lini 2 melakukan TOD; ATA memperbarui data, KTA memverifikasi.',
    )
  }
  if (l.klasifikasi === 'Baru' || l.klasifikasi === 'Berubah') {
    const ok = l.too === 'Ya' && isEffective(l.tooHasil)
    return ok
      ? {
          status: 'Siap TOD',
          rule: `Kontrol ${l.klasifikasi.toLowerCase()} dengan TOO Lini 2 efektif.`,
          missing: [],
          next: 'Kerjakan subform ToD; ToE terbuka bila ToD efektif.',
        }
      : wait(
          l.too === 'Ya'
            ? `SR 500 butir 6b: TOO Lini 2 ${l.tooHasil || 'belum ada hasil'}, sehingga Lini 3 tidak menguji kontrol ini sampai gap diremediasi.`
            : `Kontrol ${l.klasifikasi.toLowerCase()} baru bisa diuji setelah Test of One Lini 2 dilakukan dan efektif.`,
          [l.too !== 'Ya' ? 'TOO Lini 2 dilakukan' : 'Hasil TOO Lini 2 Efektif'],
          'Lini 2 melakukan TOO; ATA memperbarui data, KTA memverifikasi.',
        )
  }
  if (l.klasifikasi === 'Tidak Berubah') {
    const ok = l.csa === 'Ya' && l.csaHasil !== 'Tidak Efektif'
    return ok
      ? {
          status: 'Siap TOD',
          rule: 'Kontrol tidak berubah dan CSA Lini 1 sudah dilakukan.',
          missing: [],
          next: 'Kerjakan subform ToD; ToE terbuka bila ToD efektif.',
        }
      : wait(
          l.csa === 'Ya'
            ? 'SR 500 butir 6b: CSA Lini 1 Tidak Efektif, sehingga Lini 3 tidak menguji kontrol ini sampai gap diremediasi.'
            : 'Kontrol tidak berubah baru bisa diuji setelah CSA Lini 1 dilakukan.',
          [l.csa !== 'Ya' ? 'CSA Lini 1 dilakukan' : 'CSA Tidak Efektif perlu ditindaklanjuti (catat gap atau remediasi)'],
          'Lini 1 melakukan CSA; ATA memperbarui data, KTA memverifikasi.',
        )
  }
  return wait('Klasifikasi kontrol belum diisi.', ['Klasifikasi'], 'ATA mengisi klasifikasi di checklist kesiapan.')
}

export function kesiapan(d: Data, mapaId: string, ctl: string): KesiapanInfo {
  const tod = todOf(d, mapaId, ctl)
  const href = `/icofr/mapa/${mapaId}?step=kesiapan`
  if (isSr500(d)) return { ...decideSr500(tod), position: [{ label: 'ToD Lini 3', value: tod ? `${tod.id}, ${tod.status}, ${tod.hasil}` : 'belum ada' }], href }
  const l = liniDataOf(d, mapaId, ctl)
  return { ...decide(l, tod), position: position(l, tod), href }
}

export const isBlocked = (k: KesiapanInfo) => BLOCKED_STATUSES.includes(k.status)

export function explanationText(ctl: string, k: KesiapanInfo) {
  return [
    `${ctl}: ${k.status}. ${k.rule}`,
    k.missing.length ? `Kurang: ${k.missing.join('; ')}.` : '',
    `Langkah berikut: ${k.next}`,
  ]
    .filter(Boolean)
    .join(' ')
}

export function todGateMessage(d: Data, mapaId: string, ctl: string) {
  const k = kesiapan(d, mapaId, ctl)
  return isBlocked(k) ? explanationText(ctl, k) : undefined
}

export function liniDisagreement(d: Data, mapaId: string, ctl: string, hasil?: string) {
  const l = isSr500(d) ? undefined : liniDataOf(d, mapaId, ctl)
  if (!l || !HASIL.includes(hasil ?? '')) return undefined
  const lini2 = l.too === 'Ya' && HASIL.includes(l.tooHasil) ? { test: 'TOO', hasil: l.tooHasil } : l.tod === 'Ya' && HASIL.includes(l.todHasil) ? { test: 'TOD', hasil: l.todHasil } : undefined
  return lini2 && lini2.hasil !== hasil ? lini2 : undefined
}

export function toeBlockReason(tod: Kke) {
  if (tod.kind !== 'ToD') return undefined
  if (tod.status !== 'Approved') return 'ToD belum Approved.'
  if (tod.keyControl === 'Tidak') return 'Bukan key control: cukup walkthrough, ToE tidak dilakukan.'
  if (!isEffective(tod.hasil)) return `ToD ${tod.hasil || 'belum ada hasil'}: ToE hanya dilakukan atas ToD yang efektif.`
  return undefined
}

export function retestProposals(d: Data, mapaId: string) {
  return d.liniData.filter(
    (l) => l.mapa === mapaId && !!l.carriedFrom && hasGap(l) && l.remediasi === 'Completed' && l.klasifikasi !== 'Remediasi',
  )
}

export function samplesBeforeEffective(d: Data, kke: Kke) {
  const mapaId = d.kkpa.find((k) => k.id === kke.kkpa)?.mapa
  const efektif = mapaId && !isSr500(d) ? liniDataOf(d, mapaId, kke.ctl)?.tanggalEfektif : ''
  if (!efektif) return { efektif: '', refs: [] as string[] }
  return {
    efektif,
    refs: (kke.samples ?? []).filter((s) => s.tanggal && s.tanggal < efektif).map((s) => s.ref),
  }
}
