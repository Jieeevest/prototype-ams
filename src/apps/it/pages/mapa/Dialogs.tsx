import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable, PickTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { isActive, listed, nameOf } from '../../../../lib/records'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { BusinessProcess, Kkpa, Mapa } from '../../data/types'
import { addObject, assetsByProcess, generateControls, newKke, pickKkpaGroup, setControlOutOfScope, updateMapa } from './logic'

export function ReasonDialog({
  title,
  label,
  action,
  initial = '',
  onSave,
  onClose,
}: {
  title: string
  label: string
  action: string
  initial?: string
  onSave: (text: string) => string | undefined
  onClose: () => void
}) {
  const [text, setText] = useState(initial)
  return (
    <Dialog
      isOpen
      title={title}
      isDismissable={text === initial}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!text.trim()}
            onPress={() => {
              const error = onSave(text.trim())
              if (error) return toast({ tone: 'err', message: error })
              close()
            }}
          >
            {action}
          </Button>
        </>
      )}
    >
      <TextField label={label} isRequired rows={3} value={text} onChange={setText} autoFocus />
    </Dialog>
  )
}

export function AddObjectDialog({ m, onClose }: { m: Mapa; onClose: () => void }) {
  const d = useData()
  const [kind, setKind] = useState('bp')
  const [process, setProcess] = useState('')
  const [asset, setAsset] = useState('')
  const processes = listed<BusinessProcess>(d, 'businessProcesses').filter((p) => isActive(p) && p.status === 'Approved')
  const assetsOf = assetsByProcess(d)
  const assetName = nameOf(d, 'itAssets')
  const add = () => {
    const error = updateMapa(
      m.id,
      'Add object',
      (rec, data) => {
        rec.objects = addObject(
          rec.objects,
          kind,
          kind === 'bp' ? process : asset,
          process,
          assetsByProcess(data),
          data.mapa.filter((x) => x.id !== rec.id && x.year === rec.year),
        )
        rec.controls = generateControls(rec.objects, data.risks, data.controls, data.unitKerja, rec.controls)
      },
      kind === 'bp' ? process : `${asset} via ${process}`,
    )
    if (error) return toast({ tone: 'err', message: error })
    toast({ tone: 'ok', message: 'Object added and its controls pulled from MD Risiko.' })
    onClose()
  }
  return (
    <Dialog
      isOpen
      title="Add object"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button isDisabled={!process || (kind === 'it' && !asset)} onPress={add}>Add</Button>
        </>
      )}
    >
      <Select
        label="Ruang lingkup yang ingin ditambahkan"
        size="md"
        items={[{ id: 'bp', label: 'Business Process' }, { id: 'it', label: 'IT Asset' }]}
        value={kind}
        onChange={(k) => setKind(k == null ? 'bp' : String(k))}
      />
      <Select
        label="Business Process"
        size="md"
        items={processes.map((p) => ({ id: p.id, label: `${String(p.name)} (${p.id})` }))}
        value={process || null}
        onChange={(k) => {
          setProcess(String(k ?? ''))
          setAsset('')
        }}
      />
      {kind === 'it' && (
        <Select
          label="IT Asset"
          size="md"
          items={(assetsOf[process] ?? []).map((id) => ({ id, label: `${assetName(id)} (${id})` }))}
          value={asset || null}
          onChange={(k) => setAsset(String(k ?? ''))}
        />
      )}
    </Dialog>
  )
}

