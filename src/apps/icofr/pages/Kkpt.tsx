import { useState } from 'react'
import { ToggleButton } from 'react-aria-components'
import { useParams, useSearchParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Gap } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { Checkbox } from '../../../components/ui/Checkbox'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, LinkList, MutedText, NotFound, ScoreBar } from '../../../components/ui/Detail'
import { FactList, FlowSteps, RelatedRecords } from '../../../components/ui/Doc'
import { EditSelect, EditText, SaveDraftButton } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList, breakSlashes } from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { Parts } from '../../../components/ui/Parts'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TabPanel, Tabs } from '../../../components/ui/Tabs'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { formatDate } from '../../../lib/format'
import { collection, currentRole, currentUser } from '../../../lib/store'
import { canSubmit, listWorkflow, missingFields, type WfRecord } from '../../../lib/workflow'
import { store, useData } from '../data'
import type { Kkpt, KkptKemungkinan, KkptRao, KkptRisikoObs, Rekomendasi } from '../data/types'
import { Attachments, LevelPill, RiskPill } from '../fieldwork'
import { PROTOTYPE_DATE, controlLineage, names } from '../lookups'
import { useProjectFilter } from '../project'
import { kkpeVerdict } from '../ptd'
import { NdprDialog } from '../rpm'
import { temaLabel } from '../tema'
import { DONE_REMEDIATION } from '../workflow'
import {
  AddRootCauseDialog,
  GenerateNdprDialog,
  KkptDocumentDialog,
  RecommendationDialog,
  RemoveRootCauseDialog,
  StakeholderDialog,
  chipClass,
} from './kkpt/Dialogs'
import { MatrixRegister, RclDialog, RclRegister, TemaRegister } from './kkpt/Registers'
import {
  NON_FINANCIAL_ASPECTS,
  assess,
  asDampak,
  categoryLabel,
  halfSamplesFailed,
  isRegionalOffice,
  levelLabel,
  observationRisk,
  previousFinding,
  temasOf,
  testLabel,
  type Dampak,
} from './kkpt/scoring'

type DialogReq = 'akar' | 'akarRm' | 'rek' | 'ndpr' | 'doc' | 'rcl' | { stake: string } | { ndtpr: string }

const ROOT_CAUSE_ICON: Record<string, string> = { People: 'users', Process: 'workflow', System: 'server' }

const SKOR_KEMUNGKINAN_OPTIONS: Array<[string, string]> = [0, 1, 2, 3, 4, 5].map((n) => [
  String(n),
  n ? `${n} · ${levelLabel(n)}` : '0 · Tidak ada',
])

const rupiahLabel = (n?: number) => (n ? `Rp ${n.toLocaleString('id-ID')}` : '0')

const makerCheckerSigner = (d: ReturnType<typeof useData>, r: Rekomendasi) =>
  [r.makerAuditor, r.checkerAuditor, r.signerAuditor].map((u) => (u ? names(d).user(u) : '-'))

const lockMessage = (status: string) =>
  `Read only. Only the maker edits the Matriks Defisiensi, while it is New or sent back, under the role picked in the top bar. Status now ${status}.`

export function KkptList() {
  const d = useData()
  const nm = names(d)
  const { project, inProject } = useProjectFilter()
  const kkpts = d.kkpt.filter(inProject)
  const [params] = useSearchParams()
  const matriks = params.get('matriks') ?? undefined
  return (
    <ListPage
      kicker={`2 · Fieldwork · ${project?.name ?? 'Semua project'}`}
      title="Matriks Defisiensi dan RPM"
      sub={
        <>
          A Matriks Defisiensi comes from an ineffective ToD or ToE KKE. Document status and remediation status are kept apart.{' '}
          <Gap ids={['X-5', 'K-15']} />
        </>
      }
    >
      <Tabs
        label="Findings and registers"
        defaultSelectedKey={matriks ? 'matriks' : 'kkpt'}
        items={[
          { id: 'kkpt', label: 'Findings', count: kkpts.length },
          { id: 'tema', label: 'Tema Defisiensi', count: temasOf(d).length },
          { id: 'matriks', label: 'Tampilan Matriks' },
          { id: 'rcl', label: 'Usulan pemutakhiran RCL', count: d.kkpt.filter((k) => k.usulanRcl).length },
        ]}
      >
        <TabPanel id="tema">
          <TemaRegister />
        </TabPanel>
        <TabPanel id="matriks">
          <MatrixRegister initial={matriks} />
        </TabPanel>
        <TabPanel id="rcl">
          <RclRegister />
        </TabPanel>
        <TabPanel id="kkpt">
          <ListView
            id="kkpt"
            rows={kkpts}
            fields={[
              { k: 'nomor', label: 'Nomor Matriks Defisiensi', get: (k) => k.nomor },
              { k: 'name', label: 'Nama Matriks Defisiensi', get: (k) => k.name },
              { k: 'mapa', label: 'MAPA', type: 'enum', get: (k) => k.mapa, fmt: (v) => nm.mapaNo(String(v)) },
              { k: 'kkpa', label: 'KKPA', type: 'enum', get: (k) => k.kkpa, fmt: (v) => nm.kkpaNo(String(v)) },
              { k: 'kontrol', label: 'Kontrol', type: 'enum', get: (k) => k.ctl },
              { k: 'tipe', label: 'Tipe Temuan', type: 'enum', get: (k) => k.tipeTemuan },
              { k: 'defisiensi', label: 'Tipe Defisiensi', type: 'enum', get: (k) => k.tipeDefisiensi },
              {
                k: 'kategori',
                label: 'Kategori',
                type: 'enum',
                get: (k) => categoryLabel(k, d.kkpa.find((a) => a.id === k.kkpa)?.tipePengujian === 'DCP'),
                order: ['Major', 'Moderate', 'Minor'],
              },
              { k: 'berulang', label: 'Temuan Berulang', type: 'enum', get: (k) => k.berulang },
              { k: 'lokasi', label: 'Lokasi', get: (k) => k.lokasi },
              { k: 'status', label: 'Status Dokumen', type: 'enum', get: (k) => k.status },
              { k: 'remediasi', label: 'Status Remediasi', type: 'enum', get: (k) => k.remediasi },
              {
                k: 'konfirmasi',
                label: 'Status Konfirmasi',
                type: 'enum',
                get: (k) => k.konfirmasi || 'Belum Terkonfirmasi',
              },
              {
                k: 'tema',
                label: 'Tema Defisiensi',
                type: 'enum',
                get: (k) => temasOf(d).find((t) => t.id === k.tema)?.kode ?? '',
              },
              { k: 'rcl', label: 'Usulan RCL', type: 'enum', get: (k) => (k.usulanRcl ? 'Diusulkan' : 'Tidak') },
            ]}
            noun={['finding', 'findings']}
            pins={['mapa', 'kkpa']}
            empty="A Matriks Defisiensi is created from an ineffective ToD or ToE KKE."
            views={[
              { name: 'Remediation not finished', rules: [{ f: 'remediasi', op: 'nin', v: [DONE_REMEDIATION] }] },
              { name: 'Repeat findings', rules: [{ f: 'berulang', op: 'in', v: ['Ya'] }] },
              { name: 'Not yet confirmed', rules: [{ f: 'konfirmasi', op: 'in', v: ['Belum Terkonfirmasi'] }] },
              { name: 'Proposed for the RCL update', rules: [{ f: 'rcl', op: 'in', v: ['Diusulkan'] }] },
            ]}
            text={(k) => k.kondisi ?? ''}
            href={(k) => `/icofr/kkpt/${k.id}`}
            {...listWorkflow(d, 'kkpt')}
            card={(k) => ({
              code: k.nomor,
              title: k.name,
              sub: k.kondisi,
              icon: 'nv-finding',
              status: ['kategori', 'status'],
              tags: ['tipe', 'defisiensi'],
              facts: [
                ['KKPA', nm.kkpaNo(k.kkpa)],
                ['Kontrol', k.ctl],
                ['Status Remediasi', <StatusPill label={k.remediasi} size="sm" />],
                ['Konfirmasi', k.konfirmasi || 'Belum Terkonfirmasi'],
              ],
            })}
          />
        </TabPanel>
      </Tabs>
    </ListPage>
  )
}

