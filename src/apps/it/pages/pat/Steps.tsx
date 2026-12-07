import type { ReactNode } from 'react'
import { Gap, ProposalNote } from '../../../../components/review/Annotations'
import { BudgetSummary, money } from '../../../../components/plan/Budget'
import { ScheduleGantt } from '../../../../components/plan/Gantt'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { LinkList, MutedText } from '../../../../components/ui/Detail'
import { EditSelect, EditText } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { ChipList, InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList, breakSlashes } from '../../../../components/ui/Info'
import { Callout, KpiStrip, Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import type { useDraft } from '../../../../lib/draft'
import { pushHistory, canSubmit, type WfRecord } from '../../../../lib/workflow'
import { store, type Data } from '../../data'
import type { Pat, PatObject, PatProject, PatWeights } from '../../data/types'
import { MANNING, SAMPLES_BY_FREQUENCY } from '../../lookups'
import { SHEETS, auditorsFor, manningOf, projectErrors, round1, themeGroups, updatePat, weightsError } from './plan'

export type PatDialog = null | 'reg' | 'theme' | { out: PatObject } | { project: PatProject }

type Draft = ReturnType<typeof useDraft>

interface StepProps {
  d: Data
  pat: Pat
  projects: PatProject[]
  edit: boolean
  role: string
  setDialog: (dialog: PatDialog) => void
}

export interface Lookups {
  businessProcess: (id: unknown) => string
  itAsset: (id: unknown) => string
  theme: (id: string | undefined) => string
}

export function PrepStep({ d, pat, edit, draft }: Pick<StepProps, 'd' | 'pat' | 'edit'> & { draft: Draft }) {
  const weights = (draft.draft.weights as Partial<PatWeights> | undefined) ?? pat.weights
  const error = weightsError(weights)
  const locked = d.auLock.includes(pat.year)
  return (
    <Parts label="Persiapan">
      <Section title="Rasio bobot rating audit tahun depan">
        <FieldGrid
          columns="auto"
          fields={[
            {
              label: 'Bobot tingkat efektivitas pengendalian (%)',
              value: (
                <EditText
                  edit={edit}
                  label="Bobot efektivitas"
                  type="number"
                  value={String(weights.effectiveness ?? '')}
                  onChange={(v) => draft.set('weights', { ...weights, effectiveness: Number(v) })}
                />
              ),
            },
            {
              label: 'Bobot tingkat risiko bawaan (%)',
              value: (
                <EditText
                  edit={edit}
                  label="Bobot risiko bawaan"
                  type="number"
                  value={String(weights.inherent ?? '')}
                  onChange={(v) => draft.set('weights', { ...weights, inherent: Number(v) })}
                />
              ),
            },
          ]}
        />
        {error && <Callout tone="warn">{error}</Callout>}
        <ProposalNote>
          SOP Modul 4 combines the two ratings 70/30 per Group or Unit Kerja; the BRD lets ASQ set the ratio each year (GAP_08 top gap 8).
        </ProposalNote>
      </Section>
      <Section title="Audit Universe">
        <Callout tone={locked ? 'info' : 'warn'}>
          Audit Universe {pat.year} is {locked ? 'locked: its scores and MARCI no longer change.' : 'not locked.'}
        </Callout>
      </Section>
    </Parts>
  )
}

export function InfoStep({ pat, projects, edit, draft }: Pick<StepProps, 'pat' | 'projects' | 'edit'> & { draft: Draft }) {
  const budget = projects.reduce((sum, p) => sum + p.budget.reduce((s, b) => s + (+b.jumlah || 0), 0), 0)
  const sources = pat.sources
    .split(/,\s*/)
    .map((s) => s.trim().replace(/\.$/, ''))
    .filter(Boolean)
  if (edit)
    return (
      <Section title="Informasi PAT">
        <FieldGrid
          columns="auto"
          fields={[
            {
              label: 'Nama PAT',
              value: <EditText edit={edit} label="Nama PAT" value={draft.get('name')} onChange={(v) => draft.set('name', v)} />,
            },
            { label: 'Nomor', value: <>{pat.nomor}{' '}<MutedText>otomatis</MutedText></> },
            {
              label: 'Metode',
              value: (
                <EditSelect
                  edit={edit}
                  label="Metode"
                  value={draft.get('method')}
                  options={['Waterfall', 'Agile']}
                  onChange={(v) => draft.set('method', v)}
                />
              ),
            },
            {
              label: 'Periode',
              value: <EditText edit={edit} label="Periode" value={draft.get('period', '')} onChange={(v) => draft.set('period', v)} />,
            },
            {
              label: 'Tujuan',
              full: true,
              value: (
                <EditText edit={edit} label="Tujuan" rows={2} value={draft.get('objectives', '')} onChange={(v) => draft.set('objectives', v)} />
              ),
            },
            {
              label: 'Latar belakang',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Latar belakang"
                  rows={2}
                  value={draft.get('background', '')}
                  onChange={(v) => draft.set('background', v)}
                />
              ),
            },
            {
              label: 'Sumber informasi',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Sumber informasi"
                  rows={2}
                  value={draft.get('sources', '')}
                  onChange={(v) => draft.set('sources', v)}
                />
              ),
            },
            { label: 'Anggaran (dari project MAPA)', value: money(budget) },
          ]}
        />
      </Section>
    )
  return (
    <Section title="Informasi PAT">
      <div className="flex flex-col gap-4 font-sans">
        <InfoTiles>
          <InfoTile
            icon="file"
            label="Nomor PAT"
            value={<span className="font-sans tabular-nums">{breakSlashes(pat.nomor)}</span>}
            sub={<StatusPill label={pat.status} size="sm" />}
          />
          <InfoTile icon="calendar" label="Periode" value={pat.period || String(pat.year)} sub={`Tahun ${pat.year}`} />
          <InfoTile icon="workflow" label="Metode" value={pat.method} sub={`${pat.themes.length} tema · ${projects.length} project MAPA`} />
          <InfoTile icon="chart" label="Anggaran" value={money(budget)} sub="From the project MAPAs" />
        </InfoTiles>
        <InfoPair>
          <InfoNote icon="flag" label="Tujuan">{pat.objectives || '-'}</InfoNote>
          <InfoNote icon="book" label="Latar belakang">{pat.background || '-'}</InfoNote>
        </InfoPair>
        {sources.length > 0 && <InfoGroup label="Sumber informasi"><ChipList icon="link" items={sources} /></InfoGroup>}
      </div>
    </Section>
  )
}

