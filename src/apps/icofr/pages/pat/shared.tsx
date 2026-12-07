import { NameCode, type TableColumn } from '../../../../components/ui/DataTable'
import type { Mapa, Pat, Removal, SubCycle } from '../../data/types'
import type { Data } from '../../data'
import { collection } from '../../../../lib/store'
import type { WfRecord } from '../../../../lib/workflow'

export const PAT_TYPES = ['IT Assurance', 'IT Advisory', 'Non IT', 'ICoFR']
export const REMOVAL_KIND = 'Penghapusan Sub-Cycle PAT'
export const NOTE = 'mt-3 mx-0 mb-0 text-12 text-gray-700'

export const SUBCYCLE_COLUMNS: TableColumn<SubCycle>[] = [
  { id: 'name', header: 'Nama Sub-Cycle', cell: (s) => <NameCode name={s.name} code={s.id} /> },
  { id: 'desc', header: 'Deskripsi Sub-Cycle', cell: (s) => s.desc ?? '' },
]

export const projectsOf = (d: Data, pat: Pat): Mapa[] => d.mapa.filter((m) => m.pat === pat.id)

export const removalsOf = (d: Data, pat: Pat) =>
  collection<Removal & WfRecord>(d, 'removals').filter((r) => r.parent === pat.id && r.kind === REMOVAL_KIND)

export const userOptions = (d: Data, roles: string[]) =>
  d.users.filter((u) => roles.includes(u.role)).map((u): [string, string] => [u.id, u.name])

export const subCyclesOf = (d: Data, ids: string[]) =>
  ids.map((id) => d.subCycles.find((s) => s.id === id)).filter((s): s is SubCycle => !!s)

export const auSubCycleIds = (d: Data) => {
  const cycles = new Set(d.au.filter((a) => a.active === 'Aktif' && a.status === 'Approved').flatMap((a) => a.cycles))
  return d.subCycles.filter((s) => cycles.has(s.bc)).map((s) => s.id)
}

export const scopingStale = (periode: string, tahun: string | number) => +periode - +tahun > 1

export const mapaCovered = (d: Data, pat: Pat) => new Set(projectsOf(d, pat).flatMap((m) => m.scope))

export const mapaOfOtherPats = (d: Data, pat: Pat, kind: string) => {
  const out = new Map<string, string>()
  const ofKind = new Set(d.projects.filter((p) => p.kind === kind).map((p) => p.id))
  for (const m of d.mapa) if (m.pat !== pat.id && ofKind.has(m.project)) for (const sc of m.scope) out.set(sc, m.nomor)
  return out
}

export const isItgcProcess = (d: Data, bpId: string) => {
  const sc = d.subCycles.find((s) => s.id === d.businessProcesses.find((b) => b.id === bpId)?.sc)
  return !!sc && d.au.some((a) => a.type.endsWith(' - ITGC') && a.cycles.includes(sc.bc))
}

export const duplicatesInOtherPats = (d: Data, pat: Pat, scope: string[]) => {
  const others = d.pat.filter((p) => p.id !== pat.id && p.periode === pat.periode)
  return scope.flatMap((sc) => others.filter((p) => p.scope.includes(sc)).map((p) => [sc, p.nomor] as [string, string]))
}
