import { useState, type ReactNode } from 'react'
import { Link } from 'react-aria-components'
import { useNavigate } from 'react-router'
import { ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { DataTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { FormGrid, FormSection } from '../../../../components/ui/FormSection'
import { Icon } from '../../../../components/ui/Icon'
import { Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { cx } from '../../../../lib/cx'
import { formatDate } from '../../../../lib/format'
import { currentRole } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { useData } from '../../data'
import type { Kkpt, Mapa, MapaMasukan } from '../../data/types'
import { controlLineage } from '../../lookups'
import { DONE_REMEDIATION } from '../../workflow'
import { ChoiceSelect, StepDialog, nextId, reject, updateMapa } from './common'

const OBSERVATION_TYPES: Array<[string, string]> = [
  ['1.1', '1.1 Perbaikan dokumentasi yang ada'],
  ['1.2', '1.2 Penambahan kontrol yang belum terdokumentasi'],
  ['1.3', '1.3 Dokumentasi atas defisiensi fase sebelumnya'],
]

const INPUT_KINDS = [
  'Pemutakhiran atribut',
  'Pemutakhiran aktivitas',
  'Key ke Non-Key',
  'Non-Key ke Key',
  'Kontrol baru',
  'Lainnya',
]

type InputDialog = { k: 'add' } | { k: 'resp'; id: string }

function AddInputDialog({ m, onClose }: { m: Mapa; onClose: () => void }) {
  const [form, setForm] = useState({ tipe: '1.1', sub: '', ctl: '', usulan: '' })
  const field = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value })
  return (
    <StepDialog
      title="Tambah Masukan Tambahan"
      onClose={onClose}
      action="Simpan"
      onAction={() => {
        if (!form.usulan.trim()) return reject('Usulan is required.')
        updateMapa(m.id, (rec, d) => {
          const list = (rec.masukan ??= [])
          const item = {
            id: nextId(list, 'MT-'),
            tipe: form.tipe,
            sub: form.sub || undefined,
            ctl: form.ctl || undefined,
            usulan: form.usulan.trim(),
            status: 'Menunggu Respon Lini 2',
          } as MapaMasukan
          list.push(item)
          pushHistory(d, rec, 'Tambah Masukan Tambahan', `${item.id}: ${item.usulan}`)
        })
        toast({ tone: 'ok', message: 'Masukan Tambahan sent to Lini 2.' })
      }}
    >
      <div className="@container/section flex flex-col min-w-0">
        <FormSection title="Klasifikasi" description="Tipe observasi dan jenis masukan.">
          <FormGrid columns={1}>
            <ChoiceSelect label="Tipe Observasi" isRequired value={form.tipe} onChange={field('tipe')} options={OBSERVATION_TYPES} />
            <ChoiceSelect label="Jenis" value={form.sub} onChange={field('sub')} options={INPUT_KINDS} />
            <ChoiceSelect label="Kontrol" value={form.ctl} onChange={field('ctl')} options={m.controls.map((c) => c.ctl)} />
          </FormGrid>
        </FormSection>
        <FormSection title="Usulan" description="Dikirim ke Lini 2 untuk direspon.">
          <TextField label="Usulan" isRequired rows={3} value={form.usulan} onChange={field('usulan')} />
        </FormSection>
      </div>
    </StepDialog>
  )
}

function InputResponseDialog({ m, id, onClose }: { m: Mapa; id: string; onClose: () => void }) {
  const [response, setResponse] = useState('')
  const [explanation, setExplanation] = useState('')
  const [sumber, setSumber] = useState('')
  const [tgl, setTgl] = useState('')
  return (
    <StepDialog
      title={`Catat respon dari Lini 2 ${id}`}
      onClose={onClose}
      action="Simpan"
      onAction={() => {
        if (!response) return reject('Pick the response.')
        if (!sumber.trim() || !tgl) return reject('Sumber dokumen and Tanggal diterima are required.')
        updateMapa(m.id, (rec, d) => {
          const item = rec.masukan?.find((x) => x.id === id)
          if (item) {
            item.respon = response
            item.penjelasan = explanation.trim()
            item.status = response === 'Absorbed' ? 'Terkonfirmasi' : 'Tidak Terkonfirmasi'
            item.sumberDok = sumber.trim()
            item.tglTerima = tgl
            pushHistory(d, rec, 'Respon Lini 2 Masukan Tambahan dicatat Lini 3', `${id}: ${response}; ${sumber.trim()}`)
          }
        })
      }}
    >
      <div className="@container/section flex flex-col min-w-0">
        <FormSection title="Respon Lini 2" description="Hasil konfirmasi ICF Dept atas usulan.">
          <FormGrid columns={1}>
            <ChoiceSelect
              label="Konfirmasi ICF Dept"
              isRequired
              value={response}
              onChange={setResponse}
              options={['Absorbed', 'Not Absorbed']}
            />
            <TextField label="Penjelasan" rows={3} value={explanation} onChange={setExplanation} />
          </FormGrid>
        </FormSection>
        <FormSection title="Dokumen sumber" description="Bukti respon yang diterima dari Lini 2.">
          <FormGrid>
            <TextField label="Sumber dokumen dari Lini 2" isRequired size="md" value={sumber} onChange={setSumber} />
            <TextField label="Tanggal diterima" isRequired size="md" type="date" value={tgl} onChange={setTgl} />
          </FormGrid>
        </FormSection>
      </div>
    </StepDialog>
  )
}

export function MapaInputsSection({ m }: { m: Mapa }) {
  const role = currentRole(useData())
  const [dialog, setDialog] = useState<InputDialog>()
  const carry = (item: MapaMasukan) =>
    updateMapa(m.id, (rec, d) => {
      const found = rec.masukan?.find((x) => x.id === item.id)
      if (found) {
        found.carried = true
        pushHistory(d, rec, 'Masukan Tambahan dibawa ke fase berikutnya', item.id)
      }
    })
  return (
    <Section
      title="Masukan Tambahan"
      actions={
        ['KTA', 'ATA'].includes(role) && (
          <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog({ k: 'add' })}>
            Tambah Masukan
          </Button>
        )
      }
    >
      <DataTable
        label="Masukan Tambahan"
        rows={m.masukan ?? []}
        rowKey={(e) => e.id}
        empty="No additional input yet."
        columns={[
          { id: 'id', header: 'Nomor', nowrap: true, isRowHeader: true, cell: (e) => e.id },
          { id: 'tipe', header: 'Tipe', cell: (e) => `${e.tipe}${e.sub ? ` · ${e.sub}` : ''}` },
          { id: 'ctl', header: 'Kontrol', nowrap: true, cell: (e) => e.ctl || '-' },
          { id: 'usul', header: 'Usulan', cell: (e) => e.usulan },
          {
            id: 'resp',
            header: 'Respon Lini 2',
            cell: (e) => (
              <>
                {e.respon ? `${e.respon}${e.penjelasan ? `: ${e.penjelasan}` : ''}` : '-'}
                {e.sumberDok && (
                  <div>
                    <MutedText>
                      {e.sumberDok}, diterima {formatDate(e.tglTerima)}
                    </MutedText>
                  </div>
                )}
              </>
            ),
          },
          {
            id: 'st',
            header: 'Status',
            cell: (e) => (
              <StatusPill
                label={e.carried ? `${e.status}, dibawa ke fase berikutnya` : e.status}
                tone={e.status === 'Terkonfirmasi' ? 'green' : e.status === 'Tidak Terkonfirmasi' ? 'amber' : 'grey'}
                size="sm"
              />
            ),
          },
          {
            id: 'act',
            header: '',
            cell: (e) =>
              ['KTA', 'ATA'].includes(role) && !e.respon ? (
                <Button size="sm" variant="secondary" onPress={() => setDialog({ k: 'resp', id: e.id })}>
                  Catat respon
                </Button>
              ) : role === 'KTA' && e.status === 'Tidak Terkonfirmasi' && !e.carried ? (
                <Button size="sm" variant="secondary" onPress={() => carry(e)}>
                  Bawa ke fase berikutnya
                </Button>
              ) : null,
          },
        ]}
      />
      <MutedText>
        Lini 2 responds outside the system and the ATA records each answer with its source document; the confirmed ones feed the next
        RCL update and the unconfirmed ones the next PAT.
      </MutedText>
      {dialog?.k === 'add' && <AddInputDialog m={m} onClose={() => setDialog(undefined)} />}
      {dialog?.k === 'resp' && <InputResponseDialog m={m} id={dialog.id} onClose={() => setDialog(undefined)} />}
    </Section>
  )
}

