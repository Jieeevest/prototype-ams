import { Fragment, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Gap, IllustrativeTag, ProposalNote } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { DataTable, Muted } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, LinkList, MultiLine, MutedText, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { EditDateRange, EditSelect, EditText, SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { FileField } from '../../../components/ui/FileField'
import { Icon } from '../../../components/ui/Icon'
import {
  ChipList,
  DocNo,
  InfoGroup,
  InfoNote,
  InfoPair,
  InfoStack,
  InfoTile,
  InfoTiles,
  PeopleList,
  PeriodBar,
  splitList,
} from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, KpiStrip, Section } from '../../../components/ui/Panels'
import { Parts } from '../../../components/ui/Parts'
import { ScopeTree, type ScopeCycle } from '../../../components/ui/ScopeTree'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TabPanel, Tabs } from '../../../components/ui/Tabs'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { ApprovalRoutes } from '../../../components/workflow/ApprovalRoutes'
import { WorkflowPanel, type SubmitCheck } from '../../../components/workflow/WorkflowPanel'
import type { Pat } from '../data/types'
import { saveDraft, useDraft } from '../../../lib/draft'
import { formatDate, rupiah } from '../../../lib/format'
import { elapsedPercent, names } from '../lookups'
import { collection, currentRole } from '../../../lib/store'
import { store, useData, type Data } from '../data'
import { canSubmit, listWorkflow, pushHistory, type WfRecord } from '../../../lib/workflow'
import { UploadDialog, canUpload } from './au/UploadDialog'
import {
  CreateProjectDialog,
  RemoveAppDialog,
  RemoveScopeDialog,
  ScopeDialog,
  UploadScopeDialog,
} from './pat/dialogs'
import { ManningDialog, ManningOverview, manningCurrent } from './pat/manning'
import {
  NOTE,
  PAT_TYPES,
  mapaCovered,
  projectsOf,
  removalsOf,
  scopingStale,
  subCyclesOf,
  userOptions,
} from './pat/shared'

const NO_MANNING = 'After the manning analysis'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const UPLOADED_PAT = {
  name: 'PAT ICoFR Tahun 2029',
  tipe: 'ICoFR',
  periode: '2029',
  metode: 'Onsite dan offsite',
  latar: 'Audit intern atas efektivitas pengendalian internal pelaporan keuangan tahun buku 2029.',
  sumber: 'Template PAT terunggah.',
  stakeholders: 'Direksi, Komite Audit, Lini 2 ICoFR',
  weights: { eff: 60, risk: 40 },
  scope: ['KR-01', 'KR-02', 'KA-01'],
}

function addPat(fields: Pick<Pat, 'name' | 'tipe' | 'periode'> & Partial<Pat>, action: string, note = '') {
  const id = `PAT-${fields.periode}-01`
  store.update((x) => {
    const rec: Pat = {
      id,
      nomor: `PAT/${fields.periode}/ICOFR/001`,
      latar: '',
      sumber: '',
      stakeholders: '',
      metode: '',
      ma: '',
      kta: '',
      start: '',
      end: '',
      weights: { eff: 50, risk: 50 },
      scope: [],
      projects: [],
      manning: null,
      status: 'New',
      step: -1,
      history: [],
      ...fields,
    }
    pushHistory(x, rec, action, note)
    x.pat.push(rec)
  })
  return id
}

function canCreate(d: Data) {
  if (currentRole(d) === 'TLASQ') return true
  toast({ tone: 'err', message: 'The Team Leader ASQ creates a PAT. Switch role in the top bar.' })
  return false
}

function CreatePatDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const d = useData()
  const [name, setName] = useState('')
  const [periode, setPeriode] = useState(() => String(Math.max(...d.pat.map((p) => +p.periode)) + 1))
  const existing = d.pat.find((p) => p.periode === periode.trim())
  const [tipe, setTipe] = useState('ICoFR')
  return (
    <Dialog
      isOpen
      isDismissable={!name}
      onOpenChange={(o) => !o && onClose()}
      title="Create New PAT"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!name.trim() || !periode.trim() || !!existing}
            onPress={() => {
              const id = addPat({ name: name.trim(), tipe: tipe || 'ICoFR', periode: periode.trim() }, 'Create')
              close()
              navigate(`/icofr/pat/${id}`)
            }}
          >
            Create
          </Button>
        </>
      )}
    >
      <TextField label="Nama PAT" isRequired size="md" value={name} onChange={setName} />
      <div className="grid grid-cols-[1fr_1fr] gap-3">
        <TextField
          label="Periode"
          isRequired
          size="md"
          value={periode}
          onChange={setPeriode}
          errorMessage={existing ? `PAT periode ${existing.periode} sudah ada: ${existing.nomor}.` : undefined}
        />
        <Select
          label="Tipe PAT"
          size="md"
          items={PAT_TYPES.map((t) => ({ id: t, label: t }))}
          value={tipe}
          onChange={(k) => setTipe(String(k ?? 'ICoFR'))}
        />
      </div>
    </Dialog>
  )
}

function PatUploadDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const d = useData()
  return (
    <UploadDialog
      kind="pat"
      onClose={onClose}
      onUpload={() => {
        const existing = d.pat.find((p) => p.periode === UPLOADED_PAT.periode)
        if (existing) return toast({ tone: 'err', message: `PAT periode ${existing.periode} sudah ada: ${existing.nomor}.` })
        const id = addPat({ ...UPLOADED_PAT, scope: [...UPLOADED_PAT.scope] }, 'Upload New PAT', 'PAT_ICoFR_2029.xlsx')
        toast({ tone: 'ok', title: 'Upload saved', message: 'A new PAT was created with status New.' })
        navigate(`/icofr/pat/${id}`)
      }}
      preview={() => (
        <DataTable
          label="Data yang disimpan"
          rowKey={(r) => r.name}
          rows={[UPLOADED_PAT]}
          columns={[
            { id: 'name', header: 'Nama PAT', cell: (r) => <b>{r.name}</b> },
            { id: 'per', header: 'Periode', cell: (r) => r.periode },
            { id: 'bobot', header: 'Rasio Bobot', cell: (r) => `${r.weights.eff}% / ${r.weights.risk}%` },
            { id: 'scope', header: 'Sub-Cycle', cell: (r) => r.scope.join(', ') },
          ]}
        />
      )}
    />
  )
}

export function PatList() {
  const d = useData()
  const n = names(d)
  const [open, setOpen] = useState<null | 'upload' | 'new'>(null)
  const mandays = (p: Pat) => p.manning?.mandays
  return (
    <ListPage
      title="Annual Audit Plan (PAT)"
      sub="The annual audit plan drawn from the Audit Universe, validated by ASQ and HOA, then approved by the SEVP SKAI."
      actions={
        <>
          <Button variant="secondary" icon={<Icon name="upload" size={20} />} onPress={() => canUpload(d) && setOpen('upload')}>
            Upload New PAT
          </Button>
          <Button icon={<Icon name="plus" size={20} />} onPress={() => canCreate(d) && setOpen('new')}>
            Create New PAT
          </Button>
        </>
      }
    >
      <ListView
        id="pat"
        rows={d.pat}
        fields={[
          { k: 'nomor', label: 'Nomor', get: (p) => p.nomor ?? '' },
          { k: 'name', label: 'Nama PAT', get: (p) => p.name ?? '' },
          { k: 'tipe', label: 'Tipe PAT', type: 'enum', get: (p) => String(p.tipe ?? '') },
          { k: 'periode', label: 'Periode', type: 'enum', get: (p) => p.periode },
          { k: 'scope', label: 'Sub-Cycle', type: 'number', get: (p) => p.scope.length },
          { k: 'mapa', label: 'Proyek MAPA', type: 'number', get: (p) => projectsOf(d, p).length },
          { k: 'start', label: 'Mulai', type: 'date', get: (p) => p.start },
          { k: 'end', label: 'Selesai', type: 'date', get: (p) => p.end },
          { k: 'status', label: 'Status', type: 'enum', get: (p) => p.status },
        ]}
        noun={['annual plan', 'annual plans']}
        href={(p) => `/icofr/pat/${p.id}`}
        {...listWorkflow(d, 'pat')}
        card={(p) => {
          const pct = elapsedPercent(p.start, p.end)
          return {
            code: p.nomor,
            title: p.name ?? p.id,
            sub: `${String(p.tipe ?? '')}${p.start ? ` (${formatDate(p.start)} to ${formatDate(p.end)})` : ''}`,
            icon: 'nv-plan',
            status: ['status'],
            tags: ['periode'],
            facts: [
              ['Sub-Cycle', p.scope.length],
              ['Proyek MAPA', projectsOf(d, p).length],
              ['Estimasi Mandays', mandays(p) || '-'],
            ],
            meter: pct === null ? undefined : { label: 'Plan period elapsed', pct },
            people: [p.ma, p.kta].filter(Boolean).map((u) => n.user(String(u))),
          }
        }}
      />
      {open === 'upload' && <PatUploadDialog onClose={() => setOpen(null)} />}
      {open === 'new' && <CreatePatDialog onClose={() => setOpen(null)} />}
    </ListPage>
  )
}

function scopeTree(d: Data, pat: Pat): ScopeCycle[] {
  const n = names(d)
  const hidden = new Set((pat.removedApps ?? []).map((r) => `${r.bp}|${r.app}`))
  const scs = subCyclesOf(d, pat.scope)
  return [...new Set(scs.map((s) => s.bc))].map((bc) => ({
    name: n.bc(bc),
    scs: scs
      .filter((s) => s.bc === bc)
      .map((s) => ({
        id: s.id,
        name: s.name,
        desc: s.desc,
        bps: d.businessProcesses
          .filter((b) => b.sc === s.id)
          .map((b) => ({
            id: b.id,
            name: b.name,
            owner: b.bpo || s.owner || '-',
            apps: b.apps.filter((a) => !hidden.has(`${b.id}|${a}`)).map((a) => n.asset(a)),
          })),
      })),
  }))
}

