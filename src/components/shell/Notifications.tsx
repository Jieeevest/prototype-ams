import { Fragment, useEffect, useRef, useState, type MouseEvent } from 'react'
import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger, Popover, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { formatStamp, MONTHS, relativeTime } from '../../lib/format'
import { Avatar } from '../ui/Avatar'
import { actionKind } from '../ui/History'
import { Glyph, Icon } from '../ui/Icon'
import { TabPanel, Tabs } from '../ui/Tabs'

export interface WaitingItem {
  id: string
  docType: string
  docNo: string
  title: string
  step: string
  stepAt: number
  stepCount: number
  icon: string
  from?: string
  at?: string
  href: string
  app?: string
}

export interface ActivityItem {
  id: string
  user: string
  action: string
  docType: string
  docNo: string
  note?: string
  at: string
  href: string
  unread: boolean
  app?: string
}

const KIND_BG = { submit: 'bg-brand-500', approve: 'bg-green-600', reject: 'bg-red-700', reset: 'bg-gray-700' }
const KIND_ICON = { submit: 'send', approve: 'check', reject: 'x', reset: 'refresh' }

const RISE =
  '[animation-name:ams-rise-in] [animation-duration:.38s] [animation-timing-function:var(--ease-emph)] [animation-fill-mode:both] motion-reduce:[animation-name:none]'
const DIVIDER = 'shadow-[0_-1px_0_var(--color-line)]'

const monthOf = (at: string) => `${MONTHS[Number(at.slice(5, 7)) - 1]} ${at.slice(0, 4)}`

function shortWhen(at: string) {
  const rel = relativeTime(at)
  return rel === formatStamp(at) ? formatStamp(at.slice(0, 10)).replace(/ \d{4}$/, '') : rel
}

function EmptyItem({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <li className="flex flex-col items-center text-center gap-2 py-8 px-6 text-gray-700 text-12">
      <span className="w-12 h-12 rounded-full grid place-items-center mb-2 bg-tone-success-bg text-green-600 [animation-name:ams-bob] [animation-duration:3s] [animation-timing-function:ease-in-out] [animation-iteration-count:infinite] motion-reduce:[animation-name:none]">
        <Glyph name={icon} size={26} />
      </span>
      <b className="font-sans font-semibold text-16 text-ink">{title}</b>
      <small>{text}</small>
    </li>
  )
}

