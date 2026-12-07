import { useEffect, useState, type ReactNode } from 'react'
import { Button as AriaButton } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { TONE_VARS, type Tone } from '../../lib/tones'
import { Icon } from '../ui/Icon'
import { InlineSelect } from '../ui/InlineSelect'

interface State {
  isHovered?: boolean
  isFocusVisible?: boolean
  isSelected?: boolean
  isDisabled?: boolean
}

export const KBD =
  'font-sans text-12 leading-[18px] font-medium text-gray-700 bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong)] rounded-sm py-0.5 px-2'

export const COND_CHIP =
  'inline-flex items-center gap-1 min-h-7 py-1 pr-1 pl-2.5 [box-sizing:border-box] rounded-full bg-brand-100 text-brand-700 text-12 leading-[18px]'

export function toolClass({ isHovered, isFocusVisible, isSelected, isDisabled }: State, square = false, joined = false) {
  return cx(
    'inline-flex items-center justify-center gap-2 font-sans text-14 outline-none whitespace-nowrap',
    square ? 'w-8 p-0' : 'py-0 px-3',
    joined
      ? 'h-auto self-stretch rounded-none border-y-0 border-r-0 border-l border-l-line-strong font-normal'
      : 'h-8 border-0 rounded-lg font-semibold',
    isSelected ? 'bg-brand-100 text-brand-700' : cx(isHovered ? 'bg-canvas' : joined ? 'bg-transparent' : 'bg-white', 'text-ink'),
    isFocusVisible ? 'shadow-focus' : joined ? 'shadow-none' : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
    isDisabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer',
  )
}

export const ghostSquareClass = ({ isHovered, isFocusVisible }: State) =>
  cx(
    'inline-flex items-center justify-center gap-2 h-8 w-8 p-0 ml-auto border-0 rounded-lg text-gray-700 font-sans text-14 font-semibold cursor-pointer outline-none whitespace-nowrap',
    isHovered ? 'bg-canvas' : 'bg-transparent',
    isFocusVisible ? 'shadow-focus' : 'shadow-none',
  )

export const linkBtnClass = ({ isHovered, isFocusVisible }: State) =>
  cx(
    'inline-flex items-center gap-1 h-7 py-0 px-2 border-0 rounded-lg text-brand-600 font-sans text-12 font-semibold cursor-pointer outline-none',
    isHovered ? 'bg-brand-100' : 'bg-transparent',
    isFocusVisible && 'shadow-focus',
  )

export const primaryClass = ({ isHovered, isFocusVisible }: State) =>
  cx(
    'inline-flex items-center gap-2 h-8 py-0 px-4 border-0 rounded-lg text-white font-sans text-14 font-semibold cursor-pointer outline-none',
    isHovered ? 'bg-brand-700' : 'bg-brand-600',
    isFocusVisible && 'shadow-focus',
  )

export const segClass = 'inline-flex gap-0.5 p-0.5 rounded-lg bg-canvas'

export const segBtnClass = ({ isSelected, isFocusVisible }: State, text = false) =>
  cx(
    'grid place-items-center h-7 py-0 px-2 border-0 rounded-sm cursor-pointer outline-none',
    text && 'font-sans text-12 font-medium',
    isSelected ? 'bg-white text-brand-600' : 'bg-transparent text-gray-700',
    isFocusVisible ? 'shadow-focus' : isSelected && 'shadow-card',
  )

export const condXClass = ({ isHovered }: State) =>
  cx(
    'grid place-items-center w-5 h-5 p-0 border-0 rounded-full cursor-pointer',
    isHovered ? 'bg-brand-600 text-white' : 'bg-transparent text-inherit',
  )

interface HighlightTerms {
  free: string[]
  keyed: Array<{ v: string; neg: boolean }>
}

export function Highlight({ text, terms }: { text: string; terms: HighlightTerms }) {
  const words = [...terms.free, ...terms.keyed.filter((t) => !t.neg).map((t) => t.v.replace(/^(>=|<=|>|<|=)/, ''))].filter(
    (w) => w.length > 1,
  )
  if (!words.length || !text) return <>{text}</>
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 ? (
          <mark key={i} className="bg-amber-100 text-inherit rounded-[2px] py-0 px-px">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  )
}

const PAGE_SIZES = [10, 25, 50, 100]

