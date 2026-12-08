import { useState } from 'react'
import type { Key } from 'react-aria-components'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { EditSelect } from '../../../../components/ui/Editable'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, KpiStrip, Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { nameOf } from '../../../../lib/records'
import { useData } from '../../data'
import type { Mapa, MapaControl } from '../../data/types'
import { OutOfScopeDialog, ReasonDialog } from './Dialogs'
import { generateControls, updateMapa } from './logic'

type ControlDialog = { out: string[] } | { program: MapaControl } | null

export function ControlsStep({ m, edit }: { m: Mapa; edit: boolean }) {
  const d = useData()
  const [dialog, setDialog] = useState<ControlDialog>(null)
  const [picked, setPicked] = useState<Key[]>([])
  const processName = nameOf(d, 'businessProcesses')
  const master = (id: string) => d.controls.find((c) => c.id === id)
  const owners = [
    ...new Set(d.unitKerja.filter((u) => u.active === 'Aktif').map((u) => String(u.controlOwner ?? '')).filter(Boolean)),
  ]
  const assign = (ctl: MapaControl, field: 'owner', value: string) =>
    updateMapa(
      m.id,
      'Set control owner',
      (rec) => {
        rec.controls = rec.controls.map((c) => (c.id === ctl.id ? { ...c, [field]: value } : c))
      },
      `${ctl.id} → ${value}`,
    )
  const listed = new Set(m.controls.map((c) => c.id))
  const fresh = generateControls(m.objects, d.risks, d.controls, d.unitKerja, m.controls).filter((c) => !listed.has(c.id))
  const pull = () => {
    updateMapa(m.id, 'Pull new controls', (rec, data) => {
      rec.controls = generateControls(rec.objects, data.risks, data.controls, data.unitKerja, rec.controls)
    }, fresh.map((c) => c.id).join(', '))
    toast({ tone: 'ok', message: `${fresh.length} control${fresh.length === 1 ? '' : 's'} pulled from MD Risiko.` })
  }
  const inScope = m.controls.filter((c) => c.inScope)
  return (
    <>
      <KpiStrip
        label="Ruang lingkup kontrol"
        items={[
          { label: 'Kontrol', value: m.controls.length },
          {
            label: 'In scope',
            value: inScope.length,
            foot: m.controls.length - inScope.length ? `${m.controls.length - inScope.length} out of scope` : undefined,
            tone: 'green',
          },
          { label: 'In a KKPA', value: inScope.filter((c) => c.kkpa).length, foot: `of ${inScope.length} in scope`, tone: 'amber' },
        ]}
      />
      <Section
        title="Ruang Lingkup Kontrol Audit"
        actions={
          <Gap
            ids="8MAPA-9"
            note="Design decision: controls are pulled automatically from MD Risiko when an object enters the scope, in place of the Generate Kontrol button. New MD controls are pulled with Pull new controls."
          />
        }
      >
        <Callout>
          Pulled from MD Risiko: the controls of the risks mapped to the in-scope objects. Key control and nature are shown from MD Kontrol for information; the BRD MAPA has neither.{' '}
          <Gap ids="8MAPA-9" />
        </Callout>
        {fresh.length > 0 && (
          <Callout tone="info">
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span>{fresh.length} kontrol baru di MD Risiko untuk objek dalam lingkup belum ada di MAPA.</span>
              {edit && (
                <Button variant="secondary" size="sm" icon={<Icon name="refresh" size={16} />} onPress={pull}>
                  Pull new controls
                </Button>
              )}
            </span>
          </Callout>
        )}
        <DataTable
          label="Kontrol"
          rowKey={(c) => c.id}
          rows={m.controls}
          empty="Belum ada kontrol. Kontrol ditarik otomatis saat objek audit ditambahkan di langkah Objek Audit."
          searchText={(c) =>
            `${c.id} ${master(c.id)?.name ?? ''} ${processName(c.bp)} ${c.owner ?? ''} ${c.auditor ?? ''} ${c.programAdj || c.program || ''}`
          }
          searchLabel="Search control, process or owner"
          pageSize={25}
          noun={['control', 'controls']}
          selection={
            edit
              ? { selected: picked, onChange: setPicked, disabledReason: (c) => (c.inScope ? undefined : 'Already out of scope') }
              : undefined
          }
          bulk={(keys) => (
            <>
              <Button size="sm" variant="secondary" onPress={() => setDialog({ out: keys.map(String) })}>
                Set Out of Scope
              </Button>
            </>
          )}
          rowActions={
            edit
              ? (c) => [
                  {
                    id: 'program',
                    label: 'Adjust program',
                    disabledReason: c.inScope ? undefined : 'Out of scope',
                    onAction: () => setDialog({ program: c }),
                  },
                  {
                    id: 'out',
                    label: 'Set Out of Scope',
                    danger: true,
                    disabledReason: !c.inScope ? 'Already out of scope' : c.kkpa ? 'Already in a KKPA' : undefined,
                    onAction: () => setDialog({ out: [c.id] }),
                  },
                ]
              : undefined
          }
          columns={[
            {
              id: 'c',
              header: 'Kontrol',
              isRowHeader: true,
              sortValue: (c) => String(master(c.id)?.name ?? c.id),
              cell: (c) => (
                <>
                  <b>{String(master(c.id)?.name ?? c.id)}</b> <MutedText>{c.id}, {processName(c.bp)}</MutedText>
                  <br />
                  <MutedText>
                    Program: {c.programAdj || c.program || 'none in MD Kontrol'}{c.programAdj ? ' (disesuaikan)' : ''}
                  </MutedText>
                </>
              ),
            },
            {
              id: 'k',
              header: 'Key, sifat, risiko',
              sortValue: (c) => `${String(master(c.id)?.key ?? '')} ${String(master(c.id)?.nature ?? '')} ${c.level}`,
              cell: (c) => (
                <MutedText>{String(master(c.id)?.key ?? '-')}, {String(master(c.id)?.nature ?? '-')}, {c.level}</MutedText>
              ),
            },
            {
              id: 'o',
              header: 'Pemilik kontrol',
              sortValue: (c) => c.owner ?? '',
              cell: (c) => (
                <EditSelect
                  edit={edit && c.inScope}
                  label={`Pemilik ${c.id}`}
                  value={c.owner}
                  options={owners}
                  onChange={(v) => assign(c, 'owner', v)}
                />
              ),
            },
            {
              id: 'kk',
              header: 'KKPA',
              sortValue: (c) => (c.kkpa ? (d.kkpa.find((k) => k.id === c.kkpa)?.nomor ?? c.kkpa) : ''),
              cell: (c) => (c.kkpa ? (d.kkpa.find((k) => k.id === c.kkpa)?.nomor ?? c.kkpa) : '-'),
            },
            {
              id: 's',
              header: 'Ruang lingkup',
              sortValue: (c) => (c.inScope ? 'In Scope' : 'Out of Scope'),
              cell: (c) =>
                c.inScope ? (
                  <StatusPill label="In Scope" tone="blue" size="sm" />
                ) : (
                  <>
                    <StatusPill label="Out of Scope" tone="grey" size="sm" /> <MutedText>{c.outReason}</MutedText>
                  </>
                ),
            },
          ]}
        />
      </Section>
      {dialog && 'out' in dialog && (
        <OutOfScopeDialog
          m={m}
          ids={dialog.out}
          onClose={(done) => {
            if (done) setPicked([])
            setDialog(null)
          }}
        />
      )}
      {dialog && 'program' in dialog && (
        <ReasonDialog
          title={`Usulan program audit: ${dialog.program.id}`}
          label="Usulan program audit"
          action="Save"
          initial={dialog.program.programAdj ?? dialog.program.program}
          onClose={() => setDialog(null)}
          onSave={(program) =>
            updateMapa(
              m.id,
              'Adjust program',
              (rec) => {
                rec.controls = rec.controls.map((c) => (c.id === dialog.program.id ? { ...c, programAdj: program } : c))
              },
              dialog.program.id,
            )
          }
        />
      )}
    </>
  )
}
