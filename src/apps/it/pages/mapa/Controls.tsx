import { useState } from 'react'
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
import { ReasonDialog } from './Dialogs'
import { generateControls, setControlOutOfScope, updateMapa } from './logic'

type ControlDialog = { out: MapaControl } | { program: MapaControl } | null

export function ControlsStep({ m, edit }: { m: Mapa; edit: boolean }) {
  const d = useData()
  const [dialog, setDialog] = useState<ControlDialog>(null)
  const processName = nameOf(d, 'businessProcesses')
  const master = (id: string) => d.controls.find((c) => c.id === id)
  const owners = [
    ...new Set(d.unitKerja.filter((u) => u.active === 'Aktif').map((u) => String(u.controlOwner ?? '')).filter(Boolean)),
  ]
  const team = [m.kta, ...m.atas].filter(Boolean)
  const assign = (ctl: MapaControl, field: 'owner' | 'auditor', value: string) =>
    updateMapa(
      m.id,
      field === 'owner' ? 'Set control owner' : 'Assign auditor',
      (rec) => {
        rec.controls = rec.controls.map((c) => (c.id === ctl.id ? { ...c, [field]: value } : c))
      },
      `${ctl.id} → ${value}`,
    )
  const generate = () => {
    updateMapa(m.id, 'Generate Kontrol', (rec, data) => {
      rec.controls = generateControls(rec.objects, data.risks, data.controls, data.unitKerja, rec.controls)
    })
    toast({ tone: 'ok', message: 'Controls generated from the risks of the in-scope objects.' })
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
          {
            label: 'With an auditor',
            value: inScope.filter((c) => c.auditor).length,
            foot: `of ${inScope.length} in scope`,
            tone: 'deep',
          },
          { label: 'In a KKPA', value: inScope.filter((c) => c.kkpa).length, foot: `of ${inScope.length} in scope`, tone: 'amber' },
        ]}
      />
      <Section
        title="Ruang Lingkup Kontrol Audit"
        actions={
          edit && (
            <Button variant="secondary" size="sm" icon={<Icon name="refresh" size={16} />} onPress={generate}>
              Generate Kontrol
            </Button>
          )
        }
      >
        <Callout>
          Generated from MD Risiko: the controls of the risks mapped to the in-scope objects. Key control and nature are shown from MD Kontrol for information; the BRD MAPA has neither.{' '}
          <Gap ids="8MAPA-9" />
        </Callout>
        <DataTable
          label="Kontrol"
          rowKey={(c) => c.id}
          rows={m.controls}
          empty="No control yet. Generate them from the objects in scope."
          columns={[
            {
              id: 'c',
              header: 'Kontrol',
              isRowHeader: true,
              cell: (c) => (
                <>
                  <b>{String(master(c.id)?.name ?? c.id)}</b> <MutedText>{c.id} · {processName(c.bp)}</MutedText>
                  <br />
                  <MutedText>
                    Program: {c.programAdj || c.program || 'none in MD Kontrol'}{c.programAdj ? ' (disesuaikan)' : ''}
                  </MutedText>
                </>
              ),
            },
            {
              id: 'k',
              header: 'Key · sifat · risiko',
              cell: (c) => (
                <MutedText>{String(master(c.id)?.key ?? '-')} · {String(master(c.id)?.nature ?? '-')} · {c.level}</MutedText>
              ),
            },
            {
              id: 'o',
              header: 'Pemilik kontrol',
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
              id: 'a',
              header: 'Auditor',
              cell: (c) => (
                <EditSelect
                  edit={edit && c.inScope && !c.kkpa}
                  label={`Auditor ${c.id}`}
                  value={c.auditor}
                  options={team}
                  onChange={(v) => assign(c, 'auditor', v)}
                />
              ),
            },
            {
              id: 'kk',
              header: 'KKPA',
              cell: (c) => (c.kkpa ? (d.kkpa.find((k) => k.id === c.kkpa)?.nomor ?? c.kkpa) : '-'),
            },
            {
              id: 's',
              header: 'Ruang lingkup',
              cell: (c) =>
                c.inScope ? (
                  <StatusPill label="In Scope" tone="blue" size="sm" />
                ) : (
                  <>
                    <StatusPill label="Out of Scope" tone="grey" size="sm" /> <MutedText>{c.outReason}</MutedText>
                  </>
                ),
            },
            {
              id: 'x',
              header: '',
              align: 'end',
              cell: (c) =>
                edit &&
                c.inScope && (
                  <>
                    <Button variant="ghost" size="sm" onPress={() => setDialog({ program: c })}>Program</Button>
                    <Button variant="ghost" size="sm" onPress={() => setDialog({ out: c })}>Out of scope</Button>
                  </>
                ),
            },
          ]}
        />
      </Section>
      {dialog && 'out' in dialog && (
        <ReasonDialog
          title={`Out of scope · ${dialog.out.id}`}
          label="Alasan out of scope"
          action="Set out of scope"
          onClose={() => setDialog(null)}
          onSave={(reason) =>
            updateMapa(
              m.id,
              'Control out of scope',
              (rec) => {
                rec.controls = setControlOutOfScope(rec.controls, dialog.out.id, reason)
              },
              `${dialog.out.id}: ${reason}`,
            )
          }
        />
      )}
      {dialog && 'program' in dialog && (
        <ReasonDialog
          title={`Usulan program audit · ${dialog.program.id}`}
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