export function BudgetDialog({ m, onClose }: { m: Mapa; onClose: () => void }) {
  const amount = (tipe: string) => String(m.budget.find((b) => b.tipe === tipe)?.jumlah ?? 0)
  const [travel, setTravel] = useState(amount('Biaya Perjalanan Dinas'))
  const [activity, setActivity] = useState(amount('Biaya Selama Kegiatan'))
  const lines = [
    { tipe: 'Biaya Perjalanan Dinas', jumlah: Number(travel) || 0 },
    { tipe: 'Biaya Selama Kegiatan', jumlah: Number(activity) || 0 },
  ]
  const negative = lines.some((l) => l.jumlah < 0)
  return (
    <Dialog
      isOpen
      title="Rencana anggaran"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={negative}
            onPress={() => {
              updateMapa(
                m.id,
                'Set budget',
                (rec) => {
                  rec.budget = lines
                },
                lines.map((l) => `${l.tipe} ${l.jumlah}`).join(', '),
              )
              close()
            }}
          >
            Save
          </Button>
        </>
      )}
    >
      <TextField label="Biaya Perjalanan Dinas (Rp)" type="number" size="md" value={travel} onChange={setTravel} />
      <TextField label="Biaya Selama Kegiatan (Rp)" type="number" size="md" value={activity} onChange={setActivity} />
      {negative && <Callout tone="error">A budget line is negative.</Callout>}
    </Dialog>
  )
}

export function CreateKkpaDialog({ m, onClose }: { m: Mapa; onClose: () => void }) {
  const d = useData()
  const [picked, setPicked] = useState<string[]>([])
  const processName = nameOf(d, 'businessProcesses')
  const controlName = (id: string) => String(d.controls.find((c) => c.id === id)?.name ?? id)
  const open = m.controls.filter((c) => c.inScope && !c.kkpa)
  let problem = ''
  try {
    if (picked.length) pickKkpaGroup(m.controls, picked)
  } catch (e) {
    problem = e instanceof Error ? e.message : String(e)
  }
  const create = () => {
    const group = pickKkpaGroup(m.controls, picked)
    store.update((data) => {
      const mapa = data.mapa.find((x) => x.id === m.id)
      if (!mapa) return
      const seq = String(data.kkpa.filter((k) => k.nomor.includes(`/${mapa.year}/`)).length + 1).padStart(3, '0')
      const kkes = mapa.controls
        .filter((c) => picked.includes(c.id))
        .map((c) => newKke(data.controls.find((x) => x.id === c.id) ?? { id: c.id, attr: '' }, c.level))
      const kkpa: Kkpa = {
        id: `KKPA-IT-${mapa.year}-${seq}`,
        nomor: `KKPA/IT/${mapa.year}/${seq}`,
        name: processName(group.bp),
        mapa: mapa.id,
        bp: group.bp,
        auditor: group.auditor,
        kta: mapa.kta,
        byKta: group.auditor === mapa.kta,
        controls: [...picked],
        kkes,
        status: 'New',
        step: -1,
        history: [],
      }
      pushHistory(data, kkpa, 'Create KKPA', `Dari ${mapa.nomor}`)
      data.kkpa.push(kkpa)
      mapa.controls = mapa.controls.map((c) => (picked.includes(c.id) ? { ...c, kkpa: kkpa.id } : c))
      pushHistory(data, mapa, 'Create KKPA', `${kkpa.nomor}: ${picked.join(', ')}`)
    })
    toast({ tone: 'ok', message: `KKPA created for ${processName(group.bp)}, tested by ${group.auditor}.` })
    onClose()
  }
  return (
    <Dialog
      isOpen
      wide
      title="Create KKPA"
      onOpenChange={(isOpen) => !isOpen && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button isDisabled={!picked.length || !!problem} onPress={create}>Create KKPA</Button>
        </>
      )}
    >
      <PickTable
        label="Kontrol"
        rows={open}
        picked={picked}
        onChange={setPicked}
        columns={[
          {
            id: 'c',
            header: 'Kontrol',
            cell: (c) => (
              <>
                <b>{controlName(c.id)}</b> <MutedText>{c.id}</MutedText>
              </>
            ),
          },
          { id: 'b', header: 'Business process', cell: (c) => processName(c.bp) },
          { id: 'a', header: 'Auditor', cell: (c) => c.auditor ?? <MutedText>not assigned</MutedText> },
        ]}
      />
      {problem && <Callout tone="error">{problem}</Callout>}
    </Dialog>
  )
}

