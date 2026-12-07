import { cx } from '../../lib/cx'
import { Avatar } from '../ui/Avatar'
import { KpiStrip } from '../ui/Panels'
import { money } from './Budget'
import { dayNumber, type GanttItem } from './Gantt'
import type { ReactNode } from 'react'

export function MilestoneEditor({
  milestones,
  formatDate = (date) => date,
  periodLabel = 'Period',
  days = (n) => `${n} days`,
  renderRange,
}: {
  milestones: GanttItem[]
  formatDate?: (date: string) => string
  periodLabel?: string
  days?: (n: number) => string
  renderRange: (item: GanttItem, index: number) => ReactNode
}) {
  const starts = milestones.map((x) => x.start).filter((x): x is string => !!x).sort()
  const ends = milestones.map((x) => x.end).filter((x): x is string => !!x).sort()
  const first = starts.length ? dayNumber(starts[0]) : 0
  const last = ends.length ? dayNumber(ends[ends.length - 1]) : 0
  const span = Math.max(1, last - first + 1)
  return (
    <ol className="list-none m-0 p-0 border border-line rounded-lg overflow-hidden font-sans">
      {starts.length > 0 && (
        <li
          className={'grid items-center gap-[4px_20px] py-3 px-4 border-t-line grid-cols-[1fr_max-content_max-content] [grid-template-areas:"l_d_n"] border-t-0 bg-brand-100'}
        >
          <span className="[grid-area:l] text-14 leading-[20px] font-medium text-brand-800">{periodLabel}</span>
          <b className="[grid-area:d] text-14 leading-[20px] font-normal text-brand-800">
            {formatDate(starts[0])} – {formatDate(ends[ends.length - 1] ?? starts[0])}
          </b>
          <em className="[grid-area:n] min-w-[4.5em] text-right not-italic text-12 leading-[18px] font-medium text-brand-800">
            {days(span)}
          </em>
        </li>
      )}
      {milestones.map((x, i) => {
        const dated = !!(x.start && x.end)
        const length = x.start && x.end ? dayNumber(x.end) - dayNumber(x.start) + 1 : 0
        return (
          <li
            key={i}
            className={cx(
              'grid grid-cols-[max-content_minmax(64px,_1fr)_max-content] max-[720px]:grid-cols-[1fr_max-content] [grid-template-areas:"l_l_l"\n_______________________"d_t_n"] max-[720px]:[grid-template-areas:"l_l"\n_________________________"d_n"] items-center gap-[4px_20px] py-3 px-4 border-t-line',
              !(i !== 0 || starts.length) ? 'border-t-0' : 'border-t',
            )}
          >
            <span className="[grid-area:l] text-14 leading-[20px] font-medium text-ink">{x.name}</span>
            <div className="[grid-area:d] flex items-center gap-2">{renderRange(x, i)}</div>
            <span
              className={cx('[grid-area:t] relative block max-[720px]:hidden h-2 rounded-full', !dated ? 'bg-transparent' : 'bg-canvas')}
              title={dated ? days(length) : undefined}
            >
              {x.start && dated && (
                <s
                  className="absolute top-0 bottom-0 rounded-full bg-brand-600"
                  style={{
                    left: `${(((dayNumber(x.start) - first) / span) * 100).toFixed(2)}%`,
                    width: `${Math.max((length / span) * 100, 1.2).toFixed(2)}%`,
                  }}
                />
              )}
            </span>
            <b className="[grid-area:n] min-w-[4.5em] text-right text-12 leading-[18px] font-medium text-gray-700 tabular-nums">
              {dated ? days(length) : ''}
            </b>
          </li>
        )
      })}
    </ol>
  )
}