export function KkptDetail() {
  const { id } = useParams()
  const d = useData()
  const kkpt = collection<Kkpt & WfRecord>(d, 'kkpt').find((x) => x.id === id)
  const dr = useDraft(kkpt)
  const [dialog, setDialog] = useState<DialogReq | null>(null)
  if (!kkpt) return <NotFound what="Matriks Defisiensi" back="/icofr/kkpt" />
  const nm = names(d)
  const edit = canSubmit(d, 'kkpt', kkpt)
  const role = currentRole(d)
  const isAuditor = role === 'ATA' || role === 'KTA'
  const scale = d.lov.skala5
  const kkpa = d.kkpa.find((k) => k.id === kkpt.kkpa)
  const mapa = d.mapa.find((m) => m.id === kkpt.mapa)
  const dcp = kkpa?.tipePengujian === 'DCP'
  const lineage = controlLineage(d, kkpt.ctl)
  const attrOptions: Array<[string, string]> = (lineage.ctl?.attributes ?? []).map((a) => [a.id, `${a.id} · ${a.desc}`])
  const reks = d.rekomendasi.filter((r) => r.kkpt === kkpt.id)
  const plans = d.ap.filter((a) => reks.some((r) => r.id === a.rek))
  const ndprs = d.ndpr.filter((n) => n.kkpt === kkpt.id)

  const draftValue = <T,>(key: string) => dr.draft[key] as Partial<T> | undefined
  const dampak: Dampak = { ...asDampak(kkpt.dampak), ...draftValue<Dampak>('dampak') }
  const setDampak = (key: string, value: unknown) => dr.set('dampak', { ...dampak, [key]: value })
  const kemungkinan: KkptKemungkinan = { ...kkpt.kemungkinan, ...draftValue<KkptKemungkinan>('kemungkinan') }
  const setKemungkinan = (key: string, value: unknown) => dr.set('kemungkinan', { ...kemungkinan, [key]: value })
  const result = assess(kkpt, dampak, kemungkinan, dcp)
  const interimYe =
    kkpt.interimYe ||
    (/Year/i.test(kkpa?.periode ?? '') ? 'Year End' : /Interim/i.test(kkpa?.periode ?? '') ? 'Interim' : '')
  const previous = previousFinding(
    [...(d.kkptLalu ?? []), ...d.kkpt],
    kkpt,
    (ctl) => d.controls.find((c) => c.id === ctl)?.risk,
  )
  const berulang = dr.get('berulang')
  const kkpe = d.kkpe.find((e) => (e.kkpts ?? []).includes(kkpt.id))
  const kkpeLevel = kkpe ? kkpeVerdict(d, kkpe).level : null
  const obs: KkptRisikoObs = { ...kkpt.risikoObs, ...draftValue<KkptRisikoObs>('risikoObs') } as KkptRisikoObs
  const setObs = (key: string, value: unknown) => dr.set('risikoObs', { ...obs, [key]: value })
  const half = halfSamplesFailed(kemungkinan.sampel, kemungkinan.bermasalah)
  const obsRisk = observationRisk(obs, half)
  const rao: Partial<KkptRao> = { ...kkpt.rao, ...draftValue<KkptRao>('rao') }
  const setRao = (key: string, value: unknown) => dr.set('rao', { ...rao, [key]: value })
  const regional = isRegionalOffice(kkpt.lokasi)
  const temas = temasOf(d)

  const save = () => {
    if (!dr.get('name').trim()) return toast({ tone: 'err', message: 'Nama Matriks Defisiensi is required.' })
    if (dr.get('tipeTemuan') === 'Fraud' && !dr.get('fraudAnalysis').trim())
      return toast({ tone: 'err', message: 'Fraud Analysis is required when Tipe Temuan is Fraud.' })
    if (dr.get('berulang3') === 'Ya' && !dr.get('berulang3Just').trim())
      return toast({ tone: 'err', message: 'Justifikasi Temuan Berulang 3 Tahun is required.' })
    saveDraft<Kkpt>(
      'kkpt',
      kkpt.id,
      dr.draft,
      (rec, patch) => {
        Object.assign(rec, patch)
        const scored = assess(rec, asDampak(rec.dampak), rec.kemungkinan ?? {}, dcp)
        rec.dampak = {
          ...rec.dampak,
          skorFin: levelLabel(scored.fin),
          skorNonFin: levelLabel(scored.nonFin),
          kesimpulan: levelLabel(scored.impact),
        }
        if (scored.kategori) rec.kategori = scored.kategori
      },
      'Matriks Defisiensi draft saved.',
    )
    dr.clear()
  }

  const checks = () => {
    if (dr.dirty) return { errors: ['Save the draft first.'] }
    const errors = missingFields(kkpt, [
      ['name', 'Nama Matriks Defisiensi'],
      ['tipeTemuan', 'Tipe Temuan'],
      ['kondisi', 'Kondisi Defisiensi'],
      ['kriteria', 'Kriteria'],
      ['attrDefisien', 'Control Attribute yang Defisien'],
      ['dampak.jenis', 'Jenis Dampak'],
      ['penyebab', 'Analisis Akar Penyebab'],
      ['konfirmasi', 'Status Konfirmasi Defisiensi'],
    ]).map((label) => `${label} is required.`)
    if (kkpt.tipeTemuan === 'Fraud' && !kkpt.fraudAnalysis?.trim())
      errors.push('Fraud Analysis is required when Tipe Temuan is Fraud.')
    if (kkpt.tipeDefisiensi === 'OD' && !kkpt.kemungkinan?.skorManual)
      errors.push('Skor Kemungkinan Kejadian is required for a ToD finding.')
    if ((kkpt.dampak?.jenis ?? []).includes('Keuangan') && !result.fin)
      errors.push('Isi Total Kerugian dengan Pendapatan (Gross Profit) atau Upah Pokok untuk dampak Keuangan.')
    const warnings: string[] = []
    if (kkpt.konfirmasi !== 'Telah Terkonfirmasi')
      warnings.push('Defisiensi belum terkonfirmasi dengan auditee: Matriks Defisiensi ini belum masuk Tampilan Matriks dan LHA.')
    if (!reks.length) warnings.push('Belum ada Rekomendasi Perbaikan.')
    if (reks.some((r) => !r.makerAuditor || !r.checkerAuditor || !r.signerAuditor))
      warnings.push('KTA belum menetapkan Maker, Checker dan Signer Auditor untuk setiap rekomendasi.')
    if (previous && kkpt.berulang !== 'Ya')
      warnings.push(`${previous.nomor} pada periode sebelumnya cocok sebagai temuan berulang; pastikan Temuan Berulang.`)
    return { errors, warnings }
  }

  const kategoriView = dcp ? <MutedText>Tidak berlaku untuk Matriks Defisiensi DCP</MutedText> : <StatusPill label={result.kategori || '-'} />
  const levelView = dcp ? (
    <MutedText>CD / SD / MW hanya untuk ICoFR</MutedText>
  ) : kkpeLevel ? (
    <>
      <LevelPill level={kkpeLevel} size="sm" /> <MutedText>dari {kkpe?.id}</MutedText>
    </>
  ) : (
    <MutedText>Belum dinilai di PTD</MutedText>
  )

  const repeatField = (
    <>
      <EditSelect
        edit={edit}
        label="Temuan Berulang"
        value={berulang}
        options={['Ya', 'Tidak']}
        onChange={(v) => dr.set('berulang', v)}
      />
      {previous && berulang !== 'Ya' && (
        <Callout tone="warn">
          {previous.nomor} ({previous.status ?? 'arsip'}) has the same {previous.ctl === kkpt.ctl ? 'control' : 'risk'} and control
          owner.{' '}
          {edit ? (
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                dr.set('berulang', 'Ya')
                dr.set('refKkpt', previous.nomor)
              }}
            >
              Confirm as repeat finding
            </Button>
          ) : (
            'Suggested as a repeat finding; the auditor confirms.'
          )}
        </Callout>
      )}
    </>
  )

  const findingBody = edit ? (
    <FieldGrid
      fields={[
        { label: 'Nomor Matriks Defisiensi', value: kkpt.nomor },
        {
          label: 'Status Matriks Defisiensi',
          value: (
            <>
              <StatusPill label={kkpt.status} />
              <StatusPill label={kkpt.remediasi} />
            </>
          ),
        },
        {
          label: 'Nama Matriks Defisiensi',
          value: <EditText edit={edit} label="Nama Matriks Defisiensi" value={dr.get('name')} onChange={(v) => dr.set('name', v)} />,
        },
        { label: 'Nomor KKPA', value: kkpa ? <DocLink href={`/icofr/kkpa/${kkpa.id}`}>{kkpa.nomor}</DocLink> : '-' },
        { label: 'Sub-Cycle', value: lineage.sc?.name ?? '-' },
        {
          label: 'Kertas Kerja Elektronik ID',
          value: kkpt.kke ? <DocLink href={`/icofr/kke/${kkpt.kke}`}>{kkpt.kke}</DocLink> : '-',
        },
        { label: 'Business Process', value: lineage.bp?.name ?? '-' },
        { label: 'Ketua Tim Audit', value: kkpa?.kta ? nm.user(String(kkpa.kta)) : '-' },
        { label: 'Nomor Kontrol', value: <DocLink href={`/icofr/ref/ctl/${kkpt.ctl}`}>{kkpt.ctl}</DocLink> },
        { label: 'Anggota Tim Audit', value: kkpa ? nm.user(kkpa.ata) : '-' },
        {
          label: 'Tipe Temuan',
          value: (
            <EditSelect
              edit={edit}
              label="Tipe Temuan"
              value={dr.get('tipeTemuan')}
              options={d.lov.tipeTemuan}
              onChange={(v) => dr.set('tipeTemuan', v)}
            />
          ),
        },
        {
          label: 'Sumber Temuan',
          value: (
            <>
              {testLabel(kkpt.tipeDefisiensi)} <MutedText>Automated by system</MutedText>
            </>
          ),
        },
        {
          label: 'Fraud Analysis',
          full: true,
          value: (
            <EditText
              edit={edit}
              label="Fraud Analysis"
              rows={3}
              value={dr.get('fraudAnalysis')}
              onChange={(v) => dr.set('fraudAnalysis', v)}
            />
          ),
        },
        { label: 'Temuan Berulang', value: repeatField },
        { label: 'Referensi No. Matriks Defisiensi pada tahun sebelumnya', value: dr.get('refKkpt') || '-' },
        {
          label: 'Kategori Temuan',
          value: (
            <>
              {kategoriView} <MutedText>Automated: average of impact and likelihood</MutedText>
            </>
          ),
        },
        {
          label: 'Tingkat Defisiensi (PTD)',
          value: (
            <>
              {levelView}{' '}
              <Gap
                ids="D-2"
                note="On the Matriks Defisiensi a DCP finding shows no CD/SD/MW (M4-30). Left for the LHA DCP: the SHA count of findings per CD/SD/MW."
              />
            </>
          ),
        },
        { label: 'Lokasi/Divisi/Application Owner', value: kkpt.lokasi },
        {
          label: 'Control Attribute yang Defisien',
          value: (
            <EditSelect
              edit={edit}
              label="Control Attribute yang Defisien"
              value={dr.get('attrDefisien')}
              options={attrOptions}
              onChange={(v) => dr.set('attrDefisien', v)}
            />
          ),
        },
        { label: 'Periode Sampel (opsional)', value: kkpt.periodeSampel || '-' },
        {
          label: 'Kondisi Defisiensi',
          full: true,
          value: (
            <EditText
              edit={edit}
              label="Kondisi Defisiensi"
              rows={4}
              value={dr.get('kondisi')}
              onChange={(v) => dr.set('kondisi', v)}
            />
          ),
        },
        { label: 'Tipe Defisiensi', value: kkpt.tipeDefisiensi === 'OD' ? 'OD (ToD)' : 'OE (ToE)' },
        {
          label: 'Interim/Year End?',
          value: (
            <EditSelect
              edit={edit}
              label="Interim/Year End"
              value={dr.get('interimYe', interimYe)}
              options={['Interim', 'Year End']}
              onChange={(v) => dr.set('interimYe', v)}
            />
          ),
        },
        {
          label: 'Kriteria',
          full: true,
          value: (
            <>
              <EditText
                edit={edit}
                label="Kriteria"
                rows={3}
                value={dr.get('kriteria')}
                onChange={(v) => dr.set('kriteria', v)}
              />{' '}
              <Gap ids="K-1" note="Kriteria wajib di BRD tetapi tidak ada di Lampiran maupun UI" />
            </>
          ),
        },
        {
          label: 'Tipe Risiko',
          value: (
            <EditSelect
              edit={edit}
              label="Tipe Risiko"
              value={dr.get('tipeRisiko')}
              options={d.lov.riskCategory}
              onChange={(v) => dr.set('tipeRisiko', v)}
            />
          ),
        },
        { label: 'MAPA', value: mapa ? <DocLink href={`/icofr/mapa/${mapa.id}`}>{mapa.nomor}</DocLink> : '-' },
      ]}
    />
  ) : (
    <div className="flex flex-col gap-4 font-sans">
      <InfoTiles>
        <InfoTile
          icon="file"
          label="Nomor Matriks Defisiensi"
          value={<span className="font-sans tabular-nums">{breakSlashes(kkpt.nomor)}</span>}
          sub={<StatusPill label={kkpt.status} size="sm" />}
        />
        <InfoTile
          icon="alert"
          label="Kategori temuan"
          value={dcp ? 'Tidak berlaku (DCP)' : result.kategori}
          sub={<>Tingkat defisiensi: {levelView}</>}
        />
        <InfoTile
          icon="nv-test"
          label="Sumber temuan"
          value={testLabel(kkpt.tipeDefisiensi)}
          sub={`${interimYe || '-'} · ${kkpt.tipeTemuan}`}
        />
        <InfoTile
          icon="refresh"
          label="Temuan berulang"
          value={kkpt.berulang === 'Ya' ? 'Repeated' : 'First time'}
          sub={kkpt.refKkpt ? `Previously ${kkpt.refKkpt}` : previous ? `Suggested: ${previous.nomor}` : 'No earlier Matriks Defisiensi'}
        />
      </InfoTiles>
      {kkpt.ratingAt && (
        <Callout tone="ok">
          Rating audit {kkpa?.nomor ?? 'KKPA'} recalculated after the MA approval, {kkpt.ratingAt}.
        </Callout>
      )}
      {kkpt.usulanRcl && (
        <Callout>
          Proposed as input to the RCL update ({kkpt.usulanRcl.status}, {kkpt.usulanRcl.at}): {kkpt.usulanRcl.note}
        </Callout>
      )}
      <RelatedRecords
        items={[
          { label: 'MAPA', value: mapa ? <DocLink href={`/icofr/mapa/${mapa.id}`}>{mapa.nomor}</DocLink> : '-' },
          { label: 'KKPA', value: kkpa ? <DocLink href={`/icofr/kkpa/${kkpa.id}`}>{kkpa.nomor}</DocLink> : '-' },
          { label: 'KKE', value: kkpt.kke ? <DocLink href={`/icofr/kke/${kkpt.kke}`}>{kkpt.kke}</DocLink> : '-' },
          { label: 'Kontrol', value: <DocLink href={`/icofr/ref/ctl/${kkpt.ctl}`}>{kkpt.ctl}</DocLink> },
          { label: 'Atribut defisien', value: kkpt.attrDefisien || '-' },
        ]}
      />
      <InfoPair>
        <InfoNote icon="alert" label="Kondisi defisiensi">
          {kkpt.kondisi || '-'}
        </InfoNote>
        <InfoNote
          icon="book"
          label="Kriteria"
          extra={<Gap ids="K-1" note="Kriteria wajib di BRD tetapi tidak ada di Lampiran maupun UI" />}
        >
          {kkpt.kriteria || '-'}
        </InfoNote>
      </InfoPair>
      <InfoGroup label="Where it happened">
        <FactList
          items={[
            { label: 'Sub-cycle', value: lineage.sc?.name ?? '-' },
            { label: 'Business process', value: lineage.bp?.name ?? '-' },
            { label: 'Lokasi / divisi', value: kkpt.lokasi || '-' },
          ]}
        />
      </InfoGroup>
      <InfoGroup label="Tim audit">
        <PeopleList
          list={[
            ...(kkpa?.kta ? [{ name: nm.user(String(kkpa.kta)), role: 'Ketua Tim Audit' }] : []),
            ...(kkpa ? [{ name: nm.user(kkpa.ata), role: 'Anggota Tim Audit' }] : []),
          ]}
        />
      </InfoGroup>
      {(kkpt.fraudAnalysis || kkpt.periodeSampel) && (
        <FactList
          items={[
            ...(kkpt.periodeSampel ? [{ label: 'Periode sampel', value: kkpt.periodeSampel }] : []),
            ...(kkpt.fraudAnalysis ? [{ label: 'Fraud analysis', value: kkpt.fraudAnalysis, full: true }] : []),
          ]}
        />
      )}
    </div>
  )

  const selectedTema = temas.find((t) => t.id === kkpt.tema)

  const confirmationSections = (
    <>
      <Section
        title="Konfirmasi dan Risiko Observasi"
        actions={
          <Gap
            ids="WP-9"
            note="Open BRI decision: the papers rate findings High/Medium/Low by criteria A-C, the BRD by Kategori Temuan. Both are kept until BRI says which one the LHA uses."
          />
        }
      >
        <FieldGrid
          fields={[
            {
              label: 'Status Konfirmasi Defisiensi',
              value: (
                <EditSelect
                  edit={edit}
                  label="Status Konfirmasi Defisiensi"
                  value={dr.get('konfirmasi')}
                  options={d.lov.konfirmasi}
                  onChange={(v) => dr.set('konfirmasi', v)}
                  view={
                    <StatusPill
                      label={kkpt.konfirmasi || 'Belum Terkonfirmasi'}
                      tone={kkpt.konfirmasi === 'Telah Terkonfirmasi' ? 'green' : 'amber'}
                      size="sm"
                    />
                  }
                />
              ),
            },
            {
              label: 'Jadwal Konfirmasi',
              value: (
                <EditText
                  edit={edit}
                  type="date"
                  label="Jadwal Konfirmasi"
                  value={dr.get('jadwalKonfirmasi')}
                  onChange={(v) => dr.set('jadwalKonfirmasi', v)}
                  view={kkpt.jadwalKonfirmasi ? formatDate(kkpt.jadwalKonfirmasi) : '-'}
                />
              ),
            },
            {
              label: 'Kriteria Tingkat Risiko Observasi',
              full: true,
              value: (
                <span className="flex flex-col gap-2">
                  <Checkbox isDisabled={!edit} isSelected={!!obs.a} onChange={(v) => setObs('a', v)}>
                    A. Berdampak langsung pada laporan keuangan
                  </Checkbox>
                  <Checkbox isDisabled={!edit} isSelected={!!obs.b} onChange={(v) => setObs('b', v)}>
                    B. Tindak lanjut bersifat mendesak
                  </Checkbox>
                  <Checkbox isDisabled isSelected={half}>
                    C. Sampel defisien 50% atau lebih dari total sampel (otomatis: {kemungkinan.bermasalah ?? 0} dari{' '}
                    {kemungkinan.sampel ?? 0})
                  </Checkbox>
                </span>
              ),
            },
            {
              label: 'Tingkat Risiko Observasi',
              value: (
                <>
                  <RiskPill level={obsRisk.level} />{' '}
                  <MutedText>
                    {obsRisk.overridden ? `menurut kriteria ${obsRisk.computed}, diubah dengan justifikasi` : 'dari kriteria A, B dan C'}
                  </MutedText>
                </>
              ),
            },
            {
              label: 'Ubah Tingkat Risiko',
              value: (
                <EditSelect
                  edit={edit}
                  label="Ubah Tingkat Risiko"
                  value={obs.override}
                  options={['', 'High', 'Medium', 'Low']}
                  onChange={(v) => setObs('override', v)}
                />
              ),
            },
            {
              label: 'Justifikasi Tingkat Risiko',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Justifikasi Tingkat Risiko"
                  rows={2}
                  value={obs.just ?? ''}
                  onChange={(v) => setObs('just', v)}
                />
              ),
            },
            {
              label: 'Nature Group',
              value: (
                <EditSelect
                  edit={edit}
                  label="Nature Group"
                  value={dr.get('natureGroup')}
                  options={d.lov.natureGroup}
                  onChange={(v) => dr.set('natureGroup', v)}
                />
              ),
            },
            {
              label: 'Tema Defisiensi',
              value: (
                <EditSelect
                  edit={edit}
                  label="Tema Defisiensi"
                  value={dr.get('tema')}
                  options={temas.map((t) => [t.id, `${t.kode} · ${t.judul}`])}
                  onChange={(v) => dr.set('tema', v)}
                  view={selectedTema ? `${selectedTema.kode} · ${selectedTema.judul}` : '-'}
                />
              ),
            },
          ]}
        />
      </Section>
      <Section title="Detail Observasi">
        <FieldGrid
          fields={[
            {
              label: 'Judul Observasi',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Judul Observasi"
                  value={dr.get('judulObservasi')}
                  onChange={(v) => dr.set('judulObservasi', v)}
                />
              ),
            },
            {
              label: 'Akun Terkait (FSLI)',
              value: (
                <EditSelect
                  edit={edit}
                  label="Akun Terkait"
                  value={dr.get('akunTerkait')}
                  options={d.fsli.map((f) => [f.id, `${f.id} · ${f.name}`])}
                  onChange={(v) => dr.set('akunTerkait', v)}
                  view={d.fsli.find((f) => f.id === kkpt.akunTerkait)?.name ?? '-'}
                />
              ),
            },
            {
              label: 'Nilai Terdampak (Rp)',
              value: (
                <EditText
                  edit={edit}
                  type="number"
                  label="Nilai Terdampak"
                  value={dr.get('nilaiTerdampak')}
                  onChange={(v) => dr.set('nilaiTerdampak', +v || 0)}
                  view={kkpt.nilaiTerdampak ? rupiahLabel(kkpt.nilaiTerdampak) : '-'}
                />
              ),
            },
            {
              label: 'Fungsi Terkait',
              value: (
                <EditText
                  edit={edit}
                  label="Fungsi Terkait"
                  value={dr.get('fungsiTerkait')}
                  onChange={(v) => dr.set('fungsiTerkait', v)}
                />
              ),
            },
            {
              label: 'Pelaku Pengendali',
              value: (
                <EditText
                  edit={edit}
                  label="Pelaku Pengendali"
                  value={dr.get('pelakuPengendali')}
                  onChange={(v) => dr.set('pelakuPengendali', v)}
                />
              ),
            },
            {
              label: 'Temuan Berulang 3 Tahun',
              value: (
                <EditSelect
                  edit={edit}
                  label="Temuan Berulang 3 Tahun"
                  value={dr.get('berulang3')}
                  options={['Ya', 'Tidak']}
                  onChange={(v) => dr.set('berulang3', v)}
                />
              ),
            },
            {
              label: 'Justifikasi Temuan Berulang 3 Tahun',
              value: (
                <EditText
                  edit={edit}
                  label="Justifikasi Temuan Berulang 3 Tahun"
                  rows={2}
                  value={dr.get('berulang3Just')}
                  onChange={(v) => dr.set('berulang3Just', v)}
                />
              ),
            },
          ]}
        />
      </Section>
      {regional && (
        <Section title="Temuan Regional Office (RAO)">
          <FieldGrid
            fields={[
              {
                label: 'BO / SBO / Unit',
                value: <EditText edit={edit} label="BO / SBO / Unit" value={rao.unit} onChange={(v) => setRao('unit', v)} />,
              },
              {
                label: 'Referensi Rekening / Slip',
                value: (
                  <EditText
                    edit={edit}
                    label="Referensi Rekening / Slip"
                    value={rao.referensi}
                    onChange={(v) => setRao('referensi', v)}
                  />
                ),
              },
              {
                label: 'Akar Penyebab menurut RAO',
                full: true,
                value: (
                  <EditText
                    edit={edit}
                    label="Akar Penyebab menurut RAO"
                    rows={2}
                    value={rao.akarRao ?? ''}
                    onChange={(v) => setRao('akarRao', v)}
                  />
                ),
              },
              {
                label: 'Akar Penyebab menurut Penguji',
                full: true,
                value: (
                  <EditText
                    edit={edit}
                    label="Akar Penyebab menurut Penguji"
                    rows={2}
                    value={rao.akarPenguji ?? ''}
                    onChange={(v) => setRao('akarPenguji', v)}
                  />
                ),
              },
              {
                label: 'Rencana Tindak Lanjut dari Kantor Pusat (WHA)',
                full: true,
                value: (
                  <EditText
                    edit={edit}
                    label="Rencana Tindak Lanjut dari WHA"
                    rows={2}
                    value={rao.rtlWha ?? ''}
                    onChange={(v) => setRao('rtlWha', v)}
                  />
                ),
              },
            ]}
          />
        </Section>
      )}
    </>
  )

  const scorePill = (label?: string) => (label ? <StatusPill label={label} tone="amber" size="sm" /> : '-')
  const scaleScore = (label?: string) => scale.indexOf(label ?? '') + 1
  const rinciOf = (jenis: string) => dampak.rinci?.[jenis]
  const moneyFacts = [
    ['Total kerugian', dampak.totalKerugian],
    ['Pendapatan (Gross Profit)', dampak.pendapatan],
    ['Upah pokok', dampak.upahPokok],
  ].filter(([, v]) => !!v) as Array<[string, number]>

  const attachments = (
    <Attachments
      label="Upload Dokumen Pendukung"
      list={kkpt.attachments}
      edit={edit}
      onAdd={(file) => {
        store.update((draft) => {
          const rec = draft.kkpt.find((k) => k.id === kkpt.id)
          if (!rec) return
          rec.attachments = [...(rec.attachments ?? []), { ...file, at: `${PROTOTYPE_DATE}`, by: currentUser(draft).name }]
          rec.history = [
            {
              at: PROTOTYPE_DATE,
              role: currentRole(draft),
              user: currentUser(draft).name,
              action: 'Upload Dokumen Pendukung',
              note: file.name,
            },
            ...(rec.history ?? []),
          ]
        })
        toast({ tone: 'ok', message: `${file.name} uploaded.` })
      }}
      onRemove={(index) =>
        store.update((draft) => {
          const rec = draft.kkpt.find((k) => k.id === kkpt.id)
          if (rec) rec.attachments = (rec.attachments ?? []).filter((_, i) => i !== index)
        })
      }
    />
  )

  const analysisView = (
    <>
      <Section
        title="Analisis Dampak dan Kemungkinan"
        actions={
          <Gap
            ids="X-1"
            note="Financial bands, the non-financial rule (highest aspect) and the category cut-offs are illustrative until the Daftar Kebutuhan Bisnis Matriks Defisiensi arrives."
          />
        }
      >
        <div className="flex flex-col gap-4 font-sans">
          <InfoTiles>
            <InfoTile
              icon="alert"
              label="Kesimpulan dampak"
              value={levelLabel(result.impact) || '-'}
              sub={result.impact ? `Skor agregasi ${result.impact.toFixed(1)}` : undefined}
            />
            <InfoTile
              icon="chart"
              label="Kemungkinan kejadian"
              value={result.lk.score ? levelLabel(result.lk.score) : 'Tidak ada'}
              sub={result.lk.manual ? 'Entered by hand (ToD)' : `${result.lk.pct.toFixed(0)}% of samples failed`}
            />
            <InfoTile
              icon="flag"
              label="Kategori temuan"
              value={dcp ? 'Tidak berlaku (DCP)' : result.kategori || '-'}
              sub={(dampak.jenis ?? []).join(', ') || '-'}
            />
          </InfoTiles>
          <InfoPair>
            <InfoGroup label="Skor dampak">
              <ScoreBar label="Finansial" score={result.fin} text={levelLabel(result.fin)} />
              <ScoreBar label="Non finansial" score={result.nonFin} text={levelLabel(result.nonFin)} />
              {NON_FINANCIAL_ASPECTS.filter((a) => dampak.aspek?.[a]).map((a) => (
                <ScoreBar key={a} label={a} score={scaleScore(dampak.aspek?.[a])} text={dampak.aspek?.[a]} />
              ))}
              {result.nonFinJenis
                .filter((j) => rinciOf(j)?.skor)
                .map((j) => (
                  <ScoreBar key={j} label={j} score={scaleScore(rinciOf(j)?.skor)} text={rinciOf(j)?.skor} />
                ))}
              {moneyFacts.length > 0 && (
                <FactList items={moneyFacts.map(([label, v]) => ({ label, value: rupiahLabel(v) }))} />
              )}
            </InfoGroup>
            <InfoGroup label="Kemungkinan kejadian">
              <FlowSteps
                steps={[
                  { label: 'Populasi', value: kemungkinan.populasi ?? '-' },
                  { label: 'Sampel', value: kemungkinan.sampel ?? '-' },
                  { label: 'Bermasalah', value: kemungkinan.bermasalah ?? '-', tone: kemungkinan.bermasalah ? 'bad' : 'ok' },
                ]}
              />
              <ScoreBar label="Skor kemungkinan" score={result.lk.score} text={levelLabel(result.lk.score) || 'Tidak ada'} />
            </InfoGroup>
          </InfoPair>
          {result.nonFinJenis.some((j) => rinciOf(j)?.uraian) && (
            <FactList
              items={result.nonFinJenis
                .filter((j) => rinciOf(j)?.uraian)
                .map((j) => ({ label: `Uraian dampak ${j}`, value: String(rinciOf(j)?.uraian) }))}
            />
          )}
          {(dampak.catatan || kemungkinan.catatan) && (
            <InfoPair>
              {dampak.catatan && (
                <InfoNote icon="edit" label="Catatan penilaian dampak">
                  {dampak.catatan}
                </InfoNote>
              )}
              {kemungkinan.catatan && (
                <InfoNote icon="edit" label="Catatan penilaian kemungkinan">
                  {kemungkinan.catatan}
                </InfoNote>
              )}
            </InfoPair>
          )}
          <InfoGroup label="Dokumen pendukung">{attachments}</InfoGroup>
        </div>
      </Section>
      <Section title="Analisis Akar Penyebab">
        <LinkList
          empty="No root cause yet."
          rows={(kkpt.penyebab ?? []).map((p, i) => ({
            key: String(i),
            icon: ROOT_CAUSE_ICON[p.l1] ?? 'info',
            id: `${i + 1}. ${p.l1}`,
            title: [temaLabel(p.l2), temaLabel(p.l3)].filter(Boolean).join(' › '),
            meta: [p.desc],
          }))}
        />
      </Section>
    </>
  )

  const jenisDampak = dampak.jenis ?? []
  const hasFinancial = jenisDampak.includes('Keuangan')
  const moneyField = (key: 'pendapatan' | 'upahPokok', label: string, otherKey: 'pendapatan' | 'upahPokok', otherLabel: string) =>
    (dampak[otherKey] ?? 0) > 0 ? (
      <MutedText>Disabled: {otherLabel} is filled</MutedText>
    ) : (
      <EditText
        edit={edit}
        type="number"
        label={label}
        value={String(dampak[key] ?? 0)}
        onChange={(v) => setDampak(key, +v || 0)}
        view={rupiahLabel(dampak[key])}
      />
    )

  const analysisEdit = (
    <>
      <Section
        title="Analisis Dampak"
        actions={
          <Gap
            ids="X-1"
            note="Financial bands and the non-financial rule (highest aspect) are illustrative until the Daftar Kebutuhan Bisnis Matriks Defisiensi (KKPT 1.6.4) arrives."
          />
        }
      >
        <FieldGrid
          fields={[
            {
              label: 'Jenis Dampak',
              full: true,
              value: (
                <span className="flex flex-wrap gap-1">
                  {d.lov.jenisDampak.map((jenis) => {
                    const on = jenisDampak.includes(jenis)
                    return (
                      <ToggleButton
                        key={jenis}
                        isSelected={on}
                        onChange={() => setDampak('jenis', on ? jenisDampak.filter((j) => j !== jenis) : [...jenisDampak, jenis])}
                        className={chipClass}
                      >
                        {on && <Icon name="check" size={14} />}
                        {jenis}
                      </ToggleButton>
                    )
                  })}
                </span>
              ),
            },
            ...(hasFinancial
              ? [
                  {
                    label: 'Total Kerugian',
                    value: (
                      <EditText
                        edit={edit}
                        type="number"
                        label="Total Kerugian"
                        value={String(dampak.totalKerugian ?? 0)}
                        onChange={(v) => setDampak('totalKerugian', +v || 0)}
                        view={rupiahLabel(dampak.totalKerugian)}
                      />
                    ),
                  },
                  {
                    label: 'Pendapatan (Gross Profit)',
                    value: moneyField('pendapatan', 'Pendapatan (Gross Profit)', 'upahPokok', 'Upah Pokok'),
                  },
                  { label: 'Upah Pokok', value: moneyField('upahPokok', 'Upah Pokok', 'pendapatan', 'Pendapatan') },
                  {
                    label: 'Skor Dampak Finansial',
                    value: (
                      <>
                        {scorePill(levelLabel(result.fin))}{' '}
                        <MutedText>Automated from Total Kerugian and Gross Profit or Upah Pokok</MutedText>
                      </>
                    ),
                  },
                ]
              : []),
            ...(result.nonFinJenis.length
              ? [
                  ...NON_FINANCIAL_ASPECTS.map((aspek) => ({
                    label: `Skor ${aspek}`,
                    value: (
                      <EditSelect
                        edit={edit}
                        label={`Skor ${aspek}`}
                        value={dampak.aspek?.[aspek]}
                        options={['', ...scale]}
                        onChange={(v) => setDampak('aspek', { ...dampak.aspek, [aspek]: v })}
                        view={scorePill(dampak.aspek?.[aspek])}
                      />
                    ),
                  })),
                  ...result.nonFinJenis.flatMap((jenis) => {
                    const rinci = rinciOf(jenis) ?? {}
                    const setRinci = (key: string, value: string) =>
                      setDampak('rinci', { ...dampak.rinci, [jenis]: { ...rinci, [key]: value } })
                    return [
                      {
                        label: `Dampak ${jenis}`,
                        value: (
                          <EditSelect
                            edit={edit}
                            label={`Dampak ${jenis}`}
                            value={rinci.skor}
                            options={scale}
                            onChange={(v) => setRinci('skor', v)}
                            view={scorePill(rinci.skor)}
                          />
                        ),
                      },
                      {
                        label: `Uraian Dampak ${jenis}`,
                        value: (
                          <EditText
                            edit={edit}
                            label={`Uraian Dampak ${jenis}`}
                            rows={2}
                            value={rinci.uraian ?? ''}
                            onChange={(v) => setRinci('uraian', v)}
                          />
                        ),
                      },
                    ]
                  }),
                  {
                    label: 'Skor Dampak Non Finansial',
                    value: (
                      <>
                        {scorePill(levelLabel(result.nonFin))}{' '}
                        <MutedText>Automated: highest of the aspects and Dampak per jenis</MutedText>
                      </>
                    ),
                  },
                ]
              : []),
            { label: 'Skor Agregasi Dampak', value: result.impact ? result.impact.toFixed(1) : '-' },
            { label: 'Kesimpulan Dampak', value: scorePill(levelLabel(result.impact)) },
            {
              label: 'Catatan Penilaian Dampak',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Catatan Penilaian Dampak"
                  rows={3}
                  value={dampak.catatan ?? ''}
                  onChange={(v) => setDampak('catatan', v)}
                />
              ),
            },
            { label: 'Upload Dokumen Pendukung', full: true, value: attachments },
          ]}
        />
        {!jenisDampak.length && <Callout>Tick a Jenis Dampak to open its fields.</Callout>}
      </Section>
      <Section title="Analisis Kemungkinan Kejadian">
        <FieldGrid
          fields={[
            { label: 'Jumlah Populasi', value: kemungkinan.populasi ?? '-' },
            {
              label: 'Skor Kemungkinan Kejadian',
              value:
                kkpt.tipeDefisiensi === 'OD' ? (
                  <EditSelect
                    edit={edit}
                    label="Skor Kemungkinan Kejadian"
                    value={kemungkinan.skorManual == null ? undefined : String(kemungkinan.skorManual)}
                    options={SKOR_KEMUNGKINAN_OPTIONS}
                    onChange={(v) => setKemungkinan('skorManual', +v)}
                  />
                ) : (
                  <>
                    <b>{result.lk.score}</b> ({levelLabel(result.lk.score) || 'Tidak ada'}){' '}
                    <MutedText>, failed / sampled {result.lk.pct.toFixed(0)}%: 0, up to 10%, 25%, 50%, 80%, above 80%</MutedText>
                  </>
                ),
            },
            { label: 'Jumlah Sampel', value: kemungkinan.sampel ?? '-' },
            { label: 'Jumlah Sampel Bermasalah', value: kemungkinan.bermasalah ?? '-' },
            {
              label: 'Catatan Penilaian Kemungkinan Kejadian',
              full: true,
              value: (
                <EditText
                  edit={edit}
                  label="Catatan Penilaian Kemungkinan Kejadian"
                  rows={3}
                  value={kemungkinan.catatan ?? ''}
                  onChange={(v) => setKemungkinan('catatan', v)}
                />
              ),
            },
          ]}
        />
      </Section>
      <Section
        title="Analisis Akar Penyebab"
        actions={
          edit && (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<Icon name="trash" size={16} />}
                isDisabled={!(kkpt.penyebab ?? []).length}
                onPress={() => setDialog('akarRm')}
              >
                Remove
              </Button>
              <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog('akar')}>
                Add root cause
              </Button>
            </>
          )
        }
      >
        <DataTable
          label="Analisis akar penyebab"
          rowKey={(p) => p.i}
          rows={(kkpt.penyebab ?? []).map((p, i) => ({ ...p, i: String(i + 1) }))}
          empty="No root cause yet."
          columns={[
            { id: 'no', header: 'No.', cell: (p) => p.i, nowrap: true },
            { id: 'l1', header: 'Level 1', cell: (p) => p.l1 },
            { id: 'l2', header: 'Level 2', cell: (p) => temaLabel(p.l2) },
            { id: 'l3', header: 'Level 3', cell: (p) => temaLabel(p.l3) || '-' },
            { id: 'desc', header: 'Deskripsi Penyebab', cell: (p) => p.desc || '-' },
          ]}
        />
      </Section>
    </>
  )

  const recommendations = (
    <>
      <Section
        title="Rekomendasi Perbaikan"
        actions={
          isAuditor && (
            <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog('rek')}>
              Create recommendation
            </Button>
          )
        }
      >
        <LinkList
          empty="No recommendation yet."
          rows={reks.map((r) => {
            const rekPlans = d.ap.filter((a) => a.rek === r.id)
            return {
              key: r.id,
              icon: 'nv-action',
              id: r.id,
              title: r.judul,
              href: `/icofr/rpm/rek/${r.id}`,
              tone: r.remediasi === DONE_REMEDIATION ? 'ok' : undefined,
              meta: [
                r.tipe,
                r.picOwner && `PIC Client Owner ${nm.user(r.picOwner)}`,
                `${rekPlans.length} action plan${rekPlans.length === 1 ? '' : 's'}`,
              ],
              side: <StatusPill label={r.remediasi} size="sm" />,
            }
          })}
        />
      </Section>
      <Section title="Maker, Checker dan Signer Auditor">
        <DataTable
          label="Maker, Checker dan Signer Auditor"
          rowKey={(r) => r.id}
          rows={reks}
          empty="No recommendation yet."
          columns={[
            { id: 'id', header: 'Rekomendasi', nowrap: true, isRowHeader: true, cell: (r) => r.id },
            { id: 'mk', header: 'Maker Auditor', cell: (r) => makerCheckerSigner(d, r)[0] },
            { id: 'ck', header: 'Checker Auditor', cell: (r) => makerCheckerSigner(d, r)[1] },
            { id: 'sg', header: 'Signer Auditor', cell: (r) => makerCheckerSigner(d, r)[2] },
            {
              id: 'act',
              header: '',
              cell: (r) =>
                role === 'KTA' && (
                  <Button size="sm" variant="secondary" onPress={() => setDialog({ stake: r.id })}>
                    Assign
                  </Button>
                ),
            },
          ]}
        />
        {role !== 'KTA' && <MutedText>The Ketua Tim Audit assigns them (BRD 05 req 11).</MutedText>}
      </Section>
    </>
  )

  const monitoring = (
    <Section
      title="Historikal Monitoring Matriks Defisiensi dan RPM"
      actions={
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="send" size={16} />}
          isDisabled={!plans.length}
          onPress={() => setDialog('ndpr')}
        >
          Generate NDPR
        </Button>
      }
    >
      <DataTable
        label="NDPR"
        rowKey={(n) => n.id}
        rows={ndprs}
        empty="No NDPR yet."
        columns={[
          {
            id: 'id',
            header: 'NDPR ID',
            nowrap: true,
            isRowHeader: true,
            cell: (n) => (
              <Button
                size="sm"
                variant="ghost"
                onPress={() =>
                  role === 'ATA' && n.replied !== 'Ya'
                    ? setDialog({ ndtpr: n.id })
                    : toast({
                        tone: 'info',
                        message:
                          n.replied === 'Ya'
                            ? `Answered with NDTPR ${n.ndtpr ?? ''}: ${n.ndtprNote ?? '-'}`
                            : 'The Maker Auditor (ATA) records the auditee\'s answer to the NDPR. Switch role in the top bar.',
                      })
                }
              >
                {n.id}
              </Button>
            ),
          },
          { id: 'tgl', header: 'Tanggal', nowrap: true, cell: (n) => formatDate(n.tanggal) },
          { id: 'cat', header: 'Catatan Reminder', cell: (n) => n.catatan },
          { id: 'dio', header: 'Surat DiO', nowrap: true, cell: (n) => n.dio || '-' },
          {
            id: 'st',
            header: 'Respons',
            cell: (n) => (
              <StatusPill
                label={n.replied === 'Ya' ? `Replied ${n.ndtpr ?? ''}` : 'No reply yet'}
                tone={n.replied === 'Ya' ? 'green' : 'grey'}
                size="sm"
              />
            ),
          },
        ]}
      />
    </Section>
  )

  return (
    <DetailPage
      kicker={`Matriks Defisiensi dan RPM · ${kkpt.nomor}`}
      title={kkpt.name}
      statuses={[kkpt.status, kkpt.remediasi]}
      actions={
        <>
          {isAuditor && ['Approved', 'Closed'].includes(kkpt.status) && !kkpt.usulanRcl && (
            <Button variant="secondary" icon={<Icon name="send" size={18} />} onPress={() => setDialog('rcl')}>
              Usulan pemutakhiran RCL
            </Button>
          )}
          <Button variant="secondary" icon={<Icon name="file" size={18} />} onPress={() => setDialog('doc')}>
            Generate Matriks Defisiensi document
          </Button>
          {edit && <SaveDraftButton dirty={dr.dirty} onSave={save} />}
        </>
      }
    >
      <SteppedPage
        label="Matriks Defisiensi steps"
        lock={edit ? undefined : lockMessage(kkpt.status)}
        approval={<WorkflowPanel coll="kkpt" rec={kkpt} title="Matriks Defisiensi dan RPM" checks={checks} />}
        steps={[
          {
            id: 'temuan',
            label: 'Temuan',
            sub: kkpt.tipeTemuan || 'Informasi temuan',
            content: (
              <Parts label="Temuan">
                <Section title="Kertas Kerja Pengembangan Temuan" actions={<Gap ids={['X-5', 'K-15']} />}>
                  {findingBody}
                </Section>
                {confirmationSections}
              </Parts>
            ),
          },
          {
            id: 'analisis',
            label: 'Analisis',
            sub: 'Dampak dan akar penyebab',
            state: (kkpt.penyebab ?? []).length ? 'done' : undefined,
            content: edit ? analysisEdit : analysisView,
          },
          {
            id: 'rek',
            label: 'Rekomendasi',
            sub: `${reks.length} rekomendasi`,
            state: reks.length ? 'done' : undefined,
            content: recommendations,
          },
          { id: 'mon', label: 'Monitoring', sub: `${ndprs.length} NDPR`, content: monitoring },
        ]}
      />
      {dialog === 'akar' && (
        <AddRootCauseDialog
          onClose={() => setDialog(null)}
          onAdd={(cause) =>
            store.update((draft) => {
              const rec = draft.kkpt.find((k) => k.id === kkpt.id)
              if (rec) rec.penyebab = [...(rec.penyebab ?? []), cause]
            })
          }
        />
      )}
      {dialog === 'akarRm' && <RemoveRootCauseDialog kkpt={kkpt} onClose={() => setDialog(null)} />}
      {dialog === 'rek' && <RecommendationDialog kkpt={kkpt} onClose={() => setDialog(null)} />}
      {dialog === 'ndpr' && (
        <GenerateNdprDialog
          aps={plans.filter((a) => a.remediasi !== DONE_REMEDIATION)}
          kkpt={kkpt.id}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'doc' && <KkptDocumentDialog kkpt={kkpt} onClose={() => setDialog(null)} />}
      {dialog === 'rcl' && <RclDialog kkpt={kkpt} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && 'stake' in dialog && (
        <StakeholderDialog kkpt={kkpt} rekId={dialog.stake} onClose={() => setDialog(null)} />
      )}
      {dialog && typeof dialog === 'object' && 'ndtpr' in dialog && (
        <NdprDialog id={dialog.ndtpr} onClose={() => setDialog(null)} />
      )}
    </DetailPage>
  )
}
