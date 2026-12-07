import { useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Gap } from '../../../components/review/Annotations'
import { DetailPage, DocLink, LinkList, MutedText, NotFound } from '../../../components/ui/Detail'
import { editLock } from '../../../components/ui/Editable'
import { InfoGroup, InfoPair, InfoTile, InfoTiles, PeopleList, PeriodBar, breakSlashes } from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, KpiStrip, Section } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { byId, nameOf } from '../../../lib/records'
import { currentUser } from '../../../lib/store'
import { canSubmit, listWorkflow, wfKey } from '../../../lib/workflow'
import { store, useData } from '../data'
import { percent } from '../lookups'
import { KkePanel } from './kkpa/KkePanel'
import {
  controlRef,
  kkeStatus,
  kkeStepState,
  kkpaCounts,
  kkpaErrors,
  kkpaRecords,
  sheetConclusion,
  toeConclusion,
  toeNeeded,
} from './kkpa/model'

export function KkpaList() {
  const d = useData()
  const wf = listWorkflow(d, 'kkpa')
  const settings = d.kkpaSettings
  const setRule = (key: 'todModel' | 'toeGate', value: string) => {
    store.update((data) => {
      data.kkpaSettings = { ...data.kkpaSettings, [key]: value }
    })
    toast({
      tone: 'ok',
      message: `${key === 'todModel' ? 'TOD model' : 'TOE gate'}: ${value === 'SOP' ? 'SOP Modul 4' : 'BRD'}.`,
    })
  }
  return (
    <ListPage
      kicker="Fieldwork"
      title="KKPA"
      sub="Kertas Kerja Pelaksanaan Audit: the design and operating tests of each control, by the auditor the MAPA assigned."
    >
      <div className="flex flex-col gap-4 min-w-0">
        <Section title="Aturan pengujian: BRD or SOP Modul 4">
          <Callout tone="warn">
            The BRD and SOP Modul 4 disagree on these two rules. The BRD is the default; the SOP rule can be switched on to show it. Which binds Audit TI waits on BRI (GAP_08 section 5, question 1).{' '}
            <Gap ids={['8KKPA-1', '8KKPA-2']} />
          </Callout>
          <Select
            label="Model pengujian rancangan (TOD)"
            size="md"
            items={[
              { id: 'BRD', label: 'BRD: samples per attribute, sized like the TOE' },
              { id: 'SOP', label: 'SOP Modul 4 p.71: one sample' },
            ]}
            value={settings.todModel}
            onChange={(e) => setRule('todModel', String(e))}
          />
          <Select
            label="Kapan TOE dilakukan"
            size="md"
            items={[
              { id: 'BRD', label: 'BRD: the auditor decides from the inherent risk' },
              { id: 'SOP', label: 'SOP Modul 4 p.97: key controls with an effective TOD' },
            ]}
            value={settings.toeGate}
            onChange={(e) => setRule('toeGate', String(e))}
          />
        </Section>
        <ListView
          id="it-kkpa"
          rows={kkpaRecords(d)}
          fields={[
            { k: 'nomor', label: 'Nomor', get: (k) => k.nomor },
            { k: 'name', label: 'Judul KKPA', get: (k) => k.name },
            { k: 'auditor', label: 'Auditor', get: (k) => k.auditor },
            { k: 'status', label: 'Status', type: 'enum', get: (k) => k.status },
          ]}
          noun={['KKPA', 'KKPA']}
          href={(k) => `/it/kkpa/${k.id}`}
          {...wf}
          card={(k) => {
            const counts = kkpaCounts(k)
            return {
              code: k.nomor,
              title: k.name,
              sub: d.mapa.find((m) => m.id === k.mapa)?.name ?? '',
              icon: 'nv-test',
              status: ['status'],
              facts: [['Auditor', k.auditor], ['Kontrol', counts.total], ['TOD efektif', `${counts.todOk}/${counts.total}`]],
              meter: {
                label: 'Kontrol selesai diuji',
                pct: percent(
                  k.kkes.filter((kke) => kkeStepState(kke, controlRef(d.controls, kke.ctl), d.kkpaSettings) === 'done').length,
                  k.kkes.length,
                ),
              },
              people: k.byKta ? [k.auditor] : [k.auditor, k.kta],
            }
          }}
        />
      </div>
    </ListPage>
  )
}

