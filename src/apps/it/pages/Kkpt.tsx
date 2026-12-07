import { useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Gap, Illustrative, ProposalNote } from '../../../components/review/Annotations'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, MutedText, NotFound, ScoreBar } from '../../../components/ui/Detail'
import { FlowSteps, RelatedRecords } from '../../../components/ui/Doc'
import { EditSelect, EditText, SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList, breakSlashes } from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { Parts } from '../../../components/ui/Parts'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { byId } from '../../../lib/records'
import { currentUser } from '../../../lib/store'
import { canSubmit, listWorkflow, wfKey, type WfRecord } from '../../../lib/workflow'
import { useData } from '../data'
import type { Kkpt, KkptImpact } from '../data/types'
import { doneShare, findingCategory, impactScore, likelihoodScore, repeatOf } from '../lookups'
import { CAUSES, IMPACT_TYPES, LEVELS, SCORE_OPTIONS, findingErrors, findingSteps, scoreText } from './kkpt/model'
import { Recommendations } from './kkpt/Recommendations'

const categoryOf = (k: Kkpt) => findingCategory(impactScore(k.impact).score, likelihoodScore(k)) ?? '-'

export function KkptList() {
  const d = useData()
  const wf = listWorkflow(d, 'kkpt')
  return (
    <ListPage
      kicker="Fieldwork"
      title="KKPT"
      sub="Kertas Kerja Pengembangan Temuan: each finding from an ineffective control test, with its recommendations and action plans. A KKPT starts from the KKPA."
    >
      <ListView
        id="it-kkpt"
        rows={d.kkpt}
        fields={[
          { k: 'nomor', label: 'Nomor', get: (k) => k.nomor },
          { k: 'name', label: 'Judul KKPT', get: (k) => k.name || '(belum diberi judul)' },
          { k: 'year', label: 'Tahun', type: 'number', get: (k) => k.year },
          { k: 'cat', label: 'Kategori', type: 'enum', get: categoryOf },
          { k: 'status', label: 'Status', type: 'enum', get: (k) => k.status },
        ]}
        noun={['KKPT', 'KKPT']}
        href={(k) => `/it/kkpt/${k.id}`}
        {...wf}
        card={(k) => ({
          code: k.nomor,
          title: k.name || '(belum diberi judul)',
          sub: `${k.ctl} · ${k.source}`,
          icon: 'nv-finding',
          status: ['status'],
          facts: [['Kategori', categoryOf(k)], ['Rekomendasi', k.recs.length], ['Tahun', k.year]],
          meter: { label: 'Kelengkapan KKPT', pct: doneShare(findingSteps(k)) },
          people: k.byKta ? [k.auditor] : [k.auditor, k.kta],
        })}
      />
    </ListPage>
  )
}

