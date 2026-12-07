import type { CSSProperties, ReactNode } from 'react'
import {
  Button as AriaButton,
  Text,
  UNSTABLE_Toast as AriaToast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
} from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Glyph } from './Icon'

export type ToastTone = 'ok' | 'err' | 'info'

export interface ToastContentData {
  tone?: ToastTone
  title?: ReactNode
  message: ReactNode
  href?: string
  link?: string
}

const TIMEOUT = 4200
const queue = new ToastQueue<ToastContentData>({ maxVisibleToasts: 3 })

export function toast(content: ToastContentData, options: { sticky?: boolean } = {}) {
  return queue.add(content, options.sticky ? {} : { timeout: TIMEOUT })
}

export const simulated = () => toast({ tone: 'info', message: 'Simulated in the prototype.' })

const ICON: Record<ToastTone, string> = { ok: 'check', err: 'alert', info: 'info-solid' }
const ICON_BG: Record<ToastTone, string> = { ok: 'bg-green-600', err: 'bg-red-700', info: 'bg-brand-500' }

export function Toasts() {
  return (
    <ToastRegion
      queue={queue}
      className="fixed end-5 bottom-5 z-60 flex flex-col items-end gap-2 outline-none"
      style={({ isHovered, isFocused }) => ({ '--pilar-toast-play': isHovered || isFocused ? 'paused' : 'running' }) as CSSProperties}
    >
      {({ toast: t }) => {
        const tone = t.content.tone ?? 'ok'
        return (
          <AriaToast
            toast={t}
            className="relative overflow-hidden flex items-start gap-3 w-[min(400px,100vw-32px)] [box-sizing:border-box] pt-3 pb-3.5 pr-2.5 pl-3 rounded-xl bg-ink text-white shadow-pop font-sans text-14 outline-none [animation:ams-toast-in_.45s_var(--ease-emph)_both] motion-reduce:[animation:none]"
          >
            <span
              className={cx(
                'shrink-0 w-7 h-7 rounded-lg grid place-items-center [animation:ams-pop-in_.5s_var(--ease-emph)_.12s_both] motion-reduce:[animation:none]',
                ICON_BG[tone],
              )}
            >
              <Glyph name={ICON[tone]} size={16} strokeWidth={2} />
            </span>
            <ToastContent className="flex-1 min-w-0 flex flex-col gap-0.5 pt-1 leading-[20px]">
              {t.content.title && (
                <Text slot="title" className="font-semibold text-14">
                  {t.content.title}
                </Text>
              )}
              <Text slot="description" className={t.content.title ? 'text-[#c3cedd]' : 'text-white'}>
                {t.content.message}
              </Text>
              {t.content.href && (
                <a href={t.content.href} className="mt-0.5 text-sky-200 font-medium no-underline">
                  {t.content.link ?? 'Open'}
                </a>
              )}
            </ToastContent>
            <AriaButton
              slot="close"
              aria-label="Dismiss"
              className="shrink-0 w-6.5 h-6.5 border-0 rounded-lg bg-transparent text-[#8fa0b8] grid place-items-center cursor-pointer data-hovered:bg-[#ffffff1a] data-hovered:text-white"
            >
              <Glyph name="x" size={14} />
            </AriaButton>
            {t.timeout && (
              <span
                aria-hidden
                className={cx(
                  'absolute start-0 bottom-0 w-full h-[3px] [transform-origin:0] [animation:ams-shrink-x_4200ms_linear_both] [animation-play-state:var(--pilar-toast-play,running)] motion-reduce:[animation:none] motion-reduce:opacity-0',
                  tone === 'err'
                    ? '[background-image:linear-gradient(90deg,#f0a39c,var(--color-red-700))]'
                    : '[background-image:linear-gradient(90deg,var(--color-sky-300),var(--color-brand-500))]',
                )}
              />
            )}
          </AriaToast>
        )
      }}
    </ToastRegion>
  )
}
