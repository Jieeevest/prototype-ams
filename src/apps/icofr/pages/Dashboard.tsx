import { useState, type ReactNode } from 'react'
import { Link, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { Illustrative } from '../../../components/review/Annotations'
import { LinkButton } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { StatusPill } from '../../../components/ui/StatusPill'
import { Tag } from '../../../components/ui/Tag'
import { cx } from '../../../lib/cx'
import { formatDate } from '../../../lib/format'
import { currentRole, roleOf } from '../../../lib/store'
import type { WfCollection } from '../../../lib/types'
import { docHref, isReviewerRole, reviewCycle, reviewDesk, waitingOn, type WfEntry, type WfRecord } from '../../../lib/workflow'
import { useData } from '../data'
import type { Kke } from '../data/types'
import { PROTOTYPE_DATE } from '../lookups'
import { mapaOfProject, useActiveProject } from '../project'
import { LEVEL_LABEL } from '../ptd'
import { DOC_ICONS } from '../workflow'
import { AnalyticsPanel, PanelState, type AnalyticsFilters } from './dashboard/AnalyticsPanel'
import { C, Donut, LineChart, SegmentBar, StackedBars, type Segment } from './dashboard/charts'
import {
  controlTesting,
  coverage,
  deficiencies,
  findingTrend,
  remediation,
  stages,
  type CoverageDim,
  type Stage,
} from './dashboard/metrics'

const CARD = 'rounded-xl border border-[#E2E8F0] bg-white shadow-card'
const H2 = 'm-0 text-18 leading-[26px] font-semibold tracking-[-.01em] text-ink'

const textLink = ({ isHovered, isFocusVisible }: { isHovered: boolean; isFocusVisible: boolean }) =>
  cx(
    'inline-flex items-center gap-1 text-14 font-semibold text-[#1769D2] outline-none rounded-sm',
    isHovered ? 'underline' : 'no-underline',
    isFocusVisible && 'shadow-focus',
  )

function SectionHead({ title, sub, side }: { title: string; sub?: ReactNode; side?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-[8px_16px]">
      <div className="flex-1 min-w-60 flex flex-col gap-0.5">
        <h2 className={H2}>{title}</h2>
        {sub && <p className="m-0 text-14 leading-[20px] text-gray-700">{sub}</p>}
      </div>
      {side}
    </div>
  )
}

function Bar({ pct, color = C.blue, height = 'h-1.5' }: { pct: number; color?: string; height?: string }) {
  return (
    <span aria-hidden className={cx('block rounded-full bg-[#EEF2F7] overflow-hidden', height)}>
      <span className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: color }} />
    </span>
  )
}

function Kpi({
  icon,
  label,
  value,
  tone,
  href,
  children,
}: {
  icon: string
  label: string
  value: ReactNode
  tone?: 'success' | 'warning' | 'danger'
  href: string
  children?: ReactNode
}) {
  const color = tone ? C[tone] : C.navy
  return (
    <Link
      href={href}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'flex flex-col gap-3 p-4 rounded-xl border bg-white no-underline outline-none transition-[border-color,box-shadow] duration-150',
          isHovered ? 'border-[#B9CFEE] shadow-[0_4px_12px_#102F5C14]' : 'border-[#E2E8F0] shadow-card',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      <span className="flex items-center gap-2">
        <span className="grid place-items-center w-8 h-8 rounded-[10px]" style={{ background: `${color}14`, color }}>
          <Icon name={icon} size={16} />
        </span>
        <span className="flex-1 text-14 leading-[20px] font-medium text-gray-700">{label}</span>
        <span aria-hidden className="text-gray-400">
          <Icon name="right" size={16} />
        </span>
      </span>
      <b className="text-28 leading-[34px] font-semibold tracking-[-.02em] tabular-nums" style={{ color: tone ? color : C.navy }}>
        {value}
      </b>
      {children && <span className="flex flex-col gap-1.5 text-12 leading-[18px] text-gray-700">{children}</span>}
    </Link>
  )
}

