import { useState } from 'react'
import { store, useData, type Data } from '../../data'
import type { Au } from '../../data/types'
import { Button } from '../../../../components/ui/Button'
import { PickTable } from '../../../../components/ui/DataTable'
import { Dialog } from '../../../../components/ui/Dialog'
import { Callout } from '../../../../components/ui/Panels'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { isActive, listed } from '../../../../lib/records'
import { pushHistory } from '../../../../lib/workflow'

export function updateAu(id: string, action: string, apply: (au: Au) => void) {
  store.update((d) => {
    const au = d.au.find((a) => a.id === id)
    if (au) {
      apply(au)
      pushHistory(d, au, action)
    }
  })
}

export function LookupDialog({ au, kind, onClose }: { au: Au; kind: 'bp' | 'it'; onClose: () => void }) {
  const d = useData()
  const coll = kind === 'bp' ? 'businessProcesses' : 'itAssets'
  const field = kind === 'bp' ? 'bps' : 'assets'
  const noun = kind === 'bp' ? 'Business Process' : 'IT Asset'
  const [picked, setPicked] = useState(au[field])
  const rows = listed<{ id: string; status?: string }>(d, coll).filter((r) => isActive(r) && r.status === 'Approved').map((r) => ({ id: r.id, name: String(r.name ?? '') }))
  return (
    <Dialog
      isOpen
      wide
      title={`Lookup ${noun}`}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            onPress={() => {
              updateAu(au.id, `Scope ${noun}`, (a) => {
                a[field] = picked
              })
              close()
            }}
          >
            Save scope
          </Button>
        </>
      )}
    >
      <Callout>Only approved, active master data is listed.</Callout>
      <PickTable
        label={`Lookup ${noun}`}
        rows={rows}
        picked={picked}
        onChange={setPicked}
        columns={[
          { id: 'id', header: 'Kode', cell: (r) => r.id },
          { id: 'name', header: 'Nama', cell: (r) => String(r.name ?? '') },
        ]}
      />
    </Dialog>
  )
}

export function ActiveDialog({ d, au, to, onClose }: { d: Data; au: Au; to: string; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const reactivate = to === 'Aktif'
  return (
    <Dialog
      isOpen
      title={`${reactivate ? 'Reactivate' : 'Deactivate'} ${au.nomor}`}
      isDismissable={!reason}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            variant={reactivate ? 'primary' : 'danger'}
            isDisabled={!reason.trim()}
            onPress={() => {
              store.update((data) => {
                const rec = data.au.find((a) => a.id === au.id)
                if (rec) {
                  rec.pendingActive = to
                  rec.activeReason = reason.trim()
                  rec.status = 'In Review'
                  rec.step = 0
                  pushHistory(data, rec, `Submit for Approval (${reactivate ? 'Reactivate' : 'Deactivate'})`, reason.trim())
                }
              })
              toast({
                tone: 'ok',
                title: 'Submitted for approval',
                message: `${au.nomor} ${reactivate ? 'reactivates' : 'deactivates'} once the approval chain approves it.`,
              })
              close()
            }}
          >
            {reactivate ? 'Reactivate' : 'Deactivate'}
          </Button>
        </>
      )}
    >
      <Callout>
        The request goes to {d.workflows.au.steps.map((s) => d.roles.find((r) => r.code === s.role)?.name ?? s.role).join(
          ', then ',
        )}; the status changes when it is approved.
      </Callout>
      <TextField label="Justifikasi" isRequired rows={3} value={reason} onChange={setReason} autoFocus />
    </Dialog>
  )
}