export function KkptDetail() {
  const { id } = useParams()
  const d = useData()
  const kkpt = byId(d.kkpt as Array<Kkpt & WfRecord>, id)
  const draft = useDraft(kkpt)
  if (!kkpt) return <NotFound what="KKPT" back="/it/kkpt" />
  const key = wfKey(d.wfCollections.find((c) => c.coll === 'kkpt')!, kkpt)
  const edit = canSubmit(d, key, kkpt) && currentUser(d).name === kkpt.auditor
  const cur = { ...kkpt, ...draft.draft } as Kkpt
  const ctl = d.controls.find((c) => c.id === kkpt.ctl)
  const kkpa = d.kkpa.find((k) => k.id === kkpt.kkpa)
  const repeat = repeatOf(kkpt, d.kkpt)
  const impact = impactScore(cur.impact)
  const likelihood = likelihoodScore(cur)
  const category = findingCategory(impact.score, likelihood)
  const save = () => {
    saveDraft('kkpt', kkpt.id, draft.draft)
    draft.clear()
  }
  const setImpact = (patch: Partial<KkptImpact>) => draft.set('impact', { ...cur.impact, ...patch })
  const [cause1, cause2] = cur.cause
  const mapa = d.mapa.find((m) => m.id === kkpt.mapa)
  const categoryTone = category === 'Major' ? 'red' : category === 'Moderate' ? 'amber' : 'grey'
  const impactTypes = cur.impact.types ?? {}
  const overview = (
    <div className="flex flex-col gap-4 font-sans">
      <InfoTiles>
        <InfoTile
          icon="file"
          label="Nomor KKPT"
          value={<span className="font-sans tabular-nums">{breakSlashes(kkpt.nomor)}</span>}
          sub={<StatusPill label={kkpt.status} size="sm" />}
        />
        <InfoTile
          icon="alert"
          label="Kategori temuan"
          value={category ?? 'Belum dinilai'}
          sub={category ? <StatusPill label={category} tone={categoryTone} size="sm" /> : 'Score impact and likelihood'}
        />
        <InfoTile
          icon="nv-test"
          label="Sumber temuan"
          value={kkpt.source === 'TOD' ? 'Pengujian rancangan (TOD)' : 'Pengujian operasi (TOE)'}
          sub={kkpt.fraudType}
        />
        <InfoTile
          icon="refresh"
          label="Temuan berulang"
          value={repeat.ya ? 'Ya' : 'Tidak'}
          sub={repeat.ya ? repeat.ref : 'First time'}
        />
      </InfoTiles>
      <RelatedRecords
        items={[
          { label: 'MAPA', value: mapa ? <DocLink href={`/it/mapa/${mapa.id}`}>{mapa.nomor}</DocLink> : kkpt.mapa },
          { label: 'KKPA', value: kkpa ? <DocLink href={`/it/kkpa/${kkpa.id}`}>{kkpa.nomor}</DocLink> : kkpt.kkpa },
          { label: 'Kontrol', value: <>{String(ctl?.name ?? kkpt.ctl)}{' '}<MutedText>{kkpt.ctl}</MutedText></> },
          { label: 'Pemilik kontrol', value: kkpt.owner },
        ]}
      />
      <InfoPair>
        <InfoNote icon="alert" label="Kondisi temuan">{kkpt.condition || '-'}</InfoNote>
        <InfoNote icon="book" label="Kriteria">{kkpt.criteria || '-'}</InfoNote>
      </InfoPair>
      {kkpt.fraudType === 'Fraud' && <InfoNote icon="shield" label="Fraud analysis">{kkpt.fraudAnalysis || '-'}</InfoNote>}
      <InfoGroup label="Tim audit">
        <PeopleList
          list={[
            { name: kkpt.auditor, role: kkpt.byKta ? 'Ketua Tim Audit, auditor' : 'Anggota Tim Audit, auditor' },
            ...(kkpt.byKta ? [] : [{ name: kkpt.kta, role: 'Ketua Tim Audit' }]),
            { name: kkpt.owner, role: 'PIC Client, pemilik kontrol' },
          ]}
        />
      </InfoGroup>
    </div>
  )
  const repeatNote = (
    <ProposalNote>
      Repeat finding: an approved KKPT of an earlier year on the same control with the same control owner. The BRD also names same homogeneity and company policy, which are not checked.{' '}
      <Gap ids="8KKPT-1" />
    </ProposalNote>
  )
  const infoStep = edit
    ? (
      <Section title="Informasi KKPT">
        <FieldGrid
          columns="auto"
          fields={[
            {
              label: 'Judul KKPT',
              full: true,
              value: <EditText edit={edit} label="Judul KKPT" value={cur.name} onChange={(v) => draft.set('name', v)} />,
            },
            { label: 'Nomor KKPT', value: kkpt.nomor },
            { label: 'KKPA', value: kkpa ? <DocLink href={`/it/kkpa/${kkpa.id}`}>{kkpa.nomor}</DocLink> : kkpt.kkpa },
            { label: 'Kontrol', value: <>{String(ctl?.name ?? kkpt.ctl)}{' '}<MutedText>{kkpt.ctl}</MutedText></> },
            { label: 'Sumber temuan', value: kkpt.source === 'TOD' ? 'OD (rancangan)' : 'OE (operasi)' },
            { label: 'PIC Client (pemilik kontrol)', value: kkpt.owner },
            { label: 'Auditor · KTA', value: `${kkpt.auditor} · ${kkpt.kta}` },
            {
              label: 'Tipe temuan',
              value: (
                <EditSelect
                  edit={edit}
                  label="Tipe temuan"
                  value={cur.fraudType}
                  options={['Non-Fraud', 'Fraud']}
                  onChange={(v) => draft.set('fraudType', v)}
                />
              ),
            },
            ...(cur.fraudType === 'Fraud'
              ? [
                {
                  label: 'Fraud analysis',
                  full: true,
                  value: (
                    <EditText
                      edit={edit}
                      label="Fraud analysis"
                      rows={3}
                      value={cur.fraudAnalysis}
                      onChange={(v) => draft.set('fraudAnalysis', v)}
                    />
                  ),
                },
              ]
              : []),
            { label: 'Temuan berulang', value: repeat.ya ? <>Ya <MutedText>· {repeat.ref}</MutedText></> : 'Tidak' },
            {
              label: 'Kategori temuan',
              value: category
                ? <StatusPill label={category} tone={category === 'Major' ? 'red' : category === 'Moderate' ? 'amber' : 'grey'} size="sm" />
                : '-',
            },
          ]}
        />
        {repeatNote}
      </Section>
    )
    : (
      <Section title="Informasi KKPT">
        {overview}
        {repeatNote}
      </Section>
    )
  const analysisStep = (
    <Parts label="Analisis">
      <Section title="Kondisi dan kriteria">
        <FieldGrid
          columns="auto"
          fields={[
            {
              label: 'Kondisi temuan',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Kondisi temuan"
                  rows={3}
                  value={cur.condition}
                  onChange={(v) => draft.set('condition', v)}
                />
              ),
            },
            {
              label: 'Kriteria temuan',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Kriteria temuan"
                  rows={2}
                  value={cur.criteria}
                  onChange={(v) => draft.set('criteria', v)}
                />
              ),
            },
          ]}
        />
      </Section>
      <Section title="Analisis pangkal permasalahan">
        <FieldGrid
          columns="auto"
          fields={[
            {
              label: 'Penyebab level 1',
              value: (
                <EditSelect
                  edit={edit}
                  label="Penyebab level 1"
                  value={cause1}
                  options={Object.keys(CAUSES)}
                  onChange={(v) => draft.set('cause', [v, '', ''])}
                />
              ),
            },
            {
              label: 'Penyebab level 2',
              value: (
                <EditSelect
                  edit={edit && !!cause1}
                  label="Penyebab level 2"
                  value={cause2}
                  options={Object.keys(CAUSES[cause1] ?? {})}
                  onChange={(v) => draft.set('cause', [cause1, v, ''])}
                />
              ),
            },
            {
              label: 'Penyebab level 3',
              value: (
                <EditSelect
                  edit={edit && !!cause2}
                  label="Penyebab level 3"
                  value={cur.cause[2]}
                  options={CAUSES[cause1]?.[cause2] ?? []}
                  onChange={(v) => draft.set('cause', [cause1, cause2, v])}
                />
              ),
            },
            {
              label: 'Narasi pangkal permasalahan',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Narasi pangkal permasalahan"
                  rows={3}
                  value={cur.causeNarrative}
                  onChange={(v) => draft.set('causeNarrative', v)}
                />
              ),
            },
          ]}
        />
        <Illustrative>
          The cause lists are illustrative; the BRD's lists are not in our material.{' '}
          <Gap ids="8KKPT-12" />
        </Illustrative>
      </Section>
    </Parts>
  )
  const nonFinancial = IMPACT_TYPES.filter((t) => t !== 'Keuangan')
  const scoreStep = (
    <>
      <InfoPair>
        <InfoGroup label="Penilaian">
          {impact.score
            ? <ScoreBar label="Dampak" score={impact.score} text={LEVELS[impact.score - 1]} />
            : <MutedText>Dampak: not scored yet</MutedText>}{likelihood
            ? <ScoreBar label="Kemungkinan" score={likelihood} text={LEVELS[likelihood - 1]} />
            : <MutedText>Kemungkinan: not scored yet</MutedText>}
        </InfoGroup>
        <InfoGroup label="Sampel">
          <FlowSteps
            steps={[
              { label: 'Populasi', value: kkpt.counts.population },
              { label: 'Diuji', value: kkpt.counts.tested },
              { label: 'Bermasalah', value: kkpt.counts.failed, tone: kkpt.counts.failed ? 'bad' : 'ok' },
            ]}
          />
        </InfoGroup>
      </InfoPair>
      <Callout tone="warn">
        <b>Illustrative scoring, labelled.</b>
        {' '}The financial bands, the non-financial rule (the highest type) and the category thresholds (average 4 Major, 2.5 Moderate) wait on BRI. The likelihood uses failed over tested samples on the BRD bands; the BRD formula multiplies by the population, which gives a count.{' '}
        <Gap ids={['8KKPT-3', '8KKPT-7', '8KKPT-8']} />
      </Callout>
      <Parts label="Dampak dan Kemungkinan">
        <Section title="Analisis dampak">
          <FieldGrid
            columns="auto"
            fields={[
              {
                label: 'Total kerugian (Rp)',
                value: (
                  <EditText
                    edit={edit}
                    label="Total kerugian"
                    type="number"
                    value={String(cur.impact.loss ?? '')}
                    onChange={(v) => setImpact({ loss: Number(v) || undefined })}
                  />
                ),
              },
              {
                label: 'Pendapatan (Rp)',
                value: (
                  <EditText
                    edit={edit}
                    label="Pendapatan"
                    type="number"
                    value={String(cur.impact.revenue ?? '')}
                    onChange={(v) => setImpact({ revenue: Number(v) || undefined })}
                  />
                ),
              },
              { label: 'Skor dampak finansial', value: scoreText(impact.fin) },
            ]}
          />
          <DataTable
            label="Dampak non finansial"
            rowKey={(t) => t}
            rows={nonFinancial}
            columns={[
              { id: 't', header: 'Jenis dampak', isRowHeader: true, cell: (t) => <b>{t}</b> },
              {
                id: 's',
                header: 'Skor',
                cell: (t) => (
                  <EditSelect
                    edit={edit}
                    label={`Skor ${t}`}
                    value={impactTypes[t] ? String(impactTypes[t]) : undefined}
                    options={[['0', 'Tidak berdampak'], ...SCORE_OPTIONS]}
                    onChange={(v) => setImpact({ types: { ...impactTypes, [t]: Number(v) } })}
                    view={impactTypes[t] ? scoreText(impactTypes[t]) : <MutedText>-</MutedText>}
                  />
                ),
              },
            ]}
          />
          <FieldGrid
            columns="auto"
            fields={[
              { label: 'Skor dampak non finansial', value: scoreText(impact.nonFin) },
              { label: 'Kesimpulan dampak', value: <b>{scoreText(impact.score)}</b> },
              {
                label: 'Catatan penilaian dampak',
                full: true,
                value: (
                  <EditText
                    edit={edit}
                    label="Catatan penilaian dampak"
                    rows={2}
                    value={cur.impact.note}
                    onChange={(v) => setImpact({ note: v })}
                  />
                ),
              },
            ]}
          />
        </Section>
        <Section title="Analisis kemungkinan kejadian">
          <FieldGrid
            columns="auto"
            fields={[
              { label: 'Jumlah populasi', value: kkpt.counts.population },
              { label: 'Jumlah sampel', value: kkpt.counts.tested },
              { label: 'Jumlah sampel bermasalah', value: kkpt.counts.failed },
              {
                label: 'Kesimpulan kemungkinan kejadian',
                value: kkpt.source === 'TOD'
                  ? (
                    <EditSelect
                      edit={edit}
                      label="Skor kemungkinan"
                      value={cur.likelihoodScore ? String(cur.likelihoodScore) : undefined}
                      options={SCORE_OPTIONS}
                      onChange={(v) => draft.set('likelihoodScore', Number(v))}
                    />
                  )
                  : <b>{scoreText(likelihood)}</b>,
              },
              {
                label: 'Catatan penilaian kemungkinan',
                full: true,
                value: (
                  <EditText
                    edit={edit}
                    label="Catatan kemungkinan"
                    rows={2}
                    value={cur.likelihoodNote}
                    onChange={(v) => draft.set('likelihoodNote', v)}
                  />
                ),
              },
            ]}
          />
          {kkpt.source === 'TOD' && (
            <MutedText>
              A design finding has no failed-sample share, so the auditor scores it.{' '}
              <Gap ids="8KKPT-4" />
            </MutedText>
          )}
        </Section>
        <Section title="Kategori temuan">
          <FieldGrid
            columns="auto"
            fields={[
              { label: 'Kategori', value: category ?? '-' },
              { label: 'Rata-rata dampak dan kemungkinan', value: impact.score && likelihood ? (impact.score + likelihood) / 2 : '-' },
            ]}
          />
        </Section>
      </Parts>
    </>
  )
  const marks = findingSteps(cur)
  return (
    <DetailPage
      kicker={`KKPT · ${kkpt.nomor}`}
      title={kkpt.name || '(belum diberi judul)'}
      statuses={[kkpt.status]}
      meta={<MutedText>{kkpt.ctl} · {kkpt.source}</MutedText>}
      actions={edit && <SaveDraftButton dirty={draft.dirty} onSave={save} />}
    >
      <SteppedPage
        label="KKPT steps"
        lock={editLock(d, key, edit, kkpt, 'KKPT')}
        approval={<>
          <WorkflowPanel
            coll="kkpt"
            rec={kkpt}
            checks={() => ({ errors: [...(draft.dirty ? ['Save draft first.'] : []), ...findingErrors(kkpt)], warnings: [] })}
          />
          <ProposalNote>
            The audit rating per control owner is not computed: the BRD rule contradicts SOP Modul 4, and BRI has not ruled.{' '}
            <Gap ids="8KKPT-17" />
          </ProposalNote>
        </>}
        steps={[
          { id: 'info', state: marks.info, label: 'Informasi', sub: repeat.ya ? 'Temuan berulang' : kkpt.fraudType, content: infoStep },
          { id: 'ana', label: 'Analisis', state: marks.ana, sub: cause1 || 'Root cause to set', content: analysisStep },
          {
            id: 'score',
            label: 'Dampak dan Kemungkinan',
            short: 'Penilaian',
            state: marks.score,
            sub: category ?? 'To score',
            content: scoreStep,
          },
          {
            id: 'rec',
            label: 'Rekomendasi',
            state: marks.rec,
            sub: `${kkpt.recs.length} rekomendasi`,
            content: <Recommendations k={kkpt} edit={edit} />,
          },
        ]}
      />
    </DetailPage>
  )
}
