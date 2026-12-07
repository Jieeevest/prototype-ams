import { useState } from 'react'
import { useParams } from 'react-router'
import { Gap, ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { DetailPage, MutedText, NotFound } from '../../../../components/ui/Detail'
import { EditSelect, EditText, SaveDraftButton, editLock } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { SteppedPage } from '../../../../components/ui/Steps'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../../lib/draft'
import { isActive, listed, nameOf } from '../../../../lib/records'
import { collection } from '../../../../lib/store'
import { canSubmit, type WfRecord } from '../../../../lib/workflow'
import { useData } from '../../data'
import type { Homogenita, Mapa, MapaManningInput, MapaObject } from '../../data/types'
import { MeetingPanel } from '../../Meeting'
import { today } from '../../lookups'
import { ControlsStep } from './Controls'
import { AddObjectDialog, ReasonDialog } from './Dialogs'
import { MapaSummary } from './Info'
import { KkpaStep } from './Kkpa'
import { assetsByProcess, homogeneityWarnings, scheduleErrors, setObjectOutOfScope, stepStates, submitErrors, updateMapa } from './logic'
import { ResourcesStep } from './Resources'
import { TeamStep } from './Team'

type ObjectDialog = 'add' | { out: MapaObject } | null

function EntranceStep({ m }: { m: Mapa }) {
  return m.status === 'Approved' ? (
    <MeetingPanel
      title="Entrance Meeting"
      code={`${m.nomor}/ENTRANCE`}
      date={m.schedule.find((s) => s.name === 'Entrance Meeting')?.start}
      kta={m.kta}
      team={m.atas}
      meeting={m.entrance}
      gap="8MAPA-20"
      write={(action, update, note) =>
        updateMapa(
          m.id,
          action,
          (rec) => {
            rec.entrance = update(rec.entrance)
          },
          note,
        )
      }
    />
  ) : (
    <Callout>The entrance meeting is held once the KAI approves the MAPA.</Callout>
  )
}

export function MapaDetail() {
  const { id } = useParams()
  const d = useData()
  const m = collection<Mapa & WfRecord>(d, 'mapa').find((x) => x.id === id)
  const dr = useDraft(m)
  const [dialog, setDialog] = useState<ObjectDialog>(null)
  if (!m) return <NotFound what="MAPA" back="/it/mapa" />
  const edit = canSubmit(d, 'mapa', m)
  const processName = nameOf(d, 'businessProcesses')
  const assetName = nameOf(d, 'itAssets')
  const objectName = (o: MapaObject) => (o.kind === 'bp' ? processName(o.ref) : assetName(o.ref))
  const project = d.patProjects.find((p) => p.id === m.project)
  const save = () => {
    saveDraft('mapa', m.id, dr.draft)
    dr.clear()
  }
  const first = m.schedule.find((s) => s.name === 'Penyusunan MAPA')
  const last = m.schedule[m.schedule.length - 1]
  const manningInput = (dr.draft.manningInput as MapaManningInput | undefined) ?? m.manningInput
  const editable = (
    <Section title="Informasi MAPA">
      <FieldGrid
        columns="auto"
        fields={[
          {
            label: 'Judul MAPA',
            value: <EditText edit={edit} label="Judul MAPA" value={dr.get('name')} onChange={(v) => dr.set('name', v)} />,
          },
          { label: 'Nomor MAPA', value: <>{m.nomor} <MutedText>otomatis</MutedText></> },
          { label: 'Project MAPA', value: project ? `${project.nomor} · ${project.name}` : '-' },
          {
            label: 'Metode pelaksanaan',
            value: (
              <EditSelect
                edit={edit}
                label="Metode"
                value={dr.get('method')}
                options={['Waterfall', 'Agile']}
                onChange={(v) => dr.set('method', v)}
              />
            ),
          },
          {
            label: 'Periode kegiatan',
            value: first?.start && last?.end ? `${first.start} s.d. ${last.end}` : <MutedText>from the schedule</MutedText>,
          },
          {
            label: 'Latar belakang',
            full: true,
            value: (
              <EditText edit={edit} label="Latar belakang" rows={2} value={dr.get('background', '')} onChange={(v) => dr.set('background', v)} />
            ),
          },
          {
            label: 'Tujuan',
            full: true,
            value: <EditText edit={edit} label="Tujuan" rows={2} value={dr.get('objectives', '')} onChange={(v) => dr.set('objectives', v)} />,
          },
          {
            label: 'Sumber informasi',
            full: true,
            value: (
              <EditText edit={edit} label="Sumber informasi" rows={2} value={dr.get('sources', '')} onChange={(v) => dr.set('sources', v)} />
            ),
          },
        ]}
      />
      {dr.get('method') === 'Agile' && <Callout tone="warn">An Agile engagement runs outside BRISMA (BRD 03 function 1).</Callout>}
    </Section>
  )
  const info = edit ? editable : <Section title="Informasi MAPA"><MapaSummary m={m} project={project} /></Section>
  const objects = (
    <Parts label="Objek Audit">
      <Section
        title="Ruang Lingkup Objek Audit"
        actions={
          edit && (
            <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog('add')}>
              Add object
            </Button>
          )
        }
      >
        <DataTable
          label="Objek audit"
          rowKey={(o) => o.id}
          rows={m.objects}
          columns={[
            {
              id: 'o',
              header: 'Objek',
              isRowHeader: true,
              cell: (o) => (
                <>
                  <b>{objectName(o)}</b>{' '}
                  <MutedText>{o.kind === 'bp' ? 'Business Process' : 'IT Asset'} · {o.ref}</MutedText>
                </>
              ),
            },
            {
              id: 'f',
              header: 'Dari',
              cell: (o) => <>{o.from.join(', ')}{o.via ? <MutedText>{' '}· via {o.via}</MutedText> : null}</>,
            },
            {
              id: 's',
              header: 'Ruang lingkup',
              cell: (o) =>
                o.inScope ? (
                  <StatusPill label="In Scope" tone="blue" size="sm" />
                ) : (
                  <>
                    <StatusPill label="Out of Scope" tone="grey" size="sm" /> <MutedText>{o.outReason}</MutedText>
                  </>
                ),
            },
            {
              id: 'x',
              header: '',
              align: 'end',
              cell: (o) =>
                edit &&
                o.inScope && (
                  <Button variant="ghost" size="sm" onPress={() => setDialog({ out: o })}>Out of scope</Button>
                ),
            },
          ]}
        />
        <ProposalNote>
          An object already in another MAPA of the same year is refused, as the BRD writes it. <Gap ids="8MAPA-12" />
        </ProposalNote>
      </Section>
      <Section title="Hasil Analisis Ruang Lingkup Objek Audit">
        <EditText
          edit={edit}
          label="Hasil analisis ruang lingkup"
          rows={4}
          value={dr.get('scopeAnalysis', '')}
          onChange={(v) => dr.set('scopeAnalysis', v)}
        />
      </Section>
    </Parts>
  )
  const scopeAssets = m.objects.filter((o) => o.inScope && o.kind === 'it').map((o) => o.ref)
  const groups = listed<Homogenita>(d, 'homogenitas').filter(
    (g) => isActive(g) && (g.assets ?? []).some((a) => scopeAssets.includes(a)),
  )
  const warnings = homogeneityWarnings(m.objects, groups)
  const homogeneity = (
    <Parts label="Homogenitas" states={{ Homogeneity: warnings.length ? 'warn' : undefined }}>
      <Section title="Homogeneity Assessment">
        <Callout>
          The MD Homogenitas groups of the IT assets in scope. Two assets of one group give a warning at submit. SOP Modul 4 judges homogeneity per test population on six factors instead.{' '}
          <Gap ids="8MAPA-13" />
        </Callout>
        <DataTable
          label="Kelompok homogenitas"
          rowKey={(g) => g.id}
          rows={groups}
          empty="No IT asset in scope belongs to a homogeneity group."
          columns={[
            {
              id: 'g',
              header: 'Kelompok',
              isRowHeader: true,
              cell: (g) => (
                <>
                  <b>{String(g.name)}</b> <MutedText>{g.id}</MutedText>
                </>
              ),
            },
            {
              id: 'a',
              header: 'IT asset dalam lingkup',
              cell: (g) => (g.assets ?? []).filter((a) => scopeAssets.includes(a)).map(assetName).join(', '),
            },
            {
              id: 'o',
              header: 'IT asset lain di kelompok',
              cell: (g) => (g.assets ?? []).filter((a) => !scopeAssets.includes(a)).map(assetName).join(', ') || '-',
            },
          ]}
        />
        {warnings.map((w) => <Callout key={w} tone="warn">{w}</Callout>)}
      </Section>
      <Section title="Kesimpulan">
        <EditText
          edit={edit}
          label="Kesimpulan homogenitas"
          rows={3}
          value={dr.get('homogeneity', '')}
          onChange={(v) => dr.set('homogeneity', v)}
        />
      </Section>
    </Parts>
  )
  const inScope = m.controls.filter((c) => c.inScope)
  const kkpas = d.kkpa.filter((k) => k.mapa === m.id)
  const scheduleIssues = scheduleErrors(m.schedule, today(), m.year).length
  const state = stepStates(m, today(), warnings.length)
  return (
    <DetailPage
      kicker={`MAPA · ${m.nomor}`}
      title={m.name}
      statuses={[m.status]}
      meta={<MutedText>KTA {m.kta}</MutedText>}
      actions={edit && <SaveDraftButton dirty={dr.dirty} onSave={save} />}
    >
      <SteppedPage
        label="MAPA steps"
        lock={editLock(d, 'mapa', edit, m, 'MAPA')}
        approval={
          <WorkflowPanel
            coll="mapa"
            rec={m}
            checks={() => ({ errors: [...(dr.dirty ? ['Save draft first.'] : []), ...submitErrors(m, today())], warnings })}
          />
        }
        steps={[
          { id: 'info', label: 'Informasi', sub: m.method, state: state.info, content: info },
          {
            id: 'obj',
            label: 'Objek Audit',
            sub: `${m.objects.filter((o) => o.inScope).length} in scope`,
            state: state.obj,
            content: objects,
          },
          { id: 'ctl', label: 'Kontrol', sub: `${inScope.length} in scope`, state: state.ctl, content: <ControlsStep m={m} edit={edit} /> },
          {
            id: 'hom',
            label: 'Homogenitas',
            sub: warnings.length ? `${warnings.length} warning` : 'No overlap',
            state: state.hom,
            content: homogeneity,
          },
          {
            id: 'team',
            label: 'Tim dan Jadwal',
            state: state.team,
            sub: scheduleIssues ? `${scheduleIssues} to fix` : `${m.atas.length + 2} people`,
            content: <TeamStep m={m} edit={edit} />,
          },
          {
            id: 'res',
            label: 'Anggaran dan Manning',
            short: 'Anggaran',
            state: state.res,
            sub: `${inScope.length} controls`,
            content: <ResourcesStep m={m} edit={edit} input={manningInput} setInput={(v) => dr.set('manningInput', v)} />,
          },
          {
            id: 'kkpa',
            label: 'KKPA',
            state: state.kkpa,
            sub: `${kkpas.length} KKPA, ${inScope.filter((c) => !c.kkpa).length} to group`,
            content: <KkpaStep m={m} edit={edit} />,
          },
          {
            id: 'meet',
            label: 'Entrance Meeting',
            short: 'Entrance',
            state: state.meet,
            sub: m.entrance.approvedBy ? 'Held' : m.status === 'Approved' ? 'To hold' : 'After approval',
            content: <EntranceStep m={m} />,
          },
        ]}
      />
      {dialog === 'add' && <AddObjectDialog m={m} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && (
        <ReasonDialog
          title={`Out of scope · ${dialog.out.ref}`}
          label="Alasan out of scope"
          action="Set out of scope"
          onClose={() => setDialog(null)}
          onSave={(reason) =>
            updateMapa(
              m.id,
              'Out of scope',
              (rec, data) => {
                Object.assign(
                  rec,
                  setObjectOutOfScope(rec, dialog.out.id, reason, assetsByProcess(data), data.risks, data.controls, data.unitKerja),
                )
              },
              `${dialog.out.ref}: ${reason}`,
            )
          }
        />
      )}
    </DetailPage>
  )
}
