import { Button as AriaButton, Header, ListBox, ListBoxItem, ListBoxSection, Popover, Select, SelectValue } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { currentRole, currentUser, roleOf, store, useData } from '../../lib/store'
import { Icon } from '../ui/Icon'
import { toast } from '../ui/Toast'

const LINI_DESC: Record<string, string> = {
  'Lini 1': 'Pemilik proses dan unit operasional',
  'Lini 2': 'Manajemen risiko dan kepatuhan',
  'Lini 3': 'Audit intern',
}

export function RoleSwitcher() {
  const d = useData()
  const user = currentUser(d)
  const role = currentRole(d)
  const short = user.name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  const groups = [...new Set(d.roles.map((r) => r.lini || 'Lainnya'))]
    .sort()
    .map((lini) => ({ lini, roles: d.roles.filter((r) => (r.lini || 'Lainnya') === lini) }))

  return (
    <Select
      aria-label="Acting role"
      value={role}
      onChange={(key) => {
        if (key == null || key === role) return
        store.setRole(String(key))
        toast({ tone: 'info', message: `Acting role: ${roleOf(d, String(key)).name}` })
      }}
      className="min-w-0"
    >
      <AriaButton
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'flex items-center gap-2 max-w-75 h-9 py-0 pr-3 pl-1 border border-line rounded-full text-gray-700 cursor-pointer outline-none font-sans text-start',
            isHovered ? 'bg-canvas' : 'bg-white',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <span aria-hidden className="shrink-0 grid place-items-center w-7 h-7 rounded-full bg-canvas text-ink text-12 font-medium">
          {short}
        </span>
        <span className="min-w-0 flex max-[900px]:hidden flex-col">
          <b className="text-14 leading-[20px] font-semibold text-ink whitespace-nowrap">{user.name}</b>
          <SelectValue className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
            {({ selectedText }) => selectedText}
          </SelectValue>
        </span>
        <Icon name="chev" size={16} />
      </AriaButton>
      <Popover
        placement="bottom end"
        className="w-90 max-h-105 overflow-y-auto p-1.5 bg-white border border-line-strong rounded-xl shadow-pop"
      >
        <ListBox aria-label="Acting role" className="flex flex-col outline-none">
          {groups.map((g) => (
            <ListBoxSection key={g.lini} className="flex flex-col gap-0.5 [&+&]:mt-1.5 [&+&]:pt-1.5 [&+&]:border-t [&+&]:border-t-line">
              <Header className="sticky top-0 z-1 flex items-baseline gap-2 pt-1.5 px-2 pb-1 bg-white">
                <span className="text-12 leading-[18px] font-semibold text-ink">{g.lini}</span>
                <span className="text-12 leading-[18px] text-gray-700">{LINI_DESC[g.lini] ?? ''}</span>
              </Header>
              {g.roles.map((r) => (
                <ListBoxItem
                  key={r.code}
                  id={r.code}
                  textValue={`${r.name} · ${r.lini}`}
                  className={({ isFocused, isSelected }) =>
                    cx(
                      'flex items-center gap-2.5 min-h-9 py-1.5 px-2 rounded-lg font-sans text-14 leading-[20px] cursor-pointer outline-none',
                      isSelected ? 'bg-brand-50 text-brand-800' : cx(isFocused && 'bg-canvas', 'text-ink'),
                    )
                  }
                >
                  {({ isSelected }) => (
                    <>
                      <span
                        className={cx(
                          'shrink-0 inline-flex items-center justify-center w-14 h-6 rounded-md text-10 font-semibold tracking-[.04em]',
                          isSelected ? 'bg-brand-600 text-white' : 'bg-canvas text-gray-700',
                        )}
                      >
                        {r.code}
                      </span>
                      <span className={cx('flex-1 min-w-0', isSelected && 'font-medium')}>{r.name}</span>
                      {isSelected && (
                        <span className="shrink-0 text-brand-600">
                          <Icon name="tick" size={16} />
                        </span>
                      )}
                    </>
                  )}
                </ListBoxItem>
              ))}
            </ListBoxSection>
          ))}
        </ListBox>
      </Popover>
    </Select>
  )
}
