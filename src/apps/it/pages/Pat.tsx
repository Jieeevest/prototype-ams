import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Button } from '../../../components/ui/Button'
import { DetailPage, MutedText, NotFound } from '../../../components/ui/Detail'
import { SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Callout } from '../../../components/ui/Panels'
import { SteppedPage } from '../../../components/ui/Steps'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { byId, nameOf } from '../../../lib/records'
import { collection, currentRole } from '../../../lib/store'
import { canSubmit, listWorkflow, pushHistory, type WfRecord } from '../../../lib/workflow'
import { AddDialog, PLAN_YEAR, auScores } from '../au'
import { store, useData } from '../data'
import type { Pat } from '../data/types'
import { percent } from '../lookups'
import { OutOfScopeDialog, ProjectDialog, RegulationDialog } from './pat/Dialogs'
import { auditorsFor, manningOf, objectsFromUniverse, stepMarks, submitErrors, updatePat, weightsError } from './pat/plan'
import { InfoStep, ManningStep, ObjectsStep, PrepStep, ProjectsStep, ThemesStep, type PatDialog } from './pat/Steps'

export function PatList() {
  const d = useData()
  const navigate = useNavigate()
  const locked = d.auLock.includes(PLAN_YEAR)
  const generated = d.pat.some((p) => p.year === PLAN_YEAR)
  const projectsOf = (pat: Pat) => d.patProjects.filter((p) => p.pat === pat.id)
  const generate = () => {
    if (currentRole(d) !== 'ASQ') return toast({ tone: 'err', message: 'Divisi ASQ generates the PAT. Switch role in the top bar.' })
    const id = `PAT-IT-${PLAN_YEAR}`
    store.update((data) => {
      const universe = data.au.filter((a) => a.status === 'Approved' && a.year === 2027)
      const scores = auScores(universe, PLAN_YEAR)
      const objects = objectsFromUniverse(
        universe,
        Object.fromEntries(Object.entries(scores).map(([auId, s]) => [auId, s.quadrant ?? ''])),
        data.itAssets,
      )
      const pat: Pat = {
        id,
        nomor: `PAT/IT/${PLAN_YEAR}/001`,
        name: `PAT Audit TI ${PLAN_YEAR}`,
        year: PLAN_YEAR,
        objectives: '',
        background: '',
        sources: '',
        method: 'Waterfall',
        period: '',
        weights: {} as Pat['weights'],
        objects,
        themes: [],
        status: 'New',
        step: -1,
        history: [],
      }
      pushHistory(data, pat, 'Generate PAT', `${objects.length} objects from Audit Universe ${PLAN_YEAR} by MARCI`)
      data.pat.push(pat)
    })
    navigate(`/it/pat/${id}`)
  }
  const lock = () => {
    if (currentRole(d) !== 'ASQ')
      return toast({ tone: 'err', message: 'Divisi ASQ locks the Audit Universe. Switch role in the top bar.' })
    store.update((data) => {
      data.auLock = [...data.auLock, PLAN_YEAR]
    })
    toast({ tone: 'ok', message: `Audit Universe ${PLAN_YEAR} locked: its scores no longer change.` })
  }
  return (
    <div>
      <PageHeader
        kicker="Planning"
        title="PAT"
        sub="Perencanaan Audit Tahunan: the year's IT Assurance and IT Advisory objects, their audit themes and project MAPAs."
        actions={
          locked ? (
            !generated && (
              <Button icon={<Icon name="plus" size={20} />} onPress={generate}>
                Generate PAT {2027}
              </Button>
            )
          ) : (
            <Button variant="secondary" icon={<Icon name="lock" size={20} />} onPress={lock}>
              Lock Audit Universe {PLAN_YEAR}
            </Button>
          )
        }
      />
      <div className="flex flex-col gap-4 min-w-0">
        {!locked && (
          <Callout tone="warn">
            Audit Universe {2027} is not locked yet. ASQ locks it before generating the PAT, so no score moves after planning starts (BRD 02 FR 5).
          </Callout>
        )}
        <ListView
          id="it-pat"
          rows={d.pat}
          fields={[
            { k: 'nomor', label: 'Nomor', get: (p) => p.nomor },
            { k: 'name', label: 'Nama PAT', get: (p) => p.name },
            { k: 'year', label: 'Tahun', type: 'number', get: (p) => p.year },
            { k: 'status', label: 'Status', type: 'enum', get: (p) => p.status },
          ]}
          noun={['PAT', 'PATs']}
          href={(p) => `/it/pat/${p.id}`}
          {...listWorkflow(d, 'pat')}
          card={(p) => ({
            code: p.nomor,
            title: p.name,
            sub: p.objectives,
            icon: 'nv-plan',
            status: ['status'],
            facts: [
              ['IT Assurance', p.objects.filter((o) => o.sheet === 'IT Assurance' && o.inScope).length],
              ['IT Advisory', p.objects.filter((o) => o.sheet === 'IT Advisory' && o.inScope).length],
              ['Project MAPA', projectsOf(p).length],
            ],
            meter: projectsOf(p).length
              ? {
                  label: 'Project MAPA approved',
                  pct: percent(projectsOf(p).filter((x) => x.status === 'Approved').length, projectsOf(p).length),
                }
              : undefined,
          })}
        />
      </div>
    </div>
  )
}

