import { useEffect, useState } from 'react'
import { Gap, ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { DataTable } from '../../../../components/ui/DataTable'
import { DateRangeField } from '../../../../components/ui/DateRangeField'
import { MutedText } from '../../../../components/ui/Detail'
import { FormField, FormGrid, LockedValue } from '../../../../components/ui/FormSection'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { formatDate } from '../../../../lib/format'
import { pushHistory } from '../../../../lib/workflow'
import { BudgetSummary } from '../../../../components/plan/Budget'
import { ManningLevels, PeriodKpis, type ManningLevel } from '../../../../components/plan/Resources'
import { DAY_MS, ScheduleGantt, dayNumber } from '../../../../components/plan/Gantt'
import { useData, type Data } from '../../data'
import type { Mapa, MapaManningInput, MapaMilestone } from '../../data/types'
import { PROTOTYPE_DATE, ktasOf, names } from '../../lookups'
import { SMALL_SECONDARY, StepDialog, masterOf, riskLevel, sampleSize, updateMapa, type OpenDialog } from './common'

const MILESTONE_COLUMNS = 'grid-cols-[minmax(120px,1fr)_minmax(260px,320px)_64px_minmax(80px,1fr)] @max-[820px]/section:grid-cols-[minmax(0,1fr)_64px]'

function MilestoneEditor({
  milestones,
  dcp,
  onChange,
}: {
  milestones: MapaMilestone[]
  dcp: boolean
  onChange: (index: number, range: { start: string; end: string }) => void
}) {
  const starts = milestones.map((x) => x.start).filter(Boolean).sort()
  const ends = milestones.map((x) => x.end).filter(Boolean).sort()
  const first = starts.length ? dayNumber(starts[0]) : 0
  const last = ends.length ? dayNumber(ends[ends.length - 1]) : 0
  const span = Math.max(1, last - first + 1)
  return (
    <div className="border border-line rounded-lg overflow-hidden font-sans">
      {starts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 py-3 px-4 bg-brand-100 text-14 leading-[20px] text-brand-800">
          <span className="font-medium">Periode MAPA</span>
          <span>
            {formatDate(starts[0])} – {formatDate(ends[ends.length - 1] ?? starts[0])}
          </span>
          <span className="text-12 leading-[18px] font-medium">{span} hari</span>
        </div>
      )}
      <div
        className={`grid ${MILESTONE_COLUMNS} gap-x-5 py-2 px-4 bg-gray-50 border-t border-t-line text-12 leading-[18px] font-medium text-gray-700 @max-[820px]/section:hidden`}
      >
        <span>Milestone</span>
        <span>Rentang tanggal</span>
        <span className="text-right">Durasi</span>
        <span>Posisi dalam periode</span>
      </div>
      {milestones.map((x, i) => {
        const dated = !!(x.start && x.end)
        const length = dated ? dayNumber(x.end) - dayNumber(x.start) + 1 : 0
        const dcpOnly = /DCP/.test(x.name)
        return (
          <div
            key={i}
            className={`grid ${MILESTONE_COLUMNS} items-center gap-x-5 gap-y-2 py-3 px-4 border-t border-t-line`}
          >
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="text-14 leading-[20px] font-medium text-ink">{x.name}</span>
              {dcpOnly && (
                <span className="text-12 leading-[18px] text-gray-700">{dcp ? 'Khusus MAPA DCP' : 'Khusus MAPA DCP, tidak wajib'}</span>
              )}
            </span>
            <span className="@max-[820px]/section:col-[1/-1] @max-[820px]/section:order-3 min-w-0">
              <DateRangeField
                label={x.name}
                labelHidden
                size="md"
                value={{ start: x.start ?? '', end: x.end ?? '' }}
                onChange={(range) => onChange(i, range)}
              />
            </span>
            <span className="text-right text-12 leading-[18px] font-medium text-gray-700 tabular-nums">
              {dated ? `${length} hari` : '-'}
            </span>
            <span
              className="relative block h-2 rounded-full bg-canvas @max-[820px]/section:hidden"
              title={dated ? `${length} hari` : undefined}
            >
              {dated && (
                <s
                  className="absolute top-0 bottom-0 rounded-full bg-brand-600"
                  style={{
                    left: `${(((dayNumber(x.start) - first) / span) * 100).toFixed(2)}%`,
                    width: `${Math.max((length / span) * 100, 1.2).toFixed(2)}%`,
                  }}
                />
              )}
            </span>
          </div>
        )
      })}
    </div>
  )
}

