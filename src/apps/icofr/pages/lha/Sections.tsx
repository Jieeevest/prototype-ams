import { useState, type ReactNode } from 'react'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { Callout } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TabPanel, Tabs } from '../../../../components/ui/Tabs'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { cx } from '../../../../lib/cx'
import { formatDate, rupiah } from '../../../../lib/format'
import { pushHistory } from '../../../../lib/workflow'
import { store, type Data } from '../../data'
import type { Ap, Kkpe, Kkpt, Lha } from '../../data/types'
import { controlLineage, isKeyControl, names } from '../../lookups'
import { kkpeLevel } from '../../ptd'
import { monitoringLabel, monitoringOf } from '../../rpm'
import { temaLabel } from '../../tema'
import {
  CAUSE_GROUPS,
  RAO_COLUMNS,
  actionPlansOf,
  attachments,
  findingsOf,
  groupByUnit,
  kkpasOf,
  kkpesOfMapa,
  raoRating,
  scoreFrom,
  sopRating,
  systemGroup,
  testedControls,
  wpRating,
  type Rating,
} from './model'

const score = (value?: number | null) => (value == null ? '-' : value.toFixed(2))

const SUB_HEADING = 'mt-3 mx-0 mb-0 font-sans text-14 leading-[20px] font-semibold text-ink'

export function RatingPill({ cls }: { cls: Rating | null }) {
  return cls ? (
    <StatusPill
      label={`${cls.rating} · ${cls.label}`}
      tone={cls.rating >= 4 ? 'red' : cls.rating === 3 ? 'amber' : 'green'}
      size="sm"
    />
  ) : (
    <>-</>
  )
}

export function LevelPill({ kkpe }: { kkpe: Kkpe }) {
  const level = kkpeLevel(kkpe)
  return level ? <StatusPill label={level} size="sm" /> : <>-</>
}

export function SubHeading({ children }: { children: string }) {
  return <h3 className={SUB_HEADING}>{children}</h3>
}

