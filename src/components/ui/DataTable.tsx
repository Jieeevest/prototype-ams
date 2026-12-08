import { useState, type ReactNode } from 'react'
import {
  Button as AriaButton,
  Cell,
  Column,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Row,
  Table,
  TableBody,
  TableHeader,
  type Key,
  type SortDescriptor,
  type TableProps,
} from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Pager } from '../list/parts'
import { Button } from './Button'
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
  sortValue?: (row: T) => string | number
}

export interface RowAction {
  id: string
  label: string
  danger?: boolean
  disabledReason?: string
  onAction: () => void
}

export interface TableSelection<T> {
  selected: Key[]
  onChange: (keys: Key[]) => void
  disabledReason?: (row: T) => string | undefined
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
  searchText?: (row: T) => string
  searchLabel?: string
  pageSize?: number
  noun?: [string, string]
  selection?: TableSelection<T>
  bulk?: (keys: Key[]) => ReactNode
  rowActions?: (row: T) => RowAction[]
}

const FOCUS = 'shadow-[inset_0_0_0_2px_var(--color-brand-600)]'
const TH_DIVIDER =
  '[background-image:linear-gradient(var(--color-line-strong),var(--color-line-strong))] [background-size:1px_20px] [background-position:100%] [background-repeat:no-repeat]'

const compare = (a: string | number, b: string | number) =>
  typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'id', { numeric: true, sensitivity: 'base' })

export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  searchText,
  searchLabel,
  pageSize,
  noun = ['row', 'rows'],
  selection,
  bulk,
  rowActions,
  footer,
  ...rest
}: DataTableProps<T>) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortDescriptor | undefined>()
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const found = searchText && terms.length ? rows.filter((r) => terms.every((t) => searchText(r).toLowerCase().includes(t))) : rows
  const sortCol = sort && columns.find((c) => c.id === sort.column)?.sortValue
  const sorted = sortCol
    ? [...found].sort((a, b) => compare(sortCol(a), sortCol(b)) * (sort?.direction === 'descending' ? -1 : 1))
    : found

  const keyOf = rowKey
  const selectable = selection ? sorted.filter((r) => !selection.disabledReason?.(r)) : []
  const picked = selection ? selection.selected.filter((k) => rows.some((r) => keyOf(r) === k)) : []
  const pickedHere = selectable.filter((r) => picked.includes(keyOf(r))).length
  const toggleAll = (on: boolean) => {
    if (!selection) return
    const here = selectable.map(keyOf)
    selection.onChange(on ? [...new Set([...picked, ...here])] : picked.filter((k) => !here.includes(k)))
  }
  const cols: TableColumn<T>[] = [
    ...(selection
      ? [
          {
            id: '__pick',
            header: (
              <Checkbox
                slot={null}
                aria-label={terms.length ? `Select all ${selectable.length} matching` : `Select all ${selectable.length}`}
                isSelected={selectable.length > 0 && pickedHere === selectable.length}
                isIndeterminate={pickedHere > 0 && pickedHere < selectable.length}
                isDisabled={!selectable.length}
                onChange={toggleAll}
              />
            ),
            cell: (r: T) => {
              const k = keyOf(r)
              const why = selection.disabledReason?.(r)
              return (
                <span title={why}>
                  <Checkbox
                    slot={null}
                    aria-label={`Select ${String(k)}`}
                    isDisabled={!!why}
                    isSelected={picked.includes(k)}
                    onChange={(on) => selection.onChange(on ? [...picked, k] : picked.filter((x) => x !== k))}
                  />
                </span>
              )
            },
          },
        ]
      : []),
    ...columns.map((c, i) => ({
      ...c,
      isRowHeader: c.isRowHeader ?? (i === 0 && !columns.some((x) => x.isRowHeader)),
      allowsSorting: c.allowsSorting ?? !!c.sortValue,
    })),
    ...(rowActions
      ? [{ id: '__actions', header: 'Aksi', cell: (r: T) => <RowMenu actions={rowActions(r)} /> }]
      : []),
  ]

  const toolbar = (searchText || (selection && picked.length > 0)) && (
    <div className="flex flex-col gap-2">
      {searchText && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex-1 min-w-50 max-w-100 flex items-center gap-2 h-8 py-0 px-3 rounded-lg bg-white text-gray-700 shadow-[inset_0_0_0_1px_var(--color-line-strong)] focus-within:shadow-[inset_0_0_0_1px_var(--color-brand-300)]">
            <Icon name="search" size={16} />
            <input
              type="search"
              aria-label={searchLabel ?? `Search ${label}`}
              placeholder={searchLabel ?? 'Search'}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="flex-1 min-w-0 h-full p-0 border-0 bg-transparent font-sans text-14 text-ink outline-none placeholder:text-gray-700"
            />
          </label>
          {terms.length > 0 && (
            <span className="text-12 leading-[18px] text-gray-700 tabular-nums">
              {found.length} of {rows.length} {rows.length === 1 ? noun[0] : noun[1]}
            </span>
          )}
        </div>
      )}
      {selection && picked.length > 0 && (
        <div
          role="toolbar"
          aria-label={`${picked.length} selected`}
          className="sticky top-[calc(64px_+_8px)] z-10 flex flex-wrap items-center gap-2 py-2 px-3 rounded-lg bg-brand-50 shadow-[inset_0_0_0_1px_var(--color-brand-300)] font-sans"
        >
          <b className="text-14 leading-[20px] font-semibold text-ink tabular-nums">{picked.length} selected</b>
          <span className="flex-1" />
          {bulk?.(picked)}
          <Button size="sm" variant="ghost" onPress={() => selection.onChange([])}>
            Clear selection
          </Button>
        </div>
      )}
    </div>
  )

  const view = (page: T[], pager?: ReactNode) => (
    <TableView
      {...rest}
      label={label}
      columns={cols}
      rows={page}
      rowKey={rowKey}
      sortDescriptor={rest.sortDescriptor ?? sort}
      onSortChange={rest.onSortChange ?? setSort}
      footer={pager || footer ? (
        <>
          {footer}
          {pager}
        </>
      ) : undefined}
    />
  )
  const body = pageSize ? (
    <Pager rows={sorted} noun={noun} initialSize={pageSize} resetKey={q}>
      {(page, pager) => view(page, sorted.length > 10 ? pager : undefined)}
    </Pager>
  ) : (
    view(sorted)
  )
  if (!toolbar) return body
  return (
    <div className="flex flex-col gap-2 min-w-0">
      {toolbar}
      {body}
    </div>
  )
}

