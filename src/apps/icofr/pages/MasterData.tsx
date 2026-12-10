import { useState } from 'react'
import type { FieldSpec } from '../../../lib/query'
import { Gap } from '../../../components/review/Annotations'
import { DataTable, Muted } from '../../../components/ui/DataTable'
import { DocLink } from '../../../components/ui/Detail'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Callout, Section } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { toast } from '../../../components/ui/Toast'
import { formatDate } from '../../../lib/format'
import { currentRole, roleOf } from '../../../lib/store'
import { store, useData, type Data } from '../data'
import { KESIAPAN_MODES, type KesiapanMode } from '../kesiapan'
import { keyLabel } from '../fieldwork'
import type { Control } from '../data/types'
import { ITGC_SEGMEN, jenisOf } from '../lookups'
import { MasterListPage, MasterRecord, type ListSpec } from '../../../components/master/engine'
import {
  asList,
  controlClass,
  inherentRating,
  lineageLabel,
  controlsOfDivision,
  listed,
  nameOf,
  records,
  rupiahId,
  text,
  type MdKey,
  type MdRecord,
} from './master/shared'

export { MasterRecord }

const STATEMENT_GROUPS: Record<string, string> = { BS: 'Balance Sheet', PL: 'Profit and Loss', 'Off-BS': 'Off-Balance Sheet' }

const MD_ORDER: MdKey[] = ['bc', 'sc', 'bp', 'risk', 'ctl', 'fsli', 'it', 'div', 'uk', 'user']

function LibraryTab({ d }: { d: Data }) {
  const t = d.lov.icofrSiklus ?? []
  const [n, r] = useState(t[0] ?? '')
  const i = d.controls.filter((e) => !e.additional && e.siklus === n)
  const risks = d.risks ?? []
  const o = (d.processSummary ?? []).find((e) => e.siklus === n)
  const s = (d.fsli ?? []).slice().sort((e, t) => Object.keys(STATEMENT_GROUPS).indexOf(e.group ?? '') -
    Object.keys(STATEMENT_GROUPS).indexOf(t.group ?? ''))
  const c = [...new Set(i.map((e) => e.proses ?? '-'))]
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <div className="max-w-80">
        <Select
          label="Segmen"
          size="md"
          items={t.map((e) => ({ id: e, label: e }))}
          value={n}
          onChange={(e) => r(String(e ?? ''))}
        />
      </div>
      <Section title={`Process Summary (${n})`}>
        {o
          ? (
            <FieldGrid
              columns="auto"
              fields={[
                { label: 'Cakupan', value: o.segmen },
                { label: 'Performance Materiality', value: o.pm ? rupiahId(o.pm) : 'Tidak berlaku (ITGC)' },
                { label: 'Departemen terlibat', full: true, value: o.depts.map(nameOf(d, 'divisi')).join(', ') },
                { label: 'Sistem yang dipakai', full: true, value: o.systems.map(nameOf(d, 'itAssets')).join(', ') },
              ]}
            />
          )
          : <Callout>Belum ada Process Summary untuk segmen ini.</Callout>}
      </Section>
      {c.map((t) => (
        <Section key={t} title={`Proses: ${t}`}>
          <DataTable
            label={`Kontrol ${t}`}
            rowKey={(e) => e.id}
            rows={i.filter((e) => (e.proses ?? '-') === t)}
            columns={[
              { id: 'sub', header: 'Subproses', cell: (e) => e.subproses ?? '-' },
              {
                id: 'rcm',
                header: 'Kode RCM ICoFR',
                nowrap: true,
                cell: (e) => <DocLink href={`/icofr/ref/ctl/${e.id}`}>{e.rcmCode ?? e.id}</DocLink>,
              },
              { id: 'name', header: 'Kontrol', cell: (e) => e.name },
              {
                id: 'risk',
                header: 'Risiko',
                cell: (e) => (e.risks ?? [e.risk]).map((e) => risks.find((t) => t.id === e)?.rcmCode ?? e).join(', '),
              },
              { id: 'cls', header: 'Klasifikasi', cell: (t) => <StatusPill label={controlClass(d, t)} tone="teal" size="sm" /> },
              { id: 'bpa', header: 'Lineage BPA (IRMS, read only)', cell: (t) => lineageLabel(d, t.bp) },
            ]}
          />
        </Section>
      ))}
      {!c.length && <Callout>Belum ada kontrol di segmen {n}.</Callout>}
      <Section title="Akun dan FSLI">
        <DataTable
          label="Pohon FSLI"
          rowKey={(e) => e.id}
          rows={s}
          columns={[
            { id: 'grp', header: 'Kelompok', cell: (e) => STATEMENT_GROUPS[e.group ?? ''] ?? e.group ?? '-' },
            {
              id: 'fsli',
              header: 'FSLI',
              cell: (e) => <DocLink href={`/icofr/ref/fsli/${e.id}`}>{`${e.id} ${e.name}`}</DocLink>,
            },
            { id: 'gl', header: 'Akun GL', cell: (e) => (e.glAccounts ?? []).map((e) => e.gl).join(', ') || '-' },
            {
              id: 'sig',
              header: 'Akun signifikan',
              cell: (e) => (
                <StatusPill label={e.significant ?? '-'} tone={e.significant === 'Ya' ? 'blue' : 'grey'} size="sm" />
              ),
            },
            { id: 'in', header: `In-scope ${n}`, cell: (e) => (e.inScope ?? []).includes(n) ? 'Ya' : '-' },
          ]}
        />
      </Section>
    </div>
  )
}


