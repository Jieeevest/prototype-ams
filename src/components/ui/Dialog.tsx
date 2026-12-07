import type { ReactNode } from 'react'
import { Button as AriaButton, Dialog as AriaDialog, Heading, Modal, ModalOverlay, type ModalOverlayProps } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'

interface DialogProps extends Omit<ModalOverlayProps, 'className' | 'children'> {
  title: ReactNode
  children?: ReactNode
  footer?: ReactNode | ((close: () => void) => ReactNode)
  wide?: boolean
  role?: 'dialog' | 'alertdialog'
}

export function Dialog({ title, children, footer, wide = false, isDismissable = true, role, ...rest }: DialogProps) {
  return (
    <ModalOverlay
      {...rest}
      isDismissable={isDismissable}
      className={({ isEntering, isExiting }) =>
        cx(
          'fixed inset-0 z-50 flex justify-center items-start pt-[8vh] bg-white/50 backdrop-blur-[10px] backdrop-saturate-[1.4]',
          isEntering && '[animation:ams-fade-in_200ms_var(--ease-standard)] motion-reduce:[animation-duration:0s]',
          isExiting && '[animation:ams-fade-out_.18s_forwards] motion-reduce:[animation-duration:0s]',
        )
      }
    >
      <Modal
        className={({ isEntering, isExiting }) =>
          cx(
            'max-h-[84vh] flex bg-white border border-line rounded-2xl shadow-pop outline-none overflow-hidden',
            wide ? 'w-[min(920px,96vw)]' : 'w-[min(580px,94vw)]',
            isEntering && '[animation:ams-dialog-in_.28s_var(--ease-emph)] motion-reduce:[animation-duration:0s]',
            isExiting && '[animation:ams-pop-out_.18s_forwards] motion-reduce:[animation-duration:0s]',
          )
        }
      >
        <AriaDialog
          role={role}
          className="flex flex-col min-h-0 w-full overflow-hidden bg-white outline-none"
        >
          {({ close }) => (
            <>
              <header className="flex justify-between items-center gap-3 pt-5 pb-4 px-6 border-b border-line">
                <Heading slot="title" className="m-0 font-sans text-18 leading-[26px] font-semibold text-ink">
                  {title}
                </Heading>
                <AriaButton
                  aria-label="Close"
                  onPress={close}
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      'shrink-0 grid place-items-center w-7 h-7 border-0 rounded-lg cursor-pointer outline-none',
                      isHovered ? 'bg-canvas text-ink' : 'bg-transparent text-gray-500',
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  <Icon name="x" size={18} />
                </AriaButton>
              </header>
              <div className="flex flex-col gap-4 py-5 px-6 overflow-y-auto min-h-0 font-sans text-14 leading-[20px] text-ink">
                {children}
              </div>
              {footer != null && (
                <footer className="flex justify-end items-center gap-2 py-4 px-6 border-t border-line bg-gray-50">
                  {typeof footer === 'function' ? footer(close) : footer}
                </footer>
              )}
            </>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  )
}
