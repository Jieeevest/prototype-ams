import { pushHistory } from '../../lib/workflow'
import type { Data } from './data'
import type { ExitMeeting, Mapa } from './data/types'

export const EXIT_AUDIENCES = ['Auditee Kantor Pusat', 'SEVP SKAI']

export const EXIT_RESPONSES = ['Telah ada Tanggapan', 'Belum ada Tanggapan']

export const exitOfMapa = (d: Data, mapaId?: string) => d.exitMeetings.find((e) => e.mapa === mapaId)

export const cyclesOfMapa = (d: Data, m: Mapa) =>
  [...new Set(m.scope.map((id) => d.subCycles.find((s) => s.id === id)?.bc ?? ''))].filter(Boolean)

export function scheduleExitMeeting(d: Data, m: Mapa) {
  const suffix = m.id.replace(/^MAPA-/, '')
  const rec: ExitMeeting = {
    id: `EXM-${suffix}`,
    nomor: `EXM/${suffix.replace('-', '/ICOFR/')}`,
    mapa: m.id,
    project: m.project,
    tanggal: m.milestones.find((x) => x.name === 'Exit Meeting')?.start ?? '',
    audience: EXIT_AUDIENCES[0],
    ataPj: '',
    attendees: [],
    notulensi: '',
    beritaAcara: '',
    ataPjBa: '',
    approver: '',
    approved: '',
    sumberDok: '',
    alasan: '',
    actions: [],
    tanggapan: Object.fromEntries(cyclesOfMapa(d, m).map((bc) => [bc, EXIT_RESPONSES[1]])),
    status: 'New',
    step: -1,
    history: [],
  }
  d.exitMeetings.push(rec)
  pushHistory(d, rec, 'Create', `Exit meeting ${m.nomor}`)
  return rec
}
