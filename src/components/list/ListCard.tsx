import type { CSSProperties, ReactNode } from 'react'
import { Button as AriaButton, Link } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { formatStamp } from '../../lib/format'
import { display, toneOf, values, type Fields, type Terms } from '../../lib/query'
import { TONE_VARS, type Tone } from '../../lib/tones'
import { Icon } from '../ui/Icon'
import { StatusPill } from '../ui/StatusPill'
import { Highlight } from './parts'

export interface CardSpec {
  title: string
  code?: string
  sub?: string
  icon?: string
  date?: string
  status?: string[]
  tags?: string[]
  note?: ReactNode
  facts?: Array<[string, ReactNode]>
  meter?: { label: string; pct: number; text?: string; tone?: Tone }
  people?: string[]
  actions?: ReactNode
}

const ROW_LAYOUT =
  'grid grid-cols-[minmax(0,2.2fr)_minmax(0,2fr)_minmax(120px,.9fr)_auto] max-[900px]:grid-cols-[minmax(0,1fr)_auto] [grid-template-areas:"h_f_m_x"_"t_f_m_x"_"s_f_m_x"] max-[900px]:[grid-template-areas:"h_x"_"t_x"_"s_x"_"f_f"_"m_m"] items-center gap-x-6 gap-y-0.5 py-2.5 pr-4 pl-5 rounded-xl transform-none'

