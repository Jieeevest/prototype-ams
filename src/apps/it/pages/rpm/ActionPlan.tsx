import { Button } from '../../../../components/ui/Button'
import { MutedText } from '../../../../components/ui/Detail'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Section } from '../../../../components/ui/Panels'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { currentRole } from '../../../../lib/store'
import type { WfRecord } from '../../../../lib/workflow'
import { useData } from '../../data'
import type { Evaluation, FollowUp, Kkpt, KkptRec, KkptRecActionPlan, Negotiation } from '../../data/types'
import { monitoringStatus, today } from '../../lookups'
import { monitoringPill } from './common'
import { negotiationErrors, type RpmDialogReq } from './model'

export function ActionPlanSection({
  kkpt,
  rec,
  ap,
  open,
}: {
  kkpt: Kkpt
  rec: KkptRec
  ap: KkptRecActionPlan
  open: (req: RpmDialogReq) => void
}) {
  const d = useData()
  const role = currentRole(d)
  const mine = <T extends { rec: string; recId: string; ap: string }>(list: T[]) =>
    list.filter((x) => x.rec === kkpt.id && x.recId === rec.id && x.ap === ap.id)
  const followUps = mine(d.followUps) as Array<FollowUp & WfRecord>
  const evaluations = mine(d.evaluations) as Array<Evaluation & WfRecord>
  const negotiations = mine(d.negotiations) as Array<Negotiation & WfRecord>
  const unfinished = ap.status !== 'Memadai'
  const followUpPending = followUps.some((f) => f.status !== 'Approved')
  const toEvaluate = followUps.filter((f) => f.status === 'Approved' && !evaluations.some((e) => e.followUp === f.id))
  return (
    <Section
      title={`${ap.nomor} · ${ap.title}`}
      actions={
        <>
          {unfinished && role === 'MKC' && !followUpPending && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Icon name="plus" size={16} />}
              onPress={() => open({ kind: 'fu', r: rec, ap })}
            >
              Report follow-up
            </Button>
          )}
          {unfinished &&
            role === 'MKA' &&
            toEvaluate.map((f) => (
              <Button key={f.id} size="sm" variant="secondary" onPress={() => open({ kind: 'eval', r: rec, ap, fu: f })}>
                Evaluate {f.nomor}
              </Button>
            ))}
          {unfinished && role === 'MKA' && !negotiations.some((n) => n.status !== 'Approved') && (
            <Button size="sm" variant="ghost" onPress={() => open({ kind: 'neg', r: rec, ap })}>Re-agreement</Button>
          )}
        </>
      }
    >
      <FieldGrid
        columns="auto"
        fields={[
          { label: 'Status', value: monitoringPill(monitoringStatus(ap, today())) },
          { label: 'Batas waktu', value: ap.end },
          { label: 'Output yang diharapkan', value: ap.output || '-' },
          { label: 'Uraian', full: true, value: ap.desc },
        ]}
      />
      {followUps.map((f) => (
        <Section key={f.id} title={`Tindak lanjut ${f.nomor}`}>
          <WorkflowPanel
            coll="followUps"
            rec={f}
            checks={() => ({ errors: f.uraian.trim() ? [] : ['Describe the follow-up.'], warnings: [] })}
          />
          <MutedText>{f.uraian} · bukti: {f.evidence || '-'}</MutedText>
        </Section>
      ))}
      {evaluations.map((e) => (
        <Section key={e.id} title={`Evaluasi ${e.nomor}: ${e.conclusion}`}>
          <WorkflowPanel coll="evaluations" rec={e} />
          <MutedText>{e.note}</MutedText>
        </Section>
      ))}
      {negotiations.map((n) => (
        <Section key={n.id} title={`Kesepakatan ulang ${n.nomor}`}>
          <WorkflowPanel
            coll="negotiations"
            rec={n}
            checks={() => ({ errors: negotiationErrors(n, { end: n.oldEnd }), warnings: [] })}
          />
          <MutedText>
            {n.newEnd ? `Batas waktu ${n.oldEnd} → ${n.newEnd}. ` : ''}{n.newDesc ? `Uraian baru: ${n.newDesc}. ` : ''}Alasan: {n.reason}. Surat: {n.letter}.
          </MutedText>
        </Section>
      ))}
      {!followUps.length && !negotiations.length && <MutedText>No follow-up yet. The Maker Client reports it.</MutedText>}
    </Section>
  )
}
