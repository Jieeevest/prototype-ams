import { Link } from 'react-aria-components'
import { Icon } from '../../components/ui/Icon'
import { cx } from '../../lib/cx'
import type { Metric, Snapshot, StageState } from '../../lib/tasks'

export interface DashboardCard {
  id: string
  name: string
  icon: string
  href: string
  snapshot: Snapshot
}

const STAGE_TEXT: Record<StageState, string> = { done: 'done', current: 'in progress', todo: 'not started' }
const TONE_TEXT = { bad: 'text-red-700', warn: 'text-amber-600', ok: 'text-green-800' }

const linkClass = ({ isHovered, isFocusVisible }: { isHovered: boolean; isFocusVisible: boolean }) =>
  cx('flex flex-col gap-1 py-2 px-2 -mx-2 rounded-lg text-ink no-underline outline-none', isHovered && 'bg-canvas', isFocusVisible && 'shadow-focus')

function MetricRow({ m }: { m: Metric }) {
  return (
    <li>
      <Link href={m.href} className={linkClass}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-14 leading-[20px] text-gray-700">{m.label}</span>
          <b className={cx('text-18 leading-[26px] font-semibold tabular-nums', m.tone ? TONE_TEXT[m.tone] : 'text-ink')}>{m.value}</b>
        </span>
        {m.progress !== undefined && (
          <span aria-hidden className="h-1.5 rounded-full bg-line overflow-hidden">
            <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round(m.progress * 100)}%` }} />
          </span>
        )}
        {m.note && <span className="text-12 leading-[18px] text-gray-700">{m.note}</span>}
      </Link>
    </li>
  )
}

function Card({ card }: { card: DashboardCard }) {
  const { headline, metrics } = card.snapshot
  const current = headline?.stages.find((s) => s.state !== 'done')
  return (
    <article className="flex flex-col gap-2 p-4 rounded-xl border border-line-strong bg-white">
      <header className="flex items-center gap-2">
        <span className="shrink-0 grid place-items-center w-8 h-8 rounded-lg bg-brand-900 text-white">
          <Icon name={card.icon} size={16} />
        </span>
        <b className="flex-1 text-16 leading-[24px] font-semibold">{card.name}</b>
      </header>
      {headline && (
        <Link href={headline.href} className={linkClass}>
          <span className="text-12 leading-[18px] font-medium tracking-[.04em] uppercase text-gray-700">Active project</span>
          <b className="text-14 leading-[20px] font-semibold">{headline.title}</b>
          <span className="text-12 leading-[18px] text-gray-700">
            {headline.sub} · Stage: <b className="font-semibold text-ink">{current?.label ?? 'Done'}</b>
          </span>
          <ol aria-label="Project stages" className="m-0 mt-1 p-0 list-none flex gap-1">
            {headline.stages.map((s) => (
              <li
                key={s.label}
                title={`${s.label}: ${STAGE_TEXT[s.state]}`}
                className={cx('flex-1 h-1.5 rounded-full', s.state === 'done' ? 'bg-green-600' : s.state === 'current' ? 'bg-brand-600' : 'bg-line')}
              >
                <span className="sr-only">
                  {s.label}: {STAGE_TEXT[s.state]}
                </span>
              </li>
            ))}
          </ol>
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
            'self-start inline-flex items-center gap-1 text-brand-600 text-14 font-semibold outline-none rounded-sm',
            isHovered ? 'underline' : 'no-underline',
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
    <section aria-labelledby="mini-dashboard" className="flex flex-col gap-3 min-w-0">
      <h2 id="mini-dashboard" className="m-0 text-16 leading-[24px] font-semibold">
        At a glance
      </h2>
      {cards.map((c) => (
        <Card key={c.id} card={c} />
      ))}
    </section>
  )
}
