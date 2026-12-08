import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button as AriaButton, Disclosure, DisclosurePanel, Heading } from 'react-aria-components'
import type { HistoryEntry } from '../../lib/types'
import { cx } from '../../lib/cx'
import { formatStamp } from '../../lib/format'
import { stepWordEn } from '../../lib/roles'
import { Dialog } from './Dialog'
import { History } from './History'
import { Icon } from './Icon'
import { Callout, Section } from './Panels'
import { useRailSlot } from './Steps'

export type StepState = 'done' | 'current' | 'todo'

export interface ChainStep {
  label: string
  who: string
  state: StepState
  status: string
  you?: boolean
  by?: { user: string; at: string }
}

export interface ApprovalState {
  steps: ChainStep[]
  yourTurn: boolean
  note?: { tone: 'ok' | 'warn'; text: string }
}

export interface ApprovalFlow {
  makers: string[]
  makerLabel?: string
  makerRoles?: string[]
  steps: Array<{ role: string; roleName: string; label?: string; onApprove?: string }>
}

export function approvalState(
  flow: ApprovalFlow,
  rec: { status: string; step: number; history: HistoryEntry[] },
  role: string,
): ApprovalState {
  const current = rec.step >= 0 ? flow.steps[rec.step] : undefined
  const last = flow.steps[flow.steps.length - 1]
  const allDone =
    rec.status === 'Approved' || rec.status === 'Closed' || (!!last && rec.step === -1 && rec.status === last.onApprove)
  const by = (action: string) => {
    const h = rec.history.find((x) => x.action === action)
    return h && { user: h.user, at: h.at }
  }
  const makerTurn = rec.status === 'New' || rec.status === 'Rejected'
  const submitted = by('Submit for Approval')
  const steps: ChainStep[] = [
    {
      label: flow.makerLabel ?? 'Maker',
      who: flow.makers.join(' or '),
      state: makerTurn ? 'current' : 'done',
      you: makerTurn && !!flow.makerRoles?.includes(role),
      status: makerTurn
        ? rec.status === 'Rejected'
          ? 'Sent back, fix and resubmit'
          : 'Not submitted yet'
        : submitted
          ? ''
          : 'Done',
      by: makerTurn ? undefined : submitted,
    },
    ...flow.steps.map((s, i): ChainStep => {
      const state: StepState = allDone || rec.step > i ? 'done' : rec.step === i ? 'current' : 'todo'
      const approved = state === 'done' ? by(`Approve${s.label ? ` (${s.label})` : ''}`) : undefined
      return {
        label: s.label ? stepWordEn(s.label.split(' ')[0]) : 'Approval',
        who: s.roleName,
        state,
        you: state === 'current' && s.role === role,
        status:
          state === 'done'
            ? approved
              ? ''
              : 'Done'
            : state === 'current'
              ? s.role === role
                ? 'Your decision'
                : 'Waiting for decision'
              : 'Not yet',
        by: approved,
      }
    }),
  ]
  const mine = current && current.role === role ? current : undefined
  return {
    steps,
    yourTurn: !!mine,
    note: mine
      ? { tone: 'ok', text: `Waiting on ${mine.roleName}, your current role. Approve or send back above.` }
      : rec.status === 'Rejected'
        ? { tone: 'warn', text: 'Sent back to the Maker. Fix it, then submit again.' }
        : undefined,
  }
}

const NODE: Record<StepState, string> = {
  done: 'bg-green-600 shadow-[0_0_0_4px_var(--color-green-100)] text-white',
  current:
    'bg-white shadow-[inset_0_0_0_2px_var(--color-brand-600),0_0_0_4px_var(--color-brand-50)] text-brand-600',
  todo: 'bg-transparent outline-1 outline-dashed outline-line-strong -outline-offset-1 text-gray-700',
}

