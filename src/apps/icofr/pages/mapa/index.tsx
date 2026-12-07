import { useEffect, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { Button, LinkButton } from '../../../../components/ui/Button'
import { DetailPage, MutedText, NotFound } from '../../../../components/ui/Detail'
import { SaveDraftButton } from '../../../../components/ui/Editable'
import { Icon } from '../../../../components/ui/Icon'
import { ListPage } from '../../../../components/ui/PageHeader'
import { Callout } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { Meta } from '../../../../components/ui/Tag'
import { SteppedPage } from '../../../../components/ui/Steps'
import { WorkflowPanel, type SubmitCheck } from '../../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../../lib/draft'
import { formatDate } from '../../../../lib/format'
import { collection, currentRole } from '../../../../lib/store'
import { canSubmit, wfKey, type WfRecord } from '../../../../lib/workflow'
import { useData, type Data } from '../../data'
import type { Mapa } from '../../data/types'
import { names } from '../../lookups'
import { mapaOfProject, useProjectFilter } from '../../project'
import { masterOf, type MapaDialogReq } from './common'
import { MapaControlsSection, MapaProgramSection } from './Controls'
import { MapaDialogs } from './Dialogs'
import { MapaFindingsSection, MapaInputsSection } from './Findings'
import { MapaInfoSection, MapaKindSection, MapaTeamSection } from './Info'
import { MapaLettersSection } from './Letters'
import { lettersOf } from '../../letters'
import { MapaLiniSection } from './LiniData'
import { MapaMeetings } from './Meetings'
import { MapaBudgetSection, MapaManningSection, MapaPeriodBar, MapaScheduleSection } from './Schedule'
import { MapaRemovalsSection, MapaScopeSection } from './Scope'

export function MapaList() {
  const d = useData()
  const { project } = useProjectFilter()
  const mapa = mapaOfProject(d, project?.id)
  if (mapa) return <Navigate to={`/icofr/mapa/${mapa.id}`} replace />
  return (
    <ListPage
      kicker={`2 · Fieldwork · ${project?.name ?? 'Semua project'}`}
      title="Memorandum Analisis Perencanaan Audit (MAPA)"
      sub="Setiap project punya satu MAPA untuk seluruh siklus. MAPA dibuat bersama project, dari PAT atau Non-PAT."
      actions={
        <LinkButton href="/icofr/projects" icon={<Icon name="nv-panel" size={20} />}>
          Open Projects
        </LinkButton>
      }
    >
      <Callout>{project ? `${project.name} belum punya MAPA.` : 'Belum ada project.'} Buat project dan MAPA-nya dari halaman Projects.</Callout>
    </ListPage>
  )
}

function submitFacts(d: Data, m: Mapa) {
  const md = masterOf(d)
  const inactive = (rec?: { status: string; active?: string }) => !rec || rec.status !== 'Approved' || rec.active !== 'Aktif'
  const inScope = m.controls.filter((c) => c.scope === 'In Scope')
  const apps = [...new Set(inScope.flatMap((c) => c.apps ?? []))]
  const stale = [
    ...m.scope.filter((id) => inactive(md.sc(id))),
    ...m.bps.filter((id) => inactive(md.bp(id))),
    ...inScope.map((c) => c.ctl).filter((id) => !md.ctl(id)?.additional && inactive(md.ctl(id))),
    ...apps.filter((id) => inactive(md.apps().find((a) => a.id === id))),
  ]
  const pat = d.pat.find((p) => p.id === m.pat)
  const auCycles = new Set(d.au.filter((a) => a.status === 'Approved' && a.active !== 'Inactive').flatMap((a) => a.cycles))
  const listed = new Set(m.controls.map((c) => c.ctl))
  return {
    ma: m.ma,
    kta: m.kta,
    scope: m.scope,
    controls: inScope.length,
    inactive: stale,
    outsideAu: m.scope.filter((id) => !auCycles.has(md.sc(id)?.bc ?? '') || (pat && !pat.scope.includes(id))),
    missingMd: md
      .controls()
      .filter((c) => m.bps.includes(c.bp) && !listed.has(c.id) && c.status === 'Approved' && c.active === 'Aktif')
      .map((c) => c.id),
    pendingRemovals: md
      .removals()
      .filter((r) => r.parent === m.id && r.kind === 'Penghapusan Ruang Lingkup MAPA' && r.status === 'In Review')
      .map((r) => r.id),
  }
}

function submitCheck(f: ReturnType<typeof submitFacts>): SubmitCheck {
  const errors: string[] = []
  const missing = (
    [
      ['Nama MA', f.ma],
      ['Nama KTA', f.kta],
    ] as const
  )
    .filter(([, v]) => !v || !String(v).trim())
    .map(([label]) => label)
  if (missing.length) errors.push(`Required: ${missing.join(', ')}.`)
  if (!f.scope.length) errors.push('The MAPA has no scope yet.')
  if (!f.controls) errors.push('The MAPA has no control yet. Run Generate Control.')
  if (f.inactive.length) errors.push(`Inactive in Master Data: ${f.inactive.join(', ')}. Remove them from the MAPA first.`)
  if (f.pendingRemovals.length) errors.push(`Scope removal still In Review: ${f.pendingRemovals.join(', ')}.`)
  const warnings: string[] = []
  if (f.outsideAu.length) warnings.push(`Not in the Audit Universe of the PAT: ${f.outsideAu.join(', ')}.`)
  if (f.missingMd.length) warnings.push(`Master Data has controls the MAPA does not list: ${f.missingMd.join(', ')}.`)
  return { errors, warnings }
}

export const mapaChecks = (d: Data, m: Mapa) => submitCheck(submitFacts(d, m))

export function MapaDetail() {
  const { id } = useParams()
  const d = useData()
  const m = collection<Mapa & WfRecord>(d, 'mapa').find((x) => x.id === id)
  const dr = useDraft(m)
  const [dialog, setDialog] = useState<MapaDialogReq | null>(null)
  const [params] = useSearchParams()
  const [step, setStep] = useState(params.get('step') ?? 'info')
  const stepParam = params.get('step')
  useEffect(() => {
    if (stepParam) setStep(stepParam)
  }, [stepParam])
  if (!m) return <NotFound what="MAPA" back="/icofr/mapa" />
  const key = wfKey(d.wfCollections.find((c) => c.coll === 'mapa')!, m)
  const edit = canSubmit(d, key, m)
  const role = currentRole(d)
  const n = names(d)
  const approved = m.status === 'Approved'
  const canEnt = approved && ['KTA', 'ATA'].includes(role) && !m.entrance
  const kkpas = d.kkpa.filter((k) => k.mapa === m.id)
  const findings = d.kkpt.filter((t) => kkpas.some((k) => k.id === t.kkpa))
  const letters = lettersOf(d, m.id)
  const doneIfApproved = approved ? 'done' : undefined
  const open = (req: MapaDialogReq) => setDialog(req)
  const save = () => {
    saveDraft('mapa', m.id, dr.draft, undefined, 'MAPA draft saved.')
    dr.clear()
  }
  const lock = edit
    ? undefined
    : approved
      ? 'The MAPA is Approved, so its fields are locked. To change parameters or scope, create an addendum (Buat Adendum) in the Informasi step.'
      : `Only the maker edits the MAPA, while it is New or sent back, under the role picked in the top bar. Status now ${m.status}.`
  return (
    <DetailPage
      kicker={`MAPA · ${m.nomor}`}
      title={m.name}
      statuses={[m.status]}
      meta={
        <>
          <Meta icon="file">{m.kind} · Versi {m.version}</Meta>
          <MutedText>
            {formatDate(m.start)} to {formatDate(m.end)} · KTA {n.user(m.kta)} · MA {n.user(m.ma)}
          </MutedText>
        </>
      }
      actions={
        <>
          <Button variant="secondary" icon={<Icon name="print" size={18} />} onPress={() => open({ k: 'doc' })}>
            Generate Dokumen MAPA
          </Button>
          {edit && <SaveDraftButton dirty={dr.dirty} onSave={save} />}
        </>
      }
    >
      <SteppedPage
        label="MAPA steps"
        lock={lock}
        selectedStep={step}
        onStepChange={(s) => setStep(String(s))}
        approval={<WorkflowPanel coll="mapa" rec={m} title="Audit Planning Memos (MAPA)" checks={() => mapaChecks(d, m)} />}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: `${m.kind} · Versi ${m.version}`,
            state: doneIfApproved,
            content: (
              <Parts label="Informasi">
                <MapaInfoSection m={m} edit={edit} dr={dr} />
                <MapaTeamSection m={m} edit={edit} open={open} />
                <MapaKindSection m={m} edit={edit} dr={dr} type={key} open={open} />
              </Parts>
            ),
          },
          {
            id: 'scope',
            label: 'Ruang Lingkup',
            short: 'Lingkup',
            sub: `${m.scope.length} sub-cycle · ${m.bps.length} business process`,
            state: doneIfApproved,
            content: (
              <>
                <MapaScopeSection m={m} edit={edit} open={open} />
                <MapaRemovalsSection m={m} />
              </>
            ),
          },
          {
            id: 'ctl',
            label: 'Kontrol',
            sub: `${m.controls.length} kontrol`,
            state: doneIfApproved,
            content: (
              <Parts label="Kontrol">
                <MapaControlsSection m={m} open={open} />
                <MapaProgramSection m={m} />
              </Parts>
            ),
          },
          {
            id: 'lini',
            label: 'Data Lini 1 & 2',
            short: 'Data Lini',
            sub: `${d.liniData.filter((l) => l.mapa === m.id).length} dari ${m.controls.length} kontrol`,
            content: <MapaLiniSection m={m} />,
          },
          {
            id: 'jadwal',
            label: 'Jadwal dan Sumber Daya',
            short: 'Jadwal',
            sub: 'Jadwal, anggaran, manning',
            state: doneIfApproved,
            content: (
              <>
                <MapaPeriodBar m={m} />
                <Parts label="Jadwal dan Sumber Daya">
                  <MapaScheduleSection m={m} edit={edit} />
                  <MapaBudgetSection m={m} edit={edit} open={open} />
                  <MapaManningSection m={m} edit={edit} />
                </Parts>
              </>
            ),
          },
          {
            id: 'surat',
            label: 'Surat Tugas',
            short: 'Surat',
            sub: `${letters.length} surat`,
            state: letters.length && letters.every((l) => l.status === 'Approved') ? 'done' : undefined,
            content: (
              <Parts label="Surat Tugas">
                <MapaLettersSection m={m} />
              </Parts>
            ),
          },
          {
            id: 'meet',
            label: 'Meeting',
            sub:
              [m.briefing && 'Briefing', m.entrance && 'Entrance']
                .filter(Boolean)
                .join(', ') || 'No meeting yet',
            state: m.entrance ? 'done' : undefined,
            content: <MapaMeetings m={m} canEnt={canEnt} />,
          },
          {
            id: 'temuan',
            label: 'Temuan dan Laporan',
            short: 'Temuan',
            sub: `${findings.length} temuan`,
            content: (
              <Parts label="Temuan dan Laporan">
                <MapaFindingsSection m={m} kkpts={d.kkpt.filter((t) => t.mapa === m.id)} />
                <MapaInputsSection m={m} />
              </Parts>
            ),
          },
        ]}
      />
      {dialog && <MapaDialogs m={m} dlg={dialog} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}