function submitChecks(d: Data, pat: Pat): SubmitCheck {
  const errors: string[] = []
  const warnings: string[] = []
  const missing = (
    [
      [pat.name, 'Nama PAT'],
      [pat.periode, 'Periode'],
      [pat.ma, 'Nama MA'],
      [pat.kta, 'Nama KTA'],
      [pat.start, 'Start Date'],
      [pat.end, 'End Date'],
    ] as const
  )
    .filter(([v]) => !String(v ?? '').trim())
    .map(([, label]) => label)
  if (missing.length) errors.push(`Required: ${missing.join(', ')}.`)
  if (!pat.scope.length) errors.push('The scope has no sub-cycle yet.')
  const pending = removalsOf(d, pat)
    .filter((r) => r.step >= 0)
    .map((r) => r.target)
  if (pending.length) errors.push(`Sub-cycle removal still In Review: ${pending.join(', ')}.`)
  const inactive = pat.scope.filter((id) => {
    const sc = d.subCycles.find((s) => s.id === id)
    return !sc || sc.status !== 'Approved' || (sc.active ?? 'Aktif') !== 'Aktif'
  })
  if (inactive.length) errors.push(`Sub-cycle inactive in Master Data: ${inactive.join(', ')}.`)
  const auCycles = d.au.filter((a) => a.status === 'Approved' && a.active === 'Aktif')
  const notInAu = pat.scope.filter((id) => !auCycles.some((a) => a.cycles.includes(d.subCycles.find((s) => s.id === id)?.bc ?? '')))
  if (notInAu.length) warnings.push(`Not in an Approved, active Audit Universe: ${notInAu.join(', ')}. Check the AU against Master Data.`)
  const scoping = (d.scoping ?? []).find((s) => s.id === pat.scoping)
  if (!scoping) warnings.push('No scoping evaluation is referenced.')
  else if (pat.periode && scopingStale(pat.periode, scoping.tahun))
    warnings.push(`The scoping worksheet is for ${scoping.tahun}, more than one fiscal year before ${pat.periode}.`)
  return { errors, warnings }
}

function RemovalRequests({ d, pat }: { d: Data; pat: Pat }) {
  const n = names(d)
  const list = removalsOf(d, pat)
  return (
    <Section title="Permintaan Penghapusan Sub-Cycle (BRD, bukan dari UI Simulasi)">
      {list.length ? (
        <div className="flex flex-col gap-4 min-w-0">
          {list.map((r) => (
            <div key={r.id} className="flex flex-col gap-3">
              <FieldGrid
                fields={[
                  { label: 'Nomor permintaan', value: r.id },
                  { label: 'Status', value: <StatusPill label={r.status} /> },
                  { label: 'Sub-Cycle', full: true, value: `${r.target}: ${n.sc(r.target)}` },
                  { label: 'Justifikasi Penghapusan', full: true, value: <MultiLine>{r.justification}</MultiLine> },
                ]}
              />
              <WorkflowPanel coll="removals" rec={r} title={`Penghapusan ${r.id}`} />
            </div>
          ))}
        </div>
      ) : (
        <Callout>Belum ada permintaan penghapusan.</Callout>
      )}
    </Section>
  )
}

function RemovedApps({ d, pat }: { d: Data; pat: Pat }) {
  const n = names(d)
  const removed = pat.removedApps ?? []
  if (!removed.length) return null
  return (
    <Section title="Aplikasi yang dihapus dari proses ITGC">
      <DataTable
        label="Aplikasi yang dihapus"
        rowKey={(r) => `${r.bp}|${r.app}`}
        rows={removed}
        columns={[
          { id: 'bp', header: 'Business Process', cell: (r) => r.bp },
          { id: 'app', header: 'Aplikasi', cell: (r) => n.asset(r.app) },
          { id: 'just', header: 'Justifikasi', cell: (r) => <MultiLine>{r.justification}</MultiLine> },
          { id: 'at', header: 'Tanggal', cell: (r) => formatDate(r.at.slice(0, 10)) },
        ]}
      />
    </Section>
  )
}

