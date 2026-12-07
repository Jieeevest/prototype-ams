import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Button as AriaButton,
  Input,
  SearchField,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components'
import { cx } from '../../lib/cx'
import {
  applyQuery,
  buildFields,
  describeRule,
  display,
  distinct,
  facet,
  groupRows,
  isActive,
  parseSort,
  readStore,
  tester,
  toggleValue,
  toneOf,
  values,
  writeStore,
  type Field,
  type FieldSpec,
  type Match,
  type QueryState,
  type Rule,
} from '../../lib/query'
import { TONE_VARS } from '../../lib/tones'
import { DataTable, type TableColumn } from '../ui/DataTable'
import { Icon } from '../ui/Icon'
import { InlineSelect } from '../ui/InlineSelect'
import { StatusPill } from '../ui/StatusPill'
import { FilterPanel } from './FilterPanel'
import { ListCard, type CardSpec } from './ListCard'
import {
  COND_CHIP,
  condXClass,
  EmptyState,
  Highlight,
  KBD,
  linkBtnClass,
  Pager,
  Pill,
  primaryClass,
  segBtnClass,
  segClass,
  SortDirButton,
  toolClass,
} from './parts'

type Layout = 'grid' | 'rows' | 'table'

interface ListState extends QueryState {
  group: string
  layout: Layout
  mine: boolean
}

export interface SavedView {
  name: string
  q?: string
  rules?: Rule[]
  match?: Match
}

const STATE_KEY = 'ams-lv-state'
const VIEWS_KEY = 'ams-lv-views'
const CELL_CLAMP = 'line-clamp-2 max-w-90'

const LAYOUTS: Array<[Layout, string, string]> = [
  ['grid', 'lv-grid', 'Cards'],
  ['rows', 'lv-rows', 'Compact rows'],
  ['table', 'lv-table', 'Table'],
]

export interface ListViewProps<T> {
  id: string
  rows: T[]
  noun: [string, string]
  fields: FieldSpec<T>[]
  card: (row: T) => CardSpec
  href?: (row: T) => string | undefined
  rowKey?: (row: T) => string
  pins?: string[]
  text?: (row: T) => string
  empty?: string
  mine?: (row: T) => boolean
  waitLine?: (row: T) => ReactNode
  quick?: string
  sort?: string
  group?: string
  layout?: Layout
  views?: SavedView[]
}

