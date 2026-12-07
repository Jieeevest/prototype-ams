import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { MONTHS, MONTHS_SHORT } from '../../lib/format'

export const DAY_MS = 864e5

export const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS

export const dayToDate = (day: number) => new Date(day * DAY_MS)

export const dayMonth = (date: string) => `${+date.slice(8, 10)} ${MONTHS_SHORT[+date.slice(5, 7) - 1]}`

type Zoom = 'day' | 'week' | 'month'

export type PhaseKind = 'tod' | 'toe' | 'rem' | 'rep' | 'meet'

export interface GanttItem {
  name: string
  start?: string
  end?: string
}

export interface GanttPhase {
  name: string
  kind: PhaseKind
  label: string
  match: (name: string) => boolean
}

interface ScaleCell {
  from: number
  to: number
  label: string
  shade?: boolean
}

const DAY_WIDTH: Record<Exclude<Zoom, 'month'>, number> = { week: 18, day: 36 }

const NAME_WIDTH = 280

const STATUS_WIDTH = 148

const PHASE_KINDS: Array<[PhaseKind, string]> = [
  ['tod', 'Test of design'],
  ['toe', 'Test of operating effectiveness'],
  ['rem', 'Remediation'],
  ['rep', 'Impact and reporting'],
  ['meet', 'Meeting'],
]

const PHASE_BAR: Record<PhaseKind, string> = {
  meet: 'bg-ink',
  tod: 'bg-brand-500',
  toe: 'bg-brand-800',
  rem: 'bg-amber-400',
  rep: 'bg-green-500',
}

const PHASE_SUMMARY: Record<PhaseKind, string> = {
  meet: 'bg-line text-ink',
  tod: 'bg-brand-300 text-brand-900',
  toe: 'bg-brand-300 text-brand-900',
  rem: 'bg-amber-100 text-amber-900',
  rep: 'bg-green-100 text-green-800',
}

const PHASE_TRIANGLE: Record<PhaseKind, string> = {
  meet: 'border-b-ink',
  tod: 'border-b-brand-500',
  toe: 'border-b-brand-800',
  rem: 'border-b-amber-400',
  rep: 'border-b-green-500',
}

const milestoneKind = (name: string): PhaseKind =>
  /meeting/i.test(name)
    ? 'meet'
    : /rancangan/i.test(name)
      ? 'tod'
      : /operasi|DCP/i.test(name)
        ? 'toe'
        : /remediasi/i.test(name)
          ? 'rem'
          : 'rep'

const PHASE_GROUPS: Array<[string, (name: string) => boolean]> = [
  ['Persiapan', (name) => /entrance/i.test(name)],
  ['Pengujian Interim', (name) => /interim/i.test(name)],
  ['Remediasi', (name) => /remediasi/i.test(name)],
  ['Pengujian Year-end', (name) => /year-end|DCP/i.test(name)],
  ['Pelaporan', () => true],
]

const isoWeek = (day: number) => {
  const thursday = day - ((dayToDate(day).getUTCDay() + 6) % 7) + 3
  return Math.floor((thursday - Date.UTC(dayToDate(thursday).getUTCFullYear(), 0, 1) / DAY_MS) / 7) + 1
}

function timeScale(zoom: Zoom, from: number, to: number) {
  const months: ScaleCell[] = []
  for (let at = from; at < to; ) {
    const date = dayToDate(at)
    const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / DAY_MS
    months.push({
      from: at,
      to: next,
      label: zoom === 'month' ? MONTHS_SHORT[date.getUTCMonth()] : `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`,
    })
    at = next
  }
  if (zoom === 'month') {
    const quarters: ScaleCell[] = []
    months.forEach((cell) => {
      const date = dayToDate(cell.from)
      const label = `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`
      const lastQuarter = quarters[quarters.length - 1]
      if (lastQuarter?.label === label) lastQuarter.to = cell.to
      else quarters.push({ from: cell.from, to: cell.to, label })
    })
    return { top: quarters, bottom: months }
  }
  const weeks: ScaleCell[] = []
  for (let at = from; at < to; ) {
    const next = Math.min(at + 7 - ((dayToDate(at).getUTCDay() + 6) % 7), to)
    weeks.push({ from: at, to: next, label: `Week ${isoWeek(at)}` })
    at = next
  }
  if (zoom === 'week') return { top: months, bottom: weeks }
  const days: ScaleCell[] = []
  for (let at = from; at < to; at++) {
    const weekday = dayToDate(at).getUTCDay()
    days.push({ from: at, to: at + 1, label: String(dayToDate(at).getUTCDate()), shade: weekday === 0 || weekday === 6 })
  }
  return {
    top: weeks.map((cell) => ({ ...cell, label: `${cell.label} · ${MONTHS_SHORT[dayToDate(cell.from).getUTCMonth()]}` })),
    bottom: days,
  }
}

