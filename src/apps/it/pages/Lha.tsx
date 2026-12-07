import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, MutedText, NotFound } from '../../../components/ui/Detail'
import { SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Section } from '../../../components/ui/Panels'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { nameOf } from '../../../lib/records'
import { collection, currentRole, currentUser } from '../../../lib/store'
import { canSubmit, listWorkflow, pushHistory, type WfRecord } from '../../../lib/workflow'
import { store, useData, type Data } from '../data'
import type { Lha, Mapa, MapaEntrance } from '../data/types'
import { doneShare, findingSummary, type RatedKkpt } from '../lookups'
import { MeetingPanel } from '../Meeting'
import { RealisasiDialog, SendLhaDialog } from './lha/Dialogs'
import {
  approvalErrors,
  approvedFindingLines,
  controlOwners,
  createBlocker,
  lhaSteps,
  newLha,
  ratedKkpts,
  scheduleItem,
  summaryText,
  suratText,
  updateLha,
  type FindingSummary,
} from './lha/model'
import { LhaFindingsSection, LhaInfoSection, LhaSendSection, LhaSummarySection, LhaSuratSection } from './lha/Sections'

type LhaDialog = 'real' | 'send' | null
type MeetingKey = 'preExit' | 'exit'

const inScopeNames = (d: Data, mapa: Mapa) => {
  const bp = nameOf(d, 'businessProcesses')
  const asset = nameOf(d, 'itAssets')
  return mapa.objects.filter((o) => o.inScope).map((o) => (o.kind === 'bp' ? bp(o.ref) : asset(o.ref)))
}

export function LhaList() {
  const d = useData()
  const navigate = useNavigate()
  const workflow = listWorkflow(d, 'lha')
  const create = (mapa: Mapa) => {
    if (currentRole(d) !== 'KTA' || currentUser(d).name !== mapa.kta)
      return toast({ tone: 'err', message: `The MAPA's KTA, ${mapa.kta}, creates the LHA. Switch role in the top bar.` })
    const seq = String(d.lha.filter((l) => l.year === mapa.year).length + 1).padStart(3, '0')
    const id = `LHA-IT-${mapa.year}-${seq}`
    store.update((data) => {
      const kkpts = ratedKkpts(data, mapa.id)
      const summary = findingSummary(kkpts)
      const lha = newLha(
        mapa,
        id,
        `LHA/IT/${mapa.year}/${seq}`,
        suratText(mapa, summary, inScopeNames(data, mapa), controlOwners(data, mapa.id)),
        summaryText(mapa, summary, approvedFindingLines(kkpts)),
        mapa.kta,
      )
      pushHistory(data, lha, 'Create LHA', `Dari ${mapa.nomor}`)
      data.lha.push(lha)
    })
    navigate(`/it/lha/${id}`)
  }
  return (
    <div>
      <PageHeader
        kicker="Fieldwork"
        title="LHA"
        sub="Laporan Hasil Audit: the report of each engagement, from its approved MAPA and findings, sent to the control owners."
      />
      <div className="flex flex-col gap-4 min-w-0">
        <Section title="MAPA ready for a report">
          <DataTable
            label="MAPA"
            rowKey={(m) => m.id}
            rows={d.mapa}
            empty="No MAPA yet."
            columns={[
              {
                id: 'n',
                header: 'MAPA',
                isRowHeader: true,
                cell: (m) => <><b>{m.name}</b>{' '}<MutedText>{m.nomor}</MutedText></>,
              },
              { id: 's', header: 'Status', cell: (m) => <StatusPill label={m.status} size="sm" /> },
              { id: 'k', header: 'KKPT', align: 'end', cell: (m) => d.kkpt.filter((k) => k.mapa === m.id).length },
              {
                id: 'a',
                header: 'LHA',
                cell: (m) => {
                  const lha = d.lha.find((l) => l.mapa === m.id)
                  if (lha) return <MutedText>{lha.nomor}</MutedText>
                  const blocker = createBlocker(m, d.lha)
                  return blocker
                    ? <MutedText>{blocker}</MutedText>
                    : <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => create(m)}>Create LHA</Button>
                },
              },
            ]}
          />
        </Section>
        <ListView
          id="it-lha"
          rows={d.lha}
          fields={[
            { k: 'nomor', label: 'Nomor', get: (l) => l.nomor },
            { k: 'name', label: 'Judul', get: (l) => l.name },
            { k: 'status', label: 'Status', type: 'enum', get: (l) => l.status },
          ]}
          noun={['LHA', 'LHA']}
          href={(l) => `/it/lha/${l.id}`}
          {...workflow}
          card={(l) => {
            const kkpts = d.kkpt.filter((k) => k.mapa === l.mapa)
            const mapa = d.mapa.find((m) => m.id === l.mapa)
            return {
              code: l.nomor,
              title: l.name,
              sub: l.sent ? `Sent as ${l.sent.letterNo}` : 'Not sent yet',
              icon: 'nv-report',
              status: ['status'],
              facts: [['KKPT', kkpts.length], ['KTA', l.kta]],
              meter: {
                label: 'Langkah selesai',
                pct: doneShare(lhaSteps(l, d.kkpa.filter((k) => k.mapa === l.mapa), kkpts), ['pre']),
              },
              people: mapa ? [mapa.ma, mapa.kta, ...mapa.atas].filter(Boolean) : [l.kta],
            }
          }}
        />
      </div>
    </div>
  )
}