export function RowMenu({ actions }: { actions: RowAction[] }) {
  if (!actions.length) return null
  return (
    <MenuTrigger>
      <AriaButton
        aria-label="Row actions"
        className={({ isHovered, isFocusVisible, isPressed }) =>
          cx(
            'grid place-items-center w-8 h-8 p-0 border-0 rounded-lg text-gray-700 cursor-pointer outline-none',
            isHovered || isPressed ? 'bg-canvas' : 'bg-transparent',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <Icon name="more" size={18} />
      </AriaButton>
      <Popover placement="bottom end" offset={4} className="min-w-50 max-w-80 bg-white border border-line-strong rounded-xl shadow-pop outline-none">
        <Menu
          aria-label="Row actions"
          disabledKeys={actions.filter((a) => a.disabledReason).map((a) => a.id)}
          onAction={(key) => actions.find((a) => a.id === key)?.onAction()}
          className="flex flex-col p-1 font-sans outline-none"
        >
          {actions.map((a) => (
            <MenuItem
              key={a.id}
              id={a.id}
              textValue={a.label}
              className={({ isFocused, isDisabled }) =>
                cx(
                  'flex flex-col py-1.5 px-2 rounded-lg text-14 leading-[20px] outline-none',
                  isDisabled ? 'text-gray-500 cursor-not-allowed' : cx('cursor-pointer', a.danger ? 'text-red-700' : 'text-ink'),
                  isFocused && 'bg-canvas',
                )
              }
            >
              {a.label}
              {a.disabledReason && <span className="text-12 leading-[18px] text-gray-700">{a.disabledReason}</span>}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}

function TableView<T>({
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
}: Omit<DataTableProps<T>, 'searchText' | 'searchLabel' | 'pageSize' | 'noun' | 'selection' | 'bulk' | 'rowActions'>) {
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
                  (col.id === '__pick' || col.id === '__actions') && 'w-10',
                  col.allowsSorting && 'cursor-pointer',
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
  if (!framed)
    return footer ? (
      <div className="flex flex-col">
        {table}
        <div className="flex items-center flex-wrap gap-3 pt-3 border-t border-line text-14 leading-[20px] text-gray-700">{footer}</div>
      </div>
    ) : (
      table
    )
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
