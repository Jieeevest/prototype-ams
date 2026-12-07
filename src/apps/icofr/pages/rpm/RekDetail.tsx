import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { store, useData } from '../../data'
import type { Ap, Rekomendasi } from '../../data/types'
import { byId, names } from '../../lookups'
import { monitoringLabel } from '../../rpm'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { DateRangeField } from '../../../../components/ui/DateRangeField'
import { DetailPage, DocLink, MultiLine, MutedText, NotFound } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { EditSelect, EditText, SaveDraftButton } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Section } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { Meta } from '../../../../components/ui/Tag'
import { SteppedPage } from '../../../../components/ui/Steps'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { useDraft } from '../../../../lib/draft'
import { formatDate } from '../../../../lib/format'
import { currentRole } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import {
  CancelDialog,
  StatusPair,
  activeOf,
  approvedMonitoring,
  apsOf,
  optionsOf,
} from './common'

const MAKER_ROLES = ['ATA', 'ATA2', 'KTA', 'MA']

export const SEQUENTIAL_APPROVAL_GAP = (
  <Gap
    ids="BRD-RPM-1"
    note="Built as two sequential layers (Checker, then Signer, for client and auditor). The BRD names both but does not say they approve in sequence: BRI to confirm."
  />
)

type RekDialog = 'ap' | 'cancel'

