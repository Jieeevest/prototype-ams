import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Button as AriaButton, Link, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { Icon } from '../../components/ui/Icon'
import { InlineSelect } from '../../components/ui/InlineSelect'
import { cx } from '../../lib/cx'
import { formatDate } from '../../lib/format'
import { lateCount, type TaskGroup, type TaskItem } from '../../lib/tasks'
import { collapse, EASE, grow } from './motion'

export interface TaskApp {
  id: string
  name: string
  icon: string
  groups: TaskGroup[]
}

const STATUS_STYLE: Record<string, string> = {
  'Not started': 'bg-gray-50 text-gray-700 [--dot:var(--color-gray-400)] shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
  'In progress': 'bg-brand-50 text-brand-700 [--dot:var(--color-brand-600)] shadow-[inset_0_0_0_1px_var(--color-brand-100)]',
  Draft: 'bg-gray-50 text-gray-700 [--dot:var(--color-gray-500)] shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
  'Need revision': 'bg-red-25 text-red-700 [--dot:var(--color-red-500)] shadow-[inset_0_0_0_1px_var(--color-red-200)]',
  'In review': 'bg-amber-25 text-amber-900 [--dot:var(--color-amber-400)] shadow-[inset_0_0_0_1px_var(--color-amber-100)]',
  Monitoring: 'bg-teal-50 text-teal-600 [--dot:var(--color-teal-600)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-teal-600)_20%,transparent)]',
  Completed: 'bg-green-25 text-green-800 [--dot:var(--color-green-600)] shadow-[inset_0_0_0_1px_var(--color-green-100)]',
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cx(
        'shrink-0 inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-12 leading-[18px] font-medium whitespace-nowrap',
        STATUS_STYLE[status] ?? STATUS_STYLE.Draft,
      )}
    >
      <i aria-hidden className="w-1.5 h-1.5 rounded-full bg-[var(--dot)]" />
      {status}
    </span>
  )
}

function CountChip({ n, active }: { n: number; active?: boolean }) {
  return (
    <span
      className={cx(
        'min-w-5 h-5 px-1.5 rounded-full text-12 leading-[20px] font-medium text-center tabular-nums',
        active ? 'bg-brand-600 text-white' : 'bg-line text-gray-700',
      )}
    >
      {n}
    </span>
  )
}

type TabId = 'all' | 'progress' | 'monitoring' | 'draft' | 'completed'
const TABS: Array<{ id: TabId; label: string; statuses?: string[] }> = [
  { id: 'all', label: 'All' },
  { id: 'progress', label: 'In progress', statuses: ['In progress', 'Not started', 'Need revision'] },
  { id: 'monitoring', label: 'Monitoring', statuses: ['Monitoring'] },
  { id: 'draft', label: 'Draft', statuses: ['Draft'] },
  { id: 'completed', label: 'Completed' },
]

type SortId = 'urgent' | 'due' | 'name'
const SORTS = [
  { id: 'urgent', label: 'Most urgent' },
  { id: 'due', label: 'Due date' },
  { id: 'name', label: 'Name' },
]

const PREVIEW = 3
const FAR = Number.MAX_SAFE_INTEGER

const itemsOf = (g: TaskGroup, tab: TabId) => {
  if (tab === 'completed') return g.completed
  const statuses = TABS.find((t) => t.id === tab)?.statuses
  return statuses ? g.open.filter((t) => statuses.includes(t.status)) : g.open
}

const urgency = (t: TaskItem) => {
  if (t.dueIn == null) return FAR
  return t.dueKind === 'deadline' ? t.dueIn : t.dueIn + 1e6
}

function sortItems(items: TaskItem[], sort: SortId) {
  const list = [...items]
  if (sort === 'name') return list.sort((a, b) => a.title.localeCompare(b.title))
  if (sort === 'due') return list.sort((a, b) => (a.dueIn ?? FAR) - (b.dueIn ?? FAR))
  return list.sort((a, b) => urgency(a) - urgency(b))
}

