import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, MultiLine, MutedText, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { EditSelect, EditText, SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { InfoPopover } from '../../../components/ui/InfoPopover'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel, type SubmitCheck } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { formatDate, nowStamp } from '../../../lib/format'
import { collection, currentRole, currentUser } from '../../../lib/store'
import { canSubmit, listWorkflow, pushHistory, type WfRecord } from '../../../lib/workflow'
import { store, useData, type Data } from '../data'
import type { Scoping, ScopingOb } from '../data/types'
import { names, nextNo } from '../lookups'

const SECTIONS = [
  { id: 'materialitas', label: 'Materialitas' },
  { id: 'akun', label: 'Akun Signifikan (FSLI)' },
  { id: 'entitas', label: 'Entitas Signifikan' },
  { id: 'proses', label: 'Proses Bisnis Signifikan' },
  { id: 'aplikasi', label: 'Aplikasi Signifikan' },
  { id: 'pembahasan', label: 'Pembahasan' },
]

const AKOMODASI = ['Diakomodasi', 'Sebagian', 'Tidak diakomodasi']

function materiality(basis: number, omPct: number, pmPct: number) {
  const om = Math.round((basis * omPct) / 100)
  return { om, pm: Math.round((om * pmPct) / 100) }
}

const difference = (l2?: number | null, skai?: number | null) => (l2 == null || skai == null ? undefined : skai - l2)

const amount = (v?: number | null) => (v == null ? '-' : v.toLocaleString('id-ID'))

