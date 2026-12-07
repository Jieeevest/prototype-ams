import { useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Gap } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { DetailPage, DocLink, MultiLine, MutedText, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { FlowSteps } from '../../../components/ui/Doc'
import { SaveDraftButton } from '../../../components/ui/Editable'
import { Icon } from '../../../components/ui/Icon'
import { ChipList, InfoGroup, InfoTile, InfoTiles, breakSlashes } from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { formatDate, nowStamp } from '../../../lib/format'
import { collection, currentRole } from '../../../lib/store'
import { canSubmit, listWorkflow, missingFields, pushHistory, type WfRecord } from '../../../lib/workflow'
import { store, useData } from '../data'
import type { Lha, Mapa } from '../data/types'
import { exitOfMapa } from '../exitMeeting'
import { names } from '../lookups'
import { mapaOfProject, projectOfMapa, useProjectFilter } from '../project'
import { LhaPreview } from './lha/Preview'
import {
  AttachmentTable,
  DanantaraList,
  DeficiencyTable,
  FindingGroups,
  RatingSection,
  RemediationTable,
  SegmentSummary,
  SubHeading,
  ToDTable,
  YearEndColumns,
} from './lha/Sections'
import { SendDialog } from './lha/SendDialog'
import { draftSections, getPath, levelCounts, lhaTitle, newLha, setPath } from './lha/model'

type LhaWf = Lha & WfRecord

const STEP_FIELDS: Array<[string, string]> = [
  ['sections.ruangLingkup', 'Ruang Lingkup Pengujian'],
  ['sections.pendekatan', 'Pendekatan dan Tahapan Pengujian'],
  ['sections.ringkasan', 'Ringkasan Eksekutif'],
]

const INTERIM_STEPS = [
  ['rl', 'Ruang Lingkup'],
  ['pd', 'Pendekatan'],
  ['re', 'Ringkasan Eksekutif'],
  ['tod', 'Rancangan Tidak Efektif'],
  ['toe', 'Operasi Tidak Efektif'],
  ['exit', 'Exit Meeting'],
  ['prev', 'Pratinjau'],
]

const YEAR_END_STEPS = [
  ['rl', 'Ruang Lingkup'],
  ['pd', 'Pendekatan'],
  ['re', 'Ringkasan Eksekutif'],
  ['tod', 'Rancangan Tidak Efektif'],
  ['toe', 'Operasi Tidak Efektif'],
  ['td', 'Tingkat Defisiensi'],
  ['ra', 'Rating Audit'],
  ['sha', 'Surat Hasil Audit'],
  ['asm', 'Asumsi dan Limitasi'],
  ['rem', 'Hasil Remediasi'],
  ['kh', 'Kendala dan Langkah Selanjutnya'],
  ['lamp', 'Daftar Lampiran'],
  ['dan', 'Daftar SD/MW Danantara'],
  ['exit', 'Exit Meeting'],
  ['prev', 'Pratinjau'],
]

const DCP_STEPS = [
  ['rl', 'Ruang Lingkup'],
  ['pd', 'Pendekatan'],
  ['re', 'Ringkasan Eksekutif'],
  ['dcp', 'Rincian DCP Tidak Efektif'],
  ['sha', 'Surat Hasil Audit DCP'],
  ['exit', 'Exit Meeting'],
  ['prev', 'Pratinjau'],
]

const stepsFor = (tipe: string) => (tipe === 'DCP' ? DCP_STEPS : tipe === 'Year-End' ? YEAR_END_STEPS : INTERIM_STEPS)

const FIELD_GRID = 'grid grid-cols-[repeat(auto-fit,_minmax(240px,_1fr))] gap-[12px_20px]'
const READ_FIELD = 'flex flex-col gap-1 font-sans text-14 leading-[20px] text-ink'
const READ_LABEL = 'text-14 leading-[20px] font-medium text-gray-700'

export function LhaList() {
  const d = useData()
  const nm = names(d)
  const { project, inProject } = useProjectFilter()
  const [params, setParams] = useSearchParams()
  const initial = params.get('mapa') ? { mapa: params.get('mapa') ?? undefined, tipe: params.get('tipe') ?? undefined } : undefined
  return (
    <ListPage
      kicker={`2 · Fieldwork · ${project?.name ?? 'Semua project'}`}
      title="Audit Reports (LHA)"
      sub={
        <>
          Non-DCP Interim and Year-End LHA, and the DCP LHA, following BRD 08 and 09. Generate from the MAPA page or here.{' '}
          <Gap ids={['L-1', 'D-1']} />
        </>
      }
      actions={<CreateLha key={initial?.mapa ?? 'none'} initial={initial} onDone={() => initial && setParams({})} />}
    >
      <ListView
        id="lha"
        rows={d.lha.filter(inProject)}
        fields={[
          { k: 'nomor', label: 'Nomor LHA', get: (l) => l.nomor },
          { k: 'mapa', label: 'MAPA', type: 'enum', get: (l) => l.mapa, fmt: (v) => nm.mapaNo(String(v)) },
          { k: 'tipe', label: 'Tipe Laporan', type: 'enum', get: (l) => l.tipe, fmt: (v) => lhaTitle(String(v)) },
          {
            k: 'tahap',
            label: 'Tahap',
            type: 'enum',
            get: (l) => l.tahap,
            tone: (v) => (v === 'Final' ? 'blue' : 'grey'),
          },
          { k: 'status', label: 'Status', type: 'enum', get: (l) => l.status },
          { k: 'dio', label: 'Terkirim ke DiO', type: 'enum', get: (l) => (l.dio ? 'Ya' : 'Tidak') },
          { k: 'surat', label: 'Nomor Surat DiO', get: (l) => l.dio },
          { k: 'exit', label: 'Exit meeting', type: 'date', get: (l) => exitOfMapa(d, l.mapa)?.tanggal },
        ]}
        noun={['report', 'reports']}
        pins={['mapa']}
        text={(l) => d.mapa.find((m) => m.id === l.mapa)?.name ?? ''}
        href={(l) => `/icofr/lha/${l.id}`}
        {...listWorkflow(d, 'lha')}
        card={(l) => {
          const mapa = d.mapa.find((m) => m.id === l.mapa)
          return {
            code: l.nomor,
            title: lhaTitle(l.tipe),
            sub: mapa?.name ?? l.mapa,
            icon: 'nv-report',
            status: ['tahap', 'status'],
            facts: [
              ['MAPA', mapa?.nomor ?? l.mapa],
              ['Exit meeting', formatDate(exitOfMapa(d, l.mapa)?.tanggal)],
              ['Surat DiO', l.dio ?? <span style={{ fontWeight: 400 }}>Not sent yet</span>],
            ],
          }
        }}
      />
    </ListPage>
  )
}

function GenerateDialog({ onClose, initial }: { onClose: () => void; initial?: { mapa?: string; tipe?: string } }) {
  const d = useData()
  const navigate = useNavigate()
  const { project } = useProjectFilter()
  const [mapaId, setMapaId] = useState(initial?.mapa ?? mapaOfProject(d, project?.id)?.id ?? '')
  const tipe = projectOfMapa(d, mapaId)?.kind ?? 'Interim'
  const generate = (close: () => void) => {
    const mapa = d.mapa.find((m) => m.id === mapaId)
    if (!mapa) return toast({ tone: 'err', message: 'MAPA is required.' })
    const code = ({ Interim: 'INT', 'Year-End': 'YE', DCP: 'DCP' } as Record<string, string>)[tipe]
    const id = `LHA-${mapaId.replace('MAPA-', '')}-${code}`
    if (d.lha.some((l) => l.id === id)) return toast({ tone: 'err', message: `An LHA ${tipe} already exists for this MAPA.` })
    store.update((data) => {
      const lha = newLha(data, mapa, tipe, id, code)
      lha.history = [
        {
          at: nowStamp(),
          role: currentRole(data),
          user: data.users.find((u) => u.role === currentRole(data))?.name ?? currentRole(data),
          action: 'Generate draft LHA',
          note: `Dari ${mapa.nomor}`,
        },
      ]
      data.lha.push(lha)
    })
    toast({ tone: 'ok', message: 'Draft LHA generated from the MAPA, PAT and PTD. Review the prefilled sections.' })
    close()
    navigate(`/icofr/lha/${id}`)
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Generate LHA"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button isDisabled={!mapaId} onPress={() => generate(close)}>
            Generate
          </Button>
        </>
      )}
    >
      <Select
        label="MAPA"
        isRequired
        size="md"
        items={d.mapa.map((m) => ({ id: m.id, label: `${m.nomor} · ${m.name}` }))}
        value={mapaId || null}
        onChange={(v) => setMapaId(String(v ?? ''))}
      />
      <Select
        label="Tipe Laporan"
        size="md"
        items={[
          { id: 'Interim', label: 'LHA Non-DCP Interim' },
          { id: 'Year-End', label: 'LHA Non-DCP Year End' },
          { id: 'DCP', label: 'LHA DCP' },
        ]}
        value={tipe}
        isDisabled
        description="Mengikuti jenis project dari MAPA."
      />
      <MutedText>
        Ruang lingkup, pendekatan, Surat Hasil Audit and the distribution are prefilled from the MAPA, PAT and PTD; every field stays editable.
      </MutedText>
    </Dialog>
  )
}