export function Pager<T>({
  rows,
  noun,
  children,
}: {
  rows: T[]
  noun: [string, string]
  children: (page: T[], footer: ReactNode) => ReactNode
}) {
  const [size, setSize] = useState(25)
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const at = Math.min(page, pages - 1)
  useEffect(() => setPage(0), [rows.length, size])
  const from = rows.length ? at * size + 1 : 0
  const to = Math.min(rows.length, (at + 1) * size)
  const footer = (
    <>
      <span className="tabular-nums whitespace-nowrap">
        {from}-{to} of {rows.length} {rows.length === 1 ? noun[0] : noun[1]}
      </span>
      <span aria-hidden className="w-px h-5 bg-line-strong" />
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        Per page:
        <InlineSelect
          label="Per page"
          inlineLabel={false}
          value={String(size)}
          onChange={(v) => setSize(Number(v) || 25)}
          options={PAGE_SIZES.map((n) => ({ id: String(n), label: String(n) }))}
        />
      </span>
      <span className="inline-flex items-center gap-2 ml-auto">
        <AriaButton aria-label="Previous page" isDisabled={at === 0} onPress={() => setPage(at - 1)} className={(s) => toolClass(s, true)}>
          <span className="inline-flex [transform:rotate(90deg)]">
            <Icon name="chev" size={14} />
          </span>
        </AriaButton>
        <span className="tabular-nums whitespace-nowrap">
          Page {at + 1} of {pages}
        </span>
        <AriaButton
          aria-label="Next page"
          isDisabled={at >= pages - 1}
          onPress={() => setPage(at + 1)}
          className={(s) => toolClass(s, true)}
        >
          <span className="inline-flex [transform:rotate(-90deg)]">
            <Icon name="chev" size={14} />
          </span>
        </AriaButton>
      </span>
    </>
  )
  return <>{children(rows.slice(at * size, at * size + size), footer)}</>
}

export function SortDirButton({ dir, off, onFlip }: { dir: 'asc' | 'desc'; off: boolean; onFlip: () => void }) {
  return (
    <AriaButton
      isDisabled={off}
      onPress={onFlip}
      aria-label={`Sort direction: ${dir === 'desc' ? 'descending' : 'ascending'}`}
      className={(s) => toolClass(s, true, true)}
    >
      <span className={cx('inline-flex transition-[transform] duration-200', dir === 'desc' && '[transform:scaleY(-1)]')}>
        <Icon name="lv-sort" size={16} />
      </span>
    </AriaButton>
  )
}

export function Pill({
  on,
  onPress,
  label,
  n,
  icon,
  tone,
  warn,
  end,
  title,
  pct,
}: {
  on: boolean
  onPress: () => void
  label: ReactNode
  n: number
  icon?: string
  tone?: Tone
  warn?: boolean
  end?: boolean
  title?: string
  pct?: string
}) {
  return (
    <AriaButton
      aria-pressed={on}
      onPress={onPress}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'inline-flex items-center gap-2 h-8 py-0 pr-1 pl-3 border-0 rounded-full font-sans text-14 font-medium cursor-pointer outline-none whitespace-nowrap',
          end && 'ml-auto',
          on ? 'bg-brand-100 text-brand-700' : cx('bg-white', isHovered ? 'text-brand-600' : 'text-ink'),
          isFocusVisible
            ? 'shadow-focus'
            : on
              ? 'shadow-[inset_0_0_0_1px_var(--color-brand-600)]'
              : isHovered
                ? 'shadow-[inset_0_0_0_1px_var(--color-brand-300)]'
                : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
        )
      }
    >
      {icon ? (
        <Icon name={icon} size={14} />
      ) : tone ? (
        <i className={cx('shrink-0 inline-block w-2 h-2 rounded-full bg-[var(--t)]', TONE_VARS[tone])} />
      ) : null}
      <span title={title}>{label}</span>
      <b
        className={cx(
          'min-w-6 h-6 [box-sizing:border-box] py-0 px-2 rounded-full text-12 leading-[24px] font-medium text-center tabular-nums',
          on ? 'bg-brand-600 text-white' : warn ? 'bg-amber-100 text-amber-900' : 'bg-canvas text-ink',
        )}
      >
        {n}
      </b>
      {pct && <em className={cx('-ml-1 pr-2 not-italic text-12 tabular-nums', on ? 'text-brand-700' : 'text-gray-700')}>{pct}</em>}
    </AriaButton>
  )
}

export function EmptyState({ title, text, action }: { title: ReactNode; text: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 px-6 text-center bg-white border border-dashed border-line-strong rounded-2xl">
      <span className="grid place-items-center w-12 h-12 rounded-2xl bg-canvas text-gray-700">
        <Icon name="search" size={24} />
      </span>
      <b className="text-16 leading-[24px] font-semibold text-ink">{title}</b>
      <p className="mt-0 mx-0 mb-2 max-w-[46ch]">{text}</p>
      {action}
    </div>
  )
}
