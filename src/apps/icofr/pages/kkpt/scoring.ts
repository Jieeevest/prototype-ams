import type { Data } from '../../data'
import type { Kkpt, KkptDampak, KkptKemungkinan, KkptRisikoObs } from '../../data/types'

export const SCALE = ['Sangat Rendah', 'Rendah', 'Sedang', 'Tinggi', 'Sangat Tinggi']

export const CONFIRMED = 'Telah Terkonfirmasi'

export const NON_FINANCIAL_ASPECTS = ['Reputasi', 'Regulasi', 'Pelayanan', 'Strategis']

export interface Dampak extends Omit<KkptDampak, 'aspek' | 'rinci'> {
  aspek?: Record<string, string | undefined>
  rinci?: Record<string, { skor?: string; uraian?: string } | undefined>
}

export const asDampak = (dampak?: KkptDampak): Dampak => ({ ...dampak }) as Dampak

export const levelScore = (label?: string) => SCALE.indexOf(label ?? '') + 1

export const levelLabel = (score: number) => (score >= 1 ? SCALE[Math.min(5, Math.round(score)) - 1] : '')

function likelihoodBand(pct: number) {
  return pct <= 0 ? 0 : pct <= 10 ? 1 : pct <= 25 ? 2 : pct <= 50 ? 3 : pct <= 80 ? 4 : 5
}

function likelihood(tipeDefisiensi: string, k: Partial<KkptKemungkinan>) {
  const pct = k.sampel ? ((k.bermasalah ?? 0) / k.sampel) * 100 : 0
  return tipeDefisiensi === 'OD'
    ? { pct, score: k.skorManual ?? 0, manual: true }
    : { pct, score: likelihoodBand(pct), manual: false }
}

function financialScore(d: Dampak) {
  const loss = d.totalKerugian ?? 0
  if (loss <= 0) return 0
  if ((d.pendapatan ?? 0) > 0) {
    const pct = (loss / d.pendapatan!) * 100
    return pct <= 1 ? 1 : pct <= 2.5 ? 2 : pct <= 5 ? 3 : pct <= 10 ? 4 : 5
  }
  if ((d.upahPokok ?? 0) > 0) {
    const ratio = loss / d.upahPokok!
    return ratio <= 1 ? 1 : ratio <= 3 ? 2 : ratio <= 6 ? 3 : ratio <= 12 ? 4 : 5
  }
  return 0
}

const averageScore = (a: number, b: number) => (a && b ? (a + b) / 2 : a || b)

function categoryOf(impact: number, likelihoodScore: number) {
  if (!impact) return ''
  const avg = (impact + likelihoodScore) / 2
  return avg >= 3.5 ? 'Major' : avg >= 2.5 ? 'Moderate' : 'Minor'
}

export function assess(
  rec: Pick<Kkpt, 'tipeDefisiensi' | 'kategori'>,
  dampak: Dampak,
  kemungkinan: KkptKemungkinan,
  dcp: boolean,
) {
  const jenis = dampak.jenis ?? []
  const nonFinJenis = jenis.filter((j) => j !== 'Keuangan')
  const fin = jenis.includes('Keuangan') ? financialScore(dampak) : 0
  const nonFin = nonFinJenis.length
    ? Math.max(
        0,
        ...NON_FINANCIAL_ASPECTS.map((a) => levelScore(dampak.aspek?.[a])),
        ...nonFinJenis.map((j) => levelScore(dampak.rinci?.[j]?.skor)),
      )
    : 0
  const impact = averageScore(fin, nonFin)
  const lk = likelihood(rec.tipeDefisiensi, kemungkinan)
  return { fin, nonFin, impact, lk, kategori: dcp ? '' : categoryOf(impact, lk.score) || rec.kategori, nonFinJenis }
}

export const categoryLabel = (rec: Kkpt, dcp: boolean) =>
  dcp ? 'Tidak berlaku (DCP)' : assess(rec, asDampak(rec.dampak), rec.kemungkinan ?? {}, dcp).kategori

export const testLabel = (tipeDefisiensi: string) =>
  tipeDefisiensi === 'OD' ? 'Pengujian Rancangan (ToD)' : 'Pengujian Operasi (ToE)'

const sequence = (nomor: string) => +(nomor.split('/')[1] ?? 0) || 0

export function previousFinding(
  all: Array<Pick<Kkpt, 'id' | 'nomor' | 'ctl' | 'lokasi'> & { status?: string }>,
  rec: Pick<Kkpt, 'id' | 'nomor' | 'ctl' | 'lokasi'>,
  riskOf: (ctl: string) => string | undefined,
) {
  const seq = sequence(rec.nomor)
  const risk = riskOf(rec.ctl)
  return all
    .filter((o) => o.id !== rec.id && sequence(o.nomor) < seq && sequence(o.nomor) >= seq - 3 && o.lokasi === rec.lokasi)
    .filter((o) => o.ctl === rec.ctl || (!!risk && riskOf(o.ctl) === risk))
    .sort((a, b) => sequence(b.nomor) - sequence(a.nomor))[0]
}

export const halfSamplesFailed = (sampel?: number, bermasalah?: number) => !!sampel && (bermasalah ?? 0) / sampel >= 0.5

export function observationRisk(obs: KkptRisikoObs, half: boolean) {
  const count = [obs.a, obs.b, half].filter(Boolean).length
  const computed = count === 3 ? 'High' : count === 2 ? 'Medium' : 'Low'
  const overridden = !!obs.override && obs.override !== computed && !!obs.just?.trim()
  return { level: overridden ? obs.override : computed, computed, overridden }
}

export const isRegionalOffice = (lokasi: string) => /^(Regional Office|Kantor Wilayah|RO\b)/i.test(lokasi.trim())

export const temasOf = (d: Data) => d.tema ?? []
