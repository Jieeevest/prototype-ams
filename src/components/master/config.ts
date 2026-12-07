import type { ReactNode } from 'react'
import { listed as listedRecords } from '../../lib/records'
import { collection, type Data } from '../../lib/store'
import type { WfRecord } from '../../lib/workflow'

export type MdRecord = WfRecord
export type Opt = string | [string, string]
export type DraftGet = <T = unknown>(key: string, fallback?: T) => T
export type DraftSet = (key: string, value: unknown) => void

export interface FieldDef<D extends Data = Data> {
  k: string
  label: string
  kind: 'text' | 'area' | 'select' | 'multi' | 'date' | 'number'
  auto?: boolean
  required?: boolean
  full?: boolean
  ext?: boolean
  opts?(d: D): Opt[]
  when?(rec: MdRecord, d: D): boolean
  view?(rec: MdRecord, d: D): string
}

export interface MapDef<D extends Data = Data> {
  title: string
  target: string
  one?: boolean
  get(d: D, rec: MdRecord): string[]
  set?(d: D, rec: MdRecord, ids: string[]): void
  parentOf?(d: D, id: string): string | undefined
  required?(rec: MdRecord, d: D): boolean
  filter?(rec: MdRecord, parent: MdRecord): boolean
  when?(rec: MdRecord, d: D): boolean
}

export interface SectionDef<D extends Data = Data> {
  title: string
  fields: FieldDef<D>[]
}

export interface ChildGroup {
  label: string
  ids: string[]
}

export interface Entity<D extends Data = Data> {
  key: string
  coll: string
  title: string
  brd: string
  sop: string
  prefix: string
  source: string
  blank?: Record<string, unknown>
  sections: SectionDef<D>[]
  maps: MapDef<D>[]
  children?(d: D, rec: MdRecord): ChildGroup[]
  reuse?(d: D, rec: MdRecord): string[]
}

export interface MasterDataConfig<D extends Data = Data> {
  entities(): Record<string, Entity<D>>
  base: string
  derive?(d: D, key: string, rec: MdRecord): void
  deriveAll?(d: D): void
  extraSections?(d: D, key: string, rec: MdRecord, edit: boolean, get: DraftGet, set: DraftSet): ReactNode
}

let configured: MasterDataConfig | undefined

export function configureMasterData<D extends Data>(config: MasterDataConfig<D>) {
  configured = config
}

export function masterConfig() {
  if (!configured) throw Error('The master data engine is used before configureMasterData was called.')
  return configured
}

export const masterHref = (key: string, id?: string) =>
  `${masterConfig().base}/${key}${id ? `/${encodeURIComponent(id)}` : ''}`

export const records = (d: object, coll: string) => collection<MdRecord>(d, coll)

export const listed = (d: object, coll: string) => listedRecords<MdRecord>(d, coll)
