import type { Data } from './data'
import type { Control, JenisPengendalian } from './data/types'

export const PROTOTYPE_DATE = '2027-09-15'
const DAY = 864e5

export { byId } from '../../lib/records'

export const isKeyControl = (key?: string | null) => key === 'Ya' || key === 'Key Control'

export const nextNo = (list: unknown[], prefix: string, width = 3) => prefix + String(list.length + 1).padStart(width, '0')

type KtaHolder = { kta?: string | null; ktas?: string[]; ktaInisiator?: string | null }

export const ktasOf = (m?: KtaHolder | null) => (m ? (m.ktas?.length ? m.ktas : [m.kta].filter((u): u is string => !!u)) : [])

export const needsInisiator = (m: KtaHolder) => ktasOf(m).length > 1 && !ktasOf(m).includes(m.ktaInisiator ?? '')

export const ktaNames = (d: Data, m?: KtaHolder | null) =>
  ktasOf(m)
    .map((u) => `${names(d).user(u)}${ktasOf(m).length > 1 && u === m?.ktaInisiator ? ' (Inisiator)' : ''}`)
    .join(', ') || '-'

export const names = (d: Data) => ({
  user: (id?: string | null) => d.users.find((u) => u.id === id)?.name ?? id ?? '-',
  bc: (id: string) => d.businessCycles.find((b) => b.id === id)?.name ?? id,
  sc: (id: string) => d.subCycles.find((s) => s.id === id)?.name ?? id,
  asset: (id: string) => d.itAssets.find((a) => a.id === id)?.name ?? id,
  mapaNo: (id: string) => d.mapa.find((m) => m.id === id)?.nomor ?? id,
  kkpaNo: (id: string) => d.kkpa.find((k) => k.id === id)?.nomor ?? id,
  kkptNo: (id: string) => d.kkpt.find((k) => k.id === id)?.nomor ?? id,
  patNo: (id: string) => d.pat.find((p) => p.id === id)?.nomor ?? id,
})

export function elapsedPercent(start?: string | null, end?: string | null) {
  if (!start || !end) return null
  const s = new Date(start).getTime()
  const e = new Date(end).getTime()
  const now = new Date(PROTOTYPE_DATE).getTime()
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return null
  return Math.max(0, Math.min(100, Math.round((100 * (now - s)) / (e - s))))
}

export function daysLeft(deadline?: string | null) {
  if (!deadline) return null
  return Math.round((new Date(deadline).getTime() - new Date(PROTOTYPE_DATE).getTime()) / DAY)
}

export function controlLineage(d: Data, ctlId: string) {
  const ctl = d.controls.find((c) => c.id === ctlId)
  const bp = ctl && d.businessProcesses.find((b) => b.id === ctl.bp)
  const sc = bp && d.subCycles.find((s) => s.id === bp.sc)
  const bc = sc && d.businessCycles.find((b) => b.id === sc.bc)
  return { ctl, bp, sc, bc }
}

export const JENIS_PENGENDALIAN: JenisPengendalian[] = ['PLC', 'ITAC', 'ITGC']

export const ITGC_SEGMEN = 'ITG'

export function segmenOf(d: Data, ctl: Control) {
  const sc = d.subCycles.find((s) => s.id === d.businessProcesses.find((b) => b.id === ctl.bp)?.sc)
  return sc?.bc ?? ''
}

export function jenisOf(d: Data, ctl: Control): JenisPengendalian {
  if (ctl.scope === 'ITGC' || segmenOf(d, ctl) === ITGC_SEGMEN) return 'ITGC'
  return ctl.scope === 'ITAC' || /Otomatis/.test(ctl.nature) ? 'ITAC' : 'PLC'
}