export function PatDetail() {
  const { id } = useParams()
  const d = useData()
  const pat = byId(d.pat, id)
  const draft = useDraft(pat)
  const [dialog, setDialog] = useState<PatDialog>(null)
  if (!pat) return <NotFound what="PAT" back="/it/pat" />
  const rec = collection<Pat & WfRecord>(d, 'pat').find((p) => p.id === pat.id) as Pat & WfRecord
  const edit = canSubmit(d, 'pat', rec)
  const role = currentRole(d)
  const projects = d.patProjects.filter((p) => p.pat === pat.id)
  const businessProcess = nameOf(d, 'businessProcesses')
  const itAsset = nameOf(d, 'itAssets')
  const lookups = {
    businessProcess,
    itAsset,
    theme: (themeId: string | undefined) => pat.themes.find((t) => t.id === themeId)?.name ?? '-',
  }
  const marks = stepMarks(pat, projects)
  const manhours = projects.reduce((sum, p) => sum + manningOf(d, pat, p).manhours, 0)
  const save = () => {
    saveDraft('pat', pat.id, draft.draft)
    draft.clear()
  }
  return (
    <DetailPage
      kicker={`PAT · ${pat.nomor}`}
      title={pat.name}
      statuses={[pat.status]}
      meta={<MutedText>Tahun {pat.year}</MutedText>}
      actions={edit && <SaveDraftButton dirty={draft.dirty} onSave={save} />}
    >
      <SteppedPage
        label="PAT steps"
        lock={editLock(d, 'pat', edit, rec, 'PAT')}
        approval={
          <WorkflowPanel
            coll="pat"
            rec={rec}
            checks={() => ({ errors: [...(draft.dirty ? ['Save draft first.'] : []), ...submitErrors(pat)], warnings: [] })}
          />
        }
        steps={[
          {
            id: 'prep',
            state: marks.prep,
            label: 'Persiapan',
            sub: weightsError(pat.weights) ? 'Weights to set' : `Bobot ${pat.weights.effectiveness}/${pat.weights.inherent}`,
            content: <PrepStep d={d} pat={pat} edit={edit} draft={draft} />,
          },
          {
            id: 'info',
            state: marks.info,
            label: 'Informasi',
            sub: pat.method,
            content: <InfoStep pat={pat} projects={projects} edit={edit} draft={draft} />,
          },
          {
            id: 'obj',
            state: marks.obj,
            label: 'Objek Audit',
            sub: `${pat.objects.filter((o) => o.inScope).length} in scope`,
            content: <ObjectsStep pat={pat} edit={edit} lookups={lookups} setDialog={setDialog} />,
          },
          {
            id: 'theme',
            state: marks.theme,
            label: 'Tema Audit',
            sub: `${pat.themes.length} tema`,
            content: <ThemesStep pat={pat} edit={edit} setDialog={setDialog} />,
          },
          {
            id: 'proj',
            state: marks.proj,
            label: 'Project MAPA',
            sub: `${projects.filter((p) => p.status === 'Approved').length}/${projects.length} approved`,
            content: <ProjectsStep d={d} pat={pat} projects={projects} role={role} lookups={lookups} setDialog={setDialog} />,
          },
          {
            id: 'man',
            state: marks.man,
            label: 'Manning',
            sub: `${auditorsFor(manhours)} auditor`,
            content: <ManningStep d={d} pat={pat} projects={projects} />,
          },
        ]}
      />
      {dialog === 'reg' && <RegulationDialog pat={pat} onClose={() => setDialog(null)} />}
      {dialog === 'theme' && (
        <AddDialog
          title="Add audit theme"
          fields={[
            { k: 'name', label: 'Nama tema', required: true },
            { k: 'period', label: 'Periode', required: true },
            { k: 'type', label: 'Jenis', kind: 'select', options: ['IT Assurance', 'IT Advisory'], required: true },
          ]}
          onClose={() => setDialog(null)}
          onSave={(v) =>
            updatePat(
              pat.id,
              'Add theme',
              (p) => p.themes.push({ id: `T${p.themes.length + 1}`, name: v.name, period: v.period, type: v.type }),
              v.name,
            )
          }
        />
      )}
      {dialog && typeof dialog === 'object' && 'out' in dialog && (
        <OutOfScopeDialog pat={pat} object={dialog.out} onClose={() => setDialog(null)} />
      )}
      {dialog && typeof dialog === 'object' && 'project' in dialog && (
        <ProjectDialog project={dialog.project} onClose={() => setDialog(null)} />
      )}
    </DetailPage>
  )
}
