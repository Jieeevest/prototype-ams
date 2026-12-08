import { cx } from '../../lib/cx'
import { Avatar } from '../ui/Avatar'
import { RowMenu, type RowAction } from '../ui/DataTable'
import { Callout } from '../ui/Panels'
import { StatusPill } from '../ui/StatusPill'

export interface TeamLeadItem {
  id: string
  role: string
  name: string
  jabatan?: string
  tag?: string
}

export interface TeamMember {
  id: string
  name: string
  jabatan?: string
  unit?: string
  controls: number
}

export function TeamLeads({ list }: { list: TeamLeadItem[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,_minmax(260px,_1fr))] gap-3 m-0 p-0 list-none font-sans">
      {list.map((p) => (
        <li key={p.id} className="flex items-center gap-3 min-w-0 py-3 px-4 rounded-xl bg-canvas">
          <Avatar name={p.name} size="md" />
          <span className="flex-1 flex flex-col min-w-0">
            <span className="text-12 leading-[18px] font-medium text-gray-700">{p.role}</span>
            <span className="flex items-center gap-2 min-w-0">
              <b className="text-14 leading-[20px] font-semibold text-ink overflow-hidden text-ellipsis whitespace-nowrap">{p.name}</b>
              {p.tag && <StatusPill label={p.tag} tone="blue" size="sm" />}
            </span>
            {p.jabatan && <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">{p.jabatan}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function TeamRoster({
  list,
  assigned,
  total,
  showUnit,
  empty,
  actions,
}: {
  list: TeamMember[]
  assigned: number
  total: number
  showUnit?: boolean
  empty: string
  actions?: (member: TeamMember) => RowAction[]
}) {
  const headers = ['Nama', ...(showUnit ? ['Unit kerja'] : []), 'Kontrol ditugaskan', 'Aksi']
  return (
    <>
      <h3 className="mt-2 mx-0 mb-0 font-sans text-14 leading-[20px] font-semibold text-ink">Anggota tim ({list.length})</h3>
      {list.length ? (
        <div className="rounded-xl border border-line overflow-hidden">
          <table className="w-full border-collapse font-sans text-14 leading-[20px]">
            <thead>
              <tr className="bg-canvas">
                {headers.map((h, i) => (
                  <th
                    key={i}
                    scope="col"
                    className={cx(
                      'py-2 px-4 text-start text-12 leading-[18px] font-medium text-gray-700 border-b border-line',
                      i === headers.length - 1 && 'w-16 text-end',
                      showUnit && i === 1 && 'max-[720px]:hidden',
                    )}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((e) => {
                const rowActions = actions?.(e) ?? []
                return (
                  <tr key={e.id} className="border-b border-line last:border-b-0">
                    <td className="py-3 px-4">
                      <span className="flex items-center gap-3 min-w-0">
                        <Avatar name={e.name} size="sm" />
                        <span className="flex flex-col min-w-0">
                          <span className="font-medium text-ink">{e.name}</span>
                          <span className="text-12 leading-[18px] text-gray-700">{e.jabatan || '-'}</span>
                        </span>
                      </span>
                    </td>
                    {showUnit && <td className="py-3 px-4 text-gray-700 max-[720px]:hidden">{e.unit || '-'}</td>}
                    <td className="py-3 px-4 text-ink tabular-nums">{e.controls}</td>
                    <td className="py-3 px-2 text-end">{rowActions.length > 0 && <RowMenu actions={rowActions} />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="m-0 py-6 px-4 rounded-xl border border-dashed border-line-strong text-center text-14 leading-[20px] text-gray-700">{empty}</p>
      )}
      {total - assigned > 0 && list.length > 0 && (
        <Callout tone="warn">{total - assigned} kontrol belum punya auditor. Tugaskan di bagian Penugasan.</Callout>
      )}
    </>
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