const MANNING_FIELDS: Array<[keyof MapaManningInput, string, string?]> = [
  ['target', 'Target Penyelesaian Proyek Audit (mandays)'],
  ['ma', 'Estimasi % kontribusi per level (Manajer Audit)'],
  ['kta', 'Estimasi % kontribusi per level (Ketua Tim Audit)'],
  ['ata', 'Estimasi % kontribusi per level (Anggota Tim Audit)'],
  ['menit', 'Estimasi waktu/sample (menit)', 'From MD Kontrol, adjustable'],
  ['perencanaan', 'Waktu Perencanaan & Pelaporan Audit (mandays)'],
]

const MANNING_DEFAULTS: MapaManningInput = { target: 60, ma: 10, kta: 25, ata: 65, menit: 60, perencanaan: 10 }

const MANNING_LABELS: Record<keyof MapaManningInput, string> = {
  target: 'Target Penyelesaian Proyek Audit',
  ma: 'Estimasi % kontribusi (Manajer Audit)',
  kta: 'Estimasi % kontribusi (Ketua Tim Audit)',
  ata: 'Estimasi % kontribusi (Anggota Tim Audit)',
  menit: 'Estimasi waktu/sample (menit)',
  perencanaan: 'Waktu Perencanaan & Pelaporan Audit',
}

const missingManningFields = (input: Record<keyof MapaManningInput, string>) =>
  (Object.keys(MANNING_LABELS) as Array<keyof MapaManningInput>)
    .filter(
      (key) =>
        input[key] === undefined ||
        input[key] === '' ||
        !Number.isFinite(+input[key]) ||
        +input[key] < 0 ||
        (key === 'target' && +input[key] == 0),
    )
    .map((key) => MANNING_LABELS[key])

const round2 = (value: number) => Math.round(value * 100) / 100

interface ManningControl {
  bp: string
  frequency: string
  risk: string
  apps: string[]
}

function manningWorksheet(project: string, bps: string[], controls: ManningControl[], input: MapaManningInput) {
  const rows = bps.map((bp) => {
    const own = controls.filter((x) => x.bp === bp)
    const freq: Record<string, number> = {}
    own.forEach((x) => (freq[x.frequency] = (freq[x.frequency] ?? 0) + 1))
    const sample = own.reduce((sum, x) => sum + sampleSize(x.frequency, x.risk), 0)
    const hours = (sample * input.menit) / 60
    return {
      bp,
      apps: new Set(own.flatMap((x) => x.apps)).size,
      freq,
      kontrol: own.length,
      sample,
      menit: input.menit,
      jam: round2(hours),
      hari: round2(hours / 8),
    }
  })
  const total = (key: 'kontrol' | 'sample' | 'menit' | 'jam' | 'hari') => round2(rows.reduce((sum, row) => sum + row[key], 0))
  const testing = total('hari')
  const mandays = round2(testing + input.perencanaan)
  const manhours = round2(mandays * 8)
  const share = (percent: number) => (input.target ? round2(((percent / 100) * manhours) / input.target) : 0)
  return {
    proyek: project,
    rows,
    kontrol: total('kontrol'),
    sample: total('sample'),
    menit: total('menit'),
    jam: total('jam'),
    hari: testing,
    mandays,
    manhours,
    usulan: { ma: share(input.ma), kta: share(input.kta), ata: share(input.ata) },
  }
}

