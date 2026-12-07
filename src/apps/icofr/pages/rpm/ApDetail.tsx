import { useState } from 'react'
import { useParams } from 'react-router'
import { store, useData, type Data } from '../../data'
import type { Ap, Rekomendasi, Verif } from '../../data/types'
import { PROTOTYPE_DATE, names } from '../../lookups'
import { monitoringLabel, monitoringOf } from '../../rpm'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { DataTable } from '../../../../components/ui/DataTable'
import { DetailPage, DocLink, MultiLine, MutedText, NotFound } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { CheckList, DocSheet } from '../../../../components/ui/Doc'
import { EditDateRange, EditSelect, EditText, SaveDraftButton } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { SteppedPage } from '../../../../components/ui/Steps'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { useDraft } from '../../../../lib/draft'
import { formatDate } from '../../../../lib/format'
import { collection, currentRole } from '../../../../lib/store'
import { canSubmit, missingFields, pushHistory, type WfRecord } from '../../../../lib/workflow'
import {
  CancelDialog,
  StatusPair,
  SupportingFiles,
  followUpRoute,
  lini2Error,
  openNegotiationNote,
  optionsOf,
  reagreement,
  retestCheck,
  MONITORING_CATEGORIES,
  MONITORING_SUBS,
  type Negosiasi,
} from './common'
import { SEQUENTIAL_APPROVAL_GAP } from './RekDetail'

const CHANGE_TYPES = ['Uraian Action Plan', 'Tenggat Waktu Penyelesaian']

type ApDialog = 'neg' | 'ba' | 'cancel'

type NegotiationAction = 'submit' | 'approve' | 'reject' | 'reset'

const ndprsOf = (d: Data, apId: string) => d.ndpr.filter((n) => (n.aps ?? []).includes(apId)).reverse()

