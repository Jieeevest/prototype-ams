import { useSyncExternalStore } from 'react'
import { Button as AriaButton, Header, Menu, MenuItem, MenuSection, MenuTrigger, Popover } from 'react-aria-components'
import { useLocation, useNavigate } from 'react-router'
import { Icon } from '../../components/ui/Icon'
import { DocLink } from '../../components/ui/Detail'
import { Callout } from '../../components/ui/Panels'
import { formatDate, rupiah } from '../../lib/format'
import { scopingStale } from './pages/pat/shared'
import { cx } from '../../lib/cx'
import { storedValue } from '../../lib/prefs'
import { useData, type Data } from './data'
import type { Project } from './data/types'
import { navPath } from './nav'

export const PROJECT_KINDS = ['Interim', 'Year-End', 'DCP']

export const NON_PAT_KIND = 'Special Review'

const active = storedValue('ams-icofr-project', '')

const fallbackProject = (d: Data) => d.projects.find((p) => p.kind === 'Interim') ?? d.projects[0]

export function useActiveProject(d: Data): Project | undefined {
  const id = useSyncExternalStore(active.subscribe, active.get)
  return d.projects.find((p) => p.id === id) ?? fallbackProject(d)
}

export const mapaOfProject = (d: Data, projectId?: string) => d.mapa.find((m) => m.project === projectId)

export const kkpaOfMapa = (d: Data, mapaId?: string) => d.kkpa.find((k) => k.mapa === mapaId)

export const projectOfMapa = (d: Data, mapaId?: string) => d.projects.find((p) => p.id === d.mapa.find((m) => m.id === mapaId)?.project)

export function useProjectFilter() {
  const d = useData()
  const project = useActiveProject(d)
  const ids = new Set(d.mapa.filter((m) => m.project === project?.id).map((m) => m.id))
  return { project, inProject: (rec: { mapa?: string | null }) => !!rec.mapa && ids.has(rec.mapa) }
}

function mapaOfPath(d: Data, path: string) {
  const [, , kind, id] = path.split('/')
  if (!id) return undefined
  const byId = <T extends { id: string }>(list: T[]) => list.find((r) => r.id === decodeURIComponent(id))
  const kkpaMapa = (kkpaId?: string) => d.kkpa.find((k) => k.id === kkpaId)?.mapa
  switch (kind) {
    case 'mapa':
      return byId(d.mapa)?.id
    case 'kkpa':
      return byId(d.kkpa)?.mapa
    case 'kke':
      return kkpaMapa(byId(d.kke)?.kkpa)
    case 'kkpt':
      return byId(d.kkpt)?.mapa
    case 'ptd':
      return byId(d.ptd)?.mapa
    case 'kkpe':
      return d.ptd.find((p) => p.id === byId(d.kkpe)?.ptd)?.mapa
    case 'lha':
      return byId(d.lha)?.mapa
    case 'meeting':
      return byId(d.meetings)?.mapa
    case 'letters':
      return byId(d.letters)?.mapa
    case 'exit-meeting':
      return byId(d.exitMeetings)?.mapa
  }
}

export const setActiveProject = (id: string) => active.set(id)

export function followProjectOf(d: Data, path: string) {
  const project = projectOfMapa(d, mapaOfPath(d, path))
  if (project && project.id !== active.get()) active.set(project.id)
}

const KIND_STYLE: Record<string, { code: string; tone: string }> = {
  Interim: { code: 'INT', tone: 'bg-sky-50 text-sky-700' },
  'Year-End': { code: 'YE', tone: 'bg-navy-50 text-navy-700' },
  DCP: { code: 'DCP', tone: 'bg-teal-50 text-teal-600' },
  'Special Review': { code: 'SR', tone: 'bg-brand-50 text-brand-700' },
}

