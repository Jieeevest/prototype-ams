import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'

export function FormSection({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="grid grid-cols-[minmax(0,220px)_minmax(0,1fr)] @max-[720px]/section:grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 py-5 first:pt-1 last:pb-1 border-t first:border-t-0 border-t-line font-sans">
      <header className="flex flex-col gap-1 min-w-0">
        <h3 className="m-0 text-14 leading-[20px] font-semibold text-ink">{title}</h3>
        {description && <p className="m-0 text-12 leading-[18px] text-gray-700">{description}</p>}
        {actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

export function FormGrid({ columns = 2, children }: { columns?: 1 | 2 | 3; children: ReactNode }) {
  return (
    <div
      className={cx(
        'grid gap-x-5 gap-y-4 min-w-0',
        columns === 1 && 'grid-cols-[minmax(0,1fr)]',
        columns === 2 && 'grid-cols-[repeat(2,minmax(0,1fr))] max-[900px]:grid-cols-[minmax(0,1fr)]',
        columns === 3 && 'grid-cols-[repeat(3,minmax(0,1fr))] max-[900px]:grid-cols-[minmax(0,1fr)]',
      )}
    >
      {children}
    </div>
  )
}

export function FormField({
  label,
  hint,
  required,
  full,
  children,
}: {
  label: ReactNode
  hint?: ReactNode
  required?: boolean
  full?: boolean
  children: ReactNode
}) {
  return (
    <div className={cx('flex flex-col gap-1.5 min-w-0 font-sans', full && 'col-[1/-1]')}>
      <span aria-hidden className="flex gap-0.5 text-14 leading-[20px] font-medium text-ink">
        {label}
        {required && <span className="text-red-700">*</span>}
      </span>
      {children}
      {hint && <span className="text-12 leading-[18px] text-gray-700">{hint}</span>}
    </div>
  )
}

export function LockedValue({ label, reason, full, children }: { label: ReactNode; reason?: ReactNode; full?: boolean; children: ReactNode }) {
  return (
    <div className={cx('flex flex-col gap-1.5 min-w-0 font-sans', full && 'col-[1/-1]')}>
      <span className="text-14 leading-[20px] font-medium text-ink">{label}</span>
      <div className="flex items-center gap-2 min-h-9 py-1.5 px-3 rounded-lg bg-gray-50 shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-14 leading-[20px] text-ink">
        <span className="flex flex-wrap items-center gap-2 flex-1 min-w-0 wrap-anywhere">{children}</span>
        <span className="shrink-0 text-gray-500" aria-label="Terkunci" role="img">
          <Icon name="lock" size={14} />
        </span>
      </div>
      {reason && <span className="text-12 leading-[18px] text-gray-700">{reason}</span>}
    </div>
  )
}
