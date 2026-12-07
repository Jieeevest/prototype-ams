import type { ReactNode } from 'react'
import { Link } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { LinkButton } from './Button'
import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import { StatusPill } from './StatusPill'
import { RailHeaderContext } from './Steps'

export function DetailPage({
  kicker,
  title,
  statuses = [],
  meta,
  actions,
  children,
}: {
  kicker: string
  title: string
  statuses?: string[]
  meta?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  const crumb = kicker
    .split(' · ')
    .filter((part) => !title.includes(part))
    .join(' · ')
  return (
    <RailHeaderContext.Provider value={{ kicker: crumb, title }}>
      <div>
        <PageHeader
          kicker={crumb}
          title={title}
          sub={
            statuses.length || meta ? (
              <>
                {statuses.map((s, i) => (
                  <StatusPill key={`${s}-${i}`} label={s} />
                ))}
                {meta}
              </>
            ) : undefined
          }
          actions={actions}
          sticky
        />
        {children}
      </div>
    </RailHeaderContext.Provider>
  )
}

export interface LinkRow {
  key: string
  icon: string
  tone?: 'ok' | 'bad'
  id?: string
  title: ReactNode
  meta?: Array<ReactNode | false | null | undefined>
  side?: ReactNode
  href?: string
}

const ROW =
  'flex flex-nowrap max-[640px]:flex-wrap items-center gap-3 py-3 px-4 rounded-xl border border-line text-ink no-underline outline-none transition-[background-color] duration-120'

export function LinkList({ rows, empty }: { rows: LinkRow[]; empty: ReactNode }) {
  if (!rows.length) return <p className="m-0 font-sans text-14 leading-[20px] text-gray-700">{empty}</p>
  return (
    <ul className="flex flex-col gap-2 m-0 p-0 list-none font-sans">
      {rows.map((row) => {
        const meta = (row.meta ?? []).filter((m) => m !== false && m != null && m !== '')
        const body = (
          <>
            <span
              className={cx(
                'shrink-0 grid place-items-center w-8 h-8 rounded-lg',
                row.tone === 'ok' ? 'bg-green-100 text-green-800' : row.tone === 'bad' ? 'bg-red-50 text-red-700' : 'bg-canvas text-brand-600',
              )}
            >
              <Icon name={row.icon} size={16} />
            </span>
            <span className="flex-1 basis-auto max-[640px]:basis-[calc(100%_-_44px)] flex flex-col gap-0.5 min-w-0">
              {row.id && <span className="font-sans text-12 leading-[18px] text-gray-700 tabular-nums">{row.id}</span>}
              <span className="text-14 leading-[20px] font-medium text-ink">{row.title}</span>
              {meta.length > 0 && (
                <span className="flex flex-wrap gap-1 text-12 leading-[18px] text-gray-700">
                  {meta.map((m, i) => (
                    <span key={i} className="inline-flex items-center gap-1">
                      {i > 0 && <span aria-hidden>·</span>}
                      {m}
                    </span>
                  ))}
                </span>
              )}
            </span>
            {row.side && (
              <span className="flex flex-wrap justify-end max-[640px]:justify-start items-center gap-2 shrink-0 max-w-[45%] max-[640px]:max-w-full ml-0 max-[640px]:ml-11">
                {row.side}
              </span>
            )}
            {row.href && (
              <span aria-hidden className="inline-flex max-[640px]:hidden text-gray-400">
                <Icon name="right" size={16} />
              </span>
            )}
          </>
        )
        return (
          <li key={row.key}>
            {row.href ? (
              <Link
                href={row.href}
                className={({ isHovered, isFocusVisible }) =>
                  cx(ROW, isHovered ? 'bg-canvas' : 'bg-white', isFocusVisible && 'shadow-[0_0_0_2px_var(--color-brand-600)]')
                }
              >
                {body}
              </Link>
            ) : (
              <div className={cx(ROW, 'bg-white')}>{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function ScoreBar({ label, score, text, max = 5 }: { label: string; score: number; text?: string; max?: number }) {
  const fill = score >= 4 ? 'bg-red-500' : score === 3 ? 'bg-amber-400' : 'bg-sky-500'
  return (
    <div className="grid grid-cols-[minmax(120px,_1fr)_auto_minmax(96px,_auto)] items-center gap-3 font-sans">
      <span className="text-14 leading-[20px] text-ink">{label}</span>
      <span className="flex gap-[3px]" role="img" aria-label={`${label}: ${text ?? score} (${score} of ${max})`}>
        {Array.from({ length: max }, (_, n) => (
          <i key={n} className={cx('w-5.5 h-2 rounded-full', n < score ? fill : 'bg-line')} />
        ))}
      </span>
      <span className="text-12 leading-[18px] font-semibold text-ink">{score ? (text ?? score) : '-'}</span>
    </div>
  )
}

export function NotFound({ what, back }: { what: string; back: string }) {
  return (
    <div className="flex flex-col items-center gap-3 max-w-130 my-10 mx-auto p-8 text-center bg-white border border-dashed border-line-strong rounded-2xl font-sans">
      <b className="text-20 leading-[28px] text-ink">{what} not found</b>
      <p className="m-0 text-gray-700">It may have been removed, or the link is wrong.</p>
      <LinkButton href={back} icon={<Icon name="left" size={18} />}>
        Back to the list
      </LinkButton>
    </div>
  )
}

export function MutedText({ children }: { children: ReactNode }) {
  return <span className="text-12 leading-[18px] font-normal text-gray-700">{children}</span>
}

export function MultiLine({ children }: { children?: ReactNode }) {
  return <span className="whitespace-pre-line font-normal">{children || '-'}</span>
}

export function DocLink({ href, children, mono = false }: { href: string; children: ReactNode; mono?: boolean }) {
  return (
    <Link
      href={href}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'text-brand-600 font-medium outline-none rounded-sm',
          mono && 'tracking-[.03em]',
          isHovered ? 'underline' : 'no-underline',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      {children}
    </Link>
  )
}