export function ApprovalChain({ steps, label = 'Approval chain' }: { steps: ChainStep[]; label?: string }) {
  return (
    <div className="@container">
      <ol
        aria-label={label}
        className="grid [grid-auto-flow:column] @max-[720px]:[grid-auto-flow:row] [grid-auto-columns:minmax(140px,240px)] @max-[720px]:[grid-auto-columns:auto] @max-[720px]:grid-cols-[minmax(0,1fr)] grid-rows-[repeat(4,auto)] @max-[720px]:grid-rows-none [justify-content:safe_center] @max-[720px]:[justify-content:stretch] m-0 py-4 px-2 @max-[720px]:pt-3 @max-[720px]:px-4 @max-[720px]:pb-1 list-none rounded-xl bg-canvas overflow-x-auto font-sans"
      >
        {steps.map((s, i) => (
          <li
            key={i}
            aria-current={s.state === 'current' ? 'step' : undefined}
            className="relative grid row-[span_4] @max-[720px]:row-auto grid-rows-subgrid @max-[720px]:grid-rows-none @max-[720px]:grid-cols-[36px_minmax(0,1fr)] gap-x-3 gap-y-1 @max-[720px]:gap-y-0.5 justify-items-center @max-[720px]:justify-items-start items-start min-w-0 py-0 px-2 @max-[720px]:pt-0 @max-[720px]:px-0 @max-[720px]:pb-4 text-center @max-[720px]:text-start text-ink"
          >
            <span
              className={cx(
                'relative z-1 grid place-items-center w-9 h-9 mb-2 @max-[720px]:mb-0 @max-[720px]:col-[1] @max-[720px]:row-[1/span_3] rounded-full',
                NODE[s.state],
              )}
            >
              <Icon name={s.state === 'done' ? 'check' : s.state === 'current' ? 'clock' : 'more'} size={16} />
            </span>
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className={cx(
                  'absolute h-0.5 @max-[720px]:h-auto @max-[720px]:w-0.5 top-[17px] @max-[720px]:top-[calc(36px_+_4px)] @max-[720px]:bottom-1 left-[calc(50%_+_18px_+_8px)] @max-[720px]:left-[17px] right-[calc(-50%_+_18px_+_8px)] rounded-[2px]',
                  s.state === 'done'
                    ? 'bg-green-600'
                    : '[background-image:repeating-linear-gradient(90deg,var(--color-line-strong)_0_8px,transparent_8px_12px)] @max-[720px]:[background-image:repeating-linear-gradient(180deg,var(--color-line-strong)_0_8px,transparent_8px_12px)]',
                )}
              />
            )}
            <span
              className={cx(
                '@max-[720px]:col-[2] pt-0 @max-[720px]:pt-0.5 text-14 leading-[20px] font-medium',
                s.state === 'current' ? 'text-brand-700' : 'text-gray-700',
              )}
            >
              {s.label}
            </span>
            <span className="@max-[720px]:col-[2] text-14 leading-[20px] font-medium text-ink">{s.who}</span>
            <span
              className={cx(
                '@max-[720px]:col-[2] text-12 leading-[18px]',
                s.state === 'done' ? 'text-green-800' : s.state === 'current' ? 'text-brand-700' : 'text-gray-700',
              )}
            >
              {s.by ? (
                <>
                  {s.by.user}
                  <br />
                  <time dateTime={s.by.at.replace(' ', 'T')}>{formatStamp(s.by.at)}</time>
                </>
              ) : (
                s.status
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function StepDot({ state }: { state: StepState }) {
  return (
    <span
      aria-hidden
      className={cx(
        'shrink-0 grid place-items-center w-4.5 h-4.5 [box-sizing:border-box] rounded-full border-[1.5px] text-white',
        state === 'done'
          ? 'border-solid border-green-500 bg-green-500'
          : state === 'current'
            ? 'border-solid border-brand-600 bg-white'
            : 'border-dashed border-gray-400 bg-white',
      )}
    >
      {state === 'done' ? (
        <Icon name="check" size={12} />
      ) : state === 'current' ? (
        <i className="w-2 h-2 rounded-full bg-brand-600" />
      ) : null}
    </span>
  )
}

interface PanelProps {
  title?: string
  status: string
  state: ApprovalState
  history: HistoryEntry[]
  actions?: ReactNode
}

const INSET_FOCUS = 'shadow-[inset_0_0_0_2px_var(--color-brand-600)]'

const sideStatus = (s: ChainStep) =>
  s.by ? `${s.by.user}, ${formatStamp(s.by.at)}` : s.state === 'current' ? `Waiting on ${s.who}` : s.who

function SideApproval({ state, history, actions }: PanelProps) {
  const [open, setOpen] = useState(false)
  return (
    <section
      aria-label="Approval"
      className="order-1 flex flex-col gap-3 mt-6 pt-4 px-2 pb-0 border-t border-line font-sans"
    >
      <span className="text-13 leading-[18px] font-medium text-gray-700">Approval</span>
      <ol className="flex flex-col gap-3 m-0 p-0 list-none">
        {state.steps.map((s, i) => (
          <li key={i} className="flex items-start gap-2">
            <StepDot state={s.state} />
            <span className="flex flex-col min-w-0">
              <span className="flex flex-wrap items-center gap-x-2">
                <b className="text-14 leading-[20px] font-semibold text-ink">{s.label}</b>
                {s.you && (
                  <span className="inline-flex items-center h-5 px-1.5 rounded-md bg-brand-600 text-white text-12 leading-[16px] font-semibold">Your turn</span>
                )}
              </span>
              <span className={cx('text-13 leading-[19px]', s.state === 'current' && !s.you ? 'text-brand-600' : 'text-gray-700')}>
                {s.you ? s.who : sideStatus(s)}
              </span>
            </span>
          </li>
        ))}
      </ol>
      {state.note && <p className="m-0 text-13 leading-[19px] text-ink">{state.note.text}</p>}
      {actions && <div className="flex flex-col gap-2">{actions}</div>}
      {history.length > 0 && (
        <AriaButton
          onPress={() => setOpen(true)}
          className={({ isHovered, isFocusVisible }) =>
            cx(
              'self-start p-0 border-0 rounded-sm bg-transparent text-brand-600 font-sans text-13 leading-[18px] font-medium cursor-pointer outline-none',
              isHovered && 'underline',
              isFocusVisible && INSET_FOCUS,
            )
          }
        >
          View history ({history.length})
        </AriaButton>
      )}
      <Dialog isOpen={open} onOpenChange={setOpen} title="Approval history">
        <History events={history} />
      </Dialog>
    </section>
  )
}

function ApprovalSection({ title = 'Approval', status, state, history, actions }: PanelProps) {
  return (
    <Section title={title}>
      {actions && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
      <ApprovalChain steps={state.steps} />
      {state.note && <Callout tone={state.note.tone}>{state.note.text}</Callout>}
      {history[0] && (
        <Disclosure defaultExpanded={status === 'Rejected'} className="border border-line rounded-lg overflow-hidden">
          {({ isExpanded }) => (
            <>
              <Heading level={3} className="m-0">
                <AriaButton
                  slot="trigger"
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      'flex items-center gap-2 w-full min-h-9 py-0 px-4 border-0 rounded-none cursor-pointer outline-none text-start font-sans text-14 leading-[20px] font-semibold text-ink',
                      isHovered ? 'bg-canvas' : 'bg-transparent',
                      isFocusVisible && INSET_FOCUS,
                    )
                  }
                >
                  <span
                    className={cx(
                      'inline-flex text-gray-700 transition-[transform] duration-200 ease-standard',
                      isExpanded ? 'transform-none' : '[transform:rotate(-90deg)]',
                    )}
                  >
                    <Icon name="chev" size={16} />
                  </span>
                  History
                  <small className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-12 leading-[18px] font-normal text-gray-700">
                    {history.length} {history.length === 1 ? 'entry' : 'entries'}
                  </small>
                </AriaButton>
              </Heading>
              <DisclosurePanel className="max-h-100 overflow-y-auto overscroll-contain pt-4 px-4 pb-1 border-t border-line [scrollbar-width:thin] [scrollbar-color:var(--color-line-strong)_transparent]">
                <History events={history} showRole={false} />
              </DisclosurePanel>
            </>
          )}
        </Disclosure>
      )}
    </Section>
  )
}

export function ApprovalPanel(props: PanelProps) {
  const slot = useRailSlot()
  if (!slot) return <ApprovalSection {...props} />
  return (
    <>
      {createPortal(<SideApproval {...props} />, slot)}
      <div className="hidden max-[900px]:block">
        <ApprovalSection {...props} />
      </div>
    </>
  )
}
