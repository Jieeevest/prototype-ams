import type { ReactNode } from 'react'
import {
  FieldError,
  Input,
  Label,
  Text,
  TextArea,
  TextField as AriaTextField,
  type InputRenderProps,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components'
import { cx } from '../../lib/cx'
import { DateField } from './DateRangeField'
import { Glyph } from './Icon'

interface TextFieldProps extends Omit<AriaTextFieldProps, 'className' | 'children'> {
  label: ReactNode
  description?: ReactNode
  errorMessage?: ReactNode
  placeholder?: string
  rows?: number
  size?: 'lg' | 'md'
  labelHidden?: boolean
}

export function placeholderFor(label: ReactNode, verb: string) {
  if (typeof label !== 'string') return undefined
  const text = label.replace(/\s*\([^)]*\)\s*$/, '').trim()
  if (!text) return undefined
  return `${verb} ${/^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text}`
}

const CONTROL =
  'w-full [box-sizing:border-box] px-3 border-0 rounded-lg font-sans text-14 leading-[20px] text-ink outline-none placeholder:text-gray-500'

const controlState = ({ isHovered, isFocused, isInvalid, isDisabled }: InputRenderProps, isReadOnly?: boolean) => {
  const fixed = isReadOnly || isDisabled
  return cx(
    fixed ? 'bg-gray-50 text-gray-700' : 'bg-white',
    isInvalid
      ? 'shadow-[inset_0_0_0_1px_var(--color-red-700)]'
      : isFocused
        ? 'shadow-field-focus'
        : fixed
          ? 'shadow-[inset_0_0_0_1px_var(--color-line)]'
          : isHovered
            ? 'shadow-[inset_0_0_0_1px_var(--color-gray-500)]'
            : 'shadow-[inset_0_0_0_1px_var(--color-gray-300)]',
  )
}

export function TextField({
  label,
  description,
  errorMessage,
  placeholder,
  rows,
  size = 'lg',
  labelHidden = false,
  ...rest
}: TextFieldProps) {
  const hint = placeholder ?? (rest.type === 'number' ? '0' : placeholderFor(label, rows ? 'Tulis' : 'Isi'))
  if (rest.type === 'date')
    return (
      <DateField
        id={rest.id}
        label={String(label)}
        labelHidden={labelHidden}
        size={size}
        description={description}
        errorMessage={errorMessage}
        isRequired={rest.isRequired}
        isDisabled={rest.isDisabled}
        isReadOnly={rest.isReadOnly}
        value={rest.value ?? ''}
        onChange={rest.onChange}
      />
    )
  return (
    <AriaTextField {...rest} className="flex flex-col gap-1.5 w-full min-w-0 font-sans">
      <Label
        className={cx(
          'flex gap-0.5 text-14 leading-[20px] font-medium text-ink',
          labelHidden && 'absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap',
        )}
      >
        {label}
        {rest.isRequired && (
          <span aria-hidden className="text-red-700">
            *
          </span>
        )}
      </Label>
      {rows ? (
        <TextArea rows={rows} placeholder={hint} className={(s) => cx(CONTROL, 'h-auto py-2 resize-y', controlState(s, rest.isReadOnly))} />
      ) : (
        <Input placeholder={hint} className={(s) => cx(CONTROL, size === 'md' ? 'h-8' : 'h-9', 'py-0', controlState(s, rest.isReadOnly))} />
      )}
      {description && (
        <Text slot="description" className="text-12 leading-[18px] text-gray-700">
          {description}
        </Text>
      )}
      <FieldError className="flex items-center gap-1.5 text-12 leading-[18px] text-red-700">
        <Glyph name="alert" size={14} strokeWidth={2} />
        {errorMessage}
      </FieldError>
    </AriaTextField>
  )
}
