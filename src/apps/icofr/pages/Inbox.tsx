import { useEffect, useRef, useState } from 'react'
import { ToggleButton, ToggleButtonGroup, type ToggleButtonRenderProps } from 'react-aria-components'
import { Button, LinkButton } from '../../../components/ui/Button'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Select } from '../../../components/ui/Select'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { cx } from '../../../lib/cx'
import { formatDate } from '../../../lib/format'
import { names } from '../lookups'
import { currentRole, currentUser, roleOf } from '../../../lib/store'
import { store, useData, type Data } from '../data'
import { docHref, queueCounts, transition, waitingOn, wfKey } from '../../../lib/workflow'
import { DOC_ICONS } from '../workflow'

type Waiting = ReturnType<typeof waitingOn>[number]
type Decision = {
  op: 'approve' | 'reject'
  step: string
  next: string
  role: string
  type: string
  title: string
  no: string
  label: string
  href: string
  at: string
}
type Row = { key: string; x: Waiting; d?: undefined } | { key: string; d: Decision; x?: undefined }
type ChainState = 'done' | 'now' | 'next'

const PAGE = 20
const SORTS = [
  { id: 'new', label: 'Newest first' },
  { id: 'old', label: 'Oldest first' },
  { id: 'type', label: 'By document type' },
]
const DOT: Record<ChainState, string> = {
  done: 'bg-green-600 text-white',
  now: 'bg-brand-100 text-brand-600 shadow-[inset_0_0_0_2px_var(--color-brand-600)]',
  next: 'bg-white text-gray-700 shadow-[inset_0_0_0_1px_var(--color-gray-400)]',
}
const DOT_ICON: Record<ChainState, string> = { done: 'check', now: 'clock', next: 'more' }

// Kept at module level, like the original, so the pick and the decisions survive leaving the page.
let lastPicked: string | null = null
const decided: Record<string, Decision> = {}

const rowKey = (x: Waiting) => `${x.c.coll}:${x.rec.id}`
const docTitle = (x: Waiting) => x.rec.name ?? x.rec.judul ?? `${x.c.label}${x.rec.ctl ? `, ${x.rec.ctl}` : ''}`
const rowType = (r: Row) => (r.d ? r.d.label : r.x.c.label)
const rowAt = (r: Row) => (r.d ? r.d.at : (r.x.rec.history?.[0]?.at ?? ''))
const rowText = (r: Row) =>
  (r.d
    ? [r.d.title, r.d.no, r.d.label]
    : [docTitle(r.x), r.x.rec.nomor ?? r.x.rec.id, r.x.c.label, r.x.rec.history?.[0]?.user ?? '', r.x.step.label ?? '']
  )
    .join(' ')
    .toLowerCase()

function roleTabs(counts: Record<string, number>, role: string) {
  const roles = Object.keys(counts).sort((a, b) => counts[b] - counts[a])
  if (!roles.includes(role)) roles.unshift(role)
  return roles
}

function approvalChain(d: Data, x: Waiting) {
  const wf = d.workflows[wfKey(x.c, x.rec)]
  const history = [...(x.rec.history ?? [])].reverse()
  const submit = history.filter((h) => /^Submit/.test(h.action)).pop()
  const chain: Array<{ st: ChainState; label: string; who: string; note?: string }> = [
    {
      st: 'done',
      label: 'Submitted',
      who: submit ? `${submit.user} (${submit.role}) · ${formatDate(submit.at)}` : roleOf(d, wf.maker[0]).name,
      note: submit?.note || undefined,
    },
  ]
  wf.steps.forEach((step, i) => {
    const st: ChainState = i < x.rec.step ? 'done' : i === x.rec.step ? 'now' : 'next'
    const approved = st === 'done' ? history.filter((h) => h.role === step.role && /^Approve/.test(h.action)).pop() : undefined
    const user = d.users.find((u) => u.role === step.role)
    chain.push({
      st,
      label: step.label ?? 'Approval',
      who: approved
        ? `${approved.user} · approved`
        : `${user ? user.name : roleOf(d, step.role).name}${st === 'now' ? ' · waiting' : ''}`,
      note: approved?.note || undefined,
    })
  })
  return chain
}

