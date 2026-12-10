import { configureStore, store as baseStore, useData as useBaseData, type Store } from '../../../lib/store'
import type { BaseData, Session } from '../../../lib/types'
import { DCP_REPORTS, dcpLaporan, dcpReportOf, syncKkpa } from '../kke'
import { fillRcmBpm } from '../rcm'
import seedJson from './seed.json'
import type { LingkupMapa, Pat, SeedData, Settings } from './types'

export type Data = SeedData & { session?: Session }

function onePatPerYear(data: BaseData) {
  const d = data as unknown as Data
  const byYear = new Map<string, Pat>()
  for (const pat of [...d.pat].sort((a, b) => a.nomor.localeCompare(b.nomor))) {
    const keep = byYear.get(pat.periode)
    if (!keep) {
      byYear.set(pat.periode, pat)
      continue
    }
    keep.scope = [...new Set([...keep.scope, ...pat.scope])]
    keep.projects = [...(keep.projects ?? []), ...(pat.projects ?? [])]
    if (pat.manningInput) keep.manningInput = { ...pat.manningInput, ...keep.manningInput }
    for (const p of d.projects) if (p.pat === pat.id) p.pat = keep.id
    for (const m of d.mapa) if (m.pat === pat.id) m.pat = keep.id
  }
  d.pat = d.pat.filter((p) => byYear.get(p.periode) === p)
}

const OLD_CYCLES: Record<string, { all: string[]; main: string }> = {
  KR: { all: ['MIK', 'RSM', 'KON', 'KOR'], main: 'KOR' },
  DJS: { all: ['CDP', 'TFI'], main: 'CDP' },
  KA: { all: ['FRP', 'TRE'], main: 'FRP' },
  MAT: { all: ['FAS'], main: 'FAS' },
  OPS: { all: ['ITG'], main: 'ITG' },
}

function cyclesToSegments(data: BaseData) {
  const d = data as unknown as Data
  if (!d.businessCycles.some((b) => b.id in OLD_CYCLES)) return
  const seed = seedJson as unknown as Data
  d.businessCycles = structuredClone(seed.businessCycles)
  d.lov.icofrSiklus = [...seed.lov.icofrSiklus]
  d.processSummary = structuredClone(seed.processSummary)
  const segOfSc = new Map(seed.subCycles.map((s) => [s.id, s.bc]))
  for (const s of d.subCycles) s.bc = segOfSc.get(s.id) ?? OLD_CYCLES[s.bc]?.main ?? s.bc
  for (const a of d.au) a.cycles = [...new Set(a.cycles.flatMap((c) => OLD_CYCLES[c]?.all ?? [c]))]
  for (const k of d.kkpe) {
    k.segmen = OLD_CYCLES[k.segmen]?.main ?? k.segmen
    for (const f of k.fin) f.bc = OLD_CYCLES[f.bc]?.main ?? f.bc
  }
  const seedCtl = new Map(seed.controls.map((c) => [c.id, c]))
  for (const c of d.controls) {
    const from = seedCtl.get(c.id)
    if (!from) continue
    ;(c as { siklus?: string }).siklus = (from as { siklus?: string }).siklus
    c.attributes = c.attributes.map((a, i) => (from.attributes[i]?.docs ? { ...a, docs: from.attributes[i].docs } : a))
  }
  for (const m of d.mapa) {
    if (m.lingkup) continue
    const segs = [...new Set(m.scope.map((sc) => d.subCycles.find((s) => s.id === sc)?.bc).filter((x): x is string => !!x))]
    m.lingkup = segs.flatMap((segmen): LingkupMapa[] =>
      segmen === 'ITG' ? [{ jenis: 'ITGC', segmen }] : [{ jenis: 'PLC', segmen }, { jenis: 'ITAC', segmen }],
    )
  }
}

function placeAt<T extends { id: string }>(list: T[], anchor: string, recs: T[]) {
  const at = list.findIndex((x) => x.id === anchor)
  const rest = list.filter((x) => !recs.some((r) => r.id === x.id))
  rest.splice(at < 0 ? rest.length : at, 0, ...recs)
  return rest
}

function tradeFinance(data: BaseData) {
  const d = data as unknown as Data
  if (d.subCycles.some((s) => s.id === 'TFI-01')) return
  const seed = seedJson as unknown as Data
  const scs = seed.subCycles.filter((s) => s.bc === 'TFI')
  const bps = seed.businessProcesses.filter((b) => scs.some((s) => s.id === b.sc))
  const keep = <T extends { id: string; name: string; desc?: string }>(list: T[], rec: T) => {
    const cur = list.find((x) => x.id === rec.id)
    return cur ? { ...cur, name: rec.name, desc: rec.desc } : structuredClone(rec)
  }
  d.subCycles = placeAt(d.subCycles, 'DJS-03', scs.map((s) => keep(d.subCycles, s)))
  d.businessProcesses = placeAt(d.businessProcesses, 'DJS-03-01', bps.map((b) => ({ ...keep(d.businessProcesses, b), sc: b.sc })))
  const inTf = (bp: string) => bps.some((b) => b.id === bp)
  d.risks.push(...seed.risks.filter((r) => r.bps.some(inTf) && !d.risks.some((x) => x.id === r.id)).map((r) => structuredClone(r)))
  d.controls.push(...seed.controls.filter((c) => inTf(c.bp) && !d.controls.some((x) => x.id === c.id)).map((c) => structuredClone(c)))
  const names = new Map(seed.controls.map((c) => [c.id, c as { proses?: string; subproses?: string }]))
  for (const c of d.controls.filter((c) => c.bp === 'DJS-03-01')) Object.assign(c, { proses: names.get(c.id)?.proses, subproses: names.get(c.id)?.subproses })
  const added = scs.map((s) => s.id).filter((id) => id !== 'DJS-03')
  for (const p of d.pat) if (p.scope.includes('DJS-03')) p.scope = [...p.scope, ...added.filter((id) => !p.scope.includes(id))]
}

