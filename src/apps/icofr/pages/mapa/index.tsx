import { useEffect, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { Button, LinkButton } from '../../../../components/ui/Button'
import { DetailPage, NotFound } from '../../../../components/ui/Detail'
import { SaveDraftButton } from '../../../../components/ui/Editable'
import { Icon } from '../../../../components/ui/Icon'
import { ListPage } from '../../../../components/ui/PageHeader'
import { Callout } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { toast } from '../../../../components/ui/Toast'
import { Meta } from '../../../../components/ui/Tag'
import { SteppedPage } from '../../../../components/ui/Steps'
import { WorkflowPanel, type SubmitCheck } from '../../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../../lib/draft'
import { formatDate, formatRange } from '../../../../lib/format'
import { collection, currentRole } from '../../../../lib/store'
import { canSubmit, pushHistory, waitLabel, wfKey, type WfRecord } from '../../../../lib/workflow'
import { store, useData, type Data } from '../../data'
import type { Mapa } from '../../data/types'
import { ktaNames, ktasOf, names, needsInisiator } from '../../lookups'
import { mapaOfProject, projectOfMapa, useProjectFilter } from '../../project'
import { masterOf, type MapaDialogReq } from './common'
import { MapaControlsSection, MapaProgramSection } from './Controls'
import { MapaDialogs, MapaDocument } from './Dialogs'
import { MapaAssignmentSection, MapaInfoSection, MapaTeamSection, MapaVersionSection } from './Info'
import { MapaLiniSection, RetestProposals } from './LiniData'
import { MapaBudgetSection, MapaPeriodBar, MapaScheduleSection, shiftPeriod } from './Schedule'
import { MapaRemovalsSection, MapaScopeSection } from './Scope'

export function MapaList() {
  const d = useData()
  const { project } = useProjectFilter()
  const mapa = mapaOfProject(d, project?.id)
  if (mapa) return <Navigate to={`/icofr/mapa/${mapa.id}`} replace />
  return (
    <ListPage
      kicker={`${project?.name ?? 'Semua project'}`}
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
    ktas: ktasOf(m),
    inisiator: !needsInisiator(m),
    scope: m.scope,
    controls: inScope.length,
    unassigned: inScope.filter((c) => !c.auditor).length,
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
      ['Nama KTA', f.ktas.join(',')],
    ] as const
  )
    .filter(([, v]) => !v || !String(v).trim())
    .map(([label]) => label)
  if (missing.length) errors.push(`Required: ${missing.join(', ')}.`)
  if (!f.inisiator) errors.push('Several KTAs: pick the KTA Inisiator first.')
  if (!f.scope.length) errors.push('The MAPA has no scope yet.')
  if (!f.controls) errors.push('The MAPA has no control in scope yet. Add a sub-proses in Ruang Lingkup.')
  if (f.unassigned) errors.push(`${f.unassigned} kontrol belum ditugaskan auditor. Tugaskan di langkah Penugasan.`)
  if (f.inactive.length) errors.push(`Inactive in Master Data: ${f.inactive.join(', ')}. Remove them from the MAPA first.`)
  if (f.pendingRemovals.length) errors.push(`Scope removal still In Review: ${f.pendingRemovals.join(', ')}.`)
  const warnings: string[] = []
  if (f.outsideAu.length) warnings.push(`Not in the Audit Universe of the PAT: ${f.outsideAu.join(', ')}.`)
  if (f.missingMd.length) warnings.push(`${f.missingMd.length} kontrol baru di Master Data belum ditarik ke MAPA. Tarik lewat Pull new controls di langkah Ruang Lingkup dan Kontrol.`)
  return { errors, warnings }
}

export const mapaChecks = (d: Data, m: Mapa) => submitCheck(submitFacts(d, m))

const stepOf = (id: string | null) => (id === 'ctl' ? 'scope' : id)