export function ListView<T>(props: ListViewProps<T>) {
  const { id, rows, noun, card, href, pins = [], text, empty, mine, waitLine } = props
  const rowKey = props.rowKey ?? ((row: T) => String((row as { id?: unknown }).id))
  const F = useMemo(() => buildFields(props.fields), [props.fields])
  const quick = props.quick ?? (F.by.status ? 'status' : '')
  const [st, setSt] = useState<ListState>(() => {
    const saved = readStore<Partial<ListState>>('session', STATE_KEY)[id] ?? {}
    return {
      q: saved.q ?? '',
      rules: saved.rules ?? [],
      match: saved.match ?? 'all',
      sort: saved.sort ?? parseSort(props.sort),
      group: saved.group ?? props.group ?? '',
      layout: saved.layout ?? props.layout ?? 'grid',
      mine: false,
    }
  })
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [saved, setSaved] = useState<SavedView[]>(() => readStore<SavedView[]>('local', VIEWS_KEY)[id] ?? [])
  const [naming, setNaming] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const update = (patch: Partial<ListState>) =>
    setSt((prev) => {
      const next = { ...prev, ...patch }
      writeStore('session', STATE_KEY, id, {
        q: next.q,
        rules: next.rules,
        match: next.match,
        sort: next.sort,
        group: next.group,
        layout: next.layout,
      })
      return next
    })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const result = applyQuery(F, rows, st, text)
  const terms = result.tester.terms
  const shown = mine && st.mine ? result.rows.filter(mine) : result.rows
  const fac = quick ? facet(F, rows, st, quick, result.tester) : null
  const mineCount = mine ? rows.filter(mine).length : 0
  const active = st.rules.filter(isActive)
  const allViews = [...(props.views ?? []).map((v) => ({ v, saved: false })), ...saved.map((v) => ({ v, saved: true }))]
  const viewOn = (v: SavedView) =>
    (v.q ?? '') === st.q && (v.match ?? 'all') === st.match && JSON.stringify(v.rules ?? []) === JSON.stringify(active)
  const fieldOptions = (none?: string) => [
    ...(none ? [{ id: '', label: none }] : []),
    ...F.list.map((f) => ({ id: f.k, label: f.label })),
  ]
  const filterBy = (f: string, v: string) => update({ rules: toggleValue(st.rules, f, v) })
  const quickName = (F.by[quick] ?? F.list[0]).names[0]
  const head = st.sort[0]
  const summary: string[] = []
  if (head)
    summary.push(`sorted by ${st.sort.map((s) => `${F.by[s.f]?.label}${s.dir === 'desc' ? ' ↓' : ' ↑'}`).join(', then ')}`)
  if (st.group && F.by[st.group]) summary.push(`grouped by ${F.by[st.group].label}`)
  const clearAll = () => update({ q: '', rules: [], match: 'all', mine: false })

  const renderTable = (list: T[]) => {
    const specs = new Map(list.map((row) => [rowKey(row), card(row)]))
    const texts = (f: Field<T>, row: T) => values(f, row).map((v) => display(f, v))
    const echoesCard = (f: Field<T>) =>
      list.length > 0 &&
      list.every((row) => {
        const text = texts(f, row).join(', ')
        const spec = specs.get(rowKey(row))
        return text !== '' && (text === spec?.code || text === spec?.title)
      })
    return (
      <Pager rows={list} noun={noun}>
        {(page, footer) => (
          <DataTable
            label={noun[1]}
            framed
            footer={footer}
            rows={page}
            rowKey={rowKey}
            rowHref={href}
            empty={empty}
            columns={[
              {
                id: '__title',
                header: noun[0].charAt(0).toUpperCase() + noun[0].slice(1),
                isRowHeader: true,
                cell: (row: T) => {
                  const spec = specs.get(rowKey(row))
                  return (
                    <span className="flex flex-col gap-0.5 min-w-60 max-w-90">
                      <b title={spec?.title} className="font-semibold text-ink line-clamp-2">
                        <Highlight text={spec?.title ?? ''} terms={terms} />
                      </b>
                      {spec?.code && (
                        <span className="text-12 leading-[18px] text-gray-700 whitespace-nowrap tabular-nums">
                          <Highlight text={spec.code} terms={terms} />
                        </span>
                      )}
                    </span>
                  )
                },
              },
              ...F.list
                .filter((f) => !echoesCard(f))
                .map(
                  (f): TableColumn<T> => ({
                    id: f.k,
                    header: f.label,
                    align: f.type === 'number' ? 'end' : undefined,
                    nowrap: f.type === 'date' || f.type === 'number',
                    cell: (row: T) => {
                      if (f.tone || f.k === quick)
                        return (
                          <span className="flex flex-wrap gap-1">
                            {values(f, row).map((v) => (
                              <StatusPill key={String(v)} label={display(f, v)} tone={toneOf(f, v)} size="sm" />
                            ))}
                          </span>
                        )
                      const parts = texts(f, row)
                      if (parts.length > 2)
                        return (
                          <span title={parts.join(', ')} className={CELL_CLAMP}>
                            <Highlight text={parts.slice(0, 2).join(', ')} terms={terms} />
                            <span className="inline-block ml-1 py-0 px-2 rounded-full bg-canvas text-gray-700 text-12 leading-[18px] font-medium">
                              +{parts.length - 2}
                            </span>
                          </span>
                        )
                      const text = parts.join(', ') || '-'
                      const ref = parts.length === 1 && /^[A-Z0-9][A-Za-z0-9./-]{3,}$/.test(text)
                      return (
                        <span
                          title={text.length > 60 ? text : undefined}
                          className={cx(CELL_CLAMP, ref && 'whitespace-nowrap tabular-nums', text === '-' && 'text-gray-500')}
                        >
                          <Highlight text={text} terms={terms} />
                        </span>
                      )
                    },
                  }),
                ),
              ...(href
                ? [
                    {
                      id: '__go',
                      header: <span className="absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap">Open</span>,
                      cell: () => (
                        <span aria-hidden className="flex justify-center text-gray-400 [transform:rotate(-90deg)]">
                          <Icon name="chev" size={14} />
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Pager>
    )
  }
  const renderCards = (list: T[]) => (
    <div
      className={
        st.layout === 'rows'
          ? 'grid grid-cols-[minmax(0,1fr)] gap-2'
          : 'grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] max-[900px]:grid-cols-[minmax(0,1fr)] gap-3'
      }
    >
      {list.map((row, i) => (
        <ListCard
          key={rowKey(row)}
          i={i}
          spec={card(row)}
          row={row}
          F={F}
          href={href?.(row) ?? null}
          rows={st.layout === 'rows'}
          isMine={!!mine?.(row)}
          wait={waitLine?.(row)}
          terms={terms}
          onFilter={filterBy}
        />
      ))}
    </div>
  )
  const render = (list: T[]) => (st.layout === 'table' ? renderTable(list) : renderCards(list))

  const saveView = (e: FormEvent) => {
    e.preventDefault()
    if (!naming?.trim()) return
    const next = [...saved, { name: naming.trim(), q: st.q, rules: active, match: st.match }]
    setSaved(next)
    writeStore('local', VIEWS_KEY, id, next)
    setNaming(null)
  }

  return (
    <div className="flex flex-col gap-3 font-sans text-14 leading-[20px] text-gray-700">
      <div className="sticky max-[900px]:static top-[calc(64px_+_8px)] z-20 flex flex-row max-[900px]:flex-col items-center max-[900px]:items-stretch gap-2 p-1 bg-gray-25 border border-line rounded-xl">
        <div className="flex-1 min-w-0 flex flex-nowrap max-[900px]:flex-wrap items-stretch min-h-8 rounded-lg bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong),0_1px_2px_#181c210f] focus-within:shadow-[inset_0_0_0_1px_var(--color-brand-300)] overflow-hidden">
          <SearchField
            aria-label={`Search ${noun[1]}`}
            value={st.q}
            onChange={(q) => update({ q })}
            className="[flex:240px] max-[900px]:[flex:100%] min-w-0 flex items-center gap-2 h-8 py-0 px-3 rounded-lg bg-transparent text-gray-700"
          >
            {({ isEmpty }) => (
              <>
                <Icon name="search" size={16} />
                <Input
                  ref={searchRef}
                  placeholder={`Search ${noun[1]}, or type ${quickName}: to filter`}
                  spellCheck={false}
                  autoComplete="off"
                  className="flex-1 min-w-0 h-full p-0 border-0 outline-none bg-transparent font-sans text-14 text-ink placeholder:text-gray-700 [&::-webkit-search-cancel-button]:hidden"
                />
                {isEmpty ? (
                  <kbd className={KBD}>/</kbd>
                ) : (
                  <AriaButton
                    aria-label="Clear search"
                    className={({ isHovered }) =>
                      cx(
                        'grid place-items-center w-6 h-6 p-0 border-0 rounded-full cursor-pointer',
                        isHovered ? 'bg-line-strong text-ink' : 'bg-line text-gray-700',
                      )
                    }
                  >
                    <Icon name="x" size={14} />
                  </AriaButton>
                )}
              </>
            )}
          </SearchField>
          <div className="flex flex-wrap items-stretch">
            {pins.map((k) => {
              const f = F.by[k]
              const rule = st.rules.find((r) => r.f === k && r.op === 'in')
              const value = rule && rule.v.length === 1 ? (rule.v as string[])[0] : ''
              return (
                <InlineSelect
                  key={k}
                  joined
                  label={f.label}
                  value={value}
                  onChange={(v) =>
                    update({
                      rules: [...st.rules.filter((r) => r.f !== k || r.op !== 'in'), ...(v ? [{ f: k, op: 'in', v: [v] }] : [])],
                    })
                  }
                  options={[{ id: '', label: 'All' }, ...distinct(f, rows).map((d) => ({ id: d.v, label: `${d.l} (${d.n})` }))]}
                />
              )
            })}
            <ToggleButton isSelected={filtersOpen} onChange={setFiltersOpen} className={(s) => toolClass(s, false, true)}>
              <Icon name="lv-filter" size={16} />
              Filters
              {active.length > 0 && (
                <i className="min-w-5 h-5 py-0 px-1 rounded-full bg-brand-600 text-white not-italic text-12 leading-[20px] text-center">
                  {active.length}
                </i>
              )}
            </ToggleButton>
            <InlineSelect
              joined
              label="Sort"
              value={head?.f ?? ''}
              onChange={(k) => update({ sort: k ? [{ f: k, dir: head?.dir ?? 'asc' }, ...st.sort.slice(1)] : [] })}
              options={fieldOptions('Default order')}
            />
            <SortDirButton
              dir={head?.dir ?? 'asc'}
              off={!head}
              onFlip={() => update({ sort: st.sort.map((s, j) => (j === 0 ? { ...s, dir: s.dir === 'desc' ? 'asc' : 'desc' } : s)) })}
            />
            <InlineSelect joined label="Group" value={st.group} onChange={(group) => update({ group })} options={fieldOptions('None')} />
          </div>
        </div>
        <ToggleButtonGroup
          aria-label="Layout"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[st.layout]}
          onSelectionChange={(keys) => update({ layout: [...keys][0] as Layout })}
          className={segClass}
        >
          {LAYOUTS.map(([key, icon, label]) => (
            <ToggleButton key={key} id={key} aria-label={label} className={(s) => segBtnClass(s)}>
              <Icon name={icon} size={16} />
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>

      {filtersOpen && (
        <FilterPanel
          F={F}
          rows={rows}
          st={st}
          set={update}
          quickName={quickName}
          onDone={() => setFiltersOpen(false)}
          onSave={() => setNaming('')}
        />
      )}

      {(fac || mine) && (
        <div className="flex flex-col gap-2 py-3 px-4 bg-white border border-line rounded-2xl shadow-card">
          <div className="flex flex-wrap items-center gap-2 min-h-8">
            {fac && <span className="text-14 leading-[20px] font-medium text-gray-700">{fac.field.label}</span>}
            {mine && (
              <Pill
                on={st.mine}
                onPress={() => update({ mine: !st.mine })}
                label="Waiting on you"
                n={mineCount}
                icon="flag"
                warn={mineCount > 0}
                end
              />
            )}
          </div>
          {fac && (
            <div className="flex items-stretch gap-4">
              <AriaButton
                aria-pressed={!fac.picked.length}
                onPress={() => filterBy(quick, '')}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'flex flex-col items-start justify-start min-w-14 py-0 pl-0 pr-4 border-0 border-r border-line rounded-none bg-transparent font-sans text-start cursor-pointer outline-none',
                    isHovered && 'text-brand-600',
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                <b
                  className={cx(
                    'text-16 leading-[24px] font-semibold tabular-nums transition-[color] duration-200',
                    fac.picked.length > 0 ? 'text-gray-500' : 'text-ink',
                  )}
                >
                  {fac.total}
                </b>
                <span className="text-12 leading-[18px] text-gray-700">All</span>
              </AriaButton>
              <div className="flex-1 min-w-0 grid grid-cols-[minmax(88px,max-content)_minmax(0,1fr)_auto] gap-x-3 gap-y-0.5">
                {fac.values
                  .filter((v) => v.n)
                  .map((v) => {
                    const on = fac.picked.includes(v.v)
                    const dim = fac.picked.length > 0 && !on
                    return (
                      <AriaButton
                        key={v.v}
                        aria-pressed={on}
                        aria-label={`${fac.field.label}: ${v.l}, ${v.n} of ${fac.total} (${v.pct}%)`}
                        onPress={() => filterBy(quick, v.v)}
                        className={({ isHovered, isFocusVisible }) =>
                          cx(
                            'col-span-3 grid grid-cols-subgrid items-center min-h-7 px-1.5 -mx-1.5 border-0 rounded-md font-sans text-start cursor-pointer outline-none transition-[opacity,background-color] duration-200',
                            isHovered ? 'bg-canvas opacity-100' : cx('bg-transparent', dim && 'opacity-35'),
                            isFocusVisible && 'shadow-focus',
                            TONE_VARS[v.tone],
                          )
                        }
                      >
                        <span
                          className={cx(
                            'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-12 leading-[18px] text-ink',
                            on ? 'font-semibold' : 'font-medium',
                          )}
                        >
                          {v.l}
                        </span>
                        <span aria-hidden className={cx('block rounded-full bg-canvas overflow-hidden', on ? 'h-3' : 'h-2.5')}>
                          <span
                            className="block h-full rounded-full bg-[var(--t)] transition-[width] duration-400"
                            style={{ width: `${Math.max(v.pct, 2)}%` }}
                          />
                        </span>
                        <span className="inline-flex items-baseline justify-end gap-1.5 min-w-16 text-12 leading-[18px] text-gray-700 tabular-nums">
                          <b className="text-14 leading-[20px] font-semibold text-ink">{v.n}</b>
                          {v.pct}%
                        </span>
                      </AriaButton>
                    )
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {allViews.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-14 leading-[20px] font-medium text-gray-700">Views</span>
          {allViews.map(({ v, saved: isSaved }, i) => {
            const count = rows.filter(tester(F, { q: v.q ?? '', rules: v.rules ?? [], match: v.match ?? 'all' }, text).all).length
            const on = viewOn(v)
            return (
              <span
                key={`${v.name}-${i}`}
                className={cx(
                  'inline-flex items-center h-7 rounded-full',
                  on ? 'bg-brand-600 shadow-none' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
                )}
              >
                <AriaButton
                  aria-pressed={on}
                  onPress={() => update({ q: v.q ?? '', rules: v.rules ?? [], match: v.match ?? 'all' })}
                  className={({ isFocusVisible }) =>
                    cx(
                      'inline-flex items-center gap-1 h-full py-0 px-2.5 border-0 rounded-full bg-transparent font-sans text-12 font-medium cursor-pointer outline-none',
                      on ? 'text-white' : 'text-ink',
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  {v.name} <small className={cx('font-medium', on ? 'text-white' : 'text-gray-700')}>{count}</small>
                </AriaButton>
                {isSaved && (
                  <AriaButton
                    aria-label={`Delete view ${v.name}`}
                    onPress={() => {
                      const next = saved.filter((x) => x !== v)
                      setSaved(next)
                      writeStore('local', VIEWS_KEY, id, next)
                    }}
                    className={cx(
                      'grid place-items-center py-0 pr-2 pl-0 border-0 bg-transparent cursor-pointer',
                      on ? 'text-white' : 'text-gray-700',
                    )}
                  >
                    <Icon name="x" size={12} />
                  </AriaButton>
                )}
              </span>
            )
          })}
        </div>
      )}

      {(active.length > 0 || st.q || naming !== null) && (
        <div className="flex flex-wrap items-center gap-2">
          {st.q && (
            <span className={COND_CHIP}>
              <Icon name="search" size={12} />
              <b>Search</b> {st.q}
              <AriaButton aria-label="Clear search" onPress={() => update({ q: '' })} className={condXClass}>
                <Icon name="x" size={12} />
              </AriaButton>
            </span>
          )}
          {st.rules.map((rule, i) => {
            if (!isActive(rule)) return null
            const [label, desc] = describeRule(F, rule)
            return (
              <Fragment key={i}>
                {i > 0 && active.length > 1 && <span className="text-12 font-medium">{st.match === 'any' ? 'or' : 'and'}</span>}
                <span className={COND_CHIP}>
                  <b>{label}</b> {desc}
                  <AriaButton
                    aria-label="Remove this condition"
                    onPress={() => update({ rules: st.rules.filter((_, j) => j !== i) })}
                    className={condXClass}
                  >
                    <Icon name="x" size={12} />
                  </AriaButton>
                </span>
              </Fragment>
            )
          })}
          {naming === null ? (
            <AriaButton onPress={() => setNaming('')} className={linkBtnClass}>
              <Icon name="lv-save" size={14} />
              Save as view
            </AriaButton>
          ) : (
            <form className="inline-flex items-center gap-1" onSubmit={saveView}>
              <TextField aria-label="View name" value={naming} onChange={setNaming} autoFocus className="w-45">
                <Input
                  placeholder="Name this view"
                  className="w-full [box-sizing:border-box] h-7 py-0 px-2 border-0 rounded-lg shadow-field-focus font-sans text-12 outline-none"
                />
              </TextField>
              <AriaButton type="submit" className={linkBtnClass}>
                Save
              </AriaButton>
              <AriaButton onPress={() => setNaming(null)} className={linkBtnClass}>
                Cancel
              </AriaButton>
            </form>
          )}
          <AriaButton onPress={clearAll} className={linkBtnClass}>
            Clear all
          </AriaButton>
        </div>
      )}

      <div className="flex justify-between items-center flex-wrap gap-2 py-0 px-1">
        <span aria-live="polite">
          <b className="font-semibold text-ink">{shown.length}</b>
          {shown.length === rows.length ? '' : ` of ${rows.length}`} {noun[shown.length === 1 && shown.length === rows.length ? 0 : 1]}
          {summary.length ? ` · ${summary.join(' · ')}` : ''}
        </span>
        <span aria-hidden className="flex max-[900px]:hidden items-center gap-1 text-12">
          <kbd className={KBD}>/</kbd> search
        </span>
      </div>

      {rows.length ? (
        shown.length ? (
          st.group && F.by[st.group] ? (
            <div className="flex flex-col gap-5">
              {groupRows(F, shown, st.group).map((g) => (
                <section key={g.value} aria-label={`${F.by[st.group].label}: ${g.label}`}>
                  <header className="flex items-center gap-2 mb-3">
                    <span className={cx('inline-flex items-center gap-2', TONE_VARS[g.tone])}>
                      <i className="shrink-0 inline-block w-2 h-2 rounded-full bg-[var(--t)]" />
                      {F.by[st.group].label}: <b className="font-semibold text-ink">{g.label}</b>
                    </span>
                    <small className="min-w-5 py-0 px-1 rounded-full bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-12 leading-[20px] font-medium text-center">
                      {g.rows.length}
                    </small>
                    <hr className="flex-1 m-0 border-0 border-t border-line-strong" />
                  </header>
                  {render(g.rows)}
                </section>
              ))}
            </div>
          ) : (
            render(shown)
          )
        ) : (
          <EmptyState
            title={`No ${noun[1]} match`}
            text="Nothing fits the search and conditions above. Loosen one of them, or start over."
            action={
              <AriaButton onPress={clearAll} className={primaryClass}>
                Clear search and filters
              </AriaButton>
            }
          />
        )
      ) : (
        <EmptyState title="Nothing here yet" text={empty ?? `No ${noun[1]} yet.`} />
      )}
    </div>
  )
}
