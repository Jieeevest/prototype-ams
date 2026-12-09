import type { ReactNode } from 'react'
import { Button as AriaButton, CheckboxGroup, Label, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components'
import { Avatar } from '../../../../components/ui/Avatar'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { Dialog } from '../../../../components/ui/Dialog'
import { Icon } from '../../../../components/ui/Icon'
import { Select } from '../../../../components/ui/Select'
import { Tag } from '../../../../components/ui/Tag'
import { toast } from '../../../../components/ui/Toast'
import type { useDraft } from '../../../../lib/draft'
import { nowStamp } from '../../../../lib/format'
import { cx } from '../../../../lib/cx'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData, type Data } from '../../data'
import type { Control, Mapa } from '../../data/types'
import { jenisOf, segmenOf } from '../../lookups'
import { liniDataOf } from '../../kesiapan'

export type MapaDialogReq =
  | { k: 'teamAdd' | 'scopeAdd' | 'scopeRm' | 'ctlAdd' | 'addCtl' | 'adendum' }
  | { k: 'ctlRm'; ids?: string[] }
  | { k: 'ctlAssign'; ids: string[] }
  | { k: 'ctlEdit'; i: number }
  | { k: 'budget'; kind: string }

export type OpenDialog = (req: MapaDialogReq) => void

export type MapaDraft = ReturnType<typeof useDraft>

export const SAMPLE_TABLE: Record<string, [number, number, number]> = {
  Tahunan: [1, 1, 1],
  Semesteran: [1, 2, 2],
  Kuartalan: [2, 3, 3],
  Bulanan: [2, 4, 5],
  Mingguan: [5, 10, 15],
  Harian: [15, 28, 40],
  'Lebih dari sekali dalam satu hari': [30, 45, 60],
  'Ad Hoc/Berdasarkan kejadian': [2, 4, 5],
  Otomatis: [1, 1, 1],
}

export const RISK_LEVELS = ['Rendah', 'Sedang', 'Tinggi']

export function sampleSize(frequency: string, risk = 'Rendah') {
  return (SAMPLE_TABLE[frequency] ?? SAMPLE_TABLE.Bulanan)[RISK_LEVELS.indexOf(risk)]
}

export function riskLevel(rating?: string | null) {
  return rating ? (/High/.test(rating) ? 'Tinggi' : rating === 'Moderate' ? 'Sedang' : 'Rendah') : 'Rendah'
}

export const masterOf = (d: Data) => ({
  ctl: (id: string) => d.controls.find((c) => c.id === id),
  controls: () => d.controls,
  bp: (id: string) => d.businessProcesses.find((b) => b.id === id),
  bps: () => d.businessProcesses,
  sc: (id: string) => d.subCycles.find((s) => s.id === id),
  app: (id: string) => (d.itAssets ?? []).find((a) => a.id === id)?.name ?? id,
  apps: () => d.itAssets ?? [],
  removals: () => d.removals ?? [],
})

export function nextId(list: Array<{ id: string }>, prefix: string, width = 3) {
  let n = list.length + 1
  const make = () => prefix + String(n).padStart(width, '0')
  while (list.some((x) => x.id === make())) n++
  return make()
}

export const inLingkup = (d: Data, m: Mapa, c: Control) =>
  !m.lingkup || m.lingkup.some((l) => l.segmen === segmenOf(d, c) && l.jenis === jenisOf(d, c))

export const newMasterControls = (d: Data, m: Mapa, bps = m.bps) => {
  const listed = new Set(m.controls.map((c) => c.ctl))
  return d.controls.filter((c) => bps.includes(c.bp) && !listed.has(c.id) && c.status === 'Approved' && c.active === 'Aktif' && inLingkup(d, m, c))
}

