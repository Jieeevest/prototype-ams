import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Select } from '../../components/ui/Select'
import { TextField } from '../../components/ui/TextField'
import type { Au, AuExternal } from './data/types'

export const AU_TYPES = [
  'Information Technology',
  'Non-Information Technology',
  'Internal Control over Financial Reporting (ITGC)',
  'Internal Control over Financial Reporting (Non-ITGC)',
]

export const IT_TYPE = AU_TYPES[0]

export const QUADRANTS = ['Mitigate', 'Assurance', 'Cumulative Impact', 'Redeploy']

export const RATING = { impactHigh: 3, impactWeight: 60, vulnWeight: 40, ratingYears: 3 }

export const PLAN_YEAR = 2027

const yearOf = (date: string) => Number(date.slice(0, 4))

const countInYear = <T,>(list: T[] | undefined, key: keyof T, year: number) =>
  (list ?? []).filter((x) => yearOf(String(x[key])) === year).length

const share = (part: number, total: number) => (total ? part / total : 0)

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined)

export interface VulnerabilityParts {
  change: number
  naf: number
  repeat: number
  rpm: number
}

function vulnerabilityParts(au: Au, peers: Au[], year: number): VulnerabilityParts {
  const total = (count: (a: Au) => number) => peers.reduce((sum, p) => sum + count(p), 0)
  const changes = (a: Au) => countInYear(a.changes, 'date', year)
  const nafs = (a: Au) => countInYear(a.naf, 'sent', year)
  return {
    change: share(changes(au), total(changes)),
    naf: share(nafs(au), total(nafs)),
    repeat: share(au.repeat ?? 0, total((a) => a.repeat ?? 0)),
    rpm: share(au.rpm ?? 0, total((a) => a.rpm ?? 0)),
  }
}

export function concernScore(au: Au, year: number) {
  const count = countInYear(au.concerns, 'date', year)
  return count ? Math.min(5, 1 + count) : undefined
}

function impactOf(au: Au, year: number) {
  const bank = au.bank ?? {}
  const bankScore = mean([bank.pojk, bank.rr, bank.rcsa].filter((x): x is number => typeof x === 'number'))
  const ratings = (list?: AuExternal[]) =>
    mean((list ?? []).filter((r) => r.year < year && r.year >= year - RATING.ratingYears).map((r) => r.rating))
  return mean([bankScore, concernScore(au, year), ratings(au.external), ratings(au.internal)].filter((x): x is number => x !== undefined))
}

function quadrantOf(impact: number, vulnerability: number, peers: number) {
  const high = impact >= RATING.impactHigh
  const vulnerable = vulnerability > 1 / Math.max(peers, 1)
  return high ? (vulnerable ? 'Mitigate' : 'Assurance') : vulnerable ? 'Cumulative Impact' : 'Redeploy'
}

export interface AuScore {
  components: VulnerabilityParts
  vulnerability: number
  impact?: number
  quadrant?: string
  priority?: number
}

export function auScores(list: Au[], year: number) {
  const peers = list.filter((a) => a.type === IT_TYPE && a.active !== 'Tidak Aktif' && a.year === year)
  const scores: Record<string, AuScore> = {}
  for (const au of peers) {
    const components = vulnerabilityParts(au, peers, year)
    const vulnerability = Math.max(components.change, components.naf, components.repeat, components.rpm)
    const impact = impactOf(au, year)
    scores[au.id] = {
      components,
      vulnerability,
      impact,
      quadrant: impact === undefined ? undefined : quadrantOf(impact, vulnerability, peers.length),
      priority:
        impact === undefined ? undefined : Math.round(((impact / 5) * RATING.impactWeight + vulnerability * RATING.vulnWeight) * 10) / 10,
    }
  }
  return scores
}

export interface FormField {
  k: string
  label: string
  kind?: 'select' | 'area' | 'date' | 'number'
  options?: string[]
  required?: boolean
}

export function AddDialog({
  title,
  fields,
  onSave,
  onClose,
}: {
  title: string
  fields: FormField[]
  onSave: (values: Record<string, string>) => void
  onClose: () => void
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const setter = (k: string) => (value: string) => setValues((v) => ({ ...v, [k]: value }))
  const complete = fields.every((f) => !f.required || (values[f.k] ?? '').trim())
  return (
    <Dialog
      isOpen
      title={title}
      isDismissable={!Object.keys(values).length}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!complete}
            onPress={() => {
              onSave(values)
              close()
            }}
          >
            Add
          </Button>
        </>
      )}
    >
      {fields.map((f) =>
        f.kind === 'select' ? (
          <Select
            key={f.k}
            label={f.label}
            size="md"
            items={(f.options ?? []).map((o) => ({ id: o, label: o }))}
            value={values[f.k] ?? null}
            onChange={(v) => setter(f.k)(String(v ?? ''))}
          />
        ) : (
          <TextField
            key={f.k}
            label={f.label}
            size="md"
            isRequired={f.required}
            rows={f.kind === 'area' ? 3 : undefined}
            type={f.kind === 'date' ? 'date' : f.kind === 'number' ? 'number' : undefined}
            value={values[f.k] ?? ''}
            onChange={setter(f.k)}
          />
        ),
      )}
    </Dialog>
  )
}
