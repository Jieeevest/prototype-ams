import { useState } from 'react'
import type { Key } from 'react-aria-components'
import { useNavigate, useParams } from 'react-router'
import { Gap } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, MutedText, NotFound } from '../../../components/ui/Detail'
import { EditText, SaveDraftButton } from '../../../components/ui/Editable'
import { Icon } from '../../../components/ui/Icon'
import { InfoGroup, InfoPair, InfoTile, InfoTiles, PeopleList, breakSlashes } from '../../../components/ui/Info'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Callout, KpiStrip, Section } from '../../../components/ui/Panels'
import { OptionalParts } from '../../../components/ui/Parts'
import { StatusPill } from '../../../components/ui/StatusPill'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { byId } from '../../../lib/records'
import { collection, currentRole } from '../../../lib/store'
import { canSubmit, pushHistory, type WfRecord } from '../../../lib/workflow'
import { store, useData } from '../data'
import type { Lhm } from '../data/types'
import { actionPlanRows, dueSoon, monitoringStatus, rated, recStatus, today } from '../lookups'
import { ActionPlanSection } from './rpm/ActionPlan'
import { monitoringPill } from './rpm/common'
import { RpmDialog } from './rpm/Dialog'
import { lhmText, openOwners, type RpmDialogReq } from './rpm/model'