function ControlList({ m, ids }: { m: Mapa; ids: string[] }) {
  const d = useData()
  return (
    <DataTable
      label="Selected controls"
      rowKey={(id) => id}
      rows={ids}
      pageSize={10}
      noun={['control', 'controls']}
      columns={[
        { id: 'id', header: 'Kode', nowrap: true, isRowHeader: true, cell: (id) => id },
        { id: 'n', header: 'Kontrol', cell: (id) => String(d.controls.find((c) => c.id === id)?.name ?? id) },
        { id: 'a', header: 'Auditor', cell: (id) => m.controls.find((c) => c.id === id)?.auditor ?? <MutedText>not assigned</MutedText> },
      ]}
    />
  )
}

function lockedBy(m: Mapa, ids: string[]) {
  const locked = ids.filter((id) => !m.controls.find((c) => c.id === id)?.inScope || m.controls.find((c) => c.id === id)?.kkpa)
  return { locked, usable: ids.filter((id) => !locked.includes(id)) }
}

export function AssignAuditorDialog({
  m,
  ids,
  team,
  onClose,
}: {
  m: Mapa
  ids: string[]
  team: string[]
  onClose: (done?: boolean) => void
}) {
  const [auditor, setAuditor] = useState('')
  const { locked, usable } = lockedBy(m, ids)
  const assign = () => {
    const error = updateMapa(
      m.id,
      'Assign auditor',
      (rec) => {
        rec.controls = rec.controls.map((c) => (usable.includes(c.id) ? { ...c, auditor } : c))
      },
      `${usable.join(', ')} → ${auditor}`,
    )
    if (error) return toast({ tone: 'err', message: error })
    toast({ tone: 'ok', message: `${usable.length} control${usable.length === 1 ? '' : 's'} assigned to ${auditor}.` })
    onClose(true)
  }
  return (
    <Dialog
      isOpen
      wide
      title="Assign auditor"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button isDisabled={!auditor || !usable.length} onPress={assign}>
            Assign {usable.length} control{usable.length === 1 ? '' : 's'}
          </Button>
        </>
      )}
    >
      {locked.length > 0 && (
        <Callout tone="warn">Skipped, out of scope or already in a KKPA: {locked.join(', ')}.</Callout>
      )}
      <ControlList m={m} ids={usable} />
      <Select
        label="Auditor"
        size="md"
        isRequired
        items={team.map((name) => ({ id: name, label: name }))}
        value={auditor || null}
        onChange={(k) => setAuditor(String(k ?? ''))}
      />
    </Dialog>
  )
}

export function OutOfScopeDialog({ m, ids, onClose }: { m: Mapa; ids: string[]; onClose: (done?: boolean) => void }) {
  const [reason, setReason] = useState('')
  const { locked, usable } = lockedBy(m, ids)
  const save = () => {
    const error = updateMapa(
      m.id,
      'Control out of scope',
      (rec) => {
        for (const id of usable) rec.controls = setControlOutOfScope(rec.controls, id, reason)
      },
      `${usable.join(', ')}: ${reason.trim()}`,
    )
    if (error) return toast({ tone: 'err', message: error })
    toast({ tone: 'ok', message: `${usable.length} control${usable.length === 1 ? '' : 's'} set out of scope.` })
    onClose(true)
  }
  return (
    <Dialog
      isOpen
      wide
      title="Set Out of Scope"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button variant="danger" isDisabled={!reason.trim() || !usable.length} onPress={save}>
            Set {usable.length} control{usable.length === 1 ? '' : 's'} out of scope
          </Button>
        </>
      )}
    >
      {locked.length > 0 && (
        <Callout tone="warn">Skipped, already out of scope or in a KKPA: {locked.join(', ')}. Cancel the KKPA first.</Callout>
      )}
      <ControlList m={m} ids={usable} />
      <TextField label="Alasan out of scope" isRequired rows={3} value={reason} onChange={setReason} />
    </Dialog>
  )
}
