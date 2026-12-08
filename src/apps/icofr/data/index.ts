import { configureStore, store as baseStore, useData as useBaseData, type Store } from '../../../lib/store'
import type { BaseData, Session } from '../../../lib/types'
import seedJson from './seed.json'
import type { Pat, SeedData } from './types'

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

configureStore({
  key: 'ams-icofr-proto-v19',
  seed: seedJson as unknown as BaseData,
  config: ['roles', 'users', 'workflows', 'wfCollections', 'lov', 'milestoneNames', 'todPoints'],
  defaultRole: 'ATA',
  migrate: onePatPerYear,
})

export const useData = () => useBaseData() as unknown as Data

export const store = baseStore as unknown as Store<Data>
