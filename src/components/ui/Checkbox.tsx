import type { ReactNode } from 'react'
import { Checkbox as AriaCheckbox, type CheckboxProps as AriaCheckboxProps } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'

interface CheckboxProps extends Omit<AriaCheckboxProps, 'children' | 'className'> {
  children?: ReactNode
}

export function Checkbox({ children, ...rest }: CheckboxProps) {
  return (
    <AriaCheckbox
      {...rest}
      className={({ isDisabled }) =>
        cx(
          'inline-flex items-start gap-2 font-sans text-14 leading-[20px] text-ink outline-none',
          isDisabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer',
        )
      }
    >
      {({ isSelected, isFocusVisible, isHovered }) => (
        <>
          <span
            className={cx(
              'grid place-items-center shrink-0 w-5 h-5 rounded-sm text-white transition-[background-color,box-shadow] duration-120',
              isSelected ? 'bg-brand-600' : 'bg-white',
              isFocusVisible
                ? 'shadow-focus'
                : isSelected
                  ? 'shadow-none'
                  : isHovered
                    ? 'shadow-[inset_0_0_0_1px_var(--color-brand-600)]'
                    : 'shadow-[inset_0_0_0_1px_var(--color-gray-300)]',
            )}
          >
            {isSelected && <Icon name="check" size={14} />}
          </span>
          {children && <span className="min-w-0">{children}</span>}
        </>
      )}
    </AriaCheckbox>
  )
}
