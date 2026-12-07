import type { NavSection } from '../../components/shell/nav'

type Stage = 'Planning' | 'Fieldwork' | 'Follow-up' | 'Library and reference'

interface Module {
  slug: string
  label: string
  full?: string
  meaning: string
  icon: string
  stage: Stage
}

export const MODULES: Module[] = [
  { slug: 'au', label: 'Audit Universe', meaning: 'Processes and IT assets', icon: 'nv-universe', stage: 'Planning' },
  { slug: 'pat', label: 'PAT', full: 'Perencanaan Audit Tahunan', meaning: 'Annual plan', icon: 'nv-plan', stage: 'Planning' },
  { slug: 'mapa', label: 'MAPA', full: 'Memorandum Analisis Perencanaan Audit', meaning: 'Planning memo', icon: 'nv-memo', stage: 'Fieldwork' },
  { slug: 'kkpa', label: 'KKPA', full: 'Kertas Kerja Pelaksanaan Audit', meaning: 'Control testing', icon: 'nv-test', stage: 'Fieldwork' },
  { slug: 'kkpt', label: 'KKPT', full: 'Kertas Kerja Pengembangan Temuan', meaning: 'Finding papers', icon: 'nv-finding', stage: 'Fieldwork' },
  { slug: 'lha', label: 'LHA', full: 'Laporan Hasil Audit', meaning: 'Audit report', icon: 'nv-report', stage: 'Fieldwork' },
  { slug: 'rpm', label: 'RPM', full: 'Realisasi Perbaikan Manajemen', meaning: 'Action plans', icon: 'nv-action', stage: 'Follow-up' },
  { slug: 'ref', label: 'Master Data', meaning: 'Risks, controls, assets', icon: 'nv-data', stage: 'Library and reference' },
]

const LIBRARY = [{ slug: 'chains', label: 'Approval Chains', meaning: 'Who approves what', icon: 'nv-approve' }]

const STAGE_STEP: Partial<Record<Stage, number>> = { Planning: 1, Fieldwork: 2, 'Follow-up': 3 }

const STAGES: Stage[] = ['Planning', 'Fieldwork', 'Follow-up', 'Library and reference']

export const NAV: NavSection[] = [
  { title: 'Workspace', items: [{ href: '/it/dashboard', label: 'Dashboard', icon: 'nv-dash', meaning: 'Where every document stands' }] },
  ...STAGES.map((stage) => ({
    title: stage,
    step: STAGE_STEP[stage],
    items: [
      ...MODULES.filter((m) => m.stage === stage).map((m) => ({ href: `/it/${m.slug}`, label: m.label, full: m.full, icon: m.icon, meaning: m.meaning })),
      ...(stage === 'Library and reference'
        ? LIBRARY.map((m) => ({ href: `/it/${m.slug}`, label: m.label, icon: m.icon, meaning: m.meaning }))
        : []),
    ],
  })),
]