export function ObjectsStep({ pat, edit, lookups, setDialog }: Pick<StepProps, 'pat' | 'edit' | 'setDialog'> & { lookups: Lookups }) {
  const inScope = pat.objects.filter((o) => o.inScope)
  const outCount = pat.objects.length - inScope.length
  const sheet = (name: string) => (
    <Section
      key={name}
      title={name}
      actions={
        edit &&
        name === 'IT Assurance' && (
          <Button variant="secondary" size="sm" icon={<Icon name="search" size={16} />} onPress={() => setDialog('reg')}>
            Lookup Regulation
          </Button>
        )
      }
    >
      <DataTable
        label={name}
        rowKey={(o) => o.id}
        rows={pat.objects.filter((o) => o.sheet === name)}
        empty="No object in this sheet."
        columns={[
          {
            id: 'obj',
            header: 'Objek',
            isRowHeader: true,
            cell: (o) => (
              <>
                <b>{o.kind === 'bp' ? lookups.businessProcess(o.ref) : lookups.itAsset(o.ref)}</b>
                {' '}
                <MutedText>{o.kind === 'bp' ? 'Business Process' : 'IT Asset'} · {o.ref}</MutedText>
              </>
            ),
          },
          {
            id: 'from',
            header: 'Dari',
            cell: (o) => <>{o.from.join(', ')}{o.via ? <MutedText>{' '}· via {o.via}</MutedText> : null}</>,
          },
          {
            id: 'scope',
            header: 'Ruang lingkup',
            cell: (o) =>
              o.inScope ? (
                <StatusPill label="In Scope" tone="blue" size="sm" />
              ) : (
                <><StatusPill label="Out of Scope" tone="grey" size="sm" />{' '}<MutedText>{o.outReason}</MutedText></>
              ),
          },
          {
            id: 'theme',
            header: 'Tema audit',
            cell: (o) =>
              edit && o.inScope ? (
                <EditSelect
                  edit
                  label={`Tema ${o.ref}`}
                  value={o.theme}
                  options={pat.themes.map((t): [string, string] => [t.id, t.name])}
                  onChange={(themeId) =>
                    updatePat(
                      pat.id,
                      'Map theme',
                      (p) => {
                        const target = p.objects.find((x) => x.id === o.id)
                        if (target) target.theme = themeId
                      },
                      `${o.ref} → ${themeId}`,
                    )
                  }
                />
              ) : (
                lookups.theme(o.theme)
              ),
          },
          {
            id: 'act',
            header: '',
            align: 'end',
            cell: (o) =>
              edit && o.inScope && (
                <Button variant="ghost" size="sm" onPress={() => setDialog({ out: o })}>Out of scope</Button>
              ),
          },
        ]}
      />
    </Section>
  )
  return (
    <>
      <KpiStrip
        label="Objek audit"
        items={[
          { label: 'Objek', value: pat.objects.length },
          { label: 'In scope', value: inScope.length, foot: outCount ? `${outCount} out of scope` : undefined, tone: 'green' },
          ...SHEETS.map((name, i) => ({
            label: name,
            value: inScope.filter((o) => o.sheet === name).length,
            tone: i ? ('amber' as const) : ('deep' as const),
          })),
        ]}
      />
      <Callout>
        Generated from Audit Universe{' '}
        {pat.year}
        {' '}by MARCI: Assurance and Cumulative Impact to IT Assurance, Mitigate to IT Advisory; an application brings its non-application assets.{' '}
        <Gap ids="A-D-PAT-14" />
      </Callout>
      <Parts label="Objek Audit">{SHEETS.map(sheet)}</Parts>
    </>
  )
}

