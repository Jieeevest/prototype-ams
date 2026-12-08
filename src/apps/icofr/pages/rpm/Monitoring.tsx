import { useState } from 'react'
import { Link, ToggleButton } from 'react-aria-components'
import { useSearchParams } from 'react-router'
import { store, useData, type Data } from '../../data'
import type { Ap } from '../../data/types'
import { PROTOTYPE_DATE, daysLeft, names } from '../../lookups'
import { NdprDialog, monitoringLabel } from '../../rpm'
import { DONE_REMEDIATION } from '../../workflow'
import { ListView } from '../../../../components/list/ListView'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { DocSheet } from '../../../../components/ui/Doc'
import { Icon } from '../../../../components/ui/Icon'
import { PageHeader } from '../../../../components/ui/PageHeader'
import { Section } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Meta } from '../../../../components/ui/Tag'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { cx } from '../../../../lib/cx'
import { formatDate } from '../../../../lib/format'
import { collection, currentRole } from '../../../../lib/store'
import { pushHistory, waitLabel, type WfRecord } from '../../../../lib/workflow'
import type { FieldSpec } from '../../../../lib/query'
import {
  QUARTERS,
  approvedMonitoring,
  lapmonOf,
  monitoringReport,
  optionsOf,
  picOf,
  type Lapmon,
  type MonitoringRow,
} from './common'

export function DaysLeftPill({ ap }: { ap: Ap }) {
  if (ap.remediasi === DONE_REMEDIATION) return <StatusPill label="Finished" tone="green" size="sm" />
  const days = daysLeft(ap.deadline)
  return days === null ? null : days < 0 ? (
    <Meta icon="clock" tone="bad">{-days} days overdue</Meta>
  ) : (
    <Meta icon="clock" tone={days <= 30 ? 'warn' : undefined}>{days} days left</Meta>
  )
}

export const DEADLINE_ORDER = ['Overdue', 'Due in 30 days', 'On track', 'Finished']

export const deadlineBucket = (ap: Ap) => {
  const days = daysLeft(ap.deadline)
  return ap.remediasi === DONE_REMEDIATION
    ? 'Finished'
    : days === null
      ? null
      : days < 0
        ? 'Overdue'
        : days <= 30
          ? 'Due in 30 days'
          : 'On track'
}

export const DEADLINE_TONE = { Overdue: 'red', 'Due in 30 days': 'amber', 'On track': 'green', Finished: 'ok' } as const

function monitoringFields(d: Data): FieldSpec<Ap>[] {
  const n = names(d)
  return [
    { k: 'id', label: 'ID', get: (a) => a.id },
    { k: 'name', label: 'Action Plan', get: (a) => a.name },
    { k: 'desc', label: 'Uraian', get: (a) => a.desc },
    { k: 'rek', label: 'Rekomendasi', type: 'enum', get: (a) => a.rek },
    {
      k: 'kkpt',
      label: 'Matriks Defisiensi',
      type: 'enum',
      get: (a) => d.rekomendasi.find((r) => r.id === a.rek)?.kkpt ?? null,
      fmt: (v) => n.kkptNo(String(v)),
    },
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
    { k: 'sop', label: 'Hasil Pemantauan (SOP)', type: 'enum', get: (a) => monitoringLabel(approvedMonitoring(d, a)) },
    { k: 'lini2', label: 'Status Lini 2', type: 'enum', get: (a) => a.lini2?.status ?? 'Not Started' },
  ]
}

function CardLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'relative z-2 text-brand-600 font-medium outline-none rounded-sm',
          isHovered ? 'underline' : 'no-underline',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      {children}
    </Link>
  )
}

type MonitoringDialog = 'ndpr' | 'lapmon' | { ndtpr: string }

