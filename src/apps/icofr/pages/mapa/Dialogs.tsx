import { useState, type ReactNode } from 'react'
import { FileTrigger } from 'react-aria-components'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { DataTable, type TableColumn } from '../../../../components/ui/DataTable'
import { DocSheet, DocumentStep } from '../../../../components/ui/Doc'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Prose } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { FormGrid, LockedValue } from '../../../../components/ui/FormSection'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { formatDate, nowStamp, rupiah } from '../../../../lib/format'
import { currentRole, currentUser, roleOf } from '../../../../lib/store'
import { UPLOAD_RULES, missingFields, pushHistory, transition, uploadError } from '../../../../lib/workflow'
import { store, useData, type Data } from '../../data'
import type { Control, JenisPengendalian, LingkupMapa, Mapa, MapaControl, Removal, User } from '../../data/types'
import { kesiapan } from '../../kesiapan'
import { ITGC_SEGMEN, controlLineage, ktaNames, ktasOf, names } from '../../lookups'
import { currentRcm, diffRcm, proposeRcm, recordsOf, stageRcm } from '../../rcm'
import { RcmCurrent, RcmDiffCounts, RcmDiffTable } from './Rcm'
import { projectOfMapa } from '../../project'
import { auSubCycleIds } from '../pat/shared'
import { AREA_OPTIONS, ChoiceChecks, ChoiceSelect, ListSearch, StepDialog, Tracked, masterOf, matches, nextId, pullControls, reject, sampleSize, startAddendum, updateMapa, type Choice, type MapaDialogReq } from './common'
import { AdendumTable } from './Info'

type DialogProps = { m: Mapa; onClose: () => void }
type StepProps = DialogProps & { onBack: () => void }
type ScopeKind = 'SC' | 'BP'
type ScopeRow = { id: string; name: string; desc?: string }

const JENIS_OPTIONS: Choice[] = [
  ['PLC', 'PLC: kontrol manual dan ITDM'],
  ['ITAC', 'ITAC: kontrol otomatis aplikasi'],
  ['ITGC', 'ITGC: pengendalian umum TI'],
]

const SCOPE_KINDS: Array<[ScopeKind, string]> = [
  ['SC', 'Jenis Pengendalian dan Segmen'],
  ['BP', 'Sub-proses dari proses yang sudah ada'],
]

const ADDENDUM_ITEMS = ['Jadwal', 'Anggaran', 'Jumlah Auditor', 'Ruang Lingkup', 'Lainnya']

const REMOVAL_KIND = 'Penghapusan Ruang Lingkup MAPA'

const DOC_REQUIRED: Array<[string, string]> = [
  ['name', 'Nama project'],
  ['start', 'Periode Audit'],
  ['latar', 'Latar Belakang Penugasan Audit'],
  ['tujuan', 'Tujuan Audit'],
  ['sumber', 'Sumber Informasi Audit'],
  ['controls', 'Ruang Lingkup Penugasan Audit'],
]

const inReviewRemoval = (removals: Removal[], target: string, scId?: string) =>
  removals.find((r) => r.status === 'In Review' && (r.target === target || (!!scId && r.targetType === 'SC' && r.target === scId)))

const inScopeControlIds = (controls: Array<{ ctl: string; scope: string; bp?: string }>, bps: string[]) =>
  controls.filter((c) => c.scope === 'In Scope' && !!c.bp && bps.includes(c.bp)).map((c) => c.ctl)

const appsForScope = (scope: string | undefined, own: string[], itacApps: string[]) =>
  [...new Set(scope === 'ITGC' && itacApps.length ? itacApps : own)]

const addendumType = (items: string[]) =>
  items.some((i) => i === 'Jadwal' || i === 'Anggaran' || i === 'Jumlah Auditor') ? 'Parameter' : 'Ruang Lingkup'

const auditorUsers = (d: Data) => d.users.filter((u) => u.role === 'ATA' || u.role === 'ATA2' || u.role === 'KONS')