const elapsedShare = (start: number, end: number, today: number) =>
  today < start ? 0 : today > end ? 1 : (today - start + 1) / (end - start + 1)

function progressLabel(share: number, start: number, today: number) {
  if (share >= 1) return 'Done'
  if (share > 0) return `${Math.round(share * 100)}% elapsed`
  const ahead = start - today
  return ahead <= 60 ? `Starts in ${ahead} d` : 'Not started'
}

function piePath(share: number) {
  const angle = share * 2 * Math.PI
  const x = 10 + 8.5 * Math.sin(angle)
  const y = 10 - 8.5 * Math.cos(angle)
  return `M10 10 L10 1.5 A8.5 8.5 0 ${+(share > 0.5)} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`
}

export function ScheduleGantt({ items, phases }: { items: GanttItem[]; phases?: GanttPhase[] }) {
  const phaseOf = (name: string) => phases?.find((p) => p.match(name)) ?? phases?.[phases.length - 1]
  const kindOf = (name: string): PhaseKind =>
    phases ? (/meeting/i.test(name) ? 'meet' : (phaseOf(name)?.kind ?? 'rep')) : milestoneKind(name)
  const phaseGroups: Array<[string, (name: string) => boolean]> = phases
    ? phases.map((p) => [p.name, (name: string) => phaseOf(name) === p])
    : PHASE_GROUPS
  const legend: Array<[PhaseKind, string]> = phases
    ? [...new Map<PhaseKind, string>([...phases.map((p): [PhaseKind, string] => [p.kind, p.label]), ['meet', 'Meeting']])]
    : PHASE_KINDS
  const [zoom, setZoom] = useState<Zoom>('month')
  const [monthWidth, setMonthWidth] = useState(0)
  const [view, setView] = useState({ left: 0, width: 0 })
  const scroller = useRef<HTMLDivElement>(null)
  const measure = () => {
    const el = scroller.current
    if (el) setView({ left: el.scrollLeft, width: el.clientWidth - NAME_WIDTH - STATUS_WIDTH })
  }
  const dated = items
    .filter((x): x is Required<GanttItem> => !!(x.start && x.end))
    .sort((a, b) => a.start.localeCompare(b.start))
  const undated = items.filter((x) => !(x.start && x.end))
  const firstDate = dated[0]?.start ?? ''
  const lastDate = dated.reduce((latest, x) => (x.end > latest ? x.end : latest), firstDate)
  const origin = firstDate ? Date.UTC(+firstDate.slice(0, 4), +firstDate.slice(5, 7) - 1, 1) / DAY_MS : 0
  const limit = lastDate ? Date.UTC(+lastDate.slice(0, 4), +lastDate.slice(5, 7), 1) / DAY_MS : 0
  const total = Math.max(1, limit - origin)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || zoom !== 'month') return
    const observer = new ResizeObserver(() => setMonthWidth((el.clientWidth - NAME_WIDTH - STATUS_WIDTH) / total))
    observer.observe(el)
    return () => observer.disconnect()
  }, [zoom, total])
  const dayWidth = zoom === 'month' ? monthWidth : DAY_WIDTH[zoom]
  useEffect(() => {
    const el = scroller.current
    if (el && firstDate) el.scrollLeft = zoom === 'month' ? 0 : Math.max(0, (dayNumber(firstDate) - origin) * dayWidth - 24)
    measure()
  }, [zoom, firstDate, origin, dayWidth])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  const scrollTo = (day: number) =>
    scroller.current?.scrollTo({ left: Math.max(0, (day - origin) * dayWidth - 24), behavior: 'smooth' })
  if (!dated.length) return <p className="m-0 text-12 leading-[16px] text-gray-700 tabular-nums">No milestone scheduled yet.</p>
  const { top, bottom } = timeScale(zoom, origin, limit)
  const pos = (day: number) => `${(((day - origin) / total) * 100).toFixed(3)}%`
  const size = (days: number) => `${((days / total) * 100).toFixed(3)}%`
  const today = dayNumber(new Date().toISOString().slice(0, 10))
  const todayShown = today >= origin && today < limit
  const usedKinds = new Set(dated.map((x) => kindOf(x.name)))
  const widthStyle = zoom === 'month' ? undefined : { width: total * dayWidth, flex: 'none' as const }
  const virtual = zoom !== 'month' && view.width > 0
  const groups = phaseGroups.map(([name]) => ({ name, list: [] as Array<Required<GanttItem>> }))
  dated.forEach((x) => groups[Math.max(0, phaseGroups.findIndex(([, match]) => match(x.name)))].list.push(x))
  const shownGroups = groups.filter((g) => g.list.length)
  const keyDates = [
    ...dated.filter((x) => x.start === x.end).map((x) => ({ at: dayNumber(x.start), label: x.name, now: false })),
    ...(todayShown ? [{ at: today, label: 'Today', now: true }] : []),
  ]
  const gridLines = (
    <span aria-hidden className="absolute inset-0 pointer-events-none">
      {bottom.map((cell) => (
        <i
          key={cell.from}
          className={cx(
            'absolute top-0 bottom-0 border-l [border-left-style:dotted] border-l-line-strong',
            cell.shade && 'bg-gray-25',
          )}
          style={{ left: pos(cell.from), width: cell.shade ? size(cell.to - cell.from) : undefined }}
        />
      ))}
      {todayShown && (
        <i
          className="absolute top-0 bottom-0 border-l-2 [border-left-style:dashed] border-l-brand-500 -ml-px"
          style={{ left: pos(today + 0.5) }}
        />
      )}
    </span>
  )
  const progress = (share: number, label: string): ReactNode => (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden className="shrink-0 text-gray-400">
        <circle
          cx={10}
          cy={10}
          r={8.5}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          className={cx(share >= 1 ? 'text-green-500' : 'text-gray-400')}
        />
        {share > 0 && share < 1 && <path d={piePath(share)} className="fill-brand-600" />}
        {share >= 1 && <circle cx={10} cy={10} r={8.5} className="fill-green-500" />}
      </svg>
      <span className={cx('text-12 whitespace-nowrap', share >= 1 ? 'text-green-800 font-medium' : 'text-gray-700')}>
        {label}
      </span>
    </span>
  )
  return (
    <div className="flex flex-col gap-3 min-w-0 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-[8px_16px]">
        <ToggleButtonGroup
          aria-label="Zoom"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[zoom]}
          onSelectionChange={(keys) => setZoom([...keys][0] as Zoom)}
          className="flex gap-0.5 p-[3px] rounded-lg bg-line"
        >
          {(['day', 'week', 'month'] as const).map((id) => (
            <ToggleButton
              key={id}
              id={id}
              className={({ isSelected, isHovered, isFocusVisible }) =>
                cx(
                  'h-7 py-0 px-3 border-0 rounded-sm font-sans text-12 font-medium cursor-pointer outline-none',
                  isSelected ? 'bg-white' : 'bg-transparent',
                  isFocusVisible && 'shadow-focus',
                  isFocusVisible
                    ? isSelected
                      ? 'text-ink'
                      : isHovered
                        ? 'text-ink'
                        : 'text-gray-700'
                    : isSelected
                      ? 'text-ink shadow-card'
                      : isHovered
                        ? 'text-ink'
                        : 'text-gray-700',
                )
              }
            >
              {id[0].toUpperCase() + id.slice(1)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <ul aria-label="Legend" className="flex flex-wrap items-center gap-[8px_16px] m-0 p-0 list-none">
          {legend.filter(([kind]) => usedKinds.has(kind)).map(([kind, label]) => (
            <li key={kind} className="inline-flex items-center gap-2 text-12 text-ink">
              <i
                className={cx(
                  kind !== 'meet' ? 'w-4 h-1.5' : 'w-0 h-0',
                  kind === 'meet' &&
                    'border-l-5 [border-left-style:solid] border-l-transparent border-r-5 [border-right-style:solid] border-r-transparent border-b-8 [border-bottom-style:solid]',
                  kind !== 'meet' && 'rounded-[2px]',
                  kind === 'meet' ? PHASE_TRIANGLE[kind] : PHASE_BAR[kind],
                )}
              />
              {label}
            </li>
          ))}
        </ul>
      </div>
      <div
        ref={scroller}
        onScroll={measure}
        className="overflow-x-auto rounded-xl border border-line bg-white [overscroll-behavior-x:contain]"
        role="table"
        aria-label="Jadwal Audit"
      >
        <div role="row" className="flex min-w-full w-max bg-gray-25 border-b border-b-line-strong">
          <span
            role="columnheader"
            className="sticky z-2 flex-none bg-inherit left-0 w-70 flex flex-col justify-center py-0 px-4 border-r border-r-line min-w-0 text-12 font-semibold text-gray-700"
          >
            Phase and milestone
          </span>
          <div aria-hidden className="relative flex-1 min-w-0" style={widthStyle}>
            {[top, bottom].map((cells, row) => (
              <div key={row} className={cx('relative h-6.5', row === 0 && 'border-b border-b-line')}>
                {cells.map((cell) => (
                  <span
                    key={cell.from}
                    className={cx(
                      'absolute top-0 bottom-0 flex items-center justify-center whitespace-nowrap tabular-nums text-12',
                      row === 0 ? 'font-semibold text-ink' : 'overflow-hidden text-gray-700 border-l border-l-line',
                      cell.shade && 'bg-canvas',
                    )}
                    style={{ left: pos(cell.from), width: size(cell.to - cell.from) }}
                  >
                    <span className={row === 0 && zoom !== 'month' ? 'sticky left-72 right-39' : undefined}>{cell.label}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
          <span
            role="columnheader"
            className="sticky z-2 flex-none bg-inherit right-0 w-37 flex items-center py-0 px-3 border-l border-l-line text-12 font-semibold text-gray-700"
          >
            Status
          </span>
        </div>
        {shownGroups.map((group, groupIndex) => {
          const start = Math.min(...group.list.map((x) => dayNumber(x.start)))
          const end = Math.max(...group.list.map((x) => dayNumber(x.end)))
          const length = end - start + 1
          const share =
            group.list.reduce(
              (sum, x) => sum + elapsedShare(dayNumber(x.start), dayNumber(x.end), today) * (dayNumber(x.end) - dayNumber(x.start) + 1),
              0,
            ) / group.list.reduce((sum, x) => sum + dayNumber(x.end) - dayNumber(x.start) + 1, 0)
          const kind = kindOf((group.list.find((x) => kindOf(x.name) !== 'meet') ?? group.list[0]).name)
          return (
            <Fragment key={group.name}>
              <div
                role="row"
                className="flex min-w-full w-max min-h-10 border-t border-t-line-strong bg-white hover:bg-gray-25"
              >
                <span
                  role="rowheader"
                  className="sticky z-2 flex-none bg-inherit left-0 w-70 flex flex-col justify-center py-0 px-4 border-r border-r-line min-w-0"
                >
                  <span className="text-14 font-semibold text-ink">
                    <span className="font-normal text-gray-700 tabular-nums">{groupIndex + 1}.</span> {group.name}
                  </span>
                </span>
                <div
                  role="cell"
                  className="relative flex-1 min-w-0"
                  style={widthStyle}
                  title={`${group.name}: ${dayMonth(dayToDate(start).toISOString())} – ${dayMonth(dayToDate(end).toISOString())}, ${length} hari`}
                >
                  {gridLines}
                  {length > 1 && (
                    <span
                      className={cx(
                        'absolute top-1/2 flex items-center justify-center h-5.5 -mt-[11px] overflow-hidden rounded-[4px_0_0_4px] [clip-path:polygon(0_0,_calc(100%_-_8px)_0,_100%_50%,_calc(100%_-_8px)_100%,_0_100%)]',
                        PHASE_SUMMARY[kind],
                      )}
                      style={{ left: pos(start), width: size(length) }}
                    >
                      {length * dayWidth >= 64 && (
                        <span className="pr-2 text-12 font-semibold whitespace-nowrap tabular-nums">{length} hari</span>
                      )}
                    </span>
                  )}
                </div>
                <span
                  role="cell"
                  className="sticky z-2 flex-none bg-inherit right-0 w-37 flex items-center py-0 px-3 border-l border-l-line"
                >
                  {progress(share, progressLabel(share, start, today))}
                </span>
              </div>
              {group.list.map((x) => {
                const itemKind = kindOf(x.name)
                const itemStart = dayNumber(x.start)
                const itemEnd = dayNumber(x.end)
                const itemLength = itemEnd - itemStart + 1
                const itemShare = elapsedShare(itemStart, itemEnd, today)
                const range = x.start === x.end ? dayMonth(x.start) : `${dayMonth(x.start)} – ${dayMonth(x.end)}`
                const hiddenLeft = virtual && (itemEnd + 1 - origin) * dayWidth < view.left + 8
                const hiddenRight = virtual && (itemStart - origin) * dayWidth > view.left + view.width - 8
                return (
                  <div key={x.name} role="row" className="flex min-w-full w-max min-h-11 bg-white hover:bg-gray-25">
                    <span
                      role="rowheader"
                      className="sticky z-2 flex-none bg-inherit left-0 w-70 flex flex-col justify-center py-0 px-4 border-r border-r-line min-w-0 pl-9"
                    >
                      <span
                        title={x.name}
                        className="overflow-hidden text-ellipsis whitespace-nowrap text-12 leading-[18px] font-medium text-ink"
                      >
                        {x.name}
                      </span>
                      <span className="m-0 text-12 leading-[16px] text-gray-700 tabular-nums">
                        {range} · {itemLength} hari
                      </span>
                    </span>
                    <div
                      role="cell"
                      className="relative flex-1 min-w-0"
                      style={widthStyle}
                      title={`${x.name}\n${range} · ${itemLength} hari`}
                    >
                      {gridLines}
                      {itemLength === 1 ? (
                        <i
                          className={cx(
                            'absolute top-1/2 w-0 h-0 -mt-1.5 -ml-1.5 border-l-6 [border-left-style:solid] border-l-transparent border-r-6 [border-right-style:solid] border-r-transparent border-b-11 [border-bottom-style:solid]',
                            PHASE_TRIANGLE[itemKind],
                          )}
                          style={{ left: pos(itemStart + 0.5) }}
                        />
                      ) : (
                        <span
                          className={cx('absolute top-1/2 h-2 -mt-1 min-w-1 rounded-[2px]', PHASE_BAR[itemKind])}
                          style={{ left: pos(itemStart), width: size(itemLength) }}
                        />
                      )}
                      {(hiddenLeft || hiddenRight) && (
                        <button
                          type="button"
                          onClick={() => scrollTo(itemStart)}
                          className={cx(
                            'absolute top-1/2 z-1 py-px px-2 border border-line rounded-full bg-white shadow-card font-sans text-11 leading-[16px] font-medium text-ink hover:text-brand-600 whitespace-nowrap cursor-pointer',
                            hiddenRight ? '[transform:translate(-100%,_-50%)]' : '[transform:translateY(-50%)]',
                          )}
                          style={{ left: hiddenLeft ? view.left + 8 : view.left + view.width - 8 }}
                        >
                          {hiddenLeft ? `‹ ${dayMonth(x.start)}` : `${dayMonth(x.start)} ›`}
                        </button>
                      )}
                    </div>
                    <span
                      role="cell"
                      className="sticky z-2 flex-none bg-inherit right-0 w-37 flex items-center py-0 px-3 border-l border-l-line"
                    >
                      {progress(itemShare, progressLabel(itemShare, itemStart, today))}
                    </span>
                  </div>
                )
              })}
            </Fragment>
          )
        })}
        {keyDates.length > 0 && (
          <div role="row" className="flex min-w-full w-max min-h-16 border-t border-t-line-strong bg-gray-25">
            <span
              role="rowheader"
              className="sticky z-2 flex-none bg-inherit left-0 w-70 flex flex-col justify-center py-0 px-4 border-r border-r-line min-w-0 text-12 font-semibold text-gray-700"
            >
              Key dates
            </span>
            <div role="cell" className="relative flex-1 min-w-0" style={widthStyle}>
              {keyDates.map((k) => (
                <span
                  key={k.label}
                  className={cx(
                    'absolute top-2 flex flex-col whitespace-nowrap',
                    (k.at - origin) / total < 0.08 && 'items-start [transform:translateX(-6px)]',
                    (k.at - origin) / total < 0.08
                      ? ''
                      : (k.at - origin) / total > 0.85
                        ? 'items-end [transform:translateX(calc(6px_-_100%))]'
                        : 'items-center [transform:translateX(-50%)]',
                  )}
                  style={{ left: pos(k.at + 0.5) }}
                >
                  <i
                    className={cx(
                      'w-0 h-0 border-l-6 border-l-transparent border-r-6 border-r-transparent border-b-10',
                      k.now ? 'border-b-brand-500' : 'border-b-ink',
                    )}
                  />
                  <span className={cx('mt-0.5 text-12 font-medium', k.now ? 'text-brand-600' : 'text-ink')}>{k.label}</span>
                  <span className="text-11 text-gray-700 tabular-nums">{dayMonth(dayToDate(k.at).toISOString())}</span>
                </span>
              ))}
            </div>
            <span
              className="sticky z-2 flex-none bg-inherit right-0 w-37 flex items-center py-0 px-3 border-l border-l-line"
            />
          </div>
        )}
      </div>
      {undated.length > 0 && (
        <p className="m-0 py-2 px-3 rounded-lg bg-canvas text-12 text-gray-700">
          <b className="font-semibold text-ink">Not scheduled</b> {undated.map((x) => x.name).join(' · ')}
        </p>
      )}
    </div>
  )
}
