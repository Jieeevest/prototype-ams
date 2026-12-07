import { useState } from 'react'
import { ScheduleGantt } from '../../../../components/plan/Gantt'
import { MilestoneEditor } from '../../../../components/plan/Resources'
import { CoverageMatrix, TeamCards } from '../../../../components/plan/TeamPlan'
import { Button } from '../../../../components/ui/Button'
import { MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { EditDateRange, EditSelect } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { InfoGroup, PeopleList } from '../../../../components/ui/Info'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { Select } from '../../../../components/ui/Select'
import { toast } from '../../../../components/ui/Toast'
import { nameOf } from '../../../../lib/records'
import { useData } from '../../data'
import type { Mapa } from '../../data/types'
import { today } from '../../lookups'
import { MAPA_PHASES, removeAta, scheduleErrors, updateMapa } from './logic'

type AtaDialog = { kind: 'add' | 'rm'; name: string } | null

export function TeamStep({ m, edit }: { m: Mapa; edit: boolean }) {
  const d = useData()
  const [dialog, setDialog] = useState<AtaDialog>(null)
  const usersOf = (roles: string[]) => d.users.filter((u) => roles.includes(u.role)).map((u) => u.name)
  const leaders = usersOf(['KTA', 'CKA'])
  const candidates = usersOf(['ATA', 'MKA']).filter((name) => !m.atas.includes(name))
  const setTeam = (field: 'ma' | 'ktaInisiator' | 'kta', value: string) =>
    updateMapa(
      m.id,
      'Set team',
      (rec) => {
        rec[field] = value
      },
      `${field}: ${value}`,
    )
  const jabatanOf = (name: string) => d.users.find((u) => u.name === name)?.jabatan ?? ''
  const controlsOf = (name: string) => m.controls.filter((c) => c.inScope && c.auditor === name).length
  const processName = nameOf(d, 'businessProcesses')
  const assignments = m.controls
    .filter((c) => c.inScope && c.auditor)
    .map((c) => ({ group: processName(c.bp), auditor: c.auditor as string }))
  const errors = scheduleErrors(m.schedule, today(), m.year)
  const milestones = m.schedule.map((s) => ({ name: s.name, start: s.start || undefined, end: s.end || undefined }))
  const setSchedule = (name: string, start: string, end: string) =>
    updateMapa(
      m.id,
      'Set schedule',
      (rec) => {
        rec.schedule = rec.schedule.map((s) => (s.name === name ? { ...s, start, end } : s))
      },
      `${name}: ${start} s.d. ${end}`,
    )
  const scheduled = m.schedule.some((s) => s.start || s.end)
  return (
    <>
      <Parts label="Tim dan Jadwal" states={{ Jadwal: errors.length && scheduled ? 'warn' : undefined }}>
        <Section
          title="Tim Audit"
          actions={
            edit && (
              <>
                {m.atas.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Icon name="trash" size={16} />}
                    onPress={() => setDialog({ kind: 'rm', name: m.atas[0] })}
                  >
                    Remove ATA
                  </Button>
                )}
                {candidates.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Icon name="plus" size={16} />}
                    onPress={() => setDialog({ kind: 'add', name: candidates[0] })}
                  >
                    Register ATA
                  </Button>
                )}
              </>
            )
          }
        >
          {edit ? (
            <FieldGrid
              columns="auto"
              fields={[
                {
                  label: 'Manajer Audit',
                  value: (
                    <EditSelect
                      edit
                      label="Manajer Audit"
                      value={m.ma}
                      options={usersOf(['MA', 'SGA'])}
                      onChange={(v) => setTeam('ma', v)}
                    />
                  ),
                },
                {
                  label: 'Ketua Tim Audit Inisiator',
                  value: (
                    <EditSelect
                      edit
                      label="KTA Inisiator"
                      value={m.ktaInisiator}
                      options={leaders}
                      onChange={(v) => setTeam('ktaInisiator', v)}
                    />
                  ),
                },
                {
                  label: 'Ketua Tim Audit',
                  value: (
                    <EditSelect edit label="Ketua Tim Audit" value={m.kta} options={leaders} onChange={(v) => setTeam('kta', v)} />
                  ),
                },
              ]}
            />
          ) : (
            <InfoGroup label="Penanggung jawab">
              <PeopleList
                list={[
                  { name: m.ma, role: 'Manajer Audit' },
                  { name: m.ktaInisiator, role: 'KTA Inisiator' },
                ].filter((p) => p.name && p.name !== m.kta)}
              />
            </InfoGroup>
          )}
          <InfoGroup label="Tim pelaksana">
            <TeamCards
              list={[m.kta, ...m.atas].filter(Boolean).map((name, i) => ({
                id: name,
                name,
                jabatan: i === 0 ? 'Ketua Tim Audit' : jabatanOf(name) || 'Anggota Tim Audit',
                controls: controlsOf(name),
              }))}
              empty="No ATA yet."
            />
          </InfoGroup>
          {assignments.length > 0 && (
            <InfoGroup label="Siapa menguji apa">
              <CoverageMatrix rows={assignments} groupLabel="Business process" label="Controls per business process and auditor" />
            </InfoGroup>
          )}
        </Section>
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
                  onChange={(start, end) => setSchedule(s.name, start, end)}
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
      </Parts>
      {dialog && (
        <Dialog
          isOpen
          title={dialog.kind === 'add' ? 'Register ATA' : 'Remove ATA'}
          onOpenChange={(open) => !open && setDialog(null)}
          footer={(close) => (
            <>
              <Button variant="secondary" onPress={close}>Cancel</Button>
              <Button
                isDisabled={!dialog.name}
                onPress={() => {
                  const error =
                    dialog.kind === 'add'
                      ? updateMapa(
                          m.id,
                          'Register ATA',
                          (rec) => {
                            rec.atas = [...rec.atas, dialog.name]
                          },
                          dialog.name,
                        )
                      : updateMapa(
                          m.id,
                          'Remove ATA',
                          (rec) => {
                            rec.atas = removeAta(rec, dialog.name)
                          },
                          dialog.name,
                        )
                  if (error) return toast({ tone: 'err', message: error })
                  close()
                }}
              >
                {dialog.kind === 'add' ? 'Register' : 'Remove'}
              </Button>
            </>
          )}
        >
          <Select
            label="Nama ATA"
            size="md"
            items={(dialog.kind === 'add' ? candidates : m.atas).map((name) => ({ id: name, label: name }))}
            value={dialog.name || null}
            onChange={(k) => setDialog({ ...dialog, name: String(k ?? '') })}
          />
          {dialog.kind === 'rm' && <MutedText>An ATA who still holds a control stays on the team.</MutedText>}
        </Dialog>
      )}
    </>
  )
}
