import { useState, type ReactNode } from 'react'
import { Button as AriaButton, Link as AriaLink, type ButtonProps as AriaButtonProps, type PressEvent } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Spinner } from './Spinner'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'sm'

const BASE =
  'appearance-none border-0 inline-flex items-center justify-center gap-2 rounded-lg font-sans text-14 font-semibold leading-none whitespace-nowrap relative overflow-hidden isolate outline-none transition-[background-color,box-shadow,transform] duration-120 ease-standard'

const SIZE: Record<ButtonSize, string> = { md: 'h-9 px-4 py-0', sm: 'h-7 px-3 py-0' }

const VARIANT: Record<ButtonVariant, { text: string; bg: string; hoverBg: string; shadow: string; hoverShadow?: string }> = {
  primary: {
    text: 'text-white',
    bg: 'bg-brand-600',
    hoverBg: 'bg-brand-700',
    shadow: 'shadow-[inset_0_-1px_#0000002e,0_1px_2px_#082a5e40]',
  },
  secondary: {
    text: 'text-ink',
    bg: 'bg-white',
    hoverBg: 'bg-canvas',
    shadow: 'shadow-[inset_0_0_0_1px_var(--color-line-strong),0_1px_2px_#0f16200d]',
    hoverShadow: 'shadow-[inset_0_0_0_1px_var(--color-gray-400)]',
  },
  ghost: { text: 'text-brand-600', bg: 'bg-transparent', hoverBg: 'bg-brand-50', shadow: '' },
  danger: {
    text: 'text-red-700',
    bg: 'bg-white',
    hoverBg: 'bg-red-50',
    shadow: 'shadow-[inset_0_0_0_1px_var(--color-red-200)]',
  },
}

interface ButtonState {
  isHovered?: boolean
  isPressed?: boolean
  isFocusVisible?: boolean
  isDisabled?: boolean
}

export function buttonClass(
  variant: ButtonVariant,
  size: ButtonSize,
  { isHovered, isPressed, isFocusVisible, isDisabled }: ButtonState,
  extra?: string,
) {
  const v = VARIANT[variant]
  return cx(
    BASE,
    SIZE[size],
    v.text,
    isHovered ? v.hoverBg : v.bg,
    isFocusVisible ? 'shadow-focus' : (isHovered && v.hoverShadow) || v.shadow,
    isPressed && '[transform:translateY(1px)_scale(.99)]',
    isDisabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer',
    extra,
  )
}

interface Ripple {
  id: number
  x: number
  y: number
  d: number
}

export interface ButtonProps extends Omit<AriaButtonProps, 'children' | 'className'> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  children?: ReactNode
  className?: string
}

export function Button({ variant = 'primary', size = 'md', icon, children, className, onPressStart, ...rest }: ButtonProps) {
  const [ripples, setRipples] = useState<Ripple[]>([])

  function handlePressStart(e: PressEvent) {
    onPressStart?.(e)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = (e.target as HTMLElement).getBoundingClientRect()
    const d = Math.max(rect.width, rect.height) * 2
    const id = Date.now() + Math.random()
    setRipples((r) => [...r, { id, x: e.x - d / 2, y: e.y - d / 2, d }])
    window.setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 600)
  }

  return (
    <AriaButton
      {...rest}
      onPressStart={handlePressStart}
      className={({ isHovered, isPressed, isFocusVisible, isDisabled, isPending }) =>
        buttonClass(variant, size, { isHovered, isPressed, isFocusVisible, isDisabled: isDisabled || isPending }, className)
      }
    >
      {({ isPending }) => (
        <>
          {isPending ? <Spinner size={16} tone={variant === 'primary' ? 'onBrand' : 'brand'} /> : icon}
          {children}
          {ripples.map((r) => (
            <span
              key={r.id}
              aria-hidden
              className={cx(
                'absolute -z-1 rounded-full pointer-events-none [animation:ams-ripple_.6s_var(--ease-standard)_forwards]',
                variant === 'primary' ? 'bg-white' : 'bg-current',
              )}
              style={{ left: r.x, top: r.y, width: r.d, height: r.d }}
            />
          ))}
        </>
      )}
    </AriaButton>
  )
}

export function LinkButton({
  href,
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className,
}: {
  href: string
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <AriaLink
      href={href}
      className={({ isHovered, isPressed, isFocusVisible }) =>
        buttonClass(variant, size, { isHovered, isPressed, isFocusVisible }, cx('[box-sizing:border-box] no-underline', className))
      }
    >
      {icon}
      {children}
    </AriaLink>
  )
}
