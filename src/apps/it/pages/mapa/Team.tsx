import { useState } from 'react'
import type { Key } from 'react-aria-components'
import { CoverageMatrix, TeamLeads, TeamRoster } from '../../../../components/plan/TeamPlan'
import { Gap } from '../../../../components/review/Annotations'
import { Avatar } from '../../../../components/ui/Avatar'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { EditSelect } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Dialog } from '../../../../components/ui/Dialog'
import { Icon } from '../../../../components/ui/Icon'
import { Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { nameOf } from '../../../../lib/records'
import { useData } from '../../data'
import type { Mapa } from '../../data/types'
import { AssignAuditorDialog } from './Dialogs'
import { removeAta, updateMapa } from './logic'

const SubTitle = ({ children }: { children: string }) => (
  <h3 className="mt-2 mx-0 mb-0 font-sans text-14 leading-[20px] font-semibold text-ink">{children}</h3>
)

type AtaDialog = { kind: 'add' | 'rm'; name: string } | null

export function TeamStep({ m, edit }: { m: Mapa; edit: boolean }) {
  const d = useData()
  const [dialog, setDialog] = useState<AtaDialog>(null)
  const [picked, setPicked] = useState<Key[]>([])
  const [assign, setAssign] = useState<string[] | null>(null)
  const usersOf = (roles: string[]) => d.users.filter((u) => roles.includes(u.role)).map((u) => u.name)
  const candidates = usersOf(['ATA', 'MKA']).filter((name) => !m.atas.includes(name))
  const jabatanOf = (name: string) => d.users.find((u) => u.name === name)?.jabatan ?? ''
  const inScope = m.controls.filter((c) => c.inScope)
  const controlsOf = (name: string) => inScope.filter((c) => c.auditor === name).length
  const processName = nameOf(d, 'businessProcesses')
  const leaders = usersOf(['KTA', 'CKA'])
  const setTeam = (field: 'ma' | 'ktaInisiator' | 'kta', value: string) =>
    updateMapa(
      m.id,
      'Set team',
      (rec) => {
        rec[field] = value
      },
      `${field}: ${value}`,
    )
  return (
    <>
      <Parts label="Tim dan Penugasan">
        <Section
          title="Tim Audit"
          actions={
            <>
              <Gap
                ids={['8MAPA-15']}
                note="Design decision: Manning Analysis is done outside the system. The MAPA records the resulting team only. PAT keeps its Manning Analysis."
              />
              {edit && candidates.length > 0 && (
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
          }
        >
          <SubTitle>Penanggung jawab</SubTitle>
          {edit ? (
            <FieldGrid
              columns="auto"
              fields={[
                {
                  label: 'Manajer Audit',
                  value: <EditSelect edit label="Manajer Audit" value={m.ma} options={usersOf(['MA', 'SGA'])} onChange={(v) => setTeam('ma', v)} />,
                },
                {
                  label: 'Ketua Tim Audit Inisiator',
                  value: <EditSelect edit label="KTA Inisiator" value={m.ktaInisiator} options={leaders} onChange={(v) => setTeam('ktaInisiator', v)} />,
                },
                {
                  label: 'Ketua Tim Audit',
                  value: <EditSelect edit label="Ketua Tim Audit" value={m.kta} options={leaders} onChange={(v) => setTeam('kta', v)} />,
                },
              ]}
            />
          ) : (
            <TeamLeads
              list={[
                { id: 'ma', role: 'Manajer Audit (MA)', name: m.ma || 'Belum dipilih', jabatan: m.ma ? jabatanOf(m.ma) : undefined },
                ...(m.ktaInisiator && m.ktaInisiator !== m.kta
                  ? [{ id: 'ini', role: 'Ketua Tim Audit (KTA)', name: m.ktaInisiator, jabatan: jabatanOf(m.ktaInisiator), tag: 'Inisiator' }]
                  : []),
                ...(m.kta
                  ? [{ id: 'kta', role: 'Ketua Tim Audit (KTA)', name: m.kta, jabatan: jabatanOf(m.kta), tag: m.ktaInisiator === m.kta ? 'Inisiator' : undefined }]
                  : []),
              ]}
            />
          )}
          <TeamRoster
            assigned={inScope.filter((c) => c.auditor).length}
            total={inScope.length}
            empty={`Belum ada ATA.${edit ? ' Tambahkan lewat Register ATA.' : ''}`}
            list={m.atas.map((name) => ({ id: name, name, jabatan: jabatanOf(name) || 'Anggota Tim Audit', controls: controlsOf(name) }))}
            actions={
              edit
                ? (member) => [
                    {
                      id: 'rm',
                      label: 'Remove ATA',
                      danger: true,
                      disabledReason: member.controls ? 'Still assigned to a control. Reassign it first.' : undefined,
                      onAction: () => setDialog({ kind: 'rm', name: member.name }),
                    },
                  ]
                : undefined
            }
          />
        </Section>
        <Section title="Penugasan">
          {inScope.some((c) => c.auditor) && (
            <CoverageMatrix
              rows={inScope.filter((c) => c.auditor).map((c) => ({ group: processName(c.bp), auditor: c.auditor as string }))}
              groupLabel="Business process"
              label="Controls per business process and auditor"
            />
          )}
          <DataTable
            label="Penugasan kontrol"
            rows={inScope}
            rowKey={(c) => c.id}
            searchText={(c) => `${c.id} ${d.controls.find((x) => x.id === c.id)?.name ?? ''} ${processName(c.bp)} ${c.auditor ?? ''}`}
            searchLabel="Search controls"
            noun={['control', 'controls']}
            empty="Belum ada kontrol in scope. Tambahkan di langkah Kontrol."
            selection={edit ? { selected: picked, onChange: setPicked, disabledReason: (c) => (c.kkpa ? 'Already in a KKPA' : undefined) } : undefined}
            bulk={(keys) => (
              <Button size="sm" variant="secondary" icon={<Icon name="users" size={16} />} onPress={() => setAssign(keys.map(String))}>
                Assign auditor
              </Button>
            )}
            columns={[
              { id: 'id', header: 'Kode', nowrap: true, cell: (c) => c.id, sortValue: (c) => c.id },
              { id: 'name', header: 'Nama kontrol', cell: (c) => String(d.controls.find((x) => x.id === c.id)?.name ?? '-') },
              { id: 'bp', header: 'Business process', cell: (c) => processName(c.bp), sortValue: (c) => processName(c.bp) },
              {
                id: 'auditor',
                header: 'Auditor',
                sortValue: (c) => c.auditor ?? '',
                cell: (c) =>
                  c.auditor ? (
                    <span className="inline-flex items-center gap-2">
                      <Avatar name={c.auditor} size="sm" />
                      {c.auditor}
                    </span>
                  ) : (
                    <StatusPill label="Belum ditugaskan" tone="amber" size="sm" />
                  ),
              },
            ]}
          />
        </Section>
      </Parts>
      {assign && (
        <AssignAuditorDialog
          m={m}
          ids={assign}
          team={[m.kta, ...m.atas].filter(Boolean)}
          onClose={(done) => {
            if (done) setPicked([])
            setAssign(null)
          }}
        />
      )}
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
          {dialog.kind === 'add' ? (
            <Select
              label="Nama ATA"
              size="md"
              items={candidates.map((name) => ({ id: name, label: name }))}
              value={dialog.name || null}
              onChange={(k) => setDialog({ ...dialog, name: String(k ?? '') })}
            />
          ) : (
            <p className="m-0">Remove <b>{dialog.name}</b> from the audit team?</p>
          )}
        </Dialog>
      )}
    </>
  )
}
