import type { CSSProperties } from 'react'
import { cx } from '../../lib/cx'
import { initials } from '../../lib/format'

const PALETTE: Array<[string, string]> = [
  ['#D9E6FA', '#06377C'],
  ['#E2F3F1', '#0F766E'],
  ['#EEEAFB', '#5B3FC4'],
  ['#E3F4FC', '#0F5F84'],
  ['#F1F3F7', '#313B4A'],
]

const SIZE = { sm: 'w-7 h-7 text-10', md: 'w-8 h-8 text-12', lg: 'w-9 h-9 text-12' }

export function Avatar({
  name,
  size = 'md',
  ring,
  breathe,
}: {
  name: string
  size?: keyof typeof SIZE
  ring?: string
  breathe?: boolean
}) {
  let hash = 0
  for (const ch of name) hash = (hash + ch.charCodeAt(0)) % PALETTE.length
  const [bg, fg] = PALETTE[hash]
  const style = { backgroundColor: bg, color: fg, ...(ring ? { '--pilar-ring': ring } : {}) } as CSSProperties
  return (
    <span
      aria-hidden
      className={cx(
        'relative grid place-items-center shrink-0 rounded-full font-sans font-medium',
        SIZE[size],
        ring !== undefined && 'shadow-[0_0_0_2px_#fff,0_0_0_3.5px_var(--pilar-ring)]',
        breathe && '[animation:ams-pilar-pulse_2.4s_infinite] motion-reduce:[animation:none]',
      )}
      style={style}
    >
      {initials(name)}
    </span>
  )
}