export function PeriodKpis({ days, budget, spent, mandays, people }: {
  days: number
  budget: number
  spent: number
  mandays?: number
  people: number
}) {
  return (
    <KpiStrip
      label="Jadwal dan sumber daya"
      items={[
        { label: 'Duration', value: days ? `${days} hari` : '-' },
        {
          label: 'Budget used',
          value: budget ? `${Math.round((spent / budget) * 100)}%` : '-',
          foot: budget ? `${money(spent)} of ${money(budget)}` : 'No plan yet',
          tone: 'green',
        },
        {
          label: 'Target mandays',
          value: mandays ?? '-',
          foot: mandays ? `${(mandays * 8).toLocaleString('id-ID')} manhours` : 'Not calculated',
          tone: 'deep',
        },
        { label: 'Team', value: `${people} orang`, tone: 'amber' },
      ]}
    />
  )
}

export interface ManningLevel {
  lvl: string
  pct: number
  md: number
  who: Array<{ name: string; jabatan?: string; controls?: number }>
}

const LEVEL_SWATCH = ['bg-brand-900', 'bg-brand-600', 'bg-brand-300']

export function ManningLevels({ levels, target }: { levels: ManningLevel[]; target: number }) {
  return (
    <div className="flex flex-col gap-3 font-sans">
      <div
        className="flex gap-0.5 h-3 rounded-full overflow-hidden"
        role="img"
        aria-label={levels.map((x) => `${x.lvl} ${x.md} mandays`).join(', ')}
      >
        {levels.map((x, i) => (
          <i key={x.lvl} className={cx('basis-0', LEVEL_SWATCH[i % 3])} style={{ flexGrow: Math.max(x.md, 1) }} />
        ))}
      </div>
      <ul className="flex flex-wrap items-center gap-[8px_16px] m-0 p-0 list-none">
        {levels.map((x, i) => (
          <li key={x.lvl} className="inline-flex items-center gap-2 text-12 leading-[18px] text-ink">
            <i className={cx('w-3 h-2 rounded-full', LEVEL_SWATCH[i % 3])} />
            {x.lvl} <b className="font-semibold text-ink">{x.md} md</b>{' '}
            <span className="m-0 text-12 leading-[18px] text-gray-700">{x.pct}%</span>
          </li>
        ))}
        <li className="inline-flex items-center gap-2 text-12 leading-[18px] text-ink ml-auto">
          Target <b className="font-semibold text-ink">{target} mandays</b>
        </li>
      </ul>
      <ul className="grid grid-cols-[repeat(auto-fill,_minmax(220px,_1fr))] gap-3 m-0 p-0 list-none">
        {levels.flatMap((level, i) =>
          (level.who.length ? level.who : [null]).map((person, index) =>
            person ? (
              <li
                key={`${level.lvl}-${person.name}`}
                className="flex flex-col items-start gap-3 p-4 rounded-xl border border-line bg-white"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Avatar name={person.name} />
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <b className="text-14 leading-[20px] font-medium text-ink">{person.name}</b>
                    {person.jabatan && person.jabatan !== level.lvl && (
                      <span className="text-12 leading-[18px] text-gray-700">{person.jabatan}</span>
                    )}
                  </span>
                </span>
                <span
                  className="inline-flex items-center gap-2 py-0.5 px-2 rounded-full bg-canvas text-12 leading-[18px] font-medium text-ink"
                >
                  <i className={cx('w-3 h-2 rounded-full', LEVEL_SWATCH[i % 3])} />
                  {level.lvl}
                </span>
                <span className="flex gap-4 text-12 leading-[18px] text-gray-700">
                  <span>
                    <b className="text-14 font-semibold text-ink tabular-nums">{Math.round(level.md / level.who.length)}</b> mandays
                  </span>
                  {person.controls !== undefined && (
                    <span>
                      <b className="text-14 font-semibold text-ink tabular-nums">{person.controls}</b> control
                      {person.controls === 1 ? '' : 's'}
                    </span>
                  )}
                </span>
              </li>
            ) : (
              <li
                key={`${level.lvl}-${index}`}
                className="flex flex-col items-start gap-3 p-4 rounded-xl border border-line bg-white justify-center border-dashed"
              >
                <span className="m-0 text-12 leading-[18px] text-gray-700">No {level.lvl} assigned</span>
              </li>
            ),
          ),
        )}
      </ul>
    </div>
  )
}
