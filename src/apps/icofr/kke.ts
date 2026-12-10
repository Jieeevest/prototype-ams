import { nowStamp } from '../../lib/format'
import { currentRole } from '../../lib/store'
import { pushHistory } from '../../lib/workflow'
import type { Data } from './data'
import type { Kke, Kkpa, Mapa, MapaControl } from './data/types'
import { inScopeOf, kesiapan, toeBlockReason } from './kesiapan'

export const isEffective = (hasil?: string | null) => hasil === 'Efektif' || hasil === 'Remediated'

export const isTester = (d: Data) => ['ATA', 'KTA'].includes(currentRole(d))

export const TESTER_ONLY = 'This action is for ATA or KTA. Switch role in the top bar.'

export const mapaControlOf = (d: Data, kkpa: Pick<Kkpa, 'mapa'>, ctl: string): Partial<MapaControl> =>
  d.mapa.find((m) => m.id === kkpa.mapa)?.controls.find((c) => c.ctl === ctl) ?? {}

export const controlOf = (d: Data, id: string) => d.controls.find((c) => c.id === id)

export const canGenerateToe = (tod: Kke) => tod.kind === 'ToD' && tod.toeGenerated !== 'Ya' && !toeBlockReason(tod)

export const kkesOf = (d: Data, kkpaId: string, kind?: string) => d.kke.filter((k) => k.kkpa === kkpaId && (!kind || k.kind === kind))

export const activeOnly = (kkes: Kke[]) => kkes.filter((k) => k.status !== 'Canceled')

export const wpNo = (kkpa: Pick<Kkpa, 'nomor' | 'controls'>, ctl: string) =>
  `${kkpa.nomor.replace(/^KKPA\//, 'WP/')}-${String(kkpa.controls.indexOf(ctl) + 1).padStart(2, '0')}`

export function workingPaperOf(d: Data, kkpa: Kkpa, ctl: string) {
  const stage = (kind: string) => activeOnly(kkesOf(d, kkpa.id, kind)).filter((e) => e.ctl === ctl).at(-1)
  return { no: wpNo(kkpa, ctl), ctl, tod: stage('ToD'), toe: stage('ToE') }
}

export const DCP_REPORTS = [
  {
    id: 'LK-Q3',
    nama: 'Laporan Keuangan Konsolidasian Triwulan III',
    short: 'LK Triwulan III',
    pjd: 'Finance & Management Accounting Group',
    milestone: 'Pengujian DCP Laporan Kwartal Keuangan Tahunan',
  },
  { id: 'LT-FY', nama: 'Laporan Tahunan', short: 'Laporan Tahunan', pjd: 'Corporate Secretary', milestone: 'Pengujian DCP Laporan Tahunan' },
]

// A DCP project from before the one-report-per-project change has no laporan; the migration gives it the first report.
export const dcpReportOf = (d: Pick<Data, 'projects' | 'mapa'>, mapaId?: string) => {
  const project = d.projects.find((p) => p.id === d.mapa.find((m) => m.id === mapaId)?.project)
  return DCP_REPORTS.find((r) => r.id === project?.laporan) ?? DCP_REPORTS[0]
}

export const dcpLaporan = (report: (typeof DCP_REPORTS)[number], year: string) => ({ id: report.id, nama: `${report.nama} ${year}`, pjd: report.pjd })

const dcpSeed = (year: string, report: (typeof DCP_REPORTS)[number]) => ({
  laporan: [dcpLaporan(report, year)],
  kontributor: [
    { unit: 'Divisi Akuntansi Keuangan', checklist: '', subsertifikasi: '' },
    { unit: 'Divisi Manajemen Risiko Kredit', checklist: '', subsertifikasi: '' },
    { unit: 'Divisi Treasury', checklist: '', subsertifikasi: '' },
  ],
  cells: {},
})

function addTod(d: Data, k: Kkpa, ctl: string) {
  const kke: Kke = {
    id: nextKkeId(d, 'ToD'),
    kind: 'ToD',
    kkpa: k.id,
    ctl,
    ata: String(mapaControlOf(d, k, ctl).auditor || k.ata),
    keyControl: 'Ya',
    points: ['', '', '', '', '', ''],
    sample: 1,
    walkthrough: '',
    hasil: 'Belum Diuji',
    status: 'New',
    step: -1,
    history: [],
    docs: [],
    toeGenerated: 'Tidak',
  }
  if (k.tipePengujian === 'Remediasi') {
    const kkptId = (k.remediasi as Record<string, string> | undefined)?.[ctl]
    const kkpt = d.kkpt.find((t) => t.id === kkptId)
    kke.rem = {
      kkpt: kkptId,
      observasi: kkpt?.kondisi ?? '',
      rekomendasi: (d.rekomendasi ?? []).filter((r) => r.kkpt === kkptId).map((r) => r.uraian).join(' '),
      status: '',
      bukti: '',
      kesimpulan: '',
    }
  }
  d.kke.push(kke)
  return kke.id
}

