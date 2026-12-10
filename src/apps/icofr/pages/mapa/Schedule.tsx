import { useEffect, useState } from 'react'
import { ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DateRangeField } from '../../../../components/ui/DateRangeField'
import { MutedText } from '../../../../components/ui/Detail'
import { Icon } from '../../../../components/ui/Icon'
import { Section } from '../../../../components/ui/Panels'
import { toast } from '../../../../components/ui/Toast'
import { formatDate } from '../../../../lib/format'
import { pushHistory } from '../../../../lib/workflow'
import { BudgetSummary } from '../../../../components/plan/Budget'
import { PeriodKpis } from '../../../../components/plan/Resources'
import { DAY_MS, ScheduleGantt, dayNumber } from '../../../../components/plan/Gantt'
import { useData } from '../../data'
import type { Mapa, MapaMilestone } from '../../data/types'
import { dcpReportOf } from '../../kke'
import { PROTOTYPE_DATE, ktasOf, names } from '../../lookups'
import { SMALL_SECONDARY, updateMapa, type OpenDialog } from './common'

const MILESTONE_COLUMNS = 'grid-cols-[minmax(120px,1fr)_minmax(260px,320px)_64px_minmax(80px,1fr)] @max-[820px]/section:grid-cols-[minmax(0,1fr)_64px]'

function MilestoneEditor({
  milestones,
  dcpMilestone,
  onChange,
}: {
  milestones: MapaMilestone[]
  dcpMilestone?: string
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
                <span className="text-12 leading-[18px] text-gray-700">{x.name === dcpMilestone ? 'Khusus MAPA DCP' : 'Khusus MAPA DCP, tidak wajib'}</span>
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
      people={[m.ma, ...ktasOf(m), ...(m.team ?? [])].filter(Boolean).length}
    />
  )
}

function scheduleErrors(
  items: MapaMilestone[],
  saved: MapaMilestone[],
  ctx: { today: string; patStart?: string; patEnd?: string; dcpMilestone?: string },
) {
  const errors: string[] = []
  const missing = items.filter((x) => (x.name === ctx.dcpMilestone || !/DCP/.test(x.name)) && (!x.start || !x.end))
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
  const dcpMilestone = m.tipePengujian === 'DCP' ? dcpReportOf(d, m.id).milestone : undefined
  const save = () => {
    const errors = scheduleErrors(items, m.milestones, {
      today: PROTOTYPE_DATE,
      patStart: pat?.start,
      patEnd: pat?.end,
      dcpMilestone,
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
      {edit ? <MilestoneEditor milestones={items} dcpMilestone={dcpMilestone} onChange={setRange} /> : <ScheduleGantt items={m.milestones} />}
      <MutedText>
        The MAPA Start Date and End Date follow the earliest and the latest milestone, inside the PAT period{' '}
        {pat ? `${formatDate(pat.start)} to ${formatDate(pat.end)}` : ''}. Every milestone is required, except a DCP milestone,
        which only the DCP MAPA of that report needs. A changed date cannot be before today ({formatDate(PROTOTYPE_DATE)}).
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
