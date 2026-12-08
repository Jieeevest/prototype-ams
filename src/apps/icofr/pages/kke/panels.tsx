import { useState, type ReactNode } from 'react'
import { Button as AriaButton, Disclosure, DisclosurePanel, type Key } from 'react-aria-components'
import type { Kke, KkePopulasiRow, KkeSample } from '../../data/types'
import { fail, pickColumn, SubHeading } from '../../fieldwork'
import { KesiapanBadge } from '../../KesiapanBadge'
import { explanationText, isBlocked, kesiapan, liniDataOf, liniDisagreement, samplesBeforeEffective, toeBlockReason } from '../../kesiapan'
import { RISK_LEVELS } from '../mapa/common'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { CheckList } from '../../../../components/ui/Doc'
import { EditSelect } from '../../../../components/ui/Editable'
import { FieldGrid, type Field } from '../../../../components/ui/FieldGrid'
import { FileField } from '../../../../components/ui/FileField'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, KpiStrip } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Meta } from '../../../../components/ui/Tag'
import { TextField } from '../../../../components/ui/TextField'
import { simulated, toast } from '../../../../components/ui/Toast'
import { cx } from '../../../../lib/cx'
import { formatDate, nowStamp } from '../../../../lib/format'
import { currentRole, currentUser } from '../../../../lib/store'
import { pushHistory, uploadError } from '../../../../lib/workflow'
import { ALLOCATION_TYPES, NODIN_TYPES, FINAL_STATUS, FOLLOW_UP_STATUS, HOMOGENEITY_ITEMS, IPE_TYPES, MONTHS_SHORT, POPULATION_SOURCES, REMEDIATION_CONCLUSIONS, REMEDIATION_STATUS, REVIEW_SECTIONS, REVIEW_STATUS, SAMPLE_TABLE, SAMPLING_TECHNIQUES, TESTER_STATUS, YES_NO, attributesOf, coverageWarnings, defaultPopulationSize, evidenceMissing, followUpLabel, frequencyRow, generatePopulation, hasException, hasRiskLevel, isAtaRole, isAutomated, isReviewerRole, locationResults, needsValidation, periodOf, pickSamples, prorate, riskLevelOf, rollUp, sampleHref, samplePlan, sampleStats, sampleTotals, testerOptions, typeChecklists, updateKke } from './calc'
import type { Attribute, Ctl, KkeCtx, SampleTableRow } from './calc'
import { downloadPopulationTemplate, parsePopulationFile, populationFileError, type ParsedPopulation } from './population'

export function PopulationKpis({ ctx }: { ctx: KkeCtx }) {
  const { d: t, e: n, c: r } = ctx
  const i = samplePlan(t, n)
  const a = sampleTotals(n, r)
  const o = attributesOf(n, r).map((e) => e.id)
  const s = sampleStats(n.samples ?? [], o, 'int')
  const c = sampleStats(n.samples ?? [], o, 'ye')
  const l = n.populasi ? String(n.populasi) : '-'
  const u = n.popMulai && n.popAkhir
    ? `${formatDate(String(n.popMulai))} to ${formatDate(String(n.popAkhir))}`
    : 'Periode belum diisi'
  const d = Math.max(0, i.rencana - a.diambil)
  return (
    <KpiStrip
      label="Ringkasan populasi dan sampel"
      items={[
        { label: 'Populasi', value: l, foot: u, tone: 'deep' },
        {
          label: 'Rencana sampel',
          value: i.rencana,
          foot: `SOP ${i.n}${i.rencana === i.n ? '' : `, penyesuaian ${i.rencana - i.n}`}`,
        },
        {
          label: 'Sampel diambil',
          value: `${a.diambil} / ${i.rencana}`,
          foot: `Interim ${s.diambil}, Year-End ${c.diambil}${d ? `, kurang ${d}` : ''}`,
          tone: d ? 'amber' : 'green',
        },
        {
          label: 'Sampel bermasalah',
          value: a.bermasalah,
          foot: `dari ${a.sampel} diuji`,
          tone: a.bermasalah ? 'red' : 'green',
        },
      ]}
    />
  )
}

export function PopulationTimeline({ ctx }: { ctx: KkeCtx }) {
  const t = ctx.e.populasiRows ?? []
  if (!t.length) return null
  const n = new Set((ctx.e.samples ?? []).map((e) => e.ref))
  const r = MONTHS_SHORT.map((_, n) => t.filter((e) => Number(e.tanggal.slice(5, 7)) - 1 === n))
  const i = MONTHS_SHORT.findIndex((_, t) => r[t].some((e) => periodOf(e.tanggal) === 'ye'))
  const a = t.filter((e) => n.has(e.ref)).length
  return (
    <figure
      aria-label={`${t.length} baris populasi, ${a} terpilih sebagai sampel`}
      className="m-0 flex flex-col gap-2 p-4 border border-line rounded-xl font-sans"
    >
      <div className="flex justify-between items-center flex-wrap gap-2 text-14 leading-[20px] text-gray-700">
        <span>
          <b className="font-semibold text-ink">{t.length}</b>
          {' '}baris populasi,{' '}
          <b className="font-semibold text-ink">{a}</b>
          {' '}terpilih
        </span>
        <span className="inline-flex items-center flex-wrap gap-2 text-12 leading-[18px] text-gray-700">
          <i className="inline-block w-2 h-2 rounded-full bg-brand-600 shadow-none" />
          {' '}Sampel
          <i className="inline-block w-2 h-2 rounded-full shadow-[inset_0_0_0_1.5px_var(--color-gray-400)] bg-white" />
          {' '}Populasi
        </span>
      </div>
      <div className="grid grid-cols-[repeat(12,_minmax(0,_1fr))]">
        {MONTHS_SHORT.map((e, t) => {
          const a = t === i
          const o = i >= 0 && t >= i
          return (
            <div
              key={e}
              className={cx(
                'flex flex-col justify-end items-center gap-1 py-2 border-l [border-left-style:solid]',
                a ? 'border-l-gray-400' : 'border-l-line',
                o && 'bg-gray-50',
              )}
            >
              <div className="flex flex-wrap justify-center [align-content:flex-end] gap-1 min-h-3 px-1">
                {r[t].map((e) => {
                  const t = n.has(e.ref)
                  return (
                    <i
                      key={e.ref}
                      title={`${e.ref}, ${e.tanggal}${t ? ', sampel' : ''}`}
                      className={cx(
                        'inline-block w-2 h-2 rounded-full',
                        t ? 'bg-brand-600 shadow-none' : 'shadow-[inset_0_0_0_1.5px_var(--color-gray-400)] bg-white',
                      )}
                    />
                  )
                })}
              </div>
              <span className="text-10 leading-[16px] text-gray-700">{e}</span>
            </div>
          )
        })}
      </div>
      <div className="flex gap-px text-10 leading-[16px] text-gray-700 uppercase tracking-[.04em] text-center">
        <span style={{ flex: i < 0 ? 12 : i }}>Interim</span>
        {i >= 0 && <span style={{ flex: 12 - i }}>Year-End</span>}
      </div>
    </figure>
  )
}

export function Chip({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <span
      className={cx(
        'flex flex-col justify-center gap-0.5 min-w-22 py-2 px-3 rounded-lg border',
        strong ? 'bg-brand-50 border-brand-600' : 'bg-gray-50 border-line',
      )}
    >
      <span className="text-12 leading-[18px] text-gray-700">{label}</span>
      <span className="text-14 leading-[20px] font-semibold text-ink">{value}</span>
    </span>
  )
}

export function SampleFormula({ ctx, risk, frequency }: { ctx: KkeCtx; risk: ReactNode; frequency: string }) {
  const { d, e: i } = ctx
  const a = samplePlan(d, i)
  const o = a.rencana - a.n
  return (
    <div className="flex flex-col gap-4 font-sans">
      <div className="flex items-stretch flex-wrap gap-2">
        <Chip label="Frekuensi" value={frequency} />
        <span aria-hidden className="self-center text-16 leading-[24px] text-gray-700">×</span>
        <Chip label="Risiko" value={risk} />
        <span aria-hidden className="self-center text-16 leading-[24px] text-gray-700">=</span>
        <Chip label="Tabel SOP" value={a.n} />
        <span aria-hidden className="self-center text-16 leading-[24px] text-gray-700">{o < 0 ? '−' : '+'}</span>
        <Chip label="Penyesuaian" value={Math.abs(o)} />
        <span aria-hidden className="self-center text-16 leading-[24px] text-gray-700">=</span>
        <Chip label="Rencana sampel" value={a.rencana} strong />
      </div>
    </div>
  )
}

