import type { ReactNode } from 'react'
import { FileTrigger, Link } from 'react-aria-components'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { DataTable, type TableColumn } from '../../components/ui/DataTable'
import { Icon } from '../../components/ui/Icon'
import { StatusPill } from '../../components/ui/StatusPill'
import { toast } from '../../components/ui/Toast'
import { cx } from '../../lib/cx'
import { roleOf } from '../../lib/store'
import type { Tone } from '../../lib/tones'
import { UPLOAD_RULES, uploadError } from '../../lib/workflow'
import type { Data } from './data'
import type { DeficiencyLevel } from './ptd'

export function SubHeading({ children }: { children: ReactNode }) {
  return <h3 className="mt-2 mx-0 mb-0 font-sans text-14 leading-[20px] font-semibold text-ink">{children}</h3>
}

export const LEVEL_TONE: Record<DeficiencyLevel, Tone> = { CD: 'amber', SD: 'orange', MW: 'red' }

export function LevelPill({ level, size }: { level?: DeficiencyLevel | null; size?: 'md' | 'sm' }) {
  return level ? <StatusPill label={level} tone={LEVEL_TONE[level]} size={size} /> : <StatusPill label="Belum Diuji" size={size} />
}

export const fail = (message: string) => toast({ tone: 'err', message })

export function lockNote(d: Data, key: string, rec: { status: string; step: number }, noun: ReactNode): ReactNode {
  if (rec.status === 'Approved' || rec.status === 'Canceled')
    return (
      <>
        <b>Read only.</b> {noun} is <b>{rec.status}</b>, so its fields are locked.
      </>
    )
  const step = rec.step >= 0 ? d.workflows[key]?.steps[rec.step] : undefined
  return (
    <>
      <b>Read only.</b> {step ? `The document is with ${roleOf(d, step.role).name} for ${step.label ?? 'approval'}. ` : ''}
      Only the maker edits it, while it is New or Rejected, under the role picked in the top bar. Status now <b>{rec.status}</b>.
    </>
  )
}

export function pickColumn<T>(keyOf: (row: T) => string, picked: string[], onChange: (next: string[]) => void): TableColumn<T> {
  return {
    id: 'pick',
    header: 'Pilih',
    nowrap: true,
    cell: (row) => {
      const key = keyOf(row)
      return (
        <Checkbox
          aria-label={`Pilih ${key}`}
          isSelected={picked.includes(key)}
          onChange={(on) => onChange(on ? [...picked, key] : picked.filter((x) => x !== key))}
        />
      )
    },
  }
}

export interface Attachment {
  name: string
  sizeMb: number
  by: string
  at: string
}

export function Attachments({
  label,
  list = [],
  edit,
  onAdd,
  onRemove,
}: {
  label: string
  list?: Attachment[]
  edit?: boolean
  onAdd: (file: { name: string; sizeMb: number }) => void
  onRemove: (index: number) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      {edit && (
        <FileTrigger
          allowsMultiple
          acceptedFileTypes={UPLOAD_RULES.types.map((t) => `.${t}`)}
          onSelect={(files) => {
            for (const file of Array.from(files ?? [])) {
              const sizeMb = Math.round((file.size / 1048576) * 10) / 10
              const error = uploadError(file.name, sizeMb)
              if (error) fail(`${file.name}: ${error}`)
              else onAdd({ name: file.name, sizeMb })
            }
          }}
        >
          <Button variant="secondary" size="sm" icon={<Icon name="upload" size={16} />}>
            {label}
          </Button>
        </FileTrigger>
      )}
      <DataTable
        label={label}
        rowKey={(row) => String(row.i)}
        rows={list.map((file, i) => ({ ...file, i }))}
        empty={`No file yet. Allowed: ${UPLOAD_RULES.types.join(', ')}, up to ${UPLOAD_RULES.maxMb} MB.`}
        columns={[
          { id: 'name', header: 'Nama file', cell: (row) => row.name },
          { id: 'size', header: 'Ukuran', align: 'end', nowrap: true, cell: (row) => `${row.sizeMb} MB` },
          { id: 'by', header: 'Diunggah oleh', cell: (row) => `${row.by} · ${row.at}` },
          {
            id: 'rm',
            header: '',
            cell: (row) =>
              edit && (
                <Button size="sm" variant="ghost" onPress={() => onRemove(row.i)}>
                  Hapus
                </Button>
              ),
          },
        ]}
      />
    </div>
  )
}

export const keyLabel = (key?: string | null) => (key === 'Ya' ? 'Key Control' : key === 'Tidak' ? 'Non-Key Control' : (key ?? ''))

export function InnerLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'relative z-2 text-brand-600 font-medium outline-none rounded-sm',
          isHovered ? 'underline' : 'no-underline',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      {children}
    </Link>
  )
}

export const temaOf = (d: Data) => d.tema ?? []

export const RISK_TONE: Record<string, Tone> = { High: 'red', Medium: 'amber', Low: 'grey' }

export const RiskPill = ({ level }: { level?: string | null }) =>
  level ? <StatusPill label={level} tone={RISK_TONE[level] ?? 'grey'} size="sm" /> : <>-</>
