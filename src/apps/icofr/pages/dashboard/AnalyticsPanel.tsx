import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '../../../../components/ui/Button'
import { Icon } from '../../../../components/ui/Icon'
import { Spinner } from '../../../../components/ui/Spinner'
import { cx } from '../../../../lib/cx'

export interface AnalyticsFilters {
  project_id: string
  audit_period: string
}

export type PanelId = 'testing' | 'deficiency' | 'coverage' | 'trend'

const SUPERSET_URL = import.meta.env.VITE_SUPERSET_URL as string | undefined

export const SUPERSET_EMBEDS: Record<PanelId, string | undefined> = {
  testing: import.meta.env.VITE_SUPERSET_ICOFR_TESTING,
  deficiency: import.meta.env.VITE_SUPERSET_ICOFR_DEFICIENCY,
  coverage: import.meta.env.VITE_SUPERSET_ICOFR_COVERAGE,
  trend: import.meta.env.VITE_SUPERSET_ICOFR_TREND,
}

const EMBED_TIMEOUT_MS = 15000

export const embedUrl = (dashboard: string, filters: AnalyticsFilters) =>
  `${SUPERSET_URL}/superset/dashboard/${dashboard}/?${new URLSearchParams({ standalone: '3', ...filters })}`

export function PanelState({ icon, title, text, action }: { icon: string; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-2 py-6 px-4 text-center rounded-[10px] bg-[#F5F8FD]">
      <span className="grid place-items-center w-9 h-9 rounded-full bg-white text-gray-700 shadow-[inset_0_0_0_1px_#E2E8F0]">
        <Icon name={icon} size={18} />
      </span>
      <b className="text-14 leading-[20px] font-semibold text-ink">{title}</b>
      {text && <p className="m-0 max-w-[44ch] text-12 leading-[18px] text-gray-700">{text}</p>}
      {action}
    </div>
  )
}

function SupersetFrame({ title, src }: { title: string; src: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setState('loading')
    const timer = window.setTimeout(() => setState((s) => (s === 'loading' ? 'error' : s)), EMBED_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [src, attempt])
  return (
    <div className="relative flex-1 flex flex-col">
      {state === 'error' ? (
        <PanelState
          icon="alert"
          title="Superset did not respond"
          text="The embedded chart could not be loaded. Check the Superset connection, then retry."
          action={
            <Button size="sm" variant="secondary" icon={<Icon name="refresh" size={16} />} onPress={() => setAttempt(attempt + 1)}>
              Retry
            </Button>
          }
        />
      ) : (
        <>
          <iframe key={attempt} title={title} src={src} onLoad={() => setState('ready')} className="flex-1 w-full min-h-0 border-0 rounded-[10px]" />
          {state === 'loading' && (
            <div className="absolute inset-0 grid place-items-center rounded-[10px] bg-white">
              <span className="flex items-center gap-2 text-12 text-gray-700">
                <Spinner />
                Loading from Superset
              </span>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function AnalyticsPanel({
  id,
  title,
  subtitle,
  filters,
  empty,
  actions,
  className,
  children,
}: {
  id: PanelId
  title: string
  subtitle: string
  filters: AnalyticsFilters
  empty?: { title: string; text: ReactNode } | null
  actions?: ReactNode
  className?: string
  children: ReactNode
}) {
  const dashboard = SUPERSET_URL ? SUPERSET_EMBEDS[id] : undefined
  return (
    <section
      aria-label={title}
      data-panel={id}
      data-filters={JSON.stringify(filters)}
      className={cx('flex flex-col gap-4 min-w-0 min-h-80 p-5 rounded-xl border border-[#E2E8F0] bg-white shadow-card', className)}
    >
      <header className="flex flex-wrap items-start gap-[8px_12px]">
        <span className="flex-1 min-w-50 flex flex-col gap-0.5">
          <h3 className="m-0 text-16 leading-[24px] font-semibold text-ink">{title}</h3>
          <span className="text-12 leading-[18px] text-gray-700">{subtitle}</span>
        </span>
        {actions}
        {dashboard && (
          <span className="shrink-0 inline-flex items-center gap-1.5 h-6 px-2 rounded-md bg-[#E8F0FB] text-[#1769D2] text-12 font-medium">
            <Icon name="chart" size={14} />
            Superset
          </span>
        )}
      </header>
      {dashboard ? (
        <SupersetFrame title={title} src={embedUrl(dashboard, filters)} />
      ) : empty ? (
        <PanelState icon="chart" title={empty.title} text={empty.text} />
      ) : (
        children
      )}
    </section>
  )
}
