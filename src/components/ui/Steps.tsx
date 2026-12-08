import { createContext, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button as AriaButton, SelectionIndicator, Tab, TabList, TabPanel, Tabs, type Key } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Button } from './Button'
import { Icon } from './Icon'
import { StatusPill } from './StatusPill'

export const RailSlotContext = createContext<HTMLElement | null>(null)
export const RailHeaderContext = createContext<{ kicker?: string; title: string; statuses?: string[] } | null>(null)
const InSteppedPage = createContext(false)

// The approval panel moves into the side rail only on stepped pages; elsewhere it stays inline.
export function useRailSlot() {
  const slot = useContext(RailSlotContext)
  return useContext(InSteppedPage) ? slot : null
}

export type StepMark = 'done' | 'warn'

interface RailItem {
  id: Key
  label: ReactNode
  state?: StepMark
}

function StepRail({
  label,
  items,
  current,
  onSelect,
}: {
  label: string
  items: RailItem[]
  current: Key
  onSelect: (id: Key) => void
}) {
  const slot = useContext(RailSlotContext)
  const header = useContext(RailHeaderContext)
  if (!slot) return null
  return createPortal(
    <>
      {header && (
        <div className="flex flex-col gap-1 min-h-9 py-0 px-2 mb-4">
          {header.kicker && (
            <span className="text-13 leading-[18px] font-medium text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
              {header.kicker}
            </span>
          )}
          <span title={header.title} className="line-clamp-2 text-15 leading-[22px] font-semibold text-ink">
            {header.title}
          </span>
          {!!header.statuses?.length && (
            <span className="flex flex-wrap gap-1 pt-1">
              {header.statuses.map((s, i) => (
                <StatusPill key={`${s}-${i}`} label={s} size="sm" solid />
              ))}
            </span>
          )}
        </div>
      )}
      <div role="list" aria-label={label} className="flex flex-col">
        {items.map((item, i) => {
          const on = item.id === current
          return (
            <div role="listitem" key={item.id}>
              <AriaButton
                aria-current={on ? 'step' : undefined}
                onPress={() => onSelect(item.id)}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'flex items-center gap-3 w-full min-h-9 py-0 px-2 border-0 rounded-lg font-sans text-14 leading-[20px] text-start cursor-pointer outline-none transition-[background-color,color] duration-120',
                    on
                      ? 'bg-brand-100 text-brand-600 font-semibold'
                      : isHovered
                        ? 'bg-canvas text-ink font-medium'
                        : 'bg-transparent text-gray-700 font-medium',
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                <span aria-hidden className="relative self-stretch shrink-0 grid place-items-center w-3">
                  {i > 0 && (
                    <i
                      className={cx(
                        'absolute left-[5px] w-0.5 top-0 h-[calc(50%_-_6px)]',
                        items[i - 1].state === 'done' ? 'bg-green-500' : 'bg-line-strong',
                      )}
                    />
                  )}
                  {i < items.length - 1 && (
                    <i
                      className={cx(
                        'absolute left-[5px] w-0.5 bottom-0 h-[calc(50%_-_6px)]',
                        item.state === 'done' ? 'bg-green-500' : 'bg-line-strong',
                      )}
                    />
                  )}
                  <i
                    className={cx(
                      'relative [box-sizing:border-box] rounded-full border-2',
                      on
                        ? 'w-3 h-3 border-brand-600 bg-white shadow-[0_0_0_3px_var(--color-brand-100)]'
                        : item.state === 'done'
                          ? 'w-2.5 h-2.5 border-green-500 bg-green-500'
                          : item.state === 'warn'
                            ? 'w-2.5 h-2.5 border-amber-400 bg-amber-400'
                            : 'w-2.5 h-2.5 border-gray-400 bg-gray-25',
                    )}
                  />
                </span>
                <span className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{item.label}</span>
                {item.state && (
                  <span className="absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap">
                    {item.state === 'done' ? ', done' : ', needs attention'}
                  </span>
                )}
              </AriaButton>
            </div>
          )
        })}
      </div>
    </>,
    slot,
  )
}

export interface PageStep {
  id: Key
  label: string
  short?: string
  sub?: string
  state?: StepMark
  content: ReactNode
}

