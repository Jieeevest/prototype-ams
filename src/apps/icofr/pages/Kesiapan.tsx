import { useSearchParams } from 'react-router'
import { ListPage } from '../../../components/ui/PageHeader'
import { TabPanel, Tabs } from '../../../components/ui/Tabs'
import { Callout, KpiStrip, type KpiTone } from '../../../components/ui/Panels'
import { useData } from '../data'
import { KESIAPAN_STATUSES, kesiapan, liniDataOf, type KesiapanStatus } from '../kesiapan'
import { mapaOfProject, useActiveProject } from '../project'
import { needsSelection, seleksiOf } from '../seleksi'
import { MapaLiniSection } from './mapa/LiniData'
import { MapaSeleksiSection } from './mapa/Seleksi'

const KPI_TONES: Record<KesiapanStatus, KpiTone> = {
  'Siap TOD': 'brand',
  'Siap TOE': 'green',
  Ditunda: 'amber',
  Kuantifikasi: 'red',
  'Tidak diuji': 'deep',
}

export function KesiapanList() {
  const d = useData()
  const [params, setParams] = useSearchParams()
  const linked = d.seleksi.find((s) => s.id === params.get('seleksi'))
  const active = useActiveProject(d)
  const project = linked ? d.projects.find((p) => p.id === linked.project) ?? active : active
  const mapa = linked ? d.mapa.find((m) => m.id === linked.mapa) : mapaOfProject(d, project?.id)
  const tab = params.get('tab') ?? (linked ? 'seleksi' : 'lini')
  const sel = seleksiOf(d, mapa?.id)
  const controls = mapa?.controls ?? []
  const statuses = controls.map((c) => kesiapan(d, mapa!.id, c.ctl).status)
  const unverified = controls.filter((c) => {
    const l = liniDataOf(d, mapa!.id, c.ctl)
    return !l || !l.verifiedBy
  }).length
  return (
    <ListPage
      kicker={`${project?.name ?? 'Semua project'}`}
      title="Kesiapan Uji"
      sub="Lini 1 and Lini 2 data per control, recorded by the ATA and verified by the KTA. Readiness is decided from it. Lini 3 then selects which controls it retests; the rest rely on Lini 2. Open the ⓘ for the rule applied and what is missing."
    >
      {mapa ? (
        <div className="flex flex-col gap-6">
          <KpiStrip
            label="Kesiapan uji per status"
            items={[
              ...KESIAPAN_STATUSES.map((s) => ({
                label: s,
                value: statuses.filter((x) => x === s).length,
                tone: KPI_TONES[s],
              })),
              { label: 'Belum diverifikasi KTA', value: unverified, tone: unverified ? 'amber' : 'green', foot: `dari ${controls.length} kontrol` },
            ]}
          />
          <Tabs
            label="Kesiapan uji"
            items={[
              { id: 'lini', label: 'Data Lini 1 & 2', count: controls.length },
              { id: 'seleksi', label: 'Pemilihan Uji Lini 3', count: needsSelection(mapa) ? sel?.approved.length ?? 0 : undefined },
            ]}
            selectedKey={tab}
            onSelectionChange={(key) => setParams((p) => ({ ...Object.fromEntries(p), tab: String(key) }), { replace: true })}
          >
            <TabPanel id="lini">
              <MapaLiniSection m={mapa} />
            </TabPanel>
            <TabPanel id="seleksi">
              <MapaSeleksiSection m={mapa} />
            </TabPanel>
          </Tabs>
        </div>
      ) : (
        <Callout>This project has no MAPA yet. Readiness starts once the MAPA lists its controls.</Callout>
      )}
    </ListPage>
  )
}