const LIBRARY_TAB = 'lib'

const NOTES: Partial<Record<MdKey, ['info' | 'warn', string]>> = {
  bp: [
    'info',
    'Hierarki mengikuti RCM BRI per segmen: Segmen, Proses, Sub-proses, Risiko, lalu Kontrol. BRD memakai Business Cycle, Sub-Cycle, dan Business Process.',
  ],
  risk: [
    'info',
    'Risiko ICoFR memakai satu Penilaian Risiko (Rendah, Sedang, Tinggi); dampak dan kemungkinan hanya diisi untuk risiko di luar ICoFR. Kategori mengikuti 8 kategori OJK dan 7 jenis kejadian kerugian.',
  ],
  ctl: [
    'info',
    'Klasifikasi (ICOFR, ITGC, ITAC, Non-ICOFR) diturunkan dari ICOFR Risk, level, dan sifat kontrol. Field yang tidak berlaku disembunyikan.',
  ],
  fsli: ['warn', 'Nama FSLI dan akun GL tidak tersedia di BRD maupun SOP; daftar ini ilustrasi.'],
  user: ['warn', 'Sumber identitas (HRIS menurut BRD, BRISTARS menurut SOP) belum ditetapkan.'],
}

const TAB_GAPS: Partial<Record<MdKey, Array<[string, string]>>> = {
  bp: [
    [
      'BRD-MD-3',
      'Sub-proses to Risiko is many-to-many now. Whether a Proses or Sub-proses may sit under more than one parent is for BRI to confirm; the prototype keeps one parent.',
    ],
  ],
  ctl: [
    [
      'C3',
      'The ITGC control under an ITAC prefix is fixed. Segment codes outside the SOP table (SIM, TRF, TF, LK, GL, TRS, AT) wait for the full SOP segment list.',
    ],
  ],
  user: [],
}

const SOURCE_LABELS: Record<string, string> = { IRMS: 'IRMS (sistem of record RCL)', 'Sistem eksternal': 'sistem eksternal', HRIS: 'HRIS' }

const ratingTone = (e: string) => /Tinggi|High/.test(e) ? 'red' : /Sedang|Moderate/.test(e) ? 'amber' : 'green'

