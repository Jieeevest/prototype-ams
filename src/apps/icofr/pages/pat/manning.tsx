import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable, Muted, type TableColumn } from '../../../../components/ui/DataTable'
import { DateField } from '../../../../components/ui/DateRangeField'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Callout } from '../../../../components/ui/Panels'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { formatDate } from '../../../../lib/format'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData, type Data } from '../../data'
import type { Mapa, Pat, PatManning } from '../../data/types'
import { NOTE, projectsOf } from './shared'

const FREQ_SAMPLES: Record<string, number> = {
  Tahunan: 1,
  Semesteran: 1,
  Kuartalan: 2,
  Bulanan: 2,
  Mingguan: 5,
  Harian: 15,
  'Lebih dari sekali dalam satu hari': 30,
  'Ad Hoc/Berdasarkan kejadian': 5,
  Otomatis: 1,
}

const DEFAULTS = { menit: 60, plan: 10, jamPerFte: 1680 }

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits

export const fmtNum = (value: number) => value.toLocaleString('id-ID', { maximumFractionDigits: 2 })

interface ManningInputRow {
  menit: number
  plan: number
  target?: string
}

type ManningInput = Record<string, ManningInputRow>

interface ManningLine {
  kontrol: number
  perFreq: Record<string, number>
  sampel: number
  jam: number
  hari: number
  mandays: number
  manhours: number
}

export interface ManningRow {
  m: Mapa
  bp: number
  apps: number
  line: ManningLine
  menit: number
  plan: number
  target?: string
}

function manningLine(freqs: string[], menit: number, plan: number): ManningLine {
  const perFreq: Record<string, number> = {}
  for (const f of freqs) perFreq[f] = (perFreq[f] ?? 0) + 1
  const sampel = freqs.reduce((sum, f) => sum + (FREQ_SAMPLES[f] ?? 0), 0)
  const jam = round((sampel * menit) / 60)
  const hari = round(jam / 8)
  const mandays = round(hari + plan)
  return { kontrol: freqs.length, perFreq, sampel, jam, hari, mandays, manhours: round(mandays * 8) }
}

export function manningTotals(lines: ManningLine[], jamPerFte: number) {
  const mandays = round(lines.reduce((sum, l) => sum + l.mandays, 0))
  const manhour = round(lines.reduce((sum, l) => sum + l.manhours, 0))
  return { mandays, manhour, auditors: jamPerFte > 0 ? Math.ceil(manhour / jamPerFte) : 0 }
}

export function manningRows(d: Data, pat: Pat, input: ManningInput | undefined = pat.manningInput): ManningRow[] {
  return projectsOf(d, pat).map((m) => {
    const apps = new Set<string>()
    for (const bp of m.bps) for (const app of d.businessProcesses.find((b) => b.id === bp)?.apps ?? []) apps.add(app)
    const freqs = d.controls.filter((c) => m.bps.includes(c.bp)).map((c) => c.frequency)
    const row = input?.[m.id] ?? { menit: DEFAULTS.menit, plan: DEFAULTS.plan }
    return { m, bp: m.bps.length, apps: apps.size, line: manningLine(freqs, row.menit, row.plan), menit: row.menit, plan: row.plan, target: row.target }
  })
}

type EditField = 'menit' | 'plan' | 'target'

function ManningTable({
  d,
  rows,
  edit,
}: {
  d: Data
  rows: ManningRow[]
  edit?: (id: string, field: EditField, value: string) => void
}) {
  const head = (top: string, label: string) => (
    <>
      <small className="block text-14 leading-[20px] font-semibold text-gray-700">{top}</small>
      {label}
    </>
  )
  const T = 'Waktu Pelaksanaan Audit'
  const numeric = (row: ManningRow, field: 'menit' | 'plan', label: string) =>
    edit ? (
      <TextField
        label={`${label} ${row.m.nomor}`}
        labelHidden
        size="md"
        type="number"
        value={String(row[field])}
        onChange={(v) => edit(row.m.id, field, v)}
      />
    ) : (
      fmtNum(row[field])
    )
  const freqs = (d.lov.frequency ?? Object.keys(FREQ_SAMPLES)).filter((f) => rows.some((r) => r.line.perFreq[f]))
  const columns: TableColumn<ManningRow>[] = [
    {
      id: 'mapa',
      header: 'Proyek MAPA',
      cell: (r) => (
        <>
          <DocLink href={`/icofr/mapa/${r.m.id}`}>{r.m.nomor}</DocLink>
          <Muted>{r.m.name}</Muted>
        </>
      ),
    },
    { id: 'bp', header: head(T, 'Business Process'), align: 'end', cell: (r) => r.bp },
    { id: 'apps', header: head(T, 'Jumlah Aplikasi'), align: 'end', cell: (r) => r.apps },
    ...freqs.map(
      (f): TableColumn<ManningRow> => ({
        id: `f-${f}`,
        header: head('Frekuensi Kontrol', `${f} (${FREQ_SAMPLES[f] ?? 0})`),
        align: 'end',
        cell: (r) => r.line.perFreq[f] ?? 0,
      }),
    ),
    { id: 'ctl', header: head(T, 'Total Kontrol'), align: 'end', cell: (r) => r.line.kontrol },
    { id: 'sample', header: head(T, 'Total Sample'), align: 'end', cell: (r) => r.line.sampel },
    { id: 'min', header: head(T, 'Estimasi waktu/ sample (menit)'), align: 'end', cell: (r) => numeric(r, 'menit', 'Menit per sampel') },
    { id: 'jam', header: head(T, 'Estimasi (Jam)'), align: 'end', cell: (r) => fmtNum(r.line.jam) },
    { id: 'hari', header: head(T, 'Estimasi (hari/ mandays)'), align: 'end', cell: (r) => fmtNum(r.line.hari) },
    {
      id: 'plan',
      header: 'Waktu Perencanaan & Pelaporan Audit (mandays)',
      align: 'end',
      cell: (r) => numeric(r, 'plan', 'Waktu perencanaan dan pelaporan'),
    },
    { id: 'md', header: 'Total Waktu Kegiatan Audit / (Mandays)', align: 'end', cell: (r) => fmtNum(r.line.mandays) },
    { id: 'mh', header: 'Total Waktu Kegiatan Audit / (Manhours)', align: 'end', cell: (r) => fmtNum(r.line.manhours) },
    {
      id: 'target',
      header: 'Target penyelesaian',
      cell: (r) =>
        edit ? (
          <DateField
            label={`Target penyelesaian ${r.m.nomor}`}
            labelHidden
            size="md"
            value={r.target ?? ''}
            onChange={(v) => edit(r.m.id, 'target', v)}
          />
        ) : r.target ? (
          formatDate(r.target)
        ) : (
          <MutedText>-</MutedText>
        ),
    },
  ]
  return (
    <DataTable label="Manning analysis per proyek MAPA" rowKey={(r) => r.m.id} rows={rows} empty="Belum ada proyek MAPA." columns={columns} />
  )
}

