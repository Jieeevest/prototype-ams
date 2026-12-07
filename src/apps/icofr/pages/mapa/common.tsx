import type { ReactNode } from 'react'
import { CheckboxGroup, Label } from 'react-aria-components'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { Dialog } from '../../../../components/ui/Dialog'
import { Select } from '../../../../components/ui/Select'
import { toast } from '../../../../components/ui/Toast'
import type { useDraft } from '../../../../lib/draft'
import { nowStamp } from '../../../../lib/format'
import { cx } from '../../../../lib/cx'
import { pushHistory } from '../../../../lib/workflow'
import { store, type Data } from '../../data'
import type { Mapa } from '../../data/types'

export type MapaDialogReq =
  | { k: 'doc' | 'teamAdd' | 'teamRm' | 'scopeAdd' | 'scopeRm' | 'ctlAdd' | 'ctlRm' | 'addCtl' | 'adendum' }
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