function previewFields(d: Data, x: Waiting) {
  const rec = x.rec
  const out: Array<[string, string]> = []
  const mapa = typeof rec.mapa === 'string' ? d.mapa.find((m) => m.id === rec.mapa) : undefined
  const kkpa = typeof rec.kkpa === 'string' ? d.kkpa.find((k) => k.id === rec.kkpa) : undefined
  if (mapa) out.push(['Audit project', mapa.nomor])
  if (kkpa) out.push(['Working paper', kkpa.nomor])
  if (rec.pat) {
    const pat = d.pat.find((p) => p.id === rec.pat)
    if (pat) out.push(['Annual plan', pat.nomor ?? pat.id])
  }
  if (rec.ctl) out.push(['Control', String(rec.ctl)])
  if (rec.periode)
    out.push(['Period', `${rec.tipePengujian ? `${String(rec.tipePengujian)} ` : ''}${String(rec.periode)}`])
  if (rec.ata) out.push(['Auditor', names(d).user(String(rec.ata))])
  if (rec.kategori) out.push(['Category', String(rec.kategori)])
  if (rec.deadline) out.push(['Deadline', formatDate(String(rec.deadline))])
  if (rec.hasil) out.push(['Proposed result', String(rec.hasil)])
  if (rec.tipe) out.push(['Type', String(rec.tipe)])
  const controls = rec.controls
  if (Array.isArray(controls) && controls.length)
    out.push(['Controls', controls.length > 2 ? `${controls.length} in scope` : controls.map(String).join(', ')])
  out.push(['Status', rec.status])
  return out.slice(0, 4)
}

function DocTile({ icon, done }: { icon: string; done?: boolean }) {
  return (
    <span
      className={cx(
        'shrink-0 grid place-items-center w-10 h-10 rounded-xl',
        done ? 'bg-line text-gray-700' : 'bg-brand-100 text-brand-600',
      )}
    >
      <Icon name={icon} size={20} />
    </span>
  )
}

function StepDots({ n, at }: { n: number; at: number }) {
  return (
    <span aria-hidden className="inline-flex gap-0.5 shrink-0">
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          className={cx(
            'w-3 h-1 rounded-full',
            i < at - 1 ? 'bg-green-600' : i === at - 1 ? 'bg-brand-600' : 'bg-line-strong',
          )}
        />
      ))}
    </span>
  )
}

function QueueItem({ row, on, onPick }: { row: Row; on: boolean; onPick: () => void }) {
  const d = useData()
  const className = ({ isHovered, isFocusVisible }: ToggleButtonRenderProps) =>
    cx(
      'relative flex items-start gap-3 w-full py-3 px-4 border-0 border-b border-b-line text-ink font-sans text-start cursor-pointer outline-none',
      on
        ? 'bg-white [background-image:linear-gradient(90deg,var(--color-brand-100)_0%,var(--color-brand-50)_55%,var(--color-white)_100%)]'
        : isHovered
          ? 'bg-canvas'
          : 'bg-white',
      isFocusVisible && 'shadow-focus',
    )

  if (row.d) {
    const ok = row.d.op === 'approve'
    return (
      <ToggleButton isSelected={on} onChange={onPick} className={className}>
        <DocTile icon={DOC_ICONS[row.d.type] ?? 'file'} done />
        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-14 leading-[20px] font-medium text-brand-600">{row.d.label}</span>
            <span className={cx('inline-flex items-center gap-0.5 text-12 font-medium', ok ? 'text-green-600' : 'text-amber-600')}>
              <Icon name={ok ? 'check' : 'left'} size={14} />
              {ok ? 'Approved' : 'Sent back'}
            </span>
          </span>
          <b className="text-14 leading-[20px] font-semibold line-clamp-2 text-gray-700">{row.d.title}</b>
          <small className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap tracking-[.03em]">
            {row.d.no}
          </small>
        </span>
      </ToggleButton>
    )
  }

  const x = row.x
  const wf = d.workflows[wfKey(x.c, x.rec)]
  const next = wf.steps[x.rec.step + 1]
  const last = x.rec.history?.[0]
  const at = x.rec.step + 1
  return (
    <ToggleButton isSelected={on} onChange={onPick} className={className}>
      <DocTile icon={DOC_ICONS[x.c.type] ?? 'file'} />
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-14 leading-[20px] font-medium text-brand-600">{x.c.label}</span>
          <time title={last ? formatDate(last.at) : ''} className="text-12 leading-[18px] text-gray-400 whitespace-nowrap">
            {last ? formatDate(last.at).split(' ').slice(0, 3).join(' ') : ''}
          </time>
        </span>
        <b className="text-14 leading-[20px] font-semibold line-clamp-2">{docTitle(x)}</b>
        <small className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
          <span className="tracking-[.03em]">{x.rec.nomor ?? x.rec.id}</span>
          {last ? ` · from ${last.user}` : ''}
        </small>
        <span className="flex items-center gap-2 mt-1 min-w-0 text-12 leading-[18px] text-gray-700">
          <StepDots n={wf.steps.length} at={at} />
          <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
            Step {at} of {wf.steps.length}: <b className="font-semibold text-brand-600">{x.step.label}</b>
            {next ? `, then ${roleOf(d, next.role).name}` : ', final step'}
          </span>
        </span>
      </span>
    </ToggleButton>
  )
}

