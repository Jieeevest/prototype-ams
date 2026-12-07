import { useState } from 'react'
import { ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { CheckboxField } from '../../../../components/ui/CheckboxField'
import { PickTable } from '../../../../components/ui/DataTable'
import { Dialog } from '../../../../components/ui/Dialog'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { isActive, listed } from '../../../../lib/records'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { Pat, PatObject, PatProject, Regulasi } from '../../data/types'
import { setOutOfScope, today } from '../../lookups'
import { objectsFromRegulations, scheduleErrors, updatePat } from './plan'

const optionsFor = (ids: string[]) => ids.map((id) => ({ id, label: id }))

export function ProjectDialog({ project, onClose }: { project: PatProject; onClose: () => void }) {
  const d = useData()
  const namesOf = (roles: string[]) => d.users.filter((u) => roles.includes(u.role)).map((u) => u.name)
  const [ma, setMa] = useState(project.ma)
  const [ktas, setKtas] = useState(project.ktas)
  const [atas, setAtas] = useState(project.atas)
  const [start, setStart] = useState(project.start)
  const [end, setEnd] = useState(project.end)
  const [travel, setTravel] = useState(String(project.budget.find((b) => b.tipe === 'Biaya Perjalanan Dinas')?.jumlah ?? 0))
  const [activity, setActivity] = useState(String(project.budget.find((b) => b.tipe === 'Biaya Selama Kegiatan')?.jumlah ?? 0))
  const [planningDays, setPlanningDays] = useState(String(project.planningDays))
  const budget = [
    { tipe: 'Biaya Perjalanan Dinas', jumlah: Number(travel) || 0 },
    { tipe: 'Biaya Selama Kegiatan', jumlah: Number(activity) || 0 },
  ]
  const errors = [
    ...scheduleErrors({ start, end, budget }, today()),
    ...(ma ? [] : ['Pick one MA.']),
    ...(ktas.length ? [] : ['Pick at least one KTA.']),
  ]
  const save = () => {
    store.update((data) => {
      const target = data.patProjects.find((p) => p.id === project.id)
      if (target) {
        Object.assign(target, { ma, ktas, atas, start, end, budget, planningDays: Number(planningDays) || 0 })
        pushHistory(data, target, 'Save team, schedule and budget')
      }
    })
    toast({ tone: 'ok', message: `${project.nomor} saved. Submit it to the Kepala Divisi HOA when ready.` })
    onClose()
  }
  return (
    <Dialog
      isOpen
      wide
      title={`Team, schedule and budget · ${project.name}`}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button isDisabled={errors.length > 0} onPress={save}>Save</Button>
        </>
      )}
    >
      <Select
        label="Manajer Audit (MA)"
        size="md"
        items={optionsFor(namesOf(['MA', 'SGA']))}
        value={ma || null}
        onChange={(v) => setMa(String(v ?? ''))}
      />
      <CheckboxField label="Ketua Tim Audit (KTA)" columns={2} value={ktas} onChange={setKtas} items={optionsFor(namesOf(['KTA', 'CKA']))} />
      <CheckboxField label="Anggota Tim Audit (ATA)" columns={2} value={atas} onChange={setAtas} items={optionsFor(namesOf(['ATA', 'MKA']))} />
      <TextField label="Mulai" type="date" size="md" value={start} onChange={setStart} />
      <TextField label="Selesai" type="date" size="md" value={end} onChange={setEnd} />
      <TextField label="Biaya Perjalanan Dinas (Rp)" type="number" size="md" value={travel} onChange={setTravel} />
      <TextField label="Biaya Selama Kegiatan (Rp)" type="number" size="md" value={activity} onChange={setActivity} />
      <TextField label="Waktu perencanaan dan pelaporan (hari)" type="number" size="md" value={planningDays} onChange={setPlanningDays} />
      {errors.map((e) => <Callout key={e} tone="error">{e}</Callout>)}
    </Dialog>
  )
}

export function OutOfScopeDialog({ pat, object, onClose }: { pat: Pat; object: PatObject; onClose: () => void }) {
  const d = useData()
  const [reason, setReason] = useState('')
  const assetsOf = Object.fromEntries(d.businessProcesses.map((bp) => [bp.id, bp.assets ?? []]))
  return (
    <Dialog
      isOpen
      title={`Out of scope · ${object.ref}`}
      isDismissable={!reason}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!reason.trim()}
            onPress={() => {
              updatePat(
                pat.id,
                'Out of scope',
                (p) => {
                  p.objects = setOutOfScope(p.objects, object.id, reason, assetsOf)
                },
                `${object.ref}: ${reason.trim()}`,
              )
              close()
            }}
          >
            Set out of scope
          </Button>
        </>
      )}
    >
      {object.kind === 'bp' && (
        <Callout>The IT assets mapped to this business process in the same sheet go out of scope with it.</Callout>
      )}
      <TextField label="Justifikasi" isRequired rows={3} value={reason} onChange={setReason} autoFocus />
      <ProposalNote>The BRD also asks for a supporting file; the upload is simulated in the prototype.</ProposalNote>
    </Dialog>
  )
}

export function RegulationDialog({ pat, onClose }: { pat: Pat; onClose: () => void }) {
  const d = useData()
  const [picked, setPicked] = useState<string[]>([])
  const regulations = listed<Regulasi>(d, 'regulasi').filter((r) => isActive(r) && r.status === 'Approved')
  return (
    <Dialog
      isOpen
      wide
      title="Lookup Regulation"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!picked.length}
            onPress={() => {
              updatePat(
                pat.id,
                'Generate Audit Plan Scope',
                (p, data) => {
                  p.objects = objectsFromRegulations(p.objects, regulations.filter((r) => picked.includes(r.id)), data.itAssets)
                },
                picked.join(', '),
              )
              close()
            }}
          >
            Generate Audit Plan Scope
          </Button>
        </>
      )}
    >
      <Callout>The business processes and IT assets mapped to each regulation join the IT Assurance sheet.</Callout>
      <PickTable
        label="Regulasi"
        rows={regulations}
        picked={picked}
        onChange={setPicked}
        columns={[
          { id: 'id', header: 'Kode', cell: (r) => r.id },
          { id: 'n', header: 'Nama', cell: (r) => String(r.name ?? '') },
        ]}
      />
    </Dialog>
  )
}
