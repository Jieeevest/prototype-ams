import { useState } from 'react'
import { store, useData, type Data } from '../../data'
import type { Kke } from '../../data/types'
import { fail } from '../../fieldwork'
import { syncWorkingPapers } from '../../kke'
import { Button, type ButtonVariant } from '../../../../components/ui/Button'
import { Dialog } from '../../../../components/ui/Dialog'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { pushHistory } from '../../../../lib/workflow'
import { cancelBlocker, cancelReset, createKkpt, picOf } from './calc'

export function DialogFooter({
  onClose,
  label,
  tone = 'primary',
  isDisabled,
  run,
}: {
  onClose: () => void
  label: string
  tone?: ButtonVariant
  isDisabled?: boolean
  run: () => void
}) {
  return (
    <>
      <Button variant="secondary" onPress={onClose}>Cancel</Button>
      <Button variant={tone} isDisabled={isDisabled} onPress={run}>{label}</Button>
    </>
  )
}

export function AddAttributeDialog({ kke, onClose }: { kke: Kke; onClose: () => void }) {
  const [desc, setDesc] = useState('')
  const add = () => {
    if (!desc.trim()) return fail('Atribut Kontrol Description is required.')
    store.update((d) => {
      const target = d.kke.find((x) => x.id === kke.id)!
      const attrs = target.extraAttrs ?? []
      target.extraAttrs = [...attrs, { id: `${target.id}-X${attrs.length + 1}`, desc: desc.trim() }]
    })
    onClose()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Add Attribute Control"
      footer={(close) => <DialogFooter onClose={close} label="Add" run={add} />}
    >
      <TextField label="Atribut Kontrol Description" isRequired rows={3} value={desc} onChange={setDesc} autoFocus />
    </Dialog>
  )
}

export function RegisterLocationDialog({
  d,
  kke,
  options,
  plan,
  onClose,
}: {
  d: Data
  kke: Kke
  options: string[]
  plan: number
  onClose: () => void
}) {
  const [divisi, setDivisi] = useState('')
  const [pic, setPic] = useState('')
  const [sampel, setSampel] = useState('1')
  const total = (kke.lokasi ?? []).reduce((acc, l) => acc + (+l.sampel || 0), 0) + (+sampel || 0)
  const register = () => {
    if (!divisi) return fail('Divisi/Wilayah is required.')
    if ((kke.lokasi ?? []).some((l) => l.divisi === divisi)) return fail(`${divisi} is already registered.`)
    store.update((data) => {
      const target = data.kke.find((x) => x.id === kke.id)!
      target.lokasi = [...target.lokasi ?? [], { divisi, pic, sampel: +sampel || 0 }]
      pushHistory(data, target, 'Register Divisi/Wilayah Pengambilan Sampel', `${divisi}: ${+sampel || 0} sampel`)
    })
    if (total < plan) toast({ tone: 'info', message: `Registered. Locations hold ${total} of the ${plan} planned samples.` })
    onClose()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Register Divisi/Wilayah Pengambilan Sampel"
      footer={(close) => <DialogFooter onClose={close} label="Register" run={register} />}
    >
      <Select
        label="Divisi/Wilayah"
        isRequired
        size="md"
        description="Unit terpetakan ke control owner (MD Unit Kerja) dan pemilik aplikasi."
        items={options.map((o) => ({ id: o, label: o }))}
        value={divisi || null}
        onChange={(key) => {
          const next = key == null ? '' : String(key)
          setDivisi(next)
          if (!pic) setPic(picOf(d, kke, next))
        }}
      />
      <TextField label="Nama PIC Divisi/Wilayah" size="md" value={pic} onChange={setPic} />
      <TextField label="Jumlah Sampel" type="number" size="md" value={sampel} onChange={setSampel} />
      {total < plan && (
        <Callout tone="warn">Total sampel per lokasi {total} masih di bawah rencana jumlah sampel ToE ({plan}).</Callout>
      )}
    </Dialog>
  )
}

