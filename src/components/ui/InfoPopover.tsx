import type { ReactNode } from 'react'
import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger, Heading, Popover } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'

interface InfoPopoverProps {
  label: string
  title?: ReactNode
  children: ReactNode
  placement?: 'bottom start' | 'bottom end' | 'bottom' | 'top' | 'right' | 'left'
  trigger?: ReactNode
}

export function InfoPopover({ label, title, children, placement = 'bottom start', trigger }: InfoPopoverProps) {
  return (
    <DialogTrigger>
      <AriaButton
        aria-label={label}
        className={({ isHovered, isFocusVisible, isPressed }) =>
          cx(
            'shrink-0 inline-grid place-items-center p-0 border-0 rounded-full cursor-pointer outline-none',
            trigger ? 'min-w-6 h-6 bg-transparent' : 'w-6 h-6',
            !trigger && (isHovered || isPressed ? 'bg-brand-50 text-brand-800' : 'bg-transparent text-gray-700'),
            !!trigger && (isHovered || isPressed) && 'underline',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        {trigger ?? <Icon name="info" size={16} />}
      </AriaButton>
      <Popover
        placement={placement}
        offset={6}
        className="w-[min(380px,92vw)] bg-white border border-line-strong rounded-xl shadow-pop outline-none data-entering:[animation:ams-drop-in-scale_200ms_var(--ease-emph)] motion-reduce:data-entering:[animation:none] data-exiting:opacity-0 data-exiting:transition-[opacity] data-exiting:duration-120"
      >
        <AriaDialog aria-label={label} className="flex flex-col gap-2 p-4 max-h-[70vh] overflow-auto font-sans text-14 leading-[20px] text-ink outline-none">
          {title ? (
            <Heading slot="title" className="m-0 font-sans text-14 leading-[20px] font-semibold text-ink">
              {title}
            </Heading>
          ) : null}
          {children}
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  )
}