function CreateLha({ initial, onDone }: { initial?: { mapa?: string; tipe?: string }; onDone?: () => void }) {
  const d = useData()
  const allowed = ['ATA', 'KTA'].includes(currentRole(d))
  const [open, setOpen] = useState(!!initial && allowed)
  return (
    <>
      <Button
        icon={<Icon name="plus" size={20} />}
        onPress={() =>
          allowed ? setOpen(true) : toast({ tone: 'err', message: 'ATA or KTA writes the LHA. Switch role in the top bar.' })
        }
      >
        Create LHA
      </Button>
      {open && (
        <GenerateDialog
          initial={initial}
          onClose={() => {
            setOpen(false)
            onDone?.()
          }}
        />
      )}
    </>
  )
}

export function LhaDetail() {
  const { id } = useParams()
  const d = useData()
  const lha = collection<LhaWf>(d, 'lha').find((x) => x.id === id)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [step, setStep] = useState('info')
  const [dialog, setDialog] = useState<'send' | null>(null)
  const [seenId, setSeenId] = useState(id)
  if (seenId !== id) {
    setSeenId(id)
    setEdits({})
  }
  if (!lha) return <NotFound what="LHA" back="/icofr/lha" />
  const mapa = d.mapa.find((m) => m.id === lha.mapa)
  const edit = canSubmit(d, 'lha', lha)
  const sections = stepsFor(lha.tipe)
  const current = step === 'info' || sections.some(([k]) => k === step) ? step : 'info'
  const view = lha
  const valueOf = (path: string) => (path in edits ? edits[path] : String(getPath(view, path) ?? ''))
  const setValue = (path: string, value: string) => setEdits((prev) => ({ ...prev, [path]: value }))
  const dirty = Object.keys(edits).length > 0

  const textArea = (path: string, label: string, rows = 5, editable = edit): ReactNode =>
    editable ? (
      <TextField key={path} label={label} rows={rows} value={valueOf(path)} onChange={(v) => setValue(path, v)} />
    ) : (
      <div key={path} className={READ_FIELD}>
        <span className={READ_LABEL}>{label}</span>
        <MultiLine>{valueOf(path)}</MultiLine>
      </div>
    )
  const textInput = (path: string, label: string, type = 'text', editable = edit): ReactNode =>
    editable ? (
      <TextField key={path} label={label} size="md" type={type} value={valueOf(path)} onChange={(v) => setValue(path, v)} />
    ) : (
      <div key={path} className={READ_FIELD}>
        <span className={READ_LABEL}>{label}</span>
        <span>{type === 'date' ? formatDate(valueOf(path)) : valueOf(path) || '-'}</span>
      </div>
    )

  const saveDraft = () => {
    store.update((data) => {
      const rec = data.lha.find((x) => x.id === lha.id)
      if (rec) {
        for (const [path, value] of Object.entries(edits)) setPath(rec, path, value)
        pushHistory(data, rec, 'Save as Draft', Object.keys(edits).join(', '))
      }
    })
    setEdits({})
    toast({ tone: 'ok', title: 'Saved', message: 'LHA draft saved.' })
  }
  const generateFinal = () => {
    store.update((data) => {
      const rec = data.lha.find((x) => x.id === lha.id)
      if (rec) {
        rec.tahap = 'Final'
        rec.status = 'New'
        rec.step = -1
        pushHistory(data, rec, 'Generate LHA Final')
      }
    })
    toast({ tone: 'ok', message: 'LHA Final created. Submit it for approval.' })
  }
  const renderSection = (key: string): ReactNode => {
    if (key === 'rl') return textArea('sections.ruangLingkup', 'Ruang Lingkup Pengujian')
    if (key === 'pd') return textArea('sections.pendekatan', 'Pendekatan dan Tahapan Pengujian Pengendalian')
    if (key === 're')
      return (
        <>
          <SegmentSummary d={d} l={lha} />
          {textArea('sections.ringkasan', 'Ringkasan Eksekutif (narasi)', 6)}
        </>
      )
    if (key === 'tod')
      return (
        <>
          <FindingGroups d={d} l={lha} tipe="OD" />
          <SubHeading>KKE ToD tidak efektif</SubHeading>
          <ToDTable d={d} l={lha} />
        </>
      )
    if (key === 'toe') return <FindingGroups d={d} l={lha} tipe="OE" />
    if (key === 'td')
      return (
        <>
          <DeficiencyTable d={d} l={lha} />
          <SubHeading>Kolom khusus Year-End (dari PTD)</SubHeading>
          <YearEndColumns d={d} l={lha} />
        </>
      )
    if (key === 'ra') return <RatingSection d={d} l={lha} edit={edit} />
    if (key === 'asm') return textArea('sections.asumsi', 'Asumsi dan Limitasi')
    if (key === 'rem')
      return (
        <>
          <RemediationTable d={d} l={lha} />
          {textArea('sections.hasilRemediasi', 'Hasil Remediasi (narasi)', 4)}
        </>
      )
    if (key === 'kh') return textArea('sections.kendala', 'Kendala, Hambatan dan Langkah Selanjutnya')
    if (key === 'lamp') return <AttachmentTable d={d} l={lha} />
    if (key === 'dan') return <DanantaraList d={d} l={lha} />
    if (key === 'dcp')
      return (
        <>
          {textArea('sections.rincianDcp', 'Rincian Hasil Pengujian DCP Yang Tidak Efektif (narasi)')}
          <FindingGroups d={d} l={lha} />
        </>
      )
    if (key === 'sha') {
      const counts = levelCounts(d, lha.mapa)
      return (
        <>
          <div className={FIELD_GRID}>
            {textInput('sha.dituju', 'Pihak yang dituju')}
            {textInput('sha.periode', 'Periode')}
            <div className={READ_FIELD}>
              <span className={READ_LABEL}>Tanggal Exit Meeting</span>
              <span>{formatDate(exitOfMapa(d, lha.mapa)?.tanggal)}</span>
            </div>
          </div>
          {textArea('sha.tujuan', 'Tujuan', 3)}
          <SubHeading>Jumlah temuan per tingkat defisiensi</SubHeading>
          {lha.tipe === 'DCP' ? (
            <Callout>Tidak berlaku: SOP Modul 4 memberi tingkat CD / SD / MW hanya untuk temuan ICoFR Non-DCP.</Callout>
          ) : (
            <>
              <FlowSteps
                arrows={false}
                steps={[
                  { label: 'Defisiensi Kontrol (CD)', value: counts.CD },
                  { label: 'Defisiensi Signifikan (SD)', value: counts.SD },
                  { label: 'Kelemahan Material (MW)', value: counts.MW, tone: counts.MW ? 'bad' : undefined },
                ]}
              />
              <MutedText>Dihitung otomatis dari kesimpulan PTD atas MAPA ini.</MutedText>
            </>
          )}
        </>
      )
    }
    if (key === 'exit') {
      const exit = exitOfMapa(d, lha.mapa)
      return exit ? (
        <>
          <div className={FIELD_GRID}>
            <div className={READ_FIELD}>
              <span className={READ_LABEL}>Exit meeting</span>
              <span>
                <DocLink href={`/icofr/exit-meeting/${exit.id}`}>{exit.nomor}</DocLink> <StatusPill label={exit.status} size="sm" />
              </span>
            </div>
            <div className={READ_FIELD}>
              <span className={READ_LABEL}>Tanggal</span>
              <span>{formatDate(exit.tanggal)}</span>
            </div>
            <div className={READ_FIELD}>
              <span className={READ_LABEL}>Daftar hadir</span>
              <span>{exit.attendees.length} hadir</span>
            </div>
          </div>
          <div className={READ_FIELD}>
            <span className={READ_LABEL}>Notulensi</span>
            <MultiLine>{exit.notulensi || '-'}</MultiLine>
          </div>
          <Callout>The exit meeting is recorded in its own module. MAPA harus berstatus Closed sebelum LHA Final diterbitkan.</Callout>
        </>
      ) : (
        <Callout>
          No exit meeting for this project yet. Schedule it in <DocLink href="/icofr/exit-meeting">Exit Meeting</DocLink>.
        </Callout>
      )
    }
    return <LhaPreview l={{ ...lha, ...draftSections(lha, edits) }} />
  }

  return (
    <DetailPage
      kicker={`LHA · ${lha.nomor}`}
      title={`${lha.tipe === 'DCP' ? 'LHA DCP' : `LHA ${lha.tipe}`} · ${mapa?.name ?? ''}`}
      statuses={[lha.status, lha.tahap ?? '', ...(lha.dio ? ['Terkirim ke DiO'] : [])].filter(Boolean)}
      actions={
        <>
          {lha.tahap === 'Draft' && lha.status === 'Approved' && (
            <Button variant="secondary" icon={<Icon name="file" size={18} />} onPress={generateFinal}>
              Generate LHA Final
            </Button>
          )}
          {edit && <SaveDraftButton dirty={dirty} onSave={saveDraft} />}
          <Button
            icon={<Icon name="send" size={18} />}
            isDisabled={lha.status !== 'Approved' || !!lha.dio}
            onPress={() => setDialog('send')}
          >
            Send to DiO
          </Button>
        </>
      }
    >
      <SteppedPage
        label="LHA sections"
        lock={edit ? undefined : 'Penyuntingan hanya saat status New atau Rejected oleh ATA / KTA.'}
        approval={
          <WorkflowPanel
            coll="lha"
            rec={lha}
            title={`LHA ${lha.tahap ?? ''}`}
            checks={() => ({ errors: missingFields(lha, STEP_FIELDS) })}
          />
        }
        selectedStep={current}
        onStepChange={(s) => setStep(String(s))}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: lhaTitle(lha.tipe),
            content: <InfoStep lha={lha} mapa={mapa} />,
          },
          ...sections.map(([key, label]) => ({
            id: key,
            label,
            content: (
              <Section title={label}>
                <div className="flex flex-col gap-3 pt-4">{renderSection(key)}</div>
              </Section>
            ),
          })),
        ]}
      />
      {dialog === 'send' && <SendDialog l={lha} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}

