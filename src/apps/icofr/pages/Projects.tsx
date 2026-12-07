import { useState } from 'react'
import { Link } from 'react-aria-components'
import { Button } from '../../../components/ui/Button'
import { DocLink } from '../../../components/ui/Detail'
import { Icon } from '../../../components/ui/Icon'
import { ListPage } from '../../../components/ui/PageHeader'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { Tag } from '../../../components/ui/Tag'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { cx } from '../../../lib/cx'
import { formatDate } from '../../../lib/format'
import { currentRole } from '../../../lib/store'
import { useData } from '../data'
import type { Project } from '../data/types'
import { elapsedPercent, ktaNames, names } from '../lookups'
import { NON_PAT_KIND, mapaOfProject, scopingOfProject, setActiveProject, useActiveProject } from '../project'
import { needsSelection, seleksiOf } from '../seleksi'
import { CreateProjectDialog } from './pat/dialogs'

const KIND_ORDER = ['Interim', 'Year-End', 'DCP', NON_PAT_KIND]

type StageState = 'done' | 'current' | 'todo'

const STAGE_TEXT: Record<StageState, string> = { done: 'selesai', current: 'berjalan', todo: 'belum mulai' }

const stateOf = (status: string | undefined, done: string[]): StageState => (!status ? 'todo' : done.includes(status) ? 'done' : 'current')