export function CancelDialog({ kke, onClose }: { kke: Kke; onClose: () => void }) {
  const [justification, setJustification] = useState('')
  const label = kke.kind.toUpperCase()
  const d = useData()
  const blocker = cancelBlocker(d.kke, kke)
  const kkpts = d.kkpt.filter((k) => k.kke === kke.id && k.status !== 'Canceled')
  const cancel = () => {
    if (!justification.trim()) return fail('Justifikasi is required.')
    if (blocker) return fail(blocker)
    store.update((data) => {
      const target = data.kke.find((x) => x.id === kke.id)!
      const reset = cancelReset(data.kke, target)
      pushHistory(data, target, `Cancel ${target.kind}`, justification.trim())
      target.status = 'Canceled'
      target.step = -1
      const kkpa = data.kkpa.find((k) => k.id === target.kkpa)
      if (kkpa) kkpa.ctlStatus[target.ctl] = reset.ctlStatus
      const tod = reset.resetTod ? data.kke.find((x) => x.id === reset.resetTod) : undefined
      if (tod) tod.toeGenerated = 'Tidak'
      if (kkpa && target.kind === 'ToD') syncWorkingPapers(data, kkpa)
    })
    toast({ tone: 'info', message: `${kke.id} canceled.${kke.kind === 'ToD' ? ' A fresh ToD subform replaces it in the working paper.' : ''}` })
    onClose()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={`Cancel ${label} ${kke.id}`}
      footer={(close) => <DialogFooter onClose={close} label={`Cancel ${label}`} tone="danger" run={cancel} />}
    >
      {blocker && <Callout tone="error">{blocker}</Callout>}
      {kkpts.length > 0 && (
        <Callout tone="warn">
          Matriks Defisiensi {kkpts.map((k) => k.id).join(', ')} came from this {label}; check whether it must be canceled too.
        </Callout>
      )}
      <TextField
        label={`Justifikasi Pembatalan ${label}`}
        isRequired
        rows={3}
        value={justification}
        onChange={setJustification}
        autoFocus
      />
      <Callout>
        The status becomes Canceled.{kke.kind === 'ToE'
          ? ' The control returns to ToD Approved, so a new ToE can be generated.'
          : ''}
      </Callout>
    </Dialog>
  )
}

export function CreateKkptDialog({
  d,
  kke,
  onClose,
  onDone,
}: {
  d: Data
  kke: Kke
  onClose: () => void
  onDone: (id: string) => void
}) {
  const [name, setName] = useState('')
  const [tipeTemuan, setTipeTemuan] = useState('Non-Fraud')
  const [kategori, setKategori] = useState('')
  const [kondisi, setKondisi] = useState(String(kke.catatan ?? ''))
  const items = (list: Array<string | [string, string]>) =>
    list.map((o) => Array.isArray(o) ? { id: o[0], label: o[1] } : { id: o, label: o })
  const create = () => {
    if (!name.trim() || !kategori) return fail('Judul Matriks Defisiensi and Kategori Temuan are required.')
    let id = ''
    store.update((data) => {
      id = createKkpt(data, kke.id, { name: name.trim(), tipeTemuan, kategori, kondisi })
    })
    toast({ tone: 'ok', message: `Matriks Defisiensi ${id} created.` })
    onClose()
    onDone(id)
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={`Create Matriks Defisiensi dari ${kke.id}`}
      footer={(close) => <DialogFooter onClose={close} label="Create Matriks Defisiensi" run={create} />}
    >
      <TextField label="Judul Matriks Defisiensi" isRequired size="md" value={name} onChange={setName} autoFocus />
      <Select
        label="Tipe Temuan"
        size="md"
        items={items(d.lov.tipeTemuan)}
        value={tipeTemuan || null}
        onChange={(key) => setTipeTemuan(key == null ? '' : String(key))}
      />
      <Select
        label="Kategori Temuan"
        isRequired
        size="md"
        items={items(d.lov.kategoriTemuan)}
        value={kategori || null}
        onChange={(key) => setKategori(key == null ? '' : String(key))}
      />
      <TextField label="Kondisi" rows={3} value={kondisi} onChange={setKondisi} />
    </Dialog>
  )
}
