import { cx } from '../../lib/cx'
import { STATUS_LABEL, STATUS_NO_ICON, STATUS_TONE, TONE_CLASS, TONE_ICON, TONE_SOLID, WORKFLOW_STATUSES, statusLabel, type Tone } from '../../lib/tones'
import { Icon } from './Icon'
import { Tag } from './Tag'

export function StatusPill({ label, tone, size = 'md', solid }: { label: string; tone?: Tone; size?: 'md' | 'sm'; solid?: boolean }) {
  if (!WORKFLOW_STATUSES.has(label) && !Object.values(STATUS_LABEL).includes(label)) return <Tag label={label} tone={STATUS_TONE[label] ?? tone} size={size} />
  const t = STATUS_TONE[label] ?? tone ?? 'grey'
  const icon = TONE_ICON[t]
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 shrink-0 rounded-full font-sans text-12 font-medium whitespace-nowrap',
        size === 'sm' ? 'h-5 pe-2 leading-[16px]' : 'h-6 pe-2.5 leading-[18px]',
        STATUS_NO_ICON.has(label) ? (size === 'sm' ? 'ps-2' : 'ps-2.5') : 'ps-1.5',
        solid ? TONE_SOLID[t] : TONE_CLASS[t],
      )}
    >
      {STATUS_NO_ICON.has(label) ? null : icon ? (
        <Icon name={icon} size={size === 'sm' ? 12 : 14} />
      ) : (
        <i aria-hidden className="w-2 h-2 mx-0.5 rounded-full border-[1.5px] border-current" />
      )}
      {statusLabel(label)}
    </span>
  )
}
