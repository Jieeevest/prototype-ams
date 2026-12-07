import { useState } from 'react'
import { FileTrigger } from 'react-aria-components'
import { store, useData, type Data } from '../../data'
import type { Ap, Kkpt, Rekomendasi, Verif } from '../../data/types'
import { monitoringOf, type Monitoring } from '../../rpm'
import { DONE_REMEDIATION } from '../../workflow'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { Icon } from '../../../../components/ui/Icon'
import { Callout } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import type { HistoryEntry } from '../../../../lib/types'
import { nowStamp } from '../../../../lib/format'
import { currentUser } from '../../../../lib/store'
import { UPLOAD_RULES, pushHistory, uploadError } from '../../../../lib/workflow'

export type Negosiasi = NonNullable<Rekomendasi['negosiasi']>[number]
export type UploadedFile = NonNullable<Ap['files']>[number]

export type Lapmon = {
  id: string
  nomor: string
  triwulan: string
  tanggal: string
  rows: MonitoringRow[]
  total: number
  status: string
  step: number
  dio?: string
  history: HistoryEntry[]
}

export interface MonitoringRow {
  no: string
  label: string
  count: number
  pct: number
}

export const MONITORING_SUBS = [
  'Remediasi Belum Dimulai',
  'Sedang Dalam Tahap Remediasi',
  'Sedang Dalam Tahap Remediasi (sebagian selesai)',
  'Remediasi Telah Selesai Dilakukan',
  'Remediasi Dilakukan Validasi oleh Department ICOFR',
  'Remediasi Ditangguhkan',
  'Remediasi Dilakukan Validasi oleh Audit Intern',
]

export const MONITORING_CATEGORIES = ['Dalam Pemantauan', 'Memadai', 'Tidak Memadai']

export const QUARTERS = ['TW I 2027', 'TW II 2027', 'TW III 2027', 'TW IV 2027']

export const lapmonOf = (d: Data) => d.lapmon as Lapmon[]

export const optionsOf = (ids: string[]) => ids.map((id) => ({ id, label: id }))

export function monitoringReport(monitorings: Monitoring[]) {
  const total = monitorings.length
  const pct = (count: number) => (total ? Math.round((1e3 * count) / total) / 10 : 0)
  const rows: MonitoringRow[] = [
    ...MONITORING_SUBS.map((sub, i) => {
      const count = monitorings.filter((m) => m.kategori === 'Dalam Pemantauan' && m.sub === sub).length
      return { no: `1.${i + 1}`, label: `Dalam Pemantauan · ${sub}`, count, pct: pct(count) }
    }),
    ...['Memadai', 'Tidak Memadai'].map((kategori, i) => {
      const count = monitorings.filter((m) => m.kategori === kategori).length
      return { no: String(i + 2), label: kategori, count, pct: pct(count) }
    }),
  ]
  return { rows, total }
}

export function reagreement(approvedBefore: number, date: string, deadline?: string) {
  const count = approvedBefore + 1
  const late = !!deadline && date > deadline
  return count > 1 || late
    ? {
        count,
        tidakMemadai: true,
        warn: `${late ? 'The deadline has already passed' : `This is re-agreement number ${count}`}: the SOP rates the finding Tidak Memadai and requires an exposure calculation.`,
      }
    : { count, tidakMemadai: false, warn: undefined }
}

const RETEST_RULES: Record<string, { period: string; minDays: number; samples: number }> = {
  Kuartalan: { period: '2 kuartal', minDays: 180, samples: 2 },
  Bulanan: { period: '3 bulan', minDays: 90, samples: 2 },
  Mingguan: { period: '5 minggu', minDays: 35, samples: 5 },
  Harian: { period: '30 hari', minDays: 30, samples: 15 },
  'Lebih dari sekali dalam satu hari': { period: '25 kali selama periode beberapa hari', minDays: 2, samples: 30 },
  Otomatis: { period: '1 kali', minDays: 1, samples: 1 },
}