export function ThemesStep({ pat, edit, setDialog }: Pick<StepProps, 'pat' | 'edit' | 'setDialog'>) {
  return (
    <Section
      title="Tema audit"
      actions={
        edit && (
          <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog('theme')}>
            Add theme
          </Button>
        )
      }
    >
      <DataTable
        label="Tema audit"
        rowKey={(t) => t.id}
        rows={pat.themes}
        empty="No theme yet. Every in-scope object needs one before submit."
        columns={[
          { id: 'n', header: 'Tema', cell: (t) => <b>{t.name}</b> },
          { id: 'p', header: 'Periode', cell: (t) => t.period },
          { id: 'ty', header: 'Jenis', cell: (t) => t.type },
          { id: 'o', header: 'Objek', align: 'end', cell: (t) => pat.objects.filter((o) => o.inScope && o.theme === t.id).length },
        ]}
      />
    </Section>
  )
}

function createProjects(pat: Pat, theme: Lookups['theme']) {
  store.update((d) => {
    const groups = themeGroups(pat.objects)
    groups.forEach((group, i) => {
      if (d.patProjects.some((p) => p.pat === pat.id && p.theme === group.theme)) return
      const seq = d.patProjects.length + 1
      const project: PatProject = {
        id: `PRJ-${pat.year}-${String(seq).padStart(3, '0')}`,
        nomor: `PRJ/IT/${pat.year}/${String(seq).padStart(3, '0')}`,
        name: theme(group.theme),
        pat: pat.id,
        theme: group.theme,
        objects: group.objects,
        ma: '',
        ktas: [],
        atas: [],
        start: '',
        end: '',
        budget: [],
        planningDays: MANNING.planningDays,
        status: 'New',
        step: -1,
        history: [],
      }
      pushHistory(
        d,
        project,
        'Create Project MAPA',
        `Tema ${theme(group.theme)}, ${group.objects.length} objek (${i + 1}/${groups.length})`,
      )
      d.patProjects.push(project)
    })
  })
  toast({ tone: 'ok', message: 'One project MAPA per theme created. Set each team, schedule and budget.' })
}

