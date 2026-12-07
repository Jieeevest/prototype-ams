import { cx } from '../../lib/cx'
import { STATUS_TONE, TONE_CLASS, TONE_ICON, WORKFLOW_STATUSES, type Tone } from '../../lib/tones'
import { Icon } from './Icon'
import { Tag } from './Tag'

export function StatusPill({ label, tone, size = 'md' }: { label: string; tone?: Tone; size?: 'md' | 'sm' }) {
  if (!WORKFLOW_STATUSES.has(label)) return <Tag label={label} tone={STATUS_TONE[label] ?? tone} size={size} />
  const t = STATUS_TONE[label] ?? tone ?? 'grey'
  const icon = TONE_ICON[t]
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 shrink-0 ps-1.5 rounded-full font-sans text-12 font-medium whitespace-nowrap',
        size === 'sm' ? 'h-5 pe-2 leading-[16px]' : 'h-6 pe-2.5 leading-[18px]',
        TONE_CLASS[t],
      )}
    >
      {icon ? (
        <Icon name={icon} size={size === 'sm' ? 12 : 14} />
      ) : (
        <i aria-hidden className="w-2 h-2 mx-0.5 rounded-full border-[1.5px] border-current" />
      )}
      {label}
    </span>
  )
}
