import { useState, type ReactNode } from 'react'
import { Tab as AriaTab, TabList, TabPanel as AriaTabPanel, Tabs as AriaTabs } from 'react-aria-components'
import { Icon } from '../../../../components/ui/Icon'
import { cx } from '../../../../lib/cx'

export interface Part {
  id: string
  label: string
  icon?: string
  summary?: ReactNode
  state?: 'done' | 'warn' | 'open'
  content?: ReactNode
}

export function PartsRail({ label, parts }: { label: string; parts: Part[] }) {
  const n = parts.some((e) => e.state)
  const r = parts.filter((e) => e.state === 'done').length
  return (
    <div
      className="sticky top-[calc(64px_+_1px_+_var(--page-head,_0px))] z-5 transition-[top] duration-200 motion-reduce:duration-0 ease-standard flex flex-col gap-3 py-3 bg-white border-b border-b-line [&:before]:content-[''] [&:before]:absolute [&:before]:left-0 [&:before]:right-0 [&:before]:bottom-full [&:before]:h-2 [&:before]:bg-white"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-16 leading-[24px] font-semibold text-ink">{label}</span>
        <span className="text-12 leading-[18px] text-gray-700">
          {n ? `${r} of ${parts.length} done` : `${parts.length} parts`}
        </span>
      </div>
      <TabList
        aria-label={label}
        className={'grid gap-x-3'}
        style={{ gridTemplateColumns: `repeat(${parts.length}, minmax(0, 1fr))` }}
      >
        {parts.map((e, t) => (
          <AriaTab
            key={e.id}
            id={e.id}
            className={({ isFocusVisible }) => cx(
              'flex flex-col items-stretch gap-2 min-w-0 pb-1 rounded-sm text-left cursor-pointer outline-none',
              isFocusVisible && 'shadow-[0_0_0_2px_var(--color-white),0_0_0_4px_var(--color-brand-600)]',
            )}
          >
            {({ isSelected, isHovered }) => (
              <>
                <span
                  aria-hidden
                  className={cx(
                    'block h-1 rounded-full transition-[background-color] duration-150',
                    isSelected && 'bg-brand-600',
                    isSelected ? '' : e.state === 'warn' ? 'bg-amber-400' : e.state === 'done' ? 'bg-green-600' : 'bg-line-strong',
                  )}
                />
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={cx(
                      'shrink-0 grid place-items-center w-5 h-5 rounded-full text-10 leading-[16px] font-semibold',
                      isSelected && e.state !== 'done' && e.state !== 'warn' && 'bg-brand-600',
                      isSelected && e.state !== 'done' && e.state !== 'warn' ? 'shadow-none text-white' : e.state === 'warn' ? 'bg-amber-400 shadow-none text-ink' : e.state === 'done' ? 'bg-green-600 shadow-none text-white' : 'shadow-[inset_0_0_0_1px_var(--color-gray-400)] text-gray-700',
                    )}
                  >
                    {e.state === 'done'
                      ? <Icon name="check" size={12} />
                      : e.state === 'warn' ? <Icon name="alert" size={12} /> : t + 1}
                  </span>
                  <span
                    className={cx(
                      'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-12 leading-[18px] font-semibold',
                      (isSelected || isHovered) ? 'text-brand-600' : 'text-ink',
                    )}
                  >
                    {e.label}
                  </span>
                </span>
                {e.summary !== undefined && e.summary !== '' && (
                  <span
                    className="max-w-full overflow-hidden text-ellipsis whitespace-nowrap pl-[calc(20px_+_8px)] text-12 leading-[18px] text-gray-700"
                    title={typeof e.summary == 'string' ? e.summary : undefined}
                  >
                    {e.summary}
                  </span>
                )}
              </>
            )}
          </AriaTab>
        ))}
      </TabList>
    </div>
  )
}

const scrollToPart = (el: HTMLElement | null) => requestAnimationFrame(() => el?.scrollIntoView({ block: 'start', behavior: 'smooth' }))

export function PartsTabs({ parts, label }: { parts: Part[]; label: string }) {
  const [n, r] = useState(parts[0]?.id)
  return (
    <AriaTabs
      selectedKey={n}
      onSelectionChange={(e) => {
        r(String(e))
        scrollToPart(document.getElementById(`part-${String(e)}`))
      }}
      className={'flex flex-col gap-3 font-sans'}
    >
      <PartsRail label={label} parts={parts} />
      {parts.map((e) => (
        <AriaTabPanel key={e.id} id={e.id} className={'outline-none'}>
          <div
            id={`part-${e.id}`}
            className="flex flex-col gap-4 min-h-[calc(100vh_-_64px_-_1px_-_var(--page-head,_0px)_-_112px)] [scroll-margin-top:calc(64px_+_1px_+_var(--page-head,_0px)_+_112px)]"
          >
            {e.content}
          </div>
        </AriaTabPanel>
      ))}
    </AriaTabs>
  )
}

