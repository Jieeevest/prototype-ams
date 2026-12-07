import type { ReactNode } from 'react'
import {
  Button as AriaButton,
  FieldError,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Text,
  type Key,
  type ListBoxItemProps,
  type SelectProps as AriaSelectProps,
} from 'react-aria-components'
import { cx } from '../../lib/cx'
import { placeholderFor } from './TextField'
import { Glyph } from './Icon'

export interface SelectItem {
  id: Key
  label: string
  code?: string
  hint?: string
  isDisabled?: boolean
}

interface SelectProps extends Omit<AriaSelectProps<SelectItem>, 'children' | 'className' | 'items'> {
  label: ReactNode
  items: SelectItem[]
  description?: ReactNode
  errorMessage?: ReactNode
  size?: 'lg' | 'md'
  labelHidden?: boolean
  className?: string
}

export function Select({
  label,
  items,
  description,
  errorMessage,
  size = 'lg',
  labelHidden = false,
  className,
  placeholder,
  ...rest
}: SelectProps) {
  return (
    <AriaSelect {...rest} placeholder={placeholder ?? placeholderFor(label, 'Pilih') ?? 'Pilih'} className={cx('w-full flex flex-col gap-1.5 min-w-0 font-sans', className)}>
      <Label
        className={cx(
          'text-14 leading-[20px] font-medium text-ink flex gap-0.5',
          labelHidden && 'absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap',
        )}
      >
        {label}
        {rest.isRequired ? <span aria-hidden className="text-red-700">*</span> : null}
      </Label>
      <AriaButton
        className={({ isHovered, isFocusVisible, isPressed, isDisabled }) =>
          cx(
            'group appearance-none border-0 w-full [box-sizing:border-box] grid grid-cols-[minmax(0,1fr)_20px] items-center gap-x-2 ps-3 pe-3 rounded-lg font-sans text-14 font-normal text-start outline-none transition-[box-shadow] duration-120 ease-standard',
            size === 'md' ? 'h-8' : 'h-9',
            isDisabled
              ? 'bg-gray-50 shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-gray-700 cursor-not-allowed'
              : cx(
                  'bg-white text-ink cursor-pointer',
                  rest.isInvalid
                    ? 'shadow-[inset_0_0_0_1px_var(--color-red-700)]'
                    : isFocusVisible || isPressed
                      ? 'shadow-field-focus'
                      : isHovered
                        ? 'shadow-[inset_0_0_0_1px_var(--color-gray-500)]'
                        : 'shadow-[inset_0_0_0_1px_var(--color-gray-300)]',
                ),
          )
        }
      >
        <SelectValue<SelectItem> className="flex items-center gap-2 min-w-0 overflow-hidden data-placeholder:text-gray-500">
          {({ selectedItem, defaultChildren }) =>
            selectedItem ? (
              <>
                {selectedItem.code ? (
                  <span className="shrink-0 font-sans text-10 font-medium tracking-[.08em] text-brand-600 bg-brand-50 rounded-sm py-0.5 px-1.5">
                    {selectedItem.code}
                  </span>
                ) : null}
                <span className="overflow-hidden text-ellipsis whitespace-nowrap min-w-0">{selectedItem.label}</span>
              </>
            ) : (
              defaultChildren
            )
          }
        </SelectValue>
        <span
          aria-hidden="true"
          className="w-5 h-5 grid place-items-center justify-self-end text-gray-700 transition-[transform] duration-200 ease-emph group-aria-expanded:[transform:rotate(180deg)]"
        >
          <Glyph name="chev" size={20} strokeWidth={1.5} />
        </span>
      </AriaButton>
      {description ? (
        <Text slot="description" className="text-12 leading-[18px] text-gray-700">
          {description}
        </Text>
      ) : null}
      <FieldError className="text-12 leading-[18px] text-red-700 flex items-center gap-1.5">
        <Glyph name="alert" size={14} strokeWidth={2} />
        {errorMessage}
      </FieldError>
      <Popover
        offset={6}
        className="w-[var(--trigger-width)] [box-sizing:border-box] bg-white border border-line-strong rounded-xl shadow-pop p-1 outline-none overflow-auto data-entering:[animation:ams-drop-in-scale_200ms_var(--ease-emph)] motion-reduce:data-entering:[animation:none] data-exiting:opacity-0 data-exiting:transition-[opacity] data-exiting:duration-120"
      >
        <ListBox items={items} className="flex flex-col gap-0.5 outline-none">
          {(item) => <SelectOption id={item.id} item={item} isDisabled={item.isDisabled} />}
        </ListBox>
      </Popover>
    </AriaSelect>
  )
}

function SelectOption({ item, ...rest }: { item: SelectItem } & Omit<ListBoxItemProps<SelectItem>, 'children' | 'className' | 'textValue'>) {
  return (
    <ListBoxItem
      {...rest}
      textValue={item.label}
      className="grid grid-cols-[minmax(0,1fr)_20px] items-center gap-x-2 py-2 ps-3 pe-3 rounded-lg font-sans text-14 font-normal text-ink cursor-pointer outline-none data-focused:bg-brand-50 data-selected:text-brand-800 data-disabled:text-gray-500 data-disabled:cursor-not-allowed"
    >
      {({ isSelected }) => (
        <>
          <span className="flex flex-col gap-0.5 min-w-0">
            <span className="flex items-center gap-2 min-w-0">
              {item.code ? (
                <span className="w-8.5 shrink-0 font-sans text-10 tracking-[.08em] text-gray-700">{item.code}</span>
              ) : null}
              <span className="overflow-hidden text-ellipsis whitespace-nowrap min-w-0">{item.label}</span>
            </span>
            {item.hint ? (
              <span
                className={cx(
                  'text-12 font-normal text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap',
                  item.code && 'ps-10.5',
                )}
              >
                {item.hint}
              </span>
            ) : null}
          </span>
          <span
            aria-hidden="true"
            className="w-5 h-5 grid place-items-center justify-self-end transition-[transform] duration-200 ease-emph text-brand-600"
          >
            {isSelected ? <Glyph name="check" size={18} strokeWidth={2} /> : null}
          </span>
        </>
      )}
    </ListBoxItem>
  )
}