export function Homogeneity({ ctx }: { ctx: KkeCtx }) {
  const { e: t, edit, f } = ctx
  const i = HOMOGENEITY_ITEMS.map((_, n) => f.v(`homog${n}`, String((t as unknown as Record<string, unknown>)[`homog${n}`] ?? '')))
  const a = i.filter((e) => e === 'Ya').length
  const o = i.filter(Boolean).length
  return (
    <div className="flex flex-col gap-2 font-sans">
      <div className="flex items-center gap-2">
        <span className="text-14 leading-[20px] font-semibold text-ink">Homogenitas populasi</span>
        <StatusPill
          label={o ? `${a} dari ${HOMOGENEITY_ITEMS.length} Ya` : 'Belum dinilai'}
          tone={o ? a === HOMOGENEITY_ITEMS.length ? 'green' : 'amber' : 'grey'}
          size="sm"
        />
      </div>
      <ol className="list-none m-0 p-0 border border-line rounded-xl">
        {HOMOGENEITY_ITEMS.map((e, t) => (
          <li key={e} className="flex items-center gap-3 py-2 px-3 border-t first:border-t-0 border-t-line">
            <span
              className="shrink-0 grid place-items-center w-5 h-5 rounded-full bg-canvas text-12 leading-[18px] font-semibold text-gray-700"
            >
              {t + 1}
            </span>
            <span className="flex-1 min-w-0 text-14 leading-[20px] text-ink">{e}</span>
            <span className="shrink-0 w-32 flex justify-end">
              {edit
                ? f.sel(`homog${t}`, `Homogenitas ${t + 1}`, ['Ya', 'Tidak'])
                : (
                  <StatusPill
                    label={i[t] || 'Belum'}
                    tone={i[t] === 'Ya' ? 'green' : i[t] === 'Tidak' ? 'red' : 'grey'}
                    size="sm"
                  />
                )}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-3 py-2 px-3 border border-line rounded-xl">
        <span className="flex-1 min-w-0 text-14 leading-[20px] text-ink">Konfirmasi homogenitas dari pemilik proses (SR 500)</span>
        <span className="shrink-0 w-32 flex justify-end">
          {edit
            ? f.sel('homogKonfirmasi', 'Konfirmasi pemilik proses', ['Ya', 'Tidak'])
            : <StatusPill label={String(f.v('homogKonfirmasi') || 'Belum')} tone={f.v('homogKonfirmasi') === 'Ya' ? 'green' : 'grey'} size="sm" />}
        </span>
      </div>
    </div>
  )
}

export function Collapsible({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Disclosure className="border border-line rounded-xl">
      {({ isExpanded }) => (
        <>
          <AriaButton
            slot="trigger"
            className={({ isHovered, isFocusVisible }) => cx(
              'flex items-center gap-2 w-full min-h-11 py-0 px-3 border-0 rounded-xl font-sans text-left cursor-pointer outline-none',
              isHovered ? 'bg-gray-50' : 'bg-transparent',
              isFocusVisible && 'shadow-[inset_0_0_0_2px_var(--color-brand-600)]',
            )}
          >
            <span
              className={cx(
                'inline-flex text-gray-700 transition-[transform] duration-150',
                isExpanded ? '[transform:rotate(0)]' : '[transform:rotate(-90deg)]',
              )}
            >
              <Icon name="chev" size={14} />
            </span>
            <span className="text-14 leading-[20px] font-semibold text-ink">{title}</span>
            {hint && <span className="ml-auto text-12 leading-[18px] text-gray-700">{hint}</span>}
          </AriaButton>
          <DisclosurePanel><div className="pt-0 px-3 pb-3">{children}</div></DisclosurePanel>
        </>
      )}
    </Disclosure>
  )
}

export function PopulationPanel({ ctx, population = [], adjust = [] }: { ctx: KkeCtx; population?: Field[]; adjust?: Field[] }) {
  const { d: r, e: i, edit, f } = ctx
  const s = (key: string) => edit || !!String(f.v(key) ?? '').trim()
  const c = f.v('sumberPopulasi')
  const l = f.v('teknikSampling')
  const u = [
    ...population,
    ...(s('sumberPopulasi') ? [{ label: 'Sumber Populasi', value: f.sel('sumberPopulasi', 'Sumber Populasi', POPULATION_SOURCES) }] : []),
    ...(s('kelengkapan')
      ? [
        {
          label: `Kelengkapan dan Akurasi Populasi${needsValidation(c) ? ' (wajib)' : ''}`,
          value: f.sel('kelengkapan', 'Kelengkapan dan Akurasi Populasi', ['Sudah divalidasi', 'Belum divalidasi']),
        },
      ]
      : []),
  ]
  const d = [
    { label: 'Pelaksana Pemilihan Sampel', value: f.sel('pemilihSampel', 'Pelaksana Pemilihan Sampel', testerOptions(r, i)) },
    { label: 'Teknik Sampling', value: f.sel('teknikSampling', 'Teknik Sampling', SAMPLING_TECHNIQUES) },
    ...(l === 'Pemilihan Sistematik'
      ? [{ label: 'Interval Sampling', value: f.txt('interval', 'Interval Sampling', { type: 'number' }) }]
      : []),
    ...(l === 'Lainnya'
      ? [{ label: 'Teknik Sampling Lainnya', value: f.txt('teknikLain', 'Teknik Sampling Lainnya') }]
      : []),
    ...(s('kriteriaSampel')
      ? [
        {
          label: 'Kriteria Pemilihan Sampel',
          full: true,
          value: f.txt('kriteriaSampel', 'Kriteria Pemilihan Sampel', { rows: 2 }),
        },
      ]
      : []),
    ...(s('kondisiUji')
      ? [{ label: 'Kondisi Pengujian', full: true, value: f.txt('kondisiUji', 'Kondisi Pengujian', { rows: 2 }) }]
      : []),
  ]
  return (
    <>
      {u.length > 0 && <><SubHeading>Populasi</SubHeading><FieldGrid fields={u} /></>}
      {needsValidation(c) && f.v('kelengkapan') !== 'Sudah divalidasi' && (
        <Callout tone="warn">
          Populasi bukan dari report sistem: kelengkapan dan akurasinya wajib divalidasi sebelum sampel dipilih (SOP Modul 4).
        </Callout>
      )}
      <SubHeading>Pemilihan sampel</SubHeading>
      <FieldGrid fields={d} />
      {adjust.length > 0 && <><SubHeading>Penyesuaian sampel</SubHeading><FieldGrid fields={adjust} /></>}
      <Homogeneity ctx={ctx} />
    </>
  )
}

export function SampleCountPanel({ ctx }: { ctx: KkeCtx }) {
  const { d: t, e: n, c: r, f } = ctx
  const a = samplePlan(t, n)
  const o = riskLevelOf(r, n)
  const s = frequencyRow(r.frequency)
  const c = s?.sop === 'Ad Hoc/Berdasarkan kejadian' || s?.notInSop
  const l = coverageWarnings(r.frequency, (n.samples ?? []).map((e) => e.tanggal ?? '').filter(Boolean))
  const u = (e: SampleTableRow, t: number) => {
    const n = e.n?.[t]
    return n === undefined
      ? t === 0 ? <MutedText>{e.rule}</MutedText> : ''
      : e.sop === a.row && RISK_LEVELS[t] === o ? <StatusPill label={String(n)} tone="blue" size="sm" /> : n
  }
  const d = [
    ...(hasRiskLevel(r)
      ? []
      : [
        {
          label: 'Tingkat Risiko Pengendalian',
          value: (
            <>
              {f.sel('risikoKontrol', 'Tingkat Risiko Pengendalian', RISK_LEVELS, 'Rendah')}
              {' '}
              <MutedText>belum dinilai di master data kontrol</MutedText>
            </>
          ),
        },
      ]),
    ...(c
      ? [
        {
          label: 'Pendekatan',
          value: f.sel('metodeUkuran', 'Pendekatan jumlah sampel', ['Interpolasi', 'Konservatif'], 'Interpolasi'),
        },
      ]
      : []),
  ]
  return (
    <>
      {d.length > 0 && <FieldGrid fields={d} />}
      <SampleFormula ctx={ctx} frequency={r.frequency ?? '-'} risk={<>{o}{hasRiskLevel(r) && <MutedText>{' '}master data</MutedText>}</>} />
      {c && <p className="m-0 font-sans text-14 leading-[20px] text-ink">{a.working}</p>}
      {a.question && (
        <Callout tone="warn">{a.question}{' '}<Gap ids="M4-17" note="Semesteran: BRI to decide the sample." /></Callout>
      )}
      {l.map((e) => <Callout key={e} tone="warn">{e}</Callout>)}
      <Collapsible title="Tabel penentuan jumlah sampel" hint={`SOP Modul 4, ${SAMPLE_TABLE.length} frekuensi`}>
        <DataTable
          label="Tabel penentuan jumlah sampel SOP Modul 4"
          rowKey={(e) => e.sop}
          rows={SAMPLE_TABLE}
          columns={[
            {
              id: 'f',
              header: 'Frekuensi (master data / SOP)',
              cell: (e) => (
                <>{e.sop}{' '}{e.sop === r.frequency && <StatusPill label="Kontrol ini" tone="blue" size="sm" />}</>
              ),
            },
            { id: 'brd', header: 'Label BRD', cell: (e) => e.brd ?? <MutedText>tidak ada</MutedText> },
            {
              id: 'pop',
              header: 'Asumsi populasi',
              align: 'end',
              cell: (e) => e.pop ? e.pop > 250 ? '> 250' : e.pop : '-',
            },
            ...RISK_LEVELS.map((e, t) => ({ id: e, header: e, align: 'end' as const, cell: (row: SampleTableRow) => u(row, t) })),
          ]}
        />
      </Collapsible>
    </>
  )
}

export function UploadedPopulation({ ctx, blocked }: { ctx: KkeCtx; blocked?: string }) {
  const { e: n, c: r, edit } = ctx
  const [a, o] = useState<'up' | 'sel' | null>(null)
  const [pick, setPick] = useState<Key[]>([])
  const [dlg, setDlg] = useState<{ sel?: string[]; rm?: string[] } | null>(null)
  const s = n.populasiRows ?? []
  const c = new Set((n.samples ?? []).map((e) => e.ref))
  const l = n.kind
  const u = (
    <DataTable
      label="Populasi yang diunggah"
      rowKey={(e) => e.ref}
      rows={s}
      empty={`No population uploaded yet. Use Upload Sampel ${l}.`}
      searchText={(e) => `${e.ref} ${e.tanggal} ${e.uraian}`}
      searchLabel="Search reference, date or description"
      pageSize={100}
      noun={['row', 'rows']}
      selection={edit
        ? { selected: pick, onChange: setPick, disabledReason: (e) => c.has(e.ref) ? 'Already a sample' : undefined }
        : undefined}
      bulk={(keys) => (
        <>
          <Button size="sm" variant="secondary" onPress={() => setDlg({ sel: keys.map(String) })}>Set as sample</Button>
          <Button size="sm" variant="danger" icon={<Icon name="trash" size={16} />} onPress={() => setDlg({ rm: keys.map(String) })}>
            Remove rows
          </Button>
        </>
      )}
      rowActions={edit
        ? (e) => [
          { id: 'sel', label: 'Set as sample', disabledReason: c.has(e.ref) ? 'Already a sample' : undefined, onAction: () => setDlg({ sel: [e.ref] }) },
          { id: 'rm', label: 'Remove row', danger: true, disabledReason: c.has(e.ref) ? 'Already a sample' : undefined, onAction: () => setDlg({ rm: [e.ref] }) },
        ]
        : undefined}
      columns={[
        { id: 'ref', header: 'Data Sampel', nowrap: true, isRowHeader: true, sortValue: (e) => e.ref, cell: (e) => e.ref },
        { id: 'tgl', header: 'Tanggal', nowrap: true, sortValue: (e) => e.tanggal, cell: (e) => e.tanggal },
        { id: 'ur', header: 'Uraian', cell: (e) => e.uraian },
        ...(l === 'ToE'
          ? [
            {
              id: 'per',
              header: 'Periode',
              nowrap: true,
              cell: (e: KkePopulasiRow) => periodOf(e.tanggal) === 'int' ? 'Interim' : 'Year-End',
            },
          ]
          : []),
        {
          id: 'pick',
          header: 'Sampel',
          cell: (e) => c.has(e.ref) ? <StatusPill label="Terpilih" tone="blue" size="sm" /> : '',
        },
      ]}
    />
  )
  return (
    <>
      {edit && (
        <span className="inline-flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="upload" size={16} />}
            onPress={() => blocked ? fail(blocked) : o('up')}
          >
            Upload Sampel {l}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onPress={() => s.length
              ? o('sel')
              : fail(`Upload Sampel ${l} first: there is no population to select from.`)}
          >
            Select Data Sampel
          </Button>
        </span>
      )}
      <PopulationTimeline ctx={ctx} />
      {s.length > 0
        ? (
          <Collapsible title="Daftar populasi" hint={`${s.length} baris, ${s.filter((e) => c.has(e.ref)).length} terpilih`}>
            {u}
          </Collapsible>
        )
        : u}
      {a === 'up' && <UploadPopulationDialog e={n} c={r} onClose={() => o(null)} />}
      {a === 'sel' && <SelectSampleDialog ctx={ctx} onClose={() => o(null)} />}
      {dlg?.sel && (
        <SelectSampleDialog
          ctx={ctx}
          initial={dlg.sel}
          onClose={() => {
            setDlg(null)
            setPick([])
          }}
        />
      )}
      {dlg?.rm && (
        <RemovePopulationRowsDialog
          e={n}
          ids={dlg.rm}
          onClose={(done) => {
            setDlg(null)
            if (done) setPick([])
          }}
        />
      )}
    </>
  )
}

function RemovePopulationRowsDialog({ e, ids, onClose }: { e: Kke; ids: string[]; onClose: (done?: boolean) => void }) {
  const sampled = new Set((e.samples ?? []).map((x) => x.ref))
  const rows = (e.populasiRows ?? []).filter((x) => ids.includes(x.ref) && !sampled.has(x.ref))
  const skipped = ids.filter((x) => sampled.has(x))
  const remove = () => {
    const gone = new Set(rows.map((x) => x.ref))
    updateKke(e.id, (kke, data) => {
      kke.populasiRows = (kke.populasiRows ?? []).filter((x) => !gone.has(x.ref))
      kke.populasi = kke.populasiRows.length
      pushHistory(data, kke, `Hapus baris populasi ${kke.kind}`, `${gone.size} baris: ${[...gone].slice(0, 10).join(', ')}${gone.size > 10 ? ', ...' : ''}`)
    })
    toast({ tone: 'ok', message: `${rows.length} row${rows.length === 1 ? '' : 's'} removed from the population.` })
    onClose(true)
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Remove rows"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button variant="danger" isDisabled={!rows.length} onPress={remove}>
            Remove {rows.length} row{rows.length === 1 ? '' : 's'}
          </Button>
        </>
      )}
    >
      {skipped.length > 0 && (
        <Callout tone="warn">Skipped, already selected as sample: {skipped.join(', ')}. Remove the sample first.</Callout>
      )}
      <DataTable
        label="Baris yang dihapus"
        rowKey={(x) => x.ref}
        rows={rows}
        pageSize={10}
        noun={['row', 'rows']}
        columns={[
          { id: 'ref', header: 'Data Sampel', nowrap: true, isRowHeader: true, cell: (x) => x.ref },
          { id: 'tgl', header: 'Tanggal', nowrap: true, cell: (x) => x.tanggal },
          { id: 'ur', header: 'Uraian', cell: (x) => x.uraian },
        ]}
      />
    </Dialog>
  )
}

export function UploadPopulationDialog({ e, c, onClose }: { e: Kke; c: Ctl; onClose: () => void }) {
  const [r, i] = useState(`Populasi_${e.ctl}_2027.xlsx`)
  const [a, o] = useState(String(defaultPopulationSize(e, c)))
  const [parsed, setParsed] = useState<ParsedPopulation | null>(null)
  const [reading, setReading] = useState(false)
  const picked = (e.samples ?? []).length
  const pick = async (files: File[]) => {
    const file = files[0]
    setParsed(null)
    if (!file) return
    i(file.name)
    if (file.name.toLowerCase().endsWith('.pdf')) return
    const bad = populationFileError(file)
    if (bad) return setParsed({ rows: [], errors: [bad] })
    setReading(true)
    try {
      setParsed(await parsePopulationFile(file))
    } catch {
      setParsed({ rows: [], errors: ['The file could not be read. Check that it is a valid .xlsx or .csv.'] })
    } finally {
      setReading(false)
    }
  }
  const s = (close: () => void) => {
    if (reading) return
    if (parsed?.errors.length) return fail('Fix the errors in the file first, then choose it again.')
    const real = !!parsed
    if (!real) {
      const err = uploadError(r, 1)
      if (err) return fail(err)
    }
    const rows = parsed?.rows ?? generatePopulation(c, +a || 1)
    updateKke(e.id, (e, t) => {
      e.populasiRows = rows
      e.populasi = rows.length
      if (picked) e.samples = []
      e.docs = [...(e.docs ?? []).filter((e) => e !== r), r]
      pushHistory(t, e, `Upload Sampel ${e.kind}`, `${r}: ${rows.length} baris populasi${picked ? `, ${picked} sampel terpilih dihapus` : ''}`)
    })
    toast({
      tone: 'ok',
      title: 'Population uploaded',
      message: real ? `${rows.length} rows read from ${r}.` : `${rows.length} rows from ${r} (simulated file, illustrative rows).`,
    })
    close()
  }
  return (
    <Dialog
      isOpen
      wide={!!parsed?.rows.length}
      onOpenChange={(e) => !e && onClose()}
      title={`Upload Sampel ${e.kind}`}
      footer={(e) => (
        <>
          <Button variant="secondary" onPress={e}>Cancel</Button>
          <Button isDisabled={reading || !!parsed?.errors.length} onPress={() => s(e)}>
            {picked ? 'Replace population' : 'Upload'}
          </Button>
        </>
      )}
    >
      <FileField label="File populasi" accept={['.xlsx', '.csv', '.pdf']} onFiles={pick} />
      <span className="flex flex-wrap items-center gap-2 text-12 leading-[18px] text-gray-700">
        Columns: Data Sampel, Tanggal, Uraian, Nilai (optional). First sheet only.
        <Button size="sm" variant="ghost" icon={<Icon name="download" size={16} />} onPress={() => downloadPopulationTemplate(e.ctl)}>
          Download template
        </Button>
      </span>
      {reading && <Callout>Reading {r}…</Callout>}
      {parsed?.errors.length ? (
        <Callout tone="error">
          {parsed.errors.slice(0, 5).map((x) => <div key={x}>{x}</div>)}
          {parsed.errors.length > 5 && <div>And {parsed.errors.length - 5} more.</div>}
        </Callout>
      ) : null}
      {parsed && !parsed.errors.length && (
        <>
          <Callout tone="ok">{parsed.rows.length} rows read from {r}. First 5:</Callout>
          <DataTable
            label="Preview"
            rowKey={(x) => x.ref}
            rows={parsed.rows.slice(0, 5)}
            columns={[
              { id: 'ref', header: 'Data Sampel', nowrap: true, isRowHeader: true, cell: (x) => x.ref },
              { id: 'tgl', header: 'Tanggal', nowrap: true, cell: (x) => formatDate(x.tanggal) },
              { id: 'ur', header: 'Uraian', cell: (x) => x.uraian },
              { id: 'nil', header: 'Nilai', align: 'end', cell: (x) => (x.nilai == null ? '-' : x.nilai.toLocaleString('id-ID')) },
            ]}
          />
        </>
      )}
      {!parsed && !reading && (
        <>
          <TextField label="Nama file" size="md" value={r} onChange={i} />
          <TextField label="Jumlah baris populasi (simulasi, maks. 60)" type="number" size="md" value={a} onChange={o} />
        </>
      )}
      {picked > 0 && (
        <Callout tone="warn">
          {picked} selected sample{picked === 1 ? '' : 's'} will be cleared. Select them again from the new population.
        </Callout>
      )}
    </Dialog>
  )
}

export function SelectSampleDialog({ ctx, onClose, initial }: { ctx: KkeCtx; onClose: () => void; initial?: string[] }) {
  const { d: n, e: r, c: i } = ctx
  const a = r.populasiRows ?? []
  const o = new Set((r.samples ?? []).map((e) => e.ref))
  const s = a.filter((e) => !o.has(e.ref))
  const [c, l] = useState<string[]>(() => (initial ?? []).filter((x) => s.some((y) => y.ref === x)))
  const u = (r.lokasi ?? []).map((e) => e.divisi).filter((e, t, n) => n.indexOf(e) === t)
  const [d, f] = useState(u[0] ?? '')
  const p = r.rem ? 2 : Math.max(1, r.skenario?.length ?? 0)
  const m = r.kind === 'ToE' && !(r.samples ?? []).some((e) => e.scope === 'ye')
  const h = r.kind === 'ToD'
    ? Math.max(0, p - (r.samples ?? []).filter((e) => e.scope === 'tod').length)
    : Math.max(+!!m, samplePlan(n, r).rencana - (r.samples ?? []).length)
  const g = m && h === 1 ? s.filter((e) => periodOf(e.tanggal) === 'ye') : s
  const _ = () => l(pickSamples(g, h, String(r.teknikSampling ?? ''), r.interval || undefined).map((e) => e.ref))
  const v = (close: () => void) => {
    if (!c.length) return fail('Pick at least one row.')
    if (r.kind === 'ToD' && c.length > h)
      return fail(
        `A ToD takes ${p} sample${p === 1 ? '' : 's'} (BRD: always 1; automated: 1 per scenario; remediation: 1 to 2).`,
      )
    if (r.kind === 'ToE' && u.length && !d) return fail('Pick the location the samples come from.')
    const t = a.filter((e) => c.includes(e.ref)).map((e) => ({
      ref: e.ref,
      scope: r.kind === 'ToD' ? 'tod' : periodOf(e.tanggal),
      tanggal: e.tanggal,
      uraian: e.uraian,
      lokasi: (r.kind === 'ToE' && d || undefined) as string,
      marks: {},
    }))
    updateKke(r.id, (e, n) => {
      e.samples = [...e.samples ?? [], ...t]
      pushHistory(n, e, 'Select Data Sampel', t.map((e) => e.ref).join(', '))
    })
    toast({ tone: 'ok', message: `${t.length} sample${t.length === 1 ? '' : 's'} added.` })
    close()
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(e) => !e && onClose()}
      title="Select Data Sampel"
      footer={(e) => (
        <>
          <Button variant="secondary" onPress={e}>Cancel</Button>
          <Button onPress={() => v(e)}>Add {c.length || ''} sampel</Button>
        </>
      )}
    >
      <p className="m-0 font-sans text-14 leading-[20px] text-ink">
        {r.kind === 'ToD' ? `ToD: ${p} sampel.` : `Rencana ${samplePlan(n, r).rencana} sampel, ${h} lagi.`} Teknik: {String(
          r.teknikSampling || 'belum dipilih',
        )}{r.teknikSampling === 'Pemilihan Sistematik' ? `, interval ${String(r.interval ?? '-')}` : ''}.
      </p>
      {r.kind === 'ToE' && u.length > 0 && (
        <Select
          label="Lokasi/Divisi pengambilan sampel"
          size="md"
          items={u.map((e) => ({ id: e, label: e }))}
          value={d || null}
          onChange={(e) => f(e == null ? '' : String(e))}
        />
      )}
      <span><Button size="sm" variant="secondary" onPress={_} isDisabled={!h}>Pilih otomatis ({h})</Button></span>
      <DataTable
        label="Pilih data sampel"
        rowKey={(e) => e.ref}
        rows={s}
        empty="Every row is already a sample."
        columns={[
          pickColumn((e: KkePopulasiRow) => e.ref, c, l),
          { id: 'ref', header: 'Data Sampel', nowrap: true, isRowHeader: true, cell: (e) => e.ref },
          { id: 'tgl', header: 'Tanggal', nowrap: true, cell: (e) => e.tanggal },
          { id: 'ur', header: 'Uraian', cell: (e) => e.uraian },
        ]}
      />
      {i.frequency && <MutedText>Frekuensi {i.frequency}.</MutedText>}
    </Dialog>
  )
}

