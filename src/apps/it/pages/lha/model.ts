import { pushHistory } from '../../../../lib/workflow'
import { store, type Data } from '../../data'
import type { Kkpa, Kkpt, Lha, Mapa } from '../../data/types'
import { findingSummary, rated, stepState, type RatedKkpt } from '../../lookups'

export type FindingSummary = ReturnType<typeof findingSummary>

export function createBlocker(mapa: Mapa, lhas: Lha[]) {
  if (mapa.status !== 'Approved') return 'The MAPA is not Approved yet.'
  const existing = lhas.find((l) => l.mapa === mapa.id)
  return existing ? `This MAPA already has ${existing.nomor}.` : undefined
}

export const scheduleItem = (mapa: Mapa, name: string) => mapa.schedule.find((s) => s.name === name)

export function suratText(mapa: Mapa, summary: FindingSummary, scope: string[], owners: string[]) {
  const first = mapa.schedule[0]
  const last = mapa.schedule[mapa.schedule.length - 1]
  return [
    `Perihal: Hasil Audit ${mapa.name}`,
    `Kepada: ${owners.join(', ') || '-'}`,
    `Kami telah melaksanakan audit ${mapa.name} (${mapa.nomor}) dengan tujuan: ${mapa.objectives}`,
    `Ruang lingkup: ${scope.join(', ') || '-'}. Periode kegiatan ${first?.start || '-'} s.d. ${last?.end || '-'}; exit meeting ${
      scheduleItem(mapa, 'Exit Meeting')?.start || '-'
    }.`,
    `Hasil audit: ${summary.major} temuan Major, ${summary.moderate} temuan Moderate dan ${summary.minor} temuan Minor, termasuk ${summary.repeat} temuan berulang.`,
    `Rencana tindakan manajemen disampaikan paling lambat ${summary.rpmDeadline ?? '-'}.`,
  ].join('\n\n')
}

export function summaryText(mapa: Mapa, summary: FindingSummary, findings: string[]) {
  return [
    `Pendahuluan: audit ${mapa.name} tahun ${mapa.year}. ${mapa.objectives}`,
    `Ringkasan temuan: ${findings.length ? findings.join('; ') : 'tidak ada temuan'}.`,
    `Temuan berulang: ${summary.repeat}.`,
    `Realisasi perbaikan manajemen dipantau melalui RPM sampai ${summary.rpmDeadline ?? '-'}.`,
  ].join('\n\n')
}

export function newLha(mapa: Mapa, id: string, nomor: string, surat: string, summary: string, kta: string): Lha {
  const meeting = () => ({ attendees: [], notulenBy: '', notulen: '', approvedBy: '', approvedAt: '' })
  return {
    id,
    nomor,
    name: `LHA ${mapa.name}`,
    mapa: mapa.id,
    year: mapa.year,
    kta,
    realisasi: [],
    preExit: meeting(),
    exit: meeting(),
    surat,
    place: 'Jakarta',
    issued: '',
    recognition: '',
    summary,
    conclusion: '',
    status: 'New',
    step: -1,
    history: [],
  }
}

export function addRealisasi(list: Lha['realisasi'], item: Lha['realisasi'][number]) {
  if (item.jumlah < 0) throw Error('A realisation amount cannot be negative.')
  if (!item.tanggal) throw Error('Set the date the budget was used.')
  return [...list, item]
}

export function approvalErrors(lha: Lha, kkpas: Kkpa[], kkpts: Kkpt[]) {
  const errors: string[] = []
  for (const k of kkpas) if (k.status !== 'Approved') errors.push(`${k.nomor} is not Approved yet.`)
  for (const k of kkpts) if (k.status !== 'Approved') errors.push(`${k.nomor} is not Approved yet.`)
  if (!lha.exit.approvedBy) errors.push('Hold the exit meeting first.')
  if (!lha.surat.trim()) errors.push('Write the Surat Hasil Audit.')
  if (!lha.conclusion.trim()) errors.push('Write the conclusion of the Ringkasan Eksekutif.')
  return errors
}

export function sendLha(lha: Lha, to: string[], letterNo: string, at: string): Lha {
  if (lha.status !== 'Approved') throw Error('Only an Approved LHA is sent.')
  if (lha.sent) throw Error(`The LHA was already sent as ${lha.sent.letterNo}.`)
  if (!to.length) throw Error('Pick at least one recipient.')
  return { ...lha, sent: { to, letterNo, at } }
}

export const lhaSteps = (lha: Lha, kkpas: Kkpa[], kkpts: Kkpt[]) => ({
  info: stepState([...kkpas, ...kkpts].every((k) => k.status === 'Approved') && kkpas.length > 0),
  pre: stepState(!!lha.preExit.approvedBy),
  exit: stepState(!!lha.exit.approvedBy),
  surat: stepState(!!lha.surat.trim()),
  sum: stepState(!!(lha.summary.trim() && lha.conclusion.trim())),
  find: stepState(kkpts.every((k) => k.status === 'Approved')),
  send: stepState(!!lha.sent),
})

export const ratedKkpts = (d: Data, mapaId: string): RatedKkpt[] =>
  d.kkpt.filter((k) => k.mapa === mapaId).map((k) => rated(d, k))

export const controlOwners = (d: Data, mapaId: string) => [
  ...new Set(
    (d.mapa.find((m) => m.id === mapaId)?.controls ?? [])
      .filter((c) => c.inScope)
      .map((c) => c.owner)
      .filter((owner) => owner && owner !== '-'),
  ),
]

export const approvedFindingLines = (kkpts: RatedKkpt[]) =>
  kkpts.filter((k) => k.status === 'Approved').map((k) => `${k.name} (${k.category ?? '-'})`)

export function updateLha(id: string, action: string, apply: (lha: Lha) => void, note = '') {
  let error: string | undefined
  store.update((d) => {
    const lha = d.lha.find((l) => l.id === id)
    if (!lha) return
    try {
      apply(lha)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      return
    }
    pushHistory(d, lha, action, note)
  })
  return error
}