export function ListCard<T>({
  i,
  spec,
  row,
  F,
  href,
  rows,
  isMine,
  wait,
  terms,
  onFilter,
}: {
  i: number
  spec: CardSpec
  row: T
  F: Fields<T>
  href: string | null
  rows: boolean
  isMine: boolean
  wait?: ReactNode
  terms: Terms<T>
  onFilter: (field: string, value: string) => void
}) {
  const statuses = (spec.status ?? []).flatMap((k) =>
    values(F.by[k], row).map((v) => ({ k, v, label: display(F.by[k], v), tone: toneOf(F.by[k], v) })),
  )
  const tone = statuses[0]?.tone ?? 'grey'
  const tags = (spec.tags ?? []).flatMap((k) => values(F.by[k], row).map((v) => ({ k, v: String(v), l: display(F.by[k], v) })))
  const note = isMine ? (
    <b className="inline-flex items-center gap-1 font-semibold text-brand-600">
      <Icon name="flag" size={14} />
      Waiting on you
    </b>
  ) : (
    (spec.note ?? wait)
  )
  const [day, month] = spec.date ? formatStamp(spec.date.slice(0, 10)).split(' ') : []
  const pct = spec.meter ? Math.max(0, Math.min(100, Math.round(spec.meter.pct))) : 0

  return (
    <article
      style={{ '--i': Math.min(i, 14) } as CSSProperties}
      className={cx(
        'relative min-w-0 bg-white border shadow-card hover:shadow-pop transition-[border-color,box-shadow,transform] duration-200 ease-standard [animation-name:ams-rise-in-sm] [animation-duration:.32s] [animation-delay:calc(var(--i,0)*18ms)] [animation-fill-mode:both]',
        rows ? ROW_LAYOUT : 'flex flex-col gap-2 pt-3 px-4 pb-1 rounded-2xl transform-none hover:[transform:translateY(-2px)]',
        isMine ? 'border-brand-300' : 'border-line hover:border-brand-300 focus-within:border-brand-300',
        TONE_VARS[tone],
      )}
    >
      <header className={cx('flex items-center gap-2', rows ? '[grid-area:h] min-h-0' : 'min-h-7')}>
        {spec.date ? (
          <span
            aria-hidden
            className={cx(
              'shrink-0 flex flex-col items-center justify-center rounded-lg bg-brand-100 text-brand-700',
              rows ? 'w-8 h-8' : 'w-10 h-10',
            )}
          >
            <small className="text-10 leading-[16px] font-medium tracking-[.08em] uppercase">{month}</small>
            <b className="text-16 leading-[24px] font-semibold">{day}</b>
          </span>
        ) : spec.icon ? (
          <span
            aria-hidden
            className={cx('shrink-0 grid place-items-center rounded-lg bg-[var(--tl)] text-brand-700', rows ? 'w-8 h-8' : 'w-7 h-7')}
          >
            <Icon name={spec.icon} size={20} />
          </span>
        ) : null}
        <span className={cx('flex-1 min-w-0 flex gap-1', rows ? 'flex-row items-center flex-wrap' : 'flex-col items-start')}>
          {statuses.length > 0 && (
            <span className="relative z-2 flex flex-wrap gap-1">
              {statuses.map((s) => (
                <AriaButton
                  key={`${s.k}-${String(s.v)}`}
                  aria-label={`Filter by ${F.by[s.k].label}: ${s.label}`}
                  onPress={() => onFilter(s.k, String(s.v))}
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      'p-0 border-0 rounded-full bg-transparent cursor-pointer outline-none transition-[transform,box-shadow] duration-120',
                      isHovered && '[transform:scale(1.04)]',
                      isFocusVisible
                        ? 'shadow-focus'
                        : isHovered && 'shadow-[0_0_0_2px_var(--color-white),0_0_0_4px_var(--color-brand-300)]',
                    )
                  }
                >
                  <StatusPill label={s.label} tone={s.tone} size="sm" />
                </AriaButton>
              ))}
            </span>
          )}
          {spec.code && (
            <span className="max-w-full wrap-anywhere text-12 leading-[18px] font-medium tracking-[.03em]">
              <Highlight text={spec.code} terms={terms} />
            </span>
          )}
        </span>
      </header>
      <h2
        className={cx(
          'm-0 text-14 leading-[20px] font-semibold tracking-[-.005em] text-ink overflow-hidden wrap-anywhere',
          rows ? '[grid-area:t] line-clamp-1' : 'line-clamp-2 min-h-[calc(2*20px)]',
        )}
      >
        {href ? (
          <Link
            href={href}
            className={({ isFocusVisible }) =>
              cx(
                "text-inherit no-underline outline-none after:content-[''] after:absolute after:inset-0 after:z-1 after:rounded-2xl",
                isFocusVisible && 'after:shadow-[inset_0_0_0_2px_var(--color-brand-600)]',
              )
            }
          >
            <Highlight text={spec.title} terms={terms} />
          </Link>
        ) : (
          <Highlight text={spec.title} terms={terms} />
        )}
      </h2>
      {spec.sub && (
        <p title={spec.sub} className={cx('text-12 leading-[18px] text-gray-700 overflow-hidden line-clamp-1', rows ? '[grid-area:s] m-0' : '-mt-1 mx-0 mb-0')}>
          <Highlight text={spec.sub} terms={terms} />
        </p>
      )}
      {!rows && tags.length > 0 && (
        <div className="relative z-2 flex flex-wrap gap-1">
          {tags.slice(0, 4).map((t) => (
            <AriaButton
              key={`${t.k}-${t.v}`}
              aria-label={`Filter by ${F.by[t.k].label}: ${t.l}`}
              onPress={() => onFilter(t.k, t.v)}
              className={({ isHovered, isFocusVisible }) =>
                cx(
                  'inline-flex items-center h-6 max-w-full py-0 px-2 border-0 rounded-full font-sans text-12 font-medium cursor-pointer outline-none overflow-hidden text-ellipsis whitespace-nowrap',
                  isHovered ? 'text-brand-600 bg-brand-100' : 'text-gray-700 bg-white',
                  isFocusVisible
                    ? 'shadow-focus'
                    : isHovered
                      ? 'shadow-[inset_0_0_0_1px_var(--color-brand-600)]'
                      : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
                )
              }
            >
              <Highlight text={t.l} terms={terms} />
            </AriaButton>
          ))}
          {tags.length > 4 && (
            <span
              title={tags
                .slice(4)
                .map((t) => t.l)
                .join(', ')}
              className="inline-flex items-center h-6 max-w-full py-0 px-2 border-0 rounded-full text-gray-700 font-sans text-12 font-medium outline-none overflow-hidden text-ellipsis whitespace-nowrap cursor-default bg-canvas shadow-none"
            >
              +{tags.length - 4}
            </span>
          )}
        </div>
      )}
      {spec.facts && spec.facts.length > 0 && (
        <dl
          className={
            rows
              ? '[grid-area:f] flex flex-wrap gap-[8px_24px] m-0 p-0 pt-3'
              : 'grid grid-cols-[repeat(2,minmax(0,1fr))] [grid-auto-flow:row_dense] gap-[8px_16px] m-0 pt-3 border-t border-line'
          }
        >
          {spec.facts.map(([k, v]) => {
            const wide = !rows && (typeof v === 'string' || typeof v === 'number' ? String(v) : '').length > 16
            return (
              <div key={k} className={cx('min-w-0', wide && 'col-[1/-1]')}>
                <dt className="text-12 leading-[18px] font-normal text-gray-700 whitespace-nowrap overflow-hidden text-ellipsis">{k}</dt>
                <dd
                  className={cx(
                    'm-0 font-normal text-ink tabular-nums',
                    rows ? 'whitespace-nowrap [overflow-wrap:normal]' : 'wrap-anywhere',
                  )}
                >
                  {v === '' || v == null ? '-' : typeof v === 'string' ? <Highlight text={v} terms={terms} /> : v}
                </dd>
              </div>
            )
          })}
        </dl>
      )}
      {spec.meter && (
        <div
          className={cx(
            'grid grid-cols-[minmax(0,1fr)_auto] gap-[4px_8px] text-12 leading-[18px] font-normal text-gray-700',
            rows && '[grid-area:m]',
            TONE_VARS[spec.meter.tone ?? 'blue'],
          )}
        >
          <span>{spec.meter.label}</span>
          <b className="font-semibold text-ink tabular-nums">{spec.meter.text ?? `${pct}%`}</b>
          <i
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label={spec.meter.label}
            className="col-[1/-1] h-1.5 rounded-full bg-line overflow-hidden"
          >
            <s className="block h-full rounded-full bg-[var(--t)]" style={{ width: `${pct}%` }} />
          </i>
        </div>
      )}
      <footer
        className={cx(
          'mt-auto flex items-center gap-2 text-12 leading-[18px]',
          rows ? '[grid-area:x] mx-0 mb-0 pt-1 px-0 pb-0 min-h-0' : 'min-h-8 pt-1 border-t border-line',
        )}
      >
        {spec.people && spec.people.length > 0 && (
          <span title={spec.people.join(', ')} className="flex shrink-0">
            {spec.people.slice(0, 3).map((p, j) => (
              <span
                key={`${p}-${j}`}
                className={cx(
                  'grid place-items-center w-7 h-7 rounded-full bg-canvas text-ink text-10 font-medium shadow-[0_0_0_2px_var(--color-white)]',
                  j > 0 && '-ml-1',
                )}
              >
                {p
                  .split(/\s+/)
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </span>
            ))}
            {spec.people.length > 3 && (
              <span className="grid place-items-center w-7 h-7 rounded-full text-10 font-medium shadow-[0_0_0_2px_var(--color-white)] -ml-1 bg-line text-gray-700">
                +{spec.people.length - 3}
              </span>
            )}
          </span>
        )}
        <span className={cx('flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap', rows && !isMine && 'hidden')}>{note}</span>
        {spec.actions && <span className="relative z-2 flex items-center gap-1 shrink-0">{spec.actions}</span>}
        {href && (
          <span aria-hidden className="grid place-items-center w-8 h-8 rounded-full text-brand-600">
            <Icon name="arrow" size={16} />
          </span>
        )}
      </footer>
    </article>
  )
}