const signedAmount = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${v.toLocaleString('id-ID')}`)

const usersWithRole = (d: Data, role: string) => d.users.filter((u) => u.role === role).map((u): [string, string] => [u.id, u.name])

const scopingOf = (d: Data) => d.scoping ?? []

interface ScopingFacts {
  name?: string
  tahun?: string
  kkL2?: string
  basis: number
  omPct: number
  pmPct: number
  counts: Record<string, number>
}

function scopingCheck(f: ScopingFacts): SubmitCheck {
  const errors: string[] = []
  if (!f.name?.trim()) errors.push('Nama evaluasi is required.')
  if (!f.tahun?.trim()) errors.push('Tahun buku is required.')
  if (!f.kkL2?.trim()) errors.push('Kertas Kerja Penentuan Ruang Lingkup Lini 2 is required.')
  if (!(Number(f.basis) > 0 && Number(f.omPct) > 0 && Number(f.pmPct) > 0)) errors.push('Materiality basis, OM % and PM % are required.')
  const total = Object.values(f.counts).reduce((a, b) => a + b, 0)
  if (!total) errors.push('Add at least one observation.')
  const empty = SECTIONS.filter((s) => !f.counts[s.id]).map((s) => s.label)
  return { errors, warnings: total && empty.length ? [`No observation yet in: ${empty.join(', ')}.`] : [] }
}

function checksOf(rec: Scoping) {
  const counts: Record<string, number> = {}
  for (const o of rec.obs) counts[o.section] = (counts[o.section] ?? 0) + 1
  return scopingCheck({
    name: rec.name,
    tahun: rec.tahun,
    kkL2: rec.kkL2,
    basis: rec.materialitas.basis,
    omPct: rec.materialitas.omPct,
    pmPct: rec.materialitas.pmPct,
    counts,
  })
}

type ScopingDialog = { add: string } | { answer: ScopingOb } | null

export function ScopingDetail() {
  const { id } = useParams()
  const d = useData()
  const rec = collection<Scoping & WfRecord>(d, 'scoping').find((x) => x.id === id)
  const dr = useDraft(rec)
  const [dialog, setDialog] = useState<ScopingDialog>(null)
  if (!rec) return <NotFound what="Scoping evaluation" back="/icofr/scoping" />
  const n = names(d)
  const role = currentRole(d)
  const edit = canSubmit(d, 'scoping', rec)
  const m = rec.materialitas
  const num = (key: string, fallback?: number | null) => {
    const v = dr.get(key, fallback ?? '')
    return v === '' ? null : +v
  }
  const mat = {
    basis: num('mBasis', m.basis) ?? 0,
    omPct: num('mOm', m.omPct) ?? 0,
    pmPct: num('mPm', m.pmPct) ?? 0,
    omL2: num('mOmL2', m.omL2),
    pmL2: num('mPmL2', m.pmL2),
  }
  const skai = materiality(mat.basis, mat.omPct, mat.pmPct)
  const pats = d.pat.filter((p) => p.scoping === rec.id)
  const sent = !!rec.sentAt
  const save = () => {
    if (!dr.get('name')?.trim() || !dr.get('tahun')?.trim())
      return toast({ tone: 'err', message: 'Nama evaluasi and Tahun buku are required.' })
    saveDraft<Scoping>('scoping', rec.id, dr.draft, (target, draft) => {
      const { mLabel, mBasis: _b, mOm: _o, mPm: _p, mOmL2: _ol, mPmL2: _pl, ...rest } = draft
      Object.assign(target, rest)
      target.materialitas = {
        basisLabel: String(mLabel ?? m.basisLabel),
        basis: mat.basis,
        omPct: mat.omPct,
        pmPct: mat.pmPct,
        omL2: mat.omL2,
        pmL2: mat.pmL2,
      }
    })
    dr.clear()
  }
  const info = (
    <Section title="Informasi Evaluasi Ruang Lingkup">
      <FieldGrid
        fields={[
          {
            label: 'Nama evaluasi',
            full: true,
            value: <EditText edit={edit} label="Nama evaluasi" value={dr.get('name')} onChange={(v) => dr.set('name', v)} />,
          },
          {
            label: 'Nomor',
            value: (
              <>
                {rec.nomor} <MutedText>Automated by system</MutedText>
              </>
            ),
          },
          { label: 'Status', value: <StatusPill label={rec.status} /> },
          {
            label: 'Tahun buku',
            value: <EditText edit={edit} label="Tahun buku" value={dr.get('tahun')} onChange={(v) => dr.set('tahun', v)} />,
          },
          {
            label: 'Tanggal data keuangan',
            value: (
              <EditText
                edit={edit}
                type="date"
                label="Tanggal data keuangan"
                value={dr.get('tanggalData', '')}
                onChange={(v) => dr.set('tanggalData', v)}
                view={formatDate(rec.tanggalData)}
              />
            ),
          },
          {
            label: 'Kertas Kerja Penentuan Ruang Lingkup Lini 2 (nama dan versi)',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Kertas Kerja Penentuan Ruang Lingkup Lini 2"
                value={dr.get('kkL2')}
                onChange={(v) => dr.set('kkL2', v)}
              />
            ),
          },
          { label: 'Ketua Tim Audit (evaluator)', value: n.user(rec.kta) },
          {
            label: 'Manajer Audit (reviewer)',
            value: (
              <EditSelect
                edit={edit}
                label="Manajer Audit"
                value={dr.get('ma', '')}
                options={usersWithRole(d, 'MA')}
                onChange={(v) => dr.set('ma', v)}
                view={n.user(rec.ma)}
              />
            ),
          },
          {
            label: 'Nomor Nota Dinas Hasil Evaluasi',
            value: <EditText edit={edit} label="Nomor Nota Dinas" value={dr.get('ndNomor', '')} onChange={(v) => dr.set('ndNomor', v)} />,
          },
          {
            label: 'Dikirim ke Department ICOFR',
            value: sent ? formatDate(rec.sentAt) : <MutedText>Not yet; after the Internal Audit Head approves</MutedText>,
          },
          {
            label: 'Dipakai oleh PAT',
            full: true,
            value: pats.length ? (
              pats.map((p, i) => (
                <span key={p.id}>
                  {i ? ', ' : ''}
                  <DocLink href={`/icofr/pat/${p.id}`}>{p.nomor ?? p.id}</DocLink>
                </span>
              ))
            ) : (
              <MutedText>No PAT references this evaluation yet</MutedText>
            ),
          },
        ]}
      />
      {rec.status === 'Approved' && !sent && (
        <div className="flex gap-2 mt-4">
          {role === 'KTA' ? (
            <Button
              icon={<Icon name="send" size={18} />}
              onPress={() => {
                store.update((draft) => {
                  const target = scopingOf(draft).find((x) => x.id === rec.id)
                  if (target) {
                    target.sentAt = nowStamp().slice(0, 10)
                    pushHistory(draft, target, 'Kirim Nota Dinas ke Department ICOFR', 'Tindasan: Audit Standard and Quality Development Group.')
                  }
                })
                toast({
                  tone: 'ok',
                  title: 'Nota Dinas sent',
                  message: `${rec.ndNomor ?? rec.nomor} sent to Department ICOFR, copy to ASQ (simulated email). the ATA records each Lini 2 answer.`,
                })
              }}
            >
              Kirim Nota Dinas ke Department ICOFR
            </Button>
          ) : (
            <Callout>The KTA sends the approved Nota Dinas to Department ICOFR, with a copy to ASQ.</Callout>
          )}
        </div>
      )}
    </Section>
  )
  const count = (list: ScopingOb[], section: string, column: string, tone?: 'amber' | 'red') =>
    !list.length ? (
      <span className="text-gray-400" aria-label="0">–</span>
    ) : (
      <InfoPopover
        label={`${list.length} ${column.toLowerCase()} di ${section}: lihat rincian`}
        title={`${section} · ${column}`}
        placement="bottom end"
        trigger={tone ? <StatusPill label={String(list.length)} tone={tone} size="sm" /> : <span className="font-semibold text-brand-700 tabular-nums">{list.length}</span>}
      >
        <ul className="m-0 p-0 list-none flex flex-col gap-3">
          {list.map((o) => (
            <li key={o.id} className="flex flex-col gap-1 text-12 leading-[18px]">
              <b className="text-14 leading-[20px] font-semibold">{o.id}</b>
              <span className="text-ink">{o.hasil || o.kriteria}</span>
              <span className="text-gray-700">
                {o.berulang === 'Ya' ? 'Berulang dari tahun lalu · ' : ''}
                {o.tanggapan ? `Tanggapan Lini 2: ${o.akomodasi || 'belum dinilai'}` : 'Belum ditanggapi Lini 2'}
              </span>
            </li>
          ))}
        </ul>
      </InfoPopover>
    )
  const summary = (
    <Section title="Ringkasan per bagian">
      <DataTable
        label="Ringkasan observasi per bagian"
        rowKey={(r) => r.id}
        rows={SECTIONS.map((s) => {
          const obs = rec.obs.filter((o) => o.section === s.id)
          return {
            id: s.id,
            label: s.label,
            n: obs,
            rep: obs.filter((o) => o.berulang === 'Ya'),
            open: obs.filter((o) => o.akomodasi === 'Tidak diakomodasi'),
            wait: obs.filter((o) => !o.tanggapan),
          }
        })}
        columns={[
          { id: 'sec', header: 'Bagian', isRowHeader: true, cell: (r) => <b>{r.label}</b> },
          { id: 'n', header: 'Observasi', align: 'end', cell: (r) => count(r.n, r.label, 'Observasi') },
          { id: 'rep', header: 'Berulang', align: 'end', cell: (r) => count(r.rep, r.label, 'Berulang') },
          { id: 'wait', header: 'Menunggu tanggapan Lini 2', align: 'end', cell: (r) => count(r.wait, r.label, 'Menunggu tanggapan Lini 2', 'amber') },
          { id: 'open', header: 'Tidak diakomodasi', align: 'end', cell: (r) => count(r.open, r.label, 'Tidak diakomodasi', 'red') },
        ]}
      />
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 mt-3 mb-0 text-12 leading-[18px] text-gray-700">
        <dt className="font-medium text-ink">Observasi</dt>
        <dd className="m-0">Catatan SKAI atas kertas kerja ruang lingkup Lini 2 di bagian itu.</dd>
        <dt className="font-medium text-ink">Berulang</dt>
        <dd className="m-0">Observasi yang sama sudah muncul tahun lalu.</dd>
        <dt className="font-medium text-ink">Menunggu tanggapan</dt>
        <dd className="m-0">Department ICOFR (Lini 2) belum menanggapi.</dd>
        <dt className="font-medium text-ink">Tidak diakomodasi</dt>
        <dd className="m-0">Lini 2 menolak rekomendasi; dinilai signifikansinya dan masuk ruang lingkup ToD (SOP Modul 4).</dd>
      </dl>
    </Section>
  )
  const matRows = [
    { id: 'om', label: 'Overall Materiality (OM)', pct: `${mat.omPct}% dari basis`, l2: mat.omL2, skai: skai.om },
    { id: 'pm', label: 'Performance Materiality (PM)', pct: `${mat.pmPct}% dari OM`, l2: mat.pmL2, skai: skai.pm },
  ]
  const materialitas = (
    <Section title="Materialitas (OM dan PM)">
      <div className="flex flex-col gap-4 min-w-0">
        {edit && (
          <FieldGrid
            fields={[
              {
                label: 'Basis materialitas',
                full: true,
                value: (
                  <EditText edit label="Basis materialitas" value={dr.get('mLabel', m.basisLabel)} onChange={(v) => dr.set('mLabel', v)} />
                ),
              },
              {
                label: 'Nilai basis (Rp)',
                value: <EditText edit type="number" label="Nilai basis" value={dr.get('mBasis', m.basis)} onChange={(v) => dr.set('mBasis', v)} />,
              },
              {
                label: 'OM (% dari basis)',
                value: <EditText edit type="number" label="OM persen" value={dr.get('mOm', m.omPct)} onChange={(v) => dr.set('mOm', v)} />,
              },
              {
                label: 'PM (% dari OM)',
                value: <EditText edit type="number" label="PM persen" value={dr.get('mPm', m.pmPct)} onChange={(v) => dr.set('mPm', v)} />,
              },
              {
                label: 'OM menurut Lini 2 (Rp)',
                value: (
                  <EditText edit type="number" label="OM Lini 2" value={dr.get('mOmL2', m.omL2 ?? '')} onChange={(v) => dr.set('mOmL2', v)} />
                ),
              },
              {
                label: 'PM menurut Lini 2 (Rp)',
                value: (
                  <EditText edit type="number" label="PM Lini 2" value={dr.get('mPmL2', m.pmL2 ?? '')} onChange={(v) => dr.set('mPmL2', v)} />
                ),
              },
            ]}
          />
        )}
        {!edit && (
          <p className="m-0">
            {m.basisLabel}: Rp{amount(m.basis)}
          </p>
        )}
        <DataTable
          label="OM dan PM, Lini 2 dan hitung ulang SKAI"
          rowKey={(r) => r.id}
          rows={matRows}
          columns={[
            {
              id: 'k',
              header: 'Materialitas',
              cell: (r) => (
                <>
                  <b>{r.label}</b> <MutedText>{r.pct}</MutedText>
                </>
              ),
            },
            { id: 'l2', header: 'Nilai Lini 2 (Rp)', align: 'end', cell: (r) => amount(r.l2) },
            { id: 'skai', header: 'Hitung ulang SKAI (Rp)', align: 'end', cell: (r) => amount(r.skai) },
            { id: 'sel', header: 'Selisih (Rp)', align: 'end', cell: (r) => signedAmount(difference(r.l2, r.skai)) },
          ]}
        />
        <p className="mt-3 mx-0 mb-0 text-12 text-gray-700">
          OM and PM from this evaluation are the thresholds the deficiency assessment (PTD) refers to.
        </p>
      </div>
    </Section>
  )
  return (
    <DetailPage
      kicker={`Evaluasi Ruang Lingkup ICoFR · ${rec.nomor}`}
      title={rec.name}
      statuses={[rec.status]}
      meta={
        <MutedText>
          Tahun buku {rec.tahun} · {rec.obs.length} observasi
        </MutedText>
      }
      actions={edit && <SaveDraftButton dirty={dr.dirty} onSave={save} />}
    >
      <SteppedPage
        label="Scoping evaluation steps"
        lock={editLock(d, 'scoping', edit, rec, 'The evaluation')}
        approval={<WorkflowPanel coll="scoping" rec={rec} title="Nota Dinas Hasil Evaluasi" checks={() => checksOf(rec)} />}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: `Tahun buku ${rec.tahun}`,
            content: (
              <>
                {info}
                {summary}
              </>
            ),
          },
          ...SECTIONS.map((s) => {
            const obs = rec.obs.filter((o) => o.section === s.id)
            return {
              id: s.id,
              label: s.label,
              sub: `${obs.length} observasi`,
              content: (
                <>
                  {s.id === 'materialitas' && materialitas}
                  <Section
                    title={`Observasi ${s.label}`}
                    actions={
                      edit && (
                        <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog({ add: s.id })}>
                          Add Observation
                        </Button>
                      )
                    }
                  >
                    {obs.length ? (
                      <div className="flex flex-col gap-4 min-w-0">
                        {obs.map((o) => (
                          <ObservationCard
                            key={o.id}
                            o={o}
                            edit={edit}
                            onRemove={() => removeObservation(rec.id, o.id)}
                            onAnswer={['ATA', 'KTA'].includes(role) && sent ? () => setDialog({ answer: o }) : undefined}
                          />
                        ))}
                      </div>
                    ) : (
                      <Callout>No observation in this section yet.{edit ? ' Use Add Observation.' : ''}</Callout>
                    )}
                  </Section>
                </>
              ),
            }
          }),
        ]}
      />
      {dialog && 'add' in dialog && <AddObservationDialog rec={rec} section={dialog.add} onClose={() => setDialog(null)} />}
      {dialog && 'answer' in dialog && <AnswerDialog rec={rec} o={dialog.answer} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}

function removeObservation(recId: string, obsId: string) {
  store.update((d) => {
    const rec = scopingOf(d).find((x) => x.id === recId)
    if (rec) {
      rec.obs = rec.obs.filter((o) => o.id !== obsId)
      pushHistory(d, rec, 'Remove Observation', obsId)
    }
  })
  toast({ tone: 'ok', message: `${obsId} removed.` })
}

function ObservationCard({ o, edit, onRemove, onAnswer }: { o: ScopingOb; edit: boolean; onRemove: () => void; onAnswer?: () => void }) {
  const hasValues = o.nilaiL2 != null || o.nilaiSkai != null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <b>{o.id}</b>
        {o.berulang === 'Ya' && <StatusPill label="Temuan berulang dari fase sebelumnya" tone="amber" size="sm" />}
        {o.akomodasi && (
          <StatusPill
            label={o.akomodasi}
            tone={o.akomodasi === 'Diakomodasi' ? 'green' : o.akomodasi === 'Tidak diakomodasi' ? 'red' : 'amber'}
            size="sm"
          />
        )}
        <span className="grow" />
        {onAnswer && (
          <Button size="sm" variant="secondary" icon={<Icon name="edit" size={16} />} onPress={onAnswer}>
            {o.tanggapan ? 'Ubah Tanggapan Lini 2' : 'Catat Tanggapan Lini 2'}
          </Button>
        )}
        {edit && (
          <Button size="sm" variant="ghost" icon={<Icon name="trash" size={16} />} onPress={onRemove}>
            Remove
          </Button>
        )}
      </div>
      <FieldGrid
        fields={[
          { label: 'Kriteria', full: true, value: <MultiLine>{o.kriteria}</MultiLine> },
          { label: 'Prosedur Evaluasi SKAI', full: true, value: <MultiLine>{o.prosedur}</MultiLine> },
          { label: 'Hasil Observasi', full: true, value: <MultiLine>{o.hasil}</MultiLine> },
          ...(hasValues
            ? [
                { label: 'Nilai Lini 2', value: amount(o.nilaiL2) },
                { label: 'Hitung ulang SKAI', value: amount(o.nilaiSkai) },
                { label: 'Selisih', value: signedAmount(difference(o.nilaiL2, o.nilaiSkai)) },
              ]
            : []),
          { label: 'Analisis Risiko dan Dampak', full: true, value: <MultiLine>{o.analisis}</MultiLine> },
          { label: 'Rekomendasi SKAI', full: true, value: <MultiLine>{o.rekomendasi}</MultiLine> },
          {
            label: 'Tanggapan Lini 2',
            full: true,
            value: o.tanggapan ? <MultiLine>{o.tanggapan}</MultiLine> : <MutedText>Waiting for Lini 2</MutedText>,
          },
          ...(o.sumberDok
            ? [{ label: 'Sumber tanggapan', full: true, value: `${o.sumberDok}${o.tglTerima ? `, diterima ${formatDate(o.tglTerima)}` : ''}` }]
            : []),
        ]}
      />
    </div>
  )
}

function AddObservationDialog({ rec, section, onClose }: { rec: Scoping; section: string; onClose: () => void }) {
  const [form, setForm] = useState({
    kriteria: '',
    prosedur: '',
    hasil: '',
    nilaiL2: '',
    nilaiSkai: '',
    analisis: '',
    rekomendasi: '',
    berulang: 'Tidak',
  })
  const field = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const label = SECTIONS.find((s) => s.id === section)?.label ?? section
  const valid = !!(form.kriteria.trim() && form.hasil.trim() && form.rekomendasi.trim())
  return (
    <Dialog
      isOpen
      wide
      isDismissable={!form.kriteria && !form.hasil}
      onOpenChange={(open) => !open && onClose()}
      title={`Add Observation · ${label}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!valid}
            onPress={() => {
              store.update((d) => {
                const target = scopingOf(d).find((x) => x.id === rec.id)
                if (!target) return
                const id = nextNo(
                  scopingOf(d).flatMap((x) => x.obs),
                  'OBS-',
                  2,
                )
                target.obs = [
                  ...target.obs,
                  {
                    id: target.obs.some((o) => o.id === id) ? `${id}-${target.obs.length + 1}` : id,
                    section,
                    kriteria: form.kriteria.trim(),
                    prosedur: form.prosedur.trim(),
                    hasil: form.hasil.trim(),
                    nilaiL2: form.nilaiL2 === '' ? null : +form.nilaiL2,
                    nilaiSkai: form.nilaiSkai === '' ? null : +form.nilaiSkai,
                    analisis: form.analisis.trim(),
                    rekomendasi: form.rekomendasi.trim(),
                    berulang: form.berulang === 'Ya' ? 'Ya' : 'Tidak',
                    tanggapan: '',
                    akomodasi: '',
                  },
                ]
                pushHistory(d, target, 'Add Observation', label)
              })
              toast({ tone: 'ok', message: `Observation added to ${label}.` })
              close()
            }}
          >
            Add
          </Button>
        </>
      )}
    >
      <TextField label="Kriteria" isRequired rows={2} size="md" value={form.kriteria} onChange={field('kriteria')} />
      <TextField label="Prosedur Evaluasi SKAI" rows={2} size="md" value={form.prosedur} onChange={field('prosedur')} />
      <TextField label="Hasil Observasi" isRequired rows={3} size="md" value={form.hasil} onChange={field('hasil')} />
      <div className="grid grid-cols-[1fr_1fr] gap-3">
        <TextField label="Nilai Lini 2 (opsional)" type="number" size="md" value={form.nilaiL2} onChange={field('nilaiL2')} />
        <TextField label="Hitung ulang SKAI (opsional)" type="number" size="md" value={form.nilaiSkai} onChange={field('nilaiSkai')} />
      </div>
      <TextField label="Analisis Risiko dan Dampak" rows={2} size="md" value={form.analisis} onChange={field('analisis')} />
      <TextField label="Rekomendasi SKAI" isRequired rows={2} size="md" value={form.rekomendasi} onChange={field('rekomendasi')} />
      <Select
        label="Temuan berulang dari fase sebelumnya"
        size="md"
        items={[
          { id: 'Tidak', label: 'Tidak' },
          { id: 'Ya', label: 'Ya' },
        ]}
        value={form.berulang}
        onChange={(v) => field('berulang')(String(v ?? 'Tidak'))}
      />
    </Dialog>
  )
}

