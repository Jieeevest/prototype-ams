import { useState } from 'react'
import { Button as AriaButton, Link } from 'react-aria-components'
import { Icon } from '../../components/ui/Icon'
import { Section } from '../../components/ui/Panels'
import { Tag } from '../../components/ui/Tag'
import { cx } from '../../lib/cx'
import { formatDate } from '../../lib/format'
import { lateCount, soonCount, type TaskGroup, type TaskItem } from '../../lib/tasks'
import type { Tone } from '../../lib/tones'

export interface TaskApp {
  id: string
  name: string
  groups: TaskGroup[]
}

const STATUS_TONE: Record<string, Tone> = {
  'Not started': 'idle',
  'In progress': 'blue',
  Draft: 'grey',
  Returned: 'back',
  'In review': 'rev',
  Monitoring: 'amber',
}

const PREVIEW = 3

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
      className={cx('shrink-0 text-12 leading-[18px] tabular-nums', tone)}
    >
      {text}
    </span>
  )
}

function TaskRow({ item }: { item: TaskItem }) {
  return (
    <li>
      <Link
        href={item.href}
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'flex items-center gap-3 py-2 px-2 -mx-2 rounded-lg text-ink no-underline outline-none',
            isHovered && 'bg-canvas',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <span className="flex-1 min-w-0 flex flex-col">
          <b className="text-14 leading-[20px] font-medium overflow-hidden text-ellipsis whitespace-nowrap">{item.title}</b>
          <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">{item.sub}</span>
        </span>
        <DueText item={item} />
        <Tag label={item.status} tone={STATUS_TONE[item.status]} size="sm" />
      </Link>
    </li>
  )
}

function GroupCard({ group }: { group: TaskGroup }) {
  const [all, setAll] = useState(false)
  const late = lateCount(group)
  const soon = soonCount(group)
  const shown = all ? group.open : group.open.slice(0, PREVIEW)
  const pct = group.total ? Math.round((100 * group.done) / group.total) : 0
  return (
    <article className="flex flex-col gap-3 p-4 rounded-xl border border-line bg-white">
      <header className="flex items-center gap-3">
        <span className="shrink-0 grid place-items-center w-9 h-9 rounded-lg bg-brand-50 text-brand-600">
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
            {group.inReview > 0 && ` · ${group.inReview} in review`} · {group.done}/{group.total} complete
          </span>
        </span>
        {late > 0 && <Tag label={`${late} overdue`} tone="red" size="sm" />}
        {soon > 0 && <Tag label={`${soon} due this week`} tone="amber" size="sm" />}
      </header>
      <div
        role="progressbar"
        aria-label={`${group.label} complete`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 rounded-full bg-line overflow-hidden"
      >
        <div className="h-full rounded-full bg-green-600" style={{ width: `${pct}%` }} />
      </div>
      {shown.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col">
          {shown.map((t) => (
            <TaskRow key={t.id} item={t} />
          ))}
        </ul>
      )}
      {group.open.length > PREVIEW && (
        <AriaButton
          onPress={() => setAll(!all)}
          className={({ isHovered, isFocusVisible }) =>
            cx(
              'self-start inline-flex items-center gap-1 m-0 p-0 border-0 bg-transparent font-sans text-12 font-semibold text-brand-600 cursor-pointer outline-none rounded-sm',
              isHovered && 'underline',
              isFocusVisible && 'shadow-focus',
            )
          }
        >
          {all ? 'Show less' : `Show all ${group.open.length}`}
        </AriaButton>
      )}
    </article>
  )
}

const byUrgency = (a: TaskGroup, b: TaskGroup) => lateCount(b) - lateCount(a) || b.open.length - a.open.length

export function Tasklist({ apps, roleName }: { apps: TaskApp[]; roleName: string }) {
  const withWork = apps.filter((a) => a.groups.length)
  const open = withWork.reduce((n, a) => n + a.groups.reduce((m, g) => m + g.open.length, 0), 0)
  const late = withWork.reduce((n, a) => n + a.groups.reduce((m, g) => m + lateCount(g), 0), 0)
  return (
    <Section
      title="My tasks"
      actions={
        <span className="text-12 leading-[18px] text-gray-700 tabular-nums">
          {open} open item{open === 1 ? '' : 's'}
          {late > 0 && <b className="font-semibold text-red-700"> · {late} overdue</b>}
        </span>
      }
    >
      {withWork.length ? (
        withWork.map((a) => (
          <div key={a.id} className="flex flex-col gap-2">
            {withWork.length > 1 && (
              <h3 className="m-0 text-12 leading-[18px] font-medium tracking-[.04em] uppercase text-gray-700">{a.name}</h3>
            )}
            <div className="flex flex-col gap-2">
              {[...a.groups].sort(byUrgency).map((g) => (
                <GroupCard key={g.id} group={g} />
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <span className="grid place-items-center w-10 h-10 rounded-full bg-green-50 text-green-600">
            <Icon name="tick" size={20} />
          </span>
          <b className="text-14 leading-[20px] font-semibold">Nothing assigned to you</b>
          <span className="text-12 leading-[18px] text-gray-700">
            Assignments for {roleName} show here: control tests, KKPA, findings, MAPA and action plans.
          </span>
        </div>
      )}
    </Section>
  )
}
