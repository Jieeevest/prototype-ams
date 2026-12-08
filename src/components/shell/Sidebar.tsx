import { useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'
import { Button as AriaButton, Disclosure, DisclosurePanel, Link } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from '../ui/Icon'
import { flatItems, navTarget, type NavItem, type NavSection } from './nav'

interface SidebarProps {
  brand: { mark: string; title: string; sub?: string; href: string }
  sections: NavSection[]
  currentHref: string
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  closedSections: string[]
  onClosedSectionsChange: (titles: string[]) => void
  footer: ReactNode
  mobileOpen: boolean
  onMobileOpenChange: (open: boolean) => void
  contextRef: Ref<HTMLElement>
  search?: { label: string; shortcut?: string; onPress: () => void }
}

export function Sidebar({
  brand,
  sections,
  currentHref,
  collapsed: mini,
  onCollapsedChange,
  closedSections,
  onClosedSectionsChange,
  footer,
  mobileOpen,
  onMobileOpenChange,
  contextRef,
  search,
}: SidebarProps) {
  const collapsed = mini && !mobileOpen
  const active = navTarget(sections, currentHref)
  const listRef = useRef<HTMLDivElement>(null)
  const inkRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const list = listRef.current
    const ink = inkRef.current
    if (!list || !ink) return
    const place = () => {
      const current = list.querySelector<HTMLElement>('[aria-current="page"]')
      if (!current || !current.offsetParent) {
        ink.style.opacity = '0'
        return
      }
      const box = current.getBoundingClientRect()
      const origin = list.getBoundingClientRect()
      const first = ink.style.opacity !== '1'
      if (first) ink.style.transition = 'none'
      ink.style.transform = `translate(${Math.round(box.left - origin.left)}px, ${Math.round(box.top - origin.top)}px)`
      ink.style.width = `${current.offsetWidth}px`
      ink.style.height = `${current.offsetHeight}px`
      ink.style.opacity = '1'
      if (first) {
        void ink.offsetWidth
        ink.style.transition = ''
      }
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(list)
    return () => observer.disconnect()
  }, [active, collapsed, closedSections])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable
      if (e.key === '[' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) onCollapsedChange(!collapsed)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [collapsed, onCollapsedChange])

  const setSection = (title: string, expanded: boolean) =>
    onClosedSectionsChange(expanded ? closedSections.filter((t) => t !== title) : [...closedSections, title])

  const renderItem = (item: NavItem, nested = false): ReactNode => {
    const on = item.href === active
    const link = (
      <Link
        key={item.href}
        href={item.href}
        aria-current={on ? 'page' : undefined}
        aria-label={collapsed ? [item.label, item.full, item.meaning, item.badge ? `${item.badge} pending` : ''].filter(Boolean).join(', ') : undefined}
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'relative z-1 flex items-center gap-3 rounded-lg text-ink no-underline outline-none transition-[background-color,color] duration-120',
            collapsed ? 'justify-center w-8 min-h-8 my-0 mx-auto p-0' : nested ? 'min-h-8 py-1 pl-2 pr-2 gap-2.5' : 'min-h-9 py-1 px-2',
            isHovered && !on && 'bg-canvas',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <span
          title={
            collapsed
              ? [item.full ? `${item.label} (${item.full})` : item.label, item.meaning].filter(Boolean).join(': ')
              : item.meaning
          }
          className={cx('relative shrink-0 grid place-items-center text-brand-600', nested && !collapsed ? 'w-[18px] h-[18px]' : 'w-5 h-5')}
        >
          <Icon name={item.icon} size={nested && !collapsed ? 18 : 20} />
          {collapsed && !!item.badge && <i aria-hidden className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-500 shadow-[0_0_0_2px_var(--color-white)]" />}
        </span>
        {!collapsed && (
          <>
            <span
              title={[item.full, item.meaning].filter(Boolean).join('\n')}
              className={cx('flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-15 leading-[22px] text-inherit', on ? 'font-semibold' : 'font-normal')}
            >
              {item.label}
            </span>
            {!!item.badge && (
              <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-12 leading-[20px] font-semibold text-center tabular-nums">
                <span className="sr-only">, </span>
                {item.badge}
              </span>
            )}
          </>
        )}
      </Link>
    )
    if (!item.children?.length && !item.picker) return link
    return (
      <div key={item.href} className="flex flex-col gap-0.5">
        {link}
        <div
          role="group"
          aria-label={`${item.label} sub-menu`}
          className={cx('flex flex-col gap-0.5', collapsed ? 'pt-1 mt-1 border-t border-t-line' : 'ml-4.5 pl-2 border-l border-l-line')}
        >
          {!collapsed && item.picker && <div className="pt-1">{item.picker}</div>}
          {(item.children ?? []).map((child) => renderItem(child, true))}
        </div>
      </div>
    )
  }

  return (
    <>
      <aside
        className={cx(
          'sticky max-[900px]:fixed top-0 left-0 max-[900px]:z-60 flex flex-col h-screen [box-sizing:border-box] pt-0 bg-white border-r border-r-line font-sans transition-[width,transform] duration-360 ease-emph',
          collapsed ? 'w-16' : 'w-66 max-[900px]:w-70',
          mobileOpen ? 'max-[900px]:transform-none max-[900px]:shadow-pop' : 'max-[900px]:[transform:translateX(-100%)]',
        )}
      >
        <Link
          href={brand.href}
          className={({ isHovered }) =>
            cx(
              'flex items-center gap-3 shrink-0 [box-sizing:border-box] h-[calc(64px_+_1px)] mt-0 mx-0 mb-3 border-b border-b-line text-ink no-underline outline-none',
              collapsed ? 'justify-center p-0' : 'py-0 px-5',
              isHovered && 'bg-canvas',
            )
          }
        >
          <span className="shrink-0 grid place-items-center w-8 h-8 rounded-lg bg-brand-600 text-white text-12 leading-[18px] font-medium">
            {brand.mark}
          </span>
          {!collapsed && (
            <span className="flex flex-col min-w-0">
              <b className="text-16 leading-[20px] font-semibold">{brand.title}</b>
              {brand.sub && <span className="text-12 leading-[18px] text-gray-700">{brand.sub}</span>}
            </span>
          )}
          {!collapsed && (
            <span aria-hidden className="flex flex-col ml-auto text-gray-700 leading-[0]">
              <span className="inline-flex [transform:rotate(180deg)]">
                <Icon name="chev" size={12} />
              </span>
              <Icon name="chev" size={12} />
            </span>
          )}
        </Link>
        {search && (
          <AriaButton
            aria-label={search.label}
            onPress={search.onPress}
            className={({ isHovered, isFocusVisible }) =>
              cx(
                'flex items-center gap-2 h-8 border rounded-lg bg-white text-gray-700 font-sans text-12 leading-[18px] text-start cursor-pointer outline-none',
                collapsed ? 'justify-center w-8 mt-0 mx-auto mb-2 p-0' : 'mt-0 mx-3 mb-3 py-0 px-3',
                isHovered ? 'border-gray-400' : collapsed ? 'border-transparent' : 'border-line',
                isFocusVisible && 'shadow-focus',
              )
            }
          >
            <Icon name="search" size={16} />
            {!collapsed && <span className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{search.label}</span>}
            {!collapsed && search.shortcut && <kbd className="font-sans text-12 leading-[18px] text-gray-700">{search.shortcut}</kbd>}
          </AriaButton>
        )}
        <nav
          aria-label="Main menu"
          className={cx(
            'flex-1 overflow-y-auto overflow-x-hidden pt-0 pb-4 [scrollbar-width:thin] [scrollbar-color:var(--color-line-strong)_transparent]',
            collapsed ? 'px-2' : 'px-3',
          )}
        >
          <div ref={listRef} className="relative">
            <span
              ref={inkRef}
              aria-hidden
              className="absolute left-0 top-0 z-0 opacity-0 rounded-lg bg-line pointer-events-none transition-[transform,height,width,opacity] [transition-duration:380ms,.3s,.3s,.2s] motion-reduce:duration-0 ease-emph"
            />
            {sections.map((section, i) => {
              const holdsActive = flatItems(section.items).some((item) => item.href === active)
              const expanded = collapsed || holdsActive || !closedSections.includes(section.title)
              return (
                <Disclosure
                  key={section.title}
                  isExpanded={expanded}
                  onExpandedChange={(isExpanded) => setSection(section.title, isExpanded)}
                  className={cx('relative', collapsed ? 'mt-2' : i === 0 ? 'mt-1' : 'mt-4')}
                >
                  <AriaButton
                    slot="trigger"
                    isDisabled={collapsed}
                    className={({ isFocusVisible }) =>
                      cx(
                        'flex items-center gap-2 w-full border-0 rounded-lg bg-transparent text-ink text-start outline-none',
                        collapsed ? 'justify-center h-auto mb-2 p-0 cursor-default' : 'h-6 mb-1 py-0 px-3 cursor-pointer',
                        isFocusVisible && 'shadow-focus',
                      )
                    }
                  >
                    {({ isHovered, isFocusVisible }) => (
                      <>
                        {collapsed && i > 0 && <span aria-hidden className="block w-8 h-px bg-line" />}
                        {!collapsed && <span className="text-13 leading-[18px] font-semibold text-gray-700">{section.title}</span>}
                        {!collapsed && (
                          <span
                            className={cx(
                              'inline-flex ml-auto text-gray-700 transition-[transform,opacity] duration-250',
                              isHovered || isFocusVisible || !expanded ? 'opacity-100' : 'opacity-0',
                              !expanded && '[transform:rotate(-90deg)]',
                            )}
                          >
                            <Icon name="chev" size={14} />
                          </span>
                        )}
                      </>
                    )}
                  </AriaButton>
                  <DisclosurePanel className="flex flex-col gap-0.5">
                    {!collapsed && section.picker}
                    {section.items.map((item) => renderItem(item))}
                  </DisclosurePanel>
                </Disclosure>
              )
            })}
          </div>
        </nav>
        <div
          className={cx(
            'flex gap-0.5 pt-2 px-3 pb-3 border-t border-t-line items-center',
            collapsed ? 'flex-col' : 'flex-row',
          )}
        >
          {footer}
          <AriaButton
            aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
            aria-expanded={!collapsed}
            onPress={() => onCollapsedChange(!collapsed)}
            className={({ isHovered, isFocusVisible }) =>
              cx(
                'flex max-[900px]:hidden items-center justify-center gap-3 shrink-0 w-8 h-8 p-0 border-0 rounded-lg cursor-pointer outline-none font-sans text-12 leading-[18px] font-medium',
                isHovered ? 'bg-canvas text-ink' : 'bg-transparent text-gray-700',
                isFocusVisible && 'shadow-focus',
              )
            }
          >
            <span title={collapsed ? 'Expand menu ([)' : 'Collapse menu ([)'} className="grid place-items-center">
              <Icon name="nv-panel" size={18} />
            </span>
          </AriaButton>
        </div>
      </aside>
      <nav
        ref={contextRef}
        aria-label="On this page"
        className="flex empty:hidden max-[900px]:hidden flex-col sticky top-0 shrink-0 w-58 h-screen [box-sizing:border-box] overflow-y-auto py-4 px-3 bg-gray-25 border-r border-r-line font-sans"
      />
      {mobileOpen && (
        <div
          aria-hidden
          onClick={() => onMobileOpenChange(false)}
          className="hidden max-[900px]:block fixed inset-0 z-55 bg-[#181c2152]"
        />
      )}
    </>
  )
}

export function SidebarButton({
  icon,
  label,
  collapsed,
  onPress,
}: {
  icon: string
  label: string
  collapsed: boolean
  onPress: () => void
}) {
  return (
    <AriaButton
      aria-label={label}
      onPress={onPress}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'flex items-center gap-3 h-8 border-0 rounded-lg cursor-pointer outline-none font-sans text-12 leading-[18px] font-medium',
          collapsed ? 'justify-center shrink-0 w-8 p-0' : 'w-full py-0 px-3',
          isHovered ? 'bg-canvas text-ink' : 'bg-transparent text-gray-700',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      <Icon name={icon} size={20} />
      {!collapsed && <span>{label}</span>}
    </AriaButton>
  )
}
