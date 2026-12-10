import { nowStamp } from '../../lib/format'
import type { Data } from './data'
import type { Control, Mapa, RcmRecords, RcmVersion } from './data/types'
import { PROTOTYPE_DATE } from './lookups'

type Rec = { id: string; active?: string }
type Coll = keyof RcmRecords

const COLLS: Coll[] = ['subCycles', 'businessProcesses', 'risks', 'controls']
const ON = (r: Rec) => r.active === 'Aktif'

export function recordsOf(d: Data, seg: string, all = false): RcmRecords {
  const live = <T extends Rec>(list: T[]) => (all ? list : list.filter(ON))
  const subCycles = live(d.subCycles.filter((s) => s.bc === seg))
  const businessProcesses = live(d.businessProcesses.filter((b) => subCycles.some((s) => s.id === b.sc)))
  const inSeg = (bp: string) => businessProcesses.some((b) => b.id === bp)
  return {
    subCycles,
    businessProcesses,
    risks: live(d.risks.filter((r) => r.bps.some(inSeg))),
    controls: live(d.controls.filter((c) => inSeg(c.bp))),
  }
}

export const versionsOf = (d: Data, seg: string) =>
  (d.rcmVersions ?? []).filter((v) => v.segmen === seg).sort((a, b) => b.versi - a.versi)

export const currentRcm = (d: Data, seg: string) => versionsOf(d, seg).find((v) => v.status === 'Berlaku')

export const pendingRcm = (d: Data, mapa: string) => (d.rcmVersions ?? []).filter((v) => v.status === 'Usulan' && v.mapa === mapa)

export const lastUpdate = (d: Data, seg: string) => {
  const v = currentRcm(d, seg)
  return v ? v.effectiveAt ?? v.at : undefined
}

export type RcmChange = { kind: 'Proses' | 'Sub-proses' | 'Risiko' | 'Kontrol'; id: string; name: string; change: 'Baru' | 'Dihapus' | 'Berubah'; fields: string[] }

const KIND: Record<Coll, RcmChange['kind']> = { subCycles: 'Proses', businessProcesses: 'Sub-proses', risks: 'Risiko', controls: 'Kontrol' }

const FIELDS: Record<Coll, Array<[string, (r: never) => unknown]>> = {
  subCycles: [['Nama', (r: { name: string }) => r.name]],
  businessProcesses: [
    ['Nama', (r: { name: string }) => r.name],
    ['Proses', (r: { sc: string }) => r.sc],
  ],
  risks: [
    ['Pernyataan risiko', (r: { desc: string }) => r.desc],
    ['Penilaian', (r: { rating?: string }) => r.rating],
    ['Fraud', (r: { fraudRisk?: string }) => r.fraudRisk],
  ],
  controls: [
    ['Nama', (c: Control) => c.name],
    ['Sifat', (c: Control) => c.nature],
    ['Tipe', (c: Control) => c.type],
    ['Frekuensi', (c: Control) => c.frequency],
    ['Key', (c: Control) => c.key],
    ['Risiko', (c: Control) => c.risks],
    ['Atribut', (c: Control) => c.attributes.map((a) => a.desc)],
    ['Dokumen pendukung', (c: Control) => c.attributes.map((a) => a.docs ?? [])],
  ],
}

const label = (r: Rec) => (r as { name?: string; desc?: string }).name ?? (r as { desc?: string }).desc ?? r.id

export function diffRcm(now: RcmRecords, next: RcmRecords) {
  const changes: RcmChange[] = []
  let same = 0
  for (const coll of COLLS) {
    const a = now[coll] as Rec[]
    const b = next[coll] as Rec[]
    for (const r of b) {
      const old = a.find((x) => x.id === r.id)
      if (!old) {
        changes.push({ kind: KIND[coll], id: r.id, name: label(r), change: 'Baru', fields: [] })
        continue
      }
      const fields = FIELDS[coll].filter(([, get]) => JSON.stringify(get(old as never)) !== JSON.stringify(get(r as never))).map(([f]) => f)
      if (fields.length) changes.push({ kind: KIND[coll], id: r.id, name: label(r), change: 'Berubah', fields })
      else same++
    }
    for (const r of a) if (!b.some((x) => x.id === r.id)) changes.push({ kind: KIND[coll], id: r.id, name: label(r), change: 'Dihapus', fields: [] })
  }
  return { changes, same }
}

export const countOf = (changes: RcmChange[], change: RcmChange['change']) => changes.filter((c) => c.change === change).length

