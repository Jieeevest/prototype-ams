import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog as AriaDialog, Modal, ModalOverlay } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from '../ui/Icon'

export interface PaletteItem {
  section: string
  label: string
  href: string
  icon: string
  meta?: string
}

interface PaletteProps {
  items: PaletteItem[]
  onSelect: (item: PaletteItem) => void
  placeholder?: string
  label?: string
  empty?: (query: string) => string
  limit?: number
}

function PaletteBody({
  items,
  onSelect,
  close,
  placeholder = 'Search',
  label = 'Quick search',
  empty = (q) => `Nothing matches "${q}".`,
  limit = 40,
}: PaletteProps & { close: () => void }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const shown = useMemo(() => {
    const q = query.toLowerCase().trim()
    return items.filter((i) => !q || `${i.label} ${i.section} ${i.meta ?? ''}`.toLowerCase().includes(q)).slice(0, limit)
  }, [items, query, limit])

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const choose = (item: PaletteItem) => {
    close()
    onSelect(item)
  }

  return (
    <>
      <div className="flex items-center gap-3 py-0 px-4 border-b border-line text-gray-700">
        <Icon name="search" size={20} />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const step = e.key === 'ArrowDown' ? 1 : -1
              setActive((a) => Math.max(0, Math.min(shown.length - 1, a + step)))
            } else if (e.key === 'Enter' && shown[active]) {
              e.preventDefault()
              choose(shown[active])
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          aria-controls="pilar-palette-list"
          aria-activedescendant={shown[active] ? `pilar-palette-${active}` : undefined}
          autoComplete="off"
          className="flex-1 min-w-0 h-13 border-0 outline-none bg-transparent font-sans text-16 leading-[24px] font-normal text-ink"
        />
        <kbd className="py-0.5 px-2 rounded-sm bg-white shadow-[inset_0_0_0_1px_var(--color-line)] font-sans text-12 leading-[18px] font-medium text-gray-700">
          Esc
        </kbd>
      </div>
      <div ref={listRef} id="pilar-palette-list" role="listbox" aria-label={label} className="max-h-[52vh] overflow-y-auto p-2">
        {shown.length === 0 && <div className="p-6 text-center text-gray-700 text-14">{empty(query.trim())}</div>}
        {shown.map((item, i) => {
          const on = i === active
          return (
            <div key={`${item.section}-${item.href}-${i}`} role="presentation">
              {(i === 0 || shown[i - 1].section !== item.section) && (
                <div className="pt-2.5 px-2.5 pb-1 text-12 leading-[18px] font-medium text-gray-700">{item.section}</div>
              )}
              <a
                id={`pilar-palette-${i}`}
                role="option"
                aria-selected={on}
                data-active={on}
                href={item.href}
                onMouseMove={() => !on && setActive(i)}
                onClick={(e) => {
                  e.preventDefault()
                  choose(item)
                }}
                className={cx(
                  'flex items-center gap-3 py-2 px-2.5 rounded-lg text-14 leading-[20px] font-medium no-underline outline-none',
                  on ? 'bg-brand-100 text-brand-800' : 'text-ink',
                )}
              >
                <span className={cx('inline-flex', on ? 'text-brand-600' : 'text-gray-700')}>
                  <Icon name={item.icon} size={18} />
                </span>
                <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{item.label}</span>
                {item.meta && <small className="shrink-0 ml-auto text-12 leading-[18px] font-normal text-gray-700">{item.meta}</small>}
              </a>
            </div>
          )
        })}
      </div>
    </>
  )
}

export function CommandPalette({
  isOpen,
  onOpenChange,
  ...props
}: PaletteProps & { isOpen: boolean; onOpenChange: (isOpen: boolean) => void }) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className={({ isEntering }) =>
        cx(
          'fixed inset-0 z-50 flex justify-center items-start pt-[12vh] bg-white/50 backdrop-blur-[10px] backdrop-saturate-[1.4]',
          isEntering &&
            '[animation-name:ams-fade-in] [animation-duration:200ms] motion-reduce:[animation-duration:0s] [animation-timing-function:var(--ease-standard)]',
        )
      }
    >
      <Modal
        className={({ isEntering }) =>
          cx(
            'w-[min(620px,_94vw)] outline-none',
            isEntering &&
              '[animation-name:ams-dialog-in] [animation-duration:.24s] motion-reduce:[animation-duration:0s] [animation-timing-function:var(--ease-emph)]',
          )
        }
      >
        <AriaDialog aria-label={props.label ?? 'Quick search'} className="flex flex-col overflow-hidden bg-white rounded-xl border border-line-strong shadow-stack outline-none font-sans">
          {({ close }) => <PaletteBody {...props} close={close} />}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  )
}
