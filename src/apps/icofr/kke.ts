import { currentRole } from '../../lib/store'
import type { Data } from './data'
import type { Kke, Kkpa, MapaControl } from './data/types'
import { toeBlockReason } from './kesiapan'

export const isEffective = (hasil?: string | null) => hasil === 'Efektif' || hasil === 'Remediated'

export const isTester = (d: Data) => ['ATA', 'KTA'].includes(currentRole(d))

export const TESTER_ONLY = 'This action is for ATA or KTA. Switch role in the top bar.'

export const mapaControlOf = (d: Data, kkpa: Pick<Kkpa, 'mapa'>, ctl: string): Partial<MapaControl> =>
  d.mapa.find((m) => m.id === kkpa.mapa)?.controls.find((c) => c.ctl === ctl) ?? {}

export const controlOf = (d: Data, id: string) => d.controls.find((c) => c.id === id)

export const canGenerateToe = (tod: Kke) => tod.kind === 'ToD' && tod.toeGenerated !== 'Ya' && !toeBlockReason(tod)

export function nextKkeId(d: Data, kind: 'ToD' | 'ToE') {
  const prefix = kind === 'ToD' ? 'TOD-' : 'TOE-'
  let n = d.kke.filter((k) => k.kind === kind).length + 1
  while (d.kke.some((k) => k.id === prefix + String(n).padStart(4, '0'))) n++
  return prefix + String(n).padStart(4, '0')
}

export function generateToeFrom(d: Data, todId: string) {
  const tod = d.kke.find((k) => k.id === todId)
  if (!tod) return undefined
  return generateToe(d, tod.kkpa, tod.ctl, tod.ata)
}

export function generateToe(d: Data, kkpaId: string, ctl: string, ata: string, extra: Partial<Kke> = {}) {
  const control = controlOf(d, ctl)
  const id = nextKkeId(d, 'ToE')
  const kkpa = d.kkpa.find((k) => k.id === kkpaId)
  const plan = kkpa ? mapaControlOf(d, kkpa, ctl).plan : undefined
  const fromPlan = plan ? { uraianPopulasi: plan.populasi, kriteriaSampel: plan.kriteria, dokumenPendukung: plan.dokumen } : {}
  d.kke.push({
    ...fromPlan,
    id,
    kind: 'ToE',
    kkpa: kkpaId,
    ctl,
    ata,
    populasi: 0,
    teknikSampling: '',
    teknikPengujian: control?.testMethods?.[0] ?? 'Inspeksi',
    lokasi: [],
    interim: { sampel: 0, bermasalah: 0 },
    ye: { sampel: 0, bermasalah: 0 },
    hasil: 'Belum Diuji',
    status: 'New',
    step: -1,
    history: [],
    ...extra,
  })
  const tod = d.kke.find((k) => k.kind === 'ToD' && k.kkpa === kkpaId && k.ctl === ctl && k.status !== 'Canceled')
  if (tod) tod.toeGenerated = 'Ya'
  return id
}