export function RpmList() {
  const d = useData()
  const navigate = useNavigate()
  const [planPicked, setPlanPicked] = useState<Key[]>([])
  const [duePicked, setDuePicked] = useState<Key[]>([])
  const rows = actionPlanRows(d)
  const due = dueSoon(rows, today())
  const isMaker = currentRole(d) === 'MKA'
  const ratedKkpts = d.kkpt.map((k) => rated(d, k))
  const sendReminder = (noms: Key[]) => {
    const at = today()
    const letterNo = `B.${String(Math.floor(Math.random() * 900) + 100)}-SKAI/AIT/RMD/${at.slice(0, 4)}`
    const chosen = rows.filter((x) => noms.includes(x.ap.nomor))
    store.update((data) => {
      const id = `RMD-${String(data.reminders.length + 1).padStart(3, '0')}`
      data.reminders.push({
        id,
        letterNo,
        at,
        aps: chosen.map((x) => x.ap.nomor),
        to: [...new Set(chosen.map((x) => x.k.owner))],
      })
    })
    setPlanPicked([])
    setDuePicked([])
    toast({ tone: 'ok', message: `Reminder sent. Digital Office returned ${letterNo}.` })
  }
  const draftLhm = (owner: string) => {
    if (!isMaker)
      return toast({
        tone: 'err',
        message: 'The Maker Auditor drafts the monitoring report. Switch role in the top bar.',
      })
    const seq = String(d.lhm.length + 1).padStart(3, '0')
    const id = `LHM-IT-${seq}`
    store.update((data) => {
      const lhm: Lhm = {
        id,
        nomor: `LHM/IT/${today().slice(0, 4)}/${seq}`,
        name: `Laporan Hasil Monitoring ${owner}`,
        owner,
        text: lhmText(owner, data.kkpt.map((k) => rated(data, k))),
        status: 'New',
        step: -1,
        history: [],
      }
      pushHistory(data, lhm, 'Create LHM', owner)
      data.lhm.push(lhm)
    })
    navigate(`/it/rpm/lhm/${id}`)
  }
  const reminderButton = (keys: Key[]) => (
    <Button size="sm" icon={<Icon name="send" size={16} />} onPress={() => sendReminder(keys)}>
      Send reminder
    </Button>
  )
  const countStatus = (status: string) => rows.filter((x) => monitoringStatus(x.ap, today()) === status).length
  return (
    <div>
      <PageHeader
        kicker="Follow-up"
        title="RPM"
        sub="Realisasi Perbaikan Manajemen: the action plans of every approved finding until they are adequate, with reminders and monitoring reports."
      />
      <div className="flex flex-col gap-4 min-w-0">
        <KpiStrip
          label="Action plan"
          items={[
            { label: 'Action plan', value: rows.length, foot: `${new Set(rows.map((x) => x.k.id)).size} temuan` },
            { label: 'Memadai', value: countStatus('Memadai'), tone: 'green' },
            { label: 'Dalam Pemantauan', value: countStatus('Dalam Pemantauan'), tone: 'deep' },
            { label: 'Tidak Memadai', value: countStatus('Tidak Memadai'), tone: 'red' },
            { label: 'Due within 30 days', value: due.length, tone: 'amber' },
          ]}
        />
        <Callout>
          Statuses follow the BRD: an action plan is Memadai when the auditors conclude so, and Tidak Memadai while still open after its deadline. SOP Modul 4's sub-statuses, risk acceptance and validation of the remediation are not built.{' '}
          <Gap ids={['8RPM-1', '8RPM-4']} />
        </Callout>
        <Section title="Action plan">
          <DataTable
            label="Action plan"
            rowKey={(x) => x.ap.nomor}
            rows={rows}
            empty="No approved finding has an action plan yet."
            searchText={(x) => `${x.k.nomor} ${x.ap.nomor} ${x.ap.title} ${x.k.owner}`}
            searchLabel="Search finding, action plan or owner"
            pageSize={25}
            noun={['action plan', 'action plans']}
            selection={
              isMaker
                ? {
                    selected: planPicked,
                    onChange: setPlanPicked,
                    disabledReason: (x) => (x.ap.status === 'Memadai' ? 'Already Memadai' : undefined),
                  }
                : undefined
            }
            bulk={reminderButton}
            rowActions={
              isMaker
                ? (x) => [
                    {
                      id: 'remind',
                      label: 'Send reminder',
                      disabledReason: x.ap.status === 'Memadai' ? 'Already Memadai' : undefined,
                      onAction: () => sendReminder([x.ap.nomor]),
                    },
                  ]
                : undefined
            }
            columns={[
              {
                id: 'k',
                header: 'Temuan',
                isRowHeader: true,
                sortValue: (x) => x.k.nomor,
                cell: (x) => <DocLink href={`/it/rpm/${x.k.id}`}>{x.k.nomor}</DocLink>,
              },
              {
                id: 'a',
                header: 'Action plan',
                sortValue: (x) => x.ap.title,
                cell: (x) => <><b>{x.ap.title}</b>{' '}<MutedText>{x.ap.nomor}</MutedText></>,
              },
              { id: 'o', header: 'Pemilik', sortValue: (x) => x.k.owner, cell: (x) => x.k.owner },
              { id: 'e', header: 'Batas waktu', nowrap: true, sortValue: (x) => x.ap.end, cell: (x) => x.ap.end },
              { id: 's', header: 'Status', sortValue: (x) => monitoringStatus(x.ap, today()), cell: (x) => monitoringPill(monitoringStatus(x.ap, today())) },
              {
                id: 'r',
                header: 'Rekomendasi',
                sortValue: (x) => recStatus(x.r.actionPlans, today()),
                cell: (x) => <MutedText>{recStatus(x.r.actionPlans, today())}</MutedText>,
              },
            ]}
          />
        </Section>
        <Section title="Outstanding: due within 30 days or overdue">
          {due.length
            ? isMaker
              ? (
                <DataTable
                  label="Outstanding"
                  rowKey={(x) => x.ap.nomor}
                  rows={due}
                  searchText={(x) => `${x.ap.nomor} ${x.ap.title} ${x.k.owner}`}
                  searchLabel="Search action plan or owner"
                  pageSize={25}
                  noun={['action plan', 'action plans']}
                  selection={{ selected: duePicked, onChange: setDuePicked }}
                  bulk={reminderButton}
                  rowActions={(x) => [
                    { id: 'remind', label: 'Send reminder', onAction: () => sendReminder([x.ap.nomor]) },
                  ]}
                  columns={[
                    { id: 'a', header: 'Action plan', isRowHeader: true, sortValue: (x) => x.ap.nomor, cell: (x) => x.ap.nomor },
                    { id: 'o', header: 'Pemilik', sortValue: (x) => x.k.owner, cell: (x) => x.k.owner },
                    { id: 'e', header: 'Batas waktu', sortValue: (x) => x.ap.end, cell: (x) => x.ap.end },
                  ]}
                />
              )
              : <MutedText>{due.length} action plans due. The Maker Auditor sends the reminder letter.</MutedText>
            : <MutedText>Nothing due within 30 days.</MutedText>}
          <MutedText>
            The letter goes through Digital Office (simulated). The BRD names no approval for it.{' '}
            <Gap ids="8RPM-11" />
          </MutedText>
          {d.reminders.map((r) => (
            <MutedText key={r.id}>{r.letterNo}, {r.at}: {r.aps.join(', ')} to {r.to.join(', ')}.</MutedText>
          ))}
        </Section>
        <Section title="Laporan Hasil Monitoring">
          <DataTable
            label="Pemilik dengan temuan terbuka"
            rowKey={(owner) => owner}
            rows={openOwners(ratedKkpts)}
            empty="No control owner has an open finding."
            columns={[
              { id: 'o', header: 'Pemilik kontrol', isRowHeader: true, cell: (owner) => <b>{owner}</b> },
              {
                id: 'l',
                header: 'Laporan',
                cell: (owner) => d.lhm.filter((l) => l.owner === owner).map((l) => (
                  <DocLink key={l.id} href={`/it/rpm/lhm/${l.id}`}>{l.nomor}</DocLink>
                )),
              },
              {
                id: 'x',
                header: 'Aksi',
                align: 'end',
                cell: (owner) => (
                  <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={() => draftLhm(owner)}>
                    Draft LHM
                  </Button>
                ),
              },
            ]}
          />
        </Section>
      </div>
    </div>
  )
}

