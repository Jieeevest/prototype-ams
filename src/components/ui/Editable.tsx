import type { ReactNode } from 'react'
import { formatPattern, formatRange } from '../../lib/format'
import { roleOf, type Data } from '../../lib/store'
import { collectionOf, currentStep, type WfRecord } from '../../lib/workflow'
import { Button } from './Button'
import { DateRangeField } from './DateRangeField'
import { MultiLine } from './Detail'
import { Icon } from './Icon'
import { Select } from './Select'
import { TextField } from './TextField'

export function EditText({
  edit,
  label,
  value,
  onChange,
  rows,
  type,
  view,
}: {
  edit: boolean
  label: string
  value?: string | null
  onChange: (value: string) => void
  rows?: number
  type?: string
  view?: ReactNode
}) {
  if (edit)
    return <TextField label={label} labelHidden size="md" rows={rows} type={type} value={value == null ? '' : String(value)} onChange={onChange} />
  return <>{view ?? (rows ? <MultiLine>{value}</MultiLine> : value || '-')}</>
}

export function EditSelect({
  edit,
  label,
  value,
  options,
  onChange,
  view,
}: {
  edit: boolean
  label: string
  value?: string | null
  options: Array<string | [string, string]>
  onChange: (value: string) => void
  view?: ReactNode
}) {
  if (!edit) {
    const match = options.find((o): o is [string, string] => Array.isArray(o) && o[0] === value)
    return <>{view ?? (match?.[1] || value || '-')}</>
  }
  const items = options.map((o) => (Array.isArray(o) ? { id: o[0], label: o[1] } : { id: o, label: o }))
  return <Select label={label} labelHidden size="md" items={items} value={value ?? null} onChange={(k) => onChange(k == null ? '' : String(k))} />
}

export function EditDateRange({
  edit,
  label,
  start,
  end,
  onChange,
  isRequired,
}: {
  edit: boolean
  label: string
  start?: string
  end?: string
  onChange: (start: string, end: string) => void
  isRequired?: boolean
}) {
  if (!edit) {
    const fmt = (v: string) => formatPattern(v, 'D MMM YYYY') || v
    return <>{start && end ? formatRange(start, end) : start ? `From ${fmt(start)}` : end ? `Until ${fmt(end)}` : '-'}</>
  }
  return (
    <DateRangeField
      label={label}
      labelHidden
      size="md"
      isRequired={isRequired}
      value={{ start: start ?? '', end: end ?? '' }}
      onChange={(v) => onChange(v.start, v.end)}
    />
  )
}

export function SaveDraftButton({ dirty, onSave }: { dirty: boolean; onSave: () => void }) {
  return (
    <Button isDisabled={!dirty} onPress={onSave} icon={<Icon name="check" size={18} />}>
      Save as Draft
    </Button>
  )
}

export function editLock(d: Data, coll: string, edit: boolean, rec: WfRecord, noun: string): ReactNode {
  if (edit) return undefined
  if (rec.status === 'Approved' || rec.status === 'Canceled')
    return (
      <>
        <b>Read only.</b> {noun} is <b>{rec.status}</b>, so its fields are locked.
      </>
    )
  const c = collectionOf(d, coll, rec)
  const step = c && currentStep(d, c, rec)
  return (
    <>
      <b>Read only.</b> {step ? `The document is with ${roleOf(d, step.role).name} for ${step.label ?? 'approval'}. ` : ''}
      Only the maker edits it, while it is New or Rejected, under the role picked in the top bar. Status now <b>{rec.status}</b>.
    </>
  )
}