export function KkpaDetail() {
  const { id } = useParams()
  const d = useData()
  const kkpa = byId(kkpaRecords(d), id)
  if (!kkpa) return <NotFound what="KKPA" back="/it/kkpa" />
  const key = wfKey(d.wfCollections.find((c) => c.coll === 'kkpa')!, kkpa)
  const edit = canSubmit(d, key, kkpa) && currentUser(d).name === kkpa.auditor
  const mapa = d.mapa.find((m) => m.id === kkpa.mapa)
  const ctlOf = (ctl: string) => controlRef(d.controls, ctl)
  const counts = kkpaCounts(kkpa)
  const execution = mapa?.schedule.find((s) => s.name === 'Pelaksanaan Audit')
  const info = (
    <>
      <Section title="Informasi KKPA">
        <InfoTiles>
          <InfoTile
            icon="file"
            label="Nomor KKPA"
            value={<span className="font-sans tabular-nums">{breakSlashes(kkpa.nomor)}</span>}
            sub={<StatusPill label={kkpa.status} size="sm" />}
          />
          <InfoTile
            icon="nv-memo"
            label="MAPA"
            value={mapa ? <DocLink href={`/it/mapa/${mapa.id}`}>{breakSlashes(mapa.nomor)}</DocLink> : '-'}
            sub={mapa?.name}
          />
          <InfoTile
            icon="workflow"
            label="Business process"
            value={nameOf(d, 'businessProcesses')(kkpa.bp)}
            sub={`${counts.total} kontrol`}
          />
          <InfoTile
            icon="okc"
            label="Rute persetujuan"
            value={kkpa.byKta ? 'MA' : 'KTA, MA'}
            sub={kkpa.byKta ? 'Tested by the KTA' : 'Tested by an ATA'}
          />
        </InfoTiles>
        <InfoPair>
          <InfoGroup label="Penanggung jawab">
            <PeopleList
              list={kkpa.byKta
                ? [{ name: kkpa.auditor, role: 'Ketua Tim Audit, auditor' }]
                : [{ name: kkpa.auditor, role: 'Anggota Tim Audit, auditor' }, { name: kkpa.kta, role: 'Ketua Tim Audit' }]}
            />
          </InfoGroup>
          <InfoGroup label="Periode pelaksanaan">
            <PeriodBar start={execution?.start || undefined} end={execution?.end || undefined} unset="Set by the MAPA schedule." />
          </InfoGroup>
        </InfoPair>
      </Section>
      <Section title="Penugasan audit">
        <KpiStrip
          label="Ringkasan status kemajuan"
          items={[
            { label: 'Jumlah kontrol', value: counts.total, tone: 'deep' },
            { label: 'TOD efektif', value: counts.todOk, foot: `${counts.todBad} non-efektif`, tone: counts.todBad ? 'red' : 'green' },
            { label: 'TOE efektif', value: counts.toeOk, foot: `${counts.toeBad} non-efektif`, tone: counts.toeBad ? 'red' : 'green' },
          ]}
        />
        <LinkList
          empty="No control in this KKPA."
          rows={kkpa.kkes.map((kke) => {
            const tod = sheetConclusion(kke.tod, kke.attrs)
            const needed = toeNeeded(kke, ctlOf(kke.ctl), d.kkpaSettings)
            const toe = toeConclusion(kke.toe, kke.attrs)
            return {
              key: kke.ctl,
              icon: 'nv-test',
              id: kke.ctl,
              title: String(ctlOf(kke.ctl).name ?? kke.ctl),
              meta: [
                mapa?.controls.find((c) => c.id === kke.ctl)?.owner,
                `TOD ${tod ?? 'belum'}`,
                needed === false ? 'TOE not needed' : `TOE ${toe ?? 'belum'}`,
              ],
              side: <StatusPill label={kkeStatus(kke, kkpa.status)} size="sm" />,
              tone: tod === 'Non-efektif' || toe === 'Non-efektif'
                ? 'bad'
                : tod === 'Efektif' && (needed === false || toe === 'Efektif') ? 'ok' : undefined,
            }
          })}
        />
      </Section>
    </>
  )
  return (
    <DetailPage
      kicker={`KKPA · ${kkpa.nomor}`}
      title={kkpa.name}
      statuses={[kkpa.status]}
      meta={<MutedText>Auditor {kkpa.auditor}</MutedText>}
    >
      <SteppedPage
        label="KKPA steps"
        lock={editLock(d, key, edit, kkpa, 'KKPA')}
        approval={<WorkflowPanel
          coll="kkpa"
          rec={kkpa}
          checks={() => ({ errors: kkpaErrors(kkpa, d.controls, d.kkpaSettings), warnings: [] })}
        />}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: `${counts.total} kontrol`,
            state: kkpa.kkes.length && kkpa.kkes.every((k) => kkeStepState(k, ctlOf(k.ctl), d.kkpaSettings) === 'done') ? 'done' : undefined,
            content: info,
          },
          ...kkpa.kkes.map((kke) => ({
            id: kke.ctl,
            label: kke.ctl,
            sub: kkeStatus(kke, kkpa.status),
            state: kkeStepState(kke, ctlOf(kke.ctl), d.kkpaSettings),
            content: <KkePanel kkpa={kkpa} kke={kke} ctl={ctlOf(kke.ctl)} edit={edit} />,
          })),
        ]}
      />
    </DetailPage>
  )
}
