import { useState } from 'react'
import type { Key } from 'react-aria-components'
import { Button } from '../../../../components/ui/Button'
import { DataTable, Muted } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { FormGrid, FormSection } from '../../../../components/ui/FormSection'
import { InlineSelect } from '../../../../components/ui/InlineSelect'
import { Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { cx } from '../../../../lib/cx'
import { currentRole } from '../../../../lib/store'
import type { Tone } from '../../../../lib/tones'
import { pushHistory } from '../../../../lib/workflow'
import { useData } from '../../data'
import type { Mapa, MapaControlPop } from '../../data/types'
import { controlLineage, names } from '../../lookups'
import { ChoiceSelect, StepDialog, updateMapa } from './common'

const WORK_STATES = [
  'Not Yet Started',
  'Pemutakhiran Kertas Kerja',
  'Permintaan Populasi',
  'Permintaan Data/Sample',
  'Dalam Tahap Pekerjaan',
  'Dalam Tahap Reviu',
  'Completed TOD',
  'Completed TOE',
]

interface Segment {
  segment: string
  total: number
  counts: Record<string, number>
  done: number
}

function segmentProgress(items: Array<{ segment: string; state?: string }>): Segment[] {
  const bySegment = new Map<string, Segment>()
  items.forEach((item) => {
    const seg = bySegment.get(item.segment) ?? { segment: item.segment, total: 0, counts: {}, done: 0 }
    const state = item.state || WORK_STATES[0]
    seg.total++
    seg.counts[state] = (seg.counts[state] ?? 0) + 1
    bySegment.set(item.segment, seg)
  })
  return [...bySegment.values()].map((seg) => ({
    ...seg,
    done: Math.round((((seg.counts['Completed TOE'] ?? 0) + (seg.counts['Completed TOD'] ?? 0) * 0.5) / seg.total) * 100),
  }))
}

const POPULATION_SOURCES = ['Big Data', 'Nota Dinas', 'Listing Manual', 'Report Sistem']

const WORK_TONE: Record<string, Tone> = {
  'Not Yet Started': 'grey',
  'Pemutakhiran Kertas Kerja': 'blue',
  'Permintaan Populasi': 'blue',
  'Permintaan Data/Sample': 'blue',
  'Dalam Tahap Pekerjaan': 'blue',
  'Dalam Tahap Reviu': 'amber',
  'Completed TOD': 'green',
  'Completed TOE': 'green',
}

const LISTING_TONE: Record<string, Tone> = { 'Belum diminta': 'grey', Diminta: 'amber', Diterima: 'green' }

const COMPLETE_TONE: Record<string, Tone> = { Ya: 'green', Belum: 'amber', Tidak: 'red' }

const SEGMENT_FILL: Record<string, string> = {
  grey: 'bg-gray-300',
  blue: 'bg-brand-600',
  amber: 'bg-amber-400',
  green: 'bg-green-500',
  red: 'bg-red-500',
}

export function MapaSegmentStatus({ m }: { m: Mapa }) {
  const d = useData()
  const nm = names(d)
  const [editing, setEditing] = useState<string>()
  const [picked, setPicked] = useState<Key[]>([])
  const [bulkStatus, setBulkStatus] = useState<string[]>()
  const canEdit = ['KTA', 'ATA'].includes(currentRole(d)) && m.status === 'Approved'
  const inScope = m.controls.filter((c) => c.scope === 'In Scope')
  const segmentOf = (ctl: string) => controlLineage(d, ctl).bc?.name ?? '-'
  const segments = segmentProgress(inScope.map((c) => ({ segment: `${segmentOf(c.ctl)} · ${c.unit ?? '-'}`, state: c.work })))
  const setWork = (ctl: string, work: string) =>
    updateMapa(m.id, (mapa, data) => {
      const control = mapa.controls.find((c) => c.ctl === ctl)
      if (control) {
        control.work = work
        pushHistory(data, mapa, 'Status pekerjaan kertas kerja', `${ctl}: ${work}`)
      }
    })
  const setWorkMany = (ctls: string[], work: string) =>
    updateMapa(m.id, (mapa, data) => {
      const done = mapa.controls.filter((c) => ctls.includes(c.ctl))
      done.forEach((c) => {
        c.work = work
      })
      pushHistory(data, mapa, 'Status pekerjaan kertas kerja', `${done.map((c) => c.ctl).join(', ')}: ${work}`)
    })
  const complete = inScope.filter((c) => c.pop?.lengkap === 'Ya').length
  const dash = <span className="text-gray-500">-</span>
  return (
    <>
      <Section title="Status Pekerjaan per Segmen">
        <div className="grid grid-cols-[repeat(auto-fill,_minmax(280px,_1fr))] gap-3">
          {segments.map((seg) => {
            const [cycle, unit] = seg.segment.split(' · ')
            const states = WORK_STATES.filter((s) => seg.counts[s])
            return (
              <div key={seg.segment} className="flex flex-col gap-2 p-3 border border-line rounded-xl bg-white">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex flex-col min-w-0">
                    <b className="text-14 leading-[20px] font-semibold text-ink">{cycle}</b>
                    <span className="text-12 leading-[18px] text-gray-700">
                      {unit && unit !== '-' ? `${unit}, ` : ''}
                      {seg.total} {seg.total === 1 ? 'control' : 'controls'}
                    </span>
                  </span>
                  <span className="text-16 leading-[24px] font-semibold text-ink tabular-nums">{seg.done}%</span>
                </div>
                <span
                  role="img"
                  aria-label={states.map((s) => `${s} ${seg.counts[s]}`).join(', ')}
                  className="flex gap-0.5 h-2 rounded-full overflow-hidden bg-canvas"
                >
                  {states.map((s) => (
                    <span key={s} className={cx('basis-0', SEGMENT_FILL[WORK_TONE[s] ?? 'grey'])} style={{ flexGrow: seg.counts[s] }} />
                  ))}
                </span>
                <span className="flex flex-wrap gap-[4px_12px] text-12 leading-[18px] text-gray-700">
                  {states.map((s) => (
                    <span key={s} className="inline-flex items-center gap-1">
                      <i className={cx('inline-block w-2 h-2 rounded-full', SEGMENT_FILL[WORK_TONE[s] ?? 'grey'])} />
                      {s} <b>{seg.counts[s]}</b>
                    </span>
                  ))}
                </span>
              </div>
            )
          })}
        </div>
        <DataTable
          label="Status pekerjaan per kontrol"
          framed
          rows={inScope}
          rowKey={(c) => c.ctl}
          empty="No In Scope control yet."
          searchText={(c) => `${c.ctl} ${c.auditor ? nm.user(c.auditor) : ''} ${c.work ?? WORK_STATES[0]}`}
          searchLabel="Search control, auditor or status"
          pageSize={25}
          noun={['control', 'controls']}
          selection={canEdit ? { selected: picked, onChange: setPicked } : undefined}
          bulk={(keys) => (
            <Button size="sm" variant="secondary" onPress={() => setBulkStatus(keys.map(String))}>
              Set status
            </Button>
          )}
          columns={[
            {
              id: 'ctl',
              header: 'Kontrol',
              isRowHeader: true,
              sortValue: (c) => c.ctl,
              cell: (c) => <b className="font-semibold whitespace-nowrap">{c.ctl}</b>,
            },
            { id: 'aud', header: 'Auditor', sortValue: (c) => (c.auditor ? nm.user(c.auditor) : ''), cell: (c) => (c.auditor ? nm.user(c.auditor) : dash) },
            {
              id: 'st',
              header: 'Status Pekerjaan',
              sortValue: (c) => c.work ?? WORK_STATES[0],
              cell: (c) => {
                const work = c.work ?? WORK_STATES[0]
                return canEdit ? (
                  <span className="flex max-w-60">
                    <InlineSelect
                      label={`Status ${c.ctl}`}
                      inlineLabel={false}
                      width="fill"
                      value={work}
                      onChange={(value) => value && setWork(c.ctl, value)}
                      options={WORK_STATES.map((s) => ({ id: s, label: s }))}
                    />
                  </span>
                ) : (
                  <StatusPill label={work} tone={WORK_TONE[work]} size="sm" />
                )
              },
            },
          ]}
        />
        <MutedText>Share done per segment: Completed TOD counts half, Completed TOE counts whole.</MutedText>
      </Section>
      <Section
        title="Kelengkapan Populasi"
        actions={
          <span className="text-12 leading-[18px] text-gray-700">
            {complete} of {inScope.length} complete
          </span>
        }
      >
        <DataTable
          label="Kelengkapan populasi"
          framed
          rows={inScope}
          rowKey={(c) => c.ctl}
          empty="No In Scope control yet."
          searchText={(c) => `${c.ctl} ${c.pop?.sumber ?? ''}`}
          searchLabel="Search control or source"
          pageSize={25}
          noun={['control', 'controls']}
          rowActions={canEdit ? (c) => [{ id: 'edit', label: 'Ubah', onAction: () => setEditing(c.ctl) }] : undefined}
          columns={[
            {
              id: 'ctl',
              header: 'Kontrol',
              isRowHeader: true,
              sortValue: (c) => c.ctl,
              cell: (c) => (
                <>
                  <b className="font-semibold whitespace-nowrap">{c.ctl}</b>
                  <Muted>{c.pop?.sumber ?? 'No source yet'}</Muted>
                </>
              ),
            },
            {
              id: 'nodin',
              header: 'Listing / Nodin',
              cell: (c) => (
                <StatusPill
                  label={c.pop?.nodin || 'Belum diminta'}
                  tone={LISTING_TONE[c.pop?.nodin || 'Belum diminta']}
                  size="sm"
                />
              ),
            },
            {
              id: 'ok',
              header: 'Kelengkapan',
              cell: (c) => (c.pop?.lengkap ? <StatusPill label={c.pop.lengkap} tone={COMPLETE_TONE[c.pop.lengkap]} size="sm" /> : dash),
            },
            { id: 'n', header: 'Jumlah', align: 'end', cell: (c) => c.pop?.jumlah ?? dash },
            {
              id: 'diff',
              header: 'Selisih',
              align: 'end',
              cell: (c) => (c.pop?.selisih ? <b className="text-red-700 font-semibold">{c.pop.selisih}</b> : (c.pop?.selisih ?? dash)),
            },
            { id: 'note', header: 'Observasi', cell: (c) => c.pop?.catatan || dash },
          ]}
        />
      </Section>
      {bulkStatus && (
        <BulkStatusDialog
          ctls={bulkStatus}
          onClose={(work) => {
            if (work) {
              setWorkMany(bulkStatus, work)
              setPicked([])
            }
            setBulkStatus(undefined)
          }}
        />
      )}
      {editing && <PopulationDialog m={m} ctl={editing} onClose={() => setEditing(undefined)} />}
    </>
  )
}

function BulkStatusDialog({ ctls, onClose }: { ctls: string[]; onClose: (work?: string) => void }) {
  const [work, setWork] = useState(WORK_STATES[0])
  return (
    <StepDialog
      title="Set status"
      onClose={() => onClose()}
      action={`Set ${ctls.length} control${ctls.length === 1 ? '' : 's'}`}
      onAction={() => onClose(work)}
    >
      <ChoiceSelect label="Status Pekerjaan" value={work} onChange={setWork} options={WORK_STATES} />
      <DataTable
        label="Kontrol yang diubah"
        rowKey={(c) => c}
        rows={ctls}
        pageSize={10}
        noun={['control', 'controls']}
        columns={[{ id: 'ctl', header: 'Kontrol', isRowHeader: true, cell: (c) => c }]}
      />
    </StepDialog>
  )
}

function PopulationDialog({ m, ctl, onClose }: { m: Mapa; ctl: string; onClose: () => void }) {
  const pop: Partial<MapaControlPop> = m.controls.find((c) => c.ctl === ctl)?.pop ?? {}
  const [form, setForm] = useState({
    sumber: pop.sumber ?? '',
    nodin: pop.nodin ?? '',
    lengkap: pop.lengkap ?? '',
    jumlah: String(pop.jumlah ?? ''),
    selisih: String(pop.selisih ?? ''),
    catatan: pop.catatan ?? '',
  })
  const field = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value })
  return (
    <StepDialog
      title={`Kelengkapan Populasi ${ctl}`}
      onClose={onClose}
      action="Simpan"
      onAction={() =>
        updateMapa(m.id, (mapa, data) => {
          const control = mapa.controls.find((c) => c.ctl === ctl)
          if (control) {
            control.pop = {
              sumber: form.sumber,
              nodin: form.nodin,
              lengkap: form.lengkap,
              jumlah: form.jumlah ? +form.jumlah : undefined,
              selisih: form.selisih ? +form.selisih : undefined,
              catatan: form.catatan,
            } as MapaControlPop
            pushHistory(data, mapa, 'Kelengkapan populasi', `${ctl}: ${form.sumber}, ${form.lengkap}`)
          }
        })
      }
    >
      <div className="@container/section flex flex-col min-w-0">
        <FormSection title="Sumber populasi">
          <FormGrid>
            <ChoiceSelect label="Sumber Populasi" value={form.sumber} onChange={field('sumber')} options={POPULATION_SOURCES} />
            <ChoiceSelect
              label="Listing / Nota Dinas"
              value={form.nodin}
              onChange={field('nodin')}
              options={['Belum diminta', 'Diminta', 'Diterima']}
            />
          </FormGrid>
        </FormSection>
        <FormSection title="Kelengkapan">
          <FormGrid>
            <ChoiceSelect label="Kelengkapan Terjamin" value={form.lengkap} onChange={field('lengkap')} options={['Ya', 'Belum', 'Tidak']} />
            <span className="max-[900px]:hidden" />
            <TextField label="Jumlah Populasi" size="md" type="number" value={form.jumlah} onChange={field('jumlah')} />
            <TextField label="Selisih" size="md" type="number" value={form.selisih} onChange={field('selisih')} description="Kosongkan bila tidak ada selisih." />
          </FormGrid>
        </FormSection>
        <FormSection title="Observasi" description="Catatan atas populasi.">
          <TextField label="Observasi" rows={2} value={form.catatan} onChange={field('catatan')} />
        </FormSection>
      </div>
    </StepDialog>
  )
}
