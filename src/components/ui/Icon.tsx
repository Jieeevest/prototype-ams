import { ICONS } from './icons'

interface IconProps {
  name: string
  size?: number
  label?: string
  strokeWidth?: number
}

export function Icon({ name, size = 20, label, strokeWidth = 1.5 }: IconProps) {
  return <Glyph name={name} size={size} label={label} strokeWidth={strokeWidth} />
}

// Icon forces one stroke weight; Glyph keeps each glyph's own weight unless strokeWidth is given.
export function Glyph({ name, size = 24, label, strokeWidth, className }: IconProps & { className?: string }) {
  const nodes = ICONS[name] ?? []
  const stroke = strokeWidth === undefined ? {} : { strokeWidth, stroke: 'currentColor' }
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      color="currentColor"
      className={className}
      aria-hidden={!label || undefined}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      {nodes.map(([tag, attrs], i) =>
        tag === 'path' ? (
          <path key={i} stroke="currentColor" {...attrs} {...stroke} />
        ) : (
          <circle key={i} stroke="currentColor" {...attrs} {...stroke} />
        ),
      )}
    </svg>
  )
}