export function ProjectsStep({
  d,
  pat,
  projects,
  role,
  lookups,
  setDialog,
}: Pick<StepProps, 'd' | 'pat' | 'projects' | 'role' | 'setDialog'> & { lookups: Lookups }) {
  const canCreate =
    role === 'HOA' &&
    pat.status === 'Validated by ASQ' &&
    themeGroups(pat.objects).some((g) => !projects.some((p) => p.theme === g.theme))
  const objectNames = (project: PatProject) =>
    pat.objects
      .filter((o) => project.objects.includes(o.id))
      .map((o) => (o.kind === 'bp' ? lookups.businessProcess(o.ref) : lookups.itAsset(o.ref)))
  const scheduled = projects.some((p) => p.start && p.end)
  return (
    <>
      {pat.status !== 'Validated by ASQ' && !projects.length && (
        <Callout>HOA builds the project MAPAs once the PAT is Validated by ASQ.</Callout>
      )}
      {canCreate && (
        <Button icon={<Icon name="plus" size={20} />} onPress={() => createProjects(pat, lookups.theme)}>
          Create Project MAPA
        </Button>
      )}
      {projects.length > 0 && (
        <Parts label="Project MAPA">
          <Section title="Jadwal">
            {scheduled ? (
              <ScheduleGantt
                items={[...projects]
                  .sort((a, b) => (a.start || '9').localeCompare(b.start || '9'))
                  .map((p) => ({ name: p.name, start: p.start || undefined, end: p.end || undefined }))}
                phases={[{ name: 'Project MAPA', match: () => true, kind: 'tod', label: 'Project MAPA' }]}
              />
            ) : (
              <MutedText>No project MAPA is scheduled yet. HOA sets each one's dates.</MutedText>
            )}
            <LinkList
              empty="No project MAPA yet."
              rows={projects.map((p) => ({
                key: p.id,
                icon: 'nv-memo',
                id: p.nomor,
                title: p.name,
                meta: [
                  p.start ? `${p.start} s.d. ${p.end}` : 'Not scheduled',
                  `Tim ${[p.ma, ...p.ktas, ...p.atas].filter(Boolean).length} orang`,
                ],
                side: <StatusPill label={p.status} size="sm" />,
              }))}
            />
          </Section>
          {projects.map((p) => (
            <Section
              key={p.id}
              title={`${p.nomor} · ${p.name}`}
              actions={
                role === 'HOA' &&
                canSubmit(d, 'patMapa', p as PatProject & WfRecord) && (
                  <Button variant="secondary" size="sm" icon={<Icon name="edit" size={16} />} onPress={() => setDialog({ project: p })}>
                    Team, schedule, budget
                  </Button>
                )
              }
            >
              <div className="flex flex-col gap-3 min-w-0">
                <WorkflowPanel
                  coll="patProjects"
                  rec={p as PatProject & WfRecord}
                  checks={() => ({ errors: projectErrors(p), warnings: [] })}
                />
                <InfoPair>
                  <InfoGroup label="Tim audit">
                    {p.ma || p.ktas.length || p.atas.length ? (
                      <PeopleList
                        list={[
                          ...(p.ma ? [{ name: p.ma, role: 'Manajer Audit' }] : []),
                          ...p.ktas.map((name) => ({ name, role: 'Ketua Tim Audit' })),
                          ...p.atas.map((name) => ({ name, role: 'Anggota Tim Audit' })),
                        ]}
                      />
                    ) : (
                      <MutedText>No team yet.</MutedText>
                    )}
                  </InfoGroup>
                  <InfoGroup label="Objek">
                    <ChipList items={objectNames(p)} />
                  </InfoGroup>
                </InfoPair>
                <BudgetSummary rencana={p.budget} realisasi={[]} empty={<MutedText>No budget yet.</MutedText>} />
              </div>
            </Section>
          ))}
        </Parts>
      )}
    </>
  )
}