function sortGroups(groups: Array<{ g: TaskGroup; items: TaskItem[] }>, sort: SortId) {
  const first = (items: TaskItem[], rank: (t: TaskItem) => number) => Math.min(FAR, ...items.map(rank))
  if (sort === 'name') return groups.sort((a, b) => a.g.label.localeCompare(b.g.label))
  if (sort === 'due') return groups.sort((a, b) => first(a.items, (t) => t.dueIn ?? FAR) - first(b.items, (t) => t.dueIn ?? FAR))
  return groups.sort((a, b) => lateCount(b.g) - lateCount(a.g) || first(a.items, urgency) - first(b.items, urgency))
}

function DueText({ item }: { item: TaskItem }) {
  if (item.dueIn == null || !item.due) return null
  const n = item.dueIn
  const date = formatDate(item.due)
  const milestone = item.dueKind === 'milestone'
  const text = milestone
    ? n < 0
      ? `Milestone passed ${date}`
      : `Milestone ${date}`
    : n < 0
      ? `${-n} days late`
      : n === 0
        ? 'Due today'
        : n <= 7
          ? `Due in ${n} days`
          : `Due ${date}`
  const tone = milestone ? (n < 0 ? 'text-amber-600' : 'text-gray-700') : n < 0 ? 'text-red-700 font-medium' : n <= 7 ? 'text-amber-600 font-medium' : 'text-gray-700'
  return (
    <span
      title={milestone ? 'Taken from the MAPA schedule, not a deadline on the document' : `Deadline ${date}`}
      className={cx('shrink-0 text-12 leading-[18px] tabular-nums max-[640px]:hidden', tone)}
    >
      {text}
    </span>
  )
}

function TaskRow({ item }: { item: TaskItem }) {
  return (
    <motion.li layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="border-t border-line first:border-t-0">
      <Link
        href={item.href}
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'flex items-center gap-3 py-2.5 pr-3 pl-4 text-ink no-underline outline-none transition-[background-color] duration-120',
            isHovered && 'bg-[#f7f9fc]',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <span aria-hidden className="shrink-0 grid place-items-center w-7 h-7 rounded-md bg-[#f4f6fa] text-gray-500">
          <Icon name="file" size={14} />
        </span>
        <span className="flex-1 min-w-0 flex flex-col">
          <b title={item.title} className="text-14 leading-[20px] font-medium text-ink overflow-hidden text-ellipsis whitespace-nowrap">
            {item.title}
          </b>
          <span className="flex gap-3 min-w-0 text-12 leading-[18px] text-gray-700 tabular-nums whitespace-nowrap">
            <span className="shrink-0">{item.sub}</span>
            {item.ref && <span className="min-w-0 overflow-hidden text-ellipsis text-gray-500">{item.ref}</span>}
          </span>
        </span>
        <DueText item={item} />
        <StatusBadge status={item.status} />
        <span aria-hidden className="shrink-0 text-gray-400">
          <Icon name="right" size={16} />
        </span>
      </Link>
    </motion.li>
  )
}

function Chevron({ open }: { open: boolean }) {
  return (
    <span aria-hidden className={cx('inline-flex transition-[transform] duration-150', open ? '[transform:rotate(180deg)]' : 'transform-none')}>
      <Icon name="chev" size={16} />
    </span>
  )
}

const toggleClass = ({ isHovered, isFocusVisible }: { isHovered: boolean; isFocusVisible: boolean }) =>
  cx(
    'shrink-0 grid place-items-center w-8 h-8 p-0 border-0 rounded-lg text-gray-700 cursor-pointer outline-none',
    isHovered ? 'bg-canvas' : 'bg-transparent',
    isFocusVisible && 'shadow-focus',
  )