const untouched = (e: Kke) => e.status === 'New' && !e.history.length && e.hasil === 'Belum Diuji'

const toeDirect = (d: Data, k: Kkpa, ctl: string) => {
  const info = kesiapan(d, k.mapa, ctl)
  return info.status === 'Siap TOE' && !info.position.some((p) => p.label === 'ToD Lini 3' && p.value !== 'belum ada')
}

export function syncWorkingPapers(d: Data, k: Kkpa) {
  const dcp = k.tipePengujian === 'DCP'
  const year = k.periode?.match(/\d{4}/)?.[0] ?? ''
  const ata = (ctl: string) => String(mapaControlOf(d, k, ctl).auditor || k.ata)
  if (!dcp)
    for (const tod of activeOnly(kkesOf(d, k.id, 'ToD')).filter(untouched)) {
      if (!toeDirect(d, k, tod.ctl)) continue
      tod.status = 'Canceled'
      tod.history.unshift({ at: nowStamp(), role: 'System', user: 'System', action: 'Cancel ToD', note: 'Siklus baru dengan TOD Lini 2 efektif: langsung ToE.' })
    }
  return k.controls
    .filter((ctl) => !activeOnly(kkesOf(d, k.id)).some((e) => e.ctl === ctl))
    .map((ctl) => {
      const id = dcp
        ? generateToe(d, k.id, ctl, ata(ctl), { dcp: dcpSeed(year, dcpReportOf(d, k.mapa)), sumberPopulasi: 'Report Sistem' } as Partial<Kke>)
        : toeDirect(d, k, ctl)
          ? generateToe(d, k.id, ctl, ata(ctl))
          : addTod(d, k, ctl)
      if ((k.ctlStatus[ctl] || 'New') === 'New') k.ctlStatus[ctl] = 'In Progress'
      return id
    })
}

export function syncKkpa(d: Data, mapa: Mapa) {
  const inScope = inScopeOf(mapa)
  let kkpa = d.kkpa.find((k) => k.mapa === mapa.id)
  if (!kkpa) {
    const project = d.projects.find((p) => p.id === mapa.project)
    kkpa = {
      id: `KKPA-${mapa.id.replace(/^MAPA-/, '')}`,
      nomor: mapa.nomor.replace(/^MAPA\//, 'KKPA/'),
      mapa: mapa.id,
      name: `KKPA ${project?.name ?? mapa.nomor}`,
      uraian: `Pengujian ${mapa.tipePengujian === 'DCP' ? 'DCP' : 'ToD dan ToE'} atas seluruh kontrol In Scope ${mapa.nomor}.`,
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
  if (added.length && kkpa.history.length > 1) pushHistory(d, kkpa, 'Kontrol ditambahkan dari MAPA', added.length > 5 ? `${added.length} kontrol` : added.join(', '))
  const papers = syncWorkingPapers(d, kkpa)
  return { kkpa, added, papers }
}

export function nextKkeId(d: Data, kind: 'ToD' | 'ToE') {
  const prefix = kind === 'ToD' ? 'TOD-' : 'TOE-'
  let n = d.kke.filter((k) => k.kind === kind).length + 1
  while (d.kke.some((k) => k.id === prefix + String(n).padStart(4, '0'))) n++
  return prefix + String(n).padStart(4, '0')
}

export function generateToeFrom(d: Data, todId: string) {
  const tod = d.kke.find((k) => k.id === todId)
  if (!tod) return undefined
  return generateToe(d, tod.kkpa, tod.ctl, tod.ata)
}

export function generateToe(d: Data, kkpaId: string, ctl: string, ata: string, extra: Partial<Kke> = {}) {
  const control = controlOf(d, ctl)
  const id = nextKkeId(d, 'ToE')
  const kkpa = d.kkpa.find((k) => k.id === kkpaId)
  const plan = kkpa ? mapaControlOf(d, kkpa, ctl).plan : undefined
  const fromPlan = plan ? { uraianPopulasi: plan.populasi, kriteriaSampel: plan.kriteria, dokumenPendukung: plan.dokumen } : {}
  d.kke.push({
    ...fromPlan,
    id,
    kind: 'ToE',
    kkpa: kkpaId,
    ctl,
    ata,
    populasi: 0,
    teknikSampling: '',
    teknikPengujian: control?.testMethods?.[0] ?? 'Inspeksi',
    lokasi: [],
    interim: { sampel: 0, bermasalah: 0 },
    ye: { sampel: 0, bermasalah: 0 },
    hasil: 'Belum Diuji',
    status: 'New',
    step: -1,
    history: [],
    ...extra,
  })
  const tod = d.kke.find((k) => k.kind === 'ToD' && k.kkpa === kkpaId && k.ctl === ctl && k.status !== 'Canceled')
  if (tod) tod.toeGenerated = 'Ya'
  return id
}
