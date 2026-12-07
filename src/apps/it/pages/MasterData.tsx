import { Gap } from '../../../components/review/Annotations'
import { MasterListPage, MasterRecord, type ListSpec } from '../../../components/master/engine'
import type { FieldSpec } from '../../../lib/query'
import { nameOf, text } from '../../../lib/records'
import type { Tone } from '../../../lib/tones'
import type { MdRecord } from '../../../components/master/config'
import type { Data } from '../data'
import { MASTER_ORDER, asList } from '../masterData'

export { MasterRecord }

const residualTone = (value: unknown): Tone =>
  /Sangat Tinggi|Tinggi/.test(text(value)) ? 'red' : /Menengah/.test(text(value)) ? 'amber' : 'green'

function field(
  k: string,
  label: string,
  get: string | ((rec: MdRecord) => unknown),
  type: FieldSpec<MdRecord>['type'] = 'text',
  extra: Partial<FieldSpec<MdRecord>> = {},
): FieldSpec<MdRecord> {
  return { k, label, type, get: typeof get == 'string' ? (rec) => rec[get] : get, ...extra }
}

function masterLists(d: Data): Record<string, ListSpec> {
  const common = [
    field('nomor', 'Nomor', 'nomor'),
    field('aktif', 'Status Aktif', (rec) => rec.active ?? 'Aktif', 'enum', { tone: (v) => (v === 'Aktif' ? 'green' : 'grey') }),
    field('status', 'Approval', 'status', 'enum'),
    field('source', 'Sumber', 'source', 'enum', { tone: () => 'teal' }),
  ]
  const names = (coll: string) => (ids: unknown) => asList(ids).map(nameOf(d, coll)).join(', ') || '-'
  return {
    risk: {
      noun: ['risiko', 'risiko'],
      title: 'name',
      sub: 'desc',
      quick: 'residual',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama Risiko', 'name'),
        field('category', 'Risk Category', 'category', 'enum'),
        field('domain', 'Digital Risk Domain', 'digitalDomain', 'enum'),
        field('residual', 'Residual Risk', 'residualRisk', 'enum', { tone: residualTone }),
        ...common,
      ],
      cols: [
        { h: 'Category', f: (rec) => text(rec.category) },
        { h: 'Inherent', f: (rec) => text(rec.inherentRisk) },
        { h: 'Kontrol', f: (rec) => asList(rec.controls).length },
      ],
    },
    ctl: {
      noun: ['kontrol', 'kontrol'],
      title: 'name',
      sub: 'desc',
      quick: 'scope',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama Kontrol', 'name'),
        field('scope', 'Kelas Ruang Lingkup', 'scope', 'enum', { tone: () => 'blue' }),
        field('area', 'Area ITGC', 'itgcArea', 'enum'),
        field('nature', 'Sifat Kontrol', 'nature', 'enum'),
        field('key', 'Key Control', 'key', 'enum'),
        field('freq', 'Frekuensi', 'freq', 'enum'),
        ...common,
      ],
      cols: [
        { h: 'Area', f: (rec) => text(rec.itgcArea) || text(rec.autoType) || '-' },
        { h: 'Frekuensi', f: (rec) => text(rec.freq) },
        { h: 'Unit Kerja', f: (rec) => names('unitKerja')(rec.units) },
      ],
    },
    bp: {
      noun: ['business process', 'business processes'],
      title: 'name',
      sub: 'desc',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('owner', 'Owner', 'owner', 'enum'),
        field('max', 'Residual Maksimum', 'maxResidual', 'enum', { tone: residualTone }),
        ...common,
      ],
      cols: [
        { h: 'Owner', f: (rec) => text(rec.owner) },
        { h: 'IT Asset', f: (rec) => names('itAssets')(rec.assets) },
      ],
    },
    user: {
      noun: ['user', 'users'],
      title: 'name',
      sub: 'unit',
      avatar: true,
      fields: [
        field('kode', 'Kode User', 'id'),
        field('name', 'Nama', 'name'),
        field('unit', 'Unit Kerja', 'unit', 'enum'),
        field('menus', 'Menu', (rec) => asList(rec.menus), 'enum'),
        ...common,
      ],
      cols: [{ h: 'Menu', f: (rec) => asList(rec.menus).join(', ') }],
    },
    it: {
      noun: ['IT asset', 'IT assets'],
      title: 'name',
      sub: 'desc',
      quick: 'type',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('type', 'Tipe IT Asset', 'itType', 'enum', { tone: () => 'blue' }),
        field('customer', 'Customer Impacting', 'customer', 'enum'),
        ...common,
      ],
      cols: [
        { h: 'Tipe', f: (rec) => text(rec.nonAppType) || text(rec.itType) },
        { h: 'Pemilik', f: (rec) => text(rec.owner) },
      ],
    },
    reg: {
      noun: ['regulasi', 'regulasi'],
      title: 'name',
      sub: 'desc',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('year', 'Tahun', 'year', 'number'),
        ...common,
      ],
      cols: [
        { h: 'Tahun', f: (rec) => text(rec.year) },
        { h: 'Business Process', f: (rec) => names('businessProcesses')(rec.bps) },
      ],
    },
    kbj: {
      noun: ['kebijakan', 'kebijakan'],
      title: 'name',
      sub: 'desc',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('year', 'Tahun', 'year', 'number'),
        ...common,
      ],
      cols: [{ h: 'Tahun', f: (rec) => text(rec.year) }],
    },
    hom: {
      noun: ['kelompok homogen', 'kelompok homogen'],
      title: 'name',
      sub: 'desc',
      fields: [field('kode', 'Kode', 'id'), field('name', 'Nama', 'name'), ...common],
      cols: [{ h: 'IT Asset', f: (rec) => names('itAssets')(rec.assets) }],
    },
    uk: {
      noun: ['unit kerja', 'unit kerja'],
      title: 'name',
      sub: 'desc',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('owner', 'Control Owner', 'controlOwner', 'enum'),
        ...common,
      ],
      cols: [
        { h: 'Divisi', f: (rec) => names('divisi')(rec.divs) },
        { h: 'Control Owner', f: (rec) => text(rec.controlOwner) },
      ],
    },
    div: {
      noun: ['divisi / kantor cabang', 'divisi / kantor cabang'],
      title: 'name',
      sub: 'desc',
      fields: [
        field('kode', 'Kode', 'id'),
        field('name', 'Nama', 'name'),
        field('pic', 'PIC', 'pic', 'enum'),
        ...common,
      ],
      cols: [{ h: 'PIC', f: (rec) => text(rec.pic) }],
    },
  }
}