export function RpmDetail() {
  const { id } = useParams()
  const d = useData()
  const kkpt = byId(d.kkpt, id)
  const [dialog, setDialog] = useState<RpmDialogReq | null>(null)
  if (!kkpt) return <NotFound what="finding" back="/it/rpm" />
  const plans = kkpt.recs.flatMap((r) => r.actionPlans)
  const statuses = plans.map((ap) => monitoringStatus(ap, today()))
  const userOf = (role: string, label: string) => ({ name: d.users.find((u) => u.role === role)?.name ?? '-', role: label })
  return (
    <DetailPage
      kicker={kkpt.nomor}
      title={kkpt.name || kkpt.nomor}
      statuses={[kkpt.status]}
      meta={<MutedText>Pemilik {kkpt.owner}</MutedText>}
    >
      <div className="flex flex-col gap-4 font-sans">
        <Callout>
          The client reports, the Checker and Signer Client approve, then the Maker Auditor concludes and the Checker and Signer Auditor approve; that approval sets the action plan.{' '}
          <DocLink href={`/it/kkpt/${kkpt.id}`}>Lihat KKPT</DocLink>
        </Callout>
        <InfoTiles>
          <InfoTile icon="nv-action" label="Action plan" value={String(plans.length)} sub={`${kkpt.recs.length} rekomendasi`} />
          <InfoTile
            icon="okc"
            label="Memadai"
            value={String(statuses.filter((s) => s === 'Memadai').length)}
            sub={`of ${plans.length}`}
          />
          <InfoTile
            icon="clock"
            label="Dalam Pemantauan"
            value={String(statuses.filter((s) => s === 'Dalam Pemantauan').length)}
          />
          <InfoTile
            icon="alert"
            label="Tidak Memadai"
            value={String(statuses.filter((s) => s === 'Tidak Memadai').length)}
            sub="Open after the deadline"
          />
        </InfoTiles>
        {kkpt.recs.length > 0 && (
          <OptionalParts
            label="Rekomendasi"
            states={Object.fromEntries(
              kkpt.recs.map((r) => [
                `${r.id} ·`,
                recStatus(r.actionPlans, today()) === 'Memadai'
                  ? 'done'
                  : r.actionPlans.some((ap) => monitoringStatus(ap, today()) === 'Tidak Memadai') ? 'warn' : undefined,
              ]),
            )}
          >
            {kkpt.recs.map((r) => (
              <Section
                key={r.id}
                title={`${r.id}: ${r.title}`}
                actions={<StatusPill label={recStatus(r.actionPlans, today())} size="sm" />}
              >
                <InfoPair>
                  <InfoGroup label="Client">
                    <PeopleList
                      list={[
                        { name: r.picOwner, role: 'PIC Client Owner' },
                        userOf('MKC', 'Maker Client'),
                        userOf('CKC', 'Checker Client'),
                        userOf('SGC', 'Signer Client'),
                      ]}
                    />
                  </InfoGroup>
                  <InfoGroup label="Auditor">
                    <PeopleList
                      list={[
                        { name: r.maker ?? '-', role: 'Maker Auditor' },
                        { name: r.checker ?? '-', role: 'Checker Auditor' },
                        { name: r.signer ?? '-', role: 'Signer Auditor' },
                      ]}
                    />
                  </InfoGroup>
                </InfoPair>
                {r.actionPlans.map((ap) => <ActionPlanSection key={ap.id} kkpt={kkpt} rec={r} ap={ap} open={setDialog} />)}
              </Section>
            ))}
          </OptionalParts>
        )}
      </div>
      {dialog && <RpmDialog kkpt={kkpt} req={dialog} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}

export function LhmDetail() {
  const { id } = useParams()
  const d = useData()
  const lhm = collection<Lhm & WfRecord>(d, 'lhm').find((l) => l.id === id)
  const draft = useDraft(lhm)
  if (!lhm) return <NotFound what="monitoring report" back="/it/rpm" />
  const edit = canSubmit(d, 'lhm', lhm)
  const send = () => {
    const at = new Date().toISOString().slice(0, 10)
    const letterNo = `B.${String(Math.floor(Math.random() * 900) + 100)}-SKAI/AIT/LHM/${at.slice(0, 4)}`
    store.update((data) => {
      const rec = data.lhm.find((l) => l.id === lhm.id)
      if (rec && !rec.sent) {
        rec.sent = { letterNo, at }
        pushHistory(data, rec, 'Send LHM', letterNo)
      }
    })
    toast({ tone: 'ok', message: `Sent. Digital Office returned ${letterNo}.` })
  }
  return (
    <DetailPage
      kicker={lhm.nomor}
      title={lhm.name}
      statuses={[lhm.status]}
      meta={<MutedText>{lhm.owner}</MutedText>}
      actions={edit && (
        <SaveDraftButton
          dirty={draft.dirty}
          onSave={() => {
            saveDraft('lhm', lhm.id, draft.draft)
            draft.clear()
          }}
        />
      )}
    >
      <div className="flex flex-col gap-4 font-sans">
        <InfoTiles>
          <InfoTile
            icon="file"
            label="Nomor LHM"
            value={<span className="font-sans tabular-nums">{breakSlashes(lhm.nomor)}</span>}
            sub={<StatusPill label={lhm.status} size="sm" />}
          />
          <InfoTile icon="user" label="Pemilik kontrol" value={lhm.owner} sub="Penerima laporan" />
          <InfoTile icon="workflow" label="Rute persetujuan" value="KTA, MA" sub="The MA sends it" />
          <InfoTile
            icon="send"
            label="Dikirim"
            value={lhm.sent ? lhm.sent.at : 'Belum'}
            sub={lhm.sent?.letterNo ?? 'Digital Office, simulated'}
          />
        </InfoTiles>
        <Section title="Approval">
          <WorkflowPanel
            coll="lhm"
            rec={lhm}
            checks={() => ({
              errors: [...(draft.dirty ? ['Save draft first.'] : []), ...(lhm.text.trim() ? [] : ['Write the report.'])],
              warnings: [],
            })}
          />
          <MutedText>
            The BRD chain is Maker Auditor, KTA, MA; SOP Modul 4 adds the Internal Audit Head.{' '}
            <Gap ids="8RPM-9" />
          </MutedText>
        </Section>
        <Section
          title="Laporan"
          actions={lhm.status === 'Approved' && !lhm.sent && currentRole(d) === 'MA' && (
            <Button size="sm" icon={<Icon name="send" size={16} />} onPress={send}>Send LHM</Button>
          )}
        >
          <EditText
            edit={edit}
            label="Isi laporan"
            rows={14}
            value={draft.get('text', '')}
            onChange={(v) => draft.set('text', v)}
          />
          {lhm.sent && <Callout tone="ok">Sent through Digital Office as {lhm.sent.letterNo} on {lhm.sent.at}.</Callout>}
          {lhm.status === 'Approved' && !lhm.sent && currentRole(d) !== 'MA' && (
            <MutedText>The MA sends the approved report.</MutedText>
          )}
        </Section>
      </div>
    </DetailPage>
  )
}
