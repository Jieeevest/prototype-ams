import { CheckboxGroup, Label, type CheckboxGroupProps } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Checkbox } from './Checkbox'

export function CheckboxField({
  label,
  items,
  columns = 1,
  ...rest
}: Omit<CheckboxGroupProps, 'children' | 'className'> & { label: string; items: Array<{ id: string; label: string }>; columns?: 1 | 2 }) {
  return (
    <CheckboxGroup {...rest} className="flex flex-col gap-1.5 font-sans">
      <Label className="text-14 leading-[20px] font-medium text-ink">
        {label}
        {rest.isRequired && (
          <span aria-hidden className="text-red-700 ml-0.5">
            *
          </span>
        )}
      </Label>
      <div className={cx('grid gap-2', columns === 2 && 'grid-cols-[repeat(2,_minmax(0,_1fr))]')}>
        {items.map((item) => (
          <Checkbox key={item.id} value={item.id}>
            {item.label}
          </Checkbox>
        ))}
      </div>
    </CheckboxGroup>
  )
}
