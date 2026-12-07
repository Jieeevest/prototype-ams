import { useState } from 'react'
import { BudgetSummary } from '../../../../components/plan/Budget'
import { ManningLevels, PeriodKpis } from '../../../../components/plan/Resources'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { EditText } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { useData } from '../../data'
import type { Mapa, MapaManningInput } from '../../data/types'
import { SAMPLES_BY_FREQUENCY } from '../../lookups'
import { BudgetDialog } from './Dialogs'
import { manningPlan } from './logic'

const MANNING_FIELDS: Array<[keyof MapaManningInput, string]> = [
  ['target', 'Target penyelesaian proyek audit (mandays)'],
  ['ma', 'Estimasi % kontribusi Manajer Audit'],
  ['kta', 'Estimasi % kontribusi Ketua Tim Audit'],
  ['ata', 'Estimasi % kontribusi Anggota Tim Audit'],
  ['planningDays', 'Waktu perencanaan dan pelaporan (mandays)'],
]

export function ResourcesStep({
  m,
  edit,
  input,
  setInput,
}: {
  m: Mapa
  edit: boolean
  input: MapaManningInput
  setInput: (input: MapaManningInput) => void
}) {
  const d = useData()
  const [budgetOpen, setBudgetOpen] = useState(false)
  const plan = manningPlan(m.controls, d.controls, input)
  const mandaysOf = (share: number) => Math.round((share / 100) * plan.totalMandays * 10) / 10
  const controlsOf = (name: string) => m.controls.filter((c) => c.inScope && c.auditor === name).length
  const start = m.schedule[0]?.start
  const end = m.schedule[m.schedule.length - 1]?.end
  const days = start && end ? Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1 : 0
  return (
    <>
      <PeriodKpis
        days={days}
        budget={m.budget.reduce((sum, b) => sum + b.jumlah, 0)}
        spent={0}
        mandays={plan.totalMandays}
        people={[m.ma, m.kta, ...m.atas].filter(Boolean).length}
      />
      <Parts label="Anggaran dan Manning">
        <Section
          title="Anggaran"
          actions={
            edit && (
              <Button variant="secondary" size="sm" icon={<Icon name="edit" size={16} />} onPress={() => setBudgetOpen(true)}>
                Rencana anggaran
              </Button>
            )
          }
        >
          <BudgetSummary rencana={m.budget} realisasi={[]} empty={<MutedText>No budget yet.</MutedText>} />
        </Section>
        <Section title="Manning Analysis">
          <Callout tone="warn">
            <b>Sample table from SOP Modul 4 p.101 and an illustrative per-level split, labelled.</b>{' '}
            The BRD's last line, manhours times the percentage over the target mandays, gives hours per day; it is read here as people, over the target mandays times 8.{' '}
            <Gap ids={['8MAPA-15', '8KKPA-3']} />
          </Callout>
          <FieldGrid
            columns="auto"
            fields={MANNING_FIELDS.map(([key, label]) => ({
              label,
              value: (
                <EditText
                  edit={edit}
                  label={label}
                  type="number"
                  value={String(input[key])}
                  onChange={(v) => setInput({ ...input, [key]: Number(v) || 0 })}
                />
              ),
            }))}
          />
          <FieldGrid
            columns="auto"
            fields={[
              { label: 'Total kontrol', value: plan.controls },
              { label: 'Total sampel', value: plan.samples },
              { label: 'Estimasi (jam)', value: plan.hours },
              { label: 'Estimasi (mandays)', value: plan.mandays },
              { label: 'Total waktu kegiatan (mandays)', value: plan.totalMandays },
              { label: 'Manhours', value: plan.manhours },
              { label: 'Usulan jumlah MA, KTA, ATA', value: <b>{plan.people.ma} · {plan.people.kta} · {plan.people.ata}</b> },
            ]}
          />
          <ManningLevels
            target={input.target}
            levels={[
              { lvl: 'Manajer Audit', pct: input.ma, md: mandaysOf(input.ma), who: [{ name: m.ma }] },
              {
                lvl: 'Ketua Tim Audit',
                pct: input.kta,
                md: mandaysOf(input.kta),
                who: [{ name: m.kta, controls: controlsOf(m.kta) }],
              },
              {
                lvl: 'Anggota Tim Audit',
                pct: input.ata,
                md: mandaysOf(input.ata),
                who: m.atas.map((name) => ({ name, controls: controlsOf(name) })),
              },
            ]}
          />
          <DataTable
            label="Kontrol dalam manning"
            rowKey={(r) => r.id}
            rows={plan.rows}
            empty="No control in scope."
            columns={[
              {
                id: 'c',
                header: 'Kontrol',
                isRowHeader: true,
                cell: (r) => (
                  <>
                    <b>{String(d.controls.find((c) => c.id === r.id)?.name ?? r.id)}</b> <MutedText>{r.id}</MutedText>
                  </>
                ),
              },
              { id: 'f', header: 'Frekuensi', cell: (r) => r.freq },
              { id: 'l', header: 'Tingkat risiko', cell: (r) => r.level },
              { id: 's', header: 'Sampel', align: 'end', cell: (r) => r.samples },
              { id: 'm', header: 'Menit/sampel', align: 'end', cell: (r) => r.minutes },
            ]}
          />
          <MutedText>
            Sample table rows: {Object.keys(SAMPLES_BY_FREQUENCY).join(', ')}. An automated control counts one sample.
          </MutedText>
        </Section>
      </Parts>
      {budgetOpen && <BudgetDialog m={m} onClose={() => setBudgetOpen(false)} />}
    </>
  )
}