function groupBy<T>(list: T[], keyOf: (item: T) => string) {
  const groups = new Map<string, T[]>()
  list.forEach((item) => {
    const key = keyOf(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  })
  return [...groups.entries()]
}

function removalTarget(d: Data, m: Mapa, picked: string) {
  const type = picked.split(':')[0]
  const id = picked.slice(3)
  const bps = type === 'BP' ? [id] : d.businessProcesses.filter((b) => b.sc === id).map((b) => b.id)
  const ctls = d.controls.filter((c) => bps.includes(c.bp)).map((c) => c.id)
  return {
    tt: type,
    tid: id,
    active: d.kke.filter(
      (k) => ctls.includes(k.ctl) && k.status !== 'Canceled' && d.kkpa.some((p) => p.id === k.kkpa && p.mapa === m.id),
    ),
  }
}

const activeKke = (d: Data, m: Mapa, ctlId: string) =>
  d.kke.filter(
    (k) => k.ctl === ctlId && k.status !== 'Canceled' && d.kkpa.some((p) => p.id === k.kkpa && p.mapa === m.id),
  )

function controlOwners(d: Data) {
  const divisions = (d.divisi ?? []).map((x) => x.name)
  return [...new Set([...masterOf(d).controls().map((c) => c.owner ?? '').filter((o) => o && o !== '-'), ...divisions])].sort()
}

const bold = (text: ReactNode) => <b>{text}</b>

function Group({ title, description, children }: { title: ReactNode; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 min-w-0 font-sans pt-4 border-t border-t-line first:pt-0 first:border-t-0">
      <header className="flex flex-col gap-0.5">
        <h3 className="m-0 text-14 leading-[20px] font-semibold text-ink">{title}</h3>
        {description && <p className="m-0 text-12 leading-[18px] text-gray-700">{description}</p>}
      </header>
      {children}
    </section>
  )
}

function Summary({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 py-2 px-3 rounded-lg bg-gray-50 shadow-[inset_0_0_0_1px_var(--color-line)] font-sans text-13 leading-[18px] text-ink"
    >
      <Icon name="check" size={16} />
      <span className="flex-1 min-w-0">{children}</span>
    </div>
  )
}

const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`

function PickList<T>({
  label,
  rows,
  idOf,
  columns,
  value,
  onChange,
  empty = 'Nothing to pick.',
}: {
  label: string
  rows: T[]
  idOf: (row: T) => string
  columns: Array<TableColumn<T>>
  value: string[]
  onChange: (value: string[]) => void
  empty?: string
}) {
  const ids = rows.map(idOf)
  const picked = ids.filter((id) => value.includes(id)).length
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      {rows.length > 1 && (
        <span className="flex flex-wrap items-center gap-3">
          <Checkbox
            isSelected={picked === rows.length}
            isIndeterminate={picked > 0 && picked < rows.length}
            onChange={(on) => onChange(on ? [...new Set([...value, ...ids])] : value.filter((id) => !ids.includes(id)))}
          >
            Select all
          </Checkbox>
          <span className="font-sans text-12 leading-[18px] text-gray-700">
            <b className="font-semibold text-ink">{picked}</b> dari {rows.length} dipilih
          </span>
        </span>
      )}
      <DataTable
      framed
      label={label}
      rows={rows}
      rowKey={idOf}
      empty={empty}
      columns={[
        {
          id: 'pick',
          header: 'Pilih',
          isRowHeader: false,
          cell: (row) => {
            const id = idOf(row)
            return (
              <Checkbox
                aria-label={`Pilih ${id}`}
                isSelected={value.includes(id)}
                onChange={(on) => onChange(on ? [...value, id] : value.filter((x) => x !== id))}
              />
            )
          },
        },
        ...(columns.some((c) => c.isRowHeader) ? columns : columns.map((c, i) => (i === 0 ? { ...c, isRowHeader: true } : c))),
      ]}
      />
    </div>
  )
}

function GroupedPickList<T>({
  list,
  keyOf,
  titleOf,
  searchOf,
  ...rest
}: {
  list: T[]
  keyOf: (row: T) => string
  titleOf: (key: string) => string
  label: string
  idOf: (row: T) => string
  columns: Array<TableColumn<T>>
  value: string[]
  onChange: (value: string[]) => void
  searchOf?: (row: T) => Array<string | undefined>
}) {
  const [q, setQ] = useState('')
  const shown = searchOf ? list.filter((r) => matches(q, ...searchOf(r))) : list
  const shownIds = shown.map(rest.idOf)
  const pickedShown = shownIds.filter((id) => rest.value.includes(id)).length
  return (
    <>
      {searchOf && list.length > 0 && (
        <div className="sticky -top-1 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 py-2 bg-white">
          <ListSearch label={`Search ${rest.label}`} placeholder="Search code or description" value={q} onChange={setQ} />
          <Checkbox
            isSelected={shown.length > 0 && pickedShown === shown.length}
            isIndeterminate={pickedShown > 0 && pickedShown < shown.length}
            isDisabled={!shown.length}
            onChange={(on) =>
              rest.onChange(on ? [...new Set([...rest.value, ...shownIds])] : rest.value.filter((id) => !shownIds.includes(id)))
            }
          >
            {q.trim() ? `Select ${shown.length} found` : `Select all ${list.length}`}
          </Checkbox>
          <span className="font-sans text-12 leading-[18px] text-gray-700">
            <b className="font-semibold text-ink">{rest.value.length}</b> dari {list.length} dipilih
          </span>
        </div>
      )}
      {searchOf && list.length > 0 && !shown.length && <p className="m-0 text-14 text-gray-700">No control matches "{q.trim()}".</p>}
      {groupBy(shown, keyOf).map(([key, rows]) => (
        <Group key={key} title={titleOf(key)}>
          <PickList {...rest} rows={rows} />
        </Group>
      ))}
    </>
  )
}

function UploadField({ label, value, onChange }: { label: string; value: string; onChange: (name: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5 font-sans">
      <span className="text-14 leading-[20px] font-medium text-ink">{label}</span>
      <span className="flex items-center gap-3 py-3 px-4 rounded-lg border border-dashed border-line-strong bg-gray-50">
        <FileTrigger
          onSelect={(files) => {
            const file = files?.[0]
            if (!file) return
            const error = uploadError(file.name, Math.round(file.size / 1e5) / 10)
            if (error) {
              toast({ tone: 'err', title: 'File refused', message: error })
              return onChange('')
            }
            onChange(file.name)
          }}
        >
          <Button variant="secondary" size="sm" icon={<Icon name="upload" size={16} />}>
            Choose file
          </Button>
        </FileTrigger>
        <span className="m-0 min-w-0 wrap-anywhere text-12 leading-[18px] text-gray-700">
          {value || `No file chosen (${UPLOAD_RULES.types.join(', ')}, up to ${UPLOAD_RULES.maxMb} MB)`}
        </span>
      </span>
    </div>
  )
}

export function MapaDialogs({ m, dlg, onClose }: { m: Mapa; dlg: MapaDialogReq; onClose: () => void }) {
  const props = { m, onClose }
  switch (dlg.k) {
    case 'teamAdd':
      return <TeamAddDialog {...props} />
    case 'scopeAdd':
      return <ScopeAddDialog {...props} />
    case 'scopeRm':
      return <ScopeRemoveDialog {...props} />
    case 'ctlAdd':
      return <ControlAddDialog {...props} />
    case 'ctlRm':
      return <ControlRemoveDialog {...props} ids={dlg.ids} />
    case 'ctlAssign':
      return <AssignAuditorDialog {...props} ids={dlg.ids} />
    case 'ctlEdit':
      return <ControlEditDialog {...props} i={dlg.i} />
    case 'addCtl':
      return <AdditionalControlDialog {...props} />
    case 'budget':
      return <BudgetDialog {...props} kind={dlg.kind} />
    case 'adendum':
      return <AdendumDialog {...props} />
  }
}

const DocHeading = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-2 mx-0 mb-0 text-14 font-semibold">{children}</h3>
)

export function MapaDocument({ m }: { m: Mapa }) {
  const d = useData()
  const n = names(d)
  const md = masterOf(d)
  const pat = d.pat.find((p) => p.id === m.pat)
  const missing = missingFields(m, DOC_REQUIRED)
  const risk = (id?: string) => (d.risks ?? []).find((r) => r.id === id)
  const kkpas = d.kkpa.filter((k) => k.mapa === m.id)
  const budget = m.budget ?? { rencana: [], realisasi: [] }
  const appVersions = m.appVersions as Record<string, string> | undefined
  const print = () => {
    toast({ tone: 'ok', message: `Dokumen ${m.nomor} versi ${m.version} sent to print (save as PDF).` })
    window.print()
  }
  return (
    <DocumentStep label="Dokumen MAPA" intro="Preview of the MAPA document as it will be printed, from the data in the previous steps." missing={missing} onPrint={print}>
      <DocSheet title="MEMORANDUM ANALISIS PERENCANAAN AUDIT" sub={`${m.nomor}, ${m.kind}, Versi ${m.version}`}>
        <DocHeading>a. Nama Project dan b. Periode Audit</DocHeading>
        <FieldGrid
          fields={[
            { label: 'Nama Project', value: m.name },
            { label: pat ? 'PAT' : 'Dasar penugasan', value: pat ? pat.nomor : `Non-PAT (${projectOfMapa(d, m.id)?.dasar?.nomor ?? '-'})` },
            { label: 'Periode Audit', value: `${formatDate(m.start)} s.d. ${formatDate(m.end)}` },
            { label: 'Tipe Pengujian', value: m.tipePengujian ?? '-' },
          ]}
        />
        <DocHeading>c. Latar Belakang Penugasan Audit</DocHeading>
        <Prose>{m.latar || '-'}</Prose>
        <DocHeading>d. Tujuan Audit</DocHeading>
        <Prose>{m.tujuan || '-'}</Prose>
        <DocHeading>e. Sumber Informasi Audit</DocHeading>
        <Prose>{m.sumber || '-'}</Prose>
        <DocHeading>f. Ruang Lingkup Penugasan Audit</DocHeading>
        <DataTable
          label="Ruang Lingkup Penugasan Audit"
          rows={m.controls}
          rowKey={(c) => c.ctl}
          empty="No control yet."
          columns={[
            { id: 'smp', header: 'Sub Major Process', cell: (c) => controlLineage(d, c.ctl).sc?.name ?? '-' },
            {
              id: 'ctl',
              header: 'Kontrol',
              isRowHeader: true,
              cell: (c) => (
                <>
                  {Tracked(c.ctl)} {md.ctl(c.ctl)?.name ?? ''}
                </>
              ),
            },
            { id: 'own', header: 'Control Owner', cell: (c) => md.ctl(c.ctl)?.owner ?? '-' },
            {
              id: 'app',
              header: 'Nama Aplikasi (Versi)',
              cell: (c) =>
                (c.apps ?? md.bp(md.ctl(c.ctl)?.bp ?? '')?.apps ?? [])
                  .map((a) => `${md.app(a)}${appVersions?.[a] ? ` (${appVersions[a]})` : ''}`)
                  .join(', ') || '-',
            },
            { id: 'met', header: 'Metode Pengujian', cell: (c) => c.metode ?? '-' },
            { id: 'risk', header: 'Risiko', cell: (c) => risk(md.ctl(c.ctl)?.risk)?.desc ?? '-' },
            {
              id: 'rel',
              header: 'Reliance Audit',
              cell: (c) => <StatusPill label={kesiapan(d, m.id, c.ctl).status === 'Siap TOE' ? 'Ya' : 'Tidak'} tone="blue" size="sm" />,
            },
            { id: 'sc', header: 'Inscope / Outscope', cell: (c) => c.scope ?? '-' },
            { id: 'just', header: 'Justifikasi', cell: (c) => c.justifikasi || '-' },
          ]}
        />
        <p className="m-0 text-12 leading-[18px] text-gray-700">
          Periode ruang lingkup audit {formatDate(m.start)} s.d. {formatDate(m.end)}. Reliance Audit is Ya where the control is ready for ToE, relying on Lini 2's work.
        </p>
        <DocHeading>g. Daftar Penugasan Audit</DocHeading>
        <DataTable
          label="Daftar Penugasan Audit"
          rows={kkpas}
          rowKey={(k) => k.id}
          empty="No KKPA yet: the assignments are made once the MAPA is Approved."
          columns={[
            { id: 'no', header: 'Nomor KKPA', isRowHeader: true, cell: (k) => Tracked(k.nomor) },
            { id: 'nm', header: 'Nama KKPA', cell: (k) => k.name },
            { id: 'ata', header: 'Auditor', cell: (k) => n.user(k.ata) },
            { id: 'ctl', header: 'Kontrol', cell: (k) => k.controls.join(', ') },
          ]}
        />
        <DocHeading>h. Susunan Tim Audit</DocHeading>
        <FieldGrid
          fields={[
            { label: 'Manajer Audit', value: n.user(m.ma) },
            { label: 'Ketua Tim Audit', value: ktaNames(d, m) },
            {
              label: 'Anggota Tim Audit',
              full: true,
              value: (m.team ?? []).map((t) => `${n.user(t)}${m.teamUnit?.[t] ? ` (${m.teamUnit[t]})` : ''}`).join(', ') || '-',
            },
          ]}
        />
        <DocHeading>i. Rencana Anggaran Biaya</DocHeading>
        <DataTable
          label="Rencana Anggaran Biaya"
          rows={budget.rencana.map((r, i) => ({ ...r, i }))}
          rowKey={(r) => String(r.i)}
          empty="No budget plan yet."
          columns={[
            { id: 't', header: 'Tipe Anggaran', isRowHeader: true, cell: (r) => r.tipe },
            { id: 'c', header: 'Catatan', cell: (r) => r.catatan ?? '-' },
            { id: 'j', header: 'Jumlah', align: 'end', cell: (r) => rupiah(r.jumlah) },
          ]}
        />
        <DocHeading>j. Jadwal Pelaksanaan Audit</DocHeading>
        <DataTable
          label="Jadwal Pelaksanaan Audit"
          rows={m.milestones}
          rowKey={(x) => x.name}
          columns={[
            { id: 'n', header: 'Kegiatan', isRowHeader: true, cell: (x) => x.name },
            { id: 's', header: 'Mulai', nowrap: true, cell: (x) => (x.start ? formatDate(x.start) : '-') },
            { id: 'e', header: 'Selesai', nowrap: true, cell: (x) => (x.end ? formatDate(x.end) : '-') },
          ]}
        />
      </DocSheet>
    </DocumentStep>
  )
}

function itacApps(d: Data, m: Mapa) {
  const md = masterOf(d)
  return d.mapa
    .filter((x) => x.id === m.id || (!!m.pat && x.pat === m.pat))
    .flatMap((x) =>
      x.controls
        .filter((c) => md.ctl(c.ctl)?.scope === 'ITAC')
        .flatMap((c) => c.apps ?? md.bp(md.ctl(c.ctl)?.bp ?? '')?.apps ?? []),
    )
}

function candidateApps(d: Data, m: Mapa, bpId: string) {
  const md = masterOf(d)
  const itac = itacApps(d, m)
  return Object.fromEntries(
    m.controls
      .filter((c) => c.scope === 'In Scope' && md.ctl(c.ctl)?.bp === bpId)
      .map((c) => {
        const ctl = md.ctl(c.ctl)
        const own = [...(ctl?.app ? [String(ctl.app)] : []), ...(md.bp(bpId)?.apps ?? [])]
        return [c.ctl, appsForScope(ctl?.scope, own, itac)]
      }),
  )
}

const controlApps = (d: Data, m: Mapa, ctlId: string) =>
  m.controls.find((c) => c.ctl === ctlId)?.apps ?? masterOf(d).bp(masterOf(d).ctl(ctlId)?.bp ?? '')?.apps ?? []

const appsAddedLabel = (count: number, verb: string, version?: number) =>
  `${count} application${count > 1 ? 's' : ''} ${verb}${version ? `; version ${version} opened as an addendum` : ''}.`

function AddAppDialog({ m, onClose, onBack }: StepProps) {
  const d = useData()
  const md = masterOf(d)
  const [bpId, setBpId] = useState(m.bps[0] ?? '')
  const [picked, setPicked] = useState<string[]>([])
  const [version, setVersion] = useState('')
  const byControl = candidateApps(d, m, bpId)
  const rows = [
    ...new Set(Object.entries(byControl).flatMap(([ctl, apps]) => apps.filter((a) => !controlApps(d, m, ctl).includes(a)))),
  ]
  return (
    <StepDialog
      title="Add Control/Aplikasi: Aplikasi"
      wide
      onClose={onClose}
      onBack={onBack}
      action="Add"
      description="Tambahkan aplikasi ke kontrol In Scope pada satu Sub-proses. Perubahan ini membuka addendum bila MAPA sudah Approved."
      onAction={() => {
        if (!picked.length) return reject('Pick the applications.')
        let opened: number | undefined
        updateMapa(m.id, (rec, data) => {
          opened = startAddendum(data, rec, `Add Aplikasi ${picked.join(', ')}`)
          rec.controls.forEach((c) => {
            if (!byControl[c.ctl]) return
            const added = picked.filter((a) => byControl[c.ctl].includes(a))
            if (added.length) c.apps = [...new Set([...controlApps(data, rec, c.ctl), ...added])]
          })
          if (version.trim())
            rec.appVersions = {
              ...(rec.appVersions ?? {}),
              ...Object.fromEntries(picked.map((a) => [a, version.trim()])),
            } as Mapa['appVersions']
          pushHistory(data, rec, 'Add Aplikasi', `${md.bp(bpId)?.name ?? bpId}: ${picked.map(md.app).join(', ')}`)
        })
        toast({ tone: 'ok', message: appsAddedLabel(picked.length, 'added', opened) })
      }}
    >
      <Group title="Sub-proses">
        <ChoiceSelect
          label="Sub-proses"
          isRequired
          value={bpId}
          onChange={(v) => {
            setBpId(v)
            setPicked([])
          }}
          options={m.bps.map((id) => [id, md.bp(id)?.name ?? id])}
        />
      </Group>
      <Group title="Aplikasi">
      <PickList
        label="Daftar Aplikasi"
        rows={rows}
        idOf={(a) => a}
        value={picked}
        onChange={setPicked}
        empty="Every candidate application is already in scope for this sub-proses."
        columns={[
          { id: 'name', header: 'Aplikasi', cell: (a) => md.app(a) },
          {
            id: 'ctl',
            header: 'For controls',
            cell: (a) =>
              Object.entries(byControl)
                .filter(([, apps]) => apps.includes(a))
                .map(([ctl]) => ctl)
                .join(', '),
          },
        ]}
      />
      </Group>
      <Group title="Versi">
        <TextField label="Versi Aplikasi" size="md" value={version} onChange={setVersion} description="Shown in the Dokumen MAPA." />
      </Group>
      {picked.length > 0 && (
        <Summary>
          {plural(picked.length, 'aplikasi', 'aplikasi')} dipilih untuk {md.bp(bpId)?.name ?? bpId}
          {version.trim() && <> (versi {version.trim()})</>}
        </Summary>
      )}
      <Callout>
        ITAC controls take the IT assets mapped to them or to the sub-proses; ITGC controls take the applications chosen for the ITAC controls of this PAT.
      </Callout>
    </StepDialog>
  )
}

function RemoveAppDialog({ m, onClose, onBack }: StepProps) {
  const d = useData()
  const md = masterOf(d)
  const [bpId, setBpId] = useState(m.bps[0] ?? '')
  const [picked, setPicked] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [file, setFile] = useState('')
  const rows = m.controls.filter((c) => c.scope === 'In Scope' && md.ctl(c.ctl)?.bp === bpId)
  const apps = [...new Set(rows.flatMap((c) => controlApps(d, m, c.ctl)))]
  return (
    <StepDialog
      title="Remove Control/Aplikasi: Aplikasi"
      wide
      onClose={onClose}
      onBack={onBack}
      action="Remove"
      tone="danger"
      description="Hapus aplikasi dari kontrol In Scope pada satu Sub-proses. Ditolak bila masih ada ToD/ToE aktif."
      onAction={() => {
        if (!picked.length || !reason.trim()) return reject('Pick the applications and fill in Justifikasi.')
        const blocked = rows.filter(
          (c) => controlApps(d, m, c.ctl).some((a) => picked.includes(a)) && activeKke(d, m, c.ctl).length,
        )
        if (blocked.length) return reject(`Refused: active ToD/ToE on ${blocked.map((c) => c.ctl).join(', ')}.`)
        let opened: number | undefined
        updateMapa(m.id, (rec, data) => {
          opened = startAddendum(data, rec, `Remove Aplikasi ${picked.join(', ')}`)
          rec.controls.forEach((c) => {
            if (rows.some((r) => r.ctl === c.ctl)) c.apps = controlApps(data, rec, c.ctl).filter((a) => !picked.includes(a))
          })
          pushHistory(
            data,
            rec,
            'Remove Aplikasi',
            `${md.bp(bpId)?.name ?? bpId}: ${picked.map(md.app).join(', ')}. ${reason.trim()}${file ? `. Lampiran: ${file}` : ''}`,
          )
        })
        toast({ tone: 'ok', message: appsAddedLabel(picked.length, 'removed', opened) })
      }}
    >
      <Group title="Aplikasi yang dihapus">
        <ChoiceSelect
          label="Sub-proses"
          isRequired
          value={bpId}
          onChange={(v) => {
            setBpId(v)
            setPicked([])
          }}
          options={m.bps.map((id) => [id, md.bp(id)?.name ?? id])}
        />
        <PickList
          label="Daftar Aplikasi"
          rows={apps}
          idOf={(a) => a}
          value={picked}
          onChange={setPicked}
          empty="No application in scope for this sub-proses."
          columns={[{ id: 'name', header: 'Aplikasi', cell: (a) => md.app(a) }]}
        />
      </Group>
      <Group title="Justifikasi" description="Alasan penghapusan wajib diisi; lampiran pendukung opsional.">
        <TextField label="Justifikasi" isRequired rows={3} value={reason} onChange={setReason} />
        <UploadField label="Upload File Pendukung Justifikasi" value={file} onChange={setFile} />
      </Group>
      {picked.length > 0 && (
        <Summary>
          {plural(picked.length, 'aplikasi', 'aplikasi')} akan dihapus dari {md.bp(bpId)?.name ?? bpId}
        </Summary>
      )}
    </StepDialog>
  )
}

function ControlEditDialog({ m, i, onClose }: DialogProps & { i: number }) {
  const d = useData()
  const n = names(d)
  const md = masterOf(d)
  const row = m.controls[i]
  const role = currentRole(d)
  const userId = currentUser(d).id
  const isLead = ['KTA', 'HOA'].includes(role)
  const isAssigned = !!row.auditor && row.auditor === userId
  const master = md.ctl(row.ctl)
  const [form, setForm] = useState({
    auditor: row.auditor ?? '',
    metode: row.metode ?? '',
    contributor: row.contributor ?? '',
    scope: row.scope ?? 'In Scope',
    unit: row.unit ?? 'WHA',
    populasi: row.plan?.populasi ?? '',
    sampel: String(row.plan?.sampel ?? sampleSize(master?.frequency ?? 'Bulanan')),
    kriteria: row.plan?.kriteria ?? '',
    dokumen: row.plan?.dokumen ?? '',
  })
  const field = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value })
  const save = () => {
    if (form.auditor !== (row.auditor ?? '')) {
      const active = activeKke(d, m, row.ctl)
      if (active.length)
        return reject(
          `Refused: ${row.ctl} has an active ToD/ToE (${active.map((k) => k.id).join(', ')}). The auditor stays ${n.user(row.auditor)}.`,
        )
    }
    updateMapa(m.id, (rec, data) => {
      const target = rec.controls[i]
      const before = `${n.user(target.auditor)} (${target.metode})`
      Object.assign(target, {
        auditor: form.auditor,
        metode: form.metode,
        contributor: form.contributor,
        scope: form.scope,
        unit: form.unit,
        plan: { populasi: form.populasi, sampel: +form.sampel || undefined, kriteria: form.kriteria, dokumen: form.dokumen },
      })
      pushHistory(data, rec, `Ubah ${row.ctl}`, `${before} ke ${n.user(form.auditor)} (${form.metode})`)
    })
  }
  const auditorOptions = [...new Set([...(m.team ?? []), ...ktasOf(m)])].map((id): [string, string] => [
    id,
    `${n.user(id)}${ktasOf(m).includes(id) ? ' (KTA)' : ''}`,
  ])
  const locked = (label: string, value: string, reason?: string) => (
    <LockedValue label={label} reason={reason}>
      {value || '-'}
    </LockedValue>
  )
  return (
    <StepDialog
      title={`Ubah ${row.ctl}`}
      wide
      onClose={onClose}
      action="Simpan"
      onAction={save}
      description={`${master?.name ?? row.ctl}. Kolom bergembok hanya bisa diubah oleh peran yang berwenang.`}
    >
      <Group title="Penugasan">
        <FormGrid>
          {isLead ? (
            <ChoiceSelect label="Auditor" value={form.auditor} onChange={field('auditor')} options={auditorOptions} />
          ) : (
            locked('Auditor', n.user(form.auditor), 'Diubah oleh KTA atau HOA.')
          )}
          {isAssigned ? (
            <ChoiceSelect
              label="Metode Pengujian"
              value={form.metode}
              onChange={field('metode')}
              options={['Inquiry', 'Observasi', 'Inspeksi', 'Reperformance']}
            />
          ) : (
            locked('Metode Pengujian', form.metode, 'Diubah oleh auditor yang ditugaskan.')
          )}
          {isLead ? (
            <TextField label="Contributor Data" size="md" value={form.contributor} onChange={field('contributor')} />
          ) : (
            locked('Contributor Data', form.contributor)
          )}
          {isLead ? (
            <ChoiceSelect label="Unit Kerja Audit" value={form.unit} onChange={field('unit')} options={AREA_OPTIONS} />
          ) : (
            locked('Unit Kerja Audit', form.unit)
          )}
        </FormGrid>
      </Group>
      <Group title="Kontrol">
        <FormGrid>
          {isLead ? (
            <ChoiceSelect label="In / Out Scope" value={form.scope} onChange={field('scope')} options={['In Scope', 'Out Scope']} />
          ) : (
            locked('In / Out Scope', form.scope)
          )}
          {locked('Control Owner', master?.owner ?? '-', 'Dari Master Data.')}
        </FormGrid>
      </Group>
      <Group title="Program Audit (rencana)">
        <FormGrid>
          <TextField label="Populasi" size="md" isReadOnly={!isLead} value={form.populasi} onChange={field('populasi')} />
          <TextField
            label="Jumlah Sampel"
            size="md"
            type="number"
            isReadOnly={!isLead}
            value={form.sampel}
            onChange={field('sampel')}
            description={`SOP table for ${master?.frequency ?? '-'}`}
          />
          <TextField
            label="Kriteria Pemilihan Sampel"
            size="md"
            isReadOnly={!isLead}
            value={form.kriteria}
            onChange={field('kriteria')}
          />
          <TextField
            label="Dokumen yang Dibutuhkan"
            size="md"
            isReadOnly={!isLead}
            value={form.dokumen}
            onChange={field('dokumen')}
          />
        </FormGrid>
      </Group>
    </StepDialog>
  )
}

const YES_NO_CHOICES: Array<[string, string]> = [
  ['Y', 'Y'],
  ['N', 'N'],
]

function AdditionalControlDialog({ m, onClose }: DialogProps) {
  const d = useData()
  const n = names(d)
  const md = masterOf(d)
  const lov = d.lov
  const [form, setForm] = useState<Record<string, string>>({
    itgc: 'N',
    key: 'Y',
    mrc: 'N',
    euc: 'N',
    autoType: 'Not Applicable',
    level: 'TLC',
    scope: 'ICOFR',
  })
  const [ipo, setIpo] = useState<string[]>([])
  const [assertions, setAssertions] = useState<string[]>([])
  const f = (key: string) => form[key] ?? ''
  const field = (key: string) => (value: string) => setForm((s) => ({ ...s, [key]: value }))
  const subCycles = m.scope.map((id) => md.sc(id)).filter((s) => !!s)
  const cycleOptions = [...new Set(subCycles.map((s) => s.bc))].map((id): [string, string] => [id, n.bc(id)])
  const subCycleOptions = subCycles.filter((s) => !f('bc') || s.bc === f('bc')).map((s): [string, string] => [s.id, s.name])
  const bpOptions = m.bps
    .filter((id) => !f('sc') || md.bp(id)?.sc === f('sc'))
    .map((id): [string, string] => [id, md.bp(id)?.name ?? id])
  const riskOptions = (d.risks ?? [])
    .filter((r) => (f('bp') ? r.bp === f('bp') : m.bps.includes(r.bp)))
    .map((r): [string, string] => [r.id, `${r.id}: ${r.desc}`])
  const brdFrequency = lov.frequencyBrd ?? lov.frequency
  const frequencyOptions: Choice[] = [
    ...brdFrequency.map((x): [string, string] => [x, x]),
    ...lov.frequency.filter((x) => !brdFrequency.includes(x)).map((x): [string, string] => [x, `${x} (SOP)`]),
  ]
  const create = () => {
    const missing = (
      [
        ['bp', 'Sub-proses'],
        ['risk', 'Risiko'],
        ['name', 'Judul Kontrol'],
        ['owner', 'Control Owner'],
      ] as const
    )
      .filter(([key]) => !f(key).trim())
      .map(([, label]) => label)
    if (missing.length) return reject(`Required: ${missing.join(', ')}.`)
    let id = ''
    store.update((data) => {
      const rec = data.mapa.find((x) => x.id === m.id)!
      const seq = data.controls.filter((c) => c.additional).length + 1
      id = `ADD.${m.id.split('-').slice(1).join('')}.${seq}`
      const attributes = f('attr')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
      const control = {
        id,
        risk: f('risk'),
        bp: f('bp'),
        name: f('name').trim(),
        owner: f('owner') || '-',
        nature: f('nature') || '-',
        type: f('type') || '-',
        autoType: f('autoType'),
        frequency: f('frequency') || '-',
        level: f('level'),
        scope: f('scope'),
        ipo,
        assertions,
        fsli: [],
        key: f('key') === 'N' ? 'Tidak' : 'Ya',
        fraudRisk: 'Tidak',
        attributes: attributes.map((desc, i) => ({ id: `${id}-A${i + 1}`, desc })),
        testMethods: ['Inspeksi'],
        source: `Additional Control ${m.nomor}`,
        rcl: '-',
        status: 'Approved',
        active: 'Aktif',
        step: -1,
        history: [],
        additional: true,
        mapa: m.id,
        objective: f('desc') || f('name'),
        dokumen: f('dokumen'),
        app: f('app'),
        itgc: f('itgc'),
        mrc: f('mrc'),
        euc: f('euc'),
        tipeKontrol: f('tipeKontrol'),
      }
      data.controls.push(control as unknown as Control)
      rec.controls.push({
        ctl: id,
        auditor: rec.team?.[0] ?? '',
        metode: 'Inspeksi',
        scope: 'In Scope',
        contributor: '-',
        unit: 'WHA',
      })
      pushHistory(data, rec, 'Create Additional Control', `${id}: ${f('name').trim()} (${f('risk')})`)
    })
    toast({ tone: 'ok', message: `Additional control ${id} created.` })
  }
  return (
    <StepDialog
      title="Create Additional Control"
      wide
      onClose={onClose}
      action="Create Control"
      onAction={create}
      description="Kontrol tambahan di luar Master Data, diberi nomor sendiri (ADD.*). Isian bertanda * wajib."
    >
      <Group title="Lokasi kontrol">
        <FormGrid>
        <ChoiceSelect
          label="Segmen"
          value={f('bc')}
          onChange={(v) => setForm((s) => ({ ...s, bc: v, sc: '', bp: '', risk: '' }))}
          options={cycleOptions}
        />
        <ChoiceSelect
          label="Proses"
          value={f('sc')}
          onChange={(v) => setForm((s) => ({ ...s, sc: v, bp: '', risk: '' }))}
          options={subCycleOptions}
        />
        <ChoiceSelect
          label="Sub-proses"
          isRequired
          value={f('bp')}
          onChange={(v) => setForm((s) => ({ ...s, bp: v, risk: '' }))}
          options={bpOptions}
        />
        <ChoiceSelect label="Risiko" isRequired value={f('risk')} onChange={field('risk')} options={riskOptions} />
        </FormGrid>
      </Group>
      <Group title="Identitas kontrol" description="Judul, pemilik, dan uraian kontrol.">
        <FormGrid>
        <TextField label="Judul Kontrol" isRequired size="md" value={f('name')} onChange={field('name')} />
        <ChoiceSelect label="Control Owner" isRequired value={f('owner')} onChange={field('owner')} options={controlOwners(d)} />
        <TextField label="Deskripsi Kontrol" rows={3} value={f('desc')} onChange={field('desc')} />
        <TextField label="Dokumen Kontrol" rows={3} value={f('dokumen')} onChange={field('dokumen')} />
        </FormGrid>
      </Group>
      <Group title="Karakteristik kontrol">
        <FormGrid>
        <ChoiceSelect
          label="System/Application in relation to control activity"
          value={f('app')}
          onChange={field('app')}
          options={md.apps().map((a): [string, string] => [a.id, a.name])}
        />
        <ChoiceSelect label="Frekuensi Kontrol" value={f('frequency')} onChange={field('frequency')} options={frequencyOptions} />
        <ChoiceSelect
          label="Tipe Kontrol"
          value={f('tipeKontrol')}
          onChange={field('tipeKontrol')}
          options={lov.tipeKontrolBrd ?? lov.nature}
        />
        <ChoiceSelect label="Preventif/Detektif" value={f('type')} onChange={field('type')} options={lov.ctlType} />
        <ChoiceSelect
          label="System/Application: In-Scope for ITGC Testing?"
          value={f('itgc')}
          onChange={field('itgc')}
          options={YES_NO_CHOICES}
        />
        <ChoiceSelect label="Key Control?" value={f('key')} onChange={field('key')} options={YES_NO_CHOICES} />
        <ChoiceSelect
          label="Management Review Control (MRC)"
          value={f('mrc')}
          onChange={field('mrc')}
          options={YES_NO_CHOICES}
        />
        <ChoiceSelect label="End-User Computing (EUC)" value={f('euc')} onChange={field('euc')} options={YES_NO_CHOICES} />
        </FormGrid>
      </Group>
      <Group title="Atribut Kontrol">
        <TextField
          label="Atribut Kontrol Description"
          rows={3}
          value={f('attr')}
          onChange={field('attr')}
          description="One attribute per line; attribute ids are given automatically."
        />
      </Group>
      <Group title="Tambahan SOP (bukan dari UI Simulasi)">
        <FormGrid>
        <ChoiceSelect label="Sifat Pengendalian (SOP)" value={f('nature')} onChange={field('nature')} options={lov.nature} />
        <ChoiceSelect
          label="Jenis Pengendalian Otomatis"
          value={f('autoType')}
          onChange={field('autoType')}
          options={lov.autoType}
        />
        <ChoiceSelect label="Level" value={f('level')} onChange={field('level')} options={lov.levels} />
        <ChoiceSelect label="Klasifikasi" value={f('scope')} onChange={field('scope')} options={lov.scopes} />
        </FormGrid>
      </Group>
      <Group title="Tujuan dan asersi" description="Pilih yang relevan dengan kontrol ini.">
        <ChoiceChecks label="Information Processing Objective" choices={lov.ipo} value={ipo} onChange={setIpo} />
        <ChoiceChecks label="Asersi Laporan Keuangan" choices={lov.assertions} value={assertions} onChange={setAssertions} />
      </Group>
    </StepDialog>
  )
}

function TeamAddDialog({ m, onClose }: DialogProps) {
  const d = useData()
  const [picked, setPicked] = useState<string[]>([])
  const [unit, setUnit] = useState('WHA')
  const rows = auditorUsers(d).filter((u) => !(m.team ?? []).includes(u.id))
  return (
    <StepDialog
      title="Register Anggota Tim Audit"
      wide
      onClose={onClose}
      action={rows.length ? 'Add' : undefined}
      onAction={() => {
        if (!picked.length) return reject('Pick Nama ATA.')
        updateMapa(m.id, (rec, data) => {
          rec.team = [...(rec.team ?? []), ...picked]
          rec.teamUnit = { ...(rec.teamUnit ?? {}), ...Object.fromEntries(picked.map((id) => [id, unit])) }
          pushHistory(data, rec, 'Register Anggota Tim Audit', `${picked.map((id) => names(data).user(id)).join(', ')} (${unit})`)
        })
        toast({ tone: 'ok', message: `${picked.length} member${picked.length > 1 ? 's' : ''} added to the team.` })
      }}
    >
      {rows.length ? (
        <>
          <Group title="Auditor" description="Auditor yang belum menjadi anggota tim.">
            <PickList<User>
              label="Nama ATA"
              rows={rows}
              idOf={(u) => u.id}
              value={picked}
              onChange={setPicked}
              columns={[
                { id: 'name', header: 'Nama ATA', cell: (u) => bold(u.name) },
                { id: 'jab', header: 'Jabatan', cell: (u) => u.jabatan },
                { id: 'unit', header: 'Unit', cell: (u) => u.unit },
              ]}
            />
          </Group>
          <Group title="Unit kerja">
            <ChoiceSelect
              label="Unit Kerja Audit"
              value={unit}
              onChange={setUnit}
              options={AREA_OPTIONS}
              description="WHA tests head-office controls, AR regional ones (SOP Modul 4)."
            />
          </Group>
          {picked.length > 0 && (
            <Summary>
              {plural(picked.length, 'auditor', 'auditor')} akan ditambahkan ke tim dengan unit {unit}
            </Summary>
          )}
        </>
      ) : (
        <p className="m-0">Every auditor is already on the team.</p>
      )}
    </StepDialog>
  )
}

function ScopeAddDialog({ m, onClose }: DialogProps) {
  const d = useData()
  const n = names(d)
  const md = masterOf(d)
  const [kind, setKind] = useState<string>('SC')
  const [stepNo, setStepNo] = useState(1)
  const [picked, setPicked] = useState<string[]>([])
  const [jenis, setJenis] = useState<JenisPengendalian>('PLC')
  const [segs, setSegs] = useState<string[]>([])
  const [rcmMode, setRcmMode] = useState<Record<string, string>>({})
  const [rcmFile, setRcmFile] = useState<Record<string, string>>({})
  const pat = d.pat.find((p) => p.id === m.pat)
  const projectKind = projectOfMapa(d, m.id)?.kind
  const siblings = d.mapa.filter(
    (x) => !!pat && x.id !== m.id && projectOfMapa(d, x.id)?.kind === projectKind && d.pat.find((p) => p.id === x.pat)?.periode === pat.periode,
  )
  const add = (scIds: string[], bpIds: string[], lingkup: LingkupMapa[] = []) => {
    if (!picked.length) return reject('Pick the objects to add.')
    const shared = [...scIds, ...bpIds].filter((id) => siblings.some((x) => x.scope.includes(id) || x.bps.includes(id)))
    let opened: number | undefined
    let pulled = 0
    updateMapa(m.id, (rec, data) => {
      opened = startAddendum(data, rec, `Add Scope Audit: ${picked.join(', ')}`)
      rec.scope = [...new Set([...rec.scope, ...scIds])]
      rec.bps = [...new Set([...rec.bps, ...bpIds])]
      const current = rec.lingkup ?? []
      rec.lingkup = [...current, ...lingkup.filter((l) => !current.some((x) => x.jenis === l.jenis && x.segmen === l.segmen))]
      pulled = pullControls(data, rec, bpIds).length
      pushHistory(data, rec, 'Add Scope Audit', `${picked.join(', ')}${pulled ? `; ${pulled} kontrol ditarik dari Master Data` : ''}`)
      for (const seg of lingkup.map((l) => l.segmen)) {
        const file = rcmMode[seg] === 'upload' ? rcmFile[seg] : ''
        if (!file) continue
        const v = proposeRcm(data, seg, file, currentUser(data).name, rec.id)
        stageRcm(data, v)
        pushHistory(data, rec, 'Upload ulang RCM', `${n.bc(seg)} v${v.versi} (${file})`)
      }
    })
    if (shared.length)
      toast({
        tone: 'info',
        title: 'Also in another MAPA',
        message: `${shared.join(', ')} is already in another MAPA of period ${pat?.periode}.`,
      })
    toast({
      tone: 'ok',
      message: `${picked.length} object${picked.length > 1 ? 's' : ''} added, ${pulled} control${pulled === 1 ? '' : 's'} pulled from Master Data${opened ? `; version ${opened} opened as an addendum` : ''}.`,
    })
  }
  if (stepNo === 1)
    return (
      <StepDialog
        title="Add Scope Audit"
        onClose={onClose}
        action="Next"
        onAction={() => {
          setStepNo(2)
          return false
        }}
      >
        <Group title="Jenis ruang lingkup">
          <ChoiceSelect label="Ruang Lingkup yang ingin ditambahkan" value={kind} onChange={setKind} options={SCOPE_KINDS} />
        </Group>
        {m.status === 'Approved' && (
          <Callout>
            The MAPA is Approved: adding scope opens version {Number(m.version) + 1} as a scope addendum for MA approval.
          </Callout>
        )}
      </StepDialog>
    )
  if (kind === 'BP') {
    const candidates = md.bps().filter((b) => m.scope.includes(b.sc) && !m.bps.includes(b.id))
    const locked = candidates.filter((b) => inReviewRemoval(md.removals(), b.id, b.sc))
    const open = candidates.filter((b) => !locked.includes(b))
    return (
      <StepDialog
        title="Add Scope Audit: Sub-proses"
        wide
        onClose={onClose}
        onBack={() => setStepNo(1)}
        action="Add"
        onAction={() => add([], picked)}
      >
        {open.length ? (
          <>
            <p className="m-0 text-12 leading-[18px] text-gray-700">
              Sub-proses dari proses yang sudah ada di ruang lingkup MAPA.
            </p>
            <GroupedPickList
              list={open}
              keyOf={(b) => b.sc}
              titleOf={(sc) => `Proses ${md.sc(sc)?.name ?? sc}`}
              label="Sub-proses"
              idOf={(b) => b.id}
              value={picked}
              onChange={setPicked}
              columns={[
                { id: 'name', header: 'Nama Sub-proses', cell: (b) => bold(b.name) },
                { id: 'desc', header: 'Deskripsi', cell: (b) => b.desc || '-' },
              ]}
            />
          </>
        ) : (
          <p className="m-0">Semua sub-proses dari proses dalam ruang lingkup sudah masuk.</p>
        )}
        {locked.length > 0 && (
          <Callout>Locked while a removal of their proses is In Review: {locked.map((b) => b.name).join(', ')}.</Callout>
        )}
        {picked.length > 0 && <Summary>{plural(picked.length, 'sub-proses', 'sub-proses')} akan ditambahkan ke ruang lingkup</Summary>}
      </StepDialog>
    )
  }
  const has = (x: Mapa, j: JenisPengendalian, seg: string) => !x.lingkup || x.lingkup.some((l) => l.jenis === j && l.segmen === seg)
  const taken = (sc: string, seg: string) =>
    (m.scope.includes(sc) && has(m, jenis, seg)) || siblings.some((x) => x.scope.includes(sc) && has(x, jenis, seg))
  const fitsJenis = (seg: string) => (jenis === 'ITGC' ? seg === ITGC_SEGMEN : seg !== ITGC_SEGMEN)
  const candidates = (pat ? pat.scope : auSubCycleIds(d))
    .map((id) => md.sc(id))
    .filter((sc) => !!sc && fitsJenis(sc.bc) && !taken(sc.id, sc.bc))
    .map((sc) => sc!)
  const segments = d.businessCycles.filter((b) => candidates.some((sc) => sc.bc === b.id))
  const proses = candidates.filter((sc) => segs.includes(sc.bc))
  const bpsOf = (scIds: string[]) =>
    d.businessProcesses.filter((b) => scIds.includes(b.sc) && (!m.scope.includes(b.sc) || m.bps.includes(b.id))).map((b) => b.id)
  if (stepNo === 2)
    return (
      <StepDialog
        title="Add Scope Audit: Jenis Pengendalian dan Segmen"
        wide
        onClose={onClose}
        onBack={() => setStepNo(1)}
        action="Next"
        onAction={() => {
          if (!segs.length) return reject('Pick at least one segmen.')
          setPicked(candidates.filter((sc) => segs.includes(sc.bc)).map((sc) => sc.id))
          setStepNo(3)
          setRcmMode(Object.fromEntries(segs.map((seg) => [seg, rcmMode[seg] ?? 'pakai'])))
          return false
        }}
      >
        <Group title="Jenis Pengendalian">
          <ChoiceSelect
            label="Jenis Pengendalian"
            value={jenis}
            onChange={(v) => {
              setJenis(v as JenisPengendalian)
              setSegs([])
            }}
            options={JENIS_OPTIONS}
          />
        </Group>
        <Group title="Segmen">
          <PickList
            label="Segmen"
            rows={segments}
            idOf={(b) => b.id}
            value={segs}
            onChange={setSegs}
            empty={`Tidak ada segmen ${jenis} yang tersisa di ruang lingkup PAT.`}
            columns={[
              { id: 'name', header: 'Segmen', cell: (b) => bold(b.name) },
              { id: 'rcm', header: 'RCM', cell: (b) => (b.rcmNomor ? `${b.rcmNomor}, ${formatDate(b.rcmTanggal ?? '')}` : '-') },
              { id: 'proses', header: 'Proses tersedia', cell: (b) => candidates.filter((sc) => sc.bc === b.id).length },
            ]}
          />
        </Group>
      </StepDialog>
    )
  if (stepNo === 3)
    return (
      <StepDialog
        title="Add Scope Audit: Sumber RCM"
        wide
        onClose={onClose}
        onBack={() => setStepNo(2)}
        action="Next"
        onAction={() => {
          const missing = segs.filter((seg) => rcmMode[seg] === 'upload' && !rcmFile[seg])
          if (missing.length) return reject(`Pilih file RCM untuk ${missing.map(n.bc).join(', ')}.`)
          setStepNo(4)
          return false
        }}
      >
        {segs.map((seg) => {
          const cur = currentRcm(d, seg)
          const file = rcmMode[seg] === 'upload' ? rcmFile[seg] : ''
          const proposal = file ? proposeRcm(d, seg, file, currentUser(d).name, m.id) : undefined
          const diff = proposal && diffRcm(recordsOf(d, seg), proposal.records ?? recordsOf(d, seg))
          return (
            <Group key={seg} title={`Segmen ${n.bc(seg)}`} description={<RcmCurrent d={d} seg={seg} />}>
              <ChoiceSelect
                label={`Sumber RCM ${n.bc(seg)}`}
                value={rcmMode[seg] ?? 'pakai'}
                onChange={(v) => setRcmMode((x) => ({ ...x, [seg]: v }))}
                options={[
                  ['pakai', cur ? `Pakai RCM yang ada (v${cur.versi})` : 'Pakai data Master Data'],
                  ['upload', 'Upload ulang RCM'],
                ]}
              />
              {rcmMode[seg] === 'upload' && (
                <UploadField label="File BPM dan RCM" value={rcmFile[seg] ?? ''} onChange={(name) => setRcmFile((x) => ({ ...x, [seg]: name }))} />
              )}
              {diff && proposal && (
                <>
                  <span className="flex flex-wrap items-center gap-2 font-sans text-14 leading-[20px]">
                    Usulan v{proposal.versi} dibanding RCM berlaku: <RcmDiffCounts changes={diff.changes} />
                  </span>
                  <RcmDiffTable {...diff} />
                </>
              )}
            </Group>
          )
        })}
        {segs.some((seg) => rcmMode[seg] === 'upload') && (
          <Callout>RCM baru masuk Master Data setelah MAPA Approved. Sampai saat itu kontrol ditarik dari RCM yang berlaku.</Callout>
        )}
      </StepDialog>
    )
  return (
    <StepDialog
      title={`Add Scope Audit: Proses ${jenis}`}
      wide
      onClose={onClose}
      onBack={() => setStepNo(3)}
      action="Add"
      onAction={() =>
        add(
          picked.filter((id) => !m.scope.includes(id)),
          bpsOf(picked),
          [...new Set(proses.filter((sc) => picked.includes(sc.id)).map((sc) => sc.bc))].map((segmen) => ({ jenis, segmen })),
        )
      }
    >
      <GroupedPickList
        list={proses}
        keyOf={(sc) => sc.bc}
        titleOf={(bc) => `Segmen ${n.bc(bc)}`}
        label="Proses"
        idOf={(sc) => sc.id}
        value={picked}
        onChange={setPicked}
        columns={[
          { id: 'name', header: 'Nama Proses', cell: (sc) => bold(sc.name) },
          { id: 'desc', header: 'Deskripsi', cell: (sc) => sc.desc ?? '-' },
          { id: 'in', header: 'Status', cell: (sc) => (m.scope.includes(sc.id) ? 'Sudah di ruang lingkup jenis lain' : 'Baru') },
        ]}
      />
      {picked.length > 0 && (
        <Summary>
          {plural(picked.length, 'proses', 'proses')} {jenis} akan ditambahkan; kontrol {jenis} ditarik dari RCM segmennya
        </Summary>
      )}
    </StepDialog>
  )
}

function ScopeRemoveDialog({ m, onClose }: DialogProps) {
  const d = useData()
  const md = masterOf(d)
  const [kind, setKind] = useState<string>('SC')
  const [stepNo, setStepNo] = useState(1)
  const [picked, setPicked] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [file, setFile] = useState('')
  if (stepNo === 1)
    return (
      <StepDialog
        title="Remove Scope Audit"
        onClose={onClose}
        action="Next"
        onAction={() => {
          setStepNo(2)
          return false
        }}
      >
        <Group title="Jenis ruang lingkup">
          <ChoiceSelect label="Ruang Lingkup yang ingin dihapuskan" value={kind} onChange={setKind} options={SCOPE_KINDS} />
        </Group>
      </StepDialog>
    )
  const remove = () => {
    if (!picked.length || !reason.trim()) return reject('Pick the objects and fill in Justifikasi.')
    const targets = picked.map((p) => removalTarget(d, m, p))
    const blocked = targets.filter((t) => t.active.length)
    if (blocked.length)
      return reject(
        `Refused: active ToD/ToE on ${blocked.map((t) => `${t.tid} (${t.active.map((k) => k.id).join(', ')})`).join('; ')}.`,
      )
    const pending = targets
      .map((t) => inReviewRemoval(md.removals(), t.tid, t.tt === 'BP' ? md.bp(t.tid)?.sc : undefined))
      .filter((r) => !!r)
    if (pending.length) return reject(`A removal is already In Review: ${pending.map((r) => `${r.id} (${r.target})`).join(', ')}.`)
    const remaining = targets.flatMap((t) =>
      inScopeControlIds(
        m.controls.map((c) => ({ ...c, bp: md.ctl(c.ctl)?.bp })),
        t.tt === 'BP' ? [t.tid] : d.businessProcesses.filter((b) => b.sc === t.tid).map((b) => b.id),
      ),
    )
    if (remaining.length) return reject(`Remove the In Scope controls first (Remove Control/Aplikasi): ${remaining.join(', ')}.`)
    store.update((data) => {
      const removals = (data.removals ??= [])
      targets.forEach((t) => {
        const removal: Removal = {
          id: nextId(removals, 'RMV-MAPA-'),
          parent: m.id,
          kind: REMOVAL_KIND,
          targetType: t.tt,
          target: t.tid,
          justification: reason.trim(),
          file,
          status: 'In Review',
          step: 0,
          history: [],
        }
        pushHistory(data, removal, 'Submit for Approval', `${reason.trim()}${file ? `. Lampiran: ${file}` : ''}`)
        removals.push(removal)
      })
    })
    const stillActive = targets.filter((t) => (t.tt === 'BP' ? md.bp(t.tid) : md.sc(t.tid))?.active === 'Aktif')
    if (stillActive.length)
      toast({
        tone: 'info',
        title: 'Still in Master Data',
        message: `${stillActive.map((t) => t.tid).join(', ')} is still active in Master Data at the current version.`,
      })
    toast({ tone: 'ok', message: `${targets.length} removal request${targets.length > 1 ? 's' : ''} sent to MA.` })
  }
  const isBp = kind === 'BP'
  const columns: Array<TableColumn<ScopeRow>> = [
    { id: 'name', header: isBp ? 'Nama Sub-proses' : 'Nama Proses', cell: (r) => bold(r.name) },
    { id: 'desc', header: isBp ? 'Deskripsi Sub-proses' : 'Deskripsi Proses', cell: (r) => r.desc || '-' },
  ]
  return (
    <StepDialog
      title={`Remove Scope Audit: ${isBp ? 'Sub-proses' : 'Proses'}`}
      wide
      onClose={onClose}
      onBack={() => setStepNo(1)}
      action="Remove"
      tone="danger"
      onAction={remove}
    >
      {isBp ? (
        <GroupedPickList<ScopeRow & { sc: string }>
          list={m.bps.map((id) => md.bp(id)).filter((b) => !!b)}
          keyOf={(b) => b.sc}
          titleOf={(sc) => `Proses ${md.sc(sc)?.name ?? sc}`}
          label="Sub-proses"
          idOf={(b) => `BP:${b.id}`}
          value={picked}
          onChange={setPicked}
          columns={columns}
        />
      ) : (
        <PickList<ScopeRow>
          label="Proses"
          rows={m.scope.map((id) => md.sc(id)).filter((s) => !!s)}
          idOf={(s) => `SC:${s.id}`}
          value={picked}
          onChange={setPicked}
          columns={columns}
          empty="No object."
        />
      )}
      <Group title="Justifikasi" description="Permintaan penghapusan dikirim ke MA untuk disetujui.">
        <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={reason} onChange={setReason} />
        <UploadField label="Upload File Pendukung Justifikasi" value={file} onChange={setFile} />
      </Group>
      {picked.length > 0 && (
        <Summary>{plural(picked.length, 'permintaan penghapusan', 'permintaan penghapusan')} akan dikirim ke MA</Summary>
      )}
      <Callout>
        The removal becomes a request approved by MA. It is refused while a ToD or ToE is active, while In Scope controls remain under the object, or while another removal of it is In Review.
      </Callout>
    </StepDialog>
  )
}

function KindDialog({ verb, onClose, onNext }: { verb: 'Add' | 'Remove'; onClose: () => void; onNext: (kind: string) => void }) {
  const [kind, setKind] = useState('Kontrol')
  return (
    <StepDialog
      title={`${verb} Control/Aplikasi`}
      onClose={onClose}
      action="Next"
      onAction={() => {
        onNext(kind)
        return false
      }}
    >
      <Group title="Jenis objek">
        <ChoiceSelect
          label={`Ruang Lingkup yang ingin ${verb === 'Add' ? 'ditambahkan' : 'dihapuskan'}`}
          value={kind}
          onChange={setKind}
          options={['Kontrol', 'Aplikasi']}
        />
      </Group>
    </StepDialog>
  )
}

const newControlRow = (m: Mapa, ctl?: Control): MapaControl => ({
  ctl: ctl?.id ?? '',
  auditor: m.team?.[0] ?? '',
  metode: ctl?.testMethods?.[0] || 'Inspeksi',
  scope: 'In Scope',
  contributor: '-',
  unit: 'WHA',
})

function ControlAddDialog({ m, onClose }: DialogProps) {
  const md = masterOf(useData())
  const [kind, setKind] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  if (!kind) return <KindDialog verb="Add" onClose={onClose} onNext={setKind} />
  if (kind === 'Aplikasi') return <AddAppDialog m={m} onClose={onClose} onBack={() => setKind('')} />
  const inScope = new Set(m.controls.filter((c) => c.scope === 'In Scope').map((c) => c.ctl))
  const rows = md
    .controls()
    .filter((c) => m.bps.includes(c.bp) && !inScope.has(c.id) && c.status === 'Approved' && c.active === 'Aktif')
  return (
    <StepDialog
      title="Add Control/Aplikasi: Kontrol"
      wide
      onClose={onClose}
      onBack={() => setKind('')}
      action={rows.length ? 'Add' : undefined}
      onAction={() => {
        if (!picked.length) return reject('Pick the controls.')
        let opened: number | undefined
        updateMapa(m.id, (rec, data) => {
          opened = startAddendum(data, rec, `Add Control ${picked.join(', ')}`)
          picked.forEach((id) => {
            const row = rec.controls.find((c) => c.ctl === id)
            if (row) {
              row.scope = 'In Scope'
              row.justifikasi = ''
            } else {
              rec.controls.push(newControlRow(rec, md.ctl(id)))
            }
          })
          pushHistory(data, rec, 'Add Control', picked.join(', '))
        })
        toast({
          tone: 'ok',
          message: `${picked.length} control${picked.length > 1 ? 's' : ''} added${opened ? `; version ${opened} opened as an addendum` : ''}.`,
        })
      }}
    >
      {rows.length ? (
        <GroupedPickList
          list={rows}
          keyOf={(c) => c.bp}
          titleOf={(bp) => `Sub-proses ${md.bp(bp)?.name ?? bp}`}
          label="Kontrol"
          idOf={(c) => c.id}
          searchOf={(c) => [c.id, c.name]}
          value={picked}
          onChange={setPicked}
          columns={[
            { id: 'id', header: 'Control', nowrap: true, cell: (c) => Tracked(c.id) },
            { id: 'desc', header: 'Control Description', cell: (c) => c.name },
          ]}
        />
      ) : (
        <p className="m-0">Every Master Data control of the in-scope sub-proses is already In Scope.</p>
      )}
      {picked.length > 0 && <Summary>{plural(picked.length, 'kontrol', 'kontrol')} akan ditambahkan sebagai In Scope</Summary>}
    </StepDialog>
  )
}

function AssignAuditorDialog({ m, ids, onClose }: DialogProps & { ids: string[] }) {
  const d = useData()
  const n = names(d)
  const [auditor, setAuditor] = useState('')
  const options = [...new Set([...(m.team ?? []), ...ktasOf(m)])].map((id): [string, string] => [
    id,
    `${n.user(id)}${ktasOf(m).includes(id) ? ' (KTA)' : ''}`,
  ])
  const changing = ids.filter((id) => m.controls.find((c) => c.ctl === id)?.auditor !== auditor)
  const blocked = changing.filter((id) => activeKke(d, m, id).length)
  const moved = changing.filter((id) => !blocked.includes(id))
  return (
    <StepDialog
      title="Assign auditor"
      onClose={onClose}
      action="Assign"
      description={`${plural(ids.length, 'kontrol', 'kontrol')} dipilih. Kontrol yang masih punya ToD/ToE aktif tetap pada auditornya.`}
      onAction={() => {
        if (!auditor) return reject('Pick the auditor.')
        if (!moved.length) return reject(blocked.length ? `Refused: every picked control has an active ToD/ToE.` : 'The picked controls already have this auditor.')
        updateMapa(m.id, (rec, data) => {
          rec.controls.forEach((c) => {
            if (moved.includes(c.ctl)) c.auditor = auditor
          })
          pushHistory(data, rec, 'Assign auditor', `${moved.join(', ')} ke ${n.user(auditor)}`)
        })
        toast({
          tone: 'ok',
          message: `${plural(moved.length, 'control', 'controls')} assigned to ${n.user(auditor)}${blocked.length ? `; ${blocked.length} kept: active ToD/ToE` : ''}.`,
        })
      }}
    >
      <Group title="Auditor" description="Anggota tim MAPA atau KTA.">
        <ChoiceSelect label="Auditor" value={auditor} onChange={setAuditor} options={options} />
      </Group>
      {auditor && blocked.length > 0 && (
        <Callout tone="warn">
          {blocked.join(', ')} tetap pada auditornya karena masih punya ToD/ToE aktif di KKPA.
        </Callout>
      )}
      {auditor && moved.length > 0 && <Summary>{plural(moved.length, 'kontrol', 'kontrol')} akan ditugaskan ke {n.user(auditor)}</Summary>}
    </StepDialog>
  )
}

function ControlRemoveDialog({ m, onClose, ids }: DialogProps & { ids?: string[] }) {
  const d = useData()
  const md = masterOf(d)
  const [kind, setKind] = useState(ids ? 'Kontrol' : '')
  const [picked, setPicked] = useState<string[]>(() =>
    (ids ?? []).filter((id) => m.controls.some((c) => c.ctl === id && c.scope === 'In Scope')),
  )
  const [reason, setReason] = useState('')
  const [file, setFile] = useState('')
  if (!kind) return <KindDialog verb="Remove" onClose={onClose} onNext={setKind} />
  if (kind === 'Aplikasi') return <RemoveAppDialog m={m} onClose={onClose} onBack={() => setKind('')} />
  const rows = m.controls.filter((c) => c.scope === 'In Scope')
  return (
    <StepDialog
      title="Remove Control/Aplikasi: Kontrol"
      wide
      onClose={onClose}
      onBack={() => setKind('')}
      action="Remove"
      tone="danger"
      description="Kontrol yang dihapus menjadi Out Scope. Ditolak bila masih ada ToD/ToE aktif."
      onAction={() => {
        if (!picked.length || !reason.trim()) return reject('Pick the controls and fill in Justifikasi.')
        const blocked = picked.filter((id) => activeKke(d, m, id).length)
        if (blocked.length) return reject(`Refused: ${blocked.join(', ')} has an active ToD/ToE in a KKPA.`)
        let opened: number | undefined
        updateMapa(m.id, (rec, data) => {
          opened = startAddendum(data, rec, `Remove Control ${picked.join(', ')}`)
          rec.controls.forEach((c) => {
            if (picked.includes(c.ctl)) {
              c.scope = 'Out Scope'
              c.justifikasi = reason.trim()
              c.file = file || undefined
            }
          })
          pushHistory(data, rec, 'Remove Control', `${picked.join(', ')}: ${reason.trim()}${file ? `. Lampiran: ${file}` : ''}`)
        })
        const stillActive = picked.filter((id) => md.ctl(id)?.active === 'Aktif' && !md.ctl(id)?.additional)
        if (stillActive.length)
          toast({
            tone: 'info',
            title: 'Still in Master Data',
            message: `${stillActive.join(', ')} is still active in MD Kontrol at the current version.`,
          })
        if (opened) toast({ tone: 'ok', message: `Version ${opened} opened as an addendum.` })
      }}
    >
      <GroupedPickList
        list={rows}
        keyOf={(c) => md.ctl(c.ctl)?.bp ?? '-'}
        titleOf={(bp) => `Sub-proses ${md.bp(bp)?.name ?? bp}`}
        label="Kontrol"
        idOf={(c) => c.ctl}
        searchOf={(c) => [c.ctl, md.ctl(c.ctl)?.name]}
        value={picked}
        onChange={setPicked}
        columns={[
          { id: 'id', header: 'Control', nowrap: true, cell: (c) => Tracked(c.ctl) },
          { id: 'desc', header: 'Control Description', cell: (c) => md.ctl(c.ctl)?.name ?? c.ctl },
        ]}
      />
      {!rows.length && <p className="m-0">No In Scope control.</p>}
      <Group title="Justifikasi" description="Alasan penghapusan wajib diisi; lampiran pendukung opsional.">
        <TextField label="Justifikasi" isRequired rows={3} value={reason} onChange={setReason} />
        <UploadField label="Upload File Pendukung Justifikasi" value={file} onChange={setFile} />
      </Group>
      {picked.length > 0 && <Summary>{plural(picked.length, 'kontrol', 'kontrol')} akan menjadi Out Scope</Summary>}
    </StepDialog>
  )
}

function BudgetDialog({ m, kind, onClose }: DialogProps & { kind: string }) {
  const d = useData()
  const [form, setForm] = useState({ jumlah: '', tipe: '', tanggal: '', catatan: '' })
  const field = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value })
  return (
    <StepDialog
      title={kind === 'rencana' ? 'Create Rencana Anggaran' : 'Create Realisasi Anggaran'}
      onClose={onClose}
      action={kind === 'rencana' ? 'Ok' : 'Simpan'}
      onAction={() => {
        if (!form.tipe || !(+form.jumlah > 0)) return reject('Tipe and Jumlah are required.')
        const userId = currentUser(d).id
        updateMapa(m.id, (rec) => {
          rec.budget ??= { rencana: [], realisasi: [] }
          const entry = { tipe: form.tipe, jumlah: +form.jumlah, tanggal: form.tanggal, catatan: form.catatan }
          if (kind === 'realisasi') rec.budget.realisasi.push({ ...entry, raisedBy: userId })
          else rec.budget.rencana.push(entry)
        })
      }}
    >
      <Group title="Anggaran" description="Jenis dan nilai anggaran.">
        <FormGrid>
          <ChoiceSelect label="Tipe Anggaran" isRequired value={form.tipe} onChange={field('tipe')} options={d.lov.anggaran} />
          <TextField label="Jumlah Anggaran" isRequired size="md" type="number" value={form.jumlah} onChange={field('jumlah')} description="Dalam Rupiah." />
          {kind === 'realisasi' && (
            <TextField label="Tanggal Pemakaian Anggaran" size="md" type="date" value={form.tanggal} onChange={field('tanggal')} />
          )}
        </FormGrid>
      </Group>
      <Group title="Catatan">
        <TextField label="Catatan" rows={3} value={form.catatan} onChange={field('catatan')} />
      </Group>
      {+form.jumlah > 0 && form.tipe && (
        <Summary>
          {kind === 'rencana' ? 'Rencana' : 'Realisasi'} {form.tipe}: {rupiah(+form.jumlah)}
        </Summary>
      )}
    </StepDialog>
  )
}

type AdendumRow = { sebelum: string; usulan: string; alasan: string }

const ADDENDUM_STEPS = ['Pilih perubahan', 'Isi perubahan', 'Review dan ajukan']

function currentValue(m: Mapa, item: string) {
  if (item === 'Jadwal') return `${formatDate(m.start)} – ${formatDate(m.end)}`
  if (item === 'Anggaran') return rupiah((m.budget?.rencana ?? []).reduce((n, r) => n + r.jumlah, 0))
  if (item === 'Jumlah Auditor') return `${(m.team ?? []).length} auditor`
  if (item === 'Ruang Lingkup') return `${m.scope.length} proses, ${m.bps.length} sub-proses`
  return ''
}

function AdendumDialog({ m, onClose }: DialogProps) {
  const d = useData()
  const [at, setAt] = useState(0)
  const [items, setItems] = useState<string[]>(['Jadwal'])
  const [rows, setRows] = useState<Record<string, AdendumRow>>({})
  const nextVersion = Number(m.version) + 1
  const type = addendumType(items)
  const approvers = (d.workflows[type === 'Parameter' ? 'mapa' : 'mapaScope']?.steps ?? []).map((s) => roleOf(d, s.role).name)
  const rowOf = (item: string): AdendumRow => rows[item] ?? { sebelum: currentValue(m, item), usulan: '', alasan: '' }
  const field = (item: string, key: keyof AdendumRow) => (value: string) =>
    setRows((r) => ({ ...r, [item]: { ...rowOf(item), [key]: value } }))
  const table = items.map((item) => ({ item, ...rowOf(item) }))
  const next = () => {
    if (at === 0 && !items.length) return reject('Pick what the addendum changes.')
    if (at === 1) {
      const incomplete = items.filter((i) => !rowOf(i).usulan.trim() || !rowOf(i).alasan.trim())
      if (incomplete.length) return reject(`Fill in the proposed change and the reason for ${incomplete.join(', ')}.`)
    }
    setAt(at + 1)
    return false
  }
  const submit = () => {
    updateMapa(m.id, (rec, data) => {
      rec.versions = [...(rec.versions ?? []), { version: rec.version, kind: rec.kind, status: rec.status, at: nowStamp() }]
      rec.version = Number(rec.version) + 1
      rec.kind = 'Adendum MAPA'
      rec.adendumType = type
      rec.adendumTable = table
      rec.teamBefore = [...(rec.team ?? [])]
      rec.status = 'New'
      rec.step = -1
      pushHistory(
        data,
        rec,
        `Buat Adendum v${rec.version} (${type})`,
        table.map((r) => `${r.item}: ${r.sebelum || '-'} ke ${r.usulan} (${r.alasan})`).join('; '),
      )
    })
    const result = transition('mapa', m.id, 'submit', `Adendum versi ${nextVersion}: ${items.join(', ')}`)
    toast({ tone: 'ok', title: `Adendum versi ${nextVersion} diajukan`, message: result.next ? `Waiting on ${result.next}.` : undefined })
  }
  return (
    <StepDialog
      title={`Ajukan Adendum MAPA (versi ${nextVersion})`}
      description={`Langkah ${at + 1} dari ${ADDENDUM_STEPS.length}: ${ADDENDUM_STEPS[at]}`}
      wide
      onClose={onClose}
      action={at < 2 ? 'Next' : 'Ajukan'}
      onAction={at < 2 ? next : submit}
      onBack={at > 0 ? () => setAt(at - 1) : undefined}
    >
      {at === 0 && (
        <>
          <Group title="Apa yang berubah?" description="MAPA yang sudah disetujui terkunci. Perubahan diajukan sebagai versi baru dan disetujui ulang.">
            <ChoiceChecks label="Yang diubah" choices={[...ADDENDUM_ITEMS]} value={items} onChange={setItems} />
          </Group>
          {items.length > 0 && (
            <Callout>
              Disetujui oleh {approvers.join(', lalu ')}.{' '}
              {type === 'Parameter' ? 'Perubahan jadwal, anggaran atau jumlah auditor naik sampai Internal Audit Head.' : 'Perubahan ruang lingkup cukup sampai Manajer Audit.'}
            </Callout>
          )}
        </>
      )}
      {at === 1 &&
        items.map((item) => (
          <Group key={item} title={item}>
            <FormGrid columns={3}>
              {item === 'Lainnya' ? (
                <TextField label="Sebelumnya" size="md" value={rowOf(item).sebelum} onChange={field(item, 'sebelum')} />
              ) : (
                <LockedValue label="Sebelumnya" reason="Dari MAPA yang berlaku.">
                  {rowOf(item).sebelum || '-'}
                </LockedValue>
              )}
              <TextField label="Usulan perubahan" isRequired size="md" value={rowOf(item).usulan} onChange={field(item, 'usulan')} />
              <TextField label="Alasan" isRequired size="md" value={rowOf(item).alasan} onChange={field(item, 'alasan')} />
            </FormGrid>
          </Group>
        ))}
      {at === 2 && (
        <>
          <AdendumTable rows={table} />
          <Callout>
            Setelah diajukan, adendum menunggu {approvers[0] ?? 'approver'}. Versi {m.version} tetap tersimpan di Riwayat versi.
          </Callout>
          <Gap
            ids="M4-9"
            note="BRI to confirm the drafting role: the BRD has the KTA Inisiator draft the MAPA, the SOP the ATA with KTA review."
          />
        </>
      )}
    </StepDialog>
  )
}