export function SteppedPage({
  label = 'Steps',
  steps,
  approval,
  lock,
  aside,
  selectedStep,
  defaultStep,
  onStepChange,
}: {
  label?: string
  steps: PageStep[]
  approval?: ReactNode
  lock?: ReactNode
  aside?: ReactNode
  selectedStep?: Key
  defaultStep?: Key
  onStepChange?: (id: Key) => void
}) {
  const [own, setOwn] = useState<Key>(defaultStep ?? steps[0]?.id ?? 0)
  const current = selectedStep ?? own
  const select = (id: Key) => {
    if (selectedStep === undefined) setOwn(id)
    onStepChange?.(id)
  }
  const index = Math.max(0, steps.findIndex((s) => s.id === current))
  const hasRail = useContext(RailSlotContext) !== null

  return (
    <div className="flex flex-col gap-4 min-w-0">
      {lock && (
        <div className="flex items-center gap-3 py-3 px-4 rounded-xl bg-tone-warn-bg text-tone-warn-fg shadow-[inset_0_0_0_1px_var(--color-amber-400)] font-sans text-14 leading-[20px]">
          <span className="shrink-0 grid place-items-center w-5 h-5 text-amber-600">
            <Icon name="info" size={20} />
          </span>
          <span className="min-w-0">{lock}</span>
        </div>
      )}
      <InSteppedPage.Provider value>{approval}</InSteppedPage.Provider>
      <StepRail
        label={label}
        items={steps.map((s) => ({ id: s.id, label: s.short ?? s.label, state: s.state }))}
        current={current}
        onSelect={select}
      />
      <Tabs selectedKey={current} onSelectionChange={select} className="flex flex-col gap-4 min-w-0">
        <div className={cx('sticky top-[calc(64px_+_8px)] z-20', hasRail && 'hidden max-[900px]:block')}>
          <TabList
            aria-label={label}
            className="flex gap-1 p-1 overflow-x-auto [scrollbar-width:none] bg-white border border-line rounded-lg shadow-card"
          >
            {steps.map((s, i) => (
              <Tab
                key={s.id}
                id={s.id}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'relative isolate flex-[1_1_0] min-w-37.5 flex items-center gap-2 min-h-12 py-2 px-3 rounded-xl whitespace-nowrap text-gray-700 cursor-pointer outline-none font-sans transition-[background-color] duration-120',
                    isHovered && 'bg-canvas',
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                {({ isSelected }) => (
                  <>
                    <SelectionIndicator className="absolute inset-0 -z-1 rounded-xl bg-brand-100 transition-[translate,width] duration-380 motion-reduce:duration-0 ease-emph" />
                    <span
                      className={cx(
                        'shrink-0 grid place-items-center w-7 h-7 rounded-full text-12 leading-[18px] font-medium transition-[background-color,color] duration-250',
                        isSelected
                          ? 'bg-brand-600 shadow-none text-white'
                          : s.state === 'done'
                            ? 'bg-green-100 shadow-none text-green-800'
                            : s.state === 'warn'
                              ? 'bg-amber-100 shadow-none text-amber-900'
                              : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-gray-700',
                      )}
                    >
                      {s.state === 'done' && !isSelected ? <Icon name="check" size={16} /> : i + 1}
                    </span>
                    <span className="flex flex-col min-w-0">
                      <b
                        className={cx(
                          'text-14 leading-[20px] font-medium overflow-hidden text-ellipsis',
                          isSelected ? 'text-brand-700' : 'text-gray-700',
                        )}
                      >
                        {s.short ?? s.label}
                      </b>
                      {s.sub && (
                        <small
                          title={s.sub}
                          className={cx(
                            'text-12 leading-[18px] text-gray-500 overflow-hidden text-ellipsis',
                            !isSelected && 'block max-[1000px]:hidden',
                          )}
                        >
                          {s.sub}
                        </small>
                      )}
                    </span>
                  </>
                )}
              </Tab>
            ))}
          </TabList>
        </div>
        {steps.map((s, i) => (
          <TabPanel
            key={s.id}
            id={s.id}
            shouldForceMount
            className={({ isInert }) => cx('flex flex-col gap-4 min-w-0 outline-none', isInert && 'hidden')}
          >
            <div className="flex flex-col gap-4 min-w-0">{s.content}</div>
            <div className="flex items-center justify-between gap-3 py-2 px-0">
              <Button
                variant="ghost"
                icon={<Icon name="left" size={18} />}
                isDisabled={i === 0}
                onPress={() => select(steps[i - 1].id)}
              >
                Previous
              </Button>
              <span aria-hidden className="flex-1 flex justify-center gap-1">
                {steps.map((x, j) => (
                  <i key={x.id} className={cx('w-8 h-1 rounded-full', j <= index ? 'bg-brand-600' : 'bg-line-strong')} />
                ))}
              </span>
              <Button isDisabled={i === steps.length - 1} onPress={() => select(steps[i + 1].id)}>
                {i < steps.length - 1 ? `Next: ${steps[i + 1].short ?? steps[i + 1].label}` : 'Next'}
              </Button>
            </div>
          </TabPanel>
        ))}
      </Tabs>
      {aside && <aside className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4 items-start">{aside}</aside>}
    </div>
  )
}
