import { formatDate } from '../../lib/format'
import { pushHistory } from '../../lib/workflow'
import type { Data } from './data'
import type { Letter, Mapa } from './data/types'
import { ktaNames, ktasOf, names } from './lookups'

export const LETTER_KINDS: Record<string, { title: string; heading: string }> = {
  SPA: { title: 'Surat Perintah Audit', heading: 'SURAT PERINTAH AUDIT' },
  SPPA: { title: 'Surat Pemberitahuan Pelaksanaan Audit', heading: 'SURAT PEMBERITAHUAN PELAKSANAAN AUDIT' },
  DPD: { title: 'Daftar Permintaan Data', heading: 'LAMPIRAN SPPA: DAFTAR PERMINTAAN DATA' },
}

export const lettersOf = (d: Data, mapaId?: string) => d.letters.filter((l) => l.mapa === mapaId)

export function letterRecipients(d: Data, m: Mapa) {
  return [
    ...new Set(
      m.controls
        .filter((c) => c.scope === 'In Scope')
        .map((c) => d.controls.find((x) => x.id === c.ctl)?.owner ?? '')
        .filter((owner) => owner && owner !== '-'),
    ),
  ]
}

export function letterText(d: Data, m: Mapa, jenis: string) {
  const nm = names(d)
  const sc = (id: string) => d.subCycles.find((s) => s.id === id)?.name ?? id
  const bp = (id: string) => d.businessProcesses.find((b) => b.id === id)
  const recipients = letterRecipients(d, m).join(', ') || '-'
  const period = `${formatDate(m.start)} sampai ${formatDate(m.end)}`
  if (jenis === 'SPA')
    return [
      `Ditugaskan kepada tim berikut untuk melaksanakan ${m.name} periode ${period}:`,
      `- Manajer Audit: ${nm.user(m.ma)}`,
      ...ktasOf(m).map((id) => `- Ketua Tim Audit${ktasOf(m).length > 1 && id === m.ktaInisiator ? ' (Inisiator)' : ''}: ${nm.user(id)}`),
      ...(m.team ?? []).map((id) => `- Anggota Tim Audit: ${nm.user(id)}${m.teamUnit?.[id] ? ` (${m.teamUnit[id]})` : ''}`),
      '',
      'Ruang lingkup objek audit:',
      ...m.scope.map((id) => {
        const bps = m.bps.filter((b) => bp(b)?.sc === id).map((b) => bp(b)?.name ?? b)
        return `- ${sc(id)}: ${bps.join('; ') || '-'}`
      }),
      '',
      `Pemilik pengendalian: ${recipients}.`,
    ].join('\n')
  if (jenis === 'SPPA')
    return [
      `Kepada Yth. ${recipients}`,
      '',
      `Diberitahukan bahwa tim audit akan melaksanakan ${m.name} periode ${period} atas ruang lingkup berikut:`,
      ...m.scope.map((id) => `- ${sc(id)}`),
      '',
      'Mohon data pada daftar permintaan data terlampir disiapkan paling lambat saat entrance meeting.',
      `Ketua Tim Audit: ${ktaNames(d, m)}.`,
    ].join('\n')
  return m.controls
    .filter((c) => c.scope === 'In Scope')
    .map(
      (c) =>
        `- ${c.ctl}: ${c.plan?.dokumen || 'bukti pelaksanaan pengendalian'}; populasi ${c.plan?.populasi || d.controls.find((x) => x.id === c.ctl)?.frequency || '-'}`,
    )
    .join('\n')
}

export function addLetter(d: Data, m: Mapa, jenis: string, note: string) {
  const seq = lettersOf(d, m.id).length + 1
  const letter: Letter = {
    id: `SRT-${m.id.replace(/^MAPA-/, '')}-${String(seq).padStart(2, '0')}`,
    nomor: '',
    mapa: m.id,
    project: m.project,
    jenis,
    perihal: `${LETTER_KINDS[jenis].title} ${m.name}`,
    penerima: jenis === 'SPA' ? [m.ma, ...ktasOf(m), ...(m.team ?? [])].filter((u, i, all) => u && all.indexOf(u) === i).map((u) => names(d).user(u)) : letterRecipients(d, m),
    isi: letterText(d, m, jenis),
    sentAt: '',
    status: 'New',
    step: -1,
    history: [],
  }
  d.letters.push(letter)
  pushHistory(d, letter, 'Create', note)
  return letter
}

export function syncLetters(d: Data, m: Mapa) {
  const have = new Set(lettersOf(d, m.id).map((l) => l.jenis))
  return ['SPA', 'SPPA'].filter((jenis) => !have.has(jenis)).map((jenis) => addLetter(d, m, jenis, `Draft otomatis, ${m.nomor} Approved`))
}
