import { useState } from 'react'
import { roleOf, useData } from '../../lib/store'
import { ACTION_DIALOG, ACTION_PAST, getWorkflowHooks, transition, workflowOf, type WfRecord } from '../../lib/workflow'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Checkbox'
import { Dialog } from '../ui/Dialog'
import { Callout } from '../ui/Panels'
import { TextField } from '../ui/TextField'
import { toast } from '../ui/Toast'

export type Decision = 'approve' | 'reject'

export function DecisionDialog({
  coll,
  rec,
  action,
  onClose,
}: {
  coll: string
  rec: WfRecord
  action: Decision
  onClose: () => void
}) {
  const d = useData()
  const [note, setNote] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const flow = workflowOf(d, coll, rec)
  const step = flow && rec.step >= 0 ? flow.wf.steps[rec.step] : undefined
  if (!flow || !step) return null

  const { wf } = flow
  const last = rec.step === wf.steps.length - 1
  const hooks = getWorkflowHooks()
  const dialog = ACTION_DIALOG[action]
  const open = (d.comments ?? []).filter((n) => n.coll === coll && n.rec === rec.id && !n.done).length

  const confirm = () => {
    const text =
      action === 'approve' && checked.length ? `${note.trim() ? `${note.trim()}. ` : ''}Checklist: ${checked.join('; ')}` : note.trim()
    const result = transition(coll, rec.id, action, text)
    toast({
      tone: action === 'reject' ? 'err' : 'ok',
      title: `${ACTION_PAST[action]}: ${rec.nomor || rec.id}`,
      message: `Status: ${result.status}.${result.next ? ` Next: ${result.next}.` : ''}${result.extra ? ` ${result.extra}.` : ''}`,
    })
    onClose()
  }

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title={dialog.title}
      isDismissable={!note}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button variant={dialog.tone} isDisabled={dialog.required && !note.trim()} onPress={confirm}>
            {dialog.button}
          </Button>
        </>
      )}
    >
      {action === 'approve' && (
        <p className="m-0">
          Approving as <b>{step.label ?? 'Approval'}</b>{' '}
          {last ? 'completes the chain.' : `passes it to ${roleOf(d, wf.steps[rec.step + 1].role).name}.`}
        </p>
      )}
      {action === 'approve' && open > 0 && <Callout tone="warn">Masih ada {open} catatan reviu terbuka di dokumen ini.</Callout>}
      <TextField label={dialog.label} rows={3} size="md" value={note} onChange={setNote} isRequired={dialog.required} autoFocus />
      {action === 'approve' && hooks.reviewChecks && (
        <div className="flex flex-col gap-1 mt-2">
          <p className="m-0">{hooks.reviewChecks.intro}</p>
          {hooks.reviewChecks.items.map((item) => (
            <Checkbox
              key={item}
              isSelected={checked.includes(item)}
              onChange={(on) => setChecked((list) => (on ? [...list, item] : list.filter((x) => x !== item)))}
            >
              {item}
            </Checkbox>
          ))}
        </div>
      )}
    </Dialog>
  )
}