function GroupCard({ group, items }: { group: TaskGroup; items: TaskItem[] }) {
  const [open, setOpen] = useState(true)
  const [all, setAll] = useState(false)
  const late = lateCount(group)
  const shown = all ? items : items.slice(0, PREVIEW)
  const pct = group.total ? Math.round((100 * group.done) / group.total) : 0
  return (
    <article className="flex flex-col overflow-hidden rounded-[10px] border border-line-strong bg-white">
      <header className={cx('flex items-center gap-3 py-3 pr-2 pl-4 bg-[#fafbfd]', open && 'border-b border-line')}>
        <span className="shrink-0 grid place-items-center w-9 h-9 rounded-[10px] bg-brand-50 text-brand-600">
          <Icon name={group.icon} size={18} />
        </span>
        <span className="flex-1 min-w-0 flex flex-col">
          <Link
            href={group.href}
            className={({ isHovered, isFocusVisible }) =>
              cx('self-start text-14 leading-[20px] font-semibold text-ink outline-none rounded-sm', isHovered ? 'underline' : 'no-underline', isFocusVisible && 'shadow-focus')
            }
          >
            {group.label}
          </Link>
          <span className="text-12 leading-[18px] text-gray-700 tabular-nums">
            {group.open.length ? `${group.open.length} to do` : 'Nothing to do'}
            {group.inReview > 0 && `, ${group.inReview} in review`}
          </span>
        </span>
        {late > 0 && (
          <span className="shrink-0 inline-flex items-center h-6 px-2 rounded-md bg-red-25 text-red-700 text-12 font-medium shadow-[inset_0_0_0_1px_var(--color-red-200)]">
            {late} overdue
          </span>
        )}
        <div
          role="progressbar"
          aria-label={`${group.label} complete`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="w-[24%] max-[640px]:hidden h-1.5 rounded-full bg-line overflow-hidden"
        >
          <motion.div {...grow(pct)} className={cx('h-full rounded-full', pct === 100 ? 'bg-green-600' : 'bg-brand-600')} />
        </div>
        <span title={`${group.done} of ${group.total} complete`} className="w-10 text-end text-14 leading-[20px] font-semibold tabular-nums">
          {pct}%
        </span>
        <AriaButton aria-label={`${open ? 'Collapse' : 'Expand'} ${group.label}`} aria-expanded={open} onPress={() => setOpen(!open)} className={toggleClass}>
          <Chevron open={open} />
        </AriaButton>
      </header>
      <AnimatePresence initial={false}>
      {open && (
        <motion.div {...collapse} className="flex flex-col overflow-hidden">
          <ul className="m-0 p-0 list-none flex flex-col">
            <AnimatePresence initial={false}>
              {shown.map((t) => (
                <TaskRow key={t.id} item={t} />
              ))}
            </AnimatePresence>
          </ul>
          {items.length > PREVIEW && (
            <AriaButton
              onPress={() => setAll(!all)}
              className={({ isHovered, isFocusVisible }) =>
                cx(
                  'self-stretch flex items-center justify-center gap-1 h-9 m-0 p-0 border-0 border-t border-line bg-transparent font-sans text-12 font-semibold text-brand-600 cursor-pointer outline-none',
                  isHovered && 'bg-[#f7f9fc]',
                  isFocusVisible && 'shadow-focus',
                )
              }
            >
              {all ? 'Show less' : `Show all ${items.length}`}
            </AriaButton>
          )}
        </motion.div>
      )}
      </AnimatePresence>
    </article>
  )
}

function AppSection({ app, groups, count }: { app: TaskApp; groups: Array<{ g: TaskGroup; items: TaskItem[] }>; count: number }) {
  const [open, setOpen] = useState(true)
  return (
    <section aria-label={app.name} className="flex flex-col gap-2">
      <header className="flex items-center gap-2 pt-1">
        <span className="shrink-0 grid place-items-center w-6 h-6 rounded-md bg-brand-900 text-white">
          <Icon name={app.icon} size={14} />
        </span>
        <h3 className="m-0 text-14 leading-[20px] font-semibold text-ink">{app.name}</h3>
        <CountChip n={count} />
        <span aria-hidden className="flex-1 h-px bg-line-strong" />
        <AriaButton aria-label={`${open ? 'Collapse' : 'Expand'} ${app.name}`} aria-expanded={open} onPress={() => setOpen(!open)} className={toggleClass}>
          <Chevron open={open} />
        </AriaButton>
      </header>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div {...collapse} className="flex flex-col gap-2 overflow-hidden">
            {groups.map(({ g, items }) => (
              <GroupCard key={g.id} group={g} items={items} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

export function Tasklist({ apps, roleName }: { apps: TaskApp[]; roleName: string }) {
  const [tab, setTab] = useState<TabId>('all')
  const [sort, setSort] = useState<SortId>('urgent')
  const countOf = (id: TabId) => apps.reduce((n, a) => n + a.groups.reduce((m, g) => m + itemsOf(g, id).length, 0), 0)
  const open = countOf('all')
  const late = apps.reduce((n, a) => n + a.groups.reduce((m, g) => m + lateCount(g), 0), 0)
  const sections = apps
    .map((a) => {
      const groups = sortGroups(
        a.groups.map((g) => ({ g, items: sortItems(itemsOf(g, tab), sort) })).filter((x) => x.items.length),
        sort,
      )
      return { app: a, groups, count: groups.reduce((n, x) => n + x.items.length, 0) }
    })
    .filter((s) => s.groups.length)
  const tabLabel = TABS.find((t) => t.id === tab)!.label.toLowerCase()
  return (
    <section aria-labelledby="my-tasks" className="flex flex-col gap-4 min-w-0 p-5 max-[640px]:p-4 rounded-xl border border-line-strong bg-white shadow-card">
      <header className="flex flex-wrap items-center gap-3">
        <span className="shrink-0 grid place-items-center w-8 h-8 rounded-[10px] bg-brand-50 text-brand-600">
          <Icon name="task" size={18} />
        </span>
        <h2 id="my-tasks" className="m-0 text-16 leading-[24px] font-semibold tracking-[-.005em]">
          My tasks
        </h2>
        <span className="flex-1" />
        <span className="text-14 leading-[20px] text-gray-700 tabular-nums">
          <b className="font-semibold text-ink">{open}</b> open item{open === 1 ? '' : 's'}
          {late > 0 && (
            <>
              {', '}
              <b className="font-semibold text-red-700">{late} overdue</b>
            </>
          )}
        </span>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <ToggleButtonGroup
          aria-label="Task status"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[tab]}
          onSelectionChange={(keys) => setTab([...keys][0] as TabId)}
          className="flex flex-wrap gap-0.5 p-1 rounded-[10px] bg-[#f4f6fa] shadow-[inset_0_0_0_1px_var(--color-line)]"
        >
          {TABS.map((t) => (
            <ToggleButton
              key={t.id}
              id={t.id}
              className={({ isSelected, isHovered, isFocusVisible }) =>
                cx(
                  'relative inline-flex items-center gap-1.5 h-8 px-3 border-0 rounded-lg bg-transparent font-sans text-14 font-medium cursor-pointer outline-none transition-[color] duration-120',
                  isSelected ? 'text-brand-700' : isHovered ? 'text-ink' : 'text-gray-700',
                  isFocusVisible && 'shadow-focus',
                )
              }
            >
              {({ isSelected }) => (
                <>
                  {isSelected && (
                    <motion.span
                      layoutId="task-tab"
                      aria-hidden
                      transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-card"
                    />
                  )}
                  <span className="relative inline-flex items-center gap-1.5">
                    {t.label}
                    <CountChip n={countOf(t.id)} active={isSelected} />
                  </span>
                </>
              )}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <span className="flex-1" />
        <span className="inline-flex items-center gap-1.5 text-gray-700">
          <Icon name="lv-sort" size={16} />
          <InlineSelect label="Sort" value={sort} onChange={(v) => setSort(v as SortId)} options={SORTS} />
        </span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${tab}-${sort}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: EASE }}
          className="flex flex-col gap-4"
        >
          {sections.length ? (
            sections.map((s) => <AppSection key={s.app.id} app={s.app} groups={s.groups} count={s.count} />)
          ) : (
            <p className="m-0 py-8 text-center text-14 leading-[20px] text-gray-700 rounded-[10px] border border-dashed border-line-strong">
              {tab === 'all' ? `Nothing assigned to ${roleName}.` : `No ${tabLabel} items.`}
            </p>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  )
}
