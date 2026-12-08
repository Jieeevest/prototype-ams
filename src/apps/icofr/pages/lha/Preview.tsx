import { DocSheet } from '../../../../components/ui/Doc'
import { formatDate } from '../../../../lib/format'
import { useData } from '../../data'
import type { Lha } from '../../data/types'
import { exitOfMapa } from '../../exitMeeting'
import { kkpeLevel } from '../../ptd'
import { DISCLAIMER, attachments, findingsOf, kkpesOfMapa } from './model'

export function LhaPreview({ l, watermark }: { l: Lha; watermark?: string }) {
  const d = useData()
  const mapa = d.mapa.find((m) => m.id === l.mapa)
  const sections = l.sections ?? {}
  const sha = l.sha
  const lines = (tipe?: string) => findingsOf(d, l, tipe).map((k) => `${k.id}: ${k.name}`)
  const parts: Array<[string, string | undefined]> = [
    ['I. Ruang Lingkup Pengujian', sections.ruangLingkup],
    ['II. Pendekatan dan Tahapan Pengujian', sections.pendekatan],
    ['III. Ringkasan Eksekutif', sections.ringkasan],
  ]
  if (l.tipe === 'DCP') {
    parts.push([
      'Rincian Hasil Pengujian DCP Yang Tidak Efektif',
      [sections.rincianDcp, ...lines()].filter(Boolean).join('\n'),
    ])
  } else {
    parts.push(
      ['IV. Rincian Hasil Pengujian Rancangan Pengendalian Yang Tidak Efektif', lines('OD').join('\n')],
      ['V. Rincian Hasil Pengujian Operasi Pengendalian Yang Tidak Efektif', lines('OE').join('\n')],
    )
  }
  if (l.tipe === 'Year-End')
    parts.push(
      ['Tingkat Defisiensi', kkpesOfMapa(d, l.mapa).map((k) => `${k.id} ${kkpeLevel(k) ?? '-'}`).join('; ')],
      ['Asumsi dan Limitasi', sections.asumsi],
      ['Hasil Remediasi', sections.hasilRemediasi],
      ['Kendala, Hambatan dan Langkah Selanjutnya', sections.kendala],
      ['Daftar Lampiran', attachments(d, l).map((a) => `${a.no} ${a.name}`).join('\n')],
    )
  if (l.tipe !== 'Interim')
    parts.push([
      'Surat Hasil Audit',
      `Kepada ${sha?.dituju || '-'}, periode ${sha?.periode || '-'}, exit meeting ${formatDate(exitOfMapa(d, l.mapa)?.tanggal)}. ${sha?.tujuan ?? ''}`,
    ])
  parts.push(['Penafian', DISCLAIMER])
  return (
    <DocSheet
      title={`LAPORAN HASIL AUDIT ${(l.tipe === 'DCP' ? 'DCP' : `ICoFR NON-DCP ${l.tipe}`).toUpperCase()}`}
      sub={`${l.nomor}${l.tahap ? ` (${l.tahap})` : ''}\n${mapa?.name ?? ''}`}
      parts={parts.map(([title, body]) => ({ title, body: body || '-' }))}
      foot={`Dokumen pratinjau prototipe. ${l.dio ? `Nomor Surat DiO ${l.dio}` : 'Belum dikirim ke DiO'}`}
      watermark={watermark}
    />
  )
}
