import { Button as AriaButton, ListBox, ListBoxItem, Popover, Select, SelectValue } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'

export interface InlineOption {
  id: string
  label: string
}

export function InlineSelect({
  label,
  inlineLabel = true,
  options,
  value,
  onChange,
  isDisabled,
  width,
  joined,
}: {
  label: string
  inlineLabel?: boolean
  options: InlineOption[]
  value: string
  onChange: (value: string) => void
  isDisabled?: boolean
  width?: 'fill'
  joined?: boolean
}) {
  const fill = width === 'fill'
  return (
    <Select
      aria-label={label}
      selectedKey={value}
      onSelectionChange={(key) => onChange(key == null ? '' : String(key))}
      isDisabled={isDisabled}
      className={cx('min-w-0', fill && '[flex:160px]')}
    >
      <AriaButton
        className={({ isHovered, isFocusVisible, isPressed, isDisabled: off }) =>
          cx(
            'inline-flex items-center gap-2 w-full py-0 px-3 text-ink outline-none font-sans text-start',
            joined ? 'h-full rounded-none border-y-0 border-r-0 border-l border-l-line-strong' : 'h-8 rounded-lg border-0',
            joined ? (isHovered ? 'bg-canvas' : 'bg-transparent') : 'bg-white',
            isFocusVisible || isPressed
              ? 'shadow-field-focus'
              : joined
                ? 'shadow-none'
                : isHovered
                  ? 'shadow-[inset_0_0_0_1px_var(--color-gray-400)]'
                  : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
            off ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
          )
        }
      >
        {inlineLabel && <span className="shrink-0 text-12 leading-[18px] font-medium text-gray-700">{label}</span>}
        <SelectValue
          className={cx(
            'flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-14 leading-[20px]',
            fill ? 'max-w-[none] font-normal text-ink' : 'max-w-35 font-medium',
          )}
        >
          {({ selectedText }) => selectedText ?? options[0]?.label}
        </SelectValue>
        <Icon name="chev" size={16} />
      </AriaButton>
      <Popover
        placement="bottom start"
        className="min-w-[var(--trigger-width)] max-w-90 max-h-90 overflow-y-auto p-1 bg-white border border-line-strong rounded-xl shadow-pop"
      >
        <ListBox items={options} className="flex flex-col gap-0.5 outline-none">
          {(opt) => (
            <ListBoxItem
              id={opt.id}
              textValue={opt.label}
              className={({ isFocused, isSelected }) =>
                cx(
                  'flex items-center gap-2 min-h-9 py-1 px-2 rounded-lg font-sans text-14 leading-[20px] cursor-pointer outline-none',
                  isFocused && 'bg-canvas',
                  isSelected ? 'text-brand-700 font-medium' : 'text-ink',
                )
              }
            >
              {({ isSelected }) => (
                <>
                  <span className="flex-1 min-w-0">{opt.label}</span>
                  {isSelected && <Icon name="check" size={16} />}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  )
}
