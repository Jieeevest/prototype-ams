import { masterDataActivation } from '../../lib/records'
import { autoAdvance, registerSideEffects, registerWorkflowKeys, type WfRecord } from '../../lib/workflow'
import type { Data } from './data'
import type { Evaluation, Negotiation } from './data/types'
import { IT_WORKFLOW_KEYS } from './meta'
import { evaluateActionPlan, recStatus, recsClosed, renegotiateActionPlan, today } from './lookups'

registerSideEffects({
  md: (_d, action, rec) => masterDataActivation(action, rec),
  au: (_d, action, rec) => masterDataActivation(action, rec),
})

registerWorkflowKeys(IT_WORKFLOW_KEYS)

registerSideEffects({}, [
  (base, action, rec, key, at) => {
    if (action !== 'approve' || (key !== 'pat' && key !== 'patMapa')) return
    const d = base as Data
    const pat = d.pat.find((p) => p.id === (key === 'pat' ? rec.id : rec.pat))
    if (!pat) return
    const projects = d.patProjects.filter((p) => p.pat === pat.id)
    if (projects.length && !projects.some((p) => p.status !== 'Approved'))
      return autoAdvance(pat as unknown as WfRecord, d.workflows.pat, at, `Seluruh proyek MAPA Approved: ${projects.map((p) => p.nomor).join(', ')}.`)
  },
  (base, action, rec, key) => {
    if (action !== 'approve' || rec.status !== 'Approved' || (key !== 'rpmEval' && key !== 'rpmNeg')) return
    const d = base as Data
    const req = rec as unknown as Evaluation & Negotiation
    const kkpt = d.kkpt.find((k) => k.id === req.rec)
    const r = kkpt?.recs.find((x) => x.id === req.recId)
    if (!kkpt || !r) return
    const now = today()
    r.actionPlans = r.actionPlans.map((ap) =>
      ap.id === req.ap ? (key === 'rpmEval' ? evaluateActionPlan(ap, req.conclusion, now) : renegotiateActionPlan(ap, req)) : ap,
    )
    r.status = recStatus(r.actionPlans, now)
    if (recsClosed(kkpt.recs, now)) kkpt.status = 'Closed'
    return `${req.apNomor}: ${r.actionPlans.find((ap) => ap.id === req.ap)?.status}; ${kkpt.nomor} ${kkpt.status}`
  },
])