export function RatingSection({ d, l, edit }: { d: Data; l: Lha; edit: boolean }) {
  const tested = testedControls(d, l.mapa)
  const kkpes = d.kkpe.filter((k) => d.ptd.some((p) => p.id === k.ptd && p.mapa === l.mapa))
  const levelOf = (kkptId: string) => {
    const kkpe = kkpes.find((k) => k.kkpts.includes(kkptId))
    return kkpe ? (kkpeLevel(kkpe) ?? undefined) : undefined
  }
  const lini2Of = (kkptId: string) => {
    const reks = d.rekomendasi.filter((r) => r.kkpt === kkptId).map((r) => r.id)
    return d.ap.find((a) => reks.includes(a.rek) && a.status !== 'Canceled')?.lini2?.status
  }
  const sop = groupByUnit(tested).map(([unit, rows]) => ({
    unit,
    ...sopRating(
      rows.map((r) => ({
        ctl: r.ctl,
        tod: scoreFrom(r.tod, r.kkpts.find((k) => k.tipeDefisiensi === 'OD')),
        toe: scoreFrom(r.toe, r.kkpts.find((k) => k.tipeDefisiensi === 'OE')),
        risk: r.risk,
      })),
    ),
  }))
  const wp = groupByUnit(tested).map(([unit, rows]) => ({
    unit,
    ...wpRating(
      rows.map((r) => {
        const kkpt = r.kkpts[0]
        return {
          ctl: r.ctl,
          tod: r.tod,
          toe: r.toe,
          failed: kkpt?.kemungkinan?.bermasalah ?? 0,
          sampled: kkpt?.kemungkinan?.sampel ?? 0,
          level: kkpt ? levelOf(kkpt.id) : undefined,
          lini2: kkpt ? lini2Of(kkpt.id) : undefined,
        }
      }),
    ),
  }))
  return (
    <div className="flex flex-col gap-3">
      <span className="flex items-center flex-wrap gap-2">
        <Gap
          ids="WP-14"
          note="Open BRI decision: the SOP Lampiran 4 formula governs here; the 2025 working-paper method is offered as the second tab. BRI to confirm which one the LHA uses."
        />
        <MutedText>
          Rated per auditee unit (control owner). PAT weights are not used: the SOP fixes the ratios at 70% effectiveness and 30% inherent risk.
        </MutedText>
      </span>
      <Tabs
        label="Rating method"
        variant="segmented"
        defaultSelectedKey="sop"
        items={[
          { id: 'sop', label: 'SOP Lampiran 4' },
          { id: 'wp', label: 'Kertas kerja 2025' },
          { id: 'rao', label: 'Regional Office (RAO)' },
        ]}
      >
        <TabPanel id="sop">
          {sop.map((u) => (
            <div key={u.unit} className="flex flex-col gap-2 pt-3">
              <span className="flex items-center flex-wrap gap-2">
                <b>{u.unit}</b> <MutedText>Skor akhir (k) {score(u.k)}</MutedText> <RatingPill cls={u.cls} />
              </span>
              <DataTable
                label={`Rating ${u.unit}`}
                rowKey={(r) => r.ctl}
                rows={u.rows}
                empty="No tested control yet."
                columns={[
                  {
                    id: 'a',
                    header: 'a · Kontrol (risiko)',
                    cell: (r) => (
                      <>
                        {r.ctl}
                        <div>
                          <MutedText>{r.risk}</MutedText>
                        </div>
                      </>
                    ),
                  },
                  { id: 'b', header: 'b · Skor TOD', align: 'end', cell: (r) => score(r.b) },
                  { id: 'c', header: 'c · Skor TOE', align: 'end', cell: (r) => score(r.c) },
                  { id: 'd', header: 'd · Agregasi', align: 'end', cell: (r) => score(r.d) },
                  { id: 'e', header: 'e · Efektivitas', cell: (r) => r.e.label },
                  { id: 'f', header: 'f · Bobot', align: 'end', cell: (r) => r.f },
                  { id: 'h', header: 'h · Bobot risiko', align: 'end', cell: (r) => r.h },
                  { id: 'j', header: 'j · Skor akhir', align: 'end', cell: (r) => score(r.j) },
                ]}
              />
            </div>
          ))}
          <MutedText>
            j = d × (f × 70% + h × 30%); k = Σj ÷ Σ(f × 70% + h × 30%). Classes: 0.00-1.00 Sangat Efektif, 1.01-1.80 Efektif, 1.81-3.24 Cukup Efektif, 3.25-4.00 Kurang Efektif, 4.01-5.00 Tidak Efektif. Likelihood and impact come from the Matriks Defisiensi (0 when the test was effective).
          </MutedText>
        </TabPanel>
        <TabPanel id="wp">
          {wp.map((u) => (
            <div key={u.unit} className="flex flex-col gap-2 pt-3">
              <span className="flex items-center flex-wrap gap-2">
                <b>{u.unit}</b> <MutedText>Skor rata-rata {score(u.score)}</MutedText> <RatingPill cls={u.cls} />
              </span>
              <DataTable
                label={`Rating kertas kerja ${u.unit}`}
                rowKey={(r) => r.ctl}
                rows={u.rows}
                empty="No tested control yet."
                columns={[
                  { id: 'c', header: 'Kontrol', cell: (r) => r.ctl },
                  { id: 'r', header: 'ToD / ToE', cell: (r) => `${r.tod ?? '-'} / ${r.toe ?? '-'}` },
                  { id: 't', header: 'Skor pengujian', align: 'end', cell: (r) => score(r.testing) },
                  { id: 'k', header: 'Kuantdef / Remediasi', cell: (r) => `${r.level ?? '-'} / ${r.lini2 ?? '-'}` },
                  { id: 'm', header: '0.7 K + 0.3 R', align: 'end', cell: (r) => score(r.combined) },
                  { id: 'f', header: 'Skor final', align: 'end', cell: (r) => score(r.final) },
                ]}
              />
            </div>
          ))}
          <MutedText>
            Working-paper method: impact fixed by result (ToD 5 or 3, ToE 3 or 2), likelihood by the failed share, ToE × 0.5; Kuantdef CD 3, SD 4, MW 5; Remediasi from the Lini 2 status (Completed 0, Done 2, On Progress 3, Not Started 4); final is the larger.
          </MutedText>
        </TabPanel>
        <TabPanel id="rao">
          <RaoRating l={l} edit={edit} />
        </TabPanel>
      </Tabs>
    </div>
  )
}