function ProjectCard({ project, active }: { project: Project; active: boolean }) {
  const d = useData()
  const n = names(d)
  const mapa = mapaOfProject(d, project.id)
  const scoping = scopingOfProject(d, project)
  const kkpa = d.kkpa.find((k) => k.mapa === mapa?.id)
  const sel = seleksiOf(d, mapa?.id)
  const ptd = d.ptd.find((x) => x.mapa === mapa?.id)
  const lha = d.lha.find((x) => x.mapa === mapa?.id)
  const deficiencies = d.kkpt.filter((t) => !!mapa && t.mapa === mapa.id).length
  const closed = mapa?.status === 'Closed'
  const pct = closed ? 100 : (elapsedPercent(mapa?.start, mapa?.end) ?? 0)
  const wpTotal = kkpa?.controls.length ?? 0
  const wpDone = kkpa ? kkpa.controls.filter((c) => kkpa.ctlStatus[c] === 'ToE Approved').length : 0
  const finished = ['Approved', 'Closed']
  const stages: Array<[string, StageState]> = [
    ['MAPA', stateOf(mapa?.status, finished)],
    ...(mapa && !needsSelection(mapa) ? [] : [['Pemilihan uji', stateOf(sel?.status, finished)] as [string, StageState]]),
    [wpTotal ? `WP ${wpDone}/${wpTotal}` : 'Working paper', !wpTotal ? 'todo' : wpDone === wpTotal ? 'done' : 'current'],
    ...(project.kind === 'Year-End' ? [['PTD', stateOf(ptd?.status, finished)] as [string, StageState]] : []),
    ['LHA', stateOf(lha?.status, finished)],
  ]
  const source = project.pat ? n.patNo(project.pat) : 'Non-PAT'
  const current = stages.find(([, state]) => state !== 'done')
  const doneCount = stages.filter(([, state]) => state === 'done').length
  return (
    <article
      aria-label={project.name}
      className={cx(
        'relative flex flex-col bg-white rounded-2xl border font-sans text-ink transition-[border-color,box-shadow] duration-200 shadow-card hover:shadow-pop has-[a:focus-visible]:shadow-focus',
        'border-line hover:border-gray-400',
      )}
    >
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0 text-12 leading-[18px] font-medium tracking-[.04em] uppercase text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
            {project.kind} · {source}
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            {active && <Tag label="Aktif" tone="blue" size="sm" />}
            {mapa ? <StatusPill label={mapa.status} size="sm" /> : <Tag label="Belum ada MAPA" size="sm" />}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 min-w-0">
          <Link
            href={mapa ? `/icofr/mapa/${mapa.id}` : project.pat ? `/icofr/pat/${project.pat}` : '/icofr/projects'}
            className="text-18 leading-[26px] font-semibold text-ink no-underline outline-none after:content-[''] after:absolute after:inset-0 after:z-1 after:rounded-2xl"
          >
            {project.name}
          </Link>
          <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
            {project.dasar ? `${project.dasar.nomor} · ${project.dasar.pemohon}` : (mapa?.nomor ?? project.nomor)}
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-12 leading-[18px]">
            <span className="text-gray-700">
              Tahap: <b className="font-semibold text-ink">{current ? current[0] : 'Selesai'}</b>
            </span>
            <span className="text-gray-700 tabular-nums">
              {doneCount}/{stages.length} tahap
            </span>
          </div>
          <ol aria-label="Tahapan project" className="m-0 p-0 list-none flex gap-1">
            {stages.map(([label, state]) => (
              <li
                key={label}
                title={`${label}: ${STAGE_TEXT[state]}`}
                className={cx('flex-1 h-1.5 rounded-full', state === 'done' ? 'bg-green-600' : state === 'current' ? 'bg-brand-600' : 'bg-line')}
              >
                <span className="sr-only">
                  {label}: {STAGE_TEXT[state]}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <dl className="m-0 grid grid-cols-[56px_minmax(0,1fr)] gap-x-3 gap-y-1 text-12 leading-[18px]">
          <dt className="text-gray-700">Periode</dt>
          <dd className="m-0">
            {mapa ? (
              <>
                {formatDate(mapa.start)} – {formatDate(mapa.end)} <span className="text-gray-700 tabular-nums">· {closed ? 'selesai' : `${pct}% waktu berjalan`}</span>
              </>
            ) : (
              '-'
            )}
          </dd>
          <dt className="text-gray-700">KTA</dt>
          <dd className="m-0 overflow-hidden text-ellipsis whitespace-nowrap">{mapa ? ktaNames(d, mapa) : '-'}</dd>
          <dt className="text-gray-700">ERL</dt>
          <dd className="m-0 flex flex-wrap items-center gap-1.5">
            {scoping.erl ? (
              <span className="relative z-2">
                <DocLink href={`/icofr/scoping/${scoping.erl.id}`}>{scoping.erl.nomor}</DocLink>
              </span>
            ) : (
              'Belum ada'
            )}
            {scoping.stale && <Tag label="Stale" tone="amber" size="sm" />}
          </dd>
        </dl>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 px-5 py-3 border-t border-t-line text-12 leading-[18px] text-gray-700">
        <span>
          <b className="text-ink tabular-nums">{deficiencies}</b> defisiensi
        </span>
        {active ? (
          <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
            <Icon name="check" size={14} />
            Project aktif
          </span>
        ) : (
          <span className="relative z-2">
            <Button size="sm" variant="ghost" onPress={() => setActiveProject(project.id)}>
              Set as active
            </Button>
          </span>
        )}
      </div>
    </article>
  )
}

const ALL = 'all'

const NO_MAPA = 'Belum ada MAPA'

export function Projects() {
  const d = useData()
  const n = names(d)
  const active = useActiveProject(d)
  const years = [...new Set(d.projects.map((p) => p.tahun))].sort((a, b) => b.localeCompare(a))
  const defaults = { year: active?.tahun ?? years[0] ?? ALL, source: ALL, kind: ALL, status: ALL, q: '' }
  const [f, setF] = useState(defaults)
  const set = (key: keyof typeof defaults) => (v: unknown) => setF((x) => ({ ...x, [key]: v == null ? ALL : String(v) }))
  const [creating, setCreating] = useState(false)
  const start = () => {
    if (!['HOA', 'KTA'].includes(currentRole(d))) return toast({ tone: 'err', message: 'HOA or the KTA creates projects. Switch role in the top bar.' })
    setCreating(true)
  }
  const statusOf = (p: Project) => mapaOfProject(d, p.id)?.status ?? NO_MAPA
  const inYear = d.projects.filter((p) => f.year === ALL || p.tahun === f.year)
  const sources = [...new Set(inYear.map((p) => p.pat ?? 'non-pat'))]
  const statuses = [...new Set(d.projects.map(statusOf))]
  const q = f.q.trim().toLowerCase()
  const shown = inYear
    .filter((p) => f.source === ALL || (p.pat ?? 'non-pat') === f.source)
    .filter((p) => f.kind === ALL || p.kind === f.kind)
    .filter((p) => f.status === ALL || statusOf(p) === f.status)
    .filter((p) => !q || [p.name, p.kind, p.tahun, mapaOfProject(d, p.id)?.nomor, p.dasar?.nomor, p.dasar?.pemohon].some((v) => v?.toLowerCase().includes(q)))
    .sort((a, b) => b.tahun.localeCompare(a.tahun) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
  const dirty = (Object.keys(defaults) as Array<keyof typeof defaults>).some((k) => f[k] !== defaults[k])
  return (
    <ListPage
      title="EWP · Projects"
      sub="Satu project, satu MAPA. Project dibuat dari PAT atau sebagai penugasan Non-PAT."
      actions={
        <Button icon={<Icon name="plus" size={20} />} onPress={start}>
          Create Project
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        <div role="search" aria-label="Filter projects" className="flex flex-col gap-3 p-4 rounded-2xl border border-line bg-white font-sans">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 items-end">
            <Select
              label="Tahun Project"
              size="md"
              items={[...years.map((y) => ({ id: y, label: y })), { id: ALL, label: 'All years' }]}
              value={f.year}
              onChange={(v) => setF((x) => ({ ...x, year: v == null ? ALL : String(v), source: ALL }))}
            />
            <Select
              label="Source"
              size="md"
              items={[{ id: ALL, label: 'All sources' }, ...sources.map((s) => ({ id: s, label: s === 'non-pat' ? 'Non-PAT' : n.patNo(s) }))]}
              value={f.source}
              onChange={set('source')}
            />
            <Select
              label="Kind"
              size="md"
              items={[{ id: ALL, label: 'All kinds' }, ...KIND_ORDER.map((k) => ({ id: k, label: k }))]}
              value={f.kind}
              onChange={set('kind')}
            />
            <Select
              label="MAPA status"
              size="md"
              items={[{ id: ALL, label: 'All statuses' }, ...statuses.map((s) => ({ id: s, label: s }))]}
              value={f.status}
              onChange={set('status')}
            />
            <TextField label="Search" size="md" placeholder="Name, MAPA number, basis" value={f.q} onChange={set('q')} />
          </div>
          <div className="flex items-center gap-3 text-12 leading-[18px] text-gray-700">
            <span aria-live="polite">
              {shown.length} of {d.projects.length} projects
            </span>
            {dirty && (
              <Button size="sm" variant="ghost" onPress={() => setF(defaults)}>
                Reset filters
              </Button>
            )}
          </div>
        </div>
        {shown.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
            {shown.map((p) => (
              <ProjectCard key={p.id} project={p} active={p.id === active?.id} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-12 rounded-2xl border border-dashed border-line-strong text-center font-sans">
            <span className="text-14 leading-[20px] text-ink">No project matches these filters.</span>
            <Button size="sm" variant="secondary" onPress={() => setF(defaults)}>
              Reset filters
            </Button>
          </div>
        )}
      </div>
      {creating && <CreateProjectDialog chooseSource onClose={() => setCreating(false)} />}
    </ListPage>
  )
}