export function SampleTable({ ctx, scope, lokasi, apps }: { ctx: KkeCtx; scope: string; lokasi?: string; apps: string[] }) {
  const { e: i, c: a, edit } = ctx
  const s = attributesOf(i, a)
  const c = (i.samples ?? []).filter((e) => e.scope === scope && (lokasi === undefined || (e.lokasi ?? '') === lokasi))
  const setMark = (ref: string, attr: string, mark: string) => updateKke(i.id, (kke) => {
    kke.samples = (kke.samples ?? []).map((x) => x.ref === ref && x.scope === scope
      ? { ...x, marks: { ...x.marks, [attr]: mark } }
      : x)
  })
  const setApp = (ref: string, app: string) => updateKke(i.id, (kke) => {
    kke.samples = (kke.samples ?? []).map((x) => x.ref === ref && x.scope === scope ? { ...x, app } : x)
  })
  const [pick, setPick] = useState<Key[]>([])
  const remove = (refs: string[]) => {
    updateKke(i.id, (kke, data) => {
      kke.samples = (kke.samples ?? []).filter((x) => !refs.includes(x.ref) || x.scope !== scope)
      pushHistory(data, kke, 'Hapus sampel', refs.join(', '))
    })
    setPick([])
  }
  const markCell = (sample: KkeSample, attr: string) => {
    const mark = sample.marks[attr] ?? ''
    const ev = sample.bukti?.[attr]
    const view = mark
      ? <StatusPill label={mark === 'Ya' ? 'Sesuai' : 'Tidak sesuai'} tone={mark === 'Ya' ? 'green' : 'red'} size="sm" />
      : '-'
    return (
      <span className="inline-flex items-center gap-1">
        <EditSelect
          edit={edit}
          label={`${attr} ${sample.ref}`}
          value={mark}
          options={[['Ya', 'Sesuai'], ['Tidak', 'Tidak sesuai']]}
          onChange={(next) => setMark(sample.ref, attr, next)}
          view={view}
        />
        {evidenceMissing(sample, attr) ? (
          <span title="Alasan atau bukti belum lengkap" className="inline-flex text-amber-600">
            <Icon name="alert" size={14} />
          </span>
        ) : (
          (ev?.alasan || ev?.docs?.length) && (
            <span title={`${ev?.docs?.length ?? 0} bukti`} className="inline-flex text-gray-600">
              <Icon name="file" size={14} />
            </span>
          )
        )}
      </span>
    )
  }
  return (
    <>
      <ul className="m-0 pl-5 font-sans text-12 leading-[18px] text-gray-700">
        {s.map((e, t) => <li key={e.id}><b>A{t + 1}</b>{' '}{e.desc}</li>)}
      </ul>
      <DataTable
        label={`Data sampel ${scope}${lokasi ? ` ${lokasi}` : ''}`}
        rowKey={(e) => `${e.scope}|${e.ref}`}
        rows={c}
        empty="No sample yet. Use Select Data Sampel."
        searchText={(e) => `${e.ref} ${e.tanggal ?? ''} ${e.uraian ?? ''}`}
        searchLabel="Search sample"
        pageSize={25}
        noun={['sample', 'samples']}
        selection={edit ? { selected: pick, onChange: setPick } : undefined}
        bulk={(keys) => (
          <Button
            size="sm"
            variant="danger"
            icon={<Icon name="trash" size={16} />}
            onPress={() => remove(keys.map((k) => String(k).split('|').slice(1).join('|')))}
          >
            Remove samples
          </Button>
        )}
        rowActions={edit ? (e) => [{ id: 'rm', label: 'Remove sample', danger: true, onAction: () => remove([e.ref]) }] : undefined}
        columns={[
          {
            id: 'ref',
            header: 'Data Sampel',
            nowrap: true,
            isRowHeader: true,
            sortValue: (e) => e.ref,
            cell: (e) => (
              <span title={e.uraian}>
                <DocLink href={sampleHref(i, e)}>{e.ref}</DocLink>
              </span>
            ),
          },
          { id: 'tgl', header: 'Tanggal', nowrap: true, sortValue: (e) => e.tanggal ?? '', cell: (e) => e.tanggal ?? '-' },
          {
            id: 'app',
            header: 'Aplikasi',
            cell: (e) => (
              <EditSelect
                edit={edit}
                label={`Aplikasi ${e.ref}`}
                value={e.app ?? ''}
                options={apps}
                onChange={(app) => setApp(e.ref, app)}
              />
            ),
          },
          ...s.map((e, t) => ({ id: e.id, header: `A${t + 1}`, cell: (sample: KkeSample) => markCell(sample, e.id) })),
          {
            id: 'exc',
            header: 'Pengecualian',
            cell: (e) => hasException(e)
              ? <StatusPill label="Ya" tone="red" size="sm" />
              : Object.keys(e.marks).length ? 'Tidak' : '-',
          },
        ]}
      />
    </>
  )
}

