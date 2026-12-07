import type { ReactNode } from 'react'
import { Cell, Column, Row, Table, TableBody, TableHeader, type Key, type TableProps } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Checkbox } from './Checkbox'
import { Icon } from './Icon'

export interface TableColumn<T> {
  id: string
  header: ReactNode
  cell: (row: T) => ReactNode
  align?: 'end'
  nowrap?: boolean
  isRowHeader?: boolean
  allowsSorting?: boolean
}

interface DataTableProps<T> extends Omit<TableProps, 'children' | 'className'> {
  label: string
  columns: TableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => Key
  empty?: ReactNode
  rowHref?: (row: T) => string | undefined
  framed?: boolean
  footer?: ReactNode
}

const FOCUS = 'shadow-[inset_0_0_0_2px_var(--color-brand-600)]'
const TH_DIVIDER =
  '[background-image:linear-gradient(var(--color-line-strong),var(--color-line-strong))] [background-size:1px_20px] [background-position:100%] [background-repeat:no-repeat]'

export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  empty = 'No data yet.',
  onRowAction,
  rowHref,
  framed,
  footer,
  ...rest
}: DataTableProps<T>) {
  const items = rows.map((row) => ({ id: rowKey(row), row }))
  const headerId = columns.some((c) => c.isRowHeader) ? undefined : columns[0]?.id
  const firstId = items[0]?.id
  const lastId = items[items.length - 1]?.id
  const firstCol = columns[0]?.id
  const lastCol = columns[columns.length - 1]?.id
  const interactive = !!(onRowAction || rowHref)
  const table = (
    <div className="overflow-x-auto">
      <Table
        aria-label={label}
        onRowAction={onRowAction}
        {...rest}
        className={cx(
          'w-full font-sans text-14 leading-[20px] outline-none',
          framed ? '[border-collapse:separate] [border-spacing:0]' : 'border-collapse',
        )}
      >
        <TableHeader columns={columns}>
          {(col) => (
            <Column
              id={col.id}
              isRowHeader={col.isRowHeader ?? col.id === headerId}
              allowsSorting={col.allowsSorting}
              className={({ isFocusVisible }) =>
                cx(
                  'text-14 leading-[20px] font-medium text-gray-700 px-3 first:pl-4 last:pr-4 whitespace-nowrap outline-none cursor-default',
                  framed ? 'bg-transparent py-3' : 'bg-white pt-3 pb-2 border-b border-line',
                  framed && col.id !== lastCol && TH_DIVIDER,
                  col.align === 'end' ? 'text-end' : 'text-start',
                  isFocusVisible && FOCUS,
                )
              }
            >
              {({ allowsSorting, sortDirection }) => (
                <span className="inline-flex items-center gap-1">
                  {col.header}
                  {allowsSorting && (
                    <span
                      className={cx(
                        'inline-flex transition-[transform,opacity] duration-120',
                        sortDirection === 'descending' ? 'transform-none' : '[transform:rotate(180deg)]',
                        !sortDirection && 'opacity-35',
                      )}
                    >
                      <Icon name="chev" size={12} />
                    </span>
                  )}
                </span>
              )}
            </Column>
          )}
        </TableHeader>
        <TableBody items={items} renderEmptyState={() => <div className="p-4 text-center text-gray-500">{empty}</div>}>
          {(item) => (
            <Row
              id={item.id}
              columns={columns}
              href={rowHref?.(item.row)}
              className={({ isHovered, isFocusVisible }) =>
                cx(
                  'outline-none transition-[background-color] duration-120',
                  interactive && isHovered && 'bg-canvas cursor-pointer [--row-bg:var(--color-canvas)]',
                  isFocusVisible && FOCUS,
                )
              }
            >
              {(col) => (
                <Cell
                  className={({ isFocusVisible }) =>
                    cx(
                      'px-3 first:pl-4 last:pr-4 align-middle font-normal text-ink outline-none',
                      framed ? 'py-2 h-11 bg-[var(--row-bg,_var(--color-white))]' : 'py-3',
                      framed || item.id !== lastId ? 'border-b border-line' : 'border-b-0',
                      framed && item.id === firstId && 'border-t border-t-line',
                      framed && item.id === firstId && col.id === firstCol && 'rounded-tl-xl',
                      framed && item.id === firstId && col.id === lastCol && 'rounded-tr-xl',
                      framed && item.id === lastId && col.id === firstCol && 'rounded-bl-xl',
                      framed && item.id === lastId && col.id === lastCol && 'rounded-br-xl',
                      col.align === 'end' && 'text-end tabular-nums',
                      col.nowrap && 'whitespace-nowrap',
                      isFocusVisible && FOCUS,
                    )
                  }
                >
                  {col.cell(item.row)}
                </Cell>
              )}
            </Row>
          )}
        </TableBody>
      </Table>
    </div>
  )
  if (!framed) return table
  return (
    <div className="overflow-hidden bg-gray-25 border border-line rounded-xl shadow-card">
      {table}
      {footer && <div className="flex items-center flex-wrap gap-3 py-3 px-4 text-14 leading-[20px] text-gray-700">{footer}</div>}
    </div>
  )
}

export function Muted({ children }: { children: ReactNode }) {
  return <div className="mt-0.5 text-12 leading-[18px] font-normal text-gray-700">{children}</div>
}

export function NameCode({ name, code }: { name: ReactNode; code: ReactNode }) {
  return (
    <>
      <b>{name}</b> <span className="text-12 font-normal text-gray-700 tracking-[.03em]">{code}</span>
    </>
  )
}

export function PickTable<T extends { id: string; name?: string }>({
  label,
  rows,
  columns,
  picked,
  onChange,
  empty,
}: {
  label: string
  rows: T[]
  columns: TableColumn<T>[]
  picked: string[]
  onChange: (ids: string[]) => void
  empty?: ReactNode
}) {
  const all = !!rows.length && rows.every((r) => picked.includes(r.id))
  return (
    <div className="flex flex-col gap-2 min-w-0">
      {rows.length > 1 && (
        <Checkbox
          isSelected={all}
          isIndeterminate={!all && rows.some((r) => picked.includes(r.id))}
          onChange={(on) =>
            onChange(on ? [...new Set([...picked, ...rows.map((r) => r.id)])] : picked.filter((id) => !rows.some((r) => r.id === id)))
          }
        >
          Pilih semua ({rows.length})
        </Checkbox>
      )}
      <DataTable
        label={label}
        rowKey={(r) => r.id}
        rows={rows}
        empty={empty}
        columns={[
          {
            id: 'pick',
            header: 'Pilih',
            isRowHeader: false,
            cell: (r) => (
              <Checkbox
                aria-label={`Pilih ${String(r.name ?? r.id)}`}
                isSelected={picked.includes(r.id)}
                onChange={(on) => onChange(on ? [...picked, r.id] : picked.filter((id) => id !== r.id))}
              />
            ),
          },
          ...columns.map((c, i) => ({ ...c, isRowHeader: i === 0 })),
        ]}
      />
    </div>
  )
}
