import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AU_TYPES, PLAN_YEAR } from '../../au'
import { store, useData } from '../../data'
import type { Au } from '../../data/types'
import { Button } from '../../../../components/ui/Button'
import { Dialog } from '../../../../components/ui/Dialog'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { pushHistory } from '../../../../lib/workflow'

export function CreateDialog({ onClose }: { onClose: () => void }) {
  const d = useData()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [type, setType] = useState(AU_TYPES[0])
  const create = () => {
    const kind = type === AU_TYPES[0] ? 'IT' : 'NIT'
    const seq = d.au.filter((a) => a.id.startsWith(`AU-${kind}-${PLAN_YEAR}-`)).length + 1
    const id = `AU-${kind}-${PLAN_YEAR}-${String(seq).padStart(3, '0')}`
    store.update((data) => {
      const au: Au = {
        id,
        nomor: `AU/${kind}/${PLAN_YEAR}/${String(seq).padStart(3, '0')}`,
        name: name.trim(),
        desc: '',
        type,
        year: PLAN_YEAR,
        status: 'New',
        step: -1,
        active: 'Aktif',
        bps: [],
        assets: [],
        bank: {},
        concerns: [],
        external: [],
        internal: [],
        naf: [],
        changes: [],
        history: [],
      }
      pushHistory(data, au, 'Create')
      data.au.push(au)
    })
    toast({
      tone: 'ok',
      title: 'Audit Universe created',
      message: `${id} is New. Describe it, set its scope and parameters, then Submit for Approval.`,
    })
    onClose()
    navigate(`/it/au/${id}`)
  }
  return (
    <Dialog
      isOpen
      title="Create New Audit Universe"
      isDismissable={!name}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button isDisabled={!name.trim()} onPress={create}>Create</Button>
        </>
      )}
    >
      <TextField label="Nama Audit Universe" isRequired size="md" value={name} onChange={setName} autoFocus />
      <Select
        label="Tipe Audit Universe"
        size="md"
        items={AU_TYPES.map((t) => ({ id: t, label: t }))}
        value={type}
        onChange={(v) => setType(String(v ?? AU_TYPES[0]))}
      />
      <Callout>
        The number is given by the system. Scope, scores and MARCI apply to type Information Technology only.
      </Callout>
    </Dialog>
  )
}