export function LhaDetail() {
  const { id } = useParams()
  const d = useData()
  const lha = collection<Lha & WfRecord>(d, 'lha').find((l) => l.id === id)
  const draft = useDraft(lha)
  const [dialog, setDialog] = useState<LhaDialog>(null)
  if (!lha) return <NotFound what="LHA" back="/it/lha" />
  const edit = canSubmit(d, 'lha', lha) && currentUser(d).name === lha.kta
  const mapa = d.mapa.find((m) => m.id === lha.mapa)
  const kkpas = d.kkpa.filter((k) => k.mapa === lha.mapa)
  const rawKkpts = d.kkpt.filter((k) => k.mapa === lha.mapa)
  const kkpts: RatedKkpt[] = ratedKkpts(d, lha.mapa)
  const summary: FindingSummary = findingSummary(kkpts)
  const isKta = currentUser(d).name === lha.kta
  const steps = lhaSteps(lha, kkpas, rawKkpts)
  const writeMeeting = (key: MeetingKey) => (action: string, update: (m: MapaEntrance) => MapaEntrance, note: string) =>
    updateLha(lha.id, action, (l) => {
      l[key] = update(l[key])
    }, note)
  const save = () => {
    saveDraft('lha', lha.id, draft.draft)
    draft.clear()
  }
  const refill = (key: 'surat' | 'summary') => {
    if (!mapa) return
    draft.set(
      key,
      key === 'surat'
        ? suratText(mapa, summary, inScopeNames(d, mapa), controlOwners(d, mapa.id))
        : summaryText(mapa, summary, approvedFindingLines(kkpts)),
    )
  }
  const refillButton = (key: 'surat' | 'summary') =>
    edit && (
      <Button variant="secondary" size="sm" icon={<Icon name="refresh" size={16} />} onPress={() => refill(key)}>
        Refill from data
      </Button>
    )
  const exitDate = mapa && scheduleItem(mapa, 'Exit Meeting')?.start
  const meetingStep = (key: MeetingKey, title: string) => (
    <MeetingPanel
      title={title}
      code={`${lha.nomor}/${key.toUpperCase()}`}
      date={key === 'exit' ? exitDate : undefined}
      kta={lha.kta}
      team={mapa?.atas ?? []}
      meeting={lha[key]}
      gap="8LHA-7"
      write={writeMeeting(key)}
    />
  )
  return (
    <DetailPage
      kicker={`LHA · ${lha.nomor}`}
      title={lha.name}
      statuses={[lha.status]}
      meta={<MutedText>KTA {lha.kta}</MutedText>}
      actions={edit && <SaveDraftButton dirty={draft.dirty} onSave={save} />}
    >
      <SteppedPage
        label="LHA steps"
        lock={editLock(d, 'lha', edit, lha, 'LHA')}
        approval={
          <WorkflowPanel
            coll="lha"
            rec={lha}
            checks={() => ({
              errors: [...(draft.dirty ? ['Save draft first.'] : []), ...approvalErrors(lha, kkpas, rawKkpts)],
              warnings: [],
            })}
          />
        }
        steps={[
          {
            id: 'info',
            state: steps.info,
            label: 'Informasi dan Anggaran',
            short: 'Informasi',
            sub: `${kkpas.length + rawKkpts.length} documents`,
            content: (
              <LhaInfoSection
                lha={lha}
                mapa={mapa}
                kkpas={kkpas}
                kkpts={kkpts}
                summary={summary}
                edit={edit}
                onRealisasi={() => setDialog('real')}
              />
            ),
          },
          {
            id: 'pre',
            state: steps.pre,
            label: 'Pra-Exit Meeting',
            sub: lha.preExit.approvedBy ? 'Held' : 'Optional',
            content: meetingStep('preExit', 'Pra-Exit Meeting'),
          },
          {
            id: 'exit',
            state: steps.exit,
            label: 'Exit Meeting',
            sub: lha.exit.approvedBy ? 'Held' : 'To hold',
            content: meetingStep('exit', 'Exit Meeting'),
          },
          {
            id: 'surat',
            state: steps.surat,
            label: 'Surat Hasil Audit',
            sub: lha.issued || 'Draft',
            content: <LhaSuratSection edit={edit} draft={draft} refill={refillButton('surat')} />,
          },
          {
            id: 'sum',
            state: steps.sum,
            label: 'Ringkasan Eksekutif',
            sub: lha.conclusion ? 'Concluded' : 'Conclusion to write',
            content: <LhaSummarySection edit={edit} draft={draft} refill={refillButton('summary')} />,
          },
          {
            id: 'find',
            state: steps.find,
            label: 'Rincian Temuan',
            sub: `${kkpts.length} KKPT`,
            content: <LhaFindingsSection kkpts={kkpts} />,
          },
          {
            id: 'send',
            state: steps.send,
            label: 'Kirim',
            sub: lha.sent ? 'Sent' : lha.status,
            content: <LhaSendSection lha={lha} canSend={isKta} onSend={() => setDialog('send')} />,
          },
        ]}
      />
      {dialog === 'real' && <RealisasiDialog lha={lha} onClose={() => setDialog(null)} />}
      {dialog === 'send' && <SendLhaDialog lha={lha} owners={controlOwners(d, lha.mapa)} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}