function Preview({
  x,
  note,
  setNote,
  meName,
  userName,
  onDecide,
}: {
  x: Waiting
  note: string
  setNote: (note: string) => void
  meName: string
  userName: string
  onDecide: (x: Waiting, op: Decision['op']) => void
}) {
  const d = useData()
  const next = d.workflows[wfKey(x.c, x.rec)].steps[x.rec.step + 1]
  const rec = x.rec
  const text = String(rec.uraian || rec.desc || rec.latar || rec.kondisi || '')
  const chain = approvalChain(d, x)
  return (
    <section aria-label="Document preview" className="min-w-0 p-4 bg-white border border-line rounded-2xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="[flex:240px] min-w-0 flex flex-col gap-1">
          <span className="text-14 leading-[20px] font-medium text-gray-700">
            {x.c.label} · {rec.nomor ?? rec.id}
          </span>
          <h2 className="m-0 text-16 leading-[24px] font-semibold text-ink">{docTitle(x)}</h2>
        </div>
        <LinkButton href={docHref(x.c, rec)} variant="secondary">
          Open document
          <Icon name="arrow" size={16} />
        </LinkButton>
      </div>
      {text && <p className="mt-4 mx-0 mb-0 text-14 leading-[20px] text-ink">{text}</p>}
      <div className="mt-4">
        <FieldGrid plain columns={3} fields={previewFields(d, x).map(([label, value]) => ({ label, value }))} />
      </div>
      <div className="grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] max-[700px]:grid-cols-[minmax(0,_1fr)] mt-5 border-t border-t-line">
        <div className="flex flex-col gap-4 pt-6 pb-0 pr-6 pl-0">
          <h3 className="m-0 text-16 leading-[24px] font-semibold text-ink">Approval chain</h3>
          <ol className="list-none m-0 p-0">
            {chain.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="relative flex flex-col items-center shrink-0 w-6">
                  <span className={cx('grid place-items-center w-6 h-6 rounded-full shrink-0', DOT[s.st])}>
                    <Icon name={DOT_ICON[s.st]} size={16} />
                  </span>
                  {i < chain.length - 1 && (
                    <i className={cx('flex-1 w-0.5 min-h-6', s.st === 'done' ? 'bg-green-600' : 'bg-line-strong')} />
                  )}
                </span>
                <span className="flex flex-col gap-0.5 pb-5 min-w-0">
                  <b className="text-14 leading-[20px] font-medium text-ink">{s.label}</b>
                  <small className="text-gray-700 text-12 leading-[18px]">{s.who}</small>
                  {s.note && (
                    <span className="flex items-start gap-1 mt-1 py-1 px-2 rounded-sm bg-canvas text-12 leading-[18px] text-gray-700">
                      <Icon name="info" size={16} />
                      {s.note}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-col gap-3 pt-6 pb-0 pr-0 pl-6 max-[700px]:pt-6 max-[700px]:px-0 max-[700px]:pb-0 border-l max-[700px]:border-l-0 border-l-line">
          <h3 className="m-0 text-16 leading-[24px] font-semibold text-ink">Your decision as {meName}</h3>
          <TextField
            id="desk-note"
            label="Note to the team (required when sending back)"
            rows={4}
            size="md"
            value={note}
            onChange={setNote}
            placeholder="What did you check, or what must change?"
          />
          <div className="flex flex-col gap-2">
            <Button variant="secondary" icon={<Icon name="left" size={20} />} onPress={() => onDecide(x, 'reject')} className="w-full">
              Send back
            </Button>
            <Button icon={<Icon name="check" size={20} />} onPress={() => onDecide(x, 'approve')} className="w-full">
              {next ? 'Approve' : 'Approve, final step'}
            </Button>
          </div>
          <span className="text-gray-700 text-12 leading-[18px]">
            Approving as {x.step.label}
            {next ? ` passes it to ${roleOf(d, next.role).name}` : ' completes the chain'}. Acting as {userName}.
          </span>
        </div>
      </div>
    </section>
  )
}

export function Inbox() {
  const d = useData()
  const [picked, setPicked] = useState<string | null>(lastPicked)
  const [note, setNote] = useState('')
  const [, bump] = useState(0)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')
  const [sort, setSort] = useState('new')
  const [limit, setLimit] = useState(PAGE)
  const listRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)

  const pick = (key: string | null) => {
    lastPicked = key
    setPicked(key)
    setNote('')
  }
  const role = currentRole(d)
  const me = roleOf(d, role)
  const user = currentUser(d)
  const counts = queueCounts(d)
  const tabs = roleTabs(counts, role)

  const rows: Row[] = waitingOn(d).map((x) => ({ key: rowKey(x), x }))
  for (const [key, dec] of Object.entries(decided))
    if (dec.role === role && !rows.some((r) => r.key === key)) rows.push({ key, d: dec })
  const open = rows.filter((r) => !r.d).length
  const types = [...new Set(rows.map(rowType))].sort()
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = rows
    .filter((r) => (type === 'all' || rowType(r) === type) && terms.every((t) => rowText(r).includes(t)))
    .sort((a, b) =>
      sort === 'type'
        ? rowType(a).localeCompare(rowType(b)) || rowAt(b).localeCompare(rowAt(a))
        : sort === 'old'
          ? rowAt(a).localeCompare(rowAt(b))
          : rowAt(b).localeCompare(rowAt(a)),
    )
  const page = shown.slice(0, limit)
  const current = shown.find((r) => r.key === picked) ?? rows.find((r) => r.key === picked) ?? shown[0]

  useEffect(() => {
    setLimit(PAGE)
    listRef.current?.scrollTo({ top: 0 })
  }, [query, type, sort, role])

  useEffect(() => {
    const el = moreRef.current
    if (!el || page.length >= shown.length) return
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setLimit((n) => n + PAGE), {
      root: listRef.current,
      rootMargin: '200px',
    })
    io.observe(el)
    return () => io.disconnect()
  }, [page.length, shown.length])

  const decide = (x: Waiting, op: Decision['op']) => {
    const text = note.trim()
    if (op === 'reject' && !text) {
      toast({ tone: 'err', message: 'A note is required when sending back.' })
      document.getElementById('desk-note')?.focus()
      return
    }
    const key = wfKey(x.c, x.rec)
    const no = x.rec.nomor ?? x.rec.id
    const result = transition(x.c.coll, x.rec.id, op, text)
    decided[rowKey(x)] = {
      op,
      step: x.step.label ?? '',
      next: result.next ?? '',
      role,
      type: key,
      title: x.rec.name ?? x.rec.judul ?? x.rec.nomor ?? x.rec.id,
      no,
      label: x.c.label,
      href: docHref(x.c, x.rec),
      at: new Date().toISOString().slice(0, 16).replace('T', ' '),
    }
    toast({
      tone: op === 'approve' ? 'ok' : 'err',
      title: `${op === 'approve' ? 'Approved' : 'Sent back'} · ${no}`,
      message:
        op === 'approve'
          ? `Approved. ${result.next ? `Now with ${result.next}.` : `Status: ${result.status}.`}`
          : 'Sent back to the maker.',
    })
    setNote('')
    bump((n) => n + 1)
  }

  return (
    <div>
      <PageHeader
        kicker="Workspace"
        title="Approval desk"
        sub="A document moves only when the role at its current step decides. Switch role to see each queue."
        actions={
          <ToggleButtonGroup
            aria-label="Acting role"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[role]}
            onSelectionChange={(keys) => {
              store.setRole(String([...keys][0]))
              pick(null)
            }}
            className="flex flex-wrap gap-1 p-1 rounded-xl bg-line"
          >
            {tabs.map((code) => (
              <ToggleButton
                key={code}
                id={code}
                className={({ isSelected, isHovered, isFocusVisible }) =>
                  cx(
                    'h-9 py-0 px-4 border-0 rounded-lg font-sans text-14 font-medium cursor-pointer outline-none',
                    isSelected ? 'bg-white text-brand-600' : cx('bg-transparent', isHovered ? 'text-ink' : 'text-gray-700'),
                    isFocusVisible ? 'shadow-focus' : isSelected && 'shadow-card',
                  )
                }
              >
                {({ isSelected }) => (
                  <span title={roleOf(d, code).name} className="inline-flex items-center gap-2">
                    {code}
                    <i
                      className={cx(
                        'inline-grid place-items-center min-w-5 h-5 py-0 px-1 rounded-full text-12 not-italic font-medium',
                        isSelected ? 'bg-brand-600 text-white' : 'bg-white text-ink',
                      )}
                    >
                      {counts[code] ?? 0}
                    </i>
                  </span>
                )}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        }
      />
      <div className="grid grid-cols-[minmax(280px,_360px)_minmax(0,_1fr)] max-[1100px]:grid-cols-[minmax(0,_1fr)] gap-4 items-start font-sans">
        <section
          aria-label="Queue"
          className="sticky max-[1100px]:static top-[calc(64px_+_16px)] max-h-[calc(100vh_-_64px_-_32px)] max-[1100px]:max-h-[70vh] flex flex-col overflow-hidden bg-white border border-line rounded-2xl"
        >
          <div className="flex flex-col gap-2 p-3 border-b border-b-line">
            <span className="text-14 leading-[20px] font-medium text-gray-700">
              {open ? `${open} waiting on ${me.name}` : `Queue clear for ${me.name}`}
            </span>
            <label className="flex items-center gap-2 h-8 py-0 px-3 rounded-lg bg-canvas text-gray-700">
              <Icon name="search" size={16} />
              <input
                type="search"
                aria-label="Search the queue"
                placeholder="Search title, number, sender"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="flex-1 min-w-0 h-full p-0 border-0 bg-transparent text-ink outline-none"
              />
            </label>
            <div className="grid grid-cols-[1fr_1fr] gap-2">
              <Select
                label="Document type"
                labelHidden
                size="md"
                items={[{ id: 'all', label: 'All types' }, ...types.map((t) => ({ id: t, label: t }))]}
                value={type}
                onChange={(k) => setType(String(k ?? 'all'))}
              />
              <Select
                label="Sort"
                labelHidden
                size="md"
                items={SORTS}
                value={sort}
                onChange={(k) => setSort(String(k ?? 'new'))}
              />
            </div>
          </div>
          <div
            ref={listRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--color-line-strong)_transparent]"
          >
            {page.map((r) => (
              <QueueItem key={r.key} row={r} on={!!current && r.key === current.key} onPick={() => pick(r.key)} />
            ))}
            {!shown.length && rows.length > 0 && (
              <p className="text-gray-700 m-0 text-14 leading-[20px] p-4">
                No documents match. Clear the search or pick All types.
              </p>
            )}
            {page.length < shown.length && (
              <div ref={moreRef} className="p-3 text-center text-12 leading-[18px] text-gray-700">
                Loading more…
              </div>
            )}
          </div>
        </section>
        {current ? (
          current.d ? (
            <section className="min-w-0 p-4 bg-white border border-line rounded-2xl">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="[flex:240px] min-w-0 flex flex-col gap-1">
                  <span className="text-14 leading-[20px] font-medium text-gray-700">
                    {current.d.label} · {current.d.no}
                  </span>
                  <h2 className="m-0 text-16 leading-[24px] font-semibold text-ink">{current.d.title}</h2>
                </div>
                <LinkButton href={current.d.href} variant="secondary">
                  Open document
                </LinkButton>
              </div>
              <div role="status" className="flex flex-col items-center gap-2 mt-6 p-8 text-center rounded-xl bg-canvas">
                <span
                  className={cx(
                    'grid place-items-center w-11 h-11 rounded-full',
                    current.d.op === 'approve' ? 'bg-green-100 text-green-600' : 'bg-amber-100 text-amber-900',
                  )}
                >
                  <Icon name={current.d.op === 'approve' ? 'okc' : 'left'} size={20} />
                </span>
                <h3 className="m-0 text-16 leading-[24px] font-semibold text-ink">
                  {current.d.op === 'approve' ? `Approved, ${current.d.step}` : 'Sent back to the maker'}
                </h3>
                <p className="text-gray-700 m-0 text-14 leading-[20px]">
                  {current.d.op === 'approve'
                    ? `${current.d.next ? `Now with ${current.d.next}. ` : 'This was the final step. '}The step is recorded in the history and the audit trail.`
                    : 'The maker is notified and the document reopens for editing.'}
                </p>
              </div>
            </section>
          ) : (
            <Preview x={current.x} note={note} setNote={setNote} meName={me.name} userName={user.name} onDecide={decide} />
          )
        ) : (
          <section className="min-w-0 bg-white border border-line rounded-2xl flex flex-col items-center gap-3 py-10 px-6 text-center">
            <span className="grid place-items-center w-13 h-13 rounded-xl bg-brand-100 text-brand-600">
              <Icon name="okc" size={24} />
            </span>
            <h2 className="m-0 text-16 leading-[24px] font-semibold text-ink">Nothing waits on {me.name}</h2>
            <p className="text-gray-700 m-0 text-14 leading-[20px]">
              Your queue is clear. Pick another role above to see its queue.
            </p>
          </section>
        )}
      </div>
    </div>
  )
}
