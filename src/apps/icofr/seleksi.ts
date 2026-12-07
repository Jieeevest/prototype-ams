import { pushHistory } from '../../lib/workflow'
import type { Data } from './data'
import type { Mapa, Seleksi } from './data/types'
import { liniDataOf } from './kesiapan'
import { controlOf } from './kke'

export const ACAK_OPTIONS = [0, 5, 10, 15, 20, 25, 50]

export const ROTASI_OPTIONS = [1, 2, 3]

export const seleksiOf = (d: Data, mapaId?: string) => d.seleksi.find((s) => s.mapa === mapaId)

export const needsSelection = (m: Pick<Mapa, 'tipePengujian'>) => String(m.tipePengujian ?? 'Non-DCP') !== 'DCP'

export const inScopeOf = (m: Mapa) => m.controls.filter((c) => (c.scope ?? 'In Scope') === 'In Scope').map((c) => c.ctl)

export function testedControls(d: Data, m: Mapa) {
  const inScope = inScopeOf(m)
  if (!needsSelection(m)) return inScope
  const approved = new Set(seleksiOf(d, m.id)?.approved ?? [])
  return inScope.filter((c) => approved.has(c))
}

export interface SeleksiRow {
  ctl: string
  name: string
  wajib: boolean
  acak: boolean
  alasan: string[]
  terakhir: string
  lini2: string
  uji: boolean
  override?: { uji: string; alasan: string }
  locked: boolean
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

const failed = (v?: string) => v === 'Tidak Efektif'

function lastTestedYears(d: Data, tahun: string) {
  const out = new Map<string, string>()
  for (const k of d.kke) {
    if (k.status !== 'Approved') continue
    const kkpa = d.kkpa.find((x) => x.id === k.kkpa)
    const mapa = d.mapa.find((m) => m.id === kkpa?.mapa)
    const year = d.projects.find((p) => p.id === mapa?.project)?.tahun
    if (!year || year >= tahun) continue
    if ((out.get(k.ctl) ?? '') < year) out.set(k.ctl, year)
  }
  return out
}

export function selectionRows(d: Data, m: Mapa, sel?: Pick<Seleksi, 'acakPct' | 'rotasiTahun' | 'pilih'>): SeleksiRow[] {
  const tahun = d.projects.find((p) => p.id === m.project)?.tahun ?? ''
  const last = lastTestedYears(d, tahun)
  const kkpa = d.kkpa.find((k) => k.mapa === m.id)
  const rotasi = sel?.rotasiTahun ?? 2
  const rows = inScopeOf(m).map((ctl) => {
    const c = controlOf(d, ctl)
    const l = liniDataOf(d, m.id, ctl)
    const locked = !!kkpa?.controls.includes(ctl)
    const alasan = [
      locked && 'Sudah ada working paper',
      !l && 'Data Lini 1 & 2 belum ada',
      (l?.key ?? c?.key) === 'Ya' && c?.riskRating === 'Tinggi' && 'Key control risiko tinggi',
      (l?.klasifikasi === 'Baru' || l?.klasifikasi === 'Berubah') && `Kontrol ${l.klasifikasi.toLowerCase()}`,
      l && ((l.gap && l.gap !== 'Tidak ada') || l.klasifikasi === 'Remediasi') && 'Ada gap atau remediasi',
      c?.fraudRisk === 'Ya' && 'Fraud risk',
      l && (failed(l.csaHasil) || failed(l.tooHasil) || failed(l.todHasil)) && 'Hasil Lini 1/2 Tidak Efektif',
    ].filter(Boolean) as string[]
    return {
      ctl,
      name: c?.name ?? ctl,
      wajib: alasan.length > Number(locked),
      acak: false,
      alasan,
      terakhir: last.get(ctl) ?? '',
      lini2: l?.tod === 'Ya' ? l.todHasil || '-' : l?.too === 'Ya' ? l.tooHasil || '-' : l ? 'Belum diuji Lini 2' : '-',
      uji: false,
      override: sel?.pilih?.[ctl],
      locked,
      key: (l?.key ?? c?.key) !== 'Tidak',
    }
  })
  const pool = rows.filter((r) => !r.wajib && r.key)
  const due = (r: SeleksiRow) => !r.terakhir || +tahun - +r.terakhir >= rotasi
  const quota = Math.ceil(((sel?.acakPct ?? 10) / 100) * pool.length)
  pool
    .sort((a, b) => Number(due(b)) - Number(due(a)) || hash(a.ctl) - hash(b.ctl))
    .slice(0, quota)
    .forEach((r) => {
      r.acak = true
      r.alasan = [due(r) ? (r.terakhir ? `Rotasi: terakhir diuji Lini 3 ${r.terakhir}` : 'Rotasi: belum pernah diuji Lini 3') : 'Sampel acak']
    })
  return rows.map(({ key, ...r }) => ({
    ...r,
    alasan: r.alasan.length ? r.alasan : [key ? 'Mengandalkan hasil Lini 2' : 'Bukan key control'],
    uji: r.locked || (r.override ? r.override.uji === 'Ya' : r.wajib || r.acak),
  }))
}

export function selectionChecks(d: Data, m: Mapa, sel: Seleksi) {
  const rows = selectionRows(d, m, sel)
  const errors = rows.filter((r) => r.override && !r.override.alasan.trim()).map((r) => `${r.ctl}: justifikasi perubahan usulan sistem wajib diisi.`)
  if (!rows.some((r) => r.uji)) errors.push('Belum ada kontrol yang dipilih untuk diuji Lini 3.')
  const unverified = inScopeOf(m).filter((c) => !liniDataOf(d, m.id, c)?.verifiedBy).length
  return {
    errors,
    warnings: unverified ? [`${unverified} kontrol belum diverifikasi KTA pada Data Lini 1 & 2; usulan sistem bisa berubah setelah verifikasi.`] : [],
  }
}

export function createSelection(d: Data, m: Mapa) {
  const suffix = m.id.replace(/^MAPA-/, '')
  const rec: Seleksi = {
    id: `SEL-${suffix}`,
    nomor: `SEL/${suffix.replace('-', '/ICOFR/')}`,
    mapa: m.id,
    project: m.project,
    acakPct: 10,
    rotasiTahun: 2,
    pilih: {},
    approved: [],
    status: 'New',
    step: -1,
    history: [],
  }
  d.seleksi.push(rec)
  pushHistory(d, rec, 'Create', `Usulan pemilihan kontrol uji ${m.nomor}`)
  return rec
}