function TeamCapacity({ d, pat }: { d: Data; pat: Pat }) {
  const n = names(d)
  const year = pat.periode
  const roles = new Map<string, string>()
  const spans = new Map<string, Array<{ start: string; end: string }>>()
  for (const m of d.mapa) {
    if (!m.start || !m.end || m.end < `${year}-01-01` || m.start > `${year}-12-31`) continue
    const crew: Array<[string | undefined, string]> = [
      [m.ma, 'MA'],
      ...(m.ktas ?? [m.kta]).map((u): [string, string] => [u, 'KTA']),
      ...(m.team ?? []).map((u): [string, string] => [u, 'ATA']),
    ]
    for (const [user, role] of crew) {
      if (!user) continue
      if (!roles.has(user)) roles.set(user, role)
      spans.set(user, [...(spans.get(user) ?? []), { start: m.start, end: m.end }])
    }
  }
  const rows = [...spans.entries()].map(([id, list]) => ({
    id,
    name: n.user(id),
    role: roles.get(id) ?? '',
    months: MONTHS.map((_, i) => {
      const from = `${year}-${String(i + 1).padStart(2, '0')}-01`
      const to = `${year}-${String(i + 1).padStart(2, '0')}-31`
      return list.filter((s) => s.start <= to && s.end >= from).length
    }),
  }))
  return (
    <Section title={`Kapasitas Tim Audit ${year}`}>
      <DataTable
        label="Kapasitas tim audit per bulan"
        rowKey={(r) => r.id}
        rows={rows.sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name))}
        empty="Belum ada proyek MAPA dengan periode pada tahun ini."
        columns={[
          {
            id: 'who',
            header: 'Auditor',
            cell: (r) => (
              <>
                <b>{r.name}</b>
                <Muted>{r.role}</Muted>
              </>
            ),
          },
          ...MONTHS.map((m, i) => ({
            id: m,
            header: m,
            align: 'end' as const,
            cell: (r: (typeof rows)[number]) =>
              r.months[i] >= 2 ? <StatusPill label={String(r.months[i])} tone="amber" size="sm" /> : r.months[i] || <MutedText>-</MutedText>,
          })),
        ]}
      />
      <p className={NOTE}>Angka = jumlah proyek MAPA (semua PAT) yang berjalan pada bulan itu. Dua atau lebih ditandai.</p>
    </Section>
  )
}