function manningControls(d: Data, m: Mapa): ManningControl[] {
  const md = masterOf(d)
  return m.controls
    .filter((c) => c.scope === 'In Scope')
    .map((c) => {
      const ctl = md.ctl(c.ctl)
      const risk = d.risks.find((x) => x.id === ctl?.risk)
      return {
        bp: ctl?.bp ?? '-',
        frequency: ctl?.frequency ?? 'Bulanan',
        risk: riskLevel(risk?.level),
        apps: c.apps ?? md.bp(ctl?.bp ?? '')?.apps ?? [],
      }
    })
}

function manningPlan(m: Mapa) {
  const manning = m.manning
  if (!manning || manning.target == null) return null
  const target = manning.target
  const rows: ManningLevel[] = (
    [
      ['Manajer Audit', manning.ma ?? 0, m.ma ? [m.ma] : []],
      ['Ketua Tim Audit', manning.kta ?? 0, ktasOf(m)],
      ['Anggota Tim Audit', manning.ata ?? 0, m.team ?? []],
    ] as Array<[string, number, string[]]>
  ).map(([lvl, pct, who]) => ({ lvl, pct, md: Math.round((target * pct) / 100), who: who.map((id) => ({ name: id })) }))
  return { target, rows }
}

const periodOf = (m: Mapa) => {
  const starts = m.milestones.map((x) => x.start).filter(Boolean).sort()
  const ends = m.milestones.map((x) => x.end).filter(Boolean).sort()
  return { start: starts[0], end: ends[ends.length - 1] }
}

export function shiftPeriod(m: Mapa, start: string, end: string, pat?: { start?: string; end?: string }) {
  const milestones = m.milestones.map((x) => ({ ...x }))
  const first = milestones.reduce((best, x, i) => (x.start && (best < 0 || x.start < milestones[best].start) ? i : best), -1)
  const last = milestones.reduce((best, x, i) => (x.end && (best < 0 || x.end > milestones[best].end) ? i : best), -1)
  if (first >= 0) milestones[first].start = start
  if (last >= 0) milestones[last].end = end
  const errors: string[] = []
  if (!start || !end) errors.push('Start date and end date are required.')
  else if (end < start) errors.push('End date is before the start date.')
  if ((start && start !== m.start && start < PROTOTYPE_DATE) || (end && end !== m.end && end < PROTOTYPE_DATE))
    errors.push(`Backdated dates are not allowed (before ${PROTOTYPE_DATE}).`)
  if ((pat?.start && start && start < pat.start) || (pat?.end && end && end > pat.end))
    errors.push(`Outside the PAT period ${pat?.start} to ${pat?.end}.`)
  const reversed = milestones.filter((x) => x.start && x.end && x.end < x.start)
  if (reversed.length) errors.push(`End date before start date on ${reversed.map((x) => x.name).join(', ')}.`)
  const outside = milestones.filter((x) => (x.start && start && x.start < start) || (x.end && end && x.end > end))
  if (outside.length) errors.push(`Milestones outside the new period: ${outside.map((x) => x.name).join(', ')}. Adjust them in the Jadwal step first.`)
  return { milestones, errors }
}

const sumAmount = (list: Array<{ jumlah: number }>) => list.reduce((sum, x) => sum + (+x.jumlah || 0), 0)

export function MapaPeriodBar({ m }: { m: Mapa }) {
  const { start, end } = periodOf(m)
  const budget = m.budget ?? { rencana: [], realisasi: [] }
  return (
    <PeriodKpis
      days={start && end ? Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1 : 0}
      budget={sumAmount(budget.rencana)}
      spent={sumAmount(budget.realisasi)}
      mandays={manningPlan(m)?.target}
      people={[m.ma, ...ktasOf(m), ...(m.team ?? [])].filter(Boolean).length}
    />
  )
}

