import { pushHistory } from '../../../../lib/workflow'
import { store, type Data } from '../../data'
import type { Au, ItAsset, Pat, PatObject, PatProject, PatWeights } from '../../data/types'
import { MANNING, controlLevels, manningTotals, sampleSize, stepState } from '../../lookups'

export const round1 = (value: number) => Math.round(value * 10) / 10

export const auditorsFor = (manhours: number) => round1(manhours / MANNING.fteHours)

export const SHEETS = ['IT Assurance', 'IT Advisory']

const SHEET_OF_QUADRANT: Record<string, string> = {
  Assurance: 'IT Assurance',
  'Cumulative Impact': 'IT Assurance',
  Mitigate: 'IT Advisory',
}

const sheetPrefix = (sheet: string) => (sheet === 'IT Assurance' ? 'AS' : 'AD')

function addObject(list: PatObject[], sheet: string, kind: string, ref: string, from: string, via?: string) {
  const found = list.find((o) => o.sheet === sheet && o.kind === kind && o.ref === ref)
  if (found) {
    if (!found.from.includes(from)) found.from.push(from)
  } else {
    list.push({ id: `${sheetPrefix(sheet)}-${kind}-${ref}`, sheet, kind, ref, from: [from], ...(via ? { via } : {}), inScope: true })
  }
}

function addAssets(list: PatObject[], sheet: string, assets: string[], from: string, itAssets: ItAsset[]) {
  for (const asset of assets) {
    addObject(list, sheet, 'it', asset, from)
    const found = itAssets.find((a) => a.id === asset)
    if (found?.itType === 'Aplikasi')
      for (const nonApp of found.nonApps ?? []) addObject(list, sheet, 'it', nonApp, from, asset)
  }
}

export function objectsFromUniverse(au: Au[], quadrants: Record<string, string>, itAssets: ItAsset[]) {
  const list: PatObject[] = []
  for (const entry of au) {
    const sheet = SHEET_OF_QUADRANT[quadrants[entry.id]]
    if (sheet) {
      for (const bp of entry.bps) addObject(list, sheet, 'bp', bp, entry.id)
      addAssets(list, sheet, entry.assets, entry.id, itAssets)
    }
  }
  return list
}

export function objectsFromRegulations(
  objects: PatObject[],
  regulations: Array<{ id: string; bps?: string[]; assets?: string[] }>,
  itAssets: ItAsset[],
) {
  const list = objects.map((o) => ({ ...o, from: [...o.from] }))
  for (const reg of regulations) {
    for (const bp of reg.bps ?? []) addObject(list, 'IT Assurance', 'bp', bp, reg.id)
    addAssets(list, 'IT Assurance', reg.assets ?? [], reg.id, itAssets)
  }
  return list
}

export function weightsError(weights: Partial<PatWeights>) {
  const total = (weights.effectiveness ?? 0) + (weights.inherent ?? 0)
  return total === 100 ? undefined : `The two weights add up to ${total}, not 100.`
}

export function submitErrors(pat: Pat) {
  const errors: string[] = []
  const weights = weightsError(pat.weights)
  if (weights) errors.push(weights)
  const unmapped = pat.objects.filter((o) => o.inScope && !o.theme).length
  if (unmapped) errors.push(`${unmapped} objects in scope have no theme. Map each to an audit theme.`)
  if (!pat.objects.some((o) => o.inScope)) errors.push('No object is in scope.')
  return errors
}

export function themeGroups(objects: PatObject[]) {
  const groups = new Map<string, string[]>()
  for (const o of objects) {
    if (o.inScope && o.theme) groups.set(o.theme, [...(groups.get(o.theme) ?? []), o.id])
  }
  return [...groups].map(([theme, ids]) => ({ theme, objects: ids }))
}

export function scheduleErrors(plan: { start: string; end: string; budget: Array<{ jumlah: number }> }, today: string) {
  const errors: string[] = []
  if (!(plan.start && plan.end)) errors.push('Set the start and end dates.')
  if (plan.start && plan.start < today) errors.push('The start date is in the past.')
  if (plan.start && plan.end && plan.end < plan.start) errors.push('The end date is before the start date.')
  if (plan.budget.some((b) => b.jumlah < 0)) errors.push('A budget line is negative.')
  return errors
}

export const projectErrors = (project: PatProject) => [
  ...(project.ma ? [] : ['Set the team, schedule and budget first.']),
  ...(project.start ? [] : ['Set the schedule.']),
]

export function stepMarks(pat: Pat, projects: PatProject[]) {
  const inScope = pat.objects.filter((o) => o.inScope)
  return {
    prep: stepState(!weightsError(pat.weights)),
    info: stepState(!!(pat.name.trim() && pat.objectives.trim() && pat.background.trim())),
    obj: stepState(inScope.length > 0),
    theme: stepState(pat.themes.length > 0 && inScope.length > 0 && inScope.every((o) => o.theme)),
    proj: stepState(projects.length > 0 && projects.every((p) => p.status === 'Approved')),
    man: stepState(projects.length > 0),
  }
}

export function manningOf(d: Data, pat: Pat, project: PatProject) {
  const scope = pat.objects.filter((o) => project.objects.includes(o.id) && o.inScope).map((o) => o.ref)
  const ctls = controlLevels(scope, d.risks).map((c) => {
    const ctl = d.controls.find((x) => x.id === c.id)
    return {
      ...c,
      name: String(ctl?.name ?? c.id),
      freq: String(ctl?.freq ?? '-'),
      samples: sampleSize(ctl ?? { nature: '', freq: '' }, c.level),
      minutes: Number(ctl?.minutes ?? 20),
    }
  })
  return { ctls, ...manningTotals(ctls, project.planningDays) }
}

export function updatePat(id: string, action: string, apply: (pat: Pat, d: Data) => void, note = '') {
  store.update((d) => {
    const pat = d.pat.find((p) => p.id === id)
    if (pat) {
      apply(pat, d)
      pushHistory(d, pat, action, note)
    }
  })
}