function simulateFile(d: Data, seg: string, versi: number): { records: RcmRecords; rejected: number } {
  const next = structuredClone(recordsOf(d, seg))
  const kode = d.businessCycles.find((b) => b.id === seg)?.kode ?? seg
  const ctls = next.controls.filter((c) => c.nature !== 'Pengendalian Otomatis')
  const [first, second, third] = ctls
  if (first) {
    first.attributes.push({
      id: `${first.id}-A${first.attributes.length + 1}`,
      desc: 'Bukti pelaksanaan kontrol disimpan di repositori unit dan dapat ditelusuri',
      docs: ['Log repositori dokumen unit'],
    })
  }
  if (second) {
    second.frequency = second.frequency === 'Bulanan' ? 'Mingguan' : 'Bulanan'
    if (second.attributes[0]) second.attributes[0] = { ...second.attributes[0], docs: [...(second.attributes[0].docs ?? []), 'Formulir checklist reviu'] }
  }
  const risk = next.risks[0]
  if (risk) risk.rating = risk.rating === 'Rendah' ? 'Sedang' : 'Rendah'
  const gone = ctls.at(-1)
  if (gone && ctls.length > 3) next.controls = next.controls.filter((c) => c.id !== gone.id)
  if (third) {
    const bp = next.businessProcesses.find((b) => b.id === third.bp)
    const id = `MC.${seg}.V${versi}`
    next.controls.push({
      ...structuredClone(third),
      id,
      name: `Reviu supervisor atas ${(bp?.name ?? third.name).toLowerCase()}`,
      frequency: 'Bulanan',
      type: 'Detective',
      key: 'Tidak',
      attributes: [
        { id: `${id}-A1`, desc: 'Supervisor mereviu sampel transaksi bulan berjalan dan mencatat hasilnya', docs: ['Kertas kerja reviu supervisor', 'Daftar sampel transaksi'] },
        { id: `${id}-A2`, desc: 'Temuan reviu ditindaklanjuti sebelum akhir bulan berikutnya', docs: ['Log tindak lanjut temuan'] },
      ],
      status: 'Approved',
      active: 'Aktif',
      history: [],
      nomor: `KTR-${kode}-V${versi}`,
      rcmCode: `${kode}.C.V${versi}`,
      changeStatus: 'Baru',
    } as Control)
  }
  const rejected = next.controls.filter((c) => c.key !== 'Ya').length
  next.controls = next.controls.filter((c) => c.key === 'Ya')
  return { records: next, rejected }
}

export function proposeRcm(d: Data, seg: string, file: string, bpm: string, by: string, mapa?: string): RcmVersion {
  const cur = currentRcm(d, seg)
  const versi = Math.max(0, ...versionsOf(d, seg).map((v) => v.versi)) + 1
  const kode = d.businessCycles.find((b) => b.id === seg)?.kode ?? seg
  const sim = simulateFile(d, seg, versi)
  return {
    id: `${seg}-v${versi}`,
    segmen: seg,
    versi,
    nomor: `RCM/${kode}/${PROTOTYPE_DATE.slice(0, 4)}/${String(versi).padStart(2, '0')}`,
    tanggal: PROTOTYPE_DATE,
    file,
    bpm,
    rejected: sim.rejected,
    status: 'Usulan',
    by,
    at: nowStamp(),
    mapa,
    base: cur?.versi,
    records: sim.records,
  }
}

export function stageRcm(d: Data, version: RcmVersion) {
  for (const v of d.rcmVersions) if (v.status === 'Usulan' && v.segmen === version.segmen && v.mapa === version.mapa) v.status = 'Dibatalkan'
  d.rcmVersions.push(version)
}

function apply(d: Data, version: RcmVersion) {
  const seg = version.segmen
  const cur = currentRcm(d, seg)
  if (cur) {
    cur.records = structuredClone(recordsOf(d, seg))
    cur.status = 'Diganti'
  }
  const now = recordsOf(d, seg)
  const next = version.records ?? now
  for (const coll of COLLS) {
    const list = d[coll] as Rec[]
    for (const rec of next[coll] as Rec[]) {
      const at = list.findIndex((x) => x.id === rec.id)
      const copy = { ...structuredClone(rec), active: 'Aktif' }
      if (at < 0) list.push(copy)
      else list[at] = copy
    }
    for (const rec of now[coll] as Rec[]) if (!(next[coll] as Rec[]).some((x) => x.id === rec.id)) rec.active = 'Tidak Aktif'
  }
  version.status = 'Berlaku'
  version.effectiveAt = nowStamp()
  delete version.records
  const bc = d.businessCycles.find((b) => b.id === seg)
  if (bc) Object.assign(bc, { rcmNomor: version.nomor, rcmTanggal: version.tanggal, rcmVersi: `v${version.versi}`, rcmFile: version.file, rcmBpm: version.bpm })
}

export function fillRcmBpm(d: Data) {
  for (const v of d.rcmVersions ?? []) {
    if (v.bpm) continue
    const kode = d.businessCycles.find((b) => b.id === v.segmen)?.kode ?? v.segmen
    v.bpm = `BPM-${kode}-v${v.versi}.pdf`
  }
  for (const b of d.businessCycles) {
    const cur = currentRcm(d, b.id)
    if (cur && !b.rcmBpm) b.rcmBpm = cur.bpm
  }
}

export function applyPendingRcm(d: Data, mapa: Mapa) {
  const pending = pendingRcm(d, mapa.id)
  pending.forEach((v) => apply(d, v))
  return pending
}

export function restoreRcm(d: Data, from: RcmVersion, by: string) {
  const versi = Math.max(...versionsOf(d, from.segmen).map((v) => v.versi)) + 1
  const version: RcmVersion = {
    ...structuredClone(from),
    id: `${from.segmen}-v${versi}`,
    versi,
    status: 'Usulan',
    by,
    at: nowStamp(),
    mapa: undefined,
    base: currentRcm(d, from.segmen)?.versi,
    note: `Pemulihan dari v${from.versi}`,
  }
  d.rcmVersions.push(version)
  apply(d, version)
  return version
}
