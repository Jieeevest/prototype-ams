import { pushHistory } from '../../../../lib/workflow'
import type { GanttPhase } from '../../../../components/plan/Gantt'
import { store, type Data } from '../../data'
import type { Control, KkpaKke, Mapa, MapaControl, MapaManningInput, MapaObject, Pat, PatProject, Risk, UnitKerja } from '../../data/types'
import { controlLevels, emptyPopulation, manningTotals, sampleSize, setOutOfScope, stepState } from '../../lookups'

export const MILESTONES = [
  'Penyusunan MAPA',
  'Entrance Meeting',
  'Pelaksanaan Audit',
  'Exit Meeting',
  'Penyusunan LHA',
  'Wrap-up Meeting',
]

export const DEFAULT_MANNING: MapaManningInput = { target: 40, ma: 10, kta: 25, ata: 65, planningDays: 10 }

export const MAPA_PHASES: GanttPhase[] = [
  { name: 'Persiapan', match: (e) => /Penyusunan MAPA|Entrance/.test(e), kind: 'tod', label: 'Persiapan' },
  { name: 'Pelaksanaan', match: (e) => /Pelaksanaan|Exit/.test(e), kind: 'toe', label: 'Pelaksanaan audit' },
  { name: 'Pelaporan', match: () => true, kind: 'rep', label: 'Pelaporan' },
]

const asList = <T = string>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])

export const assetsByProcess = (d: Data) => Object.fromEntries(d.businessProcesses.map((bp) => [bp.id, bp.assets ?? []]))

export const themeOf = (d: Data, project: PatProject) =>
  d.pat.find((p) => p.id === project.pat)?.themes.find((t) => t.id === project.theme)

export function elapsedPercent(start: string | undefined, end: string | undefined, now: string) {
  if (!start || !end) return undefined
  const from = Date.parse(start)
  const to = Date.parse(end)
  const at = Date.parse(now)
  return to <= from ? (at >= to ? 100 : 0) : Math.round(Math.min(100, Math.max(0, ((at - from) / (to - from)) * 100)))
}

export function createBlocker(project: PatProject, type: string, mapas: Mapa[]) {
  if (type !== 'IT Assurance') return 'An IT Advisory engagement runs outside BRISMA (BRD 03 function 2).'
  if (project.status !== 'Approved') return 'The Kepala Divisi HOA has not approved this project MAPA yet.'
  const existing = mapas.find((m) => m.project === project.id)
  return existing ? `This project already has ${existing.nomor}.` : undefined
}

export function newMapa(pat: Pat, project: PatProject, id: string, nomor: string): Mapa {
  return {
    id,
    nomor,
    name: project.name,
    pat: pat.id,
    project: project.id,
    year: pat.year,
    method: 'Waterfall',
    ma: project.ma,
    ktaInisiator: project.ktas[0] ?? '',
    kta: project.ktas[0] ?? '',
    atas: [...project.atas],
    objectives: pat.objectives,
    background: pat.background,
    sources: pat.sources,
    objects: pat.objects.filter((o) => project.objects.includes(o.id)).map((o) => ({ ...o, from: [...o.from] })),
    scopeAnalysis: '',
    controls: [],
    homogeneity: '',
    schedule: MILESTONES.map((name) => ({ name, start: '', end: '' })),
    budget: project.budget.map((b) => ({ ...b })),
    manningInput: { ...DEFAULT_MANNING, planningDays: project.planningDays },
    entrance: { attendees: [] } as unknown as Mapa['entrance'],
    status: 'New',
    step: -1,
    history: [],
  }
}