function scheduleErrors(
  items: MapaMilestone[],
  saved: MapaMilestone[],
  ctx: { today: string; patStart?: string; patEnd?: string; dcp: boolean },
) {
  const errors: string[] = []
  const missing = items.filter((x) => (ctx.dcp || !/DCP/.test(x.name)) && (!x.start || !x.end))
  if (missing.length) errors.push(`Dates are required for ${missing.map((x) => x.name).join(', ')}.`)
  const reversed = items.filter((x) => x.start && x.end && x.end < x.start)
  if (reversed.length) errors.push(`End date before start date on ${reversed.map((x) => x.name).join(', ')}.`)
  const backdated = items.filter((x, i) => {
    const before = saved[i] ?? { start: '', end: '' }
    return (x.start && x.start !== before.start && x.start < ctx.today) || (x.end && x.end !== before.end && x.end < ctx.today)
  })
  if (backdated.length)
    errors.push(`Backdated dates are not allowed (before ${ctx.today}): ${backdated.map((x) => x.name).join(', ')}.`)
  const outside = items.filter(
    (x) => (ctx.patStart && x.start && x.start < ctx.patStart) || (ctx.patEnd && x.end && x.end > ctx.patEnd),
  )
  if (outside.length)
    errors.push(`Outside the PAT period ${ctx.patStart} to ${ctx.patEnd}: ${outside.map((x) => x.name).join(', ')}.`)
  return errors
}

const scheduleChanges = (items: MapaMilestone[], saved: MapaMilestone[]) =>
  items.flatMap((x, i) => {
    const before = saved[i] ?? { start: '', end: '' }
    return x.start !== before.start || x.end !== before.end
      ? [`${x.name}: ${before.start || '-'}/${before.end || '-'} ke ${x.start || '-'}/${x.end || '-'}`]
      : []
  })

export function MapaScheduleSection({ m, edit }: { m: Mapa; edit?: boolean }) {
  const d = useData()
  const serialized = JSON.stringify(m.milestones)
  const [items, setItems] = useState(m.milestones)
  useEffect(() => setItems(JSON.parse(serialized)), [serialized])
  const setRange = (index: number, range: { start: string; end: string }) =>
    setItems((list) => list.map((x, i) => (i === index ? { ...x, ...range } : x)))
  const pat = d.pat.find((p) => p.id === m.pat)
  const save = () => {
    const errors = scheduleErrors(items, m.milestones, {
      today: PROTOTYPE_DATE,
      patStart: pat?.start,
      patEnd: pat?.end,
      dcp: m.tipePengujian === 'DCP',
    })
    if (errors.length) return toast({ tone: 'err', title: 'Jadwal not saved', message: errors.join(' ') })
    const changes = scheduleChanges(items, m.milestones)
    updateMapa(m.id, (mapa, data) => {
      mapa.milestones = items
      const { start, end } = periodOf(mapa)
      if (start) mapa.start = start
      if (end) mapa.end = end
      if (changes.length) pushHistory(data, mapa, 'Ubah Jadwal Audit', changes.join('; '))
    })
    toast({ tone: 'ok', title: 'Saved', message: 'Jadwal saved.' })
  }
  return (
    <Section
      title="Jadwal Audit"
      actions={
        edit && (
          <Button size="sm" onPress={save}>
            Save Jadwal
          </Button>
        )
      }
    >
      {edit ? <MilestoneEditor milestones={items} dcp={m.tipePengujian === 'DCP'} onChange={setRange} /> : <ScheduleGantt items={m.milestones} />}
      <MutedText>
        The MAPA Start Date and End Date follow the earliest and the latest milestone, inside the PAT period{' '}
        {pat ? `${formatDate(pat.start)} to ${formatDate(pat.end)}` : ''}. Every milestone is required; the DCP milestones only
        for a DCP MAPA. A changed date cannot be before today ({formatDate(PROTOTYPE_DATE)}).
      </MutedText>
    </Section>
  )
}