function RaoRating({ l, edit }: { l: Lha; edit: boolean }) {
  const [unit, setUnit] = useState('')
  const rao = l.rao ?? []
  const save = (next: NonNullable<Lha['rao']>, added?: string) =>
    store.update((d) => {
      const rec = d.lha.find((x) => x.id === l.id)
      if (rec) {
        rec.rao = next
        if (added) pushHistory(d, rec, 'Rating RAO ditambah', added)
      }
    })
  const setCount = (row: number, col: number, value: string) =>
    save(
      rao.map((r, i) =>
        i === row ? { ...r, counts: r.counts.map((c, j) => (j === col ? Math.max(0, Number(value) || 0) : c)) } : r,
      ),
    )
  return (
    <div className="flex flex-col gap-3">
      <DataTable
        label="Rating Regional Office"
        rowKey={(r) => r.unit}
        rows={rao.map((r, i) => ({ ...r, i, res: raoRating(r.counts) }))}
        empty="No Regional Office rated in this LHA."
        columns={[
          { id: 'u', header: 'Regional Office', cell: (r) => r.unit },
          ...RAO_COLUMNS.map((name, col) => ({
            id: name,
            header: name,
            align: 'end' as const,
            cell: (r: { i: number; counts: number[] }) =>
              edit ? (
                <TextField
                  label={`${name} ${r.i}`}
                  labelHidden
                  size="md"
                  type="number"
                  value={String(r.counts[col] ?? 0)}
                  onChange={(v) => setCount(r.i, col, v)}
                />
              ) : (
                (r.counts[col] ?? 0)
              ),
          })),
          { id: 't', header: 'Jumlah kondisi', align: 'end', cell: (r) => r.res.total },
          { id: 'k', header: 'Rating', cell: (r) => <RatingPill cls={r.res.cls} /> },
        ]}
      />
      {edit && (
        <span className="flex items-center flex-wrap gap-2">
          <TextField label="Regional Office" size="md" value={unit} onChange={setUnit} />
          <Button
            variant="secondary"
            size="sm"
            isDisabled={!unit.trim()}
            onPress={() => {
              save([...rao, { unit: unit.trim(), counts: [0, 0, 0, 0] }], unit.trim())
              setUnit('')
              toast({ tone: 'ok', message: 'Regional Office added.' })
            }}
          >
            Add
          </Button>
        </span>
      )}
      <Callout>
        Count bands (illustrative, the working paper names them without values): 0 conditions → 1, 1-2 → 2, 3-5 → 3, 6-9 → 4, 10 or more → 5.
      </Callout>
    </div>
  )
}