export function pullControls(d: Data, m: Mapa, bps = m.bps, limit?: number) {
  const pulled = newMasterControls(d, m, bps).slice(0, limit)
  pulled.forEach((c) => {
    const outOfScope = liniDataOf(d, m.id, c.id)?.key === 'Tidak'
    m.controls.push({
      ctl: c.id,
      auditor: '',
      metode: c.testMethods?.[0] || 'Inspeksi',
      scope: outOfScope ? 'Out Scope' : 'In Scope',
      justifikasi: outOfScope ? 'Bukan key control menurut Data Lini 1 & 2: tidak diuji' : undefined,
      contributor: '-',
      unit: 'WHA',
    })
  })
  return pulled.map((c) => c.id)
}

export function startAddendum(d: Data, m: Mapa, note: string) {
  if (m.status !== 'Approved') return undefined
  m.versions = [...(m.versions ?? []), { version: m.version, kind: m.kind, status: m.status, at: nowStamp() }]
  m.version = Number(m.version) + 1
  m.kind = 'Adendum MAPA'
  m.adendumType = 'Ruang Lingkup'
  m.status = 'New'
  m.step = -1
  m.teamBefore = [...(m.team ?? [])]
  pushHistory(d, m, `Versi ${m.version} dibuat otomatis`, note)
  return m.version
}

export const AREA_OPTIONS: Array<[string, string]> = [
  ['WHA', 'WHA (Kantor Pusat)'],
  ['AR', 'AR (Audit Region)'],
]

export function updateMapa(id: string, fn: (m: Mapa, d: Data) => void) {
  store.update((d) => {
    const m = d.mapa.find((x) => x.id === id)
    if (m) fn(m, d)
  })
}

export const reject = (message: string) => {
  toast({ tone: 'err', message })
  return false
}

export function StepDialog({
  title,
  description,
  wide,
  onClose,
  action,
  tone = 'primary',
  onAction,
  onBack,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  wide?: boolean
  onClose: () => void
  action?: ReactNode
  tone?: 'primary' | 'secondary' | 'danger'
  onAction?: () => boolean | void
  onBack?: () => void
  children: ReactNode
}) {
  return (
    <Dialog
      isOpen
      wide={wide}
      title={title}
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={onBack ?? close}>
            {onBack ? 'Back' : action ? 'Cancel' : 'Close'}
          </Button>
          {action && (
            <Button variant={tone} onPress={() => onAction?.() !== false && close()}>
              {action}
            </Button>
          )}
        </>
      )}
    >
      <div className="flex flex-col gap-4 min-w-0">
        {description && <p className="m-0 font-sans text-14 leading-[20px] text-gray-700">{description}</p>}
        {children}
      </div>
    </Dialog>
  )
}

export type Choice = string | [id: string, label: string]

export const choiceItems = (choices: Choice[]) =>
  choices.map((c) => (Array.isArray(c) ? { id: c[0], label: c[1] } : { id: c, label: c }))

export function ChoiceSelect({
  label,
  value,
  options,
  onChange,
  isRequired,
  description,
}: {
  label: ReactNode
  value?: string | null
  options: Choice[]
  onChange: (value: string) => void
  isRequired?: boolean
  description?: ReactNode
}) {
  return (
    <Select
      label={label}
      size="md"
      isRequired={isRequired}
      items={choiceItems(options)}
      value={value || null}
      onChange={(key) => onChange(key == null ? '' : String(key))}
      description={description}
    />
  )
}

export function ChoiceChecks({
  label,
  choices,
  value,
  onChange,
}: {
  label: ReactNode
  choices: Choice[]
  value: string[]
  onChange: (value: string[]) => void
}) {
  return (
    <CheckboxGroup value={value} onChange={onChange} className="flex flex-col gap-1.5 font-sans">
      <Label className="text-14 leading-[20px] font-medium text-ink">{label}</Label>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2">
        {choiceItems(choices).map((c) => (
          <div
            key={c.id}
            className={cx(
              'flex py-2.5 px-3 rounded-lg border transition-[border-color,background-color] duration-120',
              value.includes(c.id) ? 'border-brand-300 bg-brand-50' : 'border-line-strong bg-white hover:border-gray-400',
            )}
          >
            <Checkbox value={c.id}>{c.label}</Checkbox>
          </div>
        ))}
      </div>
    </CheckboxGroup>
  )
}

