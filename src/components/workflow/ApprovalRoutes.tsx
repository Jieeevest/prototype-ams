import type { Workflow } from '../../lib/types'
import { cx } from '../../lib/cx'
import { Icon } from '../ui/Icon'
import { StatusPill } from '../ui/StatusPill'

const ROLE_CHIP =
  'py-0 px-2 rounded-sm bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-12 leading-[20px] font-semibold text-ink'
const STEP_LABEL = 'text-12 leading-[18px] text-gray-700'

export interface ApprovalRoute {
  key: string
  label: string
  wf: Workflow
}

export function ApprovalRoutes({
  routes,
  current,
  currentLabel = 'This MAPA',
}: {
  routes: ApprovalRoute[]
  current: string
  currentLabel?: string
}) {
  return (
    <ul className="flex flex-col gap-2 m-0 p-0 list-none font-sans">
      {routes.map((r) => (
        <li
          key={r.key}
          className={cx('flex flex-col gap-2 py-3 px-4 rounded-xl border', r.key === current ? 'border-brand-300 bg-brand-50' : 'border-line')}
        >
          <span className="flex items-center gap-2 text-14 leading-[20px] font-medium text-ink">
            {r.label}
            {r.key === current && <StatusPill label={currentLabel} tone="blue" size="sm" />}
          </span>
          <ol className="flex flex-wrap items-center gap-2 m-0 p-0 list-none text-gray-500">
            <li className="inline-flex items-center gap-2">
              <span className={ROLE_CHIP}>{r.wf.maker.join(' / ')}</span>
              <span className={STEP_LABEL}>{r.wf.makerLabel ?? 'Maker'}</span>
            </li>
            {r.wf.steps.map((s) => (
              <li key={s.label} className="inline-flex items-center gap-2">
                <Icon name="right" size={14} />
                <span className={ROLE_CHIP}>{s.role}</span>
                <span className={STEP_LABEL}>{s.label}</span>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  )
}