export function SegmentSummary({ d, l }: { d: Data; l: Lha }) {
  const mapa = d.mapa.find((m) => m.id === l.mapa)
  const kkpas = kkpasOf(d, l)
  const kkpaIds = kkpas.map((k) => k.id)
  const controls = [
    ...new Set(
      kkpas.flatMap((k) => k.controls ?? []).concat(l.tipe === 'DCP' ? [] : (mapa?.controls ?? []).map((c) => c.ctl)),
    ),
  ]
  const segmentOf = (ctl: string) => controlLineage(d, ctl).bc?.name ?? '-'
  const segments = [...new Set(controls.map(segmentOf))]
  const kkeOf = (ctl: string, kind: string) =>
    d.kke.find((k) => k.ctl === ctl && k.kind === kind && kkpaIds.includes(k.kkpa) && k.status === 'Approved')
  const findings = findingsOf(d, l)
  const count = (pred: (ctl: string) => boolean) =>
    Object.fromEntries(segments.map((s) => [s, controls.filter((c) => segmentOf(c) === s && pred(c)).length]))
  const isKey = (ctl: string) => isKeyControl(d.controls.find((c) => c.id === ctl)?.key)
  const causes = (group: string, tipe: string) =>
    Object.fromEntries(
      segments.map((s) => [
        s,
        findings
          .filter((k) => segmentOf(k.ctl) === s && k.tipeDefisiensi === tipe)
          .flatMap((k) => k.penyebab ?? [])
          .filter((p) => p.l1 === group).length,
      ]),
    )
  const plans = (group: string, tipe: string) =>
    Object.fromEntries(
      segments.map((s) => [
        s,
        findings
          .filter((k) => segmentOf(k.ctl) === s && k.tipeDefisiensi === tipe)
          .flatMap((k) => actionPlansOf(d, k.id))
          .filter((a) => systemGroup(a.kategori) === group).length,
      ]),
    )
  const rows: Array<{ id: string; label: string; group?: boolean; vals: Record<string, number> }> = [
    { id: 'g0', label: 'Informasi Umum', group: true, vals: {} },
    { id: 'n', label: 'Jumlah Pengendalian', vals: count(() => true) },
    { id: 'kc', label: 'Jumlah Pengendalian Utama', vals: count(isKey) },
    {
      id: 'kt',
      label: 'Jumlah Pengendalian Utama yang Dilakukan Pengujian',
      vals: count((c) => isKey(c) && !!(kkeOf(c, 'ToD') || kkeOf(c, 'ToE'))),
    },
    { id: 'g1', label: 'Hasil Pengujian Efektivitas atas Rancangan Pengendalian Utama', group: true, vals: {} },
    { id: 'de', label: 'Efektif', vals: count((c) => kkeOf(c, 'ToD')?.hasil === 'Efektif') },
    { id: 'dt', label: 'Tidak Efektif', vals: count((c) => kkeOf(c, 'ToD')?.hasil === 'Tidak Efektif') },
    ...CAUSE_GROUPS.map((g) => ({ id: `dc${g}`, label: `Akar penyebab · ${g}`, vals: causes(g, 'OD') })),
    ...CAUSE_GROUPS.map((g) => ({ id: `dp${g}`, label: `Rencana tindak lanjut · ${g}`, vals: plans(g, 'OD') })),
    { id: 'g2', label: 'Hasil Pengujian Efektivitas atas Operasi Pengendalian Utama', group: true, vals: {} },
    { id: 'en', label: 'Efektif – Tidak ada populasi', vals: count((c) => kkeOf(c, 'ToE')?.hasil === 'Tidak Ada Populasi') },
    { id: 'oe', label: 'Efektif', vals: count((c) => kkeOf(c, 'ToE')?.hasil === 'Efektif') },
    { id: 'ot', label: 'Tidak Efektif', vals: count((c) => kkeOf(c, 'ToE')?.hasil === 'Tidak Efektif') },
    ...CAUSE_GROUPS.map((g) => ({ id: `oc${g}`, label: `Akar penyebab · ${g}`, vals: causes(g, 'OE') })),
    ...CAUSE_GROUPS.map((g) => ({ id: `op${g}`, label: `Rencana tindak lanjut · ${g}`, vals: plans(g, 'OE') })),
  ]
  return (
    <>
      <DataTable
        label="Ringkasan eksekutif per segmen"
        rowKey={(r) => r.id}
        rows={rows}
        empty="No control in this report's scope."
        columns={[
          { id: 'l', header: 'Deskripsi', cell: (r) => (r.group ? <b>{r.label}</b> : r.label) },
          ...segments.map((s) => ({
            id: s,
            header: s,
            align: 'end' as const,
            cell: (r: (typeof rows)[number]) => (r.group ? '' : (r.vals[s] ?? 0)),
          })),
        ]}
      />
      <MutedText>
        Generated from the approved KKE and the Matriks Defisiensi of this report's KKPAs. CSA certification and Lini 2 validation results join here once those inputs exist in BRISMA.
      </MutedText>
    </>
  )
}