function ManningFormula() {
  return (
    <p className={NOTE}>
      Total Sampel = kontrol x sampel per frekuensi (angka dalam kurung, tabel SOP Modul 4, risiko Rendah; Semesteran dan Ad Hoc ilustrasi).
      Jam = sampel x menit / {60}. Mandays = Jam / {8}, ditambah waktu perencanaan dan pelaporan. Manhours = Mandays x {8}. Jumlah auditor 1
      tahun = total manhour / FTE (jam kerja satu auditor setahun), dibulatkan ke atas. Kontrol diambil dari MD Kontrol atas business
      process proyek.
    </p>
  )
}

export function ManningOverview({ d, pat }: { d: Data; pat: Pat }) {
  const rows = manningRows(d, pat)
  return (
    <>
      <ManningTable d={d} rows={rows} />
      <ManningFormula />
    </>
  )
}

export const manningCurrent = (d: Data, pat: Pat) =>
  manningTotals(
    manningRows(d, pat).map((r) => r.line),
    pat.jamPerFte ?? 0,
  )

export function ManningDialog({ pat, onClose }: { pat: Pat; onClose: () => void }) {
  const d = useData()
  const [input, setInput] = useState<Record<string, { menit: number; plan: number; target: string }>>(() =>
    Object.fromEntries(manningRows(d, pat).map((r) => [r.m.id, { menit: r.menit, plan: r.plan, target: r.target ?? r.m.end ?? '' }])),
  )
  const [fte, setFte] = useState(String(pat.jamPerFte ?? DEFAULTS.jamPerFte))
  const rows = manningRows(d, pat, input)
  const total = manningTotals(
    rows.map((r) => r.line),
    +fte,
  )
  const incomplete = rows.filter((r) => !(r.menit > 0) || !(r.plan >= 0)).map((r) => r.m.nomor)
  return (
    <Dialog
      isOpen
      wide
      isDismissable={false}
      onOpenChange={(o) => !o && onClose()}
      title="Perform Manning Analysis"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!(+fte > 0) || !rows.length || incomplete.length > 0}
            onPress={() => {
              const result: PatManning = {
                fte: total.auditors,
                manhour: total.manhour,
                auditors: total.auditors,
                mandays: total.mandays,
                jamPerFte: +fte,
              }
              store.update((x) => {
                const p = x.pat.find((p) => p.id === pat.id)
                if (!p) return
                p.manningInput = input
                p.jamPerFte = +fte
                p.manning = result
                pushHistory(
                  x,
                  p,
                  'Manning Analysis',
                  `${fmtNum(total.mandays)} mandays, ${fmtNum(total.manhour)} manhour, ${total.auditors} auditor (FTE ${fte} jam)`,
                )
              })
              toast({ tone: 'ok', message: 'Manning analysis saved. The PAT header estimates now come from it.' })
              close()
            }}
          >
            Submit
          </Button>
        </>
      )}
    >
      <FieldGrid
        fields={[
          {
            label: 'FTE (jam kerja satu auditor dalam 1 tahun)',
            full: true,
            value: (
              <TextField
                label="FTE"
                labelHidden
                size="md"
                type="number"
                value={fte}
                onChange={setFte}
                errorMessage={+fte > 0 ? undefined : 'FTE must be more than 0.'}
              />
            ),
          },
          { label: 'Total Manhour seluruh proyek MAPA', value: fmtNum(total.manhour) },
          { label: 'Total Waktu Kegiatan Audit (mandays)', value: fmtNum(total.mandays) },
          { label: 'Total Jumlah Auditor 1 tahun', value: String(total.auditors) },
        ]}
      />
      {incomplete.length > 0 && (
        <Callout tone="error">
          Fill Estimasi waktu/sample (more than 0) and Waktu Perencanaan & Pelaporan for {incomplete.join(', ')}.
        </Callout>
      )}
      <ManningTable
        d={d}
        rows={rows}
        edit={(id, field, value) =>
          setInput((prev) => ({
            ...prev,
            [id]: { ...prev[id], [field]: field === 'target' ? value : value === '' ? NaN : +value },
          }))
        }
      />
      <ManningFormula />
    </Dialog>
  )
}
