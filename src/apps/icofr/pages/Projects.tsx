import { useState } from 'react'
import { Link } from 'react-aria-components'
import { Button, LinkButton } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Icon } from '../../../components/ui/Icon'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { Tag } from '../../../components/ui/Tag'
import { toast } from '../../../components/ui/Toast'
import { cx } from '../../../lib/cx'
import { formatDate } from '../../../lib/format'
import { currentRole } from '../../../lib/store'
import { useData } from '../data'
import type { Pat, Project } from '../data/types'
import { elapsedPercent, names } from '../lookups'
import { KindMark, NON_PAT_KIND, mapaOfProject, useActiveProject } from '../project'
import { CreateProjectDialog } from './pat/dialogs'

const KIND_ORDER = ['Interim', 'Year-End', 'DCP', NON_PAT_KIND]

const patOpen = (pat: Pat) => !(pat.status === 'New' || pat.status === 'Rejected' || (pat.status === 'In Review' && pat.step === 0))

function SourceDialog({ onPick, onClose }: { onPick: (pat?: Pat) => void; onClose: () => void }) {
  const d = useData()
  const [source, setSource] = useState<'PAT' | 'Non-PAT'>('PAT')
  const pats = d.pat.filter(patOpen).sort((a, b) => b.periode.localeCompare(a.periode))
  const [patId, setPatId] = useState(pats[0]?.id ?? '')
  const pat = pats.find((p) => p.id === patId)
  return (
    <Dialog
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title="Create Project"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button isDisabled={source === 'PAT' && !pat} onPress={() => onPick(source === 'PAT' ? pat : undefined)}>
            Continue
          </Button>
        </>
      )}
    >
      <Select
        label="Project source"
        isRequired
        size="md"
        items={[
          { id: 'PAT', label: 'PAT: Interim, Year-End or DCP from an annual plan' },
          { id: 'Non-PAT', label: `Non-PAT: ${NON_PAT_KIND} outside the annual plan` },
        ]}
        value={source}
        onChange={(k) => setSource(k === 'Non-PAT' ? 'Non-PAT' : 'PAT')}
      />
      {source === 'PAT' && (
        <Select
          label="PAT"
          isRequired
          size="md"
          items={pats.map((p) => ({ id: p.id, label: `${p.nomor} · ${p.periode}` }))}
          value={patId || null}
          onChange={(k) => setPatId(String(k ?? ''))}
          description="Only PATs the Kepala Divisi ASQ has validated."
        />
      )}
      {source === 'Non-PAT' && (
        <Callout>A Non-PAT project needs a basis of assignment, such as a memo or request letter, and picks its scope straight from the Audit Universe.</Callout>
      )}
    </Dialog>
  )
}

