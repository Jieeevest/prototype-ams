import type { ReactNode } from 'react'
import {
  SelectionIndicator,
  Tab,
  TabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  type Key,
  type TabPanelProps,
  type TabsProps as AriaTabsProps,
} from 'react-aria-components'
import { cx } from '../../lib/cx'

export interface TabItem {
  id: Key
  label: ReactNode
  count?: number
}

interface TabsProps extends Omit<AriaTabsProps, 'className' | 'children'> {
  items: TabItem[]
  label: string
  variant?: 'line' | 'segmented'
  children?: ReactNode
}

export function Tabs({ items, label, variant = 'line', children, ...rest }: TabsProps) {
  const seg = variant === 'segmented'
  return (
    <AriaTabs {...rest} className="flex flex-col">
      <TabList
        aria-label={label}
        className={
          seg
            ? 'grid [grid-auto-flow:column] [grid-auto-columns:1fr] p-[3px] rounded-lg bg-canvas'
            : 'flex flex-wrap gap-x-5 border-b border-line mb-4'
        }
      >
        {items.map((item) => (
          <Tab
            key={item.id}
            id={item.id}
            className={({ isSelected, isHovered, isFocusVisible }) =>
              cx(
                'relative inline-flex items-center justify-center gap-2 px-0.5 font-sans text-14 font-medium whitespace-nowrap cursor-pointer outline-none transition-[color] duration-120',
                seg ? 'h-7.5 z-0' : 'h-10',
                isSelected ? (seg ? 'text-ink' : 'text-brand-700') : isHovered ? 'text-ink' : 'text-gray-700',
                isFocusVisible && 'shadow-focus rounded-md',
              )
            }
          >
            <span className="relative z-1">{item.label}</span>
            {item.count !== undefined && (
              <span className="relative z-1 font-sans text-10 leading-none py-1 px-[7px] rounded-full bg-canvas text-gray-700">
                {item.count}
              </span>
            )}
            <SelectionIndicator
              className={
                seg
                  ? 'absolute inset-0 -z-1 rounded-md bg-white shadow-[0_1px_2px_#0f162014,0_0_0_1px_#0f16200a] transition-[translate,width] duration-380 ease-emph motion-reduce:duration-0'
                  : 'absolute inset-x-0 -bottom-px h-0.5 rounded-[2px] bg-brand-600 transition-[translate,width] duration-380 ease-emph motion-reduce:duration-0'
              }
            />
          </Tab>
        ))}
      </TabList>
      {children}
    </AriaTabs>
  )
}

export function TabPanel(props: Omit<TabPanelProps, 'className'>) {
  return <AriaTabPanel {...props} className="outline-none" />
}