export function retestCheck(frequency: string | undefined, from: string, to: string) {
  const daysLeft = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 864e5)
  const rule = frequency ? RETEST_RULES[frequency] : undefined
  if (!rule)
    return {
      rule: undefined,
      daysLeft,
      ok: daysLeft > 0,
      route: daysLeft > 0 ? 'Pengujian Remediasi' : 'PTD',
      note: `Frequency ${frequency || '-'} is not in the SOP retest table; samples follow the Bagian 5 sample table.`,
    }
  return daysLeft < rule.minDays
    ? {
        rule,
        daysLeft,
        ok: false,
        route: 'PTD',
        note: `${daysLeft} days left, the SOP needs ${rule.period}: the control is concluded Tidak Efektif and goes to the PTD for an exposure calculation.`,
      }
    : {
        rule,
        daysLeft,
        ok: true,
        route: 'Pengujian Remediasi',
        note:
          daysLeft === rule.minDays
            ? `Test ${rule.samples} samples.`
            : `More than the minimum period is left: samples follow the Bagian 5 sample table (at least ${rule.samples}).`,
      }
}

export const followUpRoute = (status: string) =>
  status === 'Completed' ? 'Pengujian remediasi (KKPA)' : status === 'N/A' ? 'Tidak relevan' : 'Kuantifikasi defisiensi (PTD)'

export function lini2Error(l: { status: string; too: boolean; pct: number }) {
  if (l.status === 'Completed' && !l.too) return 'Completed means validated by the Lini 2 TOO: tick the TOO validation.'
  if (Number.isNaN(l.pct) || l.pct < 0 || l.pct > 100) return 'Persentase penyelesaian must be between 0 and 100.'
}

export function cancelScope(target: { kind: 'rek' | 'ap'; id: string }, aps: Ap[]) {
  const scope = aps.filter((a) => a.status !== 'Canceled' && (target.kind === 'rek' ? a.rek === target.id : a.id === target.id))
  const done = scope.filter((a) => a.remediasi === DONE_REMEDIATION).map((a) => a.id)
  return {
    ap: scope.map((a) => a.id),
    warn: done.length ? `Already Remediasi Telah Selesai Dilakukan: ${done.join(', ')}.` : undefined,
  }
}

export function openNegotiationNote(negosiasi: Negosiasi[], apId: string) {
  const open = negosiasi.filter((n) => n.ap === apId && ['Draft', 'In Review'].includes(n.status))
  return open.length
    ? `Negotiation ${open.map((n) => n.id).join(', ')} is ${open[0].status}: submit the follow-up after it is decided.`
    : undefined
}

export const approvedMonitoring = (d: Data, ap: Ap) =>
  monitoringOf(ap, d.verif.find((v) => v.ap === ap.id && v.status === 'Approved')?.kesimpulan)

export const picOf = (d: Data, ap: Ap) => ap.picOwner ?? d.rekomendasi.find((r) => r.id === ap.rek)?.picOwner ?? ''

export const apsOf = (d: Data, rekId: string) => d.ap.filter((a) => a.rek === rekId)

export const activeOf = (aps: Ap[]) => aps.filter((a) => a.status !== 'Canceled')

export const kkptOfRek = (d: Data, rek?: Rekomendasi): Kkpt | undefined => d.kkpt.find((k) => k.id === rek?.kkpt)

export function StatusPair({ doc, rem }: { doc: string; rem: string }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <StatusPill label={doc} size="sm" />
      <StatusPill label={rem} size="sm" />
    </span>
  )
}