export function LocationResults({ ctx }: { ctx: KkeCtx }) {
  const { d, e: n, c } = ctx
  const i = locationResults(n.lokasi ?? [], n.samples ?? [], attributesOf(n, c).map((e) => e.id))
  const a = samplePlan(d, n).rencana
  const o = (n.lokasi ?? []).reduce((e, t) => e + (+t.sampel || 0), 0)
  const s = (label: string) => <StatusPill label={label} size="sm" />
  return (
    <>
      {(n.lokasi ?? []).length > 0 && o < a && (
        <Callout tone="error">Total sampel per lokasi ({o}) lebih kecil dari rencana jumlah sampel ToE ({a}).</Callout>
      )}
      <DataTable
        label="Hasil per lokasi"
        rowKey={(e) => `${e.divisi}|${e.rencana}|${i.indexOf(e)}`}
        rows={i}
        empty="No location registered yet."
        columns={[
          { id: 'l', header: 'Lokasi/Divisi', isRowHeader: true, cell: (e) => e.divisi },
          { id: 'p', header: 'Rencana', align: 'end', cell: (e) => e.rencana },
          {
            id: 'i',
            header: 'Interim (diuji / bermasalah)',
            cell: (e) => <>{`${e.int.diuji} / ${e.int.bermasalah}`}{' '}{s(e.int.hasil)}</>,
          },
          {
            id: 'y',
            header: 'Year-End (diuji / bermasalah)',
            cell: (e) => <>{`${e.ye.diuji} / ${e.ye.bermasalah}`}{' '}{s(e.ye.hasil)}</>,
          },
          { id: 'h', header: 'Kesimpulan lokasi', cell: (e) => s(e.hasil) },
        ]}
      />
      {i.length > 0 && (
        <p className="m-0 font-sans text-14 leading-[20px] text-ink">
          Roll-up lokasi:{' '}
          <StatusPill label={rollUp(i.map((e) => e.hasil))} size="sm" />
          {' '}· total rencana per lokasi{' '}
          {o}
          {' '}dari{' '}
          {a}
        </p>
      )}
    </>
  )
}