export function PatDetail() {
  const { id } = useParams()
  const d = useData()
  const pat = collection<Pat & WfRecord>(d, 'pat').find((p) => p.id === id)
  const draft = useDraft(pat)
  const [tab, setTab] = useState('ICoFR')
  const [open, setOpen] = useState<null | 'create' | 'add' | 'rm' | 'app' | 'upload' | 'proj' | 'manning'>(null)
  if (!pat) return <NotFound what="PAT" back="/icofr/pat" />

  const n = names(d)
  const role = currentRole(d)
  const edit = canSubmit(d, 'pat', pat)
  const w = pat.weights ?? { eff: 50, risk: 50 }
  const eff = +draft.get('eff', w.eff)
  const risk = +draft.get('risk', w.risk)
  const projects = projectsOf(d, pat)
  const budget = projects.reduce((sum, m) => sum + (m.budget?.rencana ?? []).reduce((t, b) => t + (+b.jumlah || 0), 0), 0)
  const mandays = pat.manning?.mandays
  const ata = pat.manning?.auditors
  const scoping = (d.scoping ?? []).find((s) => s.id === pat.scoping)
  const save = () => {
    if (!draft.get('name')?.trim()) {
      toast({ tone: 'err', message: 'Nama PAT is required.' })
      return
    }
    const start = draft.get('start', '')
    const end = draft.get('end', '')
    if (start && end && end < start) {
      toast({ tone: 'err', message: 'End Date cannot be before Start Date.' })
      return
    }
    if (Number.isNaN(eff) || Number.isNaN(risk) || eff < 0 || risk < 0 || eff + risk !== 100) {
      toast({ tone: 'err', message: `Rasio Bobot must total 100% (now ${(eff || 0) + (risk || 0)}%).` })
      return
    }
    saveDraft<Pat>('pat', pat.id, draft.draft, (rec, values) => {
      Object.assign(rec, Object.fromEntries(Object.entries(values).filter(([k]) => !['eff', 'risk', 'bobotFile'].includes(k))))
      rec.weights = { eff, risk }
    })
    draft.clear()
  }
  const people = (
    [
      [pat.ma, 'Manajer Audit'],
      [pat.kta, 'Ketua Tim Audit'],
    ] as const
  )
    .filter(([u]) => !!u)
    .map(([u, r]) => ({ name: n.user(u), role: r }))

  const scopingRef = (
    <>
      {scoping ? (
        <>
          <DocLink href={`/icofr/scoping/${scoping.id}`}>{scoping.nomor}</DocLink>{' '}
          <MutedText>
            Tahun buku {scoping.tahun}, {scoping.kkL2}
          </MutedText>
        </>
      ) : (
        <MutedText>Not referenced</MutedText>
      )}
      {scoping && scopingStale(pat.periode, scoping.tahun) && (
        <Callout tone="warn">
          The scoping worksheet is for {scoping.tahun}. SOP Modul 4 allows the current worksheet or one at most one fiscal year older than
          the PAT period {pat.periode}.
        </Callout>
      )}
    </>
  )

  const info = edit ? (
    <Section title="Perencanaan Audit Tahunan Information">
      <FieldGrid
        fields={[
          {
            label: 'Nama PAT',
            value: <EditText edit={edit} label="Nama PAT" value={draft.get('name')} onChange={(v) => draft.set('name', v)} />,
          },
          { label: 'Status PAT', value: <StatusPill label={pat.status} solid /> },
          {
            label: 'Nomor PAT',
            full: true,
            value: (
              <>
                {pat.nomor} <MutedText>Automated by system</MutedText>
              </>
            ),
          },
          {
            label: 'Latar Belakang dan Tujuan',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Latar Belakang dan Tujuan"
                rows={4}
                value={draft.get('latar', '')}
                onChange={(v) => draft.set('latar', v)}
              />
            ),
          },
          {
            label: 'Sumber Informasi',
            full: true,
            value: (
              <EditText edit={edit} label="Sumber Informasi" rows={2} value={draft.get('sumber', '')} onChange={(v) => draft.set('sumber', v)} />
            ),
          },
          {
            label: 'Evaluasi Ruang Lingkup ICoFR (dasar objek audit)',
            full: true,
            value: (
              <>
                <EditSelect
                  edit={edit}
                  label="Evaluasi Ruang Lingkup ICoFR"
                  value={draft.get('scoping', '')}
                  options={(d.scoping ?? []).map((s): [string, string] => [s.id, `${s.nomor}, Tahun buku ${s.tahun} (${s.status})`])}
                  onChange={(v) => draft.set('scoping', v)}
                />
                {scopingRef}
              </>
            ),
          },
          {
            label: 'Nama MA',
            full: true,
            value: (
              <EditSelect
                edit={edit}
                label="Nama MA"
                value={draft.get('ma', '')}
                options={userOptions(d, ['MA'])}
                onChange={(v) => draft.set('ma', v)}
                view={n.user(pat.ma)}
              />
            ),
          },
          {
            label: 'Nama KTA',
            full: true,
            value: (
              <EditSelect
                edit={edit}
                label="Nama KTA"
                value={draft.get('kta', '')}
                options={userOptions(d, ['KTA'])}
                onChange={(v) => draft.set('kta', v)}
                view={n.user(pat.kta)}
              />
            ),
          },
          {
            label: 'Start and End Date',
            full: true,
            value: (
              <EditDateRange
                edit={edit}
                label="Start and End Date"
                start={draft.get('start', '')}
                end={draft.get('end', '')}
                onChange={(s, e) => {
                  draft.set('start', s)
                  draft.set('end', e)
                }}
              />
            ),
          },
          {
            label: 'Estimasi Anggaran',
            full: true,
            value: (
              <>
                {rupiah(budget)} <MutedText>from the MAPA projects</MutedText>
              </>
            ),
          },
          {
            label: 'Estimasi Total Mandays',
            full: true,
            value: (
              <>
                {mandays == null ? NO_MANNING : `${mandays.toLocaleString('id-ID')} hari`} <MutedText>from the manning analysis</MutedText>
              </>
            ),
          },
          {
            label: 'Estimasi Kebutuhan ATA',
            full: true,
            value: (
              <>
                {ata == null ? NO_MANNING : `${ata} orang`} <MutedText>from the manning analysis</MutedText>
              </>
            ),
          },
        ]}
      />
    </Section>
  ) : (
    <Section title="Perencanaan Audit Tahunan Information">
      <PatSummary pat={pat} projects={projects} budget={rupiah(budget)} mandays={mandays} ata={ata} people={people} />
      <FieldGrid fields={[{ label: 'Evaluasi Ruang Lingkup ICoFR (dasar objek audit)', full: true, value: scopingRef }]} />
      <p className={NOTE}>Anggaran dari Proyek MAPA; mandays dan kebutuhan auditor dari Manning Analysis.</p>
    </Section>
  )

  const total = Math.max(1, (eff || 0) + (risk || 0))
  const weights = (
    <Section
      title="Rasio Bobot Rating Audit"
      actions={<Gap ids={['WP-14']} note="The 2025 rating workpaper scores per auditee unit with its own components, not with PAT weights." />}
    >
      {edit && (
        <FieldGrid
          fields={[
            {
              label: 'Rasio Bobot Tingkat Efektivitas Pengendalian',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  type="number"
                  label="Rasio Bobot Tingkat Efektivitas Pengendalian"
                  value={draft.get('eff', w.eff)}
                  onChange={(v) => draft.set('eff', v)}
                  view={`${w.eff}%`}
                />
              ),
            },
            {
              label: 'Rasio Bobot Tingkat Risiko',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  type="number"
                  label="Rasio Bobot Tingkat Risiko"
                  value={draft.get('risk', w.risk)}
                  onChange={(v) => draft.set('risk', v)}
                  view={`${w.risk}%`}
                />
              ),
            },
            {
              label: 'Dokumen justifikasi',
              full: true,
              value: <FileField label="Dokumen justifikasi" onChange={(files) => draft.set('bobotFile', files.join(', '))} />,
            },
          ]}
        />
      )}
      <div className="flex h-6 mt-4 rounded-sm overflow-hidden font-sans text-12" aria-label={`Efektivitas ${eff}%, Risiko ${risk}%`}>
        <span
          className="flex items-center px-2 bg-brand-600 text-white whitespace-nowrap overflow-hidden"
          style={{ width: `${(100 * (eff || 0)) / total}%` }}
        >
          Efektivitas {eff || 0}%
        </span>
        <span className="flex items-center px-2 bg-sky-300 text-ink whitespace-nowrap overflow-hidden" style={{ width: `${(100 * (risk || 0)) / total}%` }}>
          Risiko {risk || 0}%
        </span>
      </div>
      <Callout>Jumlah kedua bobot harus 100%. Skala rating audit akhir belum tersedia di dokumen yang diterima.</Callout>
    </Section>
  )

  const extra = (
    <Section title="Informasi tambahan BRD (tidak ada di UI Simulasi)">
      <FieldGrid
        fields={[
          {
            label: 'Tipe PAT',
            value: (
              <EditSelect edit={edit} label="Tipe PAT" value={draft.get('tipe', '')} options={PAT_TYPES} onChange={(v) => draft.set('tipe', v)} />
            ),
          },
          { label: 'Periode', value: pat.periode },
          {
            label: 'Metode Pelaksanaan PAT',
            full: true,
            value: (
              <EditSelect
                edit={edit}
                label="Metode Pelaksanaan PAT"
                value={draft.get('metode', '')}
                options={['Onsite', 'Offsite', 'Onsite dan offsite']}
                onChange={(v) => draft.set('metode', v)}
              />
            ),
          },
          {
            label: 'Stakeholders',
            full: true,
            value: (
              <EditText edit={edit} label="Stakeholders" value={draft.get('stakeholders', '')} onChange={(v) => draft.set('stakeholders', v)} />
            ),
          },
        ]}
      />
    </Section>
  )

  const routes = (
    <Section title="Rute persetujuan">
      <ApprovalRoutes current="pat" currentLabel="This PAT" routes={[{ key: 'pat', label: 'PAT', wf: d.workflows.pat }]} />
    </Section>
  )

  const isTl = role === 'TLASQ'
  const canRemoveScope = isTl && pat.step < 0 && pat.status !== 'Canceled'
  const scopeActions = isTl ? (
    <>
      {edit && (
        <Button variant="secondary" size="sm" icon={<Icon name="upload" size={16} />} onPress={() => setOpen('upload')}>
          Upload File Scope Audit
        </Button>
      )}
      {canRemoveScope && (
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon name="trash" size={16} />}
          isDisabled={!pat.scope.length}
          onPress={() => setOpen('rm')}
        >
          Remove Sub-Cycle
        </Button>
      )}
      {edit && (
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon name="trash" size={16} />}
          isDisabled={!pat.scope.length}
          onPress={() => setOpen('app')}
        >
          Remove Application
        </Button>
      )}
      {edit && (
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon name="plus" size={16} />}
          isDisabled={!pat.scope.length}
          onPress={() => setOpen('add')}
        >
          Add Sub-Cycle
        </Button>
      )}
      {edit && (
        <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setOpen('create')}>
          Create Scope Audit
        </Button>
      )}
    </>
  ) : undefined

  const scope = (
    <Tabs
      label="Kategori objek audit"
      items={PAT_TYPES.map((t) => ({ id: t, label: t, count: t === 'ICoFR' ? pat.scope.length : undefined }))}
      selectedKey={tab}
      onSelectionChange={(k) => setTab(String(k))}
    >
      {PAT_TYPES.map((t) => (
        <TabPanel key={t} id={t}>
          <div className="flex flex-col gap-4 min-w-0">
            {t === 'ICoFR' ? (
              <>
                <ScopeTree
                  bcs={scopeTree(d, pat)}
                  empty={<Callout>Belum ada ruang lingkup.</Callout>}
                  actions={scopeActions}
                />
                <div className="flex flex-col gap-4 min-w-0">
                  {!isTl && <Callout>Perubahan ruang lingkup dilakukan oleh Team Leader ASQ.</Callout>}
                  {isTl && !edit && (
                    <Callout>
                      The scope is locked while the PAT is <b>{pat.status}</b>; it changes only while the PAT is New or sent back.
                      {canRemoveScope ? ' A sub-cycle removal can still be requested.' : ''}
                    </Callout>
                  )}
                  <ProposalNote>
                    Penghapusan sub-cycle menjadi permintaan yang disetujui Kepala Divisi ASQ, bukan penghapusan langsung seperti pada UI Simulasi.
                  </ProposalNote>
                </div>
                <RemovedApps d={d} pat={pat} />
              </>
            ) : (
              <Section title="Ruang Lingkup Objek Audit">
                <div className="flex flex-col items-center gap-1 p-8 text-gray-700 text-center">
                  <b>No {t} audit objects</b>
                  <span>The prototype builds only the ICoFR category, so duplicates across category sheets cannot occur here.</span>
                </div>
              </Section>
            )}
            <RemovalRequests d={d} pat={pat} />
          </div>
        </TabPanel>
      ))}
    </Tabs>
  )

  const covered = mapaCovered(d, pat)
  const unassigned = pat.scope.filter((s) => !covered.has(s))
  const mapaSteps = d.workflows.mapa.steps.length
  const canCreateProject = !(pat.status === 'New' || pat.status === 'Rejected' || (pat.status === 'In Review' && pat.step === 0))
  const createProject = () => {
    if (!['HOA', 'KTA'].includes(currentRole(d))) {
      toast({ tone: 'err', message: 'HOA or the KTA creates projects. Switch role in the top bar.' })
      return
    }
    setOpen('proj')
  }
  const approved = projects.filter((m) => m.status === 'Approved' || m.status === 'Closed').length
  const mapaTab = (
    <>
      <Section
        title="Memorandum Analisis Perencanaan Audit"
        actions={
          <>
            <Gap
              ids={['BRD-PAT-1']}
              note="Open BRI decision: BRD 02 has the Kepala Divisi HOA approve each MAPA project during the PAT; BRD 03 routes the MAPA to the MA, then the Internal Audit Head. The prototype keeps the BRD 03 chain and sets Validated by HOA automatically once every MAPA project is Approved."
            />
            <Button size="sm" icon={<Icon name="plus" size={16} />} isDisabled={!canCreateProject} onPress={createProject}>
              Create Project
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4 min-w-0">
          <LinkList
            empty="Belum ada proyek MAPA."
            rows={projects.map((m) => ({
              key: m.id,
              icon: 'nv-memo',
              id: m.nomor,
              title: m.name,
              meta: [d.projects.find((p) => p.id === m.project)?.kind ?? '', `${formatDate(m.start)} s.d. ${formatDate(m.end)}`, m.latar],
              side: <StatusPill label={m.status} size="sm" />,
              href: `/icofr/mapa/${m.id}`,
            }))}
          />
          {unassigned.length > 0 && <Callout tone="warn">Sub-cycle belum masuk proyek MAPA: {unassigned.map((s) => n.sc(s)).join(', ')}</Callout>}
          {!canCreateProject && (
            <Callout>Create Project opens once the Kepala Divisi ASQ has validated the PAT (Validated by ASQ).</Callout>
          )}
          <Callout>
            Divisi HOA membuat project Interim, Year-End dan DCP dari PAT; tiap project punya satu MAPA. PAT menjadi <b>Validated by HOA</b> secara otomatis setelah
            seluruh proyek MAPA-nya Approved
            {projects.length ? ` (${approved} dari ${projects.length} Approved)` : ''}.
          </Callout>
        </div>
      </Section>
      <Section title="Progress Memorandum Analisis Perencanaan Audit">
        <div className="flex flex-col gap-4 min-w-0">
          {projects.length ? (
            <div className="grid grid-cols-[minmax(0,_1.4fr)_minmax(0,_2fr)_160px] gap-3 items-center">
              {projects.map((m) => {
                const pct =
                  m.status === 'Approved' || m.status === 'Closed' ? 100 : m.step >= 0 ? Math.round(((m.step + 1) / (mapaSteps + 1)) * 100) : 0
                return (
                  <Fragment key={m.id}>
                    <div>
                      <DocLink href={`/icofr/mapa/${m.id}`}>{m.nomor}</DocLink>
                      <Muted>{m.name}</Muted>
                    </div>
                    <i
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                      aria-label={`Progress ${m.nomor}`}
                      className="block h-3.5 rounded-full bg-canvas overflow-hidden"
                    >
                      <s className="block h-full bg-brand-600" style={{ width: `${pct}%` }} />
                    </i>
                    <span>
                      <StatusPill label={m.status} size="sm" /> <MutedText>{pct}%</MutedText>
                    </span>
                  </Fragment>
                )
              })}
            </div>
          ) : (
            <Callout>Belum ada proyek MAPA.</Callout>
          )}
          <p className={NOTE}>
            Progres = tahap persetujuan MAPA (Maker, Review MA, Persetujuan IAH). <IllustrativeTag>Inferred</IllustrativeTag>
          </p>
        </div>
      </Section>
      <TeamCapacity d={d} pat={pat} />
    </>
  )

  const manning = pat.manning
  const current = manningCurrent(d, pat)
  const manningTab = (
    <Section
      title="Manning Analysis"
      actions={
        <Button
          size="sm"
          icon={<Icon name="refresh" size={16} />}
          onPress={() =>
            currentRole(d) === 'KDASQ'
              ? setOpen('manning')
              : toast({ tone: 'err', message: 'The Kepala Divisi ASQ performs the manning analysis. Switch role in the top bar.' })
          }
        >
          Perform Manning Analysis
        </Button>
      }
    >
      <div className="flex flex-col gap-4 min-w-0">
        {manning && (
          <KpiStrip
            label="Manning analysis"
            items={[
              { label: 'Total manhour', value: manning.manhour.toLocaleString('id-ID'), foot: 'Seluruh proyek MAPA' },
              { label: 'Total mandays', value: (manning.mandays ?? 0).toLocaleString('id-ID'), foot: 'Estimasi Total Mandays PAT' },
              {
                label: 'Auditors in one year',
                value: String(manning.auditors),
                tone: 'deep',
                foot: `Manhour / FTE ${manning.jamPerFte ?? pat.jamPerFte ?? '-'} jam`,
              },
            ]}
          />
        )}
        {!manning && (
          <p className={NOTE}>Manning analysis belum dilakukan. Kepala Divisi ASQ menjalankan analisis setelah PAT divalidasi HOA.</p>
        )}
        {manning && current.manhour !== manning.manhour && (
          <Callout tone="warn">
            The MAPA projects changed since the last analysis (now {current.manhour.toLocaleString('id-ID')} manhour). Perform the manning
            analysis again.
          </Callout>
        )}
        <h3 className="m-0 text-14 font-semibold text-ink">Rincian per Proyek MAPA</h3>
        <ManningOverview d={d} pat={pat} />
      </div>
    </Section>
  )

  return (
    <DetailPage
      kicker={pat.nomor}
      title={pat.name}
      statuses={[pat.status]}
      meta={
        <MutedText>
          {pat.nomor}, {formatDate(pat.start)} s.d. {formatDate(pat.end)}
        </MutedText>
      }
      actions={edit && <SaveDraftButton dirty={draft.dirty} onSave={save} />}
    >
      <SteppedPage
        label="PAT steps"
        lock={editLock(d, 'pat', edit, pat, 'PAT')}
        approval={
          <>
            <WorkflowPanel coll="pat" rec={pat} title="PAT" checks={() => submitChecks(d, pat)} />
            <ProposalNote>
              Lampiran Status PAT pada BRD hanya memuat New, In Review, Approved, Rejected; status Validated by ASQ dan Validated by HOA berasal
              dari narasi BRD (hal. 10-12, 40, 55, 61).
            </ProposalNote>
          </>
        }
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: 'Data PAT dan rasio bobot',
            content: (
              <Parts label="Informasi">
                {info}
                {weights}
                {edit ? extra : routes}
              </Parts>
            ),
          },
          { id: 'scope', label: 'Ruang Lingkup', sub: 'Objek audit per jenis', content: <Parts label="Ruang Lingkup">{scope}</Parts> },
          { id: 'mapa', label: 'Proyek MAPA', sub: `${projects.length} proyek`, content: <Parts label="Proyek MAPA">{mapaTab}</Parts> },
          { id: 'manning', label: 'Manning Analysis', sub: 'Kebutuhan sumber daya', content: manningTab },
        ]}
      />
      {(open === 'create' || open === 'add') && <ScopeDialog pat={pat} create={open === 'create'} onClose={() => setOpen(null)} />}
      {open === 'rm' && <RemoveScopeDialog pat={pat} onClose={() => setOpen(null)} />}
      {open === 'app' && <RemoveAppDialog pat={pat} onClose={() => setOpen(null)} />}
      {open === 'upload' && <UploadScopeDialog pat={pat} onClose={() => setOpen(null)} />}
      {open === 'proj' && <CreateProjectDialog pat={pat} onClose={() => setOpen(null)} />}
      {open === 'manning' && <ManningDialog pat={pat} onClose={() => setOpen(null)} />}
    </DetailPage>
  )
}

