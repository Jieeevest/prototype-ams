import { useState } from 'react'
import { useParams } from 'react-router'
import { AU_TYPES, AddDialog, IT_TYPE, PLAN_YEAR, RATING, auScores, concernScore, type FormField } from '../../au'
import { store, useData } from '../../data'
import type { Au, AuBank } from '../../data/types'
import { stepState } from '../../lookups'
import { Gap, Illustrative, ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { DetailPage, DocLink, MutedText, NotFound } from '../../../../components/ui/Detail'
import { EditSelect, EditText, SaveDraftButton, editLock } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { InfoNote, InfoTile, InfoTiles, breakSlashes } from '../../../../components/ui/Info'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { SteppedPage } from '../../../../components/ui/Steps'
import { toast } from '../../../../components/ui/Toast'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../../lib/draft'
import { isActive, listed } from '../../../../lib/records'
import { collection, currentRole } from '../../../../lib/store'
import { canSubmit, type WfRecord } from '../../../../lib/workflow'
import { MarciMatrix, fixed, nextYearWork } from './Marci'
import { ActiveDialog, LookupDialog, updateAu } from './ScopeDialogs'

type AddKind = 'concern' | 'external' | 'naf' | 'change'
type Open = null | 'bp' | 'it' | AddKind | { to: string }

const ADD_FORMS: Record<AddKind, { title: string; fields: FormField[] }> = {
  concern: {
    title: 'Add management concern',
    fields: [
      { k: 'topic', label: 'Topik', required: true },
      { k: 'desc', label: 'Deskripsi', kind: 'area', required: true },
      { k: 'by', label: 'Nama Direktur atau Komisaris', required: true },
      { k: 'date', label: 'Tanggal disampaikan', kind: 'date', required: true },
    ],
  },
  external: {
    title: 'Add external audit rating',
    fields: [
      {
        k: 'rating',
        label: 'Rating audit (1 terbaik, 5 terburuk)',
        kind: 'select',
        options: ['1', '2', '3', '4', '5'],
        required: true,
      },
      { k: 'year', label: 'Tahun audit', kind: 'number', required: true },
      { k: 'note', label: 'Catatan', kind: 'area' },
    ],
  },
  naf: {
    title: 'Add Next Audit File',
    fields: [
      { k: 'title', label: 'Judul', required: true },
      { k: 'desc', label: 'Deskripsi', kind: 'area' },
      { k: 'from', label: 'Pengirim', required: true },
      { k: 'to', label: 'UKA penerima', required: true },
      { k: 'sent', label: 'Tanggal kirim', kind: 'date', required: true },
      { k: 'due', label: 'Target tindak lanjut', kind: 'date' },
      { k: 'priority', label: 'Prioritas', kind: 'select', options: ['Tinggi', 'Sedang', 'Rendah'] },
    ],
  },
  change: {
    title: 'Add significant change',
    fields: [
      { k: 'title', label: 'Judul', required: true },
      { k: 'desc', label: 'Deskripsi', kind: 'area' },
      { k: 'date', label: 'Tanggal', kind: 'date', required: true },
    ],
  },
}

function submitErrors(au: Au) {
  const errors: string[] = []
  if (!au.name?.trim()) errors.push('Nama Audit Universe is required.')
  if (!au.type) errors.push('Tipe Audit Universe is required.')
  if (!au.desc?.trim()) errors.push('Deskripsi Audit Universe is required.')
  if (au.type === IT_TYPE && !(au.bps?.length || au.assets?.length))
    errors.push('Add at least one business process or IT asset to the scope (Lookup).')
  return errors
}

function stepStates(au: Au, quadrant?: string) {
  const isIt = au.type === IT_TYPE
  const bank = au.bank ?? {}
  return {
    info: stepState(!!(au.name?.trim() && au.type && au.desc?.trim())),
    scope: stepState(isIt && !!(au.bps?.length || au.assets?.length)),
    params: stepState(isIt && [bank.pojk, bank.rr, bank.rcsa].some((v) => v !== undefined)),
    scores: stepState(!!quadrant),
  }
}

function unlock(year: number) {
  store.update((d) => {
    d.auLock = d.auLock.filter((y) => y !== year)
  })
  toast({ tone: 'ok', message: `Audit Universe ${year} unlocked for the demo. The PAT list can lock it again.` })
}

export function AuDetail() {
  const { id } = useParams()
  const d = useData()
  const au = collection<Au & WfRecord>(d, 'au').find((a) => a.id === id)
  const draft = useDraft(au)
  const [open, setOpen] = useState<Open>(null)
  if (!au) return <NotFound what="Audit Universe" back="/it/au" />
  const locked = d.auLock.includes(au.year)
  const edit = canSubmit(d, 'au', au) && !locked
  const isIt = draft.get('type') === IT_TYPE
  const isPic = currentRole(d) === 'PICAU'
  const canToggle = au.status === 'Approved' && !au.pendingActive
  const save = () => {
    if (!draft.get('name').trim()) return toast({ tone: 'err', message: 'Nama Audit Universe is required.' })
    saveDraft('au', au.id, draft.draft)
    draft.clear()
  }
  const bank = (draft.draft.bank as AuBank | undefined) ?? au.bank ?? {}
  const setBank = (key: string, value: string) =>
    draft.set('bank', { ...bank, [key]: value === '' ? undefined : Number(value) })
  const infoFields = [
    {
      label: 'Nama Audit Universe',
      value: (
        <EditText edit={edit} label="Nama Audit Universe" value={draft.get('name')} onChange={(v) => draft.set('name', v)} />
      ),
    },
    { label: 'Nomor', value: <>{au.nomor}{' '}<MutedText>otomatis</MutedText></> },
    {
      label: 'Tipe Audit Universe',
      value: (
        <EditSelect
          edit={edit}
          label="Tipe Audit Universe"
          value={draft.get('type')}
          options={AU_TYPES}
          onChange={(v) => draft.set('type', v)}
        />
      ),
    },
    { label: 'Tahun', value: String(au.year) },
    {
      label: 'Deskripsi Audit Universe',
      full: true,
      value: (
        <EditText
          edit={edit}
          label="Deskripsi Audit Universe"
          rows={3}
          value={draft.get('desc')}
          onChange={(v) => draft.set('desc', v)}
        />
      ),
    },
    ...(au.activeReason
      ? [
        {
          label: au.pendingActive ? `Justifikasi (menunggu ${au.pendingActive})` : 'Justifikasi status',
          full: true,
          value: au.activeReason,
        },
      ]
      : []),
  ]
  const scopeTable = (coll: string, ids: string[], ref: string, noun: string) => (
    <DataTable
      label={noun}
      rowKey={(r) => r.id}
      rows={ids.map((i) => listed(d, coll).find((r) => r.id === i) ?? { id: i, name: '(not found)' })}
      empty={`No ${noun} in scope yet.`}
      columns={[
        {
          id: 'kode',
          header: 'Kode',
          nowrap: true,
          cell: (r) => <DocLink href={`/it/ref/${ref}/${encodeURIComponent(r.id)}`}>{r.id}</DocLink>,
        },
        { id: 'name', header: 'Nama', cell: (r) => String(r.name ?? '') },
        { id: 'st', header: 'Status', cell: (r) => <StatusPill label={String(r.active ?? 'Aktif')} size="sm" /> },
      ]}
    />
  )
  const scope = isIt
    ? (
      <Parts label="Ruang Lingkup">
        <Section
          title="Business Process (sub-major process)"
          actions={edit && (
            <Button variant="secondary" size="sm" icon={<Icon name="search" size={16} />} onPress={() => setOpen('bp')}>
              Lookup Business Process
            </Button>
          )}
        >
          {scopeTable('businessProcesses', au.bps, 'bp', 'business process')}
        </Section>
        <Section
          title="IT Asset"
          actions={edit && (
            <Button variant="secondary" size="sm" icon={<Icon name="search" size={16} />} onPress={() => setOpen('it')}>
              Lookup IT Asset
            </Button>
          )}
        >
          {scopeTable('itAssets', au.assets, 'it', 'IT asset')}
        </Section>
      </Parts>
    )
    : (
      <Callout>
        Scope by business process and IT asset applies to type Information Technology only (BRD 01 p.16).
      </Callout>
    )
  const addButton = (kind: AddKind) => edit && (
    <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setOpen(kind)}>Add</Button>
  )
  const params = (
    <Parts label="Parameter">
      <Section title="Penilaian risiko bank">
        <FieldGrid
          columns="auto"
          fields={[
            ['pojk', 'Nilai risiko POJK 1 (1-5)'],
            ['rr', 'Nilai risk register IT asset (1-5)'],
            ['rcsa', 'Nilai hasil RCSA (1-5)'],
            ['year', 'Tahun penilaian risiko'],
          ].map(([key, label]) => ({
            label,
            value: (
              <EditText
                edit={edit}
                label={label}
                type="number"
                value={bank[key as keyof AuBank] === undefined ? '' : String(bank[key as keyof AuBank])}
                onChange={(v) => setBank(key, v)}
              />
            ),
          }))}
        />
        <ProposalNote>
          The BRD reads these from a Lini 2 system (for example Archer) or takes them by hand or upload; the source is open (GAP_08 8AU-5).
        </ProposalNote>
      </Section>
      <Section title="Management concern" actions={addButton('concern')}>
        <DataTable
          label="Management concern"
          rowKey={(r) => r.id}
          rows={au.concerns}
          empty="No management concern."
          columns={[
            { id: 't', header: 'Topik', cell: (r) => <b>{r.topic}</b> },
            { id: 'd', header: 'Deskripsi', cell: (r) => r.desc },
            { id: 'b', header: 'Disampaikan oleh', cell: (r) => r.by },
            { id: 'dt', header: 'Tanggal', nowrap: true, cell: (r) => r.date },
          ]}
        />
      </Section>
      <Section title="Profil eksternal audit" actions={addButton('external')}>
        <DataTable
          label="Profil eksternal audit"
          rowKey={(r) => `${r.year}-${r.rating}`}
          rows={au.external}
          empty="No external audit rating."
          columns={[
            { id: 'y', header: 'Tahun', cell: (r) => r.year },
            { id: 'r', header: 'Rating', align: 'end', cell: (r) => r.rating },
            { id: 'n', header: 'Catatan', cell: (r) => r.note },
          ]}
        />
      </Section>
      <Section title="Next Audit File (NAF)" actions={addButton('naf')}>
        <DataTable
          label="Next Audit File"
          rowKey={(r) => r.id}
          rows={au.naf}
          empty="No Next Audit File."
          columns={[
            { id: 't', header: 'Judul', cell: (r) => <b>{r.title}</b> },
            { id: 'f', header: 'Pengirim', cell: (r) => r.from },
            { id: 'to', header: 'UKA penerima', cell: (r) => r.to },
            { id: 's', header: 'Dikirim', nowrap: true, cell: (r) => r.sent },
            { id: 'p', header: 'Prioritas', cell: (r) => r.priority },
          ]}
        />
      </Section>
      <Section title="Perubahan signifikan" actions={addButton('change')}>
        <DataTable
          label="Perubahan signifikan"
          rowKey={(r) => r.id}
          rows={au.changes}
          empty="No significant change."
          columns={[
            { id: 't', header: 'Judul', cell: (r) => <b>{r.title}</b> },
            { id: 'd', header: 'Deskripsi', cell: (r) => r.desc },
            { id: 'dt', header: 'Tanggal', nowrap: true, cell: (r) => r.date },
          ]}
        />
      </Section>
      <Section title="Dari AMS IT: histori audit intern, temuan berulang, RPM">
        <Callout>
          These come from AMS IT's own MAPA, KKPT and RPM. They are empty until those documents exist (build steps 6 and 7), so they count as zero in the scores.
        </Callout>
      </Section>
    </Parts>
  )
  const score = auScores(d.au, PLAN_YEAR)[au.id]
  const scores = isIt
    ? score
      ? (
        <>
          <InfoTiles>
            <InfoTile icon="alert" label="Vulnerability" value={fixed(score.vulnerability)} sub="The highest component" />
            <InfoTile icon="scale" label="Impact" value={fixed(score.impact)} sub="Ilustrasi" />
            <InfoTile
              icon="chart"
              label="MARCI"
              value={score.quadrant ?? '-'}
              sub={nextYearWork(score.quadrant) ?? 'No work next year'}
            />
            <InfoTile icon="flag" label="Audit priority" value={fixed(score.priority, 1)} sub="Ilustrasi" />
          </InfoTiles>
          <Callout tone="warn">
            <b>Illustrative.</b>
            {' '}The BRD defines the component ratios and vulnerability as their highest; impact, the thresholds and the quadrants are ours until BRI shares the formula document.{' '}
            <Gap ids={['A-D-AU-1', 'A-N1', 'A-D-PAT-14']} />
          </Callout>
          <Parts label="Skor dan MARCI">
            <Section title="Vulnerability score (BRD: the highest component)">
              <FieldGrid
                columns="auto"
                fields={[
                  { label: 'Perubahan Signifikan Score', value: fixed(score.components.change) },
                  { label: 'NAF Score', value: fixed(score.components.naf) },
                  { label: 'Temuan Berulang Score', value: `${fixed(score.components.repeat)} · no KKPT yet` },
                  { label: 'RPM Score', value: `${fixed(score.components.rpm)} · no RPM yet` },
                  { label: 'Vulnerability Score', value: <b>{fixed(score.vulnerability)}</b> },
                ]}
              />
            </Section>
            <Section title="Impact score (ilustrasi)">
              <FieldGrid
                columns="auto"
                fields={[
                  {
                    label: 'Penilaian risiko bank',
                    value: [bank.pojk, bank.rr, bank.rcsa].filter((v) => v !== undefined).join(' · ') || '-',
                  },
                  { label: 'Management concern score', value: fixed(concernScore(au, PLAN_YEAR), 0) },
                  {
                    label: 'Rating eksternal (rata-rata 3 tahun)',
                    value: au.external.filter((x) => x.year >= 2027 - RATING.ratingYears).map((x) => x.rating).join(', ') ||
                      '-',
                  },
                  { label: 'Impact Score', value: <b>{fixed(score.impact, 2)}</b> },
                ]}
              />
            </Section>
            <Section title="MARCI">
              <div className="flex flex-col gap-4 min-w-0">
                <FieldGrid
                  columns="auto"
                  fields={[
                    {
                      label: 'MARCI Matrix Result',
                      value: score.quadrant
                        ? (
                          <StatusPill
                            label={score.quadrant}
                            tone={score.quadrant === 'Mitigate' ? 'red' : score.quadrant === 'Redeploy' ? 'green' : 'amber'}
                          />
                        )
                        : 'No impact value yet',
                    },
                    { label: 'Next year (PAT BRD)', value: nextYearWork(score.quadrant) ?? 'No work' },
                    { label: 'Audit priority (ilustrasi)', value: fixed(score.priority, 1) },
                    {
                      label: 'Thresholds (ilustrasi)',
                      full: true,
                      value: `Impact high from ${RATING.impactHigh}; vulnerability high above the average share; weights impact ${RATING.impactWeight}% and vulnerability ${RATING.vulnWeight}%.`,
                    },
                  ]}
                />
                {score.quadrant && <MarciMatrix d={d} scores={{ [au.id]: score }} only={score.quadrant} />}
              </div>
            </Section>
          </Parts>
        </>
      )
      : <Callout>This Audit Universe is not scored: it is inactive or of another year.</Callout>
    : <Callout>Scores and MARCI apply to type Information Technology only (BRD 01 p.48).</Callout>
  const states = stepStates(au, score?.quadrant)
  const summary = (
    <div className="flex flex-col gap-4 font-sans">
      <InfoTiles>
        <InfoTile
          icon="file"
          label="Nomor"
          value={<span className="font-sans tabular-nums">{breakSlashes(au.nomor)}</span>}
          sub={<StatusPill label={au.status} size="sm" />}
        />
        <InfoTile
          icon="nv-universe"
          label="Tipe"
          value={au.type === IT_TYPE ? 'Information Technology' : au.type}
          sub={au.active}
        />
        <InfoTile icon="calendar" label="Tahun" value={String(au.year)} sub={locked ? 'Locked for the PAT' : 'Open'} />
        <InfoTile
          icon="chart"
          label="MARCI"
          value={score?.quadrant ?? '-'}
          sub={isIt ? nextYearWork(score?.quadrant) ?? 'Not scored yet' : 'Not for this type'}
        />
      </InfoTiles>
      <InfoNote icon="book" label="Deskripsi Audit Universe">{au.desc || '-'}</InfoNote>
      {au.activeReason && (
        <InfoNote
          icon="info"
          label={au.pendingActive ? `Justifikasi (menunggu ${au.pendingActive})` : 'Justifikasi status'}
        >
          {au.activeReason}
        </InfoNote>
      )}
    </div>
  )
  const actions = (
    <>
      {edit && <SaveDraftButton dirty={draft.dirty} onSave={save} />}{isPic && canToggle && (
        <Button
          variant={isActive(au) ? 'danger' : 'secondary'}
          onPress={() => setOpen({ to: isActive(au) ? 'Tidak Aktif' : 'Aktif' })}
        >
          {isActive(au) ? 'Deactivate' : 'Reactivate'}
        </Button>
      )}
    </>
  )
  const addKind = typeof open === 'string' && open in ADD_FORMS ? (open as AddKind) : null
  return (
    <DetailPage
      kicker={`Audit Universe · ${au.nomor}`}
      title={au.name}
      statuses={[au.status, au.active]}
      meta={<MutedText>{au.type}</MutedText>}
      actions={actions}
    >
      <SteppedPage
        label="Audit Universe steps"
        lock={locked
          ? (
            <>
              Audit Universe{' '}
              {au.year}
              {' '}is{' '}
              <b>locked</b>
              {' '}for the PAT, so its parameters and scope no longer change (BRD 01 FR 18).
              {' '}
              <Button variant="ghost" size="sm" onPress={() => unlock(au.year)}>Unlock for the demo</Button>
              <Illustrative>
                The BRD names no unlock; this exists only so the prototype can show editing again.
              </Illustrative>
            </>
          )
          : editLock(d, 'au', edit, au, 'Audit Universe')}
        approval={<WorkflowPanel
          coll="au"
          rec={au}
          checks={() => ({
            errors: [
              ...(locked ? [`Audit Universe ${au.year} is locked for the PAT.`] : []),
              ...(draft.dirty ? ['Save draft first.'] : []),
              ...submitErrors(au),
            ],
            warnings: [],
          })}
        />}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: au.type === IT_TYPE ? 'Information Technology' : au.type,
            state: states.info,
            content: (
              <Section title="Audit Universe information">
                {edit ? <FieldGrid columns="auto" fields={infoFields} /> : summary}
              </Section>
            ),
          },
          {
            id: 'scope',
            label: 'Ruang Lingkup',
            state: states.scope,
            sub: isIt ? `${au.bps.length} BP · ${au.assets.length} IT asset` : 'Not for this type',
            content: scope,
          },
          { id: 'params', label: 'Parameter', state: states.params, sub: 'Inputs to the scores', content: params },
          {
            id: 'scores',
            label: 'Skor dan MARCI',
            state: states.scores,
            sub: score?.quadrant ?? (isIt ? 'Not scored yet' : 'Not for this type'),
            content: scores,
          },
        ]}
      />
      {(open === 'bp' || open === 'it') && <LookupDialog au={au} kind={open} onClose={() => setOpen(null)} />}
      {addKind && (
        <AddDialog
          title={ADD_FORMS[addKind].title}
          fields={ADD_FORMS[addKind].fields}
          onClose={() => setOpen(null)}
          onSave={(v) => {
            const form = ADD_FORMS[addKind]
            updateAu(au.id, form.title.replace('Add ', 'Added '), (a) => {
              const rid = `${addKind.toUpperCase()}-${Date.now().toString(36)}`
              if (addKind === 'concern') a.concerns.push({ id: rid, topic: v.topic, desc: v.desc, by: v.by, date: v.date })
              if (addKind === 'external')
                a.external.push({ rating: Number(v.rating), year: Number(v.year), note: v.note ?? '' })
              if (addKind === 'naf')
                a.naf.push({
                  id: rid,
                  title: v.title,
                  desc: v.desc ?? '',
                  from: v.from,
                  to: v.to,
                  sent: v.sent,
                  due: v.due ?? '',
                  priority: v.priority ?? '',
                })
              if (addKind === 'change') a.changes.push({ id: rid, title: v.title, desc: v.desc ?? '', date: v.date })
            })
            toast({ tone: 'ok', message: `${form.title.replace('Add ', '')} added; the scores follow.` })
          }}
        />
      )}
      {open && typeof open === 'object' && <ActiveDialog d={d} au={au} to={open.to} onClose={() => setOpen(null)} />}
    </DetailPage>
  )
}
