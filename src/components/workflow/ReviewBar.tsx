import { useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { formatStamp } from '../../lib/format'
import { currentRole, useData } from '../../lib/store'
import type { HistoryEntry, WfCollection } from '../../lib/types'
import { currentStep, entriesAt, laterStep, reviewCycle, wfKey, type WfRecord } from '../../lib/workflow'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Tag } from '../ui/Tag'
import { DecisionDialog, type Decision } from './DecisionDialog'

const docRef = (c: WfCollection, rec: WfRecord) => (c.hrefField || c.href.includes('?') ? `${c.label} ${rec.nomor || rec.id}. ` : '')

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[160px_minmax(0,1fr)] max-[640px]:grid-cols-1 gap-x-4 gap-y-0.5 py-2.5 border-t border-line first:border-t-0">
      <dt className="text-14 leading-[20px] text-gray-700">{label}</dt>
      <dd className="m-0 min-w-0 flex flex-col gap-2 text-14 leading-[20px] text-ink">{children}</dd>
    </div>
  )
}

function Entry({ h, verb }: { h: HistoryEntry; verb?: string }) {
  return (
    <span className="flex flex-col gap-1">
      <span>
        {verb && (
          <>
            <b className="font-semibold">{verb}</b> oleh{' '}
          </>
        )}
        {h.user} ({h.role}), <time dateTime={h.at.replace(' ', 'T')}>{formatStamp(h.at)}</time>
      </span>
      {h.note && <span className="pl-3 border-l-2 border-line-strong text-gray-700 whitespace-pre-line wrap-anywhere">{h.note}</span>}
    </span>
  )
}

function TurnCard({
  c,
  rec,
  onDecide,
}: {
  c: WfCollection
  rec: WfRecord
  onDecide: (action: Decision) => void
}) {
  const d = useData()
  const steps = d.workflows[wfKey(c, rec)].steps
  const kind = rec.step === steps.length - 1 ? 'Approval final' : 'Review'
  const { submit, decisions, returned, changes } = reviewCycle(rec.history)
  const notes = (d.comments ?? []).filter((n) => n.coll === c.coll && n.rec === rec.id)
  const open = notes.filter((n) => !n.done)
  return (
    <section aria-label={`Giliran Anda: ${kind}`} className="flex flex-col rounded-xl border border-line bg-white shadow-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3 pl-4 pr-3">
        <span className="shrink-0 grid place-items-center w-10 h-10 rounded-xl bg-brand-50 text-brand-600">
          <Icon name="nv-approve" size={20} />
        </span>
        <span className="flex-1 min-w-60 flex flex-col">
          <b className="text-16 leading-[24px] font-semibold text-ink">Giliran Anda: {kind}</b>
          <span className="text-14 leading-[20px] text-gray-700">
            {docRef(c, rec)}Langkah {rec.step + 1} dari {steps.length}: {steps[rec.step].label ?? 'Approval'}
          </span>
        </span>
        <span className="flex gap-2">
          <Button variant="danger" icon={<Icon name="left" size={18} />} onPress={() => onDecide('reject')}>
            Send back
          </Button>
          <Button icon={<Icon name="check" size={18} />} onPress={() => onDecide('approve')}>
            Approve
          </Button>
        </span>
      </div>
      {(submit || notes.length > 0) && (
        <dl className="m-0 px-4 py-1 border-t border-line">
          {submit && (
            <Row label="Diajukan">
              <Entry h={submit} />
            </Row>
          )}
          {decisions.length > 0 && (
            <Row label="Keputusan sebelumnya">
              {decisions.map((h) => (
                <Entry key={`${h.at}${h.action}`} h={h} verb={h.action} />
              ))}
            </Row>
          )}
          {returned && (
            <>
              <Row label="Dikembalikan">
                <Entry h={returned} verb="Send back" />
              </Row>
              <Row label="Perubahan Maker">
                {changes.length
                  ? changes.map((h) => <Entry key={`${h.at}${h.action}`} h={h} verb={h.action} />)
                  : 'Tidak ada perubahan tercatat sejak dikembalikan.'}
              </Row>
            </>
          )}
          {notes.length > 0 && (
            <Row label="Catatan reviu">
              <span className="flex flex-wrap gap-2">
                {open.length > 0 && <Tag label={`${open.length} terbuka`} tone="amber" size="sm" />}
                {notes.length > open.length && <Tag label={`${notes.length - open.length} selesai`} tone="green" size="sm" />}
              </span>
              {open.length > 0 && <span className="text-gray-700">{[...new Set(open.map((n) => n.seg))].join(', ')}</span>}
            </Row>
          )}
        </dl>
      )}
    </section>
  )
}

function NextCard({ c, rec, at }: { c: WfCollection; rec: WfRecord; at: number }) {
  const d = useData()
  const steps = d.workflows[wfKey(c, rec)].steps
  const kind = at === steps.length - 1 ? 'Approval final' : 'Review'
  return (
    <section
      aria-label={`Berikutnya untuk Anda: ${kind}`}
      className="flex items-center gap-4 py-3 pl-4 pr-3 rounded-xl border border-line bg-white"
    >
      <span className="shrink-0 grid place-items-center w-10 h-10 rounded-xl bg-gray-50 text-gray-700">
        <Icon name="clock" size={20} />
      </span>
      <span className="flex-1 min-w-0 flex flex-col">
        <b className="text-16 leading-[24px] font-semibold text-ink">Berikutnya untuk Anda: {kind}</b>
        <span className="text-14 leading-[20px] text-gray-700">
          {docRef(c, rec)}Sekarang di langkah {rec.step + 1}: {steps[rec.step].label ?? 'Approval'}. Anda di langkah{' '}
          {at + 1} dari {steps.length}.
        </span>
      </span>
    </section>
  )
}

export function ReviewBar() {
  const d = useData()
  const { pathname, search } = useLocation()
  const [deciding, setDeciding] = useState<{ coll: string; rec: WfRecord; action: Decision } | null>(null)
  const role = currentRole(d)
  const rows = entriesAt(d, pathname, search).flatMap((e) => {
    const step = currentStep(d, e.c, e.rec)
    if (!step || step.auto) return []
    const at = step.role === role ? e.rec.step : laterStep(d, e.c, e.rec, role)
    return at < 0 ? [] : [{ ...e, mine: step.role === role, at }]
  })
  if (!rows.length) return null

  return (
    <div className="flex flex-col gap-3 mb-6">
      {rows.map(({ c, rec, mine, at }) =>
        mine ? (
          <TurnCard key={`${c.coll}:${rec.id}`} c={c} rec={rec} onDecide={(action) => setDeciding({ coll: c.coll, rec, action })} />
        ) : (
          <NextCard key={`${c.coll}:${rec.id}`} c={c} rec={rec} at={at} />
        ),
      )}
      {deciding && <DecisionDialog {...deciding} onClose={() => setDeciding(null)} />}
    </div>
  )
}
