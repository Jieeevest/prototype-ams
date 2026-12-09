import { useEffect, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Button as AriaButton } from 'react-aria-components'
import { useLocation } from 'react-router'
import { cx } from '../../lib/cx'
import { formatStamp, nowStamp, relativeTime } from '../../lib/format'
import { useReviewMode } from '../../lib/prefs'
import { currentRole, currentUser, roleOf, store, useData } from '../../lib/store'
import type { Comment } from '../../lib/types'
import { entriesAt } from '../../lib/workflow'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { StatusPill } from '../ui/StatusPill'
import { TextField } from '../ui/TextField'
import { toast } from '../ui/Toast'
import { findSource, Gap, SourceChips, type Source } from './Annotations'

const ANNOT = 'data-annot'
const HOST = 'inline-flex flex-wrap items-center gap-1'

type Mark = { host: HTMLElement; kind: 'src'; entry: Source } | { host: HTMLElement; kind: 'note'; seg: string }

function hostAfter(heading: Element, kind: string): HTMLElement {
  let next = heading.nextElementSibling
  let last: Element = heading
  while (next && next.hasAttribute(ANNOT)) {
    if (next.getAttribute(ANNOT) === kind) return next as HTMLElement
    last = next
    next = next.nextElementSibling
  }
  const span = document.createElement('span')
  span.setAttribute(ANNOT, kind)
  span.className = cx(HOST, heading.tagName === 'H1' && 'self-start mt-1')
  last.after(span)
  return span
}

function noteHost(heading: Element): HTMLElement {
  const actions = heading.parentElement?.querySelector(':scope > [data-section-actions]')
  if (!actions) return hostAfter(heading, 'note')
  const found = actions.querySelector<HTMLElement>(`:scope > [${ANNOT}="note"]`)
  if (found) return found
  const span = document.createElement('span')
  span.setAttribute(ANNOT, 'note')
  span.className = HOST
  actions.prepend(span)
  return span
}

const sameMark = (a: Mark, b: Mark) =>
  a.host === b.host && (a.kind === 'src' ? b.kind === 'src' && a.entry === b.entry : b.kind === 'note' && a.seg === b.seg)

const sameMarks = (a: Mark[], b: Mark[]) => a.length === b.length && a.every((m, i) => sameMark(m, b[i]))