export function MapaBudgetSection({ m, edit, open }: { m: Mapa; edit?: boolean; open?: OpenDialog }) {
  const nm = names(useData())
  const budget = m.budget ?? { rencana: [], realisasi: [] }
  const code = m.id.split('-')[2]
  return (
    <Section
      title="Anggaran Audit"
      actions={
        <>
          {edit && (
            <Button
              {...SMALL_SECONDARY}
              icon={<Icon name="plus" size={16} />}
              onPress={() => open?.({ k: 'budget', kind: 'rencana' })}
            >
              Create Rencana Anggaran
            </Button>
          )}
          {m.status === 'Approved' && (
            <Button
              {...SMALL_SECONDARY}
              icon={<Icon name="plus" size={16} />}
              onPress={() => open?.({ k: 'budget', kind: 'realisasi' })}
            >
              Create Realisasi Anggaran
            </Button>
          )}
        </>
      }
    >
      <BudgetSummary
        rencana={budget.rencana}
        realisasi={budget.realisasi.map((x, i) => ({
          ...x,
          id: `EXP-${code}-${String(i + 1).padStart(2, '0')}`,
          by: x.raisedBy ? nm.user(x.raisedBy) : undefined,
        }))}
        empty={<MutedText>No budget plan yet.</MutedText>}
      />
      <ProposalNote>
        Spending is recorded without approval: its Status and Submit For Approval exist only in the UI Simulasi, not in the BRD.
      </ProposalNote>
    </Section>
  )
}

const headcount = (value: number, perDay: boolean) => (perDay ? Math.round((value / 8) * 100) / 100 : value)

export function MapaManningSection({ m, edit }: { m: Mapa; edit?: boolean }) {
  const d = useData()
  const nm = names(d)
  const md = masterOf(d)
  const [dialog, setDialog] = useState(false)
  const [perDay, setPerDay] = useState(false)
  const plan = manningPlan(m)
  const sheet = m.manningInput ? manningWorksheet(m.name, m.bps, manningControls(d, m), m.manningInput) : undefined
  const actions = (
    <>
      <Gap
        ids={['BRD-MAPA-1']}
        note="Item q as the BRD writes it gives manhours per target day; BRI to confirm whether it is divided by 8 hours to give heads."
      />
      {edit && (
        <Button
          size="sm"
          variant={plan ? 'secondary' : 'primary'}
          icon={<Icon name="refresh" size={16} />}
          onPress={() => setDialog(true)}
        >
          {plan ? 'Ubah Manning Analysis' : 'Perform Manning Analysis'}
        </Button>
      )}
    </>
  )
  if (!plan || !sheet || !m.manningInput)
    return (
      <Section title="Manning Analysis" actions={actions}>
        <MutedText>
          Not done yet. The KTA Inisiator runs Perform Manning Analysis to propose the mandays and the number of MA, KTA and ATA.
        </MutedText>
        {dialog && <ManningDialog m={m} onClose={() => setDialog(false)} />}
      </Section>
    )
  const levels = plan.rows.map((row) => ({
    ...row,
    who: row.who.map((person) => ({
      name: nm.user(person.name),
      jabatan: d.users.find((u) => u.id === person.name)?.jabatan,
      controls: m.controls.filter((c) => c.auditor === person.name).length || undefined,
    })),
  }))
  const frequencies = [...new Set(sheet.rows.flatMap((row) => Object.keys(row.freq)))]
  return (
    <Section title="Manning Analysis" actions={actions}>
      <FormGrid columns={3}>
        <LockedValue label="Usulan Jumlah MA">{headcount(sheet.usulan.ma, perDay)}</LockedValue>
        <LockedValue label="Usulan Jumlah KTA">{headcount(sheet.usulan.kta, perDay)}</LockedValue>
        <LockedValue label="Usulan Jumlah ATA">{headcount(sheet.usulan.ata, perDay)}</LockedValue>
        <LockedValue label="Total Waktu Kegiatan Audit (Mandays)">{sheet.mandays}</LockedValue>
        <LockedValue label="Total Waktu Kegiatan Audit (Manhours)">{sheet.manhours}</LockedValue>
        <LockedValue label="Target Penyelesaian Proyek Audit">{m.manningInput.target} mandays</LockedValue>
      </FormGrid>
      <Checkbox isSelected={perDay} onChange={setPerDay}>
        Show the proposed head count per 8-hour day (option, not the BRD formula)
      </Checkbox>
      <ManningLevels levels={levels} target={plan.target} />
      <DataTable
        label={`Kertas kerja manning ${sheet.proyek}`}
        rows={sheet.rows}
        rowKey={(row) => row.bp}
        empty="No business process in scope."
        columns={[
          { id: 'bp', header: 'Business Process', cell: (row) => md.bp(row.bp)?.name ?? row.bp },
          { id: 'apps', header: 'Jumlah Aplikasi', align: 'end', cell: (row) => row.apps },
          {
            id: 'freq',
            header: 'Frekuensi Kontrol',
            cell: (row) => frequencies.filter((f) => row.freq[f]).map((f) => `${row.freq[f]} ${f}`).join(', ') || '-',
          },
          { id: 'ctl', header: 'Total Kontrol', align: 'end', cell: (row) => row.kontrol },
          { id: 'smp', header: 'Total Sample', align: 'end', cell: (row) => row.sample },
          { id: 'mnt', header: 'Estimasi waktu/sample (menit)', align: 'end', cell: (row) => row.menit },
          { id: 'jam', header: 'Estimasi (Jam)', align: 'end', cell: (row) => row.jam },
          { id: 'hari', header: 'Estimasi (hari/mandays)', align: 'end', cell: (row) => row.hari },
        ]}
      />
      <MutedText>
        Per project: {sheet.kontrol} controls, {sheet.sample} samples, {sheet.jam} hours, {sheet.hari} mandays of testing plus{' '}
        {m.manningInput.perencanaan} mandays of planning and reporting. Samples per control follow the SOP table by frequency and
        control risk.
      </MutedText>
      <ProposalNote>
        Ad Hoc and Semesteran controls take an illustrative sample row: the SOP table gives none for them.
      </ProposalNote>
      {dialog && <ManningDialog m={m} onClose={() => setDialog(false)} />}
    </Section>
  )
}