function InfoStep({ lha, mapa }: { lha: Lha; mapa?: Mapa }) {
  return (
    <>
      <Section
        title="Informasi Laporan"
        actions={
          lha.tipe === 'DCP' ? (
            <Gap
              ids="WP-15"
              note="The LHA DCP carries no rating, as SOP Modul 4 says. A DCP rating workpaper exists: BRI to decide whether the LHA DCP gets one."
            />
          ) : undefined
        }
      >
        <div className="flex flex-col gap-4 font-sans">
          <InfoTiles>
            <InfoTile
              icon="nv-report"
              label="Nomor LHA"
              value={<span className="font-sans tabular-nums">{breakSlashes(lha.nomor)}</span>}
              sub={`Tahap ${lha.tahap ?? '-'}`}
            />
            <InfoTile
              icon="nv-memo"
              label="MAPA"
              value={mapa ? <DocLink href={`/icofr/mapa/${mapa.id}`}>{breakSlashes(mapa.nomor)}</DocLink> : '-'}
              sub={mapa?.name}
            />
            <InfoTile icon="file" label="Tipe laporan" value={lhaTitle(lha.tipe)} />
            <InfoTile
              icon="send"
              label="Surat DiO"
              value={lha.dio || 'Not sent yet'}
              sub={lha.dio ? 'Sent to DiO' : 'Sent after LHA Final'}
            />
          </InfoTiles>
          <InfoGroup label="Penerima">
            <ChipList icon="users" items={lha.penerima ?? []} />
          </InfoGroup>
        </div>
      </Section>
      <Callout>
        Draft disetujui KTA; LHA Final melewati KTA, MA, KAI, dan Kepala SKAI sebelum dikirim ke DiO.
        {lha.tipe === 'Interim' &&
          ' LHA Interim memuat bagian i sampai v; tingkat defisiensi, rating dan Surat Hasil Audit hanya pada LHA Year-End (SOP Modul 4).'}
      </Callout>
    </>
  )
}