function PatSummary({
  pat,
  projects,
  budget,
  mandays,
  ata,
  people,
}: {
  pat: Pat
  projects: Array<{ id: string; nomor: string }>
  budget: string
  mandays?: number
  ata?: number
  people: Array<{ name: string; role: string }>
}) {
  const sources = splitList(pat.sumber)
  const holders = splitList(pat.stakeholders)
  const first = projects[0]
  return (
    <InfoStack>
      <InfoTiles>
        <InfoTile icon="file" label="Nomor PAT" value={<DocNo value={pat.nomor} />} sub={<StatusPill label={pat.status} size="sm" solid />} />
        <InfoTile
          icon="nv-plan"
          label="Tipe PAT"
          value={pat.tipe || '-'}
          sub={[pat.periode && `Periode ${pat.periode}`, pat.metode].filter(Boolean).join(', ') || undefined}
        />
        <InfoTile
          icon="shield"
          label="Scope"
          value={`${pat.scope.length} sub-cycles`}
          sub={
            first && projects.length === 1 ? (
              <>
                1 MAPA project: <DocLink href={`/icofr/mapa/${first.id}`}>{first.nomor}</DocLink>
              </>
            ) : (
              `${projects.length} MAPA projects`
            )
          }
        />
        <InfoTile
          icon="chart"
          label="Estimasi anggaran"
          value={budget}
          sub={
            mandays == null
              ? 'Mandays and ATA after the manning analysis'
              : `${mandays.toLocaleString('id-ID')} mandays, ${ata} ATA, from the manning analysis`
          }
        />
      </InfoTiles>
      <InfoPair>
        <InfoGroup label="Penanggung jawab">
          <PeopleList list={people} />
        </InfoGroup>
        <InfoGroup label="Periode PAT">
          <PeriodBar start={pat.start} end={pat.end} unset="Set the start and end date in edit mode." />
        </InfoGroup>
      </InfoPair>
      <InfoNote icon="flag" label="Latar belakang dan tujuan">
        {pat.latar || '-'}
      </InfoNote>
      {(sources.length > 0 || holders.length > 0) && (
        <InfoPair>
          {sources.length > 0 && (
            <InfoGroup label="Sumber informasi">
              <ChipList icon="link" items={sources} />
            </InfoGroup>
          )}
          {holders.length > 0 && (
            <InfoGroup label="Stakeholders">
              <ChipList icon="users" items={holders} />
            </InfoGroup>
          )}
        </InfoPair>
      )}
    </InfoStack>
  )
}