export function NotificationsMenu({
  roleName,
  waiting,
  activity,
  onOpen,
  onMarkAllRead,
  approvalsHref,
  emptyText,
  apps,
}: {
  roleName: string
  waiting: WaitingItem[]
  activity: ActivityItem[]
  onOpen: (href: string, id: string) => void
  onMarkAllRead: (app?: string) => void
  approvalsHref: string
  emptyText?: string
  apps?: Array<{ id: string; label: string }>
}) {
  const [tab, setTab] = useState<string>('you')
  const [scope, setScope] = useState('all')
  const inScope = (item: { app?: string }) => scope === 'all' || item.app === scope
  const [ringing, setRinging] = useState(false)
  const lastCount = useRef(waiting.length)

  useEffect(() => {
    if (waiting.length > lastCount.current) {
      setRinging(true)
      const timer = window.setTimeout(() => setRinging(false), 900)
      lastCount.current = waiting.length
      return () => window.clearTimeout(timer)
    }
    lastCount.current = waiting.length
  }, [waiting.length])

  const unreadAll = activity.filter((a) => a.unread).length
  const shownWaiting = waiting.filter(inScope)
  const shownActivity = activity.filter(inScope)
  const unread = shownActivity.filter((a) => a.unread).length
  const scopes = apps && apps.length > 1 ? [{ id: 'all', label: 'All' }, ...apps] : []
  const countOf = (id: string) =>
    waiting.filter((w) => id === 'all' || w.app === id).length + activity.filter((a) => a.unread && (id === 'all' || a.app === id)).length

  return (
    <DialogTrigger>
      <AriaButton
        aria-label={`Notifications, ${waiting.length} waiting for you`}
        className={({ isHovered, isPressed, isFocusVisible }) =>
          cx(
            'relative w-9 h-9 p-0 border-0 rounded-lg grid place-items-center cursor-pointer outline-none',
            isPressed ? 'bg-brand-100' : isHovered ? 'bg-canvas' : 'bg-transparent',
            isPressed || isHovered ? 'text-brand-600' : 'text-gray-700',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <span
          className={cx(
            ringing &&
              'grid [transform-origin:50%_8%] [animation-name:ams-bell-ring] [animation-duration:.9s] motion-reduce:[animation-name:none]',
          )}
        >
          <Icon name="bell" size={20} />
        </span>
        {waiting.length > 0 ? (
          <b className="absolute top-1 right-1 min-w-4 h-4 px-1 [box-sizing:border-box] rounded-full bg-red-500 text-white font-sans text-10 leading-[16px] font-medium shadow-[0_0_0_2px_var(--color-white)]">
            <i
              aria-hidden
              className="absolute inset-0 [z-index:-1] rounded-full bg-red-500 [animation-name:ams-ping] [animation-duration:1.8s] [animation-iteration-count:infinite] [animation-timing-function:var(--ease-standard)] motion-reduce:[animation-name:none]"
            />
            {waiting.length}
          </b>
        ) : (
          unreadAll > 0 && (
            <i className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-sky-300 shadow-[0_0_0_2px_var(--color-white)]" />
          )
        )}
      </AriaButton>
      <Popover
        placement="bottom end"
        offset={8}
        className={({ isEntering, isExiting }) =>
          cx(
            'w-[min(400px,_100vw_-_24px)] max-h-[min(620px,_100vh_-_80px)] flex rounded-xl bg-white border border-line-strong shadow-pop [transform-origin:100%_0] outline-none',
            isEntering &&
              '[animation-name:ams-menu-in] [animation-duration:320ms] [animation-timing-function:var(--ease-emph)] motion-reduce:[animation-name:none]',
            isExiting &&
              '[animation-name:ams-menu-out] [animation-duration:.18s] [animation-timing-function:var(--ease-standard)] [animation-fill-mode:forwards] motion-reduce:[animation-name:none]',
          )
        }
      >
        <AriaDialog aria-label="Notifications" className="flex flex-col w-full min-h-0 outline-none font-sans">
          {({ close }) => {
            const open = (e: MouseEvent, href: string, id: string) => {
              e.preventDefault()
              close()
              onOpen(href, id)
            }
            return (
              <>
                <header className="flex items-center justify-between gap-3 pt-3 px-4 pb-2">
                  <div className="flex flex-col leading-[24px]">
                    <b className="font-sans font-semibold text-16 tracking-[-.01em]">Notifications</b>
                    <small className="text-12 text-gray-700">{roleName}</small>
                  </div>
                  <AriaButton
                    isDisabled={!unread}
                    onPress={() => onMarkAllRead(scope === 'all' ? undefined : scope)}
                    className={({ isHovered, isDisabled }) =>
                      cx(
                        'inline-flex items-center gap-2 h-7 px-3 border-0 rounded-lg font-sans text-12 font-medium',
                        isDisabled
                          ? 'bg-transparent text-gray-500 cursor-default'
                          : cx(isHovered ? 'bg-brand-50' : 'bg-transparent', 'text-brand-600 cursor-pointer'),
                      )
                    }
                  >
                    <Glyph name="tick" size={14} />
                    Mark all read
                  </AriaButton>
                </header>
                {scopes.length > 0 && (
                  <ToggleButtonGroup
                    aria-label="Filter notifications by application"
                    selectionMode="single"
                    disallowEmptySelection
                    selectedKeys={[scope]}
                    onSelectionChange={(keys) => setScope(String([...keys][0]))}
                    className="flex gap-0.5 mx-4 mb-2 p-0.5 rounded-lg bg-canvas"
                  >
                    {scopes.map((s) => (
                      <ToggleButton
                        key={s.id}
                        id={s.id}
                        className={({ isSelected, isHovered, isFocusVisible }) =>
                          cx(
                            'flex-1 inline-flex items-center justify-center gap-1.5 h-7 px-2.5 border-0 rounded-md font-sans text-12 font-medium cursor-pointer outline-none',
                            isSelected ? 'bg-white text-ink shadow-card' : cx('bg-transparent', isHovered ? 'text-ink' : 'text-gray-700'),
                            isFocusVisible && 'shadow-focus',
                          )
                        }
                      >
                        {s.label}
                        <span className="tabular-nums text-gray-700">{countOf(s.id)}</span>
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                )}
                <div className="flex-1 min-h-0 overflow-y-auto px-4 overscroll-contain">
                  <Tabs
                    label="Notification views"
                    variant="segmented"
                    selectedKey={tab}
                    onSelectionChange={(key) => setTab(String(key))}
                    items={[
                      { id: 'you', label: 'For you', count: shownWaiting.length || undefined },
                      { id: 'activity', label: 'Activity', count: unread || undefined },
                    ]}
                  >
                    <TabPanel id="you">
                      <ul className="list-none my-2 -mx-2 p-0">
                        {shownWaiting.length === 0 && (
                          <EmptyItem icon="okc" title="You're all caught up" text={emptyText ?? `Nothing waits on ${roleName}.`} />
                        )}
                        {shownWaiting.map((w, i) => (
                          <li key={w.id} style={{ animationDelay: `${60 + i * 28}ms` }} className={cx(RISE, i > 0 && DIVIDER)}>
                            <a
                              href={w.href}
                              onClick={(e) => open(e, w.href, w.id)}
                              className="grid gap-3 items-start rounded-lg text-ink no-underline bg-transparent hover:bg-canvas transition-[background-color] duration-150 grid-cols-[32px_minmax(0,_1fr)] p-3"
                            >
                              <span className="w-7 h-7 rounded-lg grid place-items-center bg-brand-100 text-brand-600">
                                <Icon name={w.icon} size={18} />
                              </span>
                              <span className="min-w-0 flex flex-col gap-0.5">
                                <span className="flex items-baseline justify-between gap-2">
                                  <span className="text-14 leading-[20px] font-medium text-brand-600">{w.docType}</span>
                                  {w.at && (
                                    <time title={formatStamp(w.at)} className="font-sans text-12 text-gray-500 whitespace-nowrap">
                                      {formatStamp(w.at).split(' ').slice(0, 3).join(' ')}
                                    </time>
                                  )}
                                </span>
                                <b className="text-14 leading-[20px] font-semibold text-ink [display:-webkit-box] line-clamp-2 [-webkit-box-orient:vertical] overflow-hidden">
                                  {w.title}
                                </b>
                                <span className="overflow-hidden text-ellipsis whitespace-nowrap text-12 text-gray-500">
                                  <span className="tracking-[.03em]">{w.docNo}</span>
                                  {w.from ? ` · from ${w.from}` : ''}
                                </span>
                                <span className="flex items-center gap-2 mt-2 min-w-0 text-12 leading-[18px] text-gray-700 whitespace-nowrap overflow-hidden text-ellipsis">
                                  <span aria-hidden className="inline-flex gap-0.5 shrink-0">
                                    {Array.from({ length: w.stepCount }, (_, n) => (
                                      <i
                                        key={n}
                                        className={cx(
                                          'w-3 h-1 rounded-full',
                                          n < w.stepAt - 1 ? 'bg-green-600' : n === w.stepAt - 1 ? 'bg-brand-600' : 'bg-line-strong',
                                        )}
                                      />
                                    ))}
                                  </span>
                                  <span>
                                    Your step {w.stepAt} of {w.stepCount}: <b>{w.step}</b>
                                  </span>
                                </span>
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </TabPanel>
                    <TabPanel id="activity">
                      <ul className="list-none my-2 -mx-2 p-0">
                        {shownActivity.length === 0 && (
                          <EmptyItem icon="clock" title="No activity yet" text="Submissions and approvals will show up here." />
                        )}
                        {shownActivity.map((a, i) => {
                          const kind = actionKind(a.action)
                          const month = monthOf(a.at)
                          const newMonth = i === 0 || month !== monthOf(shownActivity[i - 1].at)
                          return (
                            <Fragment key={a.id}>
                              {newMonth && (
                                <li
                                  aria-hidden
                                  className="sticky -top-1 z-1 pt-2 px-2 pb-1 bg-[#fffffff0] text-14 font-medium leading-[20px] text-gray-500"
                                >
                                  {month}
                                </li>
                              )}
                              <li style={{ animationDelay: `${60 + i * 28}ms` }} className={cx(RISE, !newMonth && DIVIDER)}>
                                <a
                                  href={a.href}
                                  title={a.at}
                                  onClick={(e) => open(e, a.href, a.id)}
                                  className="grid gap-3 py-2 px-2 rounded-lg text-ink no-underline bg-transparent hover:bg-canvas transition-[background-color] duration-150 grid-cols-[32px_minmax(0,_1fr)_auto] items-center"
                                >
                                  <span className="relative w-8 h-8">
                                    <Avatar name={a.user} size="md" />
                                    <i
                                      className={cx(
                                        'absolute -right-[3px] -bottom-[3px] w-4 h-4 rounded-full grid place-items-center text-white shadow-[0_0_0_2px_#fff]',
                                        KIND_BG[kind],
                                      )}
                                    >
                                      <Glyph name={KIND_ICON[kind]} size={9} strokeWidth={2.4} />
                                    </i>
                                  </span>
                                  <span className="min-w-0 flex flex-col gap-0.5">
                                    <span className="text-14 leading-[20px] text-ink overflow-hidden text-ellipsis whitespace-nowrap">
                                      <b className={cx('text-ink', a.unread ? 'font-semibold' : 'font-medium')}>{a.user}</b> {a.action}
                                    </span>
                                    <span className="overflow-hidden text-ellipsis whitespace-nowrap text-12 text-gray-500">
                                      {a.docType} · {a.docNo}
                                    </span>
                                    {a.note && (
                                      <span className="mt-1 py-1 px-2 border-l-2 border-line-strong rounded-[0_4px_4px_0] bg-canvas text-12 text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
                                        {a.note}
                                      </span>
                                    )}
                                  </span>
                                  <span className="self-start pt-0.5 flex flex-col items-end gap-2">
                                    <time
                                      dateTime={a.at.replace(' ', 'T')}
                                      className={cx('font-sans text-12 whitespace-nowrap', a.unread ? 'text-brand-600' : 'text-gray-500')}
                                    >
                                      {shortWhen(a.at)}
                                    </time>
                                    {a.unread && <i aria-label="Unread" className="w-2 h-2 rounded-full bg-sky-300" />}
                                  </span>
                                </a>
                              </li>
                            </Fragment>
                          )
                        })}
                      </ul>
                    </TabPanel>
                  </Tabs>
                </div>
                <a
                  href={approvalsHref}
                  onClick={(e) => open(e, approvalsHref, 'inbox')}
                  className="flex items-center justify-center gap-2 p-3 border-t border-t-line font-medium text-14 text-brand-600 no-underline rounded-[0_0_12px_12px] bg-transparent hover:bg-brand-50"
                >
                  Open My Approvals <Glyph name="right" size={16} />
                </a>
              </>
            )
          }}
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  )
}