function NdtprEvaluation({ ap, verif }: { ap: Ap; verif?: Verif }) {
  const d = useData()
  const reply = ndprsOf(d, ap.id).find((n) => n.replied === 'Ya')
  const monitoring = monitoringOf(ap, verif?.status === 'Approved' ? verif.kesimpulan : undefined)
  const [form, setForm] = useState({ remediasi: ap.remediasi, kategori: monitoring.kategori, sub: monitoring.sub ?? MONITORING_SUBS[0] })
  const edit = currentRole(d) === 'ATA' && !!reply && ap.status !== 'Canceled'
  const dirty =
    form.remediasi !== ap.remediasi ||
    form.kategori !== monitoring.kategori ||
    (form.kategori === 'Dalam Pemantauan' && form.sub !== monitoring.sub)
  return (
    <Section
      title="Evaluasi NDTPR (Maker Auditor)"
      actions={
        edit && (
          <Button
            size="sm"
            isDisabled={!dirty}
            onPress={() => {
              store.update((data) => {
                const rec = data.ap.find((a) => a.id === ap.id)
                if (rec) {
                  rec.remediasi = form.remediasi
                  rec.pemantauan =
                    form.kategori === 'Dalam Pemantauan' ? { kategori: 'Dalam Pemantauan', sub: form.sub } : { kategori: form.kategori }
                  pushHistory(data, rec, 'Evaluasi NDTPR', `${reply?.ndtpr ?? ''}: ${form.remediasi}; ${monitoringLabel(rec.pemantauan)}`)
                }
              })
              toast({ tone: 'ok', title: 'Status set', message: `${ap.id}: ${form.remediasi}.` })
            }}
          >
            Simpan status
          </Button>
        )
      }
    >
      <FieldGrid
        fields={[
          {
            label: 'NDTPR terakhir',
            value: reply ? (
              <>
                {reply.ndtpr}{' '}
                <MutedText>
                  atas {reply.id}, {reply.triwulan ?? '-'}
                </MutedText>
              </>
            ) : (
              <MutedText>Belum ada NDTPR untuk action plan ini.</MutedText>
            ),
          },
          { label: 'Catatan auditee (dari NDTPR)', value: reply?.ndtprNote || '-' },
          { label: 'Sumber dokumen NDTPR', value: reply?.ndtprSumber ? `${reply.ndtprSumber}, diterima ${formatDate(reply.ndtprTgl)}` : '-' },
          {
            label: 'Status Action Plan',
            value: (
              <EditSelect
                edit={edit}
                label="Status Action Plan"
                value={form.remediasi}
                options={d.lov.remediasi}
                onChange={(v) => setForm((f) => ({ ...f, remediasi: v }))}
                view={<StatusPill label={ap.remediasi} size="sm" />}
              />
            ),
          },
          {
            label: 'Kategori hasil pemantauan (SOP)',
            value: (
              <EditSelect
                edit={edit}
                label="Kategori hasil pemantauan"
                value={form.kategori}
                options={[...MONITORING_CATEGORIES]}
                onChange={(v) => setForm((f) => ({ ...f, kategori: v }))}
                view={<StatusPill label={monitoringLabel(monitoring)} size="sm" />}
              />
            ),
          },
          ...(edit && form.kategori === 'Dalam Pemantauan'
            ? [
                {
                  label: 'Sub-status Dalam Pemantauan',
                  full: true,
                  value: (
                    <EditSelect
                      edit
                      label="Sub-status Dalam Pemantauan"
                      value={form.sub}
                      options={[...MONITORING_SUBS]}
                      onChange={(v) => setForm((f) => ({ ...f, sub: v }))}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      {!reply && (
        <Callout>
          The Maker Auditor sets the status once the NDTPR from the auditee has been recorded in Remediation Monitoring.
        </Callout>
      )}
    </Section>
  )
}

function Lini2Section({ ap }: { ap: Ap }) {
  const d = useData()
  const saved = ap.lini2 ?? { status: 'Not Started', too: false, pct: 0, tahun: '', ba: '', sumberDok: '', tglTerima: '' }
  const [form, setForm] = useState({ ...saved, pct: String(saved.pct ?? 0) })
  const edit = currentRole(d) === 'ATA' && ap.status !== 'Canceled'
  const error = lini2Error({ status: form.status, too: form.too, pct: Number(form.pct) }) ?? (edit && (!form.sumberDok.trim() || !form.tglTerima) ? 'Isi sumber dokumen dan tanggal diterima dari Lini 2.' : undefined)
  const rek = d.rekomendasi.find((r) => r.id === ap.rek)
  const kkpt = rek && d.kkpt.find((k) => k.id === rek.kkpt)
  const route = followUpRoute(edit ? form.status : saved.status)
  return (
    <Section
      title="Pemantauan Remediasi Lini 2 (dicatat Lini 3)"
      actions={
        edit && (
          <Button
            size="sm"
            onPress={() => {
              if (error) return toast({ tone: 'err', message: error })
              store.update((data) => {
                const rec = data.ap.find((a) => a.id === ap.id)
                if (rec) {
                  rec.lini2 = {
                    status: form.status,
                    too: form.too,
                    pct: Number(form.pct),
                    tahun: form.tahun,
                    ba: form.ba,
                    sumberDok: form.sumberDok.trim(),
                    tglTerima: form.tglTerima,
                  }
                  pushHistory(data, rec, 'Status pemantauan Lini 2 dicatat Lini 3', `${form.status} · ${form.pct}% · ${form.sumberDok.trim()}`)
                }
              })
              toast({ tone: 'ok', message: `Lini 2 status ${form.status} saved.` })
            }}
          >
            Simpan
          </Button>
        )
      }
    >
      <FieldGrid
        fields={[
          {
            label: 'Status Lini 2',
            value: (
              <EditSelect
                edit={edit}
                label="Status Lini 2"
                value={form.status}
                options={d.lov.lini2Status}
                onChange={(v) => setForm((f) => ({ ...f, status: v }))}
                view={<StatusPill label={saved.status} size="sm" />}
              />
            ),
          },
          {
            label: 'Divalidasi TOO Lini 2',
            value: edit ? (
              <Checkbox isSelected={!!form.too} onChange={(v) => setForm((f) => ({ ...f, too: v }))}>
                TOO Lini 2 efektif
              </Checkbox>
            ) : saved.too ? (
              'Ya'
            ) : (
              'Tidak'
            ),
          },
          {
            label: 'Persentase penyelesaian',
            value: (
              <EditText
                edit={edit}
                label="Persentase penyelesaian"
                type="number"
                value={form.pct}
                onChange={(v) => setForm((f) => ({ ...f, pct: v }))}
                view={`${saved.pct ?? 0}%`}
              />
            ),
          },
          {
            label: 'Target tahun penyelesaian',
            value: (
              <EditSelect
                edit={edit}
                label="Target tahun penyelesaian"
                value={form.tahun}
                options={['2026', '2027', '2028', 'Setelah 2028', 'N/A']}
                onChange={(v) => setForm((f) => ({ ...f, tahun: v }))}
              />
            ),
          },
          {
            label: 'Berita Acara Remediasi (status dan tautan)',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Berita Acara Remediasi"
                value={form.ba}
                onChange={(v) => setForm((f) => ({ ...f, ba: v }))}
                view={saved.ba || '-'}
              />
            ),
          },
          {
            label: 'Sumber dokumen dari Lini 2',
            value: (
              <EditText
                edit={edit}
                label="Sumber dokumen dari Lini 2"
                value={form.sumberDok}
                onChange={(v) => setForm((f) => ({ ...f, sumberDok: v }))}
                view={saved.sumberDok || '-'}
              />
            ),
          },
          {
            label: 'Tanggal diterima dari Lini 2',
            value: (
              <EditText
                edit={edit}
                label="Tanggal diterima dari Lini 2"
                type="date"
                value={form.tglTerima}
                onChange={(v) => setForm((f) => ({ ...f, tglTerima: v }))}
                view={saved.tglTerima ? formatDate(saved.tglTerima) : '-'}
              />
            ),
          },
          {
            label: 'Tindak lanjut auditor',
            full: true,
            value: (
              <>
                <StatusPill label={route} size="sm" />{' '}
                {route.startsWith('Pengujian') && kkpt ? (
                  <DocLink href={`/icofr/kkpa/${kkpt.kkpa}`}>KKPA {kkpt.kkpa}</DocLink>
                ) : route.startsWith('Kuantifikasi') ? (
                  <DocLink href="/icofr/ptd">PTD</DocLink>
                ) : null}
              </>
            ),
          },
        ]}
      />
      {edit && error && <Callout tone="warn">{error}</Callout>}
      {!edit && (
        <MutedText>
          Data dari Lini 2, dicatat Maker Auditor dengan dokumen sumbernya. Completed (validated by the Lini 2 TOO) goes to remediation
          testing; Done, On Progress and Not Started go to deficiency quantification.
        </MutedText>
      )}
    </Section>
  )
}

function actOnNegotiation(d: Data, rek: Rekomendasi, negId: string, action: NegotiationAction) {
  const steps = d.workflows.neg.steps
  let message = ''
  store.update((data) => {
    const rec = data.rekomendasi.find((r) => r.id === rek.id)
    const neg = rec?.negosiasi?.find((x) => x.id === negId)
    if (!rec || !neg) return
    if (action === 'submit') Object.assign(neg, { status: 'In Review', step: 0 })
    else if (action === 'reject') Object.assign(neg, { status: 'Rejected', step: -1 })
    else if (action === 'reset') Object.assign(neg, { status: 'Draft', step: -1 })
    else Object.assign(neg, (neg.step ?? 0) >= steps.length - 1 ? { status: 'Approved', step: -1 } : { status: 'In Review', step: (neg.step ?? 0) + 1 })
    if (neg.status === 'Approved') {
      const ap = data.ap.find((a) => a.id === neg.ap)
      if (ap) {
        const before = (rec.negosiasi ?? []).filter((x) => x.ap === ap.id && x.status === 'Approved' && x.id !== neg.id).length
        const rule = reagreement(before, neg.tanggal ?? '2027-09-15', ap.deadline)
        Object.assign(neg, { uraianAwal: ap.desc, tenggatAwal: ap.deadline })
        if (neg.uraianBaru) ap.desc = neg.uraianBaru
        if (neg.tenggatBaru) ap.deadline = neg.tenggatBaru
        pushHistory(
          data,
          ap,
          `Negosiasi ${neg.id} disetujui`,
          [neg.uraianBaru && 'uraian', neg.tenggatBaru && `tenggat ${neg.tenggatBaru}`].filter(Boolean).join(', '),
        )
        if (rule.tidakMemadai) {
          ap.pemantauan = { kategori: 'Tidak Memadai' }
          pushHistory(data, ap, 'Tidak Memadai', `${rule.warn ?? ''} Hitung eksposur pada PTD.`)
        }
      }
    }
    message = `${neg.id}: ${neg.status}${neg.status === 'In Review' ? `, next ${steps[neg.step ?? 0]?.label}` : ''}${
      neg.status === 'Approved' ? ', applied to the action plan' : ''
    }.`
  })
  toast({ tone: action === 'reject' ? 'err' : 'ok', message })
}

export function ApDetail() {
  const { id } = useParams()
  const d = useData()
  const ap = collection<Ap & WfRecord>(d, 'ap').find((x) => x.id === id)
  const verif = ap ? collection<Verif & WfRecord>(d, 'verif').find((v) => v.ap === ap.id) : undefined
  const draft = useDraft(ap)
  const verifDraft = useDraft(verif)
  const [dialog, setDialog] = useState<ApDialog | null>(null)
  if (!ap) return <NotFound what="Action Plan" back="/icofr/rpm" />
  const n = names(d)
  const role = currentRole(d)
  const rek = d.rekomendasi.find((r) => r.id === ap.rek)
  const kkpt = rek && d.kkpt.find((k) => k.id === rek.kkpt)
  const canceled = ap.status === 'Canceled'
  const asMaker = role === 'ATA' && ['New', 'Rejected', 'Draft'].includes(ap.status)
  const asClient = canSubmit(d, 'ap', ap)
  const asVerifier = !!verif && canSubmit(d, 'verif', verif)
  const negotiations: Negosiasi[] = rek?.negosiasi ?? []
  const control = kkpt ? d.controls.find((c) => c.id === kkpt.ctl) : undefined
  const retest = () => (control ? retestCheck(control.frequency, PROTOTYPE_DATE, `${PROTOTYPE_DATE.slice(0, 4)}-12-31`) : undefined)
  const save = () => {
    if (asMaker || asClient) {
      if (asMaker && (!draft.get('name', '').trim() || !draft.get('kategori') || !draft.get('deadline')))
        return toast({ tone: 'err', message: 'Judul, Kategori and Estimasi Waktu Selesai are required.' })
      store.update((data) => {
        const rec = data.ap.find((a) => a.id === ap.id)
        if (!rec) return
        const fields = Object.keys(draft.draft).join(', ')
        Object.assign(rec, draft.draft)
        pushHistory(data, rec, 'Save as Draft', fields)
      })
      draft.clear()
      toast({ tone: 'ok', title: 'Saved', message: 'Action Plan draft saved.' })
    } else if (verif) {
      const check = retest()
      if (verifDraft.get('retest') === 'Ya' && check && !check.ok)
        return toast({ tone: 'err', title: 'Retest not possible', message: check.note })
      store.update((data) => {
        const rec = data.verif.find((v) => v.id === verif.id)
        if (rec) Object.assign(rec, verifDraft.draft)
      })
      verifDraft.clear()
      toast({ tone: 'ok', title: 'Saved', message: 'Verification saved.' })
    }
  }
  const createVerification = () => {
    store.update((data) => {
      data.verif = [
        ...data.verif,
        {
          id: `VER-${ap.id}`,
          ap: ap.id,
          uraian: '',
          kesimpulan: '',
          retest: 'Tidak',
          metode: 'Verifikasi langsung',
          status: 'New',
          step: -1,
          history: [],
        },
      ]
    })
    toast({ tone: 'ok', message: 'Verification created.' })
  }
  const routeToPtd = () => {
    if (verif) {
      store.update((data) => {
        const rec = data.verif.find((v) => v.id === verif.id)
        if (rec) {
          rec.retest = 'Tidak'
          rec.route = 'PTD'
          pushHistory(data, rec, 'Diteruskan ke PTD', retest()?.note ?? '')
        }
      })
      verifDraft.clear()
      toast({
        tone: 'info',
        title: 'Routed to the PTD',
        message: 'The control is concluded Tidak Efektif; quantify its exposure in the PTD.',
      })
    }
  }
  const information = (
    <FieldGrid
      fields={[
        {
          label: 'Nomor Action Plan',
          value: (
            <>
              {ap.id} <MutedText>Automated by system</MutedText>
            </>
          ),
        },
        {
          label: 'Status Action Plan',
          value: (
            <>
              <StatusPair doc={ap.status} rem={ap.remediasi} />{' '}
              <StatusPill
                label={monitoringLabel(monitoringOf(ap, verif?.status === 'Approved' ? verif.kesimpulan : undefined))}
                size="sm"
              />
            </>
          ),
        },
        {
          label: 'Judul Action Plan',
          full: true,
          value: <EditText edit={asMaker} label="Judul Action Plan" value={draft.get('name')} onChange={(v) => draft.set('name', v)} />,
        },
        {
          label: 'Nomor Rekomendasi Perbaikan',
          full: true,
          value: (
            <>
              <DocLink href={`/icofr/rpm/rek/${ap.rek}`}>{ap.rek}</DocLink> {rek?.judul}
            </>
          ),
        },
        {
          label: 'Uraian Action Plan',
          full: true,
          value: (
            <EditText
              edit={asMaker}
              label="Uraian Action Plan"
              rows={4}
              value={draft.get('desc', '')}
              onChange={(v) => draft.set('desc', v)}
            />
          ),
        },
        {
          label: 'Output yang diharapkan',
          full: true,
          value: (
            <EditText
              edit={asMaker}
              label="Output yang diharapkan"
              rows={3}
              value={draft.get('output', '')}
              onChange={(v) => draft.set('output', v)}
            />
          ),
        },
        { label: 'Narahubung auditee (PIC Action Plan Owner)', value: n.user(ap.picOwner ?? rek?.picOwner) },
        {
          label: 'Kategori Action Plan',
          value: (
            <EditSelect
              edit={asMaker}
              label="Kategori Action Plan"
              value={draft.get('kategori')}
              options={d.lov.kategoriAP}
              onChange={(v) => draft.set('kategori', v)}
            />
          ),
        },
        {
          label: 'Estimasi Waktu Mulai dan Selesai',
          full: true,
          value: (
            <EditDateRange
              edit={asMaker}
              isRequired
              label="Estimasi Waktu Mulai dan Selesai"
              start={draft.get('start', '')}
              end={draft.get('deadline')}
              onChange={(start, end) => {
                draft.set('start', start)
                draft.set('deadline', end)
              }}
            />
          ),
        },
        ...(canceled ? [{ label: 'Justifikasi Pembatalan', full: true, value: <MultiLine>{ap.cancelReason}</MultiLine> }] : []),
      ]}
    />
  )
  const extra = (
    <>
      <FieldGrid
        fields={[
          {
            label: 'Matriks Defisiensi',
            value: rek ? (
              <>
                <DocLink href={`/icofr/kkpt/${rek.kkpt}`}>{kkpt?.nomor ?? rek.kkpt}</DocLink>
                {kkpt && <StatusPill label={kkpt.status} size="sm" />}
              </>
            ) : (
              '-'
            ),
          },
          { label: 'ToD tidak efektif', value: ap.ineffectiveToD ? 'Ya' : 'Tidak' },
        ]}
      />
      <Callout>
        Auditee dan Lini 2 tidak memakai sistem ini. Maker Auditor (ATA) mencatat action plan dan tindak lanjut dari auditee beserta
        dokumen sumbernya, lalu KTA memverifikasi.
      </Callout>
    </>
  )
  const files = [...(ap.files ?? []), ...(verif?.files ?? [])]
  const followUp = (
    <>
      <FieldGrid
        fields={[
          {
            label: 'Uraian Hasil Penindaklanjutan Action Plan (dari auditee)',
            full: true,
            value: (
              <EditText
                edit={asClient}
                label="Uraian Hasil Penindaklanjutan Action Plan (dari auditee)"
                rows={5}
                value={draft.get('followClient', '')}
                onChange={(v) => draft.set('followClient', v)}
              />
            ),
          },
          {
            label: 'Sumber dokumen dari auditee',
            value: (
              <EditText
                edit={asClient}
                label="Sumber dokumen dari auditee"
                value={draft.get('sumberDok', '')}
                onChange={(v) => draft.set('sumberDok', v)}
                view={ap.sumberDok || '-'}
              />
            ),
          },
          {
            label: 'Tanggal diterima dari auditee',
            value: (
              <EditText
                edit={asClient}
                label="Tanggal diterima dari auditee"
                type="date"
                value={draft.get('tglTerima', '')}
                onChange={(v) => draft.set('tglTerima', v)}
                view={ap.tglTerima ? formatDate(ap.tglTerima) : '-'}
              />
            ),
          },
          {
            label: 'Uraian Hasil Evaluasi Penindaklanjutan Action Plan by Auditor',
            full: true,
            value: (
              <EditText
                edit={asVerifier}
                label="Uraian Hasil Evaluasi Penindaklanjutan Action Plan by Auditor"
                rows={5}
                value={verif ? verifDraft.get('uraian', '') : ''}
                onChange={(v) => verifDraft.set('uraian', v)}
              />
            ),
          },
          {
            label: 'Kesimpulan Hasil Tindak Lanjut Action Plan',
            full: true,
            value: (
              <EditSelect
                edit={asVerifier}
                label="Kesimpulan Hasil Tindak Lanjut Action Plan"
                value={verif ? verifDraft.get('kesimpulan') : ''}
                options={['Memadai', 'Tidak Memadai']}
                onChange={(v) => verifDraft.set('kesimpulan', v)}
                view={verif?.kesimpulan ? <StatusPill label={verif.kesimpulan} size="sm" /> : '-'}
              />
            ),
          },
        ]}
      />
      <SupportingFiles
        files={files}
        target={asClient ? { coll: 'ap', id: ap.id, part: 'Auditee' } : asVerifier && verif ? { coll: 'verif', id: verif.id, part: 'Auditor' } : undefined}
      />
      {role === 'ATA' && !asClient && <Callout>Data dari auditee hanya dapat dicatat saat status New atau Rejected.</Callout>}
    </>
  )
  const negWorkflow = d.workflows.neg
  const resettable = negotiations.find((x) => (x.step ?? -1) >= 0)
  const submittable = negotiations.filter((x) => x.status === 'Draft' || x.status === 'Rejected')
  const approvedCount = negotiations.filter((x) => x.ap === ap.id && x.status === 'Approved').length
  const negotiation = rek ? (
    <>
      <div className="flex justify-end items-center flex-wrap gap-2">
        <StatusPill
          label={`Kesepakatan ulang disetujui: ${approvedCount}`}
          tone={approvedCount > 1 ? 'red' : approvedCount ? 'amber' : 'grey'}
          size="sm"
        />
        <Button variant="secondary" onPress={() => setDialog('ba')}>
          Generate Berita Acara Kesepakatan Ulang
        </Button>
        {['KTA', 'ADM'].includes(role) && resettable && (
          <Button variant="secondary" onPress={() => actOnNegotiation(d, rek, resettable.id, 'reset')}>
            Reset Negosiasi Ulang
          </Button>
        )}
        {role === 'ATA' && submittable.length > 0 && (
          <Button
            variant="secondary"
            icon={<Icon name="send" size={18} />}
            onPress={() => submittable.forEach((x) => actOnNegotiation(d, rek, x.id, 'submit'))}
          >
            Submit For Approval
          </Button>
        )}
        <Button
          icon={<Icon name="plus" size={18} />}
          onPress={() =>
            role === 'ATA'
              ? setDialog('neg')
              : toast({ tone: 'err', message: 'The Maker Auditor (ATA) records a negotiation. Switch role in the top bar.' })
          }
        >
          Create Negosiasi Rekomendasi
        </Button>
      </div>
      <DataTable
        label="Negosiasi rekomendasi"
        rowKey={(x) => x.id}
        rows={negotiations}
        empty="Belum ada negosiasi."
        columns={[
          { id: 'id', header: 'Nomor NR', nowrap: true, cell: (x) => x.id },
          { id: 'judul', header: 'Judul NR', cell: (x) => x.judul || '-' },
          { id: 'st', header: 'Status NR', cell: (x) => <StatusPill label={x.status} size="sm" /> },
          { id: 'tipe', header: 'Tipe Perubahan', cell: (x) => x.tipe },
          {
            id: 'baru',
            header: 'Pengajuan',
            cell: (x) => (
              <>
                {x.uraianBaru || '-'}
                {x.tenggatBaru && (
                  <div>
                    <MutedText>Tenggat baru {formatDate(x.tenggatBaru)}</MutedText>
                  </div>
                )}
              </>
            ),
          },
          {
            id: 'wf',
            header: 'Approval',
            cell: (x) => {
              const step = negWorkflow.steps[x.step ?? -1]
              return step ? (
                step.role === role ? (
                  <div className="flex gap-1">
                    <Button size="sm" onPress={() => actOnNegotiation(d, rek, x.id, 'approve')}>
                      Approve
                    </Button>
                    <Button size="sm" variant="danger" onPress={() => actOnNegotiation(d, rek, x.id, 'reject')}>
                      Send back
                    </Button>
                  </div>
                ) : (
                  <MutedText>Waits on {d.roles.find((r) => r.code === step.role)?.name ?? step.role}</MutedText>
                )
              ) : (
                <MutedText>{x.status === 'Approved' ? 'Applied to the action plan' : 'With the Maker Auditor'}</MutedText>
              )
            },
          },
        ]}
      />
      <Callout>
        Negotiation chain (BRD RPM #21-22): {negWorkflow.steps.map((s) => s.label).join(', then ')}. Once approved, the new uraian and
        deadline replace the action plan's. A second re-agreement, or one after the deadline, rates the finding Tidak Memadai with an
        exposure calculation (SOP Modul 4).
      </Callout>
      {rek.ba && (
        <Callout tone="ok">
          Berita Acara Kesepakatan Ulang atas {rek.ba.nr} terkirim ke DiO, nomor surat <b>{rek.ba.dio}</b>.
        </Callout>
      )}
    </>
  ) : (
    <MutedText>-</MutedText>
  )
  const check = retest()
  const needsRetest = verif ? verifDraft.get('retest', 'Tidak') : 'Tidak'
  const verification = verif ? (
    <>
      <Section title="Verifikasi Auditor (BRD, bukan dari UI Simulasi)">
        <FieldGrid
          fields={[
            {
              label: 'Perlu pengujian ulang (retest)?',
              value: (
                <EditSelect
                  edit={asVerifier}
                  label="Perlu pengujian ulang (retest)"
                  value={needsRetest}
                  options={['Ya', 'Tidak']}
                  onChange={(v) => verifDraft.set('retest', v)}
                />
              ),
            },
            {
              label: 'Metode verifikasi',
              value: (
                <EditSelect
                  edit={asVerifier}
                  label="Metode verifikasi"
                  value={verifDraft.get('metode', 'Verifikasi langsung')}
                  options={['Uji Ulang via KKPA', 'Verifikasi langsung']}
                  onChange={(v) => verifDraft.set('metode', v)}
                />
              ),
            },
            {
              label: 'Periode minimum dan sampel (SOP)',
              full: true,
              value: check ? (
                <>
                  Frekuensi {control?.frequency ?? '-'}:{' '}
                  {check.rule ? `periode minimum ${check.rule.period}, ${check.rule.samples} sampel` : 'tidak ada di tabel SOP'}; sisa periode{' '}
                  {check.daysLeft} hari sampai akhir tahun buku.{' '}
                  <StatusPill label={check.ok ? 'Periode cukup' : 'Periode tidak cukup'} tone={check.ok ? 'green' : 'red'} size="sm" />
                  <div>
                    <MutedText>{check.note}</MutedText>
                  </div>
                </>
              ) : (
                '-'
              ),
            },
            {
              label: 'Pengujian ulang',
              full: true,
              value:
                verif.route === 'PTD' ? (
                  <>
                    Diteruskan ke <DocLink href="/icofr/ptd">PTD</DocLink> untuk perhitungan eksposur.
                  </>
                ) : kkpt ? (
                  <>
                    Rancangan diuji ulang lebih dahulu, lalu operasi, pada{' '}
                    <DocLink href={`/icofr/kkpa/${kkpt.kkpa}`}>KKPA {kkpt.kkpa}</DocLink> (kontrol {kkpt.ctl}).
                  </>
                ) : (
                  '-'
                ),
            },
          ]}
        />
        {needsRetest === 'Ya' && check && !check.ok && (
          <Callout tone="error">
            Retest blocked: {check.note}{' '}
            {asVerifier && (
              <Button size="sm" variant="secondary" onPress={routeToPtd}>
                Route to PTD
              </Button>
            )}
          </Callout>
        )}
        <Callout>Uraian evaluasi dan Kesimpulan diisi Maker Auditor pada Hasil Tindak Lanjut Action Plan.</Callout>
      </Section>
      <WorkflowPanel
        coll="verif"
        rec={verif}
        title="Verifikasi (Checker dan Signer Auditor)"
        defaults={{ 0: rek?.checkerAuditor ?? '', 1: rek?.signerAuditor ?? '' }}
        checks={() => ({ errors: missingFields(verif, [['uraian', 'Uraian Hasil Evaluasi'], ['kesimpulan', 'Kesimpulan']]) })}
      />
    </>
  ) : (
    <Section title="Verifikasi Auditor (BRD, bukan dari UI Simulasi)">
      {ap.status === 'Approved' ? (
        role === 'ATA' ? (
          <>
            <p className="m-0">Data auditee telah diverifikasi KTA. Buat kertas verifikasi untuk menilai kecukupan tindak lanjut.</p>
            <span>
              <Button icon={<Icon name="plus" size={18} />} onPress={createVerification}>
                Buat Verifikasi
              </Button>
            </span>
          </>
        ) : (
          <Callout>Menunggu Maker Auditor (ATA) membuat verifikasi. Ganti peran ke ATA.</Callout>
        )
      ) : (
        <Callout>Verifikasi tersedia setelah KTA memverifikasi data auditee.</Callout>
      )}
    </Section>
  )
  return (
    <DetailPage
      kicker={`Action Plan · ${ap.id}`}
      title={ap.name}
      statuses={[ap.status, ap.remediasi]}
      actions={
        <>
          {role === 'ATA' && !canceled && (
            <Button variant="ghost" onPress={() => setDialog('cancel')}>
              Cancel Action Plan
            </Button>
          )}
          {(asMaker || asClient || asVerifier) && (
            <SaveDraftButton dirty={asMaker || asClient ? draft.dirty : verifDraft.dirty} onSave={save} />
          )}
        </>
      }
    >
      <SteppedPage
        label="Action plan steps"
        lock={
          !asClient && role === 'ATA'
            ? `Read only. The Maker Auditor records the auditee's follow-up only while it is New or sent back. Status now ${ap.status}.`
            : undefined
        }
        approval={
          <WorkflowPanel
            coll="ap"
            rec={ap}
            title="Verifikasi KTA atas data auditee"
            checks={() => {
              const errors = missingFields(ap, [
                ['followClient', 'Uraian Hasil Penindaklanjutan'],
                ['sumberDok', 'Sumber dokumen dari auditee'],
                ['tglTerima', 'Tanggal diterima dari auditee'],
              ])
              const note = openNegotiationNote(negotiations, ap.id)
              return { errors: note ? [...errors, note] : errors }
            }}
          />
        }
        steps={[
          {
            id: 'ap',
            label: 'Action Plan',
            sub: ap.id,
            content: (
              <>
                <Section title="Action Plan Information" actions={SEQUENTIAL_APPROVAL_GAP}>
                  {information}
                </Section>
                <Section title="Informasi tambahan (BRD, bukan dari UI Simulasi)">{extra}</Section>
              </>
            ),
          },
          {
            id: 'tl',
            label: 'Tindak Lanjut',
            sub: 'Uraian klien dan evaluasi',
            content: <Section title="Hasil Tindak Lanjut Action Plan">{followUp}</Section>,
          },
          {
            id: 'neg',
            label: 'Negosiasi',
            sub: 'Riwayat negosiasi',
            content: <Section title="Historikal Negosiasi Rekomendasi">{negotiation}</Section>,
          },
          {
            id: 'mon',
            label: 'Pemantauan',
            sub: 'NDTPR dan Lini 2',
            content: (
              <>
                <NdtprEvaluation key={`${ap.id}-${ap.remediasi}`} ap={ap} verif={verif} />
                <Lini2Section key={`l2-${ap.id}`} ap={ap} />
              </>
            ),
          },
          {
            id: 'ver',
            label: 'Verifikasi Auditor',
            sub: verif ? verif.status : 'Belum dibuat',
            state: verif?.status === 'Approved' ? 'done' : undefined,
            content: verification,
          },
        ]}
      />
      {dialog === 'neg' && rek && <NegotiationDialog rek={rek} ap={ap} onClose={() => setDialog(null)} />}
      {dialog === 'ba' && rek && <BeritaAcaraDialog rek={rek} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelDialog kind="ap" id={ap.id} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}

const negotiationNo = (rek: Rekomendasi) => `NR-${rek.id.replace(/^REK-/, '')}-${(rek.negosiasi ?? []).length + 1}`

const TWO_COLUMNS =
  'grid grid-cols-[repeat(2,_minmax(0,_1fr))] max-[640px]:grid-cols-[1fr] gap-[16px_12px] items-start'

function NegotiationDialog({ rek, ap, onClose }: { rek: Rekomendasi; ap: Ap; onClose: () => void }) {
  const d = useData()
  const [form, setForm] = useState({
    judul: `Negosiasi ${rek.judul}`,
    uraian: '',
    uraianBaru: '',
    tenggatBaru: '',
    alasan: '',
    kendala: '',
  })
  const [types, setTypes] = useState<string[]>([])
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const changesDesc = types.includes(CHANGE_TYPES[0])
  const changesDeadline = types.includes(CHANGE_TYPES[1])
  const approved = (rek.negosiasi ?? []).filter((x) => x.ap === ap.id && x.status === 'Approved').length
  const rule = reagreement(approved, PROTOTYPE_DATE, ap.deadline)
  const valid =
    types.length > 0 && (!changesDesc || form.uraianBaru.trim()) && (!changesDeadline || form.tenggatBaru) && form.alasan.trim()
  return (
    <Dialog
      isOpen
      wide
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title="Create Negosiasi Rekomendasi"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!valid}
            onPress={() => {
              store.update((data) => {
                const rec = data.rekomendasi.find((r) => r.id === rek.id)
                if (rec)
                  rec.negosiasi = [
                    ...(rec.negosiasi ?? []),
                    {
                      id: negotiationNo(rec),
                      ap: ap.id,
                      judul: form.judul,
                      uraian: form.uraian,
                      tipe: types.join(', '),
                      tipeList: types,
                      alasan: form.alasan,
                      kendala: form.kendala,
                      tanggal: PROTOTYPE_DATE,
                      uraianBaru: changesDesc ? form.uraianBaru : '',
                      tenggatBaru: changesDeadline ? form.tenggatBaru : '',
                      status: 'In Review',
                      step: 0,
                    },
                  ]
              })
              toast({ tone: 'ok', message: `Negotiation submitted to ${d.workflows.neg.steps[0].label}.` })
              close()
            }}
          >
            Submit for approval
          </Button>
        </>
      )}
    >
      <div className="grid grid-cols-[2fr_1fr] max-[640px]:grid-cols-[1fr] gap-3">
        <TextField label="Judul Negosiasi Action Plan" size="md" value={form.judul} onChange={set('judul')} />
        <TextField label="Nomor Negosiasi Action Plan" size="md" isReadOnly value={negotiationNo(rek)} />
      </div>
      <TextField label="Uraian Negosiasi Action Plan" rows={3} value={form.uraian} onChange={set('uraian')} />
      <div className="flex flex-col gap-4 p-4 border border-line rounded-xl">
        <CheckList label="Tipe Perubahan" isRequired columns={2} items={CHANGE_TYPES.map((t) => ({ id: t, label: t }))} value={types} onChange={setTypes} />
        <div className={TWO_COLUMNS}>
          <TextField label="Uraian Action Plan Awal" rows={3} isReadOnly value={ap.desc ?? ''} />
          <TextField
            label="Pengajuan Perubahan Uraian Action Plan"
            isRequired={changesDesc}
            isDisabled={!changesDesc}
            placeholder={changesDesc ? '' : `Tick ${CHANGE_TYPES[0]} to propose a change`}
            rows={3}
            value={form.uraianBaru}
            onChange={set('uraianBaru')}
          />
          <TextField label="Tenggat Waktu Penyelesaian Awal" size="md" type="date" isReadOnly value={ap.deadline ?? ''} />
          <TextField
            label="Pengajuan Perubahan Tenggat Waktu Penyelesaian"
            isRequired={changesDeadline}
            isDisabled={!changesDeadline}
            size="md"
            type="date"
            value={form.tenggatBaru}
            onChange={set('tenggatBaru')}
          />
        </div>
        {ap.remediasi === 'Remediasi Telah Selesai Dilakukan' && (
          <Callout tone="warn">This action plan is already Remediasi Telah Selesai Dilakukan.</Callout>
        )}
        {rule.warn ? <Callout tone="warn">{rule.warn}</Callout> : <Callout>Kesepakatan ulang ke-{rule.count} untuk action plan ini.</Callout>}
      </div>
      <div className={TWO_COLUMNS}>
        <TextField label="Alasan kesepakatan ulang" isRequired rows={3} value={form.alasan} onChange={set('alasan')} />
        <TextField label="Kendala / Hambatan" rows={3} value={form.kendala} onChange={set('kendala')} />
      </div>
      <Callout>The negotiation goes to {d.workflows.neg.steps.map((s) => s.label).join(', then ')}.</Callout>
    </Dialog>
  )
}

function BeritaAcaraDialog({ rek, onClose }: { rek: Rekomendasi; onClose: () => void }) {
  const d = useData()
  const approved = (rek.negosiasi ?? []).filter((x) => x.status === 'Approved')
  const [picked, setPicked] = useState(approved[0]?.id ?? '')
  if (!approved.length)
    return (
      <Dialog
        isOpen
        onOpenChange={(open) => !open && onClose()}
        title="Generate Berita Acara"
        footer={(close) => <Button onPress={close}>Close</Button>}
      >
        <Callout tone="warn">
          Berita Acara dibuat dari Negosiasi Rekomendasi yang telah disetujui. Buat negosiasi terlebih dahulu.
        </Callout>
      </Dialog>
    )
  const neg = approved.find((x) => x.id === picked) ?? approved[0]
  const ap = d.ap.find((a) => a.id === neg.ap)
  const kkpt = d.kkpt.find((k) => k.id === rek.kkpt)
  const mapa = kkpt && d.mapa.find((m) => m.id === kkpt.mapa)
  const rows = [
    { desc: 'Judul Temuan', lama: kkpt?.name ?? '-', baru: kkpt?.name ?? '-' },
    { desc: 'Rekomendasi', lama: rek.judul, baru: rek.judul },
    {
      desc: 'Rencana Perbaikan Manajemen (RPM)',
      lama: neg.uraianAwal ?? ap?.desc ?? '-',
      baru: neg.uraianBaru || ap?.desc || '-',
    },
    {
      desc: 'Batas Waktu Penyelesaian',
      lama: formatDate(neg.tenggatAwal ?? ap?.deadline),
      baru: formatDate(neg.tenggatBaru || ap?.deadline),
    },
  ]
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Generate Berita Acara Kesepakatan Ulang"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            icon={<Icon name="send" size={18} />}
            onPress={() => {
              let letter = ''
              store.update((data) => {
                const rec = data.rekomendasi.find((r) => r.id === rek.id)
                if (rec) {
                  letter = `B.${400 + data.ndpr.length + (rec.negosiasi ?? []).length}-HOA/ICF/09/2027`
                  rec.ba = { nr: neg.id, dio: letter }
                  pushHistory(data, rec, 'Berita Acara Kesepakatan Ulang', letter)
                }
              })
              toast({ tone: 'ok', title: 'Berita Acara sent to DiO', message: letter })
              close()
            }}
          >
            Generate
          </Button>
        </>
      )}
    >
      <Select
        label="Nomor NR"
        size="md"
        items={optionsOf(approved.map((x) => x.id))}
        value={neg.id}
        onChange={(k) => setPicked(String(k ?? ''))}
      />
      <DocSheet
        title="BERITA ACARA KESEPAKATAN ULANG ATAS DEFISIENSI DAN REALISASI PERBAIKAN MANAJEMEN"
        sub={`${mapa?.name ?? ''}\nUnit Kerja ${kkpt?.lokasi ?? '-'} · ${formatDate(PROTOTYPE_DATE)}`}
      >
        <MultiLine>
          Telah dilakukan kesepakatan ulang atas Rencana Perbaikan Manajemen hasil audit periode{' '}
          {mapa ? `${formatDate(mapa.start)} s.d. ${formatDate(mapa.end)}` : '-'}, dengan rincian sebagai berikut:
        </MultiLine>
      </DocSheet>
      <DataTable
        label="Rincian kesepakatan ulang"
        rowKey={(r) => r.desc}
        rows={rows}
        columns={[
          { id: 'd', header: 'Deskripsi', cell: (r) => <b>{r.desc}</b> },
          { id: 'l', header: 'RPM Sebelumnya', cell: (r) => r.lama },
          { id: 'b', header: 'RPM Baru', cell: (r) => r.baru },
          { id: 'a', header: 'Alasan', cell: (r) => (r.desc.startsWith('Rencana') ? neg.alasan || '-' : '') },
          { id: 'k', header: 'Kendala / Hambatan', cell: (r) => (r.desc.startsWith('Rencana') ? neg.kendala || '-' : '') },
        ]}
      />
      <Callout>Generate sends the Berita Acara to DiO, which returns the letter number.</Callout>
    </Dialog>
  )
}