function rcmVersions(data: BaseData) {
  const d = data as unknown as Data
  if (d.rcmVersions) return
  const seed = seedJson as unknown as Data
  d.rcmVersions = structuredClone(seed.rcmVersions)
  for (const b of d.businessCycles) {
    const from = seed.businessCycles.find((x) => x.id === b.id)
    if (from) Object.assign(b, { rcmVersi: from.rcmVersi, rcmFile: from.rcmFile })
  }
}

const shiftYear = (at: string, by: number) => `${Number(at.slice(0, 4)) + by}${at.slice(4)}`

function planningDates(data: BaseData) {
  const d = data as unknown as Data
  const pat26 = d.pat.find((p) => p.id === 'PAT-2026-01')
  if (!pat26?.history.some((h) => h.at.startsWith('2026-11'))) return
  for (const h of pat26.history) if (h.at.startsWith('2026-11')) h.at = shiftYear(h.at, -1)
  for (const h of d.pat.find((p) => p.id === 'PAT-2028-01')?.history ?? [])
    if (h.at.startsWith('2026-11')) h.at = `2027-09-${String(Number(h.at.slice(8, 10)) - 10).padStart(2, '0')}${h.at.slice(10)}`
  for (const m of d.mapa)
    if (m.id.startsWith('MAPA-2026-')) for (const h of (m as { history?: Array<{ at: string }> }).history ?? []) if (h.at < '2027-04') h.at = shiftYear(h.at, -1)
}

const OUT_OF_KEY_REASON = 'Bukan key control menurut Data Lini 1 & 2: tidak diuji'

function everyControlIsKey(data: BaseData) {
  const d = data as unknown as Omit<Data, 'settings'> & { settings?: Settings; seleksi?: unknown }
  delete d.seleksi
  for (const l of d.liniData) delete (l as { key?: string }).key
  for (const m of d.mapa)
    for (const c of m.controls) if (c.justifikasi === OUT_OF_KEY_REASON) c.justifikasi = 'Di luar ruang lingkup pengujian MAPA'
  // settings is not in the seed, so data without it predates SR 500: its Approved MAPAs get working papers for every In Scope control once.
  if (d.settings) return
  d.settings = { kesiapanMode: 'SR500' }
  for (const m of d.mapa) if (m.status === 'Approved') syncKkpa(d as Data, m)
}

// One DCP project per report per PAT: a project without a report, or repeating one, takes the first free report.
// Cells of a report a working paper drops stay in kke.dcp.cells, so switching back shows them again.
function dcpOneReport(data: BaseData) {
  const d = data as unknown as Data
  const taken = new Set<string>()
  for (const p of d.projects) {
    if (p.kind !== 'DCP') continue
    const key = (id?: string) => `${p.pat ?? ''}|${id}`
    if (!p.laporan || taken.has(key(p.laporan))) p.laporan = (DCP_REPORTS.find((r) => !taken.has(key(r.id))) ?? DCP_REPORTS[0]).id
    taken.add(key(p.laporan))
  }
  for (const k of d.kke) {
    if (!k.dcp) continue
    const mapa = d.mapa.find((m) => m.id === d.kkpa.find((x) => x.id === k.kkpa)?.mapa)
    const report = dcpReportOf(d, mapa?.id)
    if (k.dcp.laporan.length === 1 && k.dcp.laporan[0].id === report.id) continue
    const year = d.projects.find((p) => p.id === mapa?.project)?.tahun ?? ''
    k.dcp.laporan = [k.dcp.laporan.find((l) => l.id === report.id) ?? dcpLaporan(report, year)]
  }
}

function migrate(data: BaseData) {
  onePatPerYear(data)
  cyclesToSegments(data)
  tradeFinance(data)
  rcmVersions(data)
  fillRcmBpm(data as unknown as Data)
  planningDates(data)
  everyControlIsKey(data)
  dcpOneReport(data)
}

configureStore({
  key: 'ams-icofr-proto-v19',
  seed: seedJson as unknown as BaseData,
  config: ['roles', 'users', 'workflows', 'wfCollections', 'lov', 'milestoneNames', 'todPoints'],
  defaultRole: 'ATA',
  migrate,
})

export const useData = () => useBaseData() as unknown as Data

export const store = baseStore as unknown as Store<Data>