function ManningDialog({ m, onClose }: { m: Mapa; onClose: () => void }) {
  const [values, setValues] = useState(
    () =>
      Object.fromEntries(MANNING_FIELDS.map(([key]) => [key, String((m.manningInput ?? MANNING_DEFAULTS)[key])])) as Record<
        keyof MapaManningInput,
        string
      >,
  )
  const calculate = () => {
    const missing = missingManningFields(values)
    if (missing.length) {
      toast({ tone: 'err', title: 'Manning analysis not calculated', message: `Fill in: ${missing.join(', ')}.` })
      return false
    }
    const input = Object.fromEntries(MANNING_FIELDS.map(([key]) => [key, +values[key]])) as unknown as MapaManningInput
    updateMapa(m.id, (mapa, data) => {
      const sheet = manningWorksheet(mapa.name, mapa.bps, manningControls(data, mapa), input)
      mapa.manningInput = input
      mapa.manning = { target: Math.round(sheet.mandays), ma: input.ma, kta: input.kta, ata: input.ata }
      pushHistory(
        data,
        mapa,
        m.manningInput ? 'Ubah Manning Analysis' : 'Perform Manning Analysis',
        MANNING_FIELDS.map(([key, label]) => `${label.split(' (')[0]} ${input[key]}`).join('; '),
      )
    })
    toast({ tone: 'ok', message: 'Manning analysis calculated.' })
  }
  return (
    <StepDialog title="Perform Manning Analysis" onClose={onClose} action="Calculate" onAction={calculate}>
      <FormGrid columns={1}>
        {MANNING_FIELDS.map(([key, label, description]) => (
          <FormField key={key} label={label} hint={description} required>
            <TextField
              label={label}
              labelHidden
              isRequired
              size="md"
              type="number"
              value={values[key]}
              onChange={(value) => setValues((v) => ({ ...v, [key]: value }))}
            />
          </FormField>
        ))}
      </FormGrid>
      <Callout>The worksheet counts the In Scope business processes and controls of this MAPA.</Callout>
    </StepDialog>
  )
}