export function KindMark({ kind, size = 'md' }: { kind: string; size?: 'sm' | 'md' }) {
  const style = KIND_STYLE[kind] ?? { code: kind.slice(0, 3).toUpperCase(), tone: 'bg-gray-50 text-gray-700' }
  return (
    <span
      aria-hidden
      className={cx(
        'shrink-0 grid place-items-center rounded-lg font-sans font-semibold tracking-[.04em]',
        size === 'md' ? 'w-8 h-8 text-10 leading-[16px]' : 'w-7 h-7 text-[9px] leading-[12px]',
        style.tone,
      )}
    >
      {style.code}
    </span>
  )
}

const mapaLine = (m?: { nomor: string; status: string }) => (m ? `MAPA ${m.nomor.split('/').at(-1)} · ${m.status}` : 'Belum ada MAPA')

export function ProjectPicker() {
  const d = useData()
  const project = useActiveProject(d)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const mapa = mapaOfProject(d, project?.id)
  const groups = [
    ...d.pat
      .filter((pat) => d.projects.some((p) => p.pat === pat.id))
      .sort((a, b) => a.periode.localeCompare(b.periode) || a.id.localeCompare(b.id))
      .map((pat) => ({ id: pat.id, title: pat.nomor, projects: d.projects.filter((p) => p.pat === pat.id) })),
    ...(d.projects.some((p) => !p.pat) ? [{ id: 'non-pat', title: 'Non-PAT', projects: d.projects.filter((p) => !p.pat) }] : []),
  ]
  const choose = (key: string) => {
    if (key === 'manage') return navigate('/icofr/projects')
    active.set(key)
    if (mapaOfPath(d, pathname)) navigate(`/${navPath(pathname).split('/').slice(1, 3).join('/')}`)
  }
  return (
    <MenuTrigger>
      <AriaButton
        aria-label={`Project aktif: ${project?.name ?? 'belum dipilih'}. Ganti project`}
        className={({ isHovered, isPressed, isFocusVisible }) =>
          cx(
            'flex items-center gap-3 w-full mt-0 mb-2 p-2 rounded-xl border bg-white text-start text-ink font-sans cursor-pointer outline-none transition-[border-color,background-color] duration-120',
            isHovered || isPressed ? 'border-gray-400 bg-canvas' : 'border-line',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        {project && <KindMark kind={project.kind} />}
        <span className="flex-1 min-w-0 flex flex-col">
          <b className="text-12 leading-[18px] font-semibold overflow-hidden text-ellipsis whitespace-nowrap">
            {project ? `${project.kind} ${project.tahun}` : 'Pilih project'}
          </b>
          <span className="text-10 leading-[16px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
            {mapaLine(mapa)}
          </span>
        </span>
        <span aria-hidden className="flex flex-col shrink-0 text-gray-700 leading-[0]">
          <span className="inline-flex [transform:rotate(180deg)]">
            <Icon name="chev" size={12} />
          </span>
          <Icon name="chev" size={12} />
        </span>
      </AriaButton>
      <Popover
        placement="end top"
        offset={12}
        className="w-[max(var(--trigger-width),264px)] bg-white border border-line-strong rounded-xl shadow-pop outline-none data-entering:[animation:ams-drop-in-scale_200ms_var(--ease-emph)] motion-reduce:data-entering:[animation:none] data-exiting:opacity-0 data-exiting:transition-[opacity] data-exiting:duration-120"
      >
        <Menu
          aria-label="Ganti project"
          onAction={(key) => choose(String(key))}
          className="flex flex-col p-1.5 max-h-[60vh] overflow-auto font-sans outline-none"
        >
          {groups.map((group) => (
            <MenuSection key={group.id} className="flex flex-col [&+&]:mt-1 [&+&]:pt-1 [&+&]:border-t [&+&]:border-t-line">
              <Header className="pt-1.5 px-2 pb-1 text-10 leading-[16px] font-medium tracking-[.06em] uppercase text-gray-700">{group.title}</Header>
              {group.projects.map((p) => {
                const m = mapaOfProject(d, p.id)
                const isSelected = p.id === project?.id
                return (
                  <MenuItem
                    key={p.id}
                    id={p.id}
                    textValue={p.name}
                    className={({ isFocused }) =>
                      cx('flex items-center gap-2.5 py-1.5 px-2 rounded-lg text-ink cursor-pointer outline-none', isFocused && 'bg-canvas')
                    }
                  >
                    <>
                      <KindMark kind={p.kind} size="sm" />
                      <span className="flex-1 min-w-0 flex flex-col">
                        <span className={cx('text-12 leading-[18px]', isSelected ? 'font-semibold' : 'font-normal')}>
                          {p.kind} {p.tahun}
                        </span>
                        <span className="text-10 leading-[16px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
                          {mapaLine(m)}
                        </span>
                      </span>
                      {isSelected && (
                        <span className="shrink-0 text-brand-600">
                          <Icon name="tick" size={16} />
                        </span>
                      )}
                    </>
                  </MenuItem>
                )
              })}
            </MenuSection>
          ))}
          <MenuSection className="flex flex-col mt-1 pt-1 border-t border-t-line">
            <MenuItem
              id="manage"
              textValue="Kelola projects"
              className={({ isFocused }) =>
                cx('flex items-center gap-2.5 py-1.5 px-2 rounded-lg text-12 leading-[18px] text-gray-700 cursor-pointer outline-none', isFocused && 'bg-canvas text-ink')
              }
            >
              <span className="grid place-items-center w-7 h-7 text-brand-600">
                <Icon name="nv-panel" size={16} />
              </span>
              Kelola projects
            </MenuItem>
          </MenuSection>
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}

export const defaultScoping = (d: Data, tahun: string) =>
  d.pat.find((p) => p.periode === tahun && p.scoping)?.scoping ??
  d.scoping
    .filter((s) => s.status === 'Approved' && s.tahun <= tahun)
    .sort((a, b) => b.tanggalData.localeCompare(a.tanggalData))[0]?.id ??
  ''

export function scopingOfProject(d: Data, project?: Project) {
  const id = project?.pat ? d.pat.find((p) => p.id === project.pat)?.scoping : project?.scoping
  const erl = d.scoping.find((s) => s.id === id)
  return {
    erl,
    stale: !!erl && !!project && scopingStale(project.tahun, erl.tahun),
    newer: erl ? d.scoping.filter((s) => s.id !== erl.id && s.tahun === erl.tahun && s.tanggalData > erl.tanggalData) : [],
  }
}

export const materialityOf = (d: Data, mapaId?: string) => {
  const { erl } = scopingOfProject(d, projectOfMapa(d, mapaId))
  return erl ? { erl, om: erl.materialitas.omL2, pm: erl.materialitas.pmL2 } : undefined
}

export function ProjectScoping({ project }: { project?: Project }) {
  const d = useData()
  const { erl, stale, newer } = scopingOfProject(d, project)
  if (!project) return null
  if (!erl)
    return <Callout tone="warn">No Scoping Evaluation is referenced{project.pat ? ' by the PAT' : ''}. KKPE and PTD have no materiality reference.</Callout>
  return (
    <div className="flex flex-col gap-2 font-sans text-14 leading-[20px] text-ink">
      <span>
        Evaluasi Ruang Lingkup <DocLink href={`/icofr/scoping/${erl.id}`}>{erl.nomor}</DocLink> · tahun buku {erl.tahun} · data per {formatDate(erl.tanggalData)}
        {project.pat ? ' · melalui PAT' : ' · dipilih saat project dibuat'} · OM {rupiah(erl.materialitas.omL2)} · PM {rupiah(erl.materialitas.pmL2)}
      </span>
      {stale && <Callout tone="warn">The ERL is for {erl.tahun}, more than one fiscal year before the project ({project.tahun}).</Callout>}
      {newer.map((s) => (
        <Callout key={s.id} tone={s.status === 'Approved' ? 'warn' : 'info'}>
          {s.nomor} ({s.status}) is a newer review of this scoping, data per {formatDate(s.tanggalData)}. Materiality may change
          {project.kind === 'Year-End' ? '; recheck OM/PM in the PTD before it is finalised.' : '.'}
        </Callout>
      ))}
    </div>
  )
}
