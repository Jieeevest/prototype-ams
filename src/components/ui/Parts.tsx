import { Children, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Tab as AriaTab, TabList, TabPanel as AriaTabPanel, Tabs as AriaTabs } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'
import type { StepMark } from './Steps'

interface Part {
  id: string
  label: string
  summary?: ReactNode
  state?: StepMark
}

const scrollToTop = (el: HTMLElement | null) => requestAnimationFrame(() => el?.scrollIntoView({ block: 'start', behavior: 'smooth' }))

function prefixed<T>(map: Record<string, T>, label: string) {
  const key = Object.keys(map).find((k) => label.startsWith(k))
  return key === undefined ? undefined : map[key]
}

export function Parts({
  label,
  summaries = {},
  states = {},
  children,
}: {
  label: string
  summaries?: Record<string, ReactNode>
  states?: Record<string, StepMark | undefined>
  children: ReactNode
}) {
  const body = useRef<HTMLDivElement>(null)
  const [titles, setTitles] = useState<string[]>([])
  const [at, setAt] = useState(0)
  const sections = () => {
    const el = body.current
    if (!el) return []
    return [...el.querySelectorAll('section')].filter(
      (s) => s.parentElement?.closest('section') === null || !el.contains(s.parentElement?.closest('section') ?? null),
    )
  }
  const titleOf = (s: Element) => (s.querySelector('h2')?.textContent ?? '').trim()
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const sync = () => {
      const list = sections()
      const next = list.map(titleOf)
      setTitles((prev) => (prev.join('|') === next.join('|') ? prev : next))
      list.forEach((s, i) => {
        const hide = i !== at
        if (s.hidden !== hide) s.hidden = hide
      })
    }
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(el, { childList: true, subtree: true })
    return () => observer.disconnect()
  })
  const parts: Part[] = titles.map((t, i) => ({ id: String(i), label: t, summary: prefixed(summaries, t), state: prefixed(states, t) }))
  const selected = String(Math.max(0, Math.min(at, titles.length - 1)))
  return (
    <AriaTabs
      selectedKey={selected}
      onSelectionChange={(key) => {
        setAt(Number(key))
        scrollToTop(body.current)
      }}
      className="flex flex-col gap-3 font-sans"
    >
      {titles.length > 1 && <PartRail label={label} parts={parts} />}
      <AriaTabPanel id={selected} shouldForceMount className="outline-none">
        <div
          ref={body}
          className="flex flex-col gap-4 min-h-[calc(100vh_-_64px_-_1px_-_var(--page-head,_0px)_-_112px)] [scroll-margin-top:calc(64px_+_1px_+_var(--page-head,_0px)_+_112px)]"
        >
          {children}
        </div>
      </AriaTabPanel>
    </AriaTabs>
  )
}

export function OptionalParts(props: ComponentProps<typeof Parts>) {
  return Children.toArray(props.children).length < 2 ? <>{props.children}</> : <Parts {...props} />
}

function PartRail({ label, parts }: { label: string; parts: Part[] }) {
  const tracked = parts.some((p) => p.state)
  const done = parts.filter((p) => p.state === 'done').length
  return (
    <div className="sticky top-[calc(64px_+_1px_+_var(--page-head,_0px))] z-5 transition-[top] duration-200 motion-reduce:duration-0 ease-standard flex flex-col gap-3 py-3 bg-white border-b border-b-line [&:before]:content-[''] [&:before]:absolute [&:before]:left-0 [&:before]:right-0 [&:before]:bottom-full [&:before]:h-2 [&:before]:bg-white">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-16 leading-[24px] font-semibold text-ink">{label}</span>
        <span className="text-12 leading-[18px] text-gray-700">{tracked ? `${done} of ${parts.length} done` : `${parts.length} parts`}</span>
      </div>
      <TabList aria-label={label} className="grid gap-x-3" style={{ gridTemplateColumns: `repeat(${parts.length}, minmax(0, 1fr))` }}>
        {parts.map((part, i) => (
          <AriaTab
            key={part.id}
            id={part.id}
            className={({ isFocusVisible }) =>
              cx(
                'flex flex-col items-stretch gap-2 min-w-0 pb-1 rounded-sm text-left cursor-pointer outline-none',
                isFocusVisible && 'shadow-[0_0_0_2px_var(--color-white),0_0_0_4px_var(--color-brand-600)]',
              )
            }
          >
            {({ isSelected, isHovered }) => {
              const active = isSelected && part.state !== 'done' && part.state !== 'warn'
              return (
                <>
                  <span
                    aria-hidden
                    className={cx(
                      'block h-1 rounded-full transition-[background-color] duration-150',
                      isSelected
                        ? 'bg-brand-600'
                        : part.state === 'warn'
                          ? 'bg-amber-400'
                          : part.state === 'done'
                            ? 'bg-green-600'
                            : 'bg-line-strong',
                    )}
                  />
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={cx(
                        'shrink-0 grid place-items-center w-5 h-5 rounded-full text-10 leading-[16px] font-semibold',
                        active
                          ? 'bg-brand-600 shadow-none text-white'
                          : part.state === 'warn'
                            ? 'bg-amber-400 shadow-none text-ink'
                            : part.state === 'done'
                              ? 'bg-green-600 shadow-none text-white'
                              : 'shadow-[inset_0_0_0_1px_var(--color-gray-400)] text-gray-700',
                      )}
                    >
                      {part.state === 'done' ? (
                        <Icon name="check" size={12} />
                      ) : part.state === 'warn' ? (
                        <Icon name="alert" size={12} />
                      ) : (
                        i + 1
                      )}
                    </span>
                    <span
                      className={cx(
                        'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-12 leading-[18px] font-semibold',
                        isSelected || isHovered ? 'text-brand-600' : 'text-ink',
                      )}
                    >
                      {part.label}
                    </span>
                  </span>
                  {part.summary !== undefined && part.summary !== '' && (
                    <span
                      className="max-w-full overflow-hidden text-ellipsis whitespace-nowrap pl-[calc(20px_+_8px)] text-12 leading-[18px] text-gray-700"
                      title={typeof part.summary == 'string' ? part.summary : undefined}
                    >
                      {part.summary}
                    </span>
                  )}
                </>
              )
            }}
          </AriaTab>
        ))}
      </TabList>
    </div>
  )
}
