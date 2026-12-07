import type { CSSProperties, ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'

export function Section({ title, actions, children }: { title: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <section className="min-w-0 bg-gray-50 border border-line-strong rounded-xl">
      <header className="flex flex-wrap items-center gap-3 min-h-11 py-1 pr-3 pl-4">
        <h2 className="m-0 font-sans text-16 leading-[24px] font-semibold text-ink">{title}</h2>
        <div data-section-actions className="flex flex-wrap items-center gap-2 ml-auto">
          {actions}
        </div>
      </header>
      <div className="flex flex-col gap-3 mt-0 -mx-px -mb-px p-4 bg-white border border-line-strong rounded-xl @container/section">
        {children}
      </div>
    </section>
  )
}

export type CalloutTone = 'info' | 'ok' | 'warn' | 'error'

const CALLOUT_ICON: Record<CalloutTone, string> = { info: 'info', ok: 'okc', warn: 'alert', error: 'info' }
const CALLOUT_TONE: Record<CalloutTone, string> = {
  info: 'bg-sky-25 text-sky-700',
  ok: 'bg-green-25 text-green-800',
  warn: 'bg-amber-25 text-amber-600',
  error: 'bg-red-25 text-red-700',
}

export function Callout({ tone = 'info', children }: { tone?: CalloutTone; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cx('flex items-start gap-2.5 py-3 px-4 rounded-xl font-sans text-14 leading-[20px]', CALLOUT_TONE[tone])}
    >
      <Icon name={CALLOUT_ICON[tone]} size={18} />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

export type KpiTone = 'brand' | 'deep' | 'red' | 'amber' | 'green'

const KPI_TONE: Record<KpiTone, string> = {
  brand: 'var(--color-brand-600)',
  deep: 'var(--color-brand-800)',
  red: 'var(--color-red-500)',
  amber: 'var(--color-amber-400)',
  green: 'var(--color-green-600)',
}

export interface Kpi {
  label: ReactNode
  value: ReactNode
  foot?: ReactNode
  tone?: KpiTone
}

export function KpiStrip({ items, label }: { items: Kpi[]; label: string }) {
  return (
    <dl
      aria-label={label}
      className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] grid-rows-[repeat(3,auto)] m-0 bg-white border border-line rounded-2xl overflow-hidden"
    >
      {items.map((k, i) => (
        <div
          key={i}
          style={{ '--tone': KPI_TONE[k.tone ?? 'brand'] } as CSSProperties}
          className="relative grid row-[span_3] grid-rows-subgrid gap-y-2 content-start py-3 px-4 -ml-px -mt-px border-l border-t border-line bg-white hover:bg-gray-25 after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-0.5 after:bg-[var(--tone)] after:[transform:scaleX(0)] hover:after:[transform:scaleX(1)] after:[transform-origin:0] after:transition-[transform] after:duration-350 after:ease-emph"
        >
          <dt className="relative pl-5 font-sans text-14 leading-[20px] font-medium text-gray-700 before:content-[''] before:absolute before:left-0 before:top-1.5 before:w-2 before:h-2 before:rounded-full before:bg-[var(--tone)]">
            {k.label}
          </dt>
          <dd className="m-0 self-end font-sans text-24 leading-[32px] font-semibold tracking-[-.01em] tabular-nums text-ink">{k.value}</dd>
          <dd className="m-0 flex flex-wrap items-center gap-2 font-sans text-12 leading-[18px] text-gray-500">{k.foot}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Stack({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4 min-w-0">{children}</div>
}

export function Prose({ children }: { children: ReactNode }) {
  return <p className="max-w-[76ch] m-0 whitespace-pre-line font-sans text-14 leading-[20px] text-ink">{children}</p>
}
