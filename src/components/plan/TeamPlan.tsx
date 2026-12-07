import { cx } from '../../lib/cx'
import { Avatar } from '../ui/Avatar'

export interface TeamMember {
  id: string
  name: string
  jabatan: string
  controls: number
}

export function TeamCards({ list, empty = 'No audit team member yet.' }: { list: TeamMember[]; empty?: string }) {
  if (!list.length) return <p className="text-12 leading-[18px] text-gray-700">{empty}</p>
  const max = Math.max(...list.map((e) => e.controls), 1)
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,_minmax(240px,_1fr))] gap-3 m-0 p-0 list-none font-sans">
      {list.map((e) => (
        <li key={e.id} className="flex flex-col gap-3 p-4 rounded-xl border border-line">
          <span className="flex items-center gap-3 min-w-0">
            <Avatar name={e.name} size="md" />
            <span className="flex flex-col min-w-0">
              <b className="text-14 leading-[20px] font-semibold text-ink">{e.name}</b>
              <span className="text-12 leading-[18px] text-gray-700">{e.jabatan}</span>
            </span>
          </span>
          <span className="flex items-center gap-3">
            <span className="flex-1 h-1.5 rounded-full bg-line overflow-hidden" aria-hidden>
              <span
                className={cx('block h-full rounded-full bg-brand-600', !e.controls && 'w-0')}
                style={{ width: `${(e.controls / max) * 100}%` }}
              />
            </span>
            <span className="text-12 leading-[18px] text-gray-700">
              {e.controls ? `${e.controls} control${e.controls === 1 ? '' : 's'}` : 'No control yet'}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function CoverageMatrix({
  rows,
  groupLabel,
  label,
}: {
  rows: Array<{ group: string; auditor: string }>
  groupLabel: string
  label: string
}) {
  const auditors = [...new Set(rows.map((e) => e.auditor))]
  const groups = [...new Set(rows.map((e) => e.group))]
  return (
    <div
      role="table"
      aria-label={label}
      className="grid gap-0.5 items-center font-sans"
      style={{ gridTemplateColumns: `minmax(160px, 1.4fr) repeat(${auditors.length}, minmax(72px, 1fr))` }}
    >
      <div role="row" className="contents">
        <span role="columnheader" className="text-12 leading-[18px] text-gray-700">
          {groupLabel}
        </span>
        {auditors.map((auditor) => (
          <span
            key={auditor}
            role="columnheader"
            title={auditor}
            className="flex items-center justify-center gap-1 pb-2 text-12 leading-[18px] text-ink"
          >
            <Avatar name={auditor} size="sm" />
            {auditor.split(' ')[0]}
          </span>
        ))}
      </div>
      {groups.map((group) => (
        <div key={group} role="row" className="contents">
          <span role="rowheader" className="pr-3 text-14 leading-[20px] text-ink">
            {group}
          </span>
          {auditors.map((auditor) => {
            const count = rows.filter((e) => e.group === group && e.auditor === auditor).length
            return (
              <span
                key={auditor}
                role="cell"
                aria-label={`${count} controls`}
                className={cx(
                  'grid place-items-center h-9 rounded-sm text-14 font-semibold',
                  count > 0 ? 'shadow-none' : 'shadow-[inset_0_0_0_1px_var(--color-line)]',
                  count > 1 ? 'bg-brand-600 text-white' : 'text-brand-600',
                  count > 1 ? '' : count > 0 ? 'bg-brand-100' : 'bg-gray-25',
                )}
              >
                {count || ''}
              </span>
            )
          })}
        </div>
      ))}
    </div>
  )
}
