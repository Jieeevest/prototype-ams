import { pushHistory } from '../../../../lib/workflow'
import { store, type Data } from '../../data'
import type { Evaluation, FollowUp, Kkpt, KkptRec, KkptRecActionPlan, Negotiation } from '../../data/types'
import type { RatedKkpt } from '../../lookups'

export type RpmDialogReq =
  | { kind: 'fu'; r: KkptRec; ap: KkptRecActionPlan }
  | { kind: 'eval'; r: KkptRec; ap: KkptRecActionPlan; fu: FollowUp }
  | { kind: 'neg'; r: KkptRec; ap: KkptRecActionPlan }

export interface NegotiationDraft {
  letter: string
  reason: string
  newDesc: string
  newEnd: string
}

export function negotiationErrors(neg: NegotiationDraft, ap: Pick<KkptRecActionPlan, 'end'>) {
  const errors: string[] = []
  if (!neg.letter.trim()) errors.push('Upload the signed re-agreement letter first.')
  if (!neg.reason.trim()) errors.push('Write the reason for the re-agreement.')
  if (!neg.newDesc.trim() && !neg.newEnd) errors.push('Propose a change: a new description or a new deadline.')
  if (neg.newEnd && neg.newEnd < ap.end) errors.push(`The new deadline is before the agreed ${ap.end}.`)
  return errors
}

export const hasOpenPlan = (k: Kkpt) =>
  k.status === 'Approved' && k.recs.some((r) => r.actionPlans.some((ap) => ap.status !== 'Memadai'))

export const openOwners = (kkpts: Kkpt[]) => [...new Set(kkpts.filter(hasOpenPlan).map((k) => k.owner))]

export function lhmText(owner: string, kkpts: RatedKkpt[]) {
  const open = kkpts.filter((k) => k.owner === owner && hasOpenPlan(k))
  const count = (category: string) => open.filter((k) => k.category === category).length
  const lines = open.flatMap((k) => [
    `${k.nomor} · ${k.name} (${k.category ?? '-'}${k.repeat ? ', berulang' : ''})`,
    ...k.recs.flatMap((r) =>
      r.actionPlans.filter((ap) => ap.status !== 'Memadai').map((ap) => `  - ${r.title}: ${ap.title}, batas waktu ${ap.end}`),
    ),
  ])
  return [
    `Kepada: ${owner}`,
    'Perihal: Laporan Hasil Monitoring tindak lanjut temuan audit TI',
    `Temuan terbuka: ${count('Major')} Major, ${count('Moderate')} Moderate, ${count('Minor')} Minor; ${open.filter((k) => k.repeat).length} temuan berulang.`,
    ...lines,
  ].join('\n')
}

type RpmCollection = 'followUps' | 'evaluations' | 'negotiations'
type RpmRecord = { followUps: FollowUp; evaluations: Evaluation; negotiations: Negotiation }

export function createRecord<K extends RpmCollection>(
  coll: K,
  prefix: string,
  build: (id: string, nomor: string) => RpmRecord[K],
  note: string,
) {
  store.update((d: Data) => {
    const list = d[coll] as RpmRecord[K][]
    const seq = String(list.length + 1).padStart(3, '0')
    const rec = build(`${prefix}-IT-${seq}`, `${prefix}/IT/${seq}`)
    pushHistory(d, rec, 'Create', note)
    list.push(rec)
  })
}