function ProjectCard({ project, active }: { project: Project; active: boolean }) {
  const d = useData()
  const mapa = mapaOfProject(d, project.id)
  const own = (rec: { mapa?: string | null }) => !!mapa && rec.mapa === mapa.id
  const closed = mapa?.status === 'Closed'
  const pct = closed ? 100 : (elapsedPercent(mapa?.start, mapa?.end) ?? 0)
  const stats: Array<[string, number]> = [
    ['KKPA', d.kkpa.filter(own).length],
    ['Defisiensi', d.kkpt.filter(own).length],
    ['LHA', d.lha.filter(own).length],
  ]
  return (
    <Link
      href={mapa ? `/icofr/mapa/${mapa.id}` : project.pat ? `/icofr/pat/${project.pat}` : '/icofr/projects'}
      aria-label={`${project.name}${active ? ', project aktif' : ''}`}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'flex flex-col gap-4 p-5 rounded-2xl border bg-white text-ink no-underline outline-none transition-[border-color,box-shadow] duration-200',
          active ? 'border-brand-600' : isHovered ? 'border-brand-300' : 'border-line',
          isHovered ? 'shadow-pop' : 'shadow-card',
          active && 'ring-1 ring-brand-600',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      <span className="flex items-start gap-3">
        <KindMark kind={project.kind} />
        <span className="flex-1 min-w-0 flex flex-col">
          <span className="flex items-center gap-2">
            <b className="text-16 leading-[24px] font-semibold">
              {project.kind} {project.tahun}
            </b>
            {active && <span className="inline-flex items-center h-5 px-1.5 rounded-md bg-brand-600 text-white text-10 font-semibold">Aktif</span>}
            {!project.pat && <Tag label="Non-PAT" size="sm" />}
          </span>
          {project.dasar && (
            <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
              {project.dasar.nomor} · {project.dasar.pemohon}
            </span>
          )}
          <span className="text-12 leading-[18px] text-gray-700">{mapa ? mapa.nomor : 'Belum ada MAPA'}</span>
        </span>
        {mapa && <StatusPill label={mapa.status} size="sm" />}
      </span>
      {mapa && (
        <span className="flex flex-col gap-1.5">
          <span className="flex items-center justify-between gap-2 text-12 leading-[18px] text-gray-700">
            <span>
              {formatDate(mapa.start)} – {formatDate(mapa.end)}
            </span>
            <span className="tabular-nums">{pct}%</span>
          </span>
          <span aria-hidden className="block h-1.5 rounded-full bg-line overflow-hidden">
            <span className={cx('block h-full rounded-full', closed ? 'bg-green-600' : 'bg-brand-600')} style={{ width: `${pct}%` }} />
          </span>
        </span>
      )}
      <span className="grid grid-cols-3 gap-2 pt-3 border-t border-t-line">
        {stats.map(([label, n]) => (
          <span key={label} className="flex flex-col min-w-0">
            <b className="text-16 leading-[24px] font-semibold tabular-nums">{n}</b>
            <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">{label}</span>
          </span>
        ))}
      </span>
    </Link>
  )
}

export function Projects() {
  const d = useData()
  const n = names(d)
  const active = useActiveProject(d)
  const years = [...new Set(d.projects.map((p) => p.tahun))].sort((a, b) => b.localeCompare(a))
  const [dialog, setDialog] = useState<null | 'source' | { pat?: Pat }>(null)
  const start = () => {
    if (currentRole(d) !== 'HOA') return toast({ tone: 'err', message: 'The KTA/Admin of the HOA division creates projects. Switch role in the top bar.' })
    setDialog('source')
  }
  return (
    <ListPage
      kicker="1 · Planning"
      title="Projects"
      sub={`Setiap PAT dijalankan sebagai project Interim, Year-End dan DCP; penugasan di luar PAT menjadi project Non-PAT (${NON_PAT_KIND}). Satu project punya satu MAPA; KKPA, Matriks Defisiensi, PTD dan LHA mengikuti MAPA itu.`}
      actions={
        <>
          <LinkButton variant="secondary" href="/icofr/pat" icon={<Icon name="calendar" size={20} />}>
            Open PAT
          </LinkButton>
          <Button icon={<Icon name="plus" size={20} />} onPress={start}>
            Create Project
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-8">
        {years.map((year) => {
          const projects = d.projects
            .filter((p) => p.tahun === year)
            .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
          const pats = [...new Set(projects.map((p) => p.pat).filter((id): id is string => !!id))]
          const sources = [...pats.map((id) => n.patNo(id)), ...(projects.some((p) => !p.pat) ? ['Non-PAT'] : [])]
          return (
            <section key={year} aria-label={`Project ${year}`} className="flex flex-col gap-3">
              <div className="flex items-baseline gap-3">
                <h2 className="m-0 text-20 leading-[28px] font-semibold">{year}</h2>
                <span className="text-12 leading-[18px] text-gray-700">{sources.join(' · ')}</span>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
                {projects.map((p) => (
                  <ProjectCard key={p.id} project={p} active={p.id === active?.id} />
                ))}
              </div>
            </section>
          )
        })}
      </div>
      {dialog === 'source' && <SourceDialog onClose={() => setDialog(null)} onPick={(pat) => setDialog({ pat })} />}
      {dialog && dialog !== 'source' && <CreateProjectDialog pat={dialog.pat} onClose={() => setDialog(null)} />}
    </ListPage>
  )
}