export function RekDetail() {
  const { id } = useParams()
  const d = useData()
  const navigate = useNavigate()
  const rek = byId(d.rekomendasi, id)
  const draft = useDraft(rek)
  const [dialog, setDialog] = useState<RekDialog | null>(null)
  if (!rek) return <NotFound what="Recommendation" back="/icofr/rpm" />
  const n = names(d)
  const role = currentRole(d)
  const kkpt = d.kkpt.find((k) => k.id === rek.kkpt)
  const aps = apsOf(d, rek.id)
  const activeAps = activeOf(aps)
  const canceled = rek.status === 'Canceled'
  const asMaker = role === 'ATA' && !canceled
  const starts = activeAps.map((a) => a.start).filter((s): s is string => !!s).sort()
  const deadlines = activeAps.map((a) => a.deadline).filter(Boolean).sort()
  const auto = <MutedText>Otomatis dari Action Plan</MutedText>
  const auditors = d.users.filter((u) => MAKER_ROLES.includes(u.role))
  const userField = (
    key: 'makerAuditor' | 'checkerAuditor' | 'signerAuditor',
    label: string,
    users: Array<{ id: string; name: string; jabatan: string }>,
    edit: boolean,
  ) => (
    <EditSelect
      edit={edit}
      label={label}
      value={draft.get(key, '')}
      options={users.map((u): [string, string] => [u.id, `${u.name} · ${u.jabatan}`])}
      onChange={(value) => draft.set(key, value)}
      view={n.user(rek[key])}
    />
  )
  const save = () => {
    if (!draft.get('judul', '').trim() || !draft.get('uraian', '').trim())
      return toast({ tone: 'err', message: 'Judul and Uraian Rekomendasi are required.' })
    store.update((data) => {
      const rec = data.rekomendasi.find((r) => r.id === rek.id)
      if (!rec) return
      const fields = Object.keys(draft.draft).join(', ')
      Object.assign(rec, draft.draft)
      pushHistory(data, rec, 'Ubah rekomendasi', fields)
    })
    draft.clear()
    toast({ tone: 'ok', title: 'Saved', message: 'Recommendation saved.' })
  }
  const information = (
    <FieldGrid
      fields={[
        {
          label: 'Nomor Rekomendasi',
          value: (
            <>
              {rek.id} <MutedText>Automated by system</MutedText>
            </>
          ),
        },
        { label: 'Status Rekomendasi', value: <StatusPair doc={rek.status ?? 'Approved'} rem={rek.remediasi} /> },
        {
          label: 'Judul Rekomendasi',
          full: true,
          value: <EditText edit={asMaker} label="Judul Rekomendasi" value={draft.get('judul')} onChange={(v) => draft.set('judul', v)} />,
        },
        {
          label: 'Nomor/Judul Matriks Defisiensi',
          full: true,
          value: (
            <>
              <DocLink href={`/icofr/kkpt/${rek.kkpt}`}>{kkpt?.nomor ?? rek.kkpt}</DocLink> {kkpt?.name}
            </>
          ),
        },
        {
          label: 'Uraian Rekomendasi Perbaikan',
          full: true,
          value: (
            <EditText
              edit={asMaker}
              label="Uraian Rekomendasi Perbaikan"
              rows={5}
              value={draft.get('uraian', '')}
              onChange={(v) => draft.set('uraian', v)}
            />
          ),
        },
        {
          label: 'Estimasi Waktu Mulai',
          full: true,
          value: starts.length ? (
            <>
              {formatDate(starts[0])} {auto}
            </>
          ) : (
            '-'
          ),
        },
        {
          label: 'Estimasi Waktu Selesai',
          full: true,
          value: deadlines.length ? (
            <>
              {formatDate(deadlines[deadlines.length - 1])} {auto}
            </>
          ) : (
            '-'
          ),
        },
        {
          label: 'Tanggapan Manajemen (dari auditee)',
          full: true,
          value: (
            <EditText
              edit={asMaker}
              label="Tanggapan Manajemen (dari auditee)"
              rows={4}
              value={draft.get('tanggapan', '')}
              onChange={(v) => draft.set('tanggapan', v)}
            />
          ),
        },
        ...(canceled ? [{ label: 'Justifikasi Pembatalan', full: true, value: <MultiLine>{rek.cancelReason}</MultiLine> }] : []),
      ]}
    />
  )
  const extra = (
    <FieldGrid
      fields={[
        { label: 'MAPA', value: kkpt ? <DocLink href={`/icofr/mapa/${kkpt.mapa}`}>{kkpt.mapa}</DocLink> : '-' },
        {
          label: 'Tipe Rekomendasi',
          value: (
            <>
              <EditSelect
                edit={asMaker}
                label="Tipe Rekomendasi"
                value={draft.get('tipe')}
                options={d.lov.tipeRekomendasi}
                onChange={(v) => draft.set('tipe', v)}
              />{' '}
              <Meta icon="info" tone="warn">Nilai ilustrasi: BRD tidak memuat daftar</Meta>
            </>
          ),
        },
      ]}
    />
  )
  const stakeholders = (
    <FieldGrid
      fields={[
        {
          label: 'Narahubung auditee (PIC Client Owner)',
          value: (
            <EditText
              edit={asMaker}
              label="Narahubung auditee (PIC Client Owner)"
              value={draft.get('picOwner', '')}
              onChange={(v) => draft.set('picOwner', v)}
              view={rek.picOwner || '-'}
            />
          ),
        },
        { label: 'Maker Auditor', value: userField('makerAuditor', 'Maker Auditor', auditors, asMaker) },
        { label: 'Checker Auditor', value: userField('checkerAuditor', 'Checker Auditor', auditors, asMaker) },
        { label: 'Signer Auditor', value: userField('signerAuditor', 'Signer Auditor', auditors, asMaker) },
      ]}
    />
  )
  const apTable = (
    <DataTable
      label="Action plans"
      rowKey={(a) => a.id}
      rows={aps}
      empty="Belum ada Action Plan."
      onRowAction={(key) => navigate(`/icofr/rpm/ap/${String(key)}`)}
      columns={[
        { id: 'id', header: 'Nomor Action Plan', nowrap: true, cell: (a) => <DocLink href={`/icofr/rpm/ap/${a.id}`}>{a.id}</DocLink> },
        { id: 'name', header: 'Judul Action Plan', cell: (a) => <b>{a.name}</b> },
        { id: 'st', header: 'Status Action Plan', cell: (a) => <StatusPair doc={a.status} rem={a.remediasi} /> },
        { id: 'sop', header: 'Hasil Pemantauan (SOP)', cell: (a) => monitoringLabel(approvedMonitoring(d, a)) },
        { id: 'pic', header: 'Narahubung auditee', cell: (a) => n.user(a.picOwner ?? rek.picOwner) },
      ]}
    />
  )
  return (
    <DetailPage
      kicker={`Rekomendasi · ${rek.id}`}
      title={rek.judul}
      statuses={[rek.status === 'Canceled' ? 'Canceled' : rek.remediasi]}
      actions={
        <>
          {asMaker && (
            <Button variant="ghost" onPress={() => setDialog('cancel')}>
              Cancel Rekomendasi Perbaikan
            </Button>
          )}
          {asMaker && <SaveDraftButton dirty={draft.dirty} onSave={save} />}
        </>
      }
    >
      <SteppedPage
        label="Recommendation steps"
        steps={[
          {
            id: 'rek',
            label: 'Rekomendasi',
            sub: rek.tipe || '',
            content: (
              <>
                <Section title="Rekomendasi Perbaikan Information">{information}</Section>
                <Section title="Informasi tambahan (BRD, bukan dari UI Simulasi)">{extra}</Section>
              </>
            ),
          },
          {
            id: 'stake',
            label: 'Stakeholders',
            sub: 'Narahubung auditee dan auditor',
            content: (
              <Section
                title="Stakeholders"
                actions={
                  <>
                    {SEQUENTIAL_APPROVAL_GAP}
                  </>
                }
              >
                {stakeholders}
                {!asMaker && (
                  <MutedText>
                    Auditee tidak memakai sistem ini: Maker Auditor mencatat narahubung auditee dan menetapkan auditor pemeriksa.
                  </MutedText>
                )}
              </Section>
            ),
          },
          {
            id: 'ap',
            label: 'Action Plan',
            sub: `${activeAps.length} action plan`,
            state: activeAps.length ? 'done' : undefined,
            content: (
              <Section
                title="Action Plan"
                actions={
                  <>
                    {asMaker && (
                      <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog('ap')}>
                        Create Action Plan
                      </Button>
                    )}
                  </>
                }
              >
                {apTable}
              </Section>
            ),
          },
        ]}
      />
      {dialog === 'ap' && <CreateApDialog rek={rek} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelDialog kind="rek" id={rek.id} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}

function CreateApDialog({ rek, onClose }: { rek: Rekomendasi; onClose: () => void }) {
  const d = useData()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    name: '',
    desc: '',
    output: '',
    kategori: '',
    start: '',
    deadline: '',
    picOwner: rek.picOwner ?? '',
  })
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const valid = form.name.trim() && form.kategori && form.deadline
  return (
    <Dialog
      isOpen
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title="Create Action Plan"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!valid}
            onPress={() => {
              const kkpt = d.kkpt.find((k) => k.id === rek.kkpt)
              const apId = `AP-${rek.id.replace(/^REK-/, '')}-${apsOf(d, rek.id).length + 1}`
              store.update((data) => {
                const ap: Ap = {
                  id: apId,
                  rek: rek.id,
                  name: form.name,
                  desc: form.desc,
                  output: form.output,
                  kategori: form.kategori,
                  start: form.start,
                  deadline: form.deadline,
                  picOwner: form.picOwner,
                  followClient: '',
                  remediasi: 'Tidak Dilakukan Remediasi',
                  status: 'New',
                  step: -1,
                  ineffectiveToD: kkpt?.tipeDefisiensi === 'OD',
                  history: [],
                }
                pushHistory(data, ap, 'Create Action Plan')
                data.ap.push(ap)
              })
              toast({ tone: 'ok', message: `Action Plan ${apId} created. The Maker Auditor records the auditee's follow-up on it.` })
              close()
              navigate(`/icofr/rpm/ap/${apId}`)
            }}
          >
            Create
          </Button>
        </>
      )}
    >
      <TextField label="Judul Action Plan" isRequired size="md" value={form.name} onChange={set('name')} />
      <TextField label="Uraian Action Plan" rows={3} value={form.desc} onChange={set('desc')} />
      <TextField label="Output yang diharapkan" rows={3} value={form.output} onChange={set('output')} />
      <Select
        label="Kategori Action Plan"
        isRequired
        size="md"
        items={optionsOf(d.lov.kategoriAP)}
        value={form.kategori || null}
        onChange={(k) => set('kategori')(String(k ?? ''))}
      />
      <TextField label="Narahubung auditee (PIC Action Plan Owner)" size="md" value={form.picOwner} onChange={set('picOwner')} />
      <DateRangeField
        label="Estimasi Waktu Mulai dan Selesai"
        isRequired
        size="md"
        value={{ start: form.start, end: form.deadline }}
        onChange={(range) => {
          set('start')(range.start)
          set('deadline')(range.end)
        }}
      />
    </Dialog>
  )
}
