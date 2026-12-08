import { motion } from 'motion/react'
import { Link } from 'react-aria-components'
import { Icon } from '../../components/ui/Icon'
import { cx } from '../../lib/cx'
import type { Metric, Snapshot, StageState } from '../../lib/tasks'
import { EASE, grow } from './motion'

export interface DashboardCard {
  id: string
  name: string
  icon: string
  href: string
  snapshot: Snapshot
}

const STAGE_TEXT: Record<StageState, string> = { done: 'done', current: 'in progress', todo: 'not started' }

const TONE_VALUE = { bad: 'text-red-700', warn: 'text-amber-600', ok: 'text-green-800' }
const TONE_ICON = {
  bad: 'bg-red-25 text-red-700 shadow-[inset_0_0_0_1px_var(--color-red-200)]',
  warn: 'bg-amber-25 text-amber-600 shadow-[inset_0_0_0_1px_var(--color-amber-100)]',
  ok: 'bg-green-25 text-green-800 shadow-[inset_0_0_0_1px_var(--color-green-100)]',
}
const NEUTRAL_ICON = 'bg-brand-50 text-brand-600 shadow-[inset_0_0_0_1px_var(--color-brand-100)]'

const rowLink = ({ isHovered, isFocusVisible }: { isHovered: boolean; isFocusVisible: boolean }) =>
  cx(
    'flex text-ink no-underline outline-none rounded-[10px] transition-[background-color] duration-120',
    isHovered && 'bg-[#f7f9fc]',
    isFocusVisible && 'shadow-focus',
  )

function MetricRow({ m }: { m: Metric }) {
  const pct = m.progress === undefined ? undefined : Math.round(m.progress * 100)
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={m.href} className={(s) => cx(rowLink(s), 'items-start gap-3 py-3 px-2 -mx-2')}>
        <span aria-hidden className={cx('shrink-0 grid place-items-center w-8 h-8 rounded-[10px]', m.tone ? TONE_ICON[m.tone] : NEUTRAL_ICON)}>
          <Icon name={m.icon ?? 'chart'} size={16} />
        </span>
        <span className="flex-1 min-w-0 flex flex-col gap-1.5">
          <span className="flex items-center justify-between gap-3">
            <span className="text-14 leading-[20px] font-medium text-gray-700">{m.label}</span>
            <b className={cx('text-24 leading-[28px] font-semibold tracking-[-.02em] tabular-nums', m.tone ? TONE_VALUE[m.tone] : 'text-ink')}>
              {m.value}
            </b>
          </span>
          {pct !== undefined && (
            <span className="flex items-center gap-2">
              <span aria-hidden className="flex-1 h-1.5 rounded-full bg-line overflow-hidden">
                <motion.span {...grow(pct, 0.35)} className={cx('block h-full rounded-full', pct === 100 ? 'bg-green-600' : 'bg-brand-600')} />
              </span>
              <span className="text-12 leading-[18px] font-medium text-gray-700 tabular-nums">{pct}%</span>
            </span>
          )}
          {m.note && <span className="text-12 leading-[18px] text-gray-700">{m.note}</span>}
        </span>
      </Link>
    </li>
  )
}

function Card({ card }: { card: DashboardCard }) {
  const { headline, metrics } = card.snapshot
  const current = headline?.stages.find((s) => s.state !== 'done')
  const doneStages = headline?.stages.filter((s) => s.state === 'done').length ?? 0
  return (
    <article className="flex flex-col gap-4 p-5 max-[640px]:p-4 rounded-xl border border-line-strong bg-white shadow-card">
      <header className="flex items-center gap-3">
        <span className="shrink-0 grid place-items-center w-9 h-9 rounded-[10px] bg-[linear-gradient(135deg,var(--color-brand-700),var(--color-brand-900))] text-white">
          <Icon name={card.icon} size={18} />
        </span>
        <b className="flex-1 text-16 leading-[24px] font-semibold tracking-[-.005em]">{card.name}</b>
        {headline && (
          <span className="shrink-0 inline-flex items-center gap-1.5 h-6 px-2 rounded-md bg-green-25 text-green-800 text-12 font-medium shadow-[inset_0_0_0_1px_var(--color-green-100)]">
            <i aria-hidden className="w-1.5 h-1.5 rounded-full bg-green-600" />
            Active project
          </span>
        )}
      </header>
      {headline && (
        <Link href={headline.href} className={(s) => cx(rowLink(s), 'flex-col gap-1 p-3 bg-[#f7f9fc] shadow-[inset_0_0_0_1px_var(--color-line)]')}>
          <b className="text-14 leading-[20px] font-semibold">{headline.title}</b>
          <span className="text-12 leading-[18px] text-gray-700 tabular-nums">{headline.sub}</span>
          <span className="flex flex-wrap gap-[2px_16px] text-12 leading-[18px] text-gray-700">
            {headline.status && (
              <span>
                Status <b className="font-semibold text-ink">{headline.status}</b>
              </span>
            )}
            <span>
              Stage <b className="font-semibold text-ink">{current?.label ?? 'Done'}</b>
            </span>
          </span>
          <span className="flex items-center gap-2 mt-1.5">
            <ol aria-label="Project stages" className="flex-1 m-0 p-0 list-none flex gap-0.5">
              {headline.stages.map((s, i) => (
                <motion.li
                  key={s.label}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.35, ease: EASE, delay: 0.3 + i * 0.08 }}
                  style={{ originX: 0 }}
                  title={`${s.label}: ${STAGE_TEXT[s.state]}`}
                  className={cx(
                    'flex-1 h-1.5 first:rounded-l-full last:rounded-r-full',
                    s.state === 'done' ? 'bg-brand-600' : s.state === 'current' ? 'bg-brand-300' : 'bg-line-strong',
                  )}
                >
                  <span className="sr-only">
                    {s.label}: {STAGE_TEXT[s.state]}
                  </span>
                </motion.li>
              ))}
            </ol>
            <span className="text-12 leading-[18px] font-medium text-gray-700 tabular-nums">
              {doneStages}/{headline.stages.length} stages
            </span>
          </span>
        </Link>
      )}
      <ul className="m-0 p-0 list-none flex flex-col">
        {metrics.map((m) => (
          <MetricRow key={m.label} m={m} />
        ))}
      </ul>
      <Link
        href={card.href}
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'flex items-center justify-center gap-1.5 h-9 rounded-[10px] text-14 font-semibold no-underline outline-none transition-[background-color] duration-120',
            isHovered ? 'bg-brand-50 text-brand-700' : 'bg-white text-brand-600',
            'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        Open dashboard
        <Icon name="arrow" size={16} />
      </Link>
    </article>
  )
}

export function MiniDashboard({ cards }: { cards: DashboardCard[] }) {
  return (
    <section aria-labelledby="mini-dashboard" className="flex flex-col gap-4 min-w-0">
      <h2 id="mini-dashboard" className="flex items-center gap-3 m-0 h-8 text-16 leading-[24px] font-semibold tracking-[-.005em]">
        <span className="shrink-0 grid place-items-center w-8 h-8 rounded-[10px] bg-brand-50 text-brand-600">
          <Icon name="chart" size={18} />
        </span>
        Summary
      </h2>
      {cards.map((c) => (
        <Card key={c.id} card={c} />
      ))}
    </section>
  )
}
