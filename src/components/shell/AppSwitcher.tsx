import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger, Heading, Popover } from 'react-aria-components'
import { APPS, appHome, currentApp, useAppNavigate } from '../../lib/apps'
import { cx } from '../../lib/cx'
import { Icon } from '../ui/Icon'

export function AppSwitcher({ className }: { className: (s: { isHovered: boolean; isFocusVisible: boolean }) => string }) {
  const go = useAppNavigate()
  const here = currentApp().id
  return (
    <DialogTrigger>
      <AriaButton aria-label="Switch application" className={className}>
        <Icon name="apps" size={20} />
      </AriaButton>
      <Popover
        placement="bottom end"
        offset={8}
        className={({ isEntering, isExiting }) =>
          cx(
            'w-[min(340px,_100vw_-_24px)] rounded-xl bg-white border border-line-strong shadow-pop [transform-origin:100%_0] outline-none',
            isEntering &&
              '[animation-name:ams-menu-in] [animation-duration:320ms] [animation-timing-function:var(--ease-emph)] motion-reduce:[animation-name:none]',
            isExiting &&
              '[animation-name:ams-menu-out] [animation-duration:.18s] [animation-timing-function:var(--ease-standard)] [animation-fill-mode:forwards] motion-reduce:[animation-name:none]',
          )
        }
      >
        <AriaDialog aria-label="Switch application" className="flex flex-col outline-none font-sans">
          {({ close }) => (
            <>
              <Heading slot="title" className="m-0 pt-4 px-4 pb-2 text-14 leading-[20px] font-semibold text-ink">
                Applications
              </Heading>
              <ul className="m-0 px-2 pb-2 list-none flex flex-col gap-0.5">
                {APPS.map((app) => {
                  const home = appHome(app)
                  const current = app.id === here
                  return (
                    <li key={app.id}>
                      <AriaButton
                        isDisabled={!home}
                        onPress={() => {
                          close()
                          if (home && !current) go(home)
                        }}
                        className={({ isHovered, isFocusVisible, isDisabled }) =>
                          cx(
                            'w-full flex items-center gap-3 py-2 px-2 border-0 rounded-lg text-left font-sans outline-none',
                            isDisabled ? 'bg-transparent cursor-default' : 'cursor-pointer',
                            current ? 'bg-brand-50' : isHovered && !isDisabled ? 'bg-canvas' : 'bg-transparent',
                            isFocusVisible && 'shadow-focus',
                          )
                        }
                      >
                        <span
                          className={cx(
                            'shrink-0 grid place-items-center w-9 h-9 rounded-lg',
                            home ? 'bg-brand-100 text-brand-600' : 'bg-canvas text-gray-500',
                          )}
                        >
                          <Icon name={app.icon} size={20} />
                        </span>
                        <span className="flex-1 min-w-0 flex flex-col">
                          <span className={cx('text-14 leading-[20px] font-semibold', home ? 'text-ink' : 'text-gray-500')}>{app.name}</span>
                          <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">{app.sub}</span>
                        </span>
                        {current && (
                          <span aria-label="Current" className="shrink-0 grid place-items-center text-brand-600">
                            <Icon name="check" size={20} />
                          </span>
                        )}
                        {!home && <span className="shrink-0 text-12 leading-[18px] text-gray-500">Not available</span>}
                      </AriaButton>
                    </li>
                  )
                })}
              </ul>
              <div className="py-3 px-4 border-t border-t-line">
                <a
                  href="/apps"
                  onClick={(e) => {
                    e.preventDefault()
                    close()
                    go('/apps')
                  }}
                  className="text-14 leading-[20px] font-medium text-brand-600 no-underline hover:underline focus-visible:shadow-focus outline-none rounded-sm"
                >
                  Go to Apps
                </a>
              </div>
            </>
          )}
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  )
}
