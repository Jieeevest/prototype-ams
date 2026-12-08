import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { SEVERITY_TONE, STATUS_TONE, TONE_VARS, statusLabel, type Tone } from '../../lib/tones'
import { Icon } from './Icon'

const QUIET: Tone[] = ['grey', 'idle', 'void']

export function Tag({ label, tone, size = 'md' }: { label: ReactNode; tone?: Tone; size?: 'md' | 'sm' }) {
  const t = tone ?? (typeof label === 'string' ? (STATUS_TONE[label] ?? SEVERITY_TONE[label]) : undefined)
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 shrink-0 max-w-full rounded-md border border-line-strong bg-white font-sans text-12 font-medium text-ink whitespace-nowrap',
        size === 'sm' ? 'h-5 px-1.5 leading-[16px]' : 'h-6 px-2 leading-[18px]',
        t && TONE_VARS[t],
      )}
    >
      {t && !QUIET.includes(t) && <i aria-hidden className="shrink-0 w-1.5 h-1.5 rounded-full bg-[var(--t)]" />}
      <span className="min-w-0 overflow-hidden text-ellipsis">{typeof label === 'string' ? statusLabel(label) : label}</span>
    </span>
  )
}

export function Meta({ icon, tone, children }: { icon?: string; tone?: 'bad' | 'warn' | 'ok'; children: ReactNode }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 min-w-0 font-sans text-12 leading-[18px]',
        tone === 'bad' ? 'text-red-700 font-medium' : tone === 'warn' ? 'text-amber-600 font-medium' : tone === 'ok' ? 'text-green-800' : 'text-gray-700',
      )}
    >
      {icon && <Icon name={icon} size={14} />}
      <span className="min-w-0">{children}</span>
    </span>
  )
}
