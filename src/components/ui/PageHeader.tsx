import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from '../../lib/cx'

const ENTER_STUCK =
  '[animation-name:ams-drop-in] motion-reduce:[animation-name:none] [animation-duration:200ms] [animation-timing-function:var(--ease-standard)]'
const ENTER_FULL =
  '[animation-name:ams-page-in] motion-reduce:[animation-name:none] [animation-duration:200ms] [animation-timing-function:var(--ease-standard)]'
const STICKY =
  "sticky top-[calc(64px_+_1px)] z-6 bg-white border-b transition-[border-color,box-shadow] duration-200 ease-standard before:content-[''] before:absolute before:left-0 before:right-0 before:bottom-full before:h-4 before:bg-white"

export function PageHeader({
  kicker,
  title,
  sub,
  actions,
  sticky = false,
}: {
  kicker?: ReactNode
  title: ReactNode
  sub?: ReactNode
  actions?: ReactNode
  sticky?: boolean
}) {
  const sentinel = useRef<HTMLSpanElement>(null)
  const header = useRef<HTMLElement>(null)
  const [past, setPast] = useState(false)
  useEffect(() => {
    if (!sticky || !sentinel.current) return
    const topBar = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--top-bar') || '65', 10) || 65
    const observer = new IntersectionObserver(([entry]) => setPast(!entry.isIntersecting), { rootMargin: `-${topBar}px 0px 0px 0px` })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [sticky])
  const stuck = sticky && past
  const fullHeight = useRef(0)
  const wasStuck = useRef(false)
  if (stuck) wasStuck.current = true
  useLayoutEffect(() => {
    const el = header.current
    const parent = el?.parentElement
    if (!sticky || !el || !parent) return
    parent.style.overflowAnchor = 'none'
    // Keeps the content below in place when the header shrinks to its stuck bar.
    const measure = () => {
      const height = el.offsetHeight
      if (!stuck) fullHeight.current = height
      el.style.marginBottom = stuck && fullHeight.current > height ? `calc(16px + ${fullHeight.current - height}px)` : ''
      parent.style.setProperty('--page-head', `${height}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [sticky, stuck])
  useEffect(() => {
    const parent = header.current?.parentElement
    return () => {
      parent?.style.removeProperty('--page-head')
      parent?.style.removeProperty('overflow-anchor')
    }
  }, [])
  const enter = stuck ? ENTER_STUCK : wasStuck.current && ENTER_FULL
  return (
    <>
      {sticky && <span ref={sentinel} aria-hidden className="block h-0" />}
      <header
        ref={header}
        className={cx(
          'flex justify-between gap-4 mb-4 font-sans',
          stuck ? 'flex-nowrap items-center py-2' : 'flex-wrap items-end',
          sticky && STICKY,
          sticky && (stuck ? 'border-b-line shadow-[0_6px_12px_-12px_#0f172a59]' : 'border-b-transparent'),
        )}
      >
        <div
          className={cx(
            'min-w-0 flex',
            stuck ? '[flex:1_1_0px] flex-row items-center gap-3' : '[flex:320px] flex-col gap-1',
            enter,
          )}
        >
          {kicker && !stuck && <span className="text-12 leading-[18px] font-medium text-gray-700">{kicker}</span>}
          <h1
            className={
              stuck
                ? 'm-0 font-semibold text-ink [flex:0_auto] min-w-0 overflow-hidden text-ellipsis text-16 leading-[24px] tracking-[0] whitespace-nowrap'
                : 'm-0 text-24 leading-[32px] font-semibold tracking-[-.01em] text-ink'
            }
          >
            {title}
          </h1>
          {sub && (
            <div
              className={
                stuck
                  ? 'flex items-center gap-2 text-gray-700 flex-[1_1_0] flex-nowrap min-w-0 mt-0 overflow-hidden whitespace-nowrap text-ellipsis text-12 leading-[18px]'
                  : 'flex flex-wrap items-center gap-2 mt-1 text-gray-700 text-14 leading-[20px]'
              }
            >
              {sub}
            </div>
          )}
        </div>
        {actions && <div className={cx('flex gap-2', stuck ? 'flex-nowrap shrink-0' : 'flex-wrap', enter)}>{actions}</div>}
      </header>
    </>
  )
}

export function ListPage({
  kicker,
  title,
  sub,
  actions,
  children,
}: {
  kicker?: ReactNode
  title: ReactNode
  sub?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <PageHeader kicker={kicker} title={title} sub={sub} actions={actions} />
      {children}
    </div>
  )
}