export function ManningStep({ d, pat, projects }: Pick<StepProps, 'd' | 'pat' | 'projects'>): ReactNode {
  const rows = projects.map((project) => ({ project, m: manningOf(d, pat, project) }))
  const manhours = rows.reduce((sum, r) => sum + r.m.manhours, 0)
  return (
    <>
      <KpiStrip
        label="Kebutuhan auditor"
        items={[
          { label: 'Project MAPA', value: rows.length },
          { label: 'Total manhours', value: round1(manhours), tone: 'deep' },
          { label: 'FTE per auditor', value: MANNING.fteHours, foot: 'jam/tahun, ilustrasi', tone: 'amber' },
          { label: 'Auditor dibutuhkan', value: auditorsFor(manhours), tone: 'green' },
        ]}
      />
      <Callout tone="warn">
        <b>Sample table from SOP Modul 4 p.101, labelled.</b>
        {' '}The BRD names "samples by control frequency" without the table. The risk level is read from the residual risk of each control's risks, and the FTE is illustrative.{' '}
        <Gap ids="8KKPA-3" />
      </Callout>
      <Parts label="Manning">
        <Section title="Manning per project MAPA">
          <DataTable
            label="Manning"
            rowKey={(r) => r.project.id}
            rows={rows}
            empty="No project MAPA yet."
            columns={[
              { id: 'p', header: 'Project MAPA', isRowHeader: true, cell: (r) => <b>{r.project.name}</b> },
              { id: 'c', header: 'Kontrol', align: 'end', cell: (r) => r.m.controls },
              { id: 's', header: 'Sampel', align: 'end', cell: (r) => r.m.samples },
              { id: 'h', header: 'Estimasi (jam)', align: 'end', cell: (r) => r.m.hours },
              { id: 'md', header: 'Mandays pengujian', align: 'end', cell: (r) => r.m.mandays },
              { id: 'pr', header: 'Perencanaan & pelaporan', align: 'end', cell: (r) => r.project.planningDays },
              { id: 'tm', header: 'Total mandays', align: 'end', cell: (r) => r.m.totalMandays },
              { id: 'mh', header: 'Manhours', align: 'end', cell: (r) => r.m.manhours },
            ]}
          />
        </Section>
        {rows.map((r) => (
          <Section key={r.project.id} title={`Kontrol dalam lingkup · ${r.project.name}`}>
            <DataTable
              label={`Kontrol ${r.project.name}`}
              rowKey={(c) => c.id}
              rows={r.m.ctls}
              empty="No control is mapped to these objects through MD Risiko."
              columns={[
                { id: 'id', header: 'Kontrol', isRowHeader: true, cell: (c) => <><b>{c.name}</b>{' '}<MutedText>{c.id}</MutedText></> },
                { id: 'f', header: 'Frekuensi', cell: (c) => c.freq },
                { id: 'l', header: 'Tingkat risiko', cell: (c) => c.level },
                { id: 's', header: 'Sampel', align: 'end', cell: (c) => c.samples },
                { id: 'm', header: 'Menit/sampel', align: 'end', cell: (c) => c.minutes },
              ]}
            />
          </Section>
        ))}
        <Section title="Tabel sampel (SOP Modul 4 p.101): Rendah, Sedang, Tinggi">
          <DataTable
            label="Tabel sampel"
            rowKey={(row) => row[0]}
            rows={Object.entries(SAMPLES_BY_FREQUENCY)}
            columns={[
              { id: 'f', header: 'Frekuensi', cell: (row) => (row[0] === 'Ad hoc' ? 'Ad hoc (as Harian, ilustrasi)' : row[0]) },
              { id: 'r', header: 'Rendah', align: 'end', cell: (row) => row[1][0] },
              { id: 's', header: 'Sedang', align: 'end', cell: (row) => row[1][1] },
              { id: 't', header: 'Tinggi', align: 'end', cell: (row) => row[1][2] },
            ]}
          />
          <MutedText>An automated control counts one sample per scenario.</MutedText>
        </Section>
      </Parts>
    </>
  )
}
