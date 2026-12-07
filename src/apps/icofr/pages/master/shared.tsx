import {
  listed,
  records,
  type Entity as BaseEntity,
  type FieldDef as BaseFieldDef,
  type MapDef as BaseMapDef,
  type MdRecord,
  type SectionDef as BaseSectionDef,
} from '../../../../components/master/config'
import { isActive, nameOf, text } from '../../../../lib/records'
import { type Data } from '../../data'
import { controlLineage } from '../../lookups'

export { isActive, listed, nameOf, records, text }
export type { ChildGroup, DraftGet, DraftSet, MdRecord, Opt } from '../../../../components/master/config'
export type Entity = BaseEntity<Data>
export type FieldDef = BaseFieldDef<Data>
export type MapDef = BaseMapDef<Data>
export type SectionDef = BaseSectionDef<Data>
export type MdKey = 'bc' | 'sc' | 'bp' | 'risk' | 'ctl' | 'fsli' | 'it' | 'div' | 'uk' | 'user'

export const asList = <T = string,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])

export const rupiahId = (value: number) => `Rp${value.toLocaleString('id-ID')}`

export function classOf(icofr: boolean, level: string, nature: string) {
  return icofr ? (level === 'ITGC' ? 'ITGC' : nature === 'Pengendalian Otomatis' ? 'ITAC' : 'ICOFR') : 'Non-ICOFR'
}

export function inherentRating(impact: number, likelihood: number) {
  return !impact || !likelihood
    ? '-'
    : (['', 'Low', 'Low to Moderate', 'Moderate', 'Moderate to High', 'High'][Math.round((impact + likelihood) / 2)] ?? '-')
}

export function isIcofr(d: Data, ctl: object) {
  const { risks: ids, risk } = ctl as MdRecord
  const risks = records(d, 'risks').filter((r) => asList(ids ?? [risk]).includes(r.id))
  return !risks.length || risks.some((r) => r.icofrRisk !== 'N')
}

export const controlClass = (d: Data, ctl: object) =>
  classOf(isIcofr(d, ctl), text((ctl as MdRecord).level), text((ctl as MdRecord).nature))

export function controlsOfDivision(d: Data, divisionId: string) {
  const units = records(d, 'unitKerja').filter((u) => u.parent === divisionId).map((u) => u.id)
  return listed(d, 'controls')
    .filter((c) => c.businessUnit === divisionId || asList(c.unitKerja).some((u) => units.includes(u)))
    .map((c) => c.id)
}

export function lineageLabel(d: Data, bpId: string) {
  const bp = records(d, 'businessProcesses').find((b) => b.id === bpId)
  const sc = bp && records(d, 'subCycles').find((s) => s.id === bp.sc)
  const bc = sc && records(d, 'businessCycles').find((b) => b.id === sc.bc)
  return (
    [bc, sc, bp]
      .filter((r): r is MdRecord => !!r)
      .map((r) => `${r.id} ${text(r.name)}`)
      .join(' > ') || '-'
  )
}

export const ITGC_DOMAINS: Array<[string, string]> = [
  ['OPS-01', 'Akses ke Program dan Data'],
  ['OPS-02', 'Perubahan Program'],
  ['OPS-03', 'Operasional Komputer'],
]

export const processOf = (d: Data, ctl: { bp: string }) => d.businessProcesses.find((b) => b.id === ctl.bp)

export function controlResult(d: Data, ctlId: string) {
  const tests = d.kke.filter((k) => k.ctl === ctlId && k.hasil !== 'Belum Diuji')
  return (tests.find((k) => k.kind === 'ToE') ?? tests.find((k) => k.kind === 'ToD'))?.hasil ?? 'Belum Diuji'
}

export function itgcCoverage(d: Data) {
  const itgc = d.controls.filter((c) => c.level === 'ITGC')
  const dom: Record<string, { id: string; name: string; ctls: typeof itgc; apps: string[]; all: boolean; status: string }> = {}
  for (const [id, name] of ITGC_DOMAINS) {
    const ctls = itgc.filter((c) => processOf(d, c)?.sc === id)
    const results = ctls.map((c) => controlResult(d, c.id))
    const apps: string[] = []
    for (const c of ctls) {
      for (const app of processOf(d, c)?.apps ?? []) {
        if (!apps.includes(app)) apps.push(app)
      }
    }
    dom[id] = {
      id,
      name,
      ctls,
      apps,
      all: id === 'OPS-01',
      status: results.includes('Tidak Efektif') ? 'Tidak Efektif' : results.includes('Efektif') ? 'Efektif' : 'Belum Diuji',
    }
  }
  const reliant = d.controls.filter((c) => c.level !== 'ITGC' && (c.scope === 'ITAC' || /ITDM|Otomatis/.test(c.nature ?? '')))
  const appsOf = (ctl: { bp: string }) => processOf(d, ctl)?.apps ?? []
  const covers = (domain: string, app: string) => dom[domain].all || dom[domain].apps.includes(app)
  const appIds: string[] = []
  for (const c of reliant) {
    for (const app of appsOf(c)) {
      if (!appIds.includes(app)) appIds.push(app)
    }
  }
  return {
    dom,
    reliant,
    appIds,
    appsOf,
    covers,
    impact: (ctl: { bp: string }): [string, 'amber' | 'grey' | 'green'] => {
      const statuses: string[] = []
      for (const app of appsOf(ctl)) {
        for (const [id] of ITGC_DOMAINS) {
          if (covers(id, app)) statuses.push(dom[id].status)
        }
      }
      return statuses.includes('Tidak Efektif')
        ? ['Perlu prosedur alternatif', 'amber']
        : statuses.includes('Belum Diuji') || !statuses.length
          ? ['Menunggu hasil ITGC', 'grey']
          : ['Dapat diandalkan', 'green']
    },
    appName: (id: string) => (d.itAssets ?? []).find((a) => a.id === id)?.name ?? id,
  }
}

export { controlLineage }