function CauseColumn({ group, causes, plans }: { group: string; causes: string[]; plans: string[] }) {
  const filled = causes.length + plans.length > 0
  const lines = (items: string[]) =>
    items.length ? (
      items.map((item, i) => (
        <span key={i} className="text-14 leading-[20px] text-ink">
          {item}
        </span>
      ))
    ) : (
      <span className="text-14 leading-[20px] text-gray-400">-</span>
    )
  return (
    <div
      className={cx(
        'flex flex-col gap-1 p-3 border rounded-lg',
        filled ? 'border-brand-100 bg-brand-50' : 'border-line bg-white',
      )}
    >
      <span className="flex items-center gap-2 mb-1 text-14 leading-[20px] font-semibold text-ink">
        <span aria-hidden className={cx('w-2 h-2 rounded-full', filled ? 'bg-brand-600' : 'bg-gray-400')} />
        {group}
      </span>
      <span className="mt-1 text-10 leading-[16px] font-semibold tracking-[.04em] uppercase text-gray-700">
        Akar penyebab
      </span>
      {lines(causes)}
      <span className="mt-1 text-10 leading-[16px] font-semibold tracking-[.04em] uppercase text-gray-700">
        Rekomendasi
      </span>
      {lines(plans)}
    </div>
  )
}

