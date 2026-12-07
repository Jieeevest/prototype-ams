import { configureStore, store as baseStore, useData as useBaseData, type Store } from '../../../lib/store'
import type { BaseData, Session } from '../../../lib/types'
import seedJson from './seed.json'
import type { SeedData } from './types'

export type Data = SeedData & { session?: Session }

configureStore({
  key: 'ams-icofr-proto-v12',
  seed: seedJson as unknown as BaseData,
  config: ['roles', 'users', 'workflows', 'wfCollections', 'lov', 'milestoneNames', 'todPoints'],
  defaultRole: 'ATA',
})

export const useData = () => useBaseData() as unknown as Data

export const store = baseStore as unknown as Store<Data>
