import { ListView } from '../../../components/list/ListView'
import { LinkButton } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { InfoPopover } from '../../../components/ui/InfoPopover'
import { ListPage } from '../../../components/ui/PageHeader'
import { useData } from '../data'
import { KesiapanExplain } from '../KesiapanBadge'
import { KESIAPAN_STATUSES, KESIAPAN_TONE, kesiapan, liniDataOf, type KesiapanStatus } from '../kesiapan'
import { controlOf } from '../kke'
import { mapaOfProject, useActiveProject } from '../project'
import { RetestProposals } from './mapa/LiniData'

export function KesiapanList() {
  const d = useData()
  const project = useActiveProject(d)
  const mapa = mapaOfProject(d, project?.id)
  const rows = (mapa?.controls ?? []).map((c) => {
    const info = kesiapan(d, mapa!.id, c.ctl)
    const lini = liniDataOf(d, mapa!.id, c.ctl)
    return {
      id: c.ctl,
      ctl: c.ctl,
      name: controlOf(d, c.ctl)?.name ?? c.ctl,
      auditor: c.auditor,
      info,
      klasifikasi: lini?.klasifikasi || '-',
      key: lini?.key || '-',
      verified: lini?.verifiedBy ? 'Terverifikasi' : lini ? 'Menunggu KTA' : 'Belum diinput',
    }
  })
  return (
    <ListPage
      kicker={`2 · Fieldwork · ${project?.name ?? 'Semua project'}`}
      title="Kesiapan Uji"
      sub="Whether each control of the MAPA can be tested yet, decided from the Lini 1 and Lini 2 data. Open the ⓘ for the rule applied and what is missing."
      actions={
        mapa && (
          <LinkButton href={`/icofr/mapa/${mapa.id}?step=lini`} icon={<Icon name="nv-memo" size={20} />}>
            Data Lini 1 & 2
          </LinkButton>
        )
      }
    >
      <ListView
        id="kesiapan"
        rows={rows}
        fields={[
          { k: 'ctl', label: 'Kontrol', get: (r) => r.ctl },
          { k: 'name', label: 'Nama kontrol', get: (r) => r.name },
          {
            k: 'status',
            label: 'Kesiapan uji',
            type: 'enum',
            order: KESIAPAN_STATUSES,
            get: (r) => r.info.status,
            tone: (v) => KESIAPAN_TONE[v as KesiapanStatus],
          },
          { k: 'klasifikasi', label: 'Klasifikasi', type: 'enum', get: (r) => r.klasifikasi },
          { k: 'key', label: 'Key control', type: 'enum', get: (r) => r.key },
          { k: 'verified', label: 'Verifikasi KTA', type: 'enum', get: (r) => r.verified },
        ]}
        noun={['kontrol', 'kontrol']}
        pins={['status']}
        href={() => (mapa ? `/icofr/mapa/${mapa.id}?step=lini` : undefined)}
        card={(r) => ({
          code: r.ctl,
          title: r.name,
          sub: r.info.rule,
          icon: 'nv-test',
          status: ['status'],
          tags: ['klasifikasi'],
          facts: [
            ['Key control', r.key],
            ['Verifikasi', r.verified],
            ['Kurang', r.info.missing.join('; ') || '-'],
          ],
          actions: (
            <InfoPopover label={`Penjelasan kesiapan uji ${r.ctl}`} title={`${r.ctl}: ${r.info.status}`} placement="bottom end">
              <KesiapanExplain info={r.info} />
            </InfoPopover>
          ),
        })}
        empty={mapa ? 'No control in this MAPA.' : 'This project has no MAPA yet.'}
      />
      {mapa && <RetestProposals mapaId={mapa.id} />}
    </ListPage>
  )
}