function AssertionPills({ list, map }: { list: unknown; map: Array<string | [string, string]> }) {
  const codes = asList<string>(list)
  return codes.length ? (
    <span className="inline-flex flex-wrap gap-1">
      {codes.map((code) => {
        const match = map.find((m) => Array.isArray(m) && m[0] === code)
        return (
          <span key={code} title={Array.isArray(match) ? match[1] : code}>
            <StatusPill label={code} tone="blue" size="sm" />
          </span>
        )
      })}
    </span>
  ) : (
    <>-</>
  )
}

const yesNoPill = (e: unknown) => e ? <StatusPill label={String(e)} tone={e === 'Ya' || e === 'Y' ? 'green' : 'grey'} size="sm" /> : '-'

function masterLists(e: Data): Record<MdKey, ListSpec> {
  const t = e.lov
  const divisionName = nameOf(e, 'divisi')
  const field = (
    k: string,
    label: string,
    get: string | ((rec: MdRecord) => unknown),
    type: FieldSpec<MdRecord>['type'] = 'text',
    extra: Partial<FieldSpec<MdRecord>> = {},
  ): FieldSpec<MdRecord> => ({ k, label, type, get: typeof get == 'string' ? (rec) => rec[get] : get, ...extra })
  const common = [
    field('nomor', 'Nomor', 'nomor'),
    field('aktif', 'Status Aktif', (rec) => rec.active ?? 'Aktif', 'enum', { tone: (v) => (v === 'Aktif' ? 'green' : 'grey') }),
    field('status', 'Approval', 'status', 'enum'),
  ]
  const teal = { tone: () => 'teal' as const }
  const controlCount = (test: (rec: MdRecord) => boolean) => listed(e, 'controls').filter(test).length
  return {
    bc: {
      noun: ['segmen', 'segmen'],
      title: 'name',
      sub: 'desc',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama Segmen', 'name'),
        field('desc', 'Deskripsi', 'desc'),
        field('owner', 'Pemilik Segmen', 'owner', 'enum'),
        field('sc', 'Proses', (t) => e.subCycles.filter((e) => e.bc === t.id).length, 'number'),
        ...common,
      ],
      cols: [
        { h: 'Jenis', f: (t) => (t.id === ITGC_SEGMEN ? 'ITGC' : 'PLC, ITAC') },
        { h: 'RCM', f: (t) => <>{text(t.rcmNomor) || '-'}<Muted>{t.rcmTanggal ? formatDate(text(t.rcmTanggal)) : ''}</Muted></> },
        { h: 'Proses', f: (t) => e.subCycles.filter((e) => e.bc === t.id).length },
      ],
    },
    sc: {
      noun: ['proses', 'proses'],
      title: 'name',
      quick: 'bc',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Proses', 'name'),
        field('bc', 'Segmen', 'bc', 'enum', { fmt: (t) => nameOf(e, 'businessCycles')(t) }),
        field('owner', 'Owner', 'owner', 'enum'),
        ...common,
      ],
      cols: [
        { h: 'Segmen', f: (t) => nameOf(e, 'businessCycles')(t.bc) },
        { h: 'Owner', f: (e) => text(e.owner) },
        { h: 'Sub-proses', f: (t) => records(e, 'businessProcesses').filter((e) => e.sc === t.id).length },
      ],
    },
    bp: {
      noun: ['sub-proses', 'sub-proses'],
      title: 'name',
      pins: ['sc'],
      tags: ['bc'],
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Sub-proses', 'name'),
        field('sc', 'Proses', 'sc', 'enum', { fmt: (t) => nameOf(e, 'subCycles')(t) }),
        field(
          'bc',
          'Segmen',
          (t) => e.subCycles.find((e) => e.id === t.sc)?.bc ?? null,
          'enum',
          { fmt: (t) => nameOf(e, 'businessCycles')(t) },
        ),
        field('unit', 'Business Unit', 'businessUnit', 'enum', { fmt: divisionName }),
        field('sig', 'Signifikan', 'significant', 'enum'),
        field('aplikasi', 'Aplikasi', 'apps', 'enum', { fmt: (t) => nameOf(e, 'itAssets')(t) }),
        ...common,
      ],
      cols: [
        { h: 'Proses', f: (t) => nameOf(e, 'subCycles')(t.sc) },
        { h: 'Business Unit', f: (e) => divisionName(e.businessUnit) },
        { h: 'Risiko', f: (t) => records(e, 'risks').filter((e) => asList(e.bps).includes(t.id)).length },
        { h: 'Signifikan', f: (e) => yesNoPill(e.significant) },
      ],
    },
    risk: {
      noun: ['risk', 'risks'],
      title: 'desc',
      sub: (t) => asList(t.bps).map((t) => nameOf(e, 'businessProcesses')(t)).join('; '),
      quick: 'penilaian',
      pins: ['kategori'],
      fields: [
        field('kode', 'Kode', 'id'),
        field('risiko', 'Pernyataan risiko', 'desc'),
        field('bp', 'Sub-proses', 'bps', 'enum', { fmt: (t) => nameOf(e, 'businessProcesses')(t) }),
        field('kategori', 'Kategori', 'category', 'enum'),
        field('loss', 'Jenis kejadian kerugian', 'lossEvent', 'enum'),
        field('icofr', 'ICOFR Risk', 'icofrRisk', 'enum', teal),
        field(
          'penilaian',
          'Penilaian',
          (e) => e.rating ?? inherentRating(Number(e.inhImpact), Number(e.inhLikelihood)),
          'enum',
          { tone: (e) => ratingTone(String(e)), order: ['Tinggi', 'Sedang', 'Rendah'] },
        ),
        field('fraud', 'Fraud Risk', 'fraudRisk', 'enum'),
        field('owner', 'Risk Owner', 'riskOwner', 'enum'),
        ...common,
      ],
      cols: [
        { h: 'Kategori', f: (e) => <>{text(e.category)}<Muted>{text(e.lossEvent)}</Muted></> },
        {
          h: 'ICOFR Risk',
          f: (e) => <StatusPill label={e.icofrRisk === 'N' ? 'Non-ICOFR' : 'ICOFR'} tone="teal" size="sm" />,
        },
        {
          h: 'Penilaian',
          f: (e) => {
            const t = text(e.rating) || `Inherent ${inherentRating(Number(e.inhImpact), Number(e.inhLikelihood))}`
            return <StatusPill label={t} tone={ratingTone(t)} size="sm" />
          },
        },
        { h: 'Fraud', f: (e) => yesNoPill(e.fraudRisk) },
      ],
    },
    ctl: {
      noun: ['control', 'controls'],
      title: 'name',
      sub: 'owner',
      quick: 'lingkup',
      pins: ['frekuensi'],
      tags: ['key'],
      fields: [
        field('kode', 'Kode', 'id'),
        field('rcm', 'Kode RCM ICoFR', 'rcmCode'),
        field('name', 'Kontrol', 'name'),
        field('owner', 'Owner', 'owner', 'enum'),
        field('sifat', 'Sifat', 'nature', 'enum'),
        field('tipe', 'Tipe', 'type', 'enum'),
        field('frekuensi', 'Frekuensi', 'frequency', 'enum'),
        field('asersi', 'Asersi', 'assertions', 'enum', {
          fmt: (e) => t.assertions.find((t) => Array.isArray(t) && t[0] === e)?.[1] ?? String(e),
        }),
        field('lingkup', 'Klasifikasi', (t) => controlClass(e, t), 'enum', teal),
        field('level', 'Level', 'level', 'enum'),
        field('key', 'Key Control', (e) => keyLabel(text(e.key)), 'enum'),
        field('perubahan', 'Status perubahan', 'changeStatus', 'enum'),
        field('rr', 'Tingkat Risiko Pengendalian', 'riskRating', 'enum', { tone: (e) => ratingTone(String(e)) }),
        field('siklus', 'Segmen', 'siklus', 'enum'),
        field('jenis', 'Jenis Pengendalian', (t) => jenisOf(e, t as unknown as Control), 'enum', teal),
        ...common,
      ],
      cols: [
        { h: 'Sifat / Tipe', f: (e) => <>{text(e.nature)}<Muted>{text(e.type)}</Muted></> },
        { h: 'Frekuensi', f: (e) => text(e.frequency) },
        { h: 'Asersi', f: (e) => <AssertionPills list={e.assertions} map={t.assertions} /> },
        {
          h: 'Klasifikasi',
          f: (t) => (
            <span className="inline-flex flex-wrap gap-1">
              <StatusPill label={controlClass(e, t)} tone="teal" size="sm" />
              <StatusPill label={text(t.level)} tone="grey" size="sm" />
            </span>
          ),
        },
        {
          h: 'Kode RCM',
          f: (e) => <span className="font-sans tracking-[.03em] text-14 text-ink">{text(e.rcmCode) || '-'}</span>,
        },
      ],
    },
    fsli: {
      noun: ['line item', 'line items'],
      title: 'name',
      quick: 'kelompok',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Financial Statement Line Item', 'name'),
        field('kelompok', 'Kelompok', 'group', 'enum', { tone: () => 'blue' }),
        field('bs', 'Impact Balance Sheet', 'bs', 'enum'),
        field('pl', 'Impact Profit and Loss', 'pl', 'enum'),
        field('sig', 'Signifikan', 'significant', 'enum'),
        field('kontrol', 'Kontrol terkait', (e) => controlCount((t) => asList(t.fsli).includes(e.id)), 'number'),
        ...common,
      ],
      cols: [
        { h: 'Impact BS / PL', f: (e) => `${text(e.bs)} / ${text(e.pl)}` },
        { h: 'Signifikan', f: (e) => yesNoPill(e.significant) },
        { h: 'Akun GL', f: (e) => asList(e.glAccounts).length },
        { h: 'Kontrol terkait', f: (e) => controlCount((t) => asList(t.fsli).includes(e.id)) },
      ],
    },
    it: {
      noun: ['IT asset', 'IT assets'],
      title: 'name',
      quick: 'kelas',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('kelas', 'Tipe IT Asset', 'assetClass', 'enum', { tone: () => 'blue' }),
        field('tipe', 'Tipe Non-aplikasi', 'nonAppType', 'enum'),
        field('customer', 'Customer Impacting', 'customerImpacting', 'enum'),
        field('sig', 'Signifikan', 'significant', 'enum'),
        field('owner', 'Owner', 'owner', 'enum'),
        ...common,
      ],
      cols: [
        { h: 'Tipe', f: (e) => text(e.nonAppType) || text(e.assetClass) },
        { h: 'Customer Impacting', f: (e) => yesNoPill(e.customerImpacting) },
        { h: 'Signifikan', f: (e) => yesNoPill(e.significant) },
        { h: 'Owner', f: (e) => text(e.owner) },
      ],
    },
    div: {
      noun: ['division', 'divisions'],
      title: 'name',
      quick: 'tipe',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('tipe', 'Tipe', 'type', 'enum'),
        field('pic', 'PIC', 'pic', 'enum'),
        field('uk', 'Unit Kerja', (t) => records(e, 'unitKerja').filter((e) => e.parent === t.id).length, 'number'),
        ...common,
      ],
      cols: [
        { h: 'Tipe', f: (e) => text(e.type) },
        { h: 'PIC', f: (e) => text(e.pic) },
        { h: 'Unit Kerja', f: (t) => records(e, 'unitKerja').filter((e) => e.parent === t.id).length },
        { h: 'Kontrol', f: (t) => controlsOfDivision(e, t.id).length },
      ],
    },
    uk: {
      noun: ['unit', 'units'],
      title: 'name',
      quick: 'tipe',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Unit Kerja', 'name'),
        field('tipe', 'Tipe', 'type', 'enum'),
        field('induk', 'Divisi / Kantor Wilayah', 'parent', 'enum', { fmt: divisionName }),
        field('manager', 'Business Unit Manager', 'manager', 'enum'),
        ...common,
      ],
      cols: [
        { h: 'Tipe', f: (e) => text(e.type) },
        { h: 'Divisi / Kantor Wilayah', f: (e) => divisionName(e.parent) },
        { h: 'Kontrol', f: (e) => controlCount((t) => asList(t.unitKerja).includes(e.id)) },
      ],
    },
    user: {
      noun: ['user', 'users'],
      title: 'name',
      sub: 'jabatan',
      quick: 'lini',
      pins: ['peran'],
      avatar: true,
      fields: [
        field('id', 'ID', 'id'),
        field('nip', 'Kode User', 'nip'),
        field('name', 'Nama', 'name'),
        field('jabatan', 'Jabatan', 'jabatan'),
        field('unit', 'Unit', 'unit', 'enum'),
        field(
          'peran',
          'Peran AMS',
          (e) => e.role === 'ATA2' ? 'ATA' : e.role,
          'enum',
          { fmt: (t) => roleOf(e, String(t)).name },
        ),
        field(
          'lini',
          'Lini',
          (t) => roleOf(e, t.role === 'ATA2' ? 'ATA' : String(t.role)).lini,
          'enum',
          { tone: () => 'blue' },
        ),
        ...common,
      ],
      cols: [
        { h: 'Unit', f: (e) => text(e.unit) },
        { h: 'Peran AMS', f: (t) => t.role === 'ATA2' ? 'Anggota Tim Audit (ATA)' : roleOf(e, String(t.role)).name },
      ],
    },
  }
}