export function Monitoring() {
  const d = useData()
  const n = names(d)
  const role = currentRole(d)
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState<string[]>([])
  const [dialog, setDialog] = useState<MonitoringDialog | null>(null)
  const open = d.ap.filter((a) => a.remediasi !== DONE_REMEDIATION && a.status !== 'Canceled')
  const pickedOpen = picked.filter((id) => open.some((a) => a.id === id))
  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)))
  const ndprId = params.get('ndpr')
  const lapmonId = params.get('lapmon')
  const closeDetail = () => setParams({})
  const asMaker = (action: () => void) =>
    role === 'ATA' ? action() : toast({ tone: 'err', message: 'The Maker Auditor (ATA) drafts this. Switch role in the top bar.' })
  return (
    <div>
      <PageHeader
        title="Remediation Monitoring"
        sub={
          <>
            Action plans not yet finished. Days left count from the prototype date {formatDate(PROTOTYPE_DATE)}{' '}
            <Meta icon="info" tone="warn">Tanggal tetap prototipe</Meta>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={<Icon name="file" size={20} />} onPress={() => asMaker(() => setDialog('lapmon'))}>
              Laporan Monitoring RPM
            </Button>
            <Button
              icon={<Icon name="send" size={20} />}
              onPress={() =>
                asMaker(() =>
                  pickedOpen.length ? setDialog('ndpr') : toast({ tone: 'err', message: 'Pick at least one action plan.' }),
                )
              }
            >
              Generate NDPR{pickedOpen.length ? ` (${pickedOpen.length})` : ''}
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <Section title="Action Plan terbuka">
          <ListView
            id="rpm-mon"
            rows={open}
            fields={monitoringFields(d)}
            noun={['open action plan', 'open action plans']}
            quick="due"
            sort="tenggat:asc"
            pins={['kkpt']}
            empty="Seluruh Action Plan telah selesai diremediasi."
            href={(a) => `/icofr/rpm/ap/${a.id}`}
            card={(a) => {
              const kkpt = d.rekomendasi.find((r) => r.id === a.rek)?.kkpt
              const isPicked = pickedOpen.includes(a.id)
              return {
                code: a.id,
                title: a.name,
                sub: a.desc,
                date: a.deadline,
                status: ['status', 'remediasi'],
                tags: ['kategori', 'lini2'],
                facts: [
                  ['Matriks Defisiensi', kkpt ? <CardLink href={`/icofr/kkpt/${kkpt}`}>{n.kkptNo(kkpt)}</CardLink> : ''],
                  ['Tenggat', formatDate(a.deadline)],
                  ['Sisa hari', <DaysLeftPill ap={a} />],
                  ['Hasil pemantauan', monitoringLabel(approvedMonitoring(d, a))],
                ],
                people: picOf(d, a) ? [picOf(d, a)] : [],
                note: (
                  <ToggleButton
                    aria-label={`Pick ${a.id} for the NDPR`}
                    isSelected={isPicked}
                    onChange={(on) => toggle(a.id, on)}
                    className={({ isSelected, isFocusVisible }) =>
                      cx(
                        'relative z-2 inline-flex items-center gap-1 h-7 px-3 border-0 rounded-full font-sans text-12 font-medium cursor-pointer outline-none',
                        isSelected ? 'bg-brand-600 text-white' : 'bg-white text-ink',
                        isFocusVisible ? 'shadow-focus' : isSelected ? 'shadow-none' : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
                      )
                    }
                  >
                    <Icon name={isPicked ? 'okc' : 'plus'} size={14} />
                    {isPicked ? 'Picked for NDPR' : 'Pick for NDPR'}
                  </ToggleButton>
                ),
              }
            }}
          />
        </Section>
        <Section title="Historikal NDPR dan NDTPR">
          <DataTable
            label="NDPR and NDTPR"
            rowKey={(x) => x.id}
            rows={d.ndpr}
            empty="No NDPR yet."
            searchText={(x) => `${x.id} ${x.triwulan ?? ''} ${(x.aps ?? []).join(' ')} ${x.catatan ?? ''} ${x.dio ?? ''} ${x.ndtpr ?? ''}`}
            searchLabel="Search NDPR, action plan or letter number"
            pageSize={25}
            noun={['NDPR', 'NDPRs']}
            columns={[
              {
                id: 'id',
                header: 'Nomor NDPR',
                nowrap: true,
                sortValue: (x) => x.id,
                cell: (x) => (
                  <>
                    <b>{x.id}</b>
                    <div>
                      <MutedText>{x.triwulan ?? '-'}</MutedText>
                    </div>
                  </>
                ),
              },
              { id: 'tgl', header: 'Tanggal', nowrap: true, sortValue: (x) => x.tanggal, cell: (x) => formatDate(x.tanggal) },
              { id: 'ap', header: 'Action Plan', sortValue: (x) => (x.aps ?? []).join(', '), cell: (x) => (x.aps ?? []).join(', ') },
              { id: 'cat', header: 'Catatan', cell: (x) => x.catatan },
              {
                id: 'st',
                header: 'Status',
                sortValue: (x) => x.status,
                cell: (x) => (
                  <>
                    <StatusPill label={x.status} size="sm" />
                    <div>
                      <MutedText>{waitLabel(d, 'ndpr', x as unknown as WfRecord)}</MutedText>
                    </div>
                  </>
                ),
              },
              { id: 'dio', header: 'Nomor Surat DiO', nowrap: true, sortValue: (x) => x.dio || '', cell: (x) => x.dio || '-' },
              {
                id: 'rep',
                header: 'Dibalas (NDTPR)',
                sortValue: (x) => x.replied,
                cell: (x) => (
                  <>
                    <StatusPill label={x.replied} size="sm" />
                    {x.ndtpr && (
                      <div>
                        <MutedText>{x.ndtpr}</MutedText>
                      </div>
                    )}
                  </>
                ),
              },
              {
                id: 'act',
                header: 'Aksi',
                cell: (x) => (
                  <div className="flex gap-1 flex-wrap">
                    <Button size="sm" variant="ghost" onPress={() => setParams({ ndpr: x.id })}>
                      Open
                    </Button>
                    {x.replied !== 'Ya' && x.dio && role === 'ATA' && (
                      <Button size="sm" variant="secondary" onPress={() => setDialog({ ndtpr: x.id })}>
                        Catat NDTPR
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          <MutedText>
            NDTPR is the auditee's reply: the Maker Auditor records it with its source document, then sets each action plan's status on its
            Pemantauan tab.
          </MutedText>
        </Section>
        <Section title="Laporan Monitoring RPM">
          <DataTable
            label="Laporan Monitoring RPM"
            rowKey={(x) => x.id}
            rows={lapmonOf(d)}
            empty="Belum ada Laporan Monitoring RPM."
            columns={[
              {
                id: 'no',
                header: 'Nomor',
                nowrap: true,
                cell: (x) => <b>{x.nomor}</b>,
              },
              { id: 'tw', header: 'Triwulan', cell: (x) => x.triwulan },
              { id: 'n', header: 'Action plan', align: 'end', cell: (x) => x.total },
              {
                id: 'st',
                header: 'Status',
                cell: (x) => (
                  <>
                    <StatusPill label={x.status} size="sm" />
                    <div>
                      <MutedText>{waitLabel(d, 'lapmon', x as unknown as WfRecord)}</MutedText>
                    </div>
                  </>
                ),
              },
              { id: 'dio', header: 'Nomor Surat DiO', cell: (x) => x.dio || '-' },
              {
                id: 'act',
                header: 'Aksi',
                cell: (x) => (
                  <Button size="sm" variant="ghost" onPress={() => setParams({ lapmon: x.id })}>
                    Open
                  </Button>
                ),
              },
            ]}
          />
        </Section>
      </div>
      {dialog === 'ndpr' && (
        <GenerateNdprDialog
          ids={pickedOpen}
          onClose={() => setDialog(null)}
          onSent={(id) => {
            setPicked([])
            setParams({ ndpr: id })
          }}
        />
      )}
      {dialog === 'lapmon' && <GenerateLapmonDialog onClose={() => setDialog(null)} onMade={(id) => setParams({ lapmon: id })} />}
      {dialog && typeof dialog === 'object' && <NdprDialog id={dialog.ndtpr} onClose={() => setDialog(null)} />}
      {ndprId && <NdprDetailDialog id={ndprId} onClose={closeDetail} />}
      {lapmonId && <LapmonDetailDialog id={lapmonId} onClose={closeDetail} />}
    </div>
  )
}

function sendToDio(coll: 'ndpr' | 'lapmon', id: string, base: number) {
  let letter = ''
  store.update((d) => {
    const rec = (collection<Lapmon | Data['ndpr'][number]>(d, coll) as Array<{ id: string; dio?: string; history?: Ap['history'] }>).find(
      (r) => r.id === id,
    )
    if (rec) {
      rec.dio = letter = `B.${base + collection(d, coll).length}-HOA/ICF/${PROTOTYPE_DATE.slice(5, 7)}/2027`
      pushHistory(d, rec, 'Send to DiO', `Nomor surat ${letter}`)
    }
  })
  toast({ tone: 'ok', title: 'Sent to DiO', message: letter })
}

function GenerateNdprDialog({ ids, onClose, onSent }: { ids: string[]; onClose: () => void; onSent: (id: string) => void }) {
  const d = useData()
  const [step, setStep] = useState(1)
  const [note, setNote] = useState('Mohon segera menyampaikan tindak lanjut sebelum tenggat.')
  const [quarter, setQuarter] = useState('TW III 2027')
  return (
    <Dialog
      isOpen
      wide={step === 2}
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title={step === 1 ? 'Generate NDPR (1/2): pick and note' : 'Generate NDPR (2/2): preview'}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={step === 1 ? close : () => setStep(1)}>
            {step === 1 ? 'Cancel' : 'Back'}
          </Button>
          {step === 1 ? (
            <Button isDisabled={!note.trim() || !quarter} onPress={() => setStep(2)}>
              Next
            </Button>
          ) : (
            <Button
              icon={<Icon name="check" size={18} />}
              onPress={() => {
                let id = ''
                store.update((data) => {
                  const seq = data.ndpr.length + 1
                  const first = data.ap.find((a) => a.id === ids[0])
                  const rek = first && data.rekomendasi.find((r) => r.id === first.rek)
                  id = `NDPR-${String(seq).padStart(2, '0')}`
                  const ndpr: Data['ndpr'][number] = {
                    id,
                    kkpt: rek ? rek.kkpt : '',
                    tanggal: PROTOTYPE_DATE,
                    triwulan: quarter,
                    catatan: note.trim(),
                    replied: 'Tidak',
                    dio: '',
                    aps: ids,
                    ndtpr: '',
                    ndtprNote: '',
                    ndtprSumber: '',
                    ndtprTgl: '',
                    status: 'New',
                    step: -1,
                    history: [],
                  }
                  pushHistory(data, ndpr, 'Draft NDPR')
                  data.ndpr.push(ndpr)
                })
                toast({
                  tone: 'ok',
                  title: `${id} drafted`,
                  message: 'Submit it for approval: KTA, MA and the Internal Audit Head approve before DiO.',
                })
                onSent(id)
                close()
              }}
            >
              Save draft
            </Button>
          )}
        </>
      )}
    >
      {step === 1 ? (
        <>
          <Select
            label="Triwulan pemantauan"
            isRequired
            size="md"
            items={optionsOf(QUARTERS)}
            value={quarter}
            onChange={(k) => setQuarter(String(k ?? ''))}
          />
          <p className="m-0">Action Plan terpilih:</p>
          <ul className="m-0 pl-5">
            {ids.map((id) => (
              <li key={id}>
                <b>{id}</b> {d.ap.find((a) => a.id === id)?.name}
              </li>
            ))}
          </ul>
          <TextField label="Catatan Reminder" isRequired rows={4} value={note} onChange={setNote} />
        </>
      ) : (
        <DocSheet
          title="NOTA DINAS PEMANTAUAN REMEDIASI"
          sub={`${quarter}, ${formatDate(PROTOTYPE_DATE)}`}
          parts={[
            { title: 'Catatan', body: note.trim() },
            { title: 'Action Plan', body: ids.join(', ') },
          ]}
        />
      )}
    </Dialog>
  )
}

function NdprDetailDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const d = useData()
  const ndpr = collection<Data['ndpr'][number] & WfRecord>(d, 'ndpr').find((x) => x.id === id)
  if (!ndpr) return null
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title={`${ndpr.id} (${ndpr.triwulan ?? ''})`}
      footer={(close) => (
        <>
          {ndpr.status === 'Approved' && !ndpr.dio && currentRole(d) === 'ATA' && (
            <Button icon={<Icon name="send" size={18} />} onPress={() => sendToDio('ndpr', ndpr.id, 330)}>
              Send to DiO
            </Button>
          )}
          <Button variant="secondary" onPress={close}>
            Close
          </Button>
        </>
      )}
    >
      <DocSheet
        title="NOTA DINAS PEMANTAUAN REMEDIASI"
        sub={`${ndpr.triwulan ?? ''}, ${formatDate(ndpr.tanggal)}${ndpr.dio ? `, ${ndpr.dio}` : ''}`}
        parts={[
          { title: 'Catatan', body: ndpr.catatan },
          { title: 'Action Plan', body: (ndpr.aps ?? []).join(', ') },
          ...(ndpr.ndtpr ? [{ title: `NDTPR ${ndpr.ndtpr}`, body: ndpr.ndtprNote ?? '-' }] : []),
        ]}
      />
      <WorkflowPanel
        coll="ndpr"
        rec={ndpr}
        title="NDPR"
        checks={() => ({ errors: ndpr.catatan?.trim() ? [] : ['Catatan Reminder'] })}
      />
    </Dialog>
  )
}

function GenerateLapmonDialog({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const d = useData()
  const [quarter, setQuarter] = useState('TW III 2027')
  const report = monitoringReport(d.ap.filter((a) => a.status !== 'Canceled').map((a) => approvedMonitoring(d, a)))
  return (
    <Dialog
      isOpen
      wide
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title="Laporan Monitoring RPM"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            icon={<Icon name="check" size={18} />}
            onPress={() => {
              let id = ''
              store.update((data) => {
                const list = lapmonOf(data)
                id = `LMR-${String(list.length + 1).padStart(2, '0')}`
                const lapmon: Lapmon = {
                  id,
                  nomor: `R.${String(list.length + 1).padStart(3, '0')}-HOA/LMR/2027`,
                  triwulan: quarter,
                  tanggal: PROTOTYPE_DATE,
                  rows: report.rows,
                  total: report.total,
                  status: 'New',
                  step: -1,
                  history: [],
                }
                pushHistory(data, lapmon, 'Draft Laporan Monitoring RPM')
                data.lapmon = [...list, lapmon]
              })
              toast({
                tone: 'ok',
                title: `${id} drafted`,
                message: 'Submit it: KTA reviews, MA approves, the Internal Audit Head ratifies.',
              })
              onMade(id)
              close()
            }}
          >
            Save draft
          </Button>
        </>
      )}
    >
      <Select label="Posisi triwulan" size="md" items={optionsOf(QUARTERS)} value={quarter} onChange={(k) => setQuarter(String(k ?? ''))} />
      <EvaluationTable rows={report.rows} total={report.total} />
    </Dialog>
  )
}

function EvaluationTable({ rows, total }: { rows: MonitoringRow[]; total: number }) {
  return (
    <DataTable
      label="Hasil evaluasi RPM"
      rowKey={(r) => r.no}
      rows={[...rows, { no: 'Total', label: 'TOTAL', count: total, pct: total ? 100 : 0 }]}
      columns={[
        { id: 'no', header: 'No', nowrap: true, cell: (r) => r.no },
        { id: 'l', header: 'Hasil Evaluasi RPM', cell: (r) => r.label },
        { id: 'n', header: 'Rekomendasi', align: 'end', cell: (r) => r.count },
        { id: 'p', header: '%', align: 'end', cell: (r) => `${r.pct}%` },
      ]}
    />
  )
}

function LapmonDetailDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const d = useData()
  const lapmon = lapmonOf(d).find((x) => x.id === id)
  if (!lapmon) return null
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title={`${lapmon.nomor} (${lapmon.triwulan})`}
      footer={(close) => (
        <>
          {lapmon.status === 'Approved' && !lapmon.dio && currentRole(d) === 'ATA' && (
            <Button icon={<Icon name="send" size={18} />} onPress={() => sendToDio('lapmon', lapmon.id, 610)}>
              Send to DiO
            </Button>
          )}
          <Button variant="secondary" onPress={close}>
            Close
          </Button>
        </>
      )}
    >
      <DocSheet
        title="LAPORAN MONITORING REALISASI PERBAIKAN MANAJEMEN"
        sub={`Posisi ${lapmon.triwulan}, ${formatDate(lapmon.tanggal)}${lapmon.dio ? `, ${lapmon.dio}` : ''}`}
        parts={[
          {
            title: 'Pengantar',
            body: 'Bersama ini kami sampaikan hasil evaluasi Realisasi Perbaikan Manajemen berdasarkan Nota Dinas Tindak Lanjut Pelaksanaan Remediasi.',
          },
        ]}
      />
      <EvaluationTable rows={lapmon.rows} total={lapmon.total} />
      <WorkflowPanel coll="lapmon" rec={lapmon} title="Laporan Monitoring RPM" />
    </Dialog>
  )
}
