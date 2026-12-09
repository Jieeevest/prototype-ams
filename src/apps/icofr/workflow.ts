import { nowStamp } from '../../lib/format'
import { masterDataActivation } from '../../lib/records'
import type { BaseData } from '../../lib/types'
import {
  autoAdvance,
  pushHistory,
  registerSideEffects,
  registerWorkflowHooks,
  registerWorkflowKeys,
  type WfAction,
  type WfRecord,
} from '../../lib/workflow'
import type { Data } from './data'
import type { Kkpa, Mapa, Seleksi } from './data/types'
import { generateToeFrom, canGenerateToe, syncWorkingPapers } from './kke'
import { syncLetters } from './letters'
import { pullControls } from './pages/mapa/common'
import { applyPendingRcm } from './rcm'
import { segmenOf } from './lookups'
import { createSelection, needsSelection, selectionRows, seleksiOf, testedControls } from './seleksi'

export function syncKkpa(d: Data, mapa: Mapa) {
  const inScope = testedControls(d, mapa)
  let kkpa = d.kkpa.find((k) => k.mapa === mapa.id)
  if (!kkpa) {
    const project = d.projects.find((p) => p.id === mapa.project)
    kkpa = {
      id: `KKPA-${mapa.id.replace(/^MAPA-/, '')}`,
      nomor: mapa.nomor.replace(/^MAPA\//, 'KKPA/'),
      mapa: mapa.id,
      name: `KKPA ${project?.name ?? mapa.nomor}`,
      uraian: `Pengujian ${mapa.tipePengujian === 'DCP' ? 'DCP atas seluruh kontrol In Scope' : 'ToD dan ToE atas kontrol yang dipilih untuk diuji Lini 3'} ${mapa.nomor}.`,
      kta: mapa.kta,
      ata: mapa.team?.find((u) => u !== mapa.kta && u !== mapa.ma) ?? '',
      tipePengujian: String(mapa.tipePengujian ?? 'Non-DCP'),
      periode: project ? `${project.kind} ${project.tahun}` : '',
      controls: [],
      ctlStatus: {},
      status: 'New',
      step: -1,
      history: [],
      timesheet: { running: null, paused: 'auto', entries: [] },
    } as Kkpa
    d.kkpa.push(kkpa)
    pushHistory(d, kkpa, 'KKPA dibuat otomatis', `${mapa.nomor} Approved`)
  }
  const added = inScope.filter((c) => !kkpa.controls.includes(c))
  added.forEach((c) => {
    kkpa.controls.push(c)
    kkpa.ctlStatus[c] = kkpa.ctlStatus[c] ?? 'New'
  })
  if (added.length && kkpa.history.length > 1) pushHistory(d, kkpa, 'Kontrol ditambahkan dari MAPA', added.join(', '))
  const papers = syncWorkingPapers(d, kkpa)
  return { kkpa, added, papers }
}

export const DONE_REMEDIATION = 'Remediasi Telah Selesai Dilakukan'

export const DOC_ICONS: Record<string, string> = {
  md: 'nv-data',
  scoping: 'scale',
  au: 'nv-universe',
  pat: 'nv-plan',
  rmvPat: 'nv-plan',
  mapa: 'nv-memo',
  letter: 'send',
  mapaScope: 'nv-memo',
  rmvMapa: 'nv-memo',
  kke: 'nv-test',
  kkpa: 'nv-test',
  kkpt: 'nv-finding',
  ptd: 'nv-gauge',
  kkpe: 'nv-gauge',
  exitMeeting: 'users',
  seleksi: 'nv-gauge',
  lha: 'nv-report',
  ap: 'nv-action',
  verif: 'nv-action',
}

const RESET_BY_ADMIN_ONLY = ['au', 'md']

registerWorkflowKeys({
  mapa: (rec) => (rec.kind === 'Adendum MAPA' && rec.adendumType === 'Ruang Lingkup' ? 'mapaScope' : 'mapa'),
  lha: (rec) => (rec.tahap === 'Draft' ? 'lhaDraft' : 'lha'),
})

const approved = (action: WfAction, rec: WfRecord) => action === 'approve' && rec.status === 'Approved'

const allApproved = (records: Array<{ status: string }>) =>
  records.length > 0 && records.every((r) => r.status === 'Approved' || r.status === 'Closed')

function advancePatWhenMapaApproved(d: Data, patId: string, at: string) {
  const pat = d.pat.find((p) => p.id === patId)
  const wf = d.workflows.pat
  if (!pat || pat.step !== (wf?.steps.findIndex((s) => s.auto) ?? -1)) return
  const mapas = d.mapa.filter((m) => m.pat === pat.id)
  if (!allApproved(mapas)) return
  return autoAdvance(pat as unknown as WfRecord, wf, at, `Seluruh proyek MAPA Approved: ${mapas.map((m) => m.nomor).join(', ')}.`)
}

registerSideEffects(
  {
    au(_d, action, rec) {
      const pending = rec.pendingActive as string | undefined
      if (!pending) return
      if (action === 'approve' && rec.status === 'Approved') {
        rec.active = pending
        delete rec.pendingActive
        if (pending === 'Inactive') rec.status = 'Inactive'
        return pending === 'Inactive' ? 'Audit Universe deactivated' : 'Audit Universe reactivated'
      }
      if (action === 'reject' || action === 'reset') {
        delete rec.pendingActive
        return 'Status change dropped'
      }
    },
    md(d, action, rec) {
      const activation = masterDataActivation(action, rec)
      if (!approved(action, rec)) return activation
      const to = ['MA', 'KTA'].map((code) => d.roles.find((r) => r.code === code)?.name ?? code).join(' and ')
      pushHistory(d, rec, 'Notify PIC Lini 3', `Perubahan master data ${rec.nomor ?? rec.id} ${rec.name ?? ''} dikirim ke ${to} (email, simulasi).`)
      return `${activation ? `${activation}; ` : ''}PIC Lini 3 notified`
    },
    kke(base, action, rec) {
      if (!approved(action, rec)) return
      const kkpa = (base as Data).kkpa.find((k) => k.id === rec.kkpa)
      if (!kkpa) return
      const ctl = String(rec.ctl)
      if (rec.kind === 'ToE') kkpa.ctlStatus[ctl] = 'ToE Approved'
      else if (kkpa.ctlStatus[ctl] !== 'ToE Approved') kkpa.ctlStatus[ctl] = 'ToD Approved'
      const tod = (base as Data).kke.find((k) => k.id === rec.id)
      if (tod && canGenerateToe(tod)) return `ToE subform ${generateToeFrom(base as Data, tod.id)} opened in the same working paper`
    },
    seleksi(base, action, rec) {
      if (!approved(action, rec)) return
      const d = base as Data
      const mapa = d.mapa.find((m) => m.id === rec.mapa)
      if (!mapa) return
      const picked = selectionRows(d, mapa, rec as unknown as Seleksi).filter((r) => r.uji).map((r) => r.ctl)
      rec.approved = picked
      if (!['Approved', 'Closed'].includes(mapa.status)) return `${picked.length} controls selected; working papers open once the MAPA is Approved`
      const synced = syncKkpa(d, mapa)
      return `${picked.length} controls selected for Lini 3 testing; ${synced.papers.length} working papers opened in ${synced.kkpa.nomor}`
    },
    rmvMapa(base, action, rec) {
      if (!approved(action, rec)) return
      const d = base as Data
      const mapa = d.mapa.find((m) => m.id === rec.parent)
      if (!mapa) return
      const bps = rec.targetType === 'BP' ? [String(rec.target)] : d.businessProcesses.filter((b) => b.sc === rec.target).map((b) => b.id)
      if (rec.targetType === 'SC') mapa.scope = mapa.scope.filter((s) => s !== rec.target)
      mapa.bps = mapa.bps.filter((b) => !bps.includes(b))
      const segs = new Set(mapa.scope.map((sc) => d.subCycles.find((s) => s.id === sc)?.bc))
      if (mapa.lingkup) mapa.lingkup = mapa.lingkup.filter((l) => segs.has(l.segmen))
      mapa.controls = mapa.controls.filter((mc) => {
        const ctl = d.controls.find((c) => c.id === mc.ctl)
        return !ctl || !bps.includes(ctl.bp)
      })
      pushHistory(d, mapa, 'Ruang lingkup dihapus', `${String(rec.targetType)} ${String(rec.target)} (${rec.id})`)
    },
    mapa(base, action, rec) {
      if (!approved(action, rec)) return
      const d = base as Data
      const mapa = rec as unknown as Mapa & { teamBefore?: string[] }
      const added = mapa.teamBefore ? mapa.team.filter((u) => !mapa.teamBefore?.includes(u)) : mapa.team
      const userName = (id: string) => d.users.find((u) => u.id === id)?.name ?? id
      if (added.length)
        pushHistory(
          d,
          mapa,
          'Notifikasi penugasan',
          added
            .map(
              (u) =>
                `${userName(u)}: ${
                  mapa.controls
                    .filter((c) => c.auditor === u && c.scope === 'In Scope')
                    .map((c) => c.ctl)
                    .join(', ') || 'anggota tim'
                }`,
            )
            .join('; '),
        )
      const rcm = applyPendingRcm(d, mapa)
      if (rcm.length) {
        const segs = rcm.map((v) => v.segmen)
        const off = new Set(d.controls.filter((c) => c.active !== 'Aktif' && segs.includes(segmenOf(d, c))).map((c) => c.id))
        mapa.controls = mapa.controls.filter((mc) => !off.has(mc.ctl))
        pullControls(d, mapa)
        rcm.forEach((v) => pushHistory(d, mapa, 'RCM berlaku', `${v.segmen} v${v.versi} (${v.nomor})`))
      }
      const isNew = !d.kkpa.some((k) => k.mapa === mapa.id)
      const synced = syncKkpa(d, mapa)
      const selDraft = needsSelection(mapa) && !seleksiOf(d, mapa.id) ? createSelection(d, mapa) : undefined
      const letters = syncLetters(d, mapa)
      const kkpas = d.kkpa.filter((k) => k.mapa === mapa.id && (k.kta !== mapa.kta || (k as { ma?: string }).ma !== mapa.ma))
      kkpas.forEach((k) => {
        k.kta = mapa.kta
        ;(k as { ma?: string }).ma = mapa.ma
        pushHistory(d, k, 'KTA/MA mengikuti adendum MAPA', `${mapa.nomor} versi ${mapa.version}`)
      })
      delete mapa.teamBefore
      return (
        [
          rcm.length && `RCM ${rcm.map((v) => `${v.segmen} v${v.versi}`).join(', ')} now in force in Master Data`,
          added.length && `Assignment sent to ${added.map(userName).join(', ')} (simulated email)`,
          kkpas.length && `${kkpas.length} KKPA updated to the MAPA's KTA and MA`,
          isNew ? `${synced.kkpa.nomor} created with ${synced.kkpa.controls.length} controls` : synced.added.length && `${synced.added.length} controls added to ${synced.kkpa.nomor}`,
          letters.length && `${letters.map((l) => l.jenis).join(' and ')} drafted in Letters`,
          selDraft && `${selDraft.nomor} drafted: select the controls Lini 3 retests in Kesiapan Uji`,
        ]
          .filter(Boolean)
          .join('; ') || undefined
      )
    },
    rmvPat(base, action, rec) {
      if (!approved(action, rec)) return
      const d = base as Data
      const pat = d.pat.find((p) => p.id === rec.parent)
      if (!pat) return
      pat.scope = pat.scope.filter((s) => s !== rec.target)
      pushHistory(d, pat, 'Proses dihapus', `${String(rec.target)} (${rec.id})`)
    },
    kkpt(base, action, rec) {
      if (!approved(action, rec)) return
      const d = base as Data
      rec.ratingAt = nowStamp()
      const kkpa = d.kkpa.find((k) => k.id === rec.kkpa)
      if (kkpa) pushHistory(d, kkpa, 'Rating Audit diperbarui', `Setelah persetujuan MA atas ${rec.nomor ?? rec.id}.`)
      return `Rating audit of ${kkpa?.nomor ?? 'the KKPA'} recalculated`
    },
    verif(base, action, rec) {
      if (!approved(action, rec)) return
      const d = base as Data
      const ap = d.ap.find((a) => a.id === rec.ap)
      if (!ap) return
      ap.remediasi = String(rec.kesimpulan) === 'Memadai' ? DONE_REMEDIATION : ap.remediasi
      if (ap.remediasi !== DONE_REMEDIATION) return 'Follow-up not adequate: the action plan keeps its status'
      let message = 'Action plan finished'
      const rek = d.rekomendasi.find((r) => r.id === ap.rek)
      if (rek && d.ap.filter((a) => a.rek === rek.id && a.status !== 'Canceled').every((a) => a.remediasi === DONE_REMEDIATION)) {
        rek.remediasi = DONE_REMEDIATION
        message += ', recommendation finished'
        const kkpt = d.kkpt.find((k) => k.id === rek.kkpt)
        if (kkpt && d.rekomendasi.filter((r) => r.kkpt === kkpt.id && r.status !== 'Canceled').every((r) => r.remediasi === DONE_REMEDIATION)) {
          kkpt.remediasi = DONE_REMEDIATION
          kkpt.status = 'Closed'
          pushHistory(d, kkpt, 'Closed', `Seluruh rekomendasi selesai diremediasi (verifikasi ${rec.id}).`)
          message += `, Matriks Defisiensi ${kkpt.id} closed`
        }
      }
      return message
    },
  },
  [
    (d: BaseData, action, rec, key, at) =>
      action === 'approve' && (key === 'pat' || key === 'mapa')
        ? advancePatWhenMapaApproved(d as Data, key === 'pat' ? rec.id : String(rec.pat), at)
        : undefined,
  ],
)

const MD_GAPS = ['BRD-MD-8']

registerWorkflowHooks({
  canReset: (role, key, rec) => (RESET_BY_ADMIN_ONLY.includes(key) ? ['ADM'] : ['ADM', 'KTA']).includes(role) && rec.step >= 0,
  gaps: {
    mapa: [],
    kkpa: [],
    kke: [],
    kkpt: [],
    kkpe: [],
    ptd: [],
    lha: [],
    ap: [],
    verif: [],
    businessCycles: MD_GAPS,
    controls: MD_GAPS,
    subCycles: MD_GAPS,
    businessProcesses: MD_GAPS,
    risks: MD_GAPS,
    fsli: MD_GAPS,
    itAssets: MD_GAPS,
    divisi: MD_GAPS,
    unitKerja: MD_GAPS,
    users: MD_GAPS,
  },
  reviewChecks: {
    intro: 'Supervision checklist (SOP Modul 4, kept in the history):',
    items: [
      'Ruang lingkup sesuai MAPA',
      'Matriks dan atribut pengujian lengkap',
      'Sampel sesuai metode dan jumlah',
      'Akar masalah teridentifikasi',
      'Catatan reviu sebelumnya ditindaklanjuti',
    ],
  },
})
