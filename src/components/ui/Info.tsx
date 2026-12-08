import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { formatDate } from '../../lib/format'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

const DAY = 864e5

export const splitList = (value?: string | null) =>
  (value ?? '')
    .split(/,\s*/)
    .map((s) => s.trim().replace(/\.$/, ''))
    .filter(Boolean)

export const breakSlashes = (value: string) => value.replace(/\//g, '/​')

export function DocNo({ value }: { value: string }) {
  return <span className="font-sans tabular-nums">{breakSlashes(value)}</span>
}

export function InfoStack({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4 font-sans">{children}</div>
}

export function InfoTiles({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(4,_minmax(0,_1fr))] min-[560.01px]:max-[1100px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[560px]:grid-cols-[1fr] gap-3 font-sans">
      {children}
    </div>
  )
}

export function InfoTile({ icon, label, value, sub }: { icon: string; label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 min-w-0 p-3 rounded-xl bg-canvas">
      <span className="shrink-0 grid place-items-center w-8 h-8 rounded-lg bg-white text-brand-600">
        <Icon name={icon} size={18} />
      </span>
      <span className="flex flex-col items-start gap-0.5 min-w-0">
        <span className="text-12 leading-[18px] text-gray-700">{label}</span>
        <span className="max-w-full wrap-break-word text-14 leading-[20px] font-semibold text-ink">{value}</span>
        {sub && (
          <span
            className={cx(
              'flex-wrap gap-1 mt-0.5 text-12 leading-[18px] text-gray-700',
              typeof sub === 'string' ? 'line-clamp-2' : 'flex',
            )}
          >
            {sub}
          </span>
        )}
      </span>
    </div>
  )
}

export function InfoPair({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] max-[860px]:grid-cols-[1fr] gap-4 font-sans">{children}</div>
}

export function InfoNote({ icon, label, extra, children }: { icon: string; label: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2 min-w-0 p-4 rounded-xl border border-line font-sans">
      <span className="inline-flex items-center gap-2 text-12 leading-[18px] font-semibold text-brand-600">
        <Icon name={icon} size={16} />
        {label}
        {extra}
      </span>
      <div className="text-14 leading-[20px] text-ink wrap-break-word">{children}</div>
    </section>
  )
}

export function InfoGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-3 min-w-0 font-sans">
      <span className="text-12 leading-[18px] font-medium text-gray-700">{label}</span>
      {children}
    </section>
  )
}

export function PeopleList({ list }: { list: Array<{ name: string; role: string }> }) {
  return (
    <ul className="flex flex-wrap gap-[12px_24px] m-0 p-0 list-none">
      {list.map((p) => (
        <li key={`${p.role}-${p.name}`} className="flex items-center gap-2 min-w-0">
          <Avatar name={p.name} size="sm" />
          <span className="flex flex-col items-start gap-0.5 min-w-0">
            <span className="text-14 leading-[20px] font-medium text-ink">{p.name}</span>
            <span className="text-12 leading-[18px] text-gray-700">{p.role}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function PeriodBar({ start, end, unset }: { start?: string; end?: string; unset: string }) {
  if (!start || !end)
    return (
      <div className="flex items-center gap-2 py-3 px-4 rounded-xl border border-dashed border-gray-300 text-14 leading-[20px] text-gray-700">
        <Icon name="calendar" size={16} />
        <span>{start ? `From ${formatDate(start)}, end not set` : unset}</span>
      </div>
    )
  const s = Date.parse(start)
  const e = Date.parse(end)
  const days = Math.max(1, Math.round((e - s) / DAY) + 1)
  const done = Math.min(1, Math.max(0, (Date.now() - s) / (e - s || 1)))
  const state = done >= 1 ? 'Ended' : done <= 0 ? 'Not started' : `Day ${Math.ceil(done * days)} of ${days}`
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <b className="text-14 leading-[20px] font-medium text-ink">{formatDate(start)}</b>
        <span className="text-12 leading-[18px] text-gray-700">
          {done > 0 && done < 1 ? state : `${days} days, ${state.toLowerCase()}`}
        </span>
        <b className="text-14 leading-[20px] font-medium text-ink">{formatDate(end)}</b>
      </div>
      <div className="h-2 rounded-full bg-line overflow-hidden" aria-hidden>
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${done * 100}%` }} />
      </div>
    </div>
  )
}

export function ChipList({ items, icon }: { items: string[]; icon?: string }) {
  if (!items.length) return <span className="text-12 leading-[18px] text-gray-700">-</span>
  return (
    <ul className="flex flex-wrap gap-2 m-0 p-0 list-none font-sans">
      {items.map((item, i) => (
        <li key={i} className="inline-flex items-center gap-1.5 py-0.5 px-3 rounded-full bg-canvas text-12 leading-[18px] text-ink">
          {icon && <Icon name={icon} size={12} />}
          {item}
        </li>
      ))}
    </ul>
  )
}