export function ReviewOverlay({ root }: { root: RefObject<HTMLElement | null> }) {
  const review = useReviewMode()
  const { pathname, search } = useLocation()
  const d = useData()
  const [marks, setMarks] = useState<Mark[]>([])
  const [openSeg, setOpenSeg] = useState<string | null>(null)
  const doc = pathname.startsWith('/icofr/') ? entriesAt(d, pathname, search).find((e) => !e.c.hrefField) : undefined
  const coll = doc?.c.coll
  const rec = doc?.rec.id

  useEffect(() => {
    const el = root.current
    if (!el) return
    let frame = 0
    const scan = () => {
      frame = 0
      const next: Mark[] = []
      el.querySelectorAll('h1, h2').forEach((h) => {
        if (h.closest(`[${ANNOT}], [role="dialog"]`)) return
        const text = (h.textContent ?? '').trim()
        if (!text) return
        if (review) {
          const entry = findSource(pathname, text, h.tagName === 'H1')
          if (entry) next.push({ host: hostAfter(h, 'src'), kind: 'src', entry })
        }
        const section = h.parentElement?.parentElement
        if (
          coll &&
          h.tagName === 'H2' &&
          h.parentElement?.tagName === 'HEADER' &&
          section?.tagName === 'SECTION' &&
          !/^(Persetujuan|Approval)/.test(text)
        )
          next.push({ host: noteHost(h), kind: 'note', seg: text })
      })
      el.querySelectorAll(`[${ANNOT}]`).forEach((n) => {
        if (!next.some((m) => m.host === n)) n.remove()
      })
      el.querySelectorAll<HTMLElement>('header > h2').forEach((h) => {
        h.style.marginRight = h.nextElementSibling?.hasAttribute(ANNOT) ? '0' : ''
      })
      setMarks((prev) => (sameMarks(prev, next) ? prev : next))
    }
    const schedule = () => {
      frame ||= requestAnimationFrame(scan)
    }
    scan()
    const observer = new MutationObserver(schedule)
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [root, review, pathname, coll])

  const notes = (d.comments ?? []).filter((c) => c.coll === coll && c.rec === rec)
  const notesOn = (seg: string) => notes.filter((c) => c.seg === seg)

  return (
    <>
      {marks.map((m, i) =>
        createPortal(
          m.kind === 'src' ? (
            <SourceChips e={m.entry} />
          ) : (
            <NoteButton list={notesOn(m.seg)} seg={m.seg} onPress={() => setOpenSeg(m.seg)} />
          ),
          m.host,
          `${m.kind}-${i}`,
        ),
      )}
      {openSeg && coll && rec && (
        <NotesDialog coll={coll} rec={rec} seg={openSeg} list={notesOn(openSeg)} onClose={() => setOpenSeg(null)} />
      )}
    </>
  )
}

const NOTE_LOOK = {
  idle: { fg: 'text-gray-700', bg: 'bg-transparent', ring: 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]' },
  hover: { fg: 'text-brand-700', bg: 'bg-brand-100', ring: 'shadow-[inset_0_0_0_1px_var(--color-brand-50)]' },
  open: { fg: 'text-amber-900', bg: 'bg-amber-100', ring: 'shadow-[inset_0_0_0_1px_var(--color-amber-400)]' },
  done: { fg: 'text-green-600', bg: 'bg-transparent', ring: 'shadow-[inset_0_0_0_1px_var(--color-green-100)]' },
}

function NoteButton({ list, seg, onPress }: { list: Comment[]; seg: string; onPress: () => void }) {
  const open = list.filter((c) => !c.done).length
  return (
    <AriaButton
      onPress={onPress}
      aria-label={`Notes on ${seg}${open ? `, ${open} open` : ''}`}
      className={({ isHovered, isFocusVisible }) => {
        const look = NOTE_LOOK[open ? 'open' : list.length ? 'done' : isHovered ? 'hover' : 'idle']
        return cx(
          'inline-flex items-center h-6 py-0 px-2 border-0 rounded-full font-sans text-12 leading-[18px] font-medium cursor-pointer outline-none',
          look.fg,
          look.bg,
          isFocusVisible ? 'shadow-focus' : look.ring,
        )
      }}
    >
      <span
        title={open ? `${open} notes need follow-up` : list.length ? 'All notes done' : 'Add a note on this section'}
        className="inline-flex items-center gap-2"
      >
        <Icon name="edit" size={14} />
        {list.length ? open || list.length : 'Note'}
      </span>
    </AriaButton>
  )
}

function NotesDialog({
  coll,
  rec,
  seg,
  list,
  onClose,
}: {
  coll: string
  rec: string
  seg: string
  list: Comment[]
  onClose: () => void
}) {
  const d = useData()
  const [draft, setDraft] = useState('')

  const add = () => {
    const text = draft.trim()
    if (!text) {
      toast({ tone: 'err', message: 'Write the note first.' })
      return
    }
    store.update((x) => {
      const list = x.comments ?? []
      const id = `CMT-${String(list.length + 1).padStart(3, '0')}`
      x.comments = [
        ...list,
        { id, coll, rec, seg, at: nowStamp(), user: currentUser(x).name, role: currentRole(x), text, done: false },
      ]
    })
    toast({ tone: 'ok', title: 'Note', message: `Note added on ${seg}.` })
    onClose()
  }

  const toggle = (id: string) =>
    store.update((x) => {
      const note = (x.comments ?? []).find((c) => c.id === id)
      if (note) note.done = !note.done
    })

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title={`Notes · ${seg}`}
      isDismissable={!draft}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Close
          </Button>
          <Button onPress={add}>Add note</Button>
        </>
      )}
    >
      {list.length ? (
        <ul className="list-none m-0 p-0 flex flex-col gap-4">
          {list.map((c) => (
            <li key={c.id} className="flex gap-3 items-start">
              <Avatar name={c.user} size="sm" />
              <div className="flex-1 min-w-0 flex flex-col gap-0.5 text-14 leading-[20px]">
                <div>
                  <b>{c.user}</b> <span className="text-gray-700">{roleOf(d, c.role).name}</span>
                </div>
                <time title={formatStamp(c.at)} className="text-gray-700 text-12 leading-[18px]">
                  {relativeTime(c.at)}
                </time>
                <div className="mt-1 whitespace-pre-line">{c.text}</div>
                <div className="flex items-center gap-2 mt-1">
                  <StatusPill label={c.done ? 'Done' : 'Needs follow-up'} tone={c.done ? 'green' : 'amber'} size="sm" />
                  <AriaButton
                    onPress={() => toggle(c.id)}
                    className={({ isHovered, isFocusVisible }) =>
                      cx(
                        'p-0 border-0 bg-transparent text-brand-600 font-sans text-12 font-medium cursor-pointer outline-none rounded-sm',
                        isHovered && 'underline',
                        isFocusVisible && 'shadow-focus',
                      )
                    }
                  >
                    {c.done ? 'Reopen' : 'Mark done'}
                  </AriaButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-gray-700 m-0">No notes on this section yet.</p>
      )}
      <TextField label="New note" rows={3} size="md" value={draft} onChange={setDraft} autoFocus />
      <p className="m-0 text-gray-700 text-12 leading-[18px]">
        Notes are kept per section, so the Maker knows exactly which part to fix.{' '}
        <Gap
          ids="T-2"
          note="Diminta TOR (komentar per segmen plus penanda note). Belum dirinci di BRD, jadi bentuknya usulan kita dulu."
        />
      </p>
    </Dialog>
  )
}