interface Allocation {
  app: string
  jenis: string
  populasi: number
  i: number
}

export function AllocationPanel({ ctx, apps }: { ctx: KkeCtx; apps: string[] }) {
  const { d: n, e: r, edit } = ctx
  const a = r.alokasi ?? []
  const o = samplePlan(n, r).rencana
  const s = prorate(o, a)
  const [c, l] = useState('')
  const [u, d] = useState('')
  const [f, p] = useState('')
  const m = () => {
    if (!c || !u || !(+f > 0)) return fail('Aplikasi, Jenis and Populasi are required.')
    updateKke(r.id, (e) => {
      e.alokasi = [...e.alokasi ?? [], { app: c, jenis: u, populasi: +f }]
    })
    p('')
  }
  return (
    <>
      <DataTable
        label="Alokasi sampel ITGC"
        rowKey={(e) => String(e.i)}
        rows={a.map((e, t) => ({ ...e, i: t }))}
        empty="No allocation row yet."
        columns={[
          { id: 'a', header: 'Aplikasi', isRowHeader: true, cell: (e) => e.app },
          { id: 'j', header: 'Jenis perubahan / pengguna', cell: (e) => e.jenis },
          { id: 'p', header: 'Populasi', align: 'end', cell: (e) => e.populasi },
          { id: 's', header: 'Sampel (prorata)', align: 'end' as const, cell: (e: Allocation) => s[e.i] },
          ...(edit
            ? [
              {
                id: 'rm',
                header: 'Aksi',
                cell: (e: Allocation) => (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Hapus alokasi ${e.app}`}
                    icon={<Icon name="trash" size={16} />}
                    onPress={() => updateKke(r.id, (t) => void (t.alokasi = (t.alokasi ?? []).filter((_, n) => n !== e.i)))}
                  />
                ),
              },
            ]
            : []),
        ]}
      />
      <p className="m-0 font-sans text-14 leading-[20px] text-ink">
        Total sampel {s.reduce((e, t) => e + t, 0)} dari rencana {o}, prorata terhadap populasi {a.reduce((e, t) => e +
          t.populasi, 0)}.
      </p>
      {edit && (
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label="Aplikasi"
            size="md"
            items={apps.map((e) => ({ id: e, label: e }))}
            value={c || null}
            onChange={(e) => l(e == null ? '' : String(e))}
          />
          <Select
            label="Jenis"
            size="md"
            items={ALLOCATION_TYPES.map((e) => ({ id: e, label: e }))}
            value={u || null}
            onChange={(e) => d(e == null ? '' : String(e))}
          />
          <TextField label="Populasi" type="number" size="md" value={f} onChange={p} />
          <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={m}>Add</Button>
        </div>
      )}
    </>
  )
}

export function LiniPanel({ ctx, mapaId }: { ctx: KkeCtx; mapaId: string }) {
  const { d, e: n, f } = ctx
  const info = kesiapan(d, mapaId, n.ctl)
  const l = liniDataOf(d, mapaId, n.ctl)
  const disagree = n.kind === 'ToD' ? liniDisagreement(d, mapaId, n.ctl, n.hasil) : undefined
  const noToe = n.kind === 'ToD' && n.status === 'Approved' ? toeBlockReason(n) : undefined
  const early = samplesBeforeEffective(d, n)
  const a = (ya?: string, hasil?: string) => (ya ? <StatusPill label={ya === 'Ya' ? `Ya, ${hasil || '-'}` : ya} size="sm" /> : <MutedText>Belum ada</MutedText>)
  return (
    <>
      <FieldGrid
        fields={[
          { label: 'Klasifikasi kontrol', value: l?.klasifikasi || <MutedText>Belum ada</MutedText> },
          { label: 'CSA Lini 1', value: a(l?.csa, l?.csaHasil) },
          { label: 'Test of One Lini 2', value: a(l?.too, l?.tooHasil) },
          { label: 'TOD Lini 2', value: a(l?.tod, l?.todHasil) },
          { label: 'Gap / remediasi', value: l && l.gap !== 'Tidak ada' ? `${l.gap}, ${l.remediasi || '-'}` : 'Tidak ada gap' },
          { label: 'Tanggal efektif', value: l?.tanggalEfektif ? formatDate(l.tanggalEfektif) : '-' },
          { label: 'Kesiapan uji', value: <KesiapanBadge info={info} ctl={n.ctl} /> },
          ...(n.kind === 'ToD'
            ? [
              {
                label: 'Reperform prosedur dan sampel Lini 2',
                value: f.sel('reperformLini2', 'Reperform sampel Lini 2', YES_NO),
              },
            ]
            : []),
          ...(disagree || n.notulen
            ? [
              { label: 'Notulen Kesepakatan', full: true, value: f.txt('notulen', 'Notulen Kesepakatan', { rows: 2 }) },
            ]
            : []),
        ]}
      />
      {isBlocked(info) && n.status !== 'Approved' && (
        <Callout tone="warn">
          {explanationText(n.ctl, info)} Submit diblokir sampai kesiapan berubah.
        </Callout>
      )}
      {noToe && <Callout tone="warn">ToE tidak dilakukan untuk {n.ctl}: {noToe}</Callout>}
      {disagree && (
        <Callout tone={String(n.notulen ?? '').trim() ? 'warn' : 'error'}>
          Hasil ToD Lini 3 ({n.hasil}) berbeda dari {disagree.test} Lini 2 ({disagree.hasil}).
          {String(n.notulen ?? '').trim() ? '' : ' Isi Notulen Kesepakatan sebelum submit.'}
        </Callout>
      )}
      {early.refs.length > 0 && (
        <Callout tone="warn">
          Sampel {early.refs.join(', ')} diambil sebelum tanggal efektif kontrol ({formatDate(early.efektif)}). Sampel itu tidak mewakili kontrol yang berlaku.
        </Callout>
      )}
      <MutedText>
        Dicatat ATA di Data Lini 1 & 2 MAPA{l?.verifiedBy ? `, diverifikasi KTA ${l.verifiedAt}` : ', belum diverifikasi KTA'}.
      </MutedText>
    </>
  )
}

export function DesignChecks({ ctx }: { ctx: KkeCtx }) {
  const { c, f } = ctx
  const r = /IPE/.test(c.nature ?? '')
  const i = typeChecklists(c, f.v('ipeType'), { spesialis: f.v('spesialis'), pihakKetiga: f.v('pihakKetiga') })
  return (
      <>
        <SubHeading>Evaluasi rancangan menurut tipe pengendalian</SubHeading>
        <FieldGrid
          fields={[
            ...(r ? [{ label: 'Tipe laporan IPE', value: f.sel('ipeType', 'Tipe laporan IPE', IPE_TYPES, 'Laporan standar') }] : []),
            { label: 'Menggunakan pekerjaan spesialis', value: f.sel('spesialis', 'Menggunakan pekerjaan spesialis', YES_NO, 'Tidak') },
            { label: 'Dijalankan pihak ketiga', value: f.sel('pihakKetiga', 'Dijalankan pihak ketiga', YES_NO, 'Tidak') },
          ]}
        />
        {i.map((e) => (
          <div key={e.title} className="flex flex-col gap-2">
            <span className="font-sans text-12 leading-[18px] font-semibold text-gray-700">{e.title}</span>
            <FieldGrid
              fields={e.items.map((e) => ({
                label: e.label,
                value: f.sel(`ck|${e.id}`, e.label, ['Ya', 'Tidak', 'N/A']),
              }))}
            />
          </div>
        ))}
      </>
  )
}

export function ScenarioPanel({ ctx }: { ctx: KkeCtx }) {
  const { e: t, edit } = ctx
  const [r, i] = useState('')
  if (!isAutomated(ctx.c)) return null
  const a = t.skenario ?? []
  return (
    <>
      <SubHeading>Skenario pengendalian otomatis (1 sampel per skenario)</SubHeading>
      <DataTable
        label="Skenario pengendalian otomatis"
        rowKey={(e) => String(e.i)}
        rows={a.map((e, t) => ({ ...e, i: t }))}
        empty="No scenario yet. The ToD takes one sample for each scenario."
        columns={[
          { id: 'n', header: 'No', nowrap: true, cell: (e) => e.i + 1 },
          { id: 'd', header: 'Skenario', isRowHeader: true, cell: (e) => e.desc },
          {
            id: 'h',
            header: 'Hasil',
            cell: (e) => (
              <EditSelect
                edit={edit}
                label={`Hasil skenario ${e.i + 1}`}
                value={e.hasil ?? ''}
                options={['Efektif', 'Tidak Efektif']}
                onChange={(n) => updateKke(t.id, (t) => void (t.skenario = (t.skenario ?? []).map((t, r) => r === e.i
                  ? { ...t, hasil: n }
                  : t)))}
                view={e.hasil ? <StatusPill label={e.hasil} size="sm" /> : '-'}
              />
            ),
          },
        ]}
      />
      {edit && (
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="Skenario baru" size="md" value={r} onChange={i} />
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="plus" size={16} />}
            onPress={() => {
              if (!r.trim()) return fail('Describe the scenario.')
              updateKke(t.id, (e) => void (e.skenario = [...e.skenario ?? [], { desc: r.trim(), hasil: '' }]))
              i('')
            }}
          >
            Add
          </Button>
        </div>
      )}
    </>
  )
}

export function TestOfOnePanel({ ctx }: { ctx: KkeCtx }) {
  const { f } = ctx
  if (!isAutomated(ctx.c)) return null
  const n = f.v('testOfOne') === 'Ya'
  const r = n && f.v('tooItgc') === 'Ya' && f.v('tooChange') === 'Ya'
  return (
    <>
      <FieldGrid
        fields={[
          { label: 'Andalkan hasil ToD (test of one)', value: f.sel('testOfOne', 'Andalkan hasil ToD', YES_NO, 'Tidak') },
          ...(n
            ? [
              {
                label: 'ITGC/EUC aplikasi efektif sampai akhir periode',
                value: f.sel('tooItgc', 'ITGC efektif sampai akhir periode', YES_NO),
              },
              {
                label: 'Tidak ada perubahan atas pengendalian otomatis',
                value: f.sel('tooChange', 'Tidak ada perubahan pengendalian', YES_NO),
              },
            ]
            : []),
        ]}
      />
      {n && !r && (
        <Callout tone="warn">
          Test of one berlaku hanya bila kedua syarat Ya; selain itu uji sampel seperti biasa.
        </Callout>
      )}
      {r && <Callout tone="ok">ToE bersandar pada ToD: kesimpulan Efektif tanpa sampel tambahan.</Callout>}
    </>
  )
}

export function RcmComparison({ ctx, mapaId }: { ctx: KkeCtx; mapaId?: string }) {
  const { e: n, c: r, f, edit } = ctx
  const o = f.v('wtFrekuensi')
  const s = f.v('keyControl')
  const c = r.key === 'Key Control' || r.key === 'Ya' ? 'Ya' : r.key ? 'Tidak' : ''
  const l = !!o && o !== r.frequency || !!s && !!c && s !== c
  const u = () => {
    updateKke(n.id, (e, t) => {
      e.usulAdendum = nowStamp()
      pushHistory(t, e, 'Usul Adendum MAPA', String(e.perbedaanRcm ?? ''))
    })
    toast({
      tone: 'info',
      title: 'Addendum proposed',
      message: `The KTA sees the proposal on ${mapaId ?? 'the MAPA'} (simulated).`,
    })
  }
  return (
    <>
      <SubHeading>Perbandingan dengan RCM</SubHeading>
      <FieldGrid
        fields={[
          { label: 'Frekuensi menurut RCM', value: r.frequency ?? '-' },
          {
            label: 'Frekuensi hasil walkthrough',
            value: f.sel('wtFrekuensi', 'Frekuensi hasil walkthrough', ctx.d.lov.frequency ?? [], r.frequency),
          },
          { label: 'Key control menurut RCM', value: c === 'Ya' ? 'Key Control' : c ? 'Non-Key Control' : '-' },
          {
            label: 'Hasil Key Control? (walkthrough)',
            value: s === 'Ya' ? 'Key Control' : s === 'Tidak' ? 'Non-Key Control' : '-',
          },
          ...(l || n.perbedaanRcm
            ? [
              {
                label: 'Perbedaan dengan RCM',
                full: true,
                value: f.txt('perbedaanRcm', 'Perbedaan dengan RCM', { rows: 2 }),
              },
            ]
            : []),
        ]}
      />
      {l && (
        <Callout tone="warn">
          Hasil walkthrough berbeda dari RCM. Kontrol baru atau berubah tetap diuji ToD; risiko signifikan di luar ruang lingkup memicu MAPA Perubahan.{' '}{mapaId && (
            <DocLink href={`/icofr/mapa/${mapaId}`}>Buka MAPA</DocLink>
          )}
        </Callout>
      )}
      {l && edit && <span><Button size="sm" variant="secondary" onPress={u}>Usulkan Adendum MAPA</Button></span>}
      {!!n.usulAdendum && <MutedText>Adendum diusulkan {String(n.usulAdendum)}.</MutedText>}
    </>
  )
}

export function FollowUpPanel({ ctx, apps }: { ctx: KkeCtx; apps: string[] }) {
  const { d: n, e: r, c: i, f: a, edit } = ctx
  if (r.hasil !== 'Tidak Efektif') return null
  const s = i.level === 'ITGC' || i.scope === 'ITGC'
  const c = i.scope === 'ITAC' || s
  const l = n.controls.filter((e) => e.id !== i.id).map((e): [string, string] => [e.id, `${e.id}: ${e.name}`])
  const u = n.controls.filter((e) => e.id !== i.id && /Otomatis|ITDM/.test(String(e.nature ?? '')))
  const d = a.v('socAda') === 'Ya'
  const f = [
    { label: 'Pengendalian kompensasi', value: a.sel('kompensasi', 'Pengendalian kompensasi', l) },
    {
      label: 'Evaluasi pengendalian kompensasi',
      full: true,
      value: a.txt('kompensasiEval', 'Evaluasi pengendalian kompensasi', { rows: 2 }),
    },
    {
      label: 'Kontrol dijalankan pihak ketiga (laporan SOC 1 Type 2)',
      value: a.sel('socAda', 'Laporan SOC 1 Type 2', YES_NO, 'Tidak'),
    },
    ...(d
      ? [
        { label: 'Periode laporan SOC', value: a.txt('socPeriode', 'Periode laporan SOC') },
        {
          label: 'Opini auditor jasa',
          value: a.sel('socOpini', 'Opini auditor jasa', ['Wajar tanpa modifikasian', 'Dengan modifikasian']),
        },
        { label: 'Complementary user entity controls diuji', full: true, value: a.txt('socCuec', 'CUEC', { rows: 2 }) },
      ]
      : []),
  ]
  return (
    <>
      <SubHeading>Tindak lanjut hasil Tidak Efektif</SubHeading>
      <FieldGrid fields={f} />
      {s && (
        <PickOrList
          edit={edit}
          label="Dampak ITGC: kontrol ITAC/ITDM yang bergantung"
          items={u.map((e) => ({ id: e.id, label: `${e.id}: ${e.name}` }))}
          value={r.itgcDampak ?? []}
          onChange={(e) => updateKke(r.id, (t) => void (t.itgcDampak = e))}
        />
      )}
      {r.kind === 'ToE' && c && (
        <PickOrList
          edit={edit}
          label="Aplikasi terdampak (wajib untuk ToE ITAC/ITGC tidak efektif)"
          items={apps.map((e) => ({ id: e, label: e }))}
          value={r.appTerdampak ?? []}
          onChange={(e) => updateKke(r.id, (t) => void (t.appTerdampak = e))}
        />
      )}
    </>
  )
}

export function PickOrList({
  edit,
  label,
  items,
  value,
  onChange,
}: {
  edit: boolean
  label: string
  items: Array<{ id: string; label: string }>
  value: string[]
  onChange: (value: string[]) => void
}) {
  return edit
    ? <CheckList label={label} items={items} value={value} onChange={onChange} empty="Nothing to pick." />
    : <p className="m-0 font-sans text-14 leading-[20px] text-ink"><b>{label}:</b>{' '}{value.join(', ') || '-'}</p>
}

export function DcpPanel({ ctx }: { ctx: KkeCtx }) {
  const { e: t, c: n, edit } = ctx
  const i = t.dcp
  if (!i) return null
  const a = attributesOf(t, n)
  const o = (attr: string, laporan: string, value: string) => updateKke(t.id, (kke) => {
    kke.dcp = { ...kke.dcp!, cells: { ...kke.dcp!.cells, [`${attr}|${laporan}`]: value } }
  })
  const s = (at: number, field: 'checklist' | 'subsertifikasi', value: string) => updateKke(t.id, (kke) => {
    kke.dcp = { ...kke.dcp!, kontributor: kke.dcp!.kontributor.map((k, idx) => idx === at ? { ...k, [field]: value } : k) }
  })
  const c = (mark?: string) => mark
    ? <StatusPill label={mark === 'Ya' ? 'Sesuai' : 'Tidak sesuai'} tone={mark === 'Ya' ? 'green' : 'red'} size="sm" />
    : '-'
  return (
    <>
      <SubHeading>Populasi: laporan yang diuji</SubHeading>
      <DataTable
        label="Laporan DCP"
        rowKey={(e) => e.id}
        rows={i.laporan}
        columns={[
          { id: 'id', header: 'Kode', nowrap: true, cell: (e) => e.id },
          { id: 'n', header: 'Laporan', isRowHeader: true, cell: (e) => e.nama },
          { id: 'pjd', header: 'PJD (penanggung jawab)', cell: (e) => e.pjd },
        ]}
      />
      <SubHeading>Atribut kontrol per laporan</SubHeading>
      <DataTable
        label="Atribut kontrol per laporan"
        rowKey={(e) => e.id}
        rows={a}
        empty="No control attribute yet."
        columns={[
          { id: 'a', header: 'Atribut', isRowHeader: true, cell: (e) => e.desc },
          ...i.laporan.map((e) => ({
            id: e.id,
            header: e.id,
            cell: (t: Attribute) => (
              <EditSelect
                edit={edit}
                label={`${t.id} ${e.id}`}
                value={i.cells[`${t.id}|${e.id}`] ?? ''}
                options={[['Ya', 'Sesuai'], ['Tidak', 'Tidak sesuai']]}
                onChange={(n) => o(t.id, e.id, n)}
                view={c(i.cells[`${t.id}|${e.id}`])}
              />
            ),
          })),
        ]}
      />
      <SubHeading>Kontributor Data</SubHeading>
      <DataTable
        label="Kontributor data"
        rowKey={(e) => e.unit}
        rows={i.kontributor.map((e, t) => ({ ...e, i: t }))}
        columns={[
          { id: 'u', header: 'Unit kontributor', isRowHeader: true, cell: (e) => e.unit },
          {
            id: 'c',
            header: 'Checklist pengungkapan',
            cell: (e) => (
              <EditSelect
                edit={edit}
                label={`Checklist ${e.unit}`}
                value={e.checklist}
                options={YES_NO}
                onChange={(t) => s(e.i, 'checklist', t)}
              />
            ),
          },
          {
            id: 's',
            header: 'Sub-sertifikasi',
            cell: (e) => (
              <EditSelect
                edit={edit}
                label={`Sub-sertifikasi ${e.unit}`}
                value={e.subsertifikasi}
                options={YES_NO}
                onChange={(t) => s(e.i, 'subsertifikasi', t)}
              />
            ),
          },
        ]}
      />
      {i.kontributor.some((e) => e.subsertifikasi !== 'Ya') && (
        <Callout tone="warn">Sub-sertifikasi kontributor data belum lengkap.</Callout>
      )}
    </>
  )
}

type RemField = 'status' | 'bukti' | 'kesimpulan'

export function RemediationPanel({ ctx }: { ctx: KkeCtx }) {
  const { d, e: n, edit } = ctx
  const i = n.rem
  if (!i) return null
  const a = d.kkpt.find((e) => e.id === i.kkpt)
  const o = (field: RemField, value: string) => updateKke(n.id, (kke) => {
    kke.rem = { ...kke.rem!, [field]: value }
  })
  const s = (field: RemField, label: string, options: string[]) => (
    <EditSelect
      edit={edit}
      label={label}
      value={i[field] ?? ''}
      options={options}
      onChange={(value) => o(field, value)}
      view={i[field] ? <StatusPill label={i[field]} size="sm" /> : '-'}
    />
  )
  return (
    <>
      <FieldGrid
        fields={[
          {
            label: 'Temuan yang diremediasi',
            value: a ? <DocLink href={`/icofr/kkpt/${a.id}`}>{`${a.nomor}: ${a.name}`}</DocLink> : i.kkpt ?? '-',
          },
          { label: 'Status remediasi (manajemen)', value: a?.remediasi ?? '-' },
          { label: 'Observasi yang disepakati', full: true, value: i.observasi || '-' },
          { label: 'Rekomendasi yang disepakati', full: true, value: i.rekomendasi || '-' },
          { label: 'Status Remediasi', value: s('status', 'Status Remediasi', REMEDIATION_STATUS) },
          {
            label: 'Bukti Remediasi',
            value: edit
              ? (
                <span className="flex flex-wrap items-end gap-3">
                  <TextField
                    label="Bukti Remediasi"
                    labelHidden
                    size="md"
                    value={i.bukti ?? ''}
                    onChange={(e) => o('bukti', e)}
                  />
                  <Button size="sm" variant="secondary" icon={<Icon name="upload" size={16} />} onPress={simulated}>
                    Upload
                  </Button>
                </span>
              )
              : i.bukti || '-',
          },
          {
            label: 'Kesimpulan Hasil Pengujian Remediasi',
            full: true,
            value: s('kesimpulan', 'Kesimpulan Hasil Pengujian Remediasi', REMEDIATION_CONCLUSIONS),
          },
        ]}
      />
      {i.status && i.status !== 'Completed' && (
        <Callout tone="warn">
          SKAI menguji remediasi kontrol kunci yang berstatus Completed dengan Test of One Lini 2.
        </Callout>
      )}
      {i.kesimpulan === 'Remediated' && (
        <Callout tone="ok">Remediated: setelah ToD disetujui, ToE dijalankan atas periode setelah remediasi.</Callout>
      )}
    </>
  )
}

export function PreparationPanel({ ctx }: { ctx: KkeCtx }) {
  const { d, e: n } = ctx
  const role = currentRole(d)
  const i = n.reviewDesain
  const a = (jenis: string) => (n.nodin ?? []).find((t) => t.jenis === jenis)
  const o = () => {
    if (role !== 'KTA') return fail('The KTA reviews the test design. Switch role in the top bar.')
    updateKke(n.id, (e, t) => {
      e.reviewDesain = { by: currentUser(t).name, at: nowStamp() }
      pushHistory(t, e, 'Reviu desain pengujian ToE', 'Disetujui KTA sebelum permintaan populasi')
    })
    toast({ tone: 'ok', message: 'Test design reviewed.' })
  }
  const s = (jenis: string) => {
    if (!i) return fail('The KTA reviews the test design before the population is requested.')
    if (!isAtaRole(role) && role !== 'KTA') return fail('The audit team sends the request letter.')
    updateKke(n.id, (t, n) => {
      const r = `B.${(t.nodin ?? []).length + 31}-HOA/ICF/${t.id}`
      t.nodin = [...t.nodin ?? [], { jenis, nomor: r, at: nowStamp() }]
      pushHistory(n, t, jenis, r)
    })
    toast({ tone: 'ok', title: jenis, message: 'Generated and sent to the auditee through DiO (simulated).' })
  }
  return (
    <>
      <FieldGrid
        fields={[
          {
            label: 'Reviu desain pengujian oleh KTA',
            value: i
              ? <Meta icon="check" tone="ok">Disetujui {i.by}, {i.at}</Meta>
              : (
                <span className="flex flex-wrap items-end gap-3">
                  <StatusPill label="Belum direviu" tone="grey" size="sm" />
                  <Button size="sm" variant="secondary" onPress={o}>Setujui desain pengujian</Button>
                </span>
              ),
          },
          ...NODIN_TYPES.map((e) => ({
            label: e,
            value: a(e)
              ? <Meta icon="file">{a(e)!.nomor} ({a(e)!.at})</Meta>
              : (
                <Button size="sm" variant="secondary" icon={<Icon name="send" size={16} />} onPress={() => s(e)}>
                  Generate {e.replace('Nota Dinas ', '')}
                </Button>
              ),
          })),
        ]}
      />
    </>
  )
}

export function ReviewPanel({ ctx }: { ctx: KkeCtx }) {
  const { d: t, e: n } = ctx
  const role = currentRole(t)
  const i = n.catatanReviu ?? []
  const [a, o] = useState(REVIEW_SECTIONS[0])
  const [s, c] = useState('')
  const l = (e: string, t: string, i: string) => {
    if (t === 'penguji' && !isAtaRole(role)) return fail('The tester (ATA) sets this column.')
    if (t !== 'penguji' && !isReviewerRole(role)) return fail('The reviewer (KTA or MA) sets this column.')
    updateKke(n.id, (kke) => {
      kke.reviu = { ...kke.reviu ?? {}, [e]: { ...kke.reviu?.[e] ?? {}, [t]: i } }
    })
  }
  const u = () => {
    if (!isReviewerRole(role)) return fail('Review notes come from the KTA or MA.')
    if (!s.trim()) return fail('Write the note.')
    updateKke(n.id, (e, t) => {
      e.catatanReviu = [
        ...e.catatanReviu ?? [],
        {
          id: `RN-${(e.catatanReviu ?? []).length + 1}`,
          seg: a,
          by: currentUser(t).name,
          at: nowStamp(),
          text: s.trim(),
          status: FOLLOW_UP_STATUS[0],
        },
      ]
      pushHistory(t, e, `Catatan reviu ${a}`, s.trim())
    })
    c('')
  }
  const d = (e: string, t: string) => {
    if (!isAtaRole(role) && !isReviewerRole(role)) return fail('Switch to the audit team.')
    updateKke(n.id, (kke) => {
      kke.catatanReviu = (kke.catatanReviu ?? []).map((x) => x.id === e ? { ...x, status: t } : x)
    })
  }
  const f = (e: string, t: string, r: string[]) => (
    <Select
      label={`${t} ${e}`}
      labelHidden
      size="md"
      placeholder="-"
      items={r.map((e) => ({ id: e, label: e }))}
      value={n.reviu?.[e]?.[t] ?? null}
      onChange={(n) => l(e, t, n == null ? '' : String(n))}
    />
  )
  return (
    <>
      <DataTable
        label="Status reviu per bagian"
        rowKey={(e) => e.sec}
        rows={REVIEW_SECTIONS.map((e) => ({ sec: e }))}
        columns={[
          { id: 's', header: 'Bagian', isRowHeader: true, cell: (e) => e.sec },
          { id: 'p', header: 'Status Pengerjaan Tim Penguji', cell: (e) => f(e.sec, 'penguji', TESTER_STATUS) },
          { id: 'r', header: 'Review', cell: (e) => f(e.sec, 'reviu', REVIEW_STATUS) },
          { id: 't', header: 'Status Tindak Lanjut', cell: (e) => followUpLabel(i.filter((t) => t.seg === e.sec)) },
          { id: 'f', header: 'Status Final', cell: (e) => f(e.sec, 'final', FINAL_STATUS) },
        ]}
      />
      <MutedText>Tim penguji: ATA or the consultant (KONS) where the role exists. Reviewer: KTA or MA.</MutedText>
      <SubHeading>Catatan reviu</SubHeading>
      <DataTable
        label="Catatan reviu"
        rowKey={(e) => e.id}
        rows={i}
        empty="No review note yet."
        columns={[
          { id: 'id', header: 'No', nowrap: true, cell: (e) => e.id },
          { id: 'seg', header: 'Bagian', cell: (e) => e.seg },
          { id: 'txt', header: 'Catatan', isRowHeader: true, cell: (e) => e.text },
          { id: 'by', header: 'Reviewer', cell: (e) => `${e.by}, ${e.at}` },
          {
            id: 'st',
            header: 'Status tindak lanjut',
            cell: (e) => (
              <Select
                label={`Status ${e.id}`}
                labelHidden
                size="md"
                items={FOLLOW_UP_STATUS.map((e) => ({ id: e, label: e }))}
                value={e.status}
                onChange={(t) => t != null && d(e.id, String(t))}
              />
            ),
          },
        ]}
      />
      {isReviewerRole(role) && (
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label="Bagian"
            size="md"
            items={REVIEW_SECTIONS.map((e) => ({ id: e, label: e }))}
            value={a}
            onChange={(e) => e != null && o(String(e))}
          />
          <TextField label="Catatan reviu baru" size="md" value={s} onChange={c} />
          <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={u}>Add note</Button>
        </div>
      )}
    </>
  )
}