const CATEGORIES = ['Major', 'Moderate', 'Minor']

const CATEGORY_TONE: Record<string, string> = {
  Major: 'text-red-700 bg-red-50',
  Moderate: 'text-amber-900 bg-amber-100',
  Minor: 'text-brand-800 bg-brand-100',
}

interface FindingRow {
  id: string
  nomor: string
  name: string
  kategori: string
  kkpa: string
  auditee: string
  sc: string
  bp: string
  risiko: string
  tipe: string
  berulang: boolean
}

function FindingsList({ items, filter }: { items: FindingRow[]; filter: ReactNode }) {
  const countOf = (category: string) => items.filter((e) => e.kategori === category).length
  const sorted = [...items].sort((a, b) => CATEGORIES.indexOf(a.kategori) - CATEGORIES.indexOf(b.kategori))
  const repeated = items.filter((e) => e.berulang).length
  return (
    <Section title="Rincian Temuan Audit">
      {filter}
      {items.length ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-3 font-sans">
            <span>
              <b className="text-24 leading-[32px] font-semibold text-ink">{items.length}</b>{' '}
              <span className="m-0 text-12 leading-[18px] text-gray-700">findings{repeated ? `, ${repeated} repeated` : ''}</span>
            </span>
            <ul className="flex gap-2 m-0 p-0 list-none">
              {CATEGORIES.map((c) => (
                <li key={c} className={cx('py-0 px-2 rounded-full text-12 leading-[18px] font-semibold', CATEGORY_TONE[c])}>
                  {countOf(c)} {c}
                </li>
              ))}
            </ul>
          </div>
          <ul className="flex flex-col gap-2 m-0 p-0 list-none font-sans">
            {sorted.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/icofr/kkpt/${e.id}`}
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      'grid grid-cols-[minmax(0,_1.6fr)_minmax(0,_1fr)_16px] max-[720px]:grid-cols-[minmax(0,_1fr)_16px] items-center gap-4 py-3 px-4 rounded-xl border border-line text-ink no-underline outline-none transition-[background-color] duration-120',
                      isHovered ? 'bg-canvas' : 'bg-white',
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <span className="flex items-center flex-wrap gap-2">
                      <span className="font-sans text-12 leading-[18px] text-gray-700">{e.nomor}</span>
                      <span
                        className={cx(
                          'py-0 px-2 rounded-full text-12 leading-[18px] font-semibold',
                          CATEGORY_TONE[e.kategori] ?? CATEGORY_TONE.Minor,
                        )}
                      >
                        {e.kategori}
                      </span>
                      {e.berulang && <StatusPill label="Repeated" tone="red" size="sm" />}
                    </span>
                    <b className="text-14 leading-[20px] font-medium text-ink">{e.name}</b>
                    <span className="m-0 text-12 leading-[18px] text-gray-700">
                      {e.sc} · {e.bp}
                    </span>
                  </span>
                  <span className="flex max-[720px]:hidden flex-col min-w-0">
                    <span className="text-14 leading-[20px] text-ink">{e.auditee}</span>
                    <span className="m-0 text-12 leading-[18px] text-gray-700">
                      {e.risiko} · {e.tipe} · {e.kkpa}
                    </span>
                  </span>
                  <span className="inline-flex text-gray-400 [transform:rotate(-90deg)]">
                    <Icon name="chev" size={16} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="m-0 text-14 leading-[20px] text-gray-700">No audit finding on this MAPA yet.</p>
      )}
    </Section>
  )
}

interface ReportItem {
  key: string
  label: string
  icon: string
  nomor?: string
  status?: string
  stage?: string
}

function ReportCards({ items, onOpen }: { items: ReportItem[]; onOpen: (key: string) => void }) {
  return (
    <Section title="Laporan MAPA">
      <ul className="grid grid-cols-[repeat(4,_minmax(0,_1fr))] min-[560.01px]:max-[1100px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[560px]:grid-cols-[1fr] gap-3 m-0 p-0 list-none font-sans">
        {items.map((e) => (
          <li
            key={e.key}
            className={cx(
              'flex flex-col items-start gap-1 min-w-0 p-4 rounded-xl border border-line',
              !e.status ? 'border-dashed bg-transparent' : 'bg-white',
            )}
          >
            <span
              className={cx(
                'grid place-items-center w-8 h-8 mb-2 rounded-lg',
                e.status ? 'bg-brand-100 text-brand-600' : 'bg-canvas text-gray-500',
              )}
            >
              <Icon name={e.icon} size={18} />
            </span>
            <b className="text-14 leading-[20px] font-medium text-ink">{e.label}</b>
            <span className="font-sans text-12 leading-[18px] text-gray-700">{e.nomor ?? 'Not made yet'}</span>
            <span className="flex items-center gap-2 min-h-6">
              {e.status && <StatusPill label={e.status} size="sm" />}
              {e.stage && <span className="m-0 text-12 leading-[18px] text-gray-700">{e.stage}</span>}
            </span>
            <span className="mt-auto pt-3">
              <Button size="sm" variant="secondary" onPress={() => onOpen(e.key)}>
                {e.status ? 'Open' : 'Generate'}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <ProposalNote>
        Reports are made in the LHA module, as the BRD describes; Generate leads there. The Generate buttons come from the UI Simulasi.
      </ProposalNote>
    </Section>
  )
}

export function MapaFindingsSection({ m, kkpts = [] }: { m: Mapa; kkpts?: Kkpt[] }) {
  const d = useData()
  const navigate = useNavigate()
  const [showAll, setShowAll] = useState(false)
  const open = kkpts.filter((t) => t.remediasi !== DONE_REMEDIATION && t.status !== 'Closed')
  const shown = showAll ? kkpts : open
  const lhas = d.lha.filter((l) => l.mapa === m.id)
  const openReport = (type: string) => {
    const found = lhas.find((l) => type === 'Rating' || l.tipe === type)
    if (found) return navigate(`/icofr/lha/${found.id}`)
    navigate(`/icofr/lha?mapa=${m.id}&tipe=${type === 'Rating' ? 'Year-End' : type}`)
  }
  const rows: FindingRow[] = shown.map((t) => {
    const lineage = controlLineage(d, t.ctl)
    const kkpa = d.kkpa.find((k) => k.id === t.kkpa)
    return {
      id: t.id,
      nomor: t.nomor,
      name: t.name,
      kategori: t.kategori,
      kkpa: kkpa ? kkpa.nomor : t.kkpa,
      auditee: t.lokasi,
      sc: lineage.sc?.name ?? '-',
      bp: lineage.bp?.name ?? '-',
      risiko: String(t.tipeRisiko ?? '-'),
      tipe: t.tipeTemuan,
      berulang: t.berulang === 'Ya',
    }
  })
  const report = (type: string, label: string, icon: string): ReportItem => {
    const lha = lhas.find((l) => l.tipe === type)
    return { key: type, label, icon, nomor: lha?.nomor, status: lha?.status, stage: lha?.tahap }
  }
  return (
    <>
      <FindingsList
        items={rows}
        filter={
          <Checkbox isSelected={showAll} onChange={setShowAll}>
            Show all findings ({kkpts.length}), not only those Belum Memadai ({open.length})
          </Checkbox>
        }
      />
      <ReportCards
        items={[
          report('Interim', 'LHA Non-DCP Interim', 'clock'),
          report('Year-End', 'LHA Non-DCP Year End', 'calendar'),
          report('DCP', 'LHA DCP', 'shield'),
          { key: 'Rating', label: 'Laporan Rating Audit', icon: 'nv-gauge' },
        ]}
        onOpen={openReport}
      />
    </>
  )
}
