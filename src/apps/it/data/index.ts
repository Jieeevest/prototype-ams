import { configureStore, store as baseStore, useData as useBaseData, type Store } from '../../../lib/store'
import type { BaseData, Session } from '../../../lib/types'
import { IT_STORE_KEY } from '../meta'
import seedJson from './seed.json'
import type { SeedData } from './types'

export type Data = SeedData & { session?: Session }

configureStore({
  key: IT_STORE_KEY,
  seed: seedJson as unknown as BaseData,
  config: ['roles', 'users', 'workflows', 'wfCollections'],
  defaultRole: 'ATA',
})

export const useData = () => useBaseData() as unknown as Data

export const store = baseStore as unknown as Store<Data>