export const Tracked = (text: ReactNode) => <span className="tracking-[.03em] font-medium">{text}</span>

export const SMALL_SECONDARY = { size: 'sm', variant: 'secondary' } as const

export function PeoplePicker({
  roles,
  noun,
  value,
  onChange,
  badge,
}: {
  roles: string[]
  noun: string
  value: string[]
  onChange: (next: string[]) => void
  badge?: { id: string; label: string }
}) {
  const d = useData()
  const users = d.users.filter((u) => roles.includes(u.role))
  const rest = users.filter((u) => !value.includes(u.id))
  const nameOf = (id: string) => d.users.find((u) => u.id === id)?.name ?? id
  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      {value.length > 0 && (
        <ul aria-label={`${noun} terpilih`} className="contents">
          {value.map((id) => (
            <li key={id} className="inline-flex items-center gap-2 h-9 pl-1 pr-1 rounded-full border border-line bg-white text-14 leading-[20px] text-ink">
              <Avatar name={nameOf(id)} size="sm" />
              <span className="whitespace-nowrap">{nameOf(id)}</span>
              {badge?.id === id && <Tag label={badge.label} tone="blue" size="sm" />}
              <AriaButton
                aria-label={`Hapus ${nameOf(id)}`}
                onPress={() => onChange(value.filter((x) => x !== id))}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'grid place-items-center w-6 h-6 m-0 p-0 border-0 bg-transparent rounded text-gray-500 cursor-pointer outline-none',
                    isHovered && 'text-ink',
                    isFocusVisible && 'outline-2 outline-brand-600',
                  )
                }
              >
                <Icon name="x" size={14} />
              </AriaButton>
            </li>
          ))}
        </ul>
      )}
      <MenuTrigger>
        <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} isDisabled={!rest.length}>
          {rest.length ? `${value.length ? 'Tambah' : 'Pilih'} ${noun}` : `Semua ${noun} sudah dipilih`}
        </Button>
        <Popover
          placement="bottom start"
          offset={6}
          className="min-w-[240px] bg-white border border-line-strong rounded-xl shadow-pop outline-none data-entering:[animation:ams-drop-in-scale_200ms_var(--ease-emph)] motion-reduce:data-entering:[animation:none]"
        >
          <Menu aria-label={`Tambah ${noun}`} onAction={(key) => onChange([...value, String(key)])} className="flex flex-col p-1.5 max-h-[50vh] overflow-auto font-sans outline-none">
            {rest.map((u) => (
              <MenuItem
                key={u.id}
                id={u.id}
                textValue={u.name}
                className={({ isFocused }) => cx('flex items-center gap-2.5 py-1.5 px-2 rounded-lg text-ink cursor-pointer outline-none', isFocused && 'bg-canvas')}
              >
                <Avatar name={u.name} size="sm" />
                <span className="flex flex-col min-w-0">
                  <span className="text-14 leading-[20px]">{u.name}</span>
                  <span className="text-12 leading-[18px] text-gray-700">{u.jabatan}</span>
                </span>
              </MenuItem>
            ))}
          </Menu>
        </Popover>
      </MenuTrigger>
    </div>
  )
}

export const matches = (q: string, ...fields: Array<string | undefined>) => {
  const needle = q.trim().toLowerCase()
  return !needle || fields.some((f) => f?.toLowerCase().includes(needle))
}

export function ListSearch({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (q: string) => void; placeholder: string }) {
  return (
    <label className="flex-1 min-w-50 flex items-center gap-2 h-8 py-0 px-3 rounded-lg bg-white text-gray-700 shadow-[inset_0_0_0_1px_var(--color-line-strong)] focus-within:shadow-[inset_0_0_0_1px_var(--color-brand-300)]">
      <Icon name="search" size={16} />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 min-w-0 h-full p-0 border-0 bg-transparent font-sans text-14 text-ink outline-none placeholder:text-gray-700"
      />
    </label>
  )
}
