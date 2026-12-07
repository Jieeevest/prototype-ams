import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'

export interface Field {
  label: ReactNode
  value: ReactNode
  full?: boolean
  icon?: string
}

const COLUMNS = {
  1: 'grid-cols-[minmax(0,1fr)]',
  2: 'grid-cols-[repeat(2,minmax(0,1fr))] max-[900px]:grid-cols-[minmax(0,1fr)]',
  3: 'grid-cols-[repeat(3,minmax(0,1fr))] max-[900px]:grid-cols-[minmax(0,1fr)]',
  auto: 'grid-cols-[repeat(auto-fit,minmax(200px,1fr))]',
}

export function FieldGrid({
  fields,
  columns = 2,
  plain = false,
}: {
  fields: Field[]
  columns?: keyof typeof COLUMNS
  plain?: boolean
}) {
  return (
    <div className={cx('grid gap-x-8', COLUMNS[columns], plain ? 'gap-y-4' : '[clip-path:inset(1px_-16px_-16px)]')}>
      {fields.map((f, i) => (
        <div
          key={i}
          className={cx(
            'flex flex-col gap-1 min-w-0',
            plain ? 'p-0' : 'py-3 px-0 border-t border-line',
            f.full && 'col-[1/-1]',
          )}
        >
          <div
            className={cx(
              'flex items-center gap-1 text-14 leading-[20px]',
              plain ? 'font-medium text-gray-700' : 'font-semibold text-ink',
            )}
          >
            {f.icon && <Icon name={f.icon} size={14} />}
            {f.label}
          </div>
          <div
            className={cx(
              'flex flex-wrap items-center gap-2 min-w-0 font-sans text-14 leading-[20px] font-normal wrap-anywhere',
              plain ? 'text-ink' : 'text-gray-700',
            )}
          >
            {f.value}
          </div>
        </div>
      ))}
    </div>
  )
}