const NOTES: Partial<Record<string, ['info' | 'warn', string]>> = {
  risk: [
    'info',
    'Risiko diterima dari IRMS. Penilaian risiko diisi sistem Lini 2; rating inherent dan residual di sini ilustrasi, karena BRD tidak memberi rumusnya.',
  ],
  ctl: [
    'info',
    'Kontrol diterima dari IRMS. Bagian "Atribut dari SOP" berisi field yang dibutuhkan SOP tetapi tidak ada di BRD, sampai BRI memutuskan.',
  ],
  it: ['warn', 'Menurut BRD, IT Asset hanya dibuat di sistem sumber. Tombol Add tetap ada untuk reviu prototipe.'],
  user: ['warn', 'BRD tidak mengenal peran (ATA, KTA, MA); matriks akses per menu dan otoritas saja.'],
  hom: [
    'info',
    'SOP Modul 4 menilai homogenitas per populasi saat pengujian, dengan enam faktor. Daftar ini hanya alat bantu.',
  ],
}

const TAB_GAPS: Partial<Record<string, Array<[string, string]>>> = {
  risk: [
    [
      '8MD-1',
      'Risks arrive from IRMS and carry their source; the BRISMA Admin can still edit, as the BRD writes, until BRI answers.',
    ],
  ],
  ctl: [
    ['8MD-1', 'Controls arrive from IRMS and carry their source.'],
    ['8MD-16', 'Sifat Kontrol has the SOP five values; the BRD Desain Kontrol keeps its two.'],
    ['8MD-15', 'Kelas Ruang Lingkup and Area ITGC are added from the SOP.'],
  ],
  hom: [['8MD-34', 'The groups stay an aid to the auditor; the per-test judgement comes with the KKPA in step 6.']],
}

export function MasterData() {
  return (
    <MasterListPage
      order={MASTER_ORDER}
      lists={masterLists}
      notes={NOTES}
      tabGaps={TAB_GAPS}
      headGap={<Gap ids="8MD-2" note="Every change goes to the Reviewer & Approver BRISMA, as the BRD writes." />}
    />
  )
}