function AnswerDialog({ rec, o, onClose }: { rec: Scoping; o: ScopingOb; onClose: () => void }) {
  const [answer, setAnswer] = useState(o.tanggapan ?? '')
  const [akomodasi, setAkomodasi] = useState(o.akomodasi || 'Diakomodasi')
  const [sumber, setSumber] = useState(o.sumberDok ?? '')
  const [tgl, setTgl] = useState(o.tglTerima ?? '')
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={`Catat tanggapan dari Lini 2 · ${o.id}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!answer.trim() || !sumber.trim() || !tgl}
            onPress={() => {
              store.update((d) => {
                const target = scopingOf(d).find((x) => x.id === rec.id)
                const ob = target?.obs.find((x) => x.id === o.id)
                if (target && ob) {
                  ob.tanggapan = answer.trim()
                  ob.akomodasi = akomodasi
                  ob.sumberDok = sumber.trim()
                  ob.tglTerima = tgl
                  pushHistory(d, target, 'Tanggapan Lini 2 dicatat Lini 3', `${o.id}: ${akomodasi}; ${sumber.trim()}`)
                }
              })
              toast({ tone: 'ok', message: `Tanggapan for ${o.id} saved.` })
              close()
            }}
          >
            Save
          </Button>
        </>
      )}
    >
      <p className="m-0">
        <b>Rekomendasi SKAI:</b> {o.rekomendasi}
      </p>
      <TextField label="Tanggapan dari Lini 2" isRequired rows={3} size="md" value={answer} onChange={setAnswer} autoFocus />
      <TextField label="Sumber dokumen dari Lini 2" isRequired size="md" value={sumber} onChange={setSumber} />
      <TextField label="Tanggal diterima" isRequired size="md" type="date" value={tgl} onChange={setTgl} />
      <Select
        label="Rekomendasi diakomodasi?"
        size="md"
        items={AKOMODASI.map((a) => ({ id: a, label: a }))}
        value={akomodasi}
        onChange={(v) => setAkomodasi(String(v ?? 'Diakomodasi'))}
      />
    </Dialog>
  )
}

function CreateScopingDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const d = useData()
  const [tahun, setTahun] = useState('2027')
  const [kkL2, setKkL2] = useState('')
  return (
    <Dialog
      isOpen
      isDismissable={!kkL2}
      onOpenChange={(open) => !open && onClose()}
      title="Create Evaluasi Ruang Lingkup ICoFR"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!tahun.trim() || !kkL2.trim()}
            onPress={() => {
              const year = tahun.trim()
              const seq = String(scopingOf(d).length + 1).padStart(3, '0')
              const id = `ERL-${year}-${seq}`
              store.update((draft) => {
                const list = (draft.scoping ??= [])
                const rec: Scoping = {
                  id,
                  nomor: `ERL/${year}/ICOFR/${seq}`,
                  name: `Evaluasi Ruang Lingkup ICoFR Tahun Buku ${year}`,
                  tahun: year,
                  kkL2: kkL2.trim(),
                  tanggalData: '',
                  kta: currentUser(draft).id,
                  ma: '',
                  materialitas: {
                    basisLabel: 'Laba sebelum pajak konsolidasian',
                    basis: 0,
                    omPct: 5,
                    pmPct: 50,
                    omL2: null,
                    pmL2: null,
                  },
                  obs: [],
                  status: 'New',
                  step: -1,
                  history: [],
                }
                pushHistory(draft, rec, 'Create', kkL2.trim())
                list.push(rec)
              })
              close()
              navigate(`/icofr/scoping/${id}`)
            }}
          >
            Create
          </Button>
        </>
      )}
    >
      <TextField label="Tahun buku" isRequired size="md" value={tahun} onChange={setTahun} />
      <TextField
        label="Kertas Kerja Penentuan Ruang Lingkup Lini 2 (nama dan versi)"
        isRequired
        size="md"
        value={kkL2}
        onChange={setKkL2}
      />
      <Callout>The KTA requests the worksheet from Department ICOFR, evaluates it, then submits it to the MA.</Callout>
    </Dialog>
  )
}

function requireKta(d: Data) {
  if (currentRole(d) === 'KTA') return true
  toast({ tone: 'err', message: 'The Ketua Tim Audit evaluates the Lini 2 scoping. Switch role in the top bar.' })
  return false
}

export function ScopingList() {
  const d = useData()
  const n = names(d)
  const [creating, setCreating] = useState(false)
  const answered = (rec: Scoping) => rec.obs.filter((o) => o.tanggapan).length
  return (
    <ListPage
      kicker="1 · Planning"
      title="Scoping Evaluation (Evaluasi Ruang Lingkup ICoFR)"
      sub="SKAI's periodic review of the Lini 2 scoping worksheet (materiality, significant accounts, entities, processes and applications). It comes after the Audit Universe and is the basis of the PAT scope."
      actions={
        <Button icon={<Icon name="plus" size={20} />} onPress={() => requireKta(d) && setCreating(true)}>
          Create Evaluasi Ruang Lingkup
        </Button>
      }
    >
      <ListView
        id="scoping"
        rows={scopingOf(d)}
        fields={[
          { k: 'nomor', label: 'Nomor', get: (r) => r.nomor },
          { k: 'name', label: 'Nama evaluasi', get: (r) => r.name },
          { k: 'tahun', label: 'Tahun buku', type: 'enum', get: (r) => r.tahun },
          { k: 'obs', label: 'Observasi', type: 'number', get: (r) => r.obs.length },
          { k: 'berulang', label: 'Observasi berulang', type: 'number', get: (r) => r.obs.filter((o) => o.berulang === 'Ya').length },
          { k: 'status', label: 'Status', type: 'enum', get: (r) => r.status },
        ]}
        noun={['evaluation', 'evaluations']}
        href={(r) => `/icofr/scoping/${r.id}`}
        {...listWorkflow(d, 'scoping')}
        card={(r) => ({
          code: r.nomor,
          title: r.name,
          sub: r.kkL2,
          status: ['status'],
          tags: ['tahun'],
          facts: [
            ['Observasi', r.obs.length],
            ['Berulang', r.obs.filter((o) => o.berulang === 'Ya').length],
            ['Nota Dinas', r.sentAt ? `Sent ${formatDate(r.sentAt)}` : '-'],
          ],
          meter: r.obs.length
            ? { label: 'Tanggapan Lini 2', text: `${answered(r)} / ${r.obs.length}`, pct: (100 * answered(r)) / r.obs.length }
            : undefined,
          people: [r.kta, r.ma].filter(Boolean).map((u) => n.user(String(u))),
        })}
      />
      {creating && <CreateScopingDialog onClose={() => setCreating(false)} />}
    </ListPage>
  )
}
