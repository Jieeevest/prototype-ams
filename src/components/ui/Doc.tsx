import type { ReactNode } from 'react'
import { Checkbox as AriaCheckbox, CheckboxGroup, Label, Text } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Button } from './Button'
import { Icon } from './Icon'
import { Callout } from './Panels'

export function DocSheet({
  title,
  sub,
  parts = [],
  foot,
  watermark,
  children,
}: {
  title: ReactNode
  sub?: ReactNode
  parts?: Array<{ title: ReactNode; body?: ReactNode }>
  foot?: ReactNode
  watermark?: ReactNode
  children?: ReactNode
}) {
  return (
    <article className="relative overflow-hidden flex flex-col gap-2 max-w-215 w-full mx-auto p-6 [box-sizing:border-box] bg-white border border-line border-t-3 border-t-brand-600 rounded-lg font-sans text-14 leading-[20px] text-ink">
      <h2 className="m-0 text-center text-20 leading-[28px] font-semibold">{title}</h2>
      {sub && <p className="m-0 text-center text-gray-700 whitespace-pre-line">{sub}</p>}
      {parts.map((part, i) => (
        <section key={i}>
          <h3 className="mt-4 mx-0 mb-2 text-14 leading-[20px] font-semibold">{part.title}</h3>
          <div className="m-0 whitespace-pre-line">{part.body || '-'}</div>
        </section>
      ))}
      {children}
      {foot && <p className="m-0 text-center text-gray-700 whitespace-pre-line mt-4">{foot}</p>}
      {watermark && (
        <div aria-hidden className="absolute inset-0 grid place-items-center pointer-events-none">
          <span className="[transform:rotate(-24deg)] text-24 leading-[32px] font-semibold text-line-strong opacity-80 text-center whitespace-pre-wrap">
            {watermark}
          </span>
        </div>
      )}
    </article>
  )
}

export interface CheckItem {
  id: string
  label: ReactNode
  hint?: ReactNode
}

export function CheckList({
  label,
  items,
  value,
  onChange,
  isRequired,
  description,
  empty = 'Nothing to pick.',
  columns,
}: {
  label: ReactNode
  items: CheckItem[]
  value: string[]
  onChange: (value: string[]) => void
  isRequired?: boolean
  description?: ReactNode
  empty?: ReactNode
  columns?: 2 | 3
}) {
  return (
    <CheckboxGroup
      value={value}
      onChange={onChange}
      isRequired={isRequired}
      className={cx(
        'flex-col gap-1 font-sans',
        columns === 3
          ? 'grid gap-x-3 grid-cols-[repeat(3,_minmax(0,_1fr))] max-[640px]:grid-cols-[1fr]'
          : columns === 2
            ? 'grid gap-x-3 grid-cols-[repeat(2,_minmax(0,_1fr))] max-[640px]:grid-cols-[1fr]'
            : 'flex',
      )}
    >
      <Label className={cx('flex gap-0.5 text-14 leading-[20px] font-medium text-gray-700', columns && 'col-[1_/_-1]')}>
        {label}
        {isRequired && (
          <span aria-hidden className="text-red-700">
            *
          </span>
        )}
      </Label>
      {items.length === 0 && <p className={cx('m-0 text-14 text-gray-700', columns && 'col-[1_/_-1]')}>{empty}</p>}
      {items.map((item) => (
        <AriaCheckbox
          key={item.id}
          value={item.id}
          className={({ isSelected, isHovered, isFocusVisible }) =>
            cx(
              'flex items-start gap-3 py-2 px-3 rounded-lg text-14 leading-[20px] text-ink cursor-pointer outline-none',
              isFocusVisible
                ? 'shadow-focus'
                : isSelected
                  ? 'shadow-[inset_0_0_0_1px_var(--color-brand-600)]'
                  : 'shadow-[inset_0_0_0_1px_var(--color-line)]',
              isSelected ? 'bg-brand-50' : isHovered ? 'bg-canvas' : 'bg-white',
            )
          }
        >
          {({ isSelected }) => (
            <>
              <span
                className={cx(
                  'shrink-0 grid place-items-center w-4.5 h-4.5 mt-px rounded-sm text-white',
                  isSelected ? 'bg-brand-600 shadow-none' : 'shadow-[inset_0_0_0_1.5px_var(--color-gray-400)] bg-white',
                )}
              >
                {isSelected && <Icon name="check" size={14} />}
              </span>
              <span className="flex flex-col min-w-0">
                {item.label}
                {item.hint && <span className="text-12 leading-[18px] text-gray-700">{item.hint}</span>}
              </span>
            </>
          )}
        </AriaCheckbox>
      ))}
      {description && (
        <Text slot="description" className={cx('text-12 leading-[18px] text-gray-700', columns && 'col-[1_/_-1]')}>
          {description}
        </Text>
      )}
    </CheckboxGroup>
  )
}