const STAGE_TEXT = { done: 'Completed', current: 'In progress', todo: 'Pending' }

function Stepper({ list }: { list: Stage[] }) {
  return (
    <ol className="m-0 p-0 list-none grid gap-0 overflow-x-auto" style={{ gridTemplateColumns: `repeat(${list.length}, minmax(150px, 1fr))` }}>
      {list.map((s, i) => {
        const active = s.state === 'current'
        return (
          <li key={s.id} className="relative flex flex-col gap-2 pr-4">
            <span className="flex items-center">
              <span
                className={cx(
                  'relative z-1 shrink-0 grid place-items-center w-8 h-8 rounded-full text-12 font-semibold',
                  s.state === 'done' && 'text-white',
                  active && 'bg-white text-[#1769D2] shadow-[inset_0_0_0_2px_#1769D2,0_0_0_4px_#1769D21f]',
                  s.state === 'todo' && 'bg-white text-gray-700 shadow-[inset_0_0_0_1px_#E2E8F0]',
                )}
                style={s.state === 'done' ? { background: C.success } : undefined}
              >
                {s.state === 'done' ? <Icon name="check" size={16} /> : i + 1}
              </span>
              {i < list.length - 1 && (
                <span aria-hidden className="flex-1 h-0.5 ml-2 rounded-full" style={{ background: s.state === 'done' ? C.success : '#E2E8F0' }} />
              )}
            </span>
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className={cx('text-12 leading-[18px] font-medium', active ? 'text-[#1769D2]' : 'text-gray-700')}>
                {active ? 'Current stage' : STAGE_TEXT[s.state]}
              </span>
              <Link
                href={s.href}
                aria-label={`Open ${s.full}`}
                className={({ isHovered, isFocusVisible }) =>
                  cx('self-start text-14 leading-[20px] font-semibold outline-none rounded-sm', isHovered ? 'text-[#1769D2] underline' : 'text-ink no-underline', isFocusVisible && 'shadow-focus')
                }
              >
                {s.label}
              </Link>
              <span className="text-12 leading-[18px] text-gray-700 tabular-nums">{s.value}</span>
            </span>
            {s.pct !== undefined && (
              <span className="flex items-center gap-2 pr-2">
                <span className="flex-1">
                  <Bar pct={s.pct} color={s.state === 'done' ? C.success : C.blue} />
                </span>
                <span className="text-12 font-medium text-ink tabular-nums">{s.pct}%</span>
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

const RESULT: Record<string, { label: string; className: string }> = {
  pass: { label: 'Effective', className: 'bg-[#16A36A14] text-[#0F7A4F]' },
  fail: { label: 'Not effective', className: 'bg-[#DC454514] text-[#B42F2F]' },
  rev: { label: 'In review', className: 'bg-[#D99A201f] text-[#8A5A00]' },
  draft: { label: 'Draft', className: 'bg-[#F5F8FD] text-gray-700 shadow-[inset_0_0_0_1px_#E2E8F0]' },
  none: { label: 'Not started', className: 'bg-white text-gray-700 shadow-[inset_0_0_0_1px_#E2E8F0]' },
}

function ResultCell({ k }: { k?: Kke }) {
  const v = !k ? 'none' : k.status === 'Approved' ? (k.hasil === 'Efektif' ? 'pass' : 'fail') : k.status === 'In Review' ? 'rev' : 'draft'
  const r = RESULT[v]
  return <span className={cx('inline-flex items-center h-6 px-2 rounded-md text-12 font-medium whitespace-nowrap', r.className)}>{r.label}</span>
}

const DIMS: Array<{ id: CoverageDim; label: string }> = [
  { id: 'bp', label: 'Sub-proses' },
  { id: 'risk', label: 'Risk category' },
  { id: 'owner', label: 'Control owner' },
]

const REM_COLOR = { done: C.success, progress: C.blue, overdue: C.danger, notStarted: C.neutral }
const REM_LABEL = { done: 'Completed', progress: 'In progress', overdue: 'Overdue', notStarted: 'Not started' }

type DeskItem = { key: string; href: string; icon: string; title: string; ref: string; at: string; meta: ReactNode }

const DESK_LIMIT = 5

function DeskLane({ title, items, empty, all }: { title: string; items: DeskItem[]; empty: string; all?: boolean }) {
  const rest = items.length - DESK_LIMIT
  return (
    <section aria-label={title} className={cx(CARD, 'flex flex-col min-w-0 overflow-hidden')}>
      <header className="flex items-center gap-2 py-3 px-4 border-b border-line">
        <h3 className="flex-1 m-0 text-14 leading-[20px] font-semibold text-ink">{title}</h3>
        <span className="min-w-6 h-6 px-2 rounded-full bg-gray-50 text-12 leading-[24px] font-semibold text-center text-ink tabular-nums">
          {items.length}
        </span>
      </header>
      {items.length ? (
        <ul className="m-0 p-0 list-none">
          {items.slice(0, DESK_LIMIT).map((x) => (
            <li key={x.key} className="border-t border-line first:border-t-0">
              <Link
                href={x.href}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'flex items-start gap-3 py-3 px-4 no-underline text-ink outline-none',
                    isHovered && 'bg-gray-50',
                    isFocusVisible && 'shadow-[inset_0_0_0_2px_var(--color-brand-600)]',
                  )
                }
              >
                <span className="shrink-0 grid place-items-center w-9 h-9 rounded-[10px] bg-brand-50 text-brand-600">
                  <Icon name={x.icon} size={18} />
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span className="flex items-baseline gap-3">
                    <b className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-14 leading-[20px] font-medium">{x.title}</b>
                    <time dateTime={x.at.slice(0, 10)} className="shrink-0 text-12 leading-[18px] text-gray-700 tabular-nums">
                      {formatDate(x.at.slice(0, 10))}
                    </time>
                  </span>
                  <span className="overflow-hidden text-ellipsis whitespace-nowrap text-12 leading-[18px] text-gray-700">{x.ref}</span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 text-12 leading-[18px] text-gray-700">{x.meta}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 py-5 px-4 text-14 leading-[20px] text-gray-700">{empty}</p>
      )}
      {rest > 0 && (
        <div className="py-3 px-4 border-t border-line text-14 leading-[20px] text-gray-700">
          {all ? (
            <Link href="/icofr/inbox" className={textLink}>
              Lihat semua di Approval desk
              <Icon name="right" size={16} />
            </Link>
          ) : (
            `${rest} lainnya`
          )}
        </div>
      )}
    </section>
  )
}

function ReviewDesk() {
  const d = useData()
  const role = currentRole(d)
  if (!isReviewerRole(d, role)) return null
  const desk = reviewDesk(d, role)
  const item = (c: WfCollection, rec: WfRecord, at: string, meta: ReactNode): DeskItem => {
    const title = rec.name ?? rec.judul ?? `${c.label}${rec.ctl ? `, ${rec.ctl}` : ''}`
    const no = rec.nomor || rec.id
    return { key: `${c.coll}:${rec.id}`, href: docHref(c, rec), icon: DOC_ICONS[c.type] ?? 'file', title, ref: title.startsWith(c.label) ? no : `${c.label}, ${no}`, at, meta }
  }
  const turn = ({ c, rec }: WfEntry) => {
    const { submit, decisions } = reviewCycle(rec.history)
    const by = decisions[decisions.length - 1]
    const open = (d.comments ?? []).filter((n) => n.coll === c.coll && n.rec === rec.id && !n.done).length
    return item(
      c,
      rec,
      rec.history?.[0]?.at ?? '',
      <>
        {by ? <span>Direviu {by.user} ({by.role})</span> : submit && <span>Diajukan {submit.user} ({submit.role})</span>}
        {open > 0 && <Tag label={`${open} catatan terbuka`} tone="amber" size="sm" />}
      </>,
    )
  }
  const lanes = [
    { title: 'Perlu review', items: desk.review.map(turn), empty: 'Tidak ada yang menunggu review Anda.', all: true },
    { title: 'Perlu approval final', items: desk.final.map(turn), empty: 'Tidak ada yang menunggu approval final Anda.', all: true },
    {
      title: 'Akan sampai ke Anda',
      items: desk.upcoming.map(({ c, rec, step }) =>
        item(c, rec, rec.history?.[0]?.at ?? '', <span>Sekarang di {step.label ?? roleOf(d, step.role).name}</span>),
      ),
      empty: 'Tidak ada dokumen di langkah sebelum Anda.',
    },
    {
      title: 'Dikembalikan ke Maker',
      items: desk.returned.map(({ c, rec, back }) =>
        item(c, rec, back.at, <span className="min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap">{back.note}</span>),
      ),
      empty: 'Tidak ada yang sedang diperbaiki Maker.',
    },
  ]
  return (
    <section aria-label="Approval saya" className="flex flex-col gap-4">
      <SectionHead title="Approval saya" sub={`Sebagai ${roleOf(d, role).name}, semua project`} />
      <div className="grid grid-cols-2 max-[900px]:grid-cols-1 items-start gap-4">
        {lanes.map((lane) => (
          <DeskLane key={lane.title} {...lane} />
        ))}
      </div>
    </section>
  )
}

export function Dashboard() {
  const d = useData()
  const project = useActiveProject(d)
  const mapa = mapaOfProject(d, project?.id)
  const [dim, setDim] = useState<CoverageDim>('bp')
  const waiting = waitingOn(d).length

  const header = (
    <PageHeader
      kicker={project?.kind}
      title={project?.name ?? 'No active project'}
      sub={<Illustrative>Dashboard is a proposal; the BRD marks reports and dashboards TBC</Illustrative>}
      actions={
        <LinkButton href="/icofr/inbox" variant="primary" icon={<Icon name="inbox" size={20} />}>
          My approvals
          {waiting > 0 && (
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-white text-[#1769D2] text-12 leading-[20px] font-semibold text-center tabular-nums">{waiting}</span>
          )}
        </LinkButton>
      }
    />
  )
  if (!project)
    return (
      <div className="flex flex-col gap-6 font-sans text-14 text-ink">
        {header}
        <ReviewDesk />
        <PanelState icon="nv-panel" title="No active project" text="Pick a project in the sidebar to see its dashboard." />
      </div>
    )

  const flow = stages(d, project, mapa)
  const doneStages = flow.filter((s) => s.state === 'done').length
  const overall = Math.round((100 * doneStages) / flow.length)
  const current = flow.find((s) => s.state === 'current')
  const testing = controlTesting(d, mapa)
  const defs = deficiencies(d, mapa)
  const rem = remediation(d, mapa)
  const concluded = new Set(testing?.rows.filter((r) => r.bucket === 'passed' || r.bucket === 'failed').map((r) => r.ctl))
  const cov = coverage(d, dim, mapa, concluded)
  const trend = findingTrend(d, mapa)
  const tested = testing ? testing.counts.passed + testing.counts.failed : 0
  const period = mapa ? `${formatDate(mapa.start)} – ${formatDate(mapa.end)}` : project.tahun
  const filters: AnalyticsFilters = { project_id: project.id, audit_period: mapa ? `${mapa.start}/${mapa.end}` : project.tahun }

  const testSegments: Segment[] = testing
    ? [
        { id: 'passed', label: 'Passed', value: testing.counts.passed, color: C.success },
        { id: 'failed', label: 'Failed', value: testing.counts.failed, color: C.danger },
        { id: 'pending', label: 'Pending', value: testing.counts.pending, color: C.warning },
        { id: 'none', label: 'Not tested', value: testing.counts.none, color: C.neutral },
      ]
    : []
  const levelRows = [
    { id: 'MW', label: LEVEL_LABEL.MW, value: defs.levels.MW, color: C.danger },
    { id: 'SD', label: LEVEL_LABEL.SD, value: defs.levels.SD, color: C.warning },
    { id: 'CD', label: LEVEL_LABEL.CD, value: defs.levels.CD, color: C.blue },
    { id: 'none', label: 'Not rated yet', value: defs.levels.none, color: C.neutral },
  ]
  const levelMax = Math.max(1, ...levelRows.map((l) => l.value))
  const remSegments: Segment[] = (['done', 'progress', 'overdue', 'notStarted'] as const).map((k) => ({
    id: k,
    label: REM_LABEL[k],
    value: k === 'done' ? rem.done : k === 'progress' ? rem.progress : k === 'overdue' ? rem.overdue : rem.notStarted,
    color: REM_COLOR[k],
  }))

  return (
    <div className="flex flex-col gap-8 font-sans text-14 leading-[20px] text-ink">
      {header}
      <ReviewDesk />

      <section aria-label="Project overview" className="flex flex-col gap-4">
        <div className={cx(CARD, 'grid grid-cols-[minmax(0,_1.2fr)_minmax(0,_2fr)] max-[1100px]:grid-cols-[minmax(0,_1fr)] gap-6 p-5')}>
          <div className="flex flex-col gap-4">
            <dl className="m-0 grid grid-cols-2 gap-[12px_16px]">
              <div className="flex flex-col gap-0.5">
                <dt className="text-12 leading-[18px] text-gray-700">Reference</dt>
                <dd className="m-0 font-semibold tabular-nums">{mapa?.nomor ?? project.nomor}</dd>
                {mapa && <dd className="m-0 text-12 text-gray-700 tabular-nums">{project.nomor}</dd>}
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-12 leading-[18px] text-gray-700">Audit period</dt>
                <dd className="m-0 font-semibold tabular-nums">{period}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-12 leading-[18px] text-gray-700">MAPA status</dt>
                <dd className="m-0">
                  <StatusPill label={mapa?.status ?? 'Not created'} size="sm" />
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-12 leading-[18px] text-gray-700">Current stage</dt>
                <dd className="m-0 font-semibold">{current?.label ?? 'All stages completed'}</dd>
              </div>
            </dl>
            <div className="flex flex-col gap-2 p-3 rounded-[10px] bg-[#F5F8FD]">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-14 font-medium text-gray-700">Overall audit progress</span>
                <b className="text-20 leading-[28px] font-semibold tabular-nums" style={{ color: C.navy }}>
                  {overall}%
                </b>
              </span>
              <Bar pct={overall} height="h-2" />
              <span className="text-12 leading-[18px] text-gray-700">
                {doneStages} of {flow.length} workflow stages completed
              </span>
            </div>
          </div>
          <div className="grid grid-cols-3 max-[700px]:grid-cols-1 gap-3">
            <Kpi icon="nv-test" label="Control tests" value={testing ? `${tested}/${testing.rows.length}` : '–'} href={testing ? `/icofr/kkpa/${testing.kkpa.id}` : '/icofr/kkpa'}>
              {testing ? (
                <>
                  <Bar pct={testing.rows.length ? (100 * tested) / testing.rows.length : 0} />
                  Controls tested so far
                </>
              ) : (
                'No KKPA for this project yet'
              )}
            </Kpi>
            <Kpi
              icon="alert"
              label="Open deficiencies"
              value={defs.open.length}
              tone={defs.levels.MW ? 'danger' : defs.open.length ? 'warning' : 'success'}
              href="/icofr/kkpt"
            >
              {defs.open.length ? (
                [
                  [defs.levels.MW, 'Material Weakness'],
                  [defs.levels.SD, 'Significant Deficiency'],
                  [defs.levels.CD, 'Control Deficiency'],
                  [defs.levels.none, 'Not rated yet'],
                ]
                  .filter(([n]) => n)
                  .map(([n, label]) => (
                    <span key={label} className="tabular-nums">
                      <b className="font-semibold text-ink">{n}</b> {label}
                    </span>
                  ))
              ) : (
                <span>None open</span>
              )}
            </Kpi>
            <Kpi icon="clock" label="Overdue action plans" value={rem.overdue} tone={rem.overdue ? 'danger' : 'success'} href="/icofr/rpm/monitoring">
              <span className="tabular-nums">
                {rem.total - rem.done} of {rem.total} still open
              </span>
            </Kpi>
          </div>
        </div>
      </section>

      <section aria-label="Audit workflow" className="flex flex-col gap-4">
        <SectionHead title="Audit workflow" sub={current ? `Now at ${current.label}` : 'All stages completed'} />
        <div className={cx(CARD, 'p-5')}>
          <Stepper list={flow} />
        </div>
      </section>

      <section aria-label="Audit analytics" className="flex flex-col gap-4">
        <SectionHead
          title="Audit analytics"
          side={
            <span
              title="Calculated from the records in this prototype"
              className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md bg-white text-12 font-medium text-gray-700 shadow-[inset_0_0_0_1px_#E2E8F0]"
            >
              <Icon name="db" size={14} />
              Prototype data
            </span>
          }
        />
        <div className="grid grid-cols-2 max-[1000px]:grid-cols-1 gap-4">
          <AnalyticsPanel
            id="testing"
            title="Control testing progress"
            subtitle={testing ? `${testing.rows.length} controls` : ''}
            filters={filters}
            empty={!testing?.rows.length ? { title: 'No control testing yet', text: 'Results appear once the KKPA for this project has controls.' } : null}
          >
            <Donut segments={testSegments} centerLabel="controls" />
          </AnalyticsPanel>

          <AnalyticsPanel
            id="deficiency"
            title="Deficiency distribution"
            subtitle={`${defs.open.length} open deficiencies by level`}
            filters={filters}
            empty={!defs.rows.length ? { title: 'No deficiency for this project', text: 'Levels appear once Matriks Defisiensi records exist.' } : null}
          >
            <ul className="m-0 p-0 list-none flex flex-col gap-3">
              {levelRows.map((l) => (
                <li key={l.id} className="grid grid-cols-[minmax(0,_44%)_minmax(0,_1fr)_auto] items-center gap-3">
                  <span className="flex items-center gap-2 text-12 leading-[18px] text-gray-700">
                    <i aria-hidden className="w-2.5 h-2.5 rounded-[3px]" style={{ background: l.color }} />
                    {l.label}
                  </span>
                  <span className="h-2.5 rounded-[4px] bg-[#EEF2F7] overflow-hidden">
                    <span className="block h-full rounded-[4px]" style={{ width: `${(100 * l.value) / levelMax}%`, background: l.color }} />
                  </span>
                  <b className="w-6 text-end text-14 font-semibold tabular-nums">{l.value}</b>
                </li>
              ))}
            </ul>
          </AnalyticsPanel>

          <AnalyticsPanel
            id="coverage"
            title="Audit coverage"
            subtitle={`Tested controls out of ${cov.inScope} in scope`}
            filters={filters}
            empty={!cov.inScope ? { title: 'No control in scope', text: 'Coverage appears once the MAPA has in-scope controls.' } : null}
            actions={
              <ToggleButtonGroup
                aria-label="Coverage by"
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[dim]}
                onSelectionChange={(keys) => setDim([...keys][0] as CoverageDim)}
                className="flex gap-0.5 p-0.5 rounded-lg bg-[#F5F8FD] shadow-[inset_0_0_0_1px_#E2E8F0]"
              >
                {DIMS.map((x) => (
                  <ToggleButton
                    key={x.id}
                    id={x.id}
                    className={({ isSelected, isFocusVisible }) =>
                      cx(
                        'h-7 px-2.5 border-0 rounded-md font-sans text-12 font-medium cursor-pointer outline-none',
                        isSelected ? 'bg-white text-[#1769D2] shadow-card' : 'bg-transparent text-gray-700',
                        isFocusVisible && 'shadow-focus',
                      )
                    }
                  >
                    {x.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            }
          >
            <StackedBars rows={cov.groups.map((g) => ({ label: g.label, total: g.total, done: g.tested }))} doneLabel="Tested" restLabel="not yet" />
            <span className="mt-auto flex items-center gap-4 text-12 text-gray-700">
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden className="w-2.5 h-2.5 rounded-[3px]" style={{ background: C.blue }} />
                Tested
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden className="w-2.5 h-2.5 rounded-[3px]" style={{ background: C.blueSoft }} />
                Not tested yet
              </span>
            </span>
          </AnalyticsPanel>

          <AnalyticsPanel
            id="trend"
            title="Audit findings trend"
            subtitle="New, closed and open deficiencies per month"
            filters={filters}
            empty={
              trend.points
                ? null
                : {
                    title: 'Not enough data yet',
                    text: 'The trend appears once deficiencies span at least three months.',
                  }
            }
          >
            {trend.points && (
              <>
                <LineChart
                  labels={trend.points.map((p) => p.label)}
                  series={['New findings', 'Closed findings', 'Open findings'].map((label, i) => ({
                    label,
                    color: C.series[i],
                    values: trend.points!.map((p) => p.values[i]),
                  }))}
                />
                <span className="flex items-center gap-4 text-12 text-gray-700">
                  {['New findings', 'Closed findings', 'Open findings'].map((label, i) => (
                    <span key={label} className="inline-flex items-center gap-1.5">
                      <i aria-hidden className="w-2.5 h-0.5 rounded-full" style={{ background: C.series[i] }} />
                      {label}
                    </span>
                  ))}
                </span>
              </>
            )}
          </AnalyticsPanel>
        </div>
      </section>

      <section aria-label="Remediation monitoring" className="flex flex-col gap-4">
        <SectionHead
          title="Remediation monitoring"
          sub={`As of ${formatDate(PROTOTYPE_DATE)}`}
          side={
            <Link href="/icofr/rpm/monitoring" className={textLink}>
              Open Monitoring
              <Icon name="right" size={16} />
            </Link>
          }
        />
        {rem.total ? (
          <div className={cx(CARD, 'grid grid-cols-[minmax(0,_1fr)_minmax(0,_1.4fr)] max-[1000px]:grid-cols-[minmax(0,_1fr)] gap-6 p-5')}>
            <div className="flex flex-col gap-4">
              <dl className="m-0 grid grid-cols-3 gap-3">
                {[
                  { label: 'Total', value: rem.total, color: C.navy },
                  { label: 'Completed', value: rem.done, color: C.success },
                  { label: 'In progress', value: rem.progress, color: C.blue },
                  { label: 'Overdue', value: rem.overdue, color: rem.overdue ? C.danger : C.navy },
                  { label: 'Not started', value: rem.notStarted, color: C.navy },
                  { label: 'Due in 30 days', value: rem.upcoming, color: rem.upcoming ? C.warning : C.navy },
                ].map((t) => (
                  <div key={t.label} className="flex flex-col gap-0.5 p-3 rounded-[10px] bg-[#F5F8FD]">
                    <dt className="text-12 leading-[18px] text-gray-700">{t.label}</dt>
                    <dd className="m-0 text-20 leading-[28px] font-semibold tabular-nums" style={{ color: t.color }}>
                      {t.value}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-col gap-2">
                <span className="text-12 font-medium text-gray-700">Remediation progress</span>
                <SegmentBar segments={remSegments} label="Remediation progress" />
                <span className="flex flex-wrap gap-[4px_14px] text-12 text-gray-700">
                  {remSegments.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1.5">
                      <i aria-hidden className="w-2.5 h-2.5 rounded-[3px]" style={{ background: s.color }} />
                      {s.label}
                    </span>
                  ))}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-2 min-w-0">
              <span className="text-12 font-medium text-gray-700">Deadline timeline</span>
              <ol className="m-0 p-0 list-none flex flex-col">
                {rem.rows.map((r) => (
                  <li key={r.ap.id} className="relative pl-6 pb-3 last:pb-0">
                    <span aria-hidden className="absolute left-[5px] top-3 bottom-0 w-px bg-[#E2E8F0] [li:last-child>&]:hidden" />
                    <span aria-hidden className="absolute left-0 top-1.5 w-[11px] h-[11px] rounded-full border-2 border-white" style={{ background: REM_COLOR[r.kind], boxShadow: `0 0 0 1px ${REM_COLOR[r.kind]}` }} />
                    <Link
                      href={`/icofr/rpm/ap/${r.ap.id}`}
                      className={({ isHovered, isFocusVisible }) =>
                        cx('flex flex-wrap items-center gap-[2px_12px] p-2 -m-2 rounded-[10px] no-underline outline-none', isHovered && 'bg-[#F5F8FD]', isFocusVisible && 'shadow-focus')
                      }
                    >
                      <span className="flex-1 min-w-50 flex flex-col">
                        <b className="text-14 leading-[20px] font-medium text-ink">{r.ap.name}</b>
                        <span className="flex flex-wrap gap-[2px_12px] text-12 leading-[18px] text-gray-700 tabular-nums">
                          <span>{r.ap.id}</span>
                          <span className="text-gray-500">Category {r.ap.kategori}</span>
                        </span>
                      </span>
                      <span className="flex flex-col items-end">
                        <span className="text-12 font-medium text-ink tabular-nums">{r.ap.deadline ? formatDate(r.ap.deadline) : 'No deadline'}</span>
                        <span className="text-12 tabular-nums" style={{ color: r.kind === 'overdue' ? C.danger : r.kind === 'done' ? C.success : '#475569' }}>
                          {r.kind === 'done'
                            ? 'Completed'
                            : r.days == null
                              ? REM_LABEL[r.kind]
                              : r.days < 0
                                ? `${-r.days} days overdue`
                                : r.days === 0
                                  ? 'Due today'
                                  : `In ${r.days} days`}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ) : (
          <div className={cx(CARD, 'p-5 flex')}>
            <PanelState icon="nv-action" title="No action plan for this project" text="Action plans appear once recommendations from Matriks Defisiensi are agreed." />
          </div>
        )}
      </section>

      {testing && testing.rows.length > 0 && (
        <section aria-label="Control test results" className="flex flex-col gap-4">
          <SectionHead
            title="Control test results"
            side={
              <Link href={`/icofr/kkpa/${testing.kkpa.id}`} className={textLink}>
                Open KKPA {testing.kkpa.nomor}
                <Icon name="right" size={16} />
              </Link>
            }
          />
          <div className={cx(CARD, 'overflow-x-auto')}>
            <table className="w-full min-w-150 border-collapse text-14">
              <thead>
                <tr className="bg-[#F5F8FD]">
                  {['Control', 'ToD', 'ToE', 'Matriks Defisiensi'].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      title={i === 1 ? 'Test of Design' : i === 2 ? 'Test of Operating Effectiveness' : undefined}
                      className="py-2.5 px-4 text-start text-12 font-medium text-gray-700 border-b border-[#E2E8F0]"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {testing.rows.map((r) => (
                  <tr key={r.ctl} className="border-b border-[#EEF2F7] last:border-b-0">
                    <th scope="row" className="py-2.5 px-4 text-start font-normal">
                      <b className="font-semibold">{r.ctl}</b>
                      <div className="text-12 leading-[18px] text-gray-700 max-w-90">{r.name}</div>
                    </th>
                    <td className="py-2.5 px-4">
                      <ResultCell k={r.tod} />
                    </td>
                    <td className="py-2.5 px-4">
                      <ResultCell k={r.toe} />
                    </td>
                    <td className="py-2.5 px-4 text-12 font-medium tabular-nums">{r.findings.join(', ') || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