function KesiapanModeSetting() {
  const d = useData()
  const mode = KESIAPAN_MODES.find((m) => m.id === d.settings.kesiapanMode) ?? KESIAPAN_MODES[0]
  const change = (id: KesiapanMode) => {
    if (currentRole(d) !== 'ADM') return toast({ tone: 'err', message: 'Only the Admin BRISMA changes the readiness mode. Switch role in the top bar.' })
    store.update((x) => {
      x.settings.kesiapanMode = id
    })
    toast({ tone: 'ok', message: `Kesiapan uji now follows ${KESIAPAN_MODES.find((m) => m.id === id)?.label}.` })
  }
  return (
    <Section
      title="Mode kesiapan uji"
      actions={
        <Gap
          ids="SR500-KEY"
          note="Design decision: SR 500 Danantara requires every key control to be tested, and the RCM lists key controls only, so SR 500 is the default mode. The checklist mode keeps the MAPA 3.5 guide decision table."
        />
      }
    >
      <div className="max-w-80">
        <Select
          label="Kesiapan uji mengikuti"
          size="md"
          items={KESIAPAN_MODES.map((m) => ({ id: m.id, label: m.label }))}
          value={mode.id}
          onChange={(v) => change(String(v) as KesiapanMode)}
          description={mode.description}
        />
      </div>
    </Section>
  )
}

export function MasterData() {
  return (
    <>
      <MasterListPage
        order={MD_ORDER}
        lists={masterLists}
        notes={NOTES}
        tabGaps={TAB_GAPS}
        sourceLabel={(e) => SOURCE_LABELS[e] ?? e}
        headGap={<Gap
          ids="BRD-MD-1"
          note="BRI must confirm whether BRISMA maintains master data or only reads it from IRMS and HR. The forms, Lookup mappings, deactivation and approval here follow the BRD; the sync button simulates the read-only option."
        />}
        extraTab={{
          id: LIBRARY_TAB,
          label: 'Library ICoFR',
          sub: 'Library ICoFR: Segmen, Proses, Sub-proses (RCM) dengan lineage BPA dari IRMS, dan Process Summary per segmen',
          render: (e: Data) => <LibraryTab d={e} />,
        }}
      />
      <div className="pt-6">
        <KesiapanModeSetting />
      </div>
    </>
  )
}