export function MapaDetail() {
  const { id } = useParams()
  const d = useData()
  const m = collection<Mapa & WfRecord>(d, 'mapa').find((x) => x.id === id)
  const dr = useDraft(m)
  const [dialog, setDialog] = useState<MapaDialogReq | null>(null)
  const [params] = useSearchParams()
  const stepParam = stepOf(params.get('step'))
  const [step, setStep] = useState(stepParam ?? 'info')
  useEffect(() => {
    if (stepParam) setStep(stepParam)
  }, [stepParam])
  if (!m) return <NotFound what="MAPA" back="/icofr/mapa" />
  const key = wfKey(d.wfCollections.find((c) => c.coll === 'mapa')!, m)
  const edit = canSubmit(d, key, m)
  const n = names(d)
  const approved = m.status === 'Approved'
  const doneIfApproved = approved ? 'done' : undefined
  const facts = submitFacts(d, m)
  const mark = (incomplete: boolean) => (approved ? 'done' : incomplete ? 'warn' : undefined)
  const unassigned = m.controls.filter((c) => c.scope === 'In Scope' && !c.auditor).length
  const open = (req: MapaDialogReq) => setDialog(req)
  const save = () => {
    const period = 'start' in dr.draft || 'end' in dr.draft
    const shifted = period ? shiftPeriod(m, dr.get('start'), dr.get('end'), d.pat.find((p) => p.id === m.pat)) : undefined
    if (shifted?.errors.length) return toast({ tone: 'err', title: 'MAPA not saved', message: shifted.errors.join(' ') })
    saveDraft<Mapa & WfRecord>(
      'mapa',
      m.id,
      dr.draft,
      (rec, draft) => {
        Object.assign(rec, draft)
        if (!shifted) return
        rec.milestones = shifted.milestones
        pushHistory(d, rec, 'Ubah Periode Audit', `${formatDate(m.start)} – ${formatDate(m.end)} ke ${formatDate(rec.start)} – ${formatDate(rec.end)}`)
      },
      'MAPA draft saved.',
    )
    if ('name' in dr.draft)
      store.update((data) => {
        const project = projectOfMapa(data, m.id)
        if (project) project.name = String(dr.draft.name)
      })
    dr.clear()
  }
  const lock = edit
    ? undefined
    : approved
      ? (
          <>
            MAPA sudah <b>Approved</b>, jadi isiannya terkunci. Untuk mengubah jadwal, anggaran, tim, atau ruang lingkup, gunakan tombol{' '}
            <b>Ajukan Adendum</b> di atas halaman.
          </>
        )
      : (
          <>
            Hanya Maker yang bisa mengubah MAPA saat status <b>New</b> atau <b>Need revision</b>.
          </>
        )
  return (
    <DetailPage
      kicker={m.nomor}
      title={m.name}
      statuses={[m.status]}
      meta={
        <>
          <Meta icon="file">
            {m.kind} v{m.version}
          </Meta>
          <Meta icon="calendar">{formatRange(m.start, m.end)}</Meta>
          <span className="basis-full flex items-center gap-4 min-w-0">
            <span title={ktaNames(d, m)} className="inline-flex min-w-0">
              <Meta icon="users">
                KTA {n.user(m.ktaInisiator || ktasOf(m)[0])}
                {ktasOf(m).length > 1 && ` +${ktasOf(m).length - 1}`}
              </Meta>
            </span>
            <Meta icon="user">MA {n.user(m.ma)}</Meta>
          </span>
        </>
      }
      actions={
        <>
          {approved && (
            <Button
              icon={<Icon name="plus" size={18} />}
              onPress={() =>
                ['KTA', 'HOA'].includes(currentRole(d))
                  ? open({ k: 'adendum' })
                  : toast({ tone: 'err', message: 'The addendum is made by KTA. Switch role.' })
              }
            >
              Ajukan Adendum
            </Button>
          )}
          {edit && <SaveDraftButton dirty={dr.dirty} onSave={save} />}
        </>
      }
    >
      {m.kind === 'Adendum MAPA' && !['Approved', 'Closed', 'Canceled'].includes(m.status) && (
        <Callout tone={m.status === 'Rejected' ? 'warn' : 'info'}>
          {m.status === 'In Review'
            ? `Adendum versi ${m.version} (${m.adendumType ?? 'Ruang Lingkup'}) sudah diajukan. ${waitLabel(d, 'mapa', m as unknown as WfRecord)}.`
            : m.status === 'Rejected'
              ? `Adendum versi ${m.version} dikembalikan untuk direvisi. Perbaiki lalu ajukan ulang di panel Approval.`
              : `Adendum versi ${m.version} belum diajukan. Lengkapi perubahannya, lalu ajukan di panel Approval.`}
        </Callout>
      )}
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
            sub: `${m.kind}, Versi ${m.version}`,
            state: mark(!facts.ma || !facts.ktas.length || !facts.inisiator),
            content: (
              <Parts label="Informasi">
                <MapaInfoSection m={m} edit={edit} dr={dr} />
                <MapaVersionSection m={m} />
              </Parts>
            ),
          },
          {
            id: 'tim',
            label: 'Tim',
            sub: `${(m.team ?? []).length} ATA, ${ktasOf(m).length} KTA`,
            state: mark(!facts.ma || !facts.ktas.length || !facts.inisiator || !(m.team ?? []).length),
            content: <MapaTeamSection m={m} edit={edit} dr={dr} />,
          },
          {
            id: 'scope',
            label: 'Ruang Lingkup dan Kontrol',
            short: 'Lingkup',
            sub: `${m.scope.length} proses, ${m.controls.length} kontrol`,
            state: mark(!facts.scope.length || !facts.controls || !!facts.pendingRemovals.length || !!facts.outsideAu.length || !!facts.inactive.length || !!facts.missingMd.length),
            content: (
              <Parts label="Ruang Lingkup dan Kontrol">
                <MapaScopeSection m={m} edit={edit} open={open} />
                <MapaRemovalsSection m={m} />
                <MapaControlsSection m={m} open={open} />
                <MapaProgramSection m={m} />
              </Parts>
            ),
          },
          {
            id: 'tugas',
            label: 'Penugasan',
            sub: unassigned ? `${unassigned} kontrol belum ditugaskan` : 'Semua kontrol ditugaskan',
            state: mark(unassigned > 0),
            content: <MapaAssignmentSection m={m} edit={edit} open={open} />,
          },
          {
            id: 'kesiapan',
            label: 'Kesiapan Uji',
            short: 'Kesiapan',
            sub: 'Checklist per kontrol',
            content: (
              <>
                <MapaLiniSection m={m} />
                <RetestProposals mapaId={m.id} />
              </>
            ),
          },
          {
            id: 'jadwal',
            label: 'Jadwal',
            sub: 'Milestone audit',
            state: doneIfApproved,
            content: (
              <>
                <MapaPeriodBar m={m} />
                <MapaScheduleSection m={m} edit={edit} />
              </>
            ),
          },
          {
            id: 'anggaran',
            label: 'Anggaran',
            sub: 'Anggaran audit',
            state: doneIfApproved,
            content: <MapaBudgetSection m={m} edit={edit} open={open} />,
          },
          {
            id: 'dokumen',
            label: 'Dokumen MAPA',
            short: 'Dokumen',
            sub: 'Preview and download',
            content: <MapaDocument m={m} />,
          },
        ]}
      />
      {dialog && <MapaDialogs m={m} dlg={dialog} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}