export function RelatedRecords({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <ol
      aria-label="Related records"
      className="flex flex-wrap items-center gap-[8px_12px] m-0 py-3 px-4 list-none rounded-xl border border-line font-sans"
    >
      {items.map((item, i) => (
        <li key={item.label} className="flex items-center gap-3 min-w-0">
          {i > 0 && (
            <span className="inline-flex text-gray-400" aria-hidden>
              <Icon name="right" size={14} />
            </span>
          )}
          <span className="flex flex-col items-start gap-0.5 min-w-0">
            <span className="text-12 leading-[18px] text-gray-700">{item.label}</span>
            <span className="text-14 leading-[20px] font-medium text-ink">{item.value}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

export function FactList({ items }: { items: Array<{ label: string; value: ReactNode; full?: boolean }> }) {
  return (
    <dl className="grid grid-cols-[repeat(3,_minmax(0,_1fr))] min-[560.01px]:max-[900px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[560px]:grid-cols-[1fr] gap-[16px_24px] m-0 font-sans">
      {items.map((item) => (
        <div key={item.label} className={cx('flex flex-col gap-0.5 min-w-0', item.full && 'col-[1_/_-1]')}>
          <dt className="text-12 leading-[18px] text-gray-700">{item.label}</dt>
          <dd className="m-0 text-14 leading-[20px] text-ink wrap-break-word">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function FlowSteps({
  steps,
  arrows = true,
}: {
  steps: Array<{ label: string; value: ReactNode; tone?: 'ok' | 'bad' }>
  arrows?: boolean
}) {
  return (
    <ol className="flex flex-wrap items-center gap-[12px_20px] m-0 py-3 px-4 list-none rounded-xl bg-canvas font-sans">
      {steps.map((step, i) => (
        <li key={step.label} className="flex items-center gap-4">
          {arrows && i > 0 && (
            <span className="inline-flex text-gray-400" aria-hidden>
              <Icon name="right" size={16} />
            </span>
          )}
          <span className="flex flex-col items-start gap-0.5 min-w-0">
            <b
              className={cx(
                'text-16 leading-[24px] font-semibold tabular-nums',
                step.tone === 'ok' ? 'text-green-800' : step.tone === 'bad' ? 'text-red-700' : 'text-ink',
              )}
            >
              {step.value}
            </b>
            <span className="text-12 leading-[18px] text-gray-700">{step.label}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

export function DocumentStep({
  label,
  intro,
  missing = [],
  onPrint,
  children,
}: {
  label: string
  intro: ReactNode
  missing?: string[]
  onPrint: () => void
  children: ReactNode
}) {
  return (
    <section aria-label={label} className="flex flex-col gap-4 min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex-1 min-w-60 text-14 leading-[20px] text-gray-700">{intro}</span>
        <Button icon={<Icon name="print" size={18} />} isDisabled={missing.length > 0} onPress={onPrint}>
          Download
        </Button>
      </div>
      {missing.length > 0 && <Callout tone="warn">The document cannot be downloaded yet. Fill in: {missing.join(', ')}.</Callout>}
      {children}
    </section>
  )
}
