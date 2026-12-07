import { useState } from 'react'
import { useData } from '../data'
import { InnerLink } from '../fieldwork'
import { daysLeft, names } from '../lookups'
import { DONE_REMEDIATION } from '../workflow'
import { ListView } from '../../../components/list/ListView'
import { Gap } from '../../../components/review/Annotations'
import { LinkButton } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { ListPage } from '../../../components/ui/PageHeader'
import { TabPanel, Tabs } from '../../../components/ui/Tabs'
import { formatDate } from '../../../lib/format'
import { listWorkflow } from '../../../lib/workflow'
import type { FieldSpec } from '../../../lib/query'
import type { Ap, Rekomendasi } from '../data/types'
import { apsOf, picOf } from './rpm/common'
import { DEADLINE_ORDER, DEADLINE_TONE, DaysLeftPill, deadlineBucket } from './rpm/Monitoring'

export { ApDetail } from './rpm/ApDetail'
export { Monitoring } from './rpm/Monitoring'
export { RekDetail } from './rpm/RekDetail'

export function RpmList() {
  const d = useData()
  const n = names(d)
  const [tab, setTab] = useState(() => sessionStorage.getItem('ams-rpm-tab') ?? 'rek')
  const kkptOf = (ap: Ap) => d.rekomendasi.find((r) => r.id === ap.rek)?.kkpt ?? null
  const rekFields: FieldSpec<Rekomendasi>[] = [
    { k: 'id', label: 'ID', get: (r) => r.id },
    { k: 'judul', label: 'Rekomendasi', get: (r) => r.judul },
    { k: 'uraian', label: 'Uraian', get: (r) => r.uraian },
    { k: 'kkpt', label: 'Matriks Defisiensi', type: 'enum', get: (r) => r.kkpt, fmt: (v) => n.kkptNo(String(v)) },
    { k: 'tipe', label: 'Tipe Rekomendasi', type: 'enum', get: (r) => r.tipe },
    { k: 'ap', label: 'Action Plan', type: 'number', get: (r) => apsOf(d, r.id).length },
    { k: 'pic', label: 'Narahubung auditee (PIC)', type: 'enum', get: (r) => r.picOwner },
    { k: 'status', label: 'Status Dokumen', type: 'enum', get: (r) => r.status ?? 'Approved' },
    { k: 'remediasi', label: 'Status Remediasi', type: 'enum', get: (r) => r.remediasi },
  ]
  const apFields: FieldSpec<Ap>[] = [
    { k: 'id', label: 'ID', get: (a) => a.id },
    { k: 'name', label: 'Action Plan', get: (a) => a.name },
    { k: 'desc', label: 'Uraian', get: (a) => a.desc },
    { k: 'rek', label: 'Rekomendasi', type: 'enum', get: (a) => a.rek },
    { k: 'kkpt', label: 'Matriks Defisiensi', type: 'enum', get: kkptOf, fmt: (v) => n.kkptNo(String(v)) },
    { k: 'kategori', label: 'Kategori', type: 'enum', get: (a) => a.kategori },
    { k: 'tenggat', label: 'Tenggat', type: 'date', get: (a) => a.deadline, alias: ['deadline'] },
    { k: 'sisa', label: 'Sisa hari', type: 'number', get: (a) => daysLeft(a.deadline) },
    {
      k: 'due',
      label: 'Deadline',
      type: 'enum',
      order: DEADLINE_ORDER,
      get: deadlineBucket,
      tone: (v) => DEADLINE_TONE[String(v) as keyof typeof DEADLINE_TONE],
    },
    { k: 'pic', label: 'Narahubung auditee', type: 'enum', get: (a) => picOf(d, a) || null },
    { k: 'status', label: 'Status Dokumen', type: 'enum', get: (a) => a.status },
    { k: 'remediasi', label: 'Status Remediasi', type: 'enum', get: (a) => a.remediasi },
  ]
  const selectTab = (key: string) => {
    setTab(key)
    try {
      sessionStorage.setItem('ams-rpm-tab', key)
    } catch {}
  }
  return (
    <ListPage
      kicker="3 · Follow-up"
      title="Recommendations & Action Plans"
      sub={
        <>
          Document status and remediation status are shown apart. <Gap ids={['R-17', 'X-5']} />
        </>
      }
      actions={
        <LinkButton href="/icofr/rpm/monitoring" icon={<Icon name="clock" size={20} />}>
          Remediation monitoring
        </LinkButton>
      }
    >
      <Tabs
        label="Recommendations and action plans"
        items={[
          { id: 'rek', label: 'Recommendations', count: d.rekomendasi.length },
          { id: 'ap', label: 'Action Plans', count: d.ap.length },
        ]}
        selectedKey={tab}
        onSelectionChange={(key) => selectTab(String(key))}
      >
        <TabPanel id="rek">
          <ListView
            id="rpm-rek"
            rows={d.rekomendasi}
            fields={rekFields}
            noun={['recommendation', 'recommendations']}
            quick="remediasi"
            pins={['kkpt']}
            href={(r) => `/icofr/rpm/rek/${r.id}`}
            card={(r) => {
              const aps = apsOf(d, r.id)
              const done = aps.filter((a) => a.remediasi === DONE_REMEDIATION).length
              return {
                code: r.id,
                title: r.judul,
                sub: r.uraian,
                icon: 'nv-action',
                status: ['status', 'remediasi'],
                tags: ['tipe'],
                facts: [
                  ['Matriks Defisiensi', <InnerLink href={`/icofr/kkpt/${r.kkpt}`}>{n.kkptNo(r.kkpt)}</InnerLink>],
                  ['Action Plan', aps.length],
                ],
                meter: aps.length
                  ? {
                      label: 'Action plans finished',
                      text: `${done} / ${aps.length}`,
                      pct: (100 * done) / aps.length,
                      tone: done === aps.length ? 'ok' : 'blue',
                    }
                  : undefined,
                people: r.picOwner ? [r.picOwner] : [],
                note: r.picOwner ? `PIC ${r.picOwner}` : '',
              }
            }}
          />
        </TabPanel>
        <TabPanel id="ap">
          <ListView
            id="rpm-ap"
            rows={d.ap}
            fields={apFields}
            noun={['action plan', 'action plans']}
            pins={['kkpt']}
            sort="tenggat:asc"
            href={(a) => `/icofr/rpm/ap/${a.id}`}
            {...listWorkflow(d, 'ap')}
            card={(a) => {
              const kkpt = kkptOf(a)
              return {
                code: a.id,
                title: a.name,
                sub: a.desc,
                date: a.deadline,
                status: ['status', 'remediasi'],
                tags: ['kategori'],
                facts: [
                  ['Matriks Defisiensi', kkpt ? <InnerLink href={`/icofr/kkpt/${kkpt}`}>{n.kkptNo(kkpt)}</InnerLink> : ''],
                  ['Tenggat', formatDate(a.deadline)],
                  ['Sisa hari', <DaysLeftPill ap={a} />],
                ],
                people: picOf(d, a) ? [picOf(d, a)] : [],
              }
            }}
          />
        </TabPanel>
      </Tabs>
    </ListPage>
  )
}