const attributesOf = (ctl: Pick<Control, 'attr'>) =>
  String(ctl.attr ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((desc, i) => ({ id: `A${i + 1}`, desc, inScope: true }))

export const newKke = (ctl: Pick<Control, 'id' | 'attr'>, level: string) =>
  ({ ctl: ctl.id, level, attrs: attributesOf(ctl), tod: emptyPopulation(), toe: [] }) as unknown as KkpaKke

export function addObject(
  objects: MapaObject[],
  kind: string,
  ref: string,
  process: string,
  assetsOf: Record<string, string[]>,
  others: Mapa[],
): MapaObject[] {
  if (kind === 'it' && (!process || !(assetsOf[process] ?? []).includes(ref)))
    throw Error(`${ref} is not mapped to ${process || 'a business process'} in MD Business Process.`)
  if (objects.some((o) => o.kind === kind && o.ref === ref)) throw Error(`${ref} is already in this MAPA.`)
  const clash = others.find((m) => m.objects.some((o) => o.inScope && o.kind === kind && o.ref === ref))
  if (clash) throw Error(`${ref} is already in ${clash.nomor} this year.`)
  return [
    ...objects,
    {
      id: `AS-${kind}-${ref}`,
      sheet: 'IT Assurance',
      kind,
      ref,
      from: ['MAPA'],
      ...(kind === 'it' && process ? { via: process } : {}),
      inScope: true,
    } as MapaObject,
  ]
}

export function generateControls(
  objects: MapaObject[],
  risks: Risk[],
  controls: Control[],
  units: UnitKerja[],
  current: MapaControl[],
): MapaControl[] {
  const refs = objects.filter((o) => o.inScope).map((o) => o.ref)
  const processes = objects.filter((o) => o.inScope && o.kind === 'bp').map((o) => o.ref)
  const levels = controlLevels(refs, risks)
  const kept = current.filter((c) => c.kkpa && !levels.some((l) => l.id === c.id))
  return [
    ...levels.map(({ id, level }) => {
      const existing = current.find((c) => c.id === id)
      if (existing) return existing
      const ctl = controls.find((c) => c.id === id)
      const risk = risks.find((r) => asList(r.controls).includes(id) && asList(r.bps).some((bp) => processes.includes(bp)))
      const unit = units.find((u) => u.id === asList(ctl?.units)[0])
      return {
        id,
        bp: asList(risk?.bps).find((bp) => processes.includes(bp)) ?? '-',
        level,
        inScope: true,
        owner: String(unit?.controlOwner ?? '-'),
        program: String(ctl?.program ?? ''),
      } as MapaControl
    }),
    ...kept,
  ]
}

export function setObjectOutOfScope(
  m: Mapa,
  objectId: string,
  reason: string,
  assetsOf: Record<string, string[]>,
  risks: Risk[],
  controls: Control[],
  units: UnitKerja[],
) {
  const objects = setOutOfScope(m.objects, objectId, reason, assetsOf)
  const keep = new Set(controlLevels(objects.filter((o) => o.inScope).map((o) => o.ref), risks).map((l) => l.id))
  const stuck = m.controls.filter((c) => c.kkpa && !keep.has(c.id))
  if (stuck.length) throw Error(`${stuck.map((c) => c.id).join(', ')} already sit in a KKPA. Cancel them there first.`)
  return { objects, controls: generateControls(objects, risks, controls, units, m.controls) }
}

export function setControlOutOfScope(controls: MapaControl[], id: string, reason: string) {
  const ctl = controls.find((c) => c.id === id)
  if (ctl?.kkpa) throw Error(`${id} is already in KKPA ${ctl.kkpa}. Cancel it there first.`)
  if (!reason.trim()) throw Error('Out of scope needs a reason.')
  return controls.map((c) => (c.id === id ? { ...c, inScope: false, outReason: reason.trim() } : c))
}

export function homogeneityWarnings(objects: MapaObject[], groups: Array<{ id: string; name: unknown; assets?: string[] }>) {
  const assets = objects.filter((o) => o.inScope && o.kind === 'it').map((o) => o.ref)
  return groups.flatMap((g) => {
    const shared = asList(g.assets).filter((a) => assets.includes(a))
    return shared.length > 1 ? [`${shared.join(' and ')} share homogeneity group ${String(g.name ?? g.id)}.`] : []
  })
}

export function removeAta(m: Mapa, name: string) {
  const held = m.controls.filter((c) => c.inScope && c.auditor === name).map((c) => c.id)
  if (held.length) throw Error(`${name} still tests ${held.join(', ')}. Reassign them first.`)
  return m.atas.filter((a) => a !== name)
}

export function scheduleErrors(schedule: Mapa['schedule'], today: string, year: number) {
  return schedule.flatMap((s) =>
    !s.start || !s.end
      ? [`${s.name}: set both dates.`]
      : s.start < today
        ? [`${s.name}: starts in the past.`]
        : s.end < s.start
          ? [`${s.name}: ends before it starts.`]
          : !s.start.startsWith(String(year)) || !s.end.startsWith(String(year))
            ? [`${s.name}: falls outside the PAT year ${year}.`]
            : [],
  )
}

export function manningPlan(controls: MapaControl[], catalog: Control[], input: MapaManningInput) {
  const rows = controls
    .filter((c) => c.inScope)
    .map((c) => {
      const ctl = (catalog.find((x) => x.id === c.id) ?? { id: c.id }) as Control
      return {
        id: c.id,
        freq: String(ctl.freq ?? '-'),
        level: c.level,
        samples: sampleSize(ctl, c.level),
        minutes: Number(ctl.minutes ?? 20),
      }
    })
  const totals = manningTotals(rows, input.planningDays)
  const people = (share: number) => (input.target > 0 ? Math.ceil(((share / 100) * totals.manhours) / (input.target * 8)) : 0)
  return { ...totals, rows, people: { ma: people(input.ma), kta: people(input.kta), ata: people(input.ata) } }
}

export function pickKkpaGroup(controls: MapaControl[], picked: string[]) {
  const list = controls.filter((c) => picked.includes(c.id))
  if (!list.length) throw Error('Pick at least one control.')
  const grouped = list.find((c) => c.kkpa)
  if (grouped) throw Error(`${grouped.id} is already in KKPA ${grouped.kkpa}.`)
  if (list.some((c) => !c.auditor)) throw Error('Assign an auditor to every picked control first.')
  if (new Set(list.map((c) => c.bp)).size > 1) throw Error('A KKPA holds one business process.')
  if (new Set(list.map((c) => c.auditor)).size > 1) throw Error('A KKPA has one auditor.')
  return { bp: list[0].bp, auditor: list[0].auditor as string }
}

export function submitErrors(m: Mapa, today: string) {
  const inScope = m.controls.filter((c) => c.inScope)
  const errors: string[] = []
  if (!inScope.length) errors.push('No control is in scope. Generate the controls.')
  const noAuditor = inScope.filter((c) => !c.auditor).length
  if (noAuditor) errors.push(`${noAuditor} controls in scope have no auditor.`)
  const noKkpa = inScope.filter((c) => !c.kkpa).length
  if (noKkpa) errors.push(`${noKkpa} controls in scope have no KKPA. Group them first.`)
  if (!m.scopeAnalysis.trim()) errors.push('Write the scope analysis (Hasil Analisis Ruang Lingkup).')
  errors.push(...scheduleErrors(m.schedule, today, m.year))
  if (m.budget.some((b) => b.jumlah < 0)) errors.push('A budget line is negative.')
  return errors
}

export function stepStates(m: Mapa, today: string, homogeneityCount: number) {
  const inScope = m.controls.filter((c) => c.inScope)
  const errors = scheduleErrors(m.schedule, today, m.year)
  const scheduled = m.schedule.some((s) => s.start || s.end)
  return {
    info: stepState(!!(m.name.trim() && m.background.trim() && m.objectives.trim() && m.sources.trim())),
    obj: stepState(m.objects.some((o) => o.inScope) && !!m.scopeAnalysis.trim()),
    ctl: stepState(inScope.length > 0 && inScope.every((c) => c.auditor)),
    hom: stepState(!!m.homogeneity.trim(), homogeneityCount > 0),
    team: stepState(m.atas.length > 0 && !errors.length, scheduled && errors.length > 0),
    res: stepState(m.budget.reduce((sum, b) => sum + b.jumlah, 0) > 0, m.budget.some((b) => b.jumlah < 0)),
    kkpa: stepState(inScope.length > 0 && inScope.every((c) => c.kkpa)),
    meet: stepState(!!m.entrance.approvedBy),
  }
}

export function updateMapa(id: string, action: string, apply: (m: Mapa, d: Data) => void, note = '') {
  let error: string | undefined
  store.update((d) => {
    const m = d.mapa.find((x) => x.id === id)
    if (!m) return
    try {
      apply(m, d)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      return
    }
    pushHistory(d, m, action, note)
  })
  return error
}