export function SupportingFiles({
  files,
  target,
}: {
  files: UploadedFile[]
  target?: { coll: 'ap' | 'verif'; id: string; part: string }
}) {
  return (
    <div className="flex flex-col gap-3">
      <DataTable
        label="Dokumen pendukung"
        rowKey={(f) => `${f.name}|${f.at}`}
        rows={files}
        empty="Belum ada dokumen pendukung."
        columns={[
          { id: 'name', header: 'Nama file', cell: (f) => f.name },
          { id: 'size', header: 'Ukuran', align: 'end', nowrap: true, cell: (f) => `${f.sizeMb} MB` },
          {
            id: 'by',
            header: 'Diunggah oleh',
            cell: (f) => (
              <>
                {f.by}
                <div>
                  <MutedText>{f.at}</MutedText>
                </div>
              </>
            ),
          },
          { id: 'part', header: 'Bagian', cell: (f) => <StatusPill label={f.part} size="sm" /> },
        ]}
      />
      {target && (
        <span className="flex items-center flex-wrap gap-3">
          <FileTrigger
            acceptedFileTypes={UPLOAD_RULES.types.map((t) => `.${t}`)}
            allowsMultiple
            onSelect={(picked) => {
              const { coll, id, part } = target
              for (const file of Array.from(picked ?? [])) {
                const sizeMb = Math.round((file.size / 1048576) * 100) / 100
                const error = uploadError(file.name, sizeMb)
                if (error) {
                  toast({ tone: 'err', title: `${file.name} not uploaded`, message: error })
                } else {
                  store.update((d) => {
                    const rec: { id: string; files?: UploadedFile[]; history?: Ap['history'] } | undefined = (
                      d[coll] as Array<Ap | Verif>
                    ).find((r) => r.id === id)
                    if (rec) {
                      rec.files = [...(rec.files ?? []), { name: file.name, sizeMb, at: nowStamp(), by: currentUser(d).name, part }]
                      pushHistory(d, rec, 'Upload Dokumen Pendukung', file.name)
                    }
                  })
                  toast({ tone: 'ok', message: `${file.name} uploaded (simulated storage).` })
                }
              }
            }}
          >
            <Button variant="secondary" icon={<Icon name="upload" size={18} />}>
              Upload Dokumen Pendukung
            </Button>
          </FileTrigger>
          <MutedText>
            {UPLOAD_RULES.types.join(', ')}; at most {UPLOAD_RULES.maxMb} MB per file.
          </MutedText>
        </span>
      )}
    </div>
  )
}

export function CancelDialog({ kind, id, onClose }: { kind: 'rek' | 'ap'; id: string; onClose: () => void }) {
  const d = useData()
  const [reason, setReason] = useState('')
  const scope = cancelScope({ kind, id }, d.ap)
  const noun = kind === 'rek' ? 'Rekomendasi Perbaikan' : 'Action Plan'
  return (
    <Dialog
      isOpen
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title={`Cancel ${noun}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Back
          </Button>
          <Button
            variant="danger"
            isDisabled={!reason.trim()}
            onPress={() => {
              store.update((data) => {
                for (const ap of data.ap.filter((a) => scope.ap.includes(a.id))) {
                  ap.status = 'Canceled'
                  ap.step = -1
                  ap.cancelReason = reason.trim()
                  pushHistory(data, ap, 'Cancel Action Plan', reason.trim())
                }
                if (kind === 'rek') {
                  const rek = data.rekomendasi.find((r) => r.id === id)
                  if (rek) {
                    rek.status = 'Canceled'
                    rek.cancelReason = reason.trim()
                    pushHistory(data, rek, 'Cancel Rekomendasi Perbaikan', reason.trim())
                  }
                }
              })
              toast({
                tone: 'info',
                title: `${noun} canceled`,
                message: scope.ap.length ? `Action plans canceled: ${scope.ap.join(', ')}.` : id,
              })
              close()
            }}
          >
            Cancel {noun}
          </Button>
        </>
      )}
    >
      {kind === 'rek' && (
        <p className="m-0">
          Canceling the recommendation cancels its action plans: {scope.ap.length ? scope.ap.join(', ') : 'none'}.
        </p>
      )}
      {scope.warn && <Callout tone="warn">{scope.warn} Canceling it removes a finished remediation from the follow-up.</Callout>}
      <TextField label={`Justifikasi Pembatalan ${noun}`} isRequired rows={3} value={reason} onChange={setReason} autoFocus />
    </Dialog>
  )
}