function FindingCard({ d, k }: { d: Data; k: Kkpt }) {
  const nm = names(d)
  const plans = actionPlansOf(d, k.id)
  const pic = d.rekomendasi.find((r) => r.kkpt === k.id)?.picOwner
  const analysed = (k.penyebab ?? []).length + plans.length > 0
  const facts: Array<[string, ReactNode]> = [
    [
      'Divisi / PIC sampel',
      <>
        {k.lokasi || '-'}
        {pic && <MutedText> · {nm.user(pic)}</MutedText>}
      </>,
    ],
    ['Sampel / Defisiensi', `${k.kemungkinan?.sampel ?? '-'} / ${k.kemungkinan?.bermasalah ?? '-'}`],
    ['Atribut terdampak', k.attrDefisien ?? '-'],
  ]
  return (
    <article className="flex flex-col gap-4 p-4 border border-line rounded-xl bg-white font-sans">
      <header className="flex items-baseline flex-wrap gap-3 text-14 leading-[20px] font-semibold">
        <DocLink href={`/icofr/kkpt/${k.id}`}>{k.id}</DocLink>
        <span className="[flex:320px] inline-flex items-baseline flex-wrap gap-2 min-w-0">
          <DocLink mono href={`/icofr/ref/ctl/${k.ctl}`}>
            {k.ctl}
          </DocLink>
          <span className="font-normal text-ink">{d.controls.find((c) => c.id === k.ctl)?.name ?? ''}</span>
        </span>
        <span className="inline-flex items-center flex-wrap gap-2 font-normal">
          {k.kategori && <StatusPill label={k.kategori} size="sm" />}
          <StatusPill label={k.status} size="sm" />
          {k.remediasi && <StatusPill label={k.remediasi} size="sm" />}
        </span>
      </header>
      <dl className="grid grid-cols-[repeat(auto-fit,_minmax(200px,_1fr))] gap-3 m-0 p-3 rounded-lg bg-gray-25">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 min-w-0">
            <dt className="text-12 leading-[18px] font-medium text-gray-700">{label}</dt>
            <dd className="m-0 text-14 leading-[20px] text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-1">
        <span className="text-12 leading-[18px] font-medium text-gray-700">Kondisi</span>
        <b className="text-14 leading-[20px] font-semibold text-ink">{k.name}</b>
        {k.kondisi && <p className="m-0 max-w-[80ch] text-14 leading-[20px] text-ink">{k.kondisi}</p>}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-12 leading-[18px] font-medium text-gray-700">
          Akar penyebab dan rekomendasi (People / Process / System)
        </span>
        {!analysed && <span className="text-14 leading-[20px] text-gray-400">Belum ada analisis akar penyebab.</span>}
        {analysed && (
          <div className="grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] gap-2 mt-1">
            {CAUSE_GROUPS.map((g) => (
              <CauseColumn
                key={g}
                group={g}
                causes={(k.penyebab ?? [])
                  .filter((p) => p.l1 === g)
                  .map((p) => `${temaLabel(p.l3 || p.l2)}${p.desc ? `: ${p.desc}` : ''}`)}
                plans={plans.filter((a) => systemGroup(a.kategori) === g).map((a) => a.name)}
              />
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-12 leading-[18px] font-medium text-gray-700">Komitmen remediasi</span>
        {plans.length ? (
          <div className="flex items-center flex-wrap gap-2">
            {plans.map((a) => (
              <span
                key={a.id}
                className="inline-flex items-baseline gap-2 py-1 px-3 border border-line rounded-full text-ink"
              >
                <span className="text-14 leading-[20px] font-semibold">{formatDate(a.deadline)}</span>
                <DocLink mono href={`/icofr/rpm/ap/${a.id}`}>
                  {a.id}
                </DocLink>
              </span>
            ))}
          </div>
        ) : (
          <span className="text-14 leading-[20px] text-gray-400">Belum ada action plan.</span>
        )}
      </div>
    </article>
  )
}

export function FindingGroups({ d, l, tipe }: { d: Data; l: Lha; tipe?: string }) {
  const findings = findingsOf(d, l, tipe)
  const groupOf = (k: Kkpt) =>
    `${controlLineage(d, k.ctl).bc?.name ?? '-'} · ${String(d.kkpa.find((x) => x.id === k.kkpa)?.periode ?? '-')}`
  const groups = [...new Set(findings.map(groupOf))]
  return groups.length ? (
    <>
      {groups.map((g) => {
        const items = findings.filter((k) => groupOf(k) === g)
        return (
          <div key={g} role="group" aria-label={`Rincian ${g}`} className="flex flex-col gap-3">
            <h3 className={SUB_HEADING}>
              {g} <span className="ml-2 text-12 leading-[18px] font-medium text-gray-700">{items.length} temuan</span>
            </h3>
            {items.map((k) => (
              <FindingCard key={k.id} d={d} k={k} />
            ))}
          </div>
        )
      })}
    </>
  ) : (
    <Callout>Tidak ada pengendalian tidak efektif pada periode laporan ini.</Callout>
  )
}

export function YearEndColumns({ d, l }: { d: Data; l: Lha }) {
  const impact = (kkpe: Kkpe, side: 'bs' | 'pl') =>
    (kkpe.fin ?? []).filter((f) => d.fsli.find((x) => x.id === f.fsli)?.[side] === 'Ya').reduce((s, f) => s + f.amount, 0)
  return (
    <DataTable
      label="Kolom Year-End dari PTD"
      rowKey={(k) => k.id}
      rows={kkpesOfMapa(d, l.mapa)}
      empty="The PTD of this MAPA has no KKPE."
      columns={[
        {
          id: 'kode',
          header: 'Kode Tema Defisiensi',
          nowrap: true,
          cell: (k) => `${k.segmen ?? '-'}-${k.id.replace(/^KKPE-/, '')}`,
        },
        {
          id: 'ctl',
          header: 'Kontrol / Observasi',
          cell: (k) => k.kkpts.map((id) => d.kkpt.find((x) => x.id === id)?.ctl ?? id).join(', '),
        },
        {
          id: 'sk',
          header: 'Rencana Ideal Skenario Kuantifikasi',
          cell: (k) => (
            <>
              {k.judul}
              <div>
                <MutedText>{k.prosedur}</MutedText>
              </div>
            </>
          ),
        },
        { id: 'bs', header: 'Dampak Balance Sheet', align: 'end', cell: (k) => rupiah(impact(k, 'bs')) },
        { id: 'pl', header: 'Dampak Profit and Loss', align: 'end', cell: (k) => rupiah(impact(k, 'pl')) },
        { id: 'br', header: 'Business risk', cell: (k) => k.businessRisk ?? '-' },
        { id: 'lv', header: 'Tingkat', cell: (k) => <LevelPill kkpe={k} /> },
      ]}
    />
  )
}

export function RemediationTable({ d, l }: { d: Data; l: Lha }) {
  const rows = findingsOf(d, l).flatMap((k) => actionPlansOf(d, k.id).map((a) => ({ a, k })))
  const conclusion = (ap: string) => (d.verif ?? []).find((v) => v.ap === ap && v.status === 'Approved')?.kesimpulan
  return (
    <DataTable
      label="Hasil remediasi"
      rowKey={(r: { a: Ap; k: Kkpt }) => r.a.id}
      rows={rows}
      empty="No action plan for this report's findings."
      columns={[
        {
          id: 'ap',
          header: 'Action Plan',
          cell: (r) => (
            <>
              <DocLink href={`/icofr/rpm/ap/${r.a.id}`}>{r.a.id}</DocLink>
              <div>
                <MutedText>{r.a.name}</MutedText>
              </div>
            </>
          ),
        },
        { id: 'k', header: 'Matriks Defisiensi', nowrap: true, cell: (r) => r.k.id },
        { id: 'st', header: 'Status remediasi', cell: (r) => <StatusPill label={r.a.remediasi} size="sm" /> },
        { id: 'sop', header: 'Hasil pemantauan', cell: (r) => monitoringLabel(monitoringOf(r.a, conclusion(r.a.id))) },
        {
          id: 'l2',
          header: 'Lini 2',
          cell: (r) => `${r.a.lini2?.status ?? 'Not Started'}${r.a.lini2?.too ? ' · TOO' : ''}`,
        },
        { id: 'tgt', header: 'Target', nowrap: true, cell: (r) => formatDate(r.a.deadline) },
      ]}
    />
  )
}

export function AttachmentTable({ d, l }: { d: Data; l: Lha }) {
  return (
    <DataTable
      label="Daftar lampiran"
      rowKey={(r) => r.no}
      rows={attachments(d, l)}
      columns={[
        { id: 'no', header: 'No', nowrap: true, cell: (r) => <b>{r.no}</b> },
        { id: 'n', header: 'Lampiran', cell: (r) => (r.href ? <DocLink href={r.href}>{r.name}</DocLink> : r.name) },
        { id: 'i', header: 'Isi dari MAPA', cell: (r) => r.isi },
      ]}
    />
  )
}

export function DanantaraList({ d, l }: { d: Data; l: Lha }) {
  const kkpes = kkpesOfMapa(d, l.mapa).filter((k) => ['SD', 'MW'].includes(kkpeLevel(k) ?? ''))
  const operating = findingsOf(d, l, 'OE')
  return (
    <>
      <span className="flex items-center flex-wrap gap-2">
        <Gap
          ids="DAN-2"
          note="Built from the Year-End LHA; the format of the Danantara submission is still to be confirmed with BRI."
        />
        <Button
          size="sm"
          variant="secondary"
          onPress={() =>
            toast({ tone: 'info', message: `${kkpes.length} SD/MW deficiencies exported for Danantara (simulated).` })
          }
        >
          Export untuk Danantara
        </Button>
      </span>
      <SubHeading>Defisiensi Signifikan dan Kelemahan Material</SubHeading>
      <DataTable
        label="SD dan MW"
        rowKey={(k) => k.id}
        rows={kkpes}
        empty="No SD or MW in this MAPA."
        columns={[
          { id: 'id', header: 'KKPE', nowrap: true, cell: (k) => <DocLink href={`/icofr/kkpe/${k.id}`}>{k.id}</DocLink> },
          { id: 'j', header: 'Skenario', cell: (k) => k.judul ?? '-' },
          { id: 'k', header: 'Matriks Defisiensi', cell: (k) => k.kkpts.join(', ') },
          { id: 'lv', header: 'Tingkat', cell: (k) => <StatusPill label={kkpeLevel(k) ?? '-'} size="sm" /> },
          {
            id: 'e',
            header: 'Eksposur',
            align: 'end',
            cell: (k) => rupiah((k.fin ?? []).reduce((s, f) => s + f.amount, 0)),
          },
        ]}
      />
      <SubHeading>Defisiensi dari pengujian efektivitas operasi (dilaporkan terpisah)</SubHeading>
      <DataTable
        label="Defisiensi operasi"
        rowKey={(k) => k.id}
        rows={operating}
        empty="No operating-effectiveness deficiency."
        columns={[
          { id: 'id', header: 'Matriks Defisiensi', nowrap: true, cell: (k) => k.id },
          { id: 'c', header: 'Kontrol', cell: (k) => k.ctl },
          { id: 'n', header: 'Kondisi', cell: (k) => k.name },
          {
            id: 'lv',
            header: 'Tingkat',
            cell: (k) => {
              const kkpe = kkpesOfMapa(d, l.mapa).find((x) => x.kkpts.includes(k.id))
              const level = kkpe && kkpeLevel(kkpe)
              return level ? <StatusPill label={level} size="sm" /> : '-'
            },
          },
        ]}
      />
    </>
  )
}

export function ToDTable({ d, l }: { d: Data; l: Lha }) {
  const kkpas = d.kkpa.filter((k) => k.mapa === l.mapa).map((k) => k.id)
  const rows = d.kke.filter((k) => k.kind === 'ToD' && k.hasil === 'Tidak Efektif' && kkpas.includes(k.kkpa))
  return (
    <DataTable
      label="KKE ToD tidak efektif"
      rowKey={(k) => k.id}
      rows={rows}
      empty="Tidak ada ToD tidak efektif."
      columns={[
        { id: 'id', header: 'KKE ToD', nowrap: true, cell: (k) => k.id },
        {
          id: 'ctl',
          header: 'Kontrol',
          cell: (k) => (
            <>
              {k.ctl}
              <div>{d.controls.find((c) => c.id === k.ctl)?.name ?? ''}</div>
            </>
          ),
        },
        { id: 'cat', header: 'Catatan', cell: (k) => k.catatan || '-' },
      ]}
    />
  )
}

export function DeficiencyTable({ d, l }: { d: Data; l: Lha }) {
  return (
    <DataTable
      label="Tingkat defisiensi"
      rowKey={(k) => k.id}
      rows={kkpesOfMapa(d, l.mapa)}
      empty="PTD untuk MAPA ini belum memiliki KKPE."
      columns={[
        { id: 'id', header: 'KKPE', nowrap: true, cell: (k) => <DocLink href={`/icofr/kkpe/${k.id}`}>{k.id}</DocLink> },
        { id: 'kkpt', header: 'Matriks Defisiensi', cell: (k) => k.kkpts.join(', ') },
        {
          id: 'fin',
          header: 'Potensi Eksposur FSLI',
          cell: (k) =>
            (k.fin ?? []).length
              ? (k.fin ?? []).map((f, i) => (
                  <div key={i}>
                    {d.fsli.find((x) => x.id === f.fsli)?.name ?? f.fsli}: {rupiah(f.amount)} ({f.dir ?? '-'})
                  </div>
                ))
              : '-',
        },
        { id: 'lv', header: 'Tingkat', cell: (k) => <LevelPill kkpe={k} /> },
      ]}
    />
  )
}
