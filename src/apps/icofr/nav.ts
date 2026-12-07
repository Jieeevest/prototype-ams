import type { ReactNode } from 'react'
import type { NavSection } from '../../components/shell/nav'

export const navFor = (projectKind?: string, picker?: ReactNode): NavSection[] => [
  {
    title: 'Workspace',
    items: [
      { href: '/icofr/dashboard', label: 'Dashboard', icon: 'nv-dash', meaning: 'Cycle overview' },
      { href: '/icofr/inbox', label: 'My Approvals', icon: 'nv-approve', meaning: 'Waiting for you' },
    ],
  },
  {
    title: 'Planning',
    step: 1,
    items: [
      { href: '/icofr/au', label: 'Audit Universe', icon: 'nv-universe', meaning: 'Auditable cycles' },
      { href: '/icofr/scoping', label: 'Scoping Evaluation', icon: 'scale', meaning: 'Lini 2 scoping review' },
      { href: '/icofr/pat', label: 'PAT', full: 'Perencanaan Audit Tahunan', icon: 'nv-plan', meaning: 'Annual plan' },
    ],
  },
  {
    title: 'Fieldwork',
    step: 2,
    items: [
      {
        href: '/icofr/projects',
        label: 'EWP',
        full: 'Projects: Interim, Year-End, DCP, Special Review',
        icon: 'nv-panel',
        meaning: 'Audit projects and their working papers',
        picker,
        children: [
          { href: '/icofr/mapa', label: 'MAPA', full: 'Memorandum Analisis Perencanaan Audit', icon: 'nv-memo', meaning: 'Planning memo' },
          { href: '/icofr/kesiapan', label: 'Kesiapan Uji', full: 'Cek Kesiapan Pengujian Kontrol', icon: 'nv-gauge', meaning: 'Test readiness' },
          { href: '/icofr/kkpa', label: 'KKPA', full: 'Kertas Kerja Pelaksanaan Audit', icon: 'nv-test', meaning: 'Control testing' },
          { href: '/icofr/kkpt', label: 'Matriks Defisiensi', full: 'Matriks Defisiensi dan RPM', icon: 'nv-finding', meaning: 'Deficiency matrix and RPM' },
          ...(!projectKind || projectKind === 'Year-End'
            ? [{ href: '/icofr/ptd', label: 'PTD', full: 'Penentuan Tingkat Defisiensi', icon: 'nv-gauge', meaning: 'Severity rating' }]
            : []),
          { href: '/icofr/lha', label: 'LHA', full: 'Laporan Hasil Audit', icon: 'nv-report', meaning: 'Audit report' },
        ],
      },
    ],
  },
  {
    title: 'Supporting Modules',
    items: [
      { href: '/icofr/letters', label: 'Letters', full: 'Surat Penugasan (SPA, SPPA, Daftar Permintaan Data)', icon: 'send', meaning: 'SPA, SPPA, data request' },
      { href: '/icofr/meeting', label: 'Meetings', full: 'Briefing, entrance meeting, dan rapat lain', icon: 'nv-meeting', meaning: 'Meeting minutes' },
      { href: '/icofr/exit-meeting', label: 'Exit Meeting', icon: 'users', meaning: 'Results with the auditee' },
    ],
  },
  {
    title: 'Follow-up',
    step: 3,
    items: [
      { href: '/icofr/rpm', label: 'Recommendations', icon: 'nv-action', meaning: 'Action plans' },
      { href: '/icofr/rpm/monitoring', label: 'Monitoring', icon: 'nv-pulse', meaning: 'Remediation' },
      { href: '/icofr/distribusi', label: 'Distribusi LHA', full: 'Distribusi Laporan Hasil Audit', icon: 'nv-auditee', meaning: 'Report delivery' },
    ],
  },
  {
    title: 'Library and reference',
    items: [
      { href: '/icofr/catalog', label: 'Catalog', icon: 'nv-archive', meaning: 'Final documents' },
      { href: '/icofr/trace', label: 'Traceability', icon: 'nv-trace', meaning: 'Cycle to action' },
      { href: '/icofr/itgc', label: 'ITGC Linkage', full: 'Information Technology General Control', icon: 'nv-itgc', meaning: 'IT dependencies' },
      { href: '/icofr/ref', label: 'Master Data', icon: 'nv-data', meaning: 'Cycles, controls' },
      { href: '/icofr/audit-trail', label: 'Audit Trail', icon: 'nv-log', meaning: 'User activity' },
    ],
  },
]

export const NAV = navFor()

const ALIASES: Record<string, string> = {
  '/icofr/kke': '/icofr/kkpa',
  '/icofr/kkpe': '/icofr/ptd',
  '/icofr/ap': '/icofr/rpm',
  '/icofr/verif': '/icofr/rpm',
  '/icofr/ndpr': '/icofr/rpm',
}

export function navPath(path: string) {
  for (const [from, to] of Object.entries(ALIASES)) if (path.startsWith(`${from}/`)) return to + path.slice(from.length)
  return path
}

export function skeletonOf(path: string) {
  const parts = path.split('/').filter(Boolean).slice(1)
  if (parts[0] === 'dashboard' || parts[0] === 'dashboards' || parts.join('/') === 'rpm/monitoring') return 'dashboard'
  if (parts[0] === 'ref') return parts.length > 2 ? 'record' : 'list'
  return parts.length > 1 ? 'record' : 'list'
}
