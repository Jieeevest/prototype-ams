import { useState } from 'react'
import { BudgetSummary } from '../../../../components/plan/Budget'
import { ScheduleGantt } from '../../../../components/plan/Gantt'
import { MilestoneEditor, PeriodKpis } from '../../../../components/plan/Resources'
import { Button } from '../../../../components/ui/Button'
import { MutedText } from '../../../../components/ui/Detail'
import { EditDateRange } from '../../../../components/ui/Editable'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import type { Mapa } from '../../data/types'
import { today } from '../../lookups'
import { BudgetDialog } from './Dialogs'
import { MAPA_PHASES, scheduleErrors, updateMapa } from './logic'

export function ResourcesStep({ m, edit }: { m: Mapa; edit: boolean }) {
  const [budgetOpen, setBudgetOpen] = useState(false)
  const start = m.schedule[0]?.start
  const end = m.schedule[m.schedule.length - 1]?.end
  const days = start && end ? Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1 : 0
  const errors = scheduleErrors(m.schedule, today(), m.year)
  const milestones = m.schedule.map((s) => ({ name: s.name, start: s.start || undefined, end: s.end || undefined }))
  const scheduled = m.schedule.some((s) => s.start || s.end)
  const setSchedule = (name: string, from: string, to: string) =>
    updateMapa(
      m.id,
      'Set schedule',
      (rec) => {
        rec.schedule = rec.schedule.map((s) => (s.name === name ? { ...s, start: from, end: to } : s))
      },
      `${name}: ${from} s.d. ${to}`,
    )
  return (
    <>
      <PeriodKpis
        days={days}
        budget={m.budget.reduce((sum, b) => sum + b.jumlah, 0)}
        spent={0}
        people={[m.ma, m.kta, ...m.atas].filter(Boolean).length}
      />
      <Parts label="Jadwal dan Anggaran" states={{ Jadwal: errors.length && scheduled ? 'warn' : undefined }}>
        <Section title="Jadwal MAPA">
          {edit ? (
            <MilestoneEditor
              milestones={milestones}
              periodLabel="Periode MAPA"
              days={(n) => `${n} hari`}
              renderRange={(s) => (
                <EditDateRange
                  edit
                  label={s.name}
                  start={s.start ?? ''}
                  end={s.end ?? ''}
                  isRequired
                  onChange={(from, to) => setSchedule(s.name, from, to)}
                />
              )}
            />
          ) : milestones.some((s) => s.start && s.end) ? (
            <ScheduleGantt items={milestones} phases={MAPA_PHASES} />
          ) : (
            <MutedText>Not scheduled yet. The KTA sets the six milestones.</MutedText>
          )}
          {errors.length > 0 && (edit || scheduled) && (
            <Callout tone="warn">
              {errors.map((e) => (
                <span key={e}>
                  {e}
                  <br />
                </span>
              ))}
            </Callout>
          )}
        </Section>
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
      </Parts>
      {budgetOpen && <BudgetDialog m={m} onClose={() => setBudgetOpen(false)} />}
    </>
  )
}
