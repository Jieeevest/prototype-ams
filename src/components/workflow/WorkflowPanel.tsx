import { useState } from 'react'
import { currentRole, currentUser, roleOf, useData } from '../../lib/store'
import {
  ACTION_DIALOG,
  ACTION_PAST,
  canSubmit,
  getWorkflowHooks,
  lockedByOther,
  setEditLock,
  statusDisplay,
  transition,
  wfKey,
  type WfAction,
  type WfRecord,
} from '../../lib/workflow'
import { roleNameEn, stepWordEn } from '../../lib/roles'
import { Gap } from '../review/Annotations'
import { ApprovalPanel, approvalState, type ApprovalFlow } from '../ui/Approval'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Checkbox'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { Callout } from '../ui/Panels'
import { Select } from '../ui/Select'
import { TextField } from '../ui/TextField'
import { toast } from '../ui/Toast'

export interface SubmitCheck {
  errors: string[]
  warnings?: string[]
}

export function WorkflowPanel({
  coll,
  rec,
  title,
  noSubmit,
  checks,
  defaults,
}: {
  coll: string
  rec: WfRecord
  title?: string
  noSubmit?: boolean
  checks?: () => SubmitCheck
  defaults?: Record<string, string>
}) {
  const d = useData()
  const [action, setAction] = useState<WfAction | null>(null)
  const [note, setNote] = useState('')
  const [picks, setPicks] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const [check, setCheck] = useState<SubmitCheck>({ errors: [] })
  const role = currentRole(d)
  const hooks = getWorkflowHooks()
  const c = d.wfCollections.find((x) => x.coll === coll && (!x.kind || x.kind === rec.kind))
  if (!c) return null

  const key = wfKey(c, rec)
  const wf = d.workflows[key]
  const approvers = rec.approvers as Record<string, string> | undefined
  const flow: ApprovalFlow = {
    makerLabel: wf.makerLabel && stepWordEn(wf.makerLabel),
    makers: wf.maker.map((code) => roleNameEn(code, roleOf(d, code).name)),
    makerRoles: wf.maker,
    steps: wf.steps.map((s, i) => {
      const picked = d.users.find((u) => u.id === approvers?.[String(i)])
      const name = roleNameEn(s.role, roleOf(d, s.role).name)
      return { ...s, roleName: picked ? `${name} (${picked.name})` : name }
    }),
  }
  const usersOf = (code: string) => d.users.filter((u) => u.role === code)
  const defaultPick = (i: number) => defaults?.[String(i)] || usersOf(wf.steps[i].role)[0]?.id || ''
  const changed = Object.entries(picks).some(([i, id]) => id !== defaultPick(+i))
  const lock = lockedByOther(rec.editLock, currentUser(d).id) ? rec.editLock : undefined
  const history = (rec.history ?? []).map((h) => ({ ...h, role: roleOf(d, h.role).name }))
  const state = approvalState(flow, { status: rec.status, step: rec.step, history }, role)
  const step = rec.step >= 0 ? wf.steps[rec.step] : undefined
  const last = !!step && rec.step === wf.steps.length - 1

  const start = (next: WfAction) => {
    setNote('')
    setChecked([])
    if (next === 'submit') {
      const result = checks?.() ?? { errors: [] }
      if (result.errors.length) {
        toast({ tone: 'err', title: 'Cannot submit yet', message: result.errors.join('; ') })
        return
      }
      setCheck(result)
      setPicks(Object.fromEntries(wf.steps.map((_, i) => [String(i), defaultPick(i)])))
      setReason('')
    }
    setAction(next)
  }

  const remind = () => {
    if (!step) return
    toast({
      tone: 'info',
      title: 'Reminder sent',
      message: `Email reminder sent to ${roleOf(d, step.role).name} for ${rec.nomor ?? rec.id} (simulated).`,
    })
  }

  const confirm = () => {
    if (!action) return
    const text =
      action === 'approve' && checked.length ? `${note.trim() ? `${note.trim()}. ` : ''}Checklist: ${checked.join('; ')}` : note.trim()
    const result = transition(
      coll,
      rec.id,
      action,
      text,
      action === 'submit' && (changed || defaults) ? { picks, reason: changed ? reason.trim() : '' } : undefined,
    )
    toast({
      tone: action === 'reject' ? 'err' : action === 'reset' ? 'info' : 'ok',
      title: `${ACTION_PAST[action]}: ${rec.nomor ?? rec.id}`,
      message: `Status: ${result.status}.${result.next ? ` Next: ${result.next}.` : ''}${result.extra ? ` ${result.extra}.` : ''}`,
    })
    setAction(null)
  }

  const actions = (
    <>
      {canSubmit(d, key, rec) && !noSubmit && (
        <Button icon={<Icon name="send" size={18} />} onPress={() => start('submit')}>
          Submit for Approval
        </Button>
      )}
      {step?.role === role && !step.auto && (
        <>
          <Button icon={<Icon name="check" size={18} />} onPress={() => start('approve')}>
            {last ? 'Approve, final step' : 'Approve'}
          </Button>
          <Button variant="danger" icon={<Icon name="left" size={18} />} onPress={() => start('reject')}>
            Send back
          </Button>
        </>
      )}
      {step && !step.auto && wf.maker.includes(role) && (
        <Button variant="ghost" icon={<Icon name="bell" size={18} />} onPress={remind}>
          Send reminder
        </Button>
      )}
      {hooks.canReset(role, key, rec) && (
        <Button variant="ghost" onPress={() => start('reset')}>
          Reset
        </Button>
      )}
      {lock && (
        <Callout tone="warn">
          Being edited by <b>{lock.name}</b> since {lock.at}. Fields stay locked for you until that user saves.
          {role === 'ADM' && (
            <>
              {' '}
              <Button variant="ghost" size="sm" onPress={() => setEditLock(rec.id, false)}>
                Release lock
              </Button>
            </>
          )}
        </Callout>
      )}
      {!!hooks.gaps?.[coll]?.length && <Gap ids={hooks.gaps[coll]} />}
    </>
  )

  const dialog = action ? ACTION_DIALOG[action] : null

  return (
    <>
      <ApprovalPanel
        title={`Approval${title ? ` ${title}` : ''}`}
        status={statusDisplay(rec.status).status}
        state={state}
        history={history}
        actions={actions}
      />
      {dialog && (
        <Dialog
          isOpen
          onOpenChange={(isOpen) => !isOpen && setAction(null)}
          title={dialog.title}
          isDismissable={!note}
          footer={(close) => (
            <>
              <Button variant="secondary" onPress={close}>
                Cancel
              </Button>
              <Button
                variant={dialog.tone}
                isDisabled={(dialog.required && !note.trim()) || (action === 'submit' && changed && !reason.trim())}
                onPress={confirm}
              >
                {dialog.button}
              </Button>
            </>
          )}
        >
          {action === 'submit' && (
            <div>
              <p className="mt-0 mx-0 mb-2">The document goes to each step in turn:</p>
              <ol className="m-0 pl-5">
                {wf.steps.map((s, i) => {
                  const people = usersOf(s.role)
                  return (
                    <li key={i}>
                      {s.label ?? 'Approval'}: <b>{roleOf(d, s.role).name}</b>
                      {people.length > 1 && (
                        <Select
                          label={`Approver ${i + 1}`}
                          size="md"
                          items={people.map((u) => ({ id: u.id, label: u.name }))}
                          value={picks[String(i)] ?? null}
                          onChange={(id) => setPicks((p) => ({ ...p, [String(i)]: String(id ?? '') }))}
                        />
                      )}
                    </li>
                  )
                })}
              </ol>
              {changed && (
                <TextField label="Change Approver Reason" isRequired rows={2} size="md" value={reason} onChange={setReason} />
              )}
              {check.warnings?.map((w) => (
                <Callout key={w} tone="warn">
                  {w}
                </Callout>
              ))}
            </div>
          )}
          {action === 'approve' && step && (
            <p className="m-0">
              Approving as <b>{step.label ?? 'Approval'}</b>{' '}
              {last ? 'completes the chain.' : `passes it to ${roleOf(d, wf.steps[rec.step + 1].role).name}.`}
            </p>
          )}
          <TextField
            label={dialog.label}
            rows={3}
            size="md"
            value={note}
            onChange={setNote}
            isRequired={dialog.required}
            autoFocus
          />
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
      )}
    </>
  )
}
