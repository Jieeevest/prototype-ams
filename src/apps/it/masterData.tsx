import type { Entity, FieldDef, MapDef, MasterDataConfig, MdRecord, Opt } from '../../components/master/config'
import { text } from '../../lib/records'
import { collection } from '../../lib/store'
import type { Data } from './data'

type Field = FieldDef<Data>
type MapSpec = MapDef<Data>
type ItEntity = Entity<Data>

export const asList = (value: unknown) => (Array.isArray(value) ? (value as string[]) : [])

const RISK_CATEGORIES = [
  'Risiko Operasional',
  'Risiko Reputasi',
  'Risiko Kepatuhan',
  'Risiko Finansial',
  'Risiko CIA',
  'Risiko HSE',
]

const DIGITAL_DOMAINS = [
  'Strategic and Compliance Risk',
  'Workforce Risk',
  'Third-party Risk',
  'Emerging Technology Risk',
]

export const RISK_SCALE = ['Sangat Ringan', 'Ringan', 'Menengah', 'Tinggi', 'Sangat Tinggi']

const RESPONSE_TYPES = ['Avoid', 'Accept', 'Reduce', 'Share', 'Transfer']

const CONTROL_FREQUENCIES = ['Ad hoc', 'Tahunan', 'Triwulanan', 'Bulanan', 'Mingguan', 'Harian', 'Beberapa kali per hari']

const COSO_COMPONENTS = [
  'Control Activity',
  'Control Environment',
  'Information & Communication',
  'Monitoring Activity',
  'Risk Assessment',
]

const COBIT_REFERENCES = [
  'APO09',
  'APO10',
  'APO13',
  'BAI02',
  'BAI03',
  'BAI04',
  'BAI06',
  'BAI07',
  'BAI10',
  'DSS01',
  'DSS02',
  'DSS03',
  'DSS04',
  'DSS05',
  'DSS06',
]

const CONTROL_NATURES = ['Manual', 'Otomatis', 'ITDM - EUC', 'ITDM - IPE', 'MRC']

const AUTOMATED_TYPES = ['Automated Control', 'Automated Calculation', 'Restricted Access', 'Interface']

const CONTROL_SCOPES = ['ICOFR', 'ITGC', 'ITAC', 'Non-ICOFR']

const ITGC_AREAS = ['Program Development', 'Program Changes', 'Computer Operations', 'Access to Program and Data']

const NON_APP_TYPES = [
  'Infrastruktur - Main Site - Data Center',
  'Infrastruktur - Backup Site - Data Center',
  'Infrastruktur - Offsite - Data Center (ODC)',
  'Infrastruktur - Main Site - Satellite / PSCF',
  'Infrastruktur - Backup Site - Satellite / BSCF',
  'Infrastruktur Unit Kerja',
  'Data / Informasi',
  'Hardware / Perangkat Keras',
  'Software / Perangkat Lunak',
  'Service / Business Process',
  'People / Sumber Daya Manusia',
  'Fasilitas Pengolah Informasi',
  'Fasilitas Pendukung',
]

const MENUS = ['Audit Universe', 'PAT', 'MAPA', 'KKPA', 'KKPT', 'LHA', 'RPM', 'Master Data']

const AUTHORITIES = ['Create', 'Read', 'Update', 'Delete']

export const MASTER_ORDER = ['risk', 'ctl', 'bp', 'user', 'it', 'reg', 'kbj', 'hom', 'uk', 'div']

const YES_NO = ['Ya', 'Tidak']

const dash = (value: unknown) => text(value) || '-'

const nomorField: Field = {
  k: 'nomor',
  label: 'Nomor',
  kind: 'text',
  auto: true,
  view: (rec) => `${text(rec.nomor) || '-'} · otomatis`,
}

const codeField = (label = 'Kode'): Field => ({ k: 'id', label, kind: 'text', auto: true })

const activeField: Field = {
  k: 'active',
  label: 'Status',
  kind: 'text',
  auto: true,
  view: (rec) => (rec.pendingActive ? `${text(rec.active)} (menunggu ${text(rec.pendingActive)})` : text(rec.active) || 'Aktif'),
}

const nameField = (label: string, ext = true): Field => ({ k: 'name', label, kind: 'text', required: true, ext })

const descField = (label = 'Deskripsi', ext = false): Field => ({
  k: 'desc',
  label,
  kind: 'area',
  required: true,
  full: true,
  ext,
})

const selectField = (k: string, label: string, options: Opt[], extra: Partial<Field> = {}): Field => ({
  k,
  label,
  kind: 'select',
  opts: () => options,
  ...extra,
})

const userNames = (d: Data) => d.users.map((user) => user.name)

const userField = (k: string, label: string, extra: Partial<Field> = {}): Field => ({
  k,
  label,
  kind: 'select',
  opts: userNames,
  ...extra,
})

const unitNames = (d: Data) => collection(d, 'unitKerja').map((unit) => text(unit.name))

const autoField = (k: string, label: string, view?: (rec: MdRecord) => string): Field => ({
  k,
  label,
  kind: 'text',
  auto: true,
  view: view ?? ((rec) => dash(rec[k])),
})

function ownMap(title: string, target: string, key: string, extra: Partial<MapSpec> = {}): MapSpec {
  return {
    title,
    target,
    get: (_d, rec) => asList(rec[key]),
    set: (_d, rec, ids) => {
      rec[key] = ids
    },
    ...extra,
  }
}

function reverseMap(title: string, target: string, coll: string, key: string, extra: Partial<MapSpec> = {}): MapSpec {
  return {
    title,
    target,
    get: (d, rec) =>
      collection<MdRecord>(d, coll)
        .filter((r) => asList(r[key]).includes(rec.id))
        .map((r) => r.id),
    ...extra,
  }
}

const mapRequired = () => true

const childGroup = (label: string, rec: MdRecord, key: string) => ({ label, ids: asList(rec[key]) })

function buildEntities(): Record<string, ItEntity> {
  return {
    risk: {
      key: 'risk',
      coll: 'risks',
      title: 'Risiko',
      brd: 'BRD Audit TI 08 MD Risiko',
      sop: 'RCL SOP Modul 6',
      prefix: 'RSK',
      source: 'IRMS',
      sections: [
        {
          title: 'Informasi Risiko',
          fields: [
            nomorField,
            codeField('Kode Risiko'),
            activeField,
            nameField('Nama Risiko'),
            descField('Deskripsi Risiko', true),
            selectField('unit', 'Business Unit', [], { opts: unitNames, required: true }),
            userField('owner', 'Business Unit Risk Owner', { required: true }),
            userField('riskManager', 'Risk Manager', { required: true }),
          ],
        },
        {
          title: 'Analisis Risiko',
          fields: [
            { k: 'vul1', label: 'Risk Vulnerability Level 1', kind: 'text', ext: true },
            { k: 'vul2', label: 'Risk Vulnerability Level 2', kind: 'text', ext: true },
            { k: 'vul3', label: 'Risk Vulnerability Level 3', kind: 'text', ext: true },
            { k: 'cause', label: 'Risk Vulnerability (Penyebab)', kind: 'area', full: true, ext: true },
            { k: 'impact', label: 'Risk Impact', kind: 'area', full: true, ext: true },
            selectField('category', 'Risk Category', RISK_CATEGORIES, { ext: true }),
            selectField('digitalDomain', 'Digital Risk Domain', DIGITAL_DOMAINS, { ext: true }),
          ],
        },
        {
          title: 'Penilaian Risiko (dari sistem Lini 2)',
          fields: [
            selectField('inhLikelihood', 'Inherent Likelihood', RISK_SCALE, { ext: true, required: true }),
            selectField('inhImpact', 'Inherent Impact', RISK_SCALE, { ext: true, required: true }),
            { k: 'inhJust', label: 'Justifikasi Inherent', kind: 'area', full: true, ext: true, required: true },
            selectField('resLikelihood', 'Residual Likelihood', RISK_SCALE, { ext: true, required: true }),
            selectField('resImpact', 'Residual Impact', RISK_SCALE, { ext: true, required: true }),
            { k: 'resJust', label: 'Justifikasi Residual', kind: 'area', full: true, ext: true, required: true },
            autoField('inherentRisk', 'Inherent Risk', (rec) => `${dash(rec.inherentRisk)} · ilustrasi`),
            autoField('residualRisk', 'Residual Risk', (rec) => `${dash(rec.residualRisk)} · ilustrasi`),
          ],
        },
        {
          title: 'Respon dan Penanganan Risiko',
          fields: [selectField('response', 'Response Type', RESPONSE_TYPES, { required: true })],
        },
      ],
      maps: [
        ownMap('Kontrol', 'ctl', 'controls', { required: mapRequired }),
        ownMap('Business Process', 'bp', 'bps', { required: mapRequired }),
        ownMap('IT Asset', 'it', 'assets', { required: mapRequired }),
      ],
      children: (_d, rec) => [
        childGroup('Kontrol', rec, 'controls'),
        childGroup('Business Process', rec, 'bps'),
        childGroup('IT Asset', rec, 'assets'),
      ],
      blank: { controls: [], bps: [], assets: [] },
    },
    ctl: {
      key: 'ctl',
      coll: 'controls',
      title: 'Kontrol',
      brd: 'BRD Audit TI 09 MD Kontrol',
      sop: 'RCL SOP Modul 6; SOP Modul 4',
      prefix: 'CTL',
      source: 'IRMS',
      sections: [
        {
          title: 'Informasi Kontrol',
          fields: [
            nomorField,
            codeField('Kode Kontrol'),
            activeField,
            nameField('Nama Kontrol'),
            descField('Deskripsi', true),
            selectField('cobit', 'COBIT Reference', COBIT_REFERENCES),
            { k: 'icofrRef', label: 'ICoFR Reference', kind: 'text' },
          ],
        },
        {
          title: 'Atribut Kontrol',
          fields: [
            selectField('design', 'Desain Kontrol', ['Manual', 'Otomatis'], { required: true }),
            selectField('key', 'Key Control', YES_NO, { required: true }),
            selectField('type', 'Tipe Kontrol', ['Preventif', 'Detektif'], { required: true }),
            selectField('freq', 'Frekuensi Kontrol', CONTROL_FREQUENCIES, { required: true }),
            selectField('coso', 'COSO Component', COSO_COMPONENTS),
            { k: 'attr', label: 'Atribut Kontrol', kind: 'area', full: true },
            { k: 'program', label: 'Program Audit', kind: 'area', full: true },
            { k: 'docs', label: 'Dokumen Kontrol', kind: 'area', full: true },
            { k: 'minutes', label: 'Durasi Pengujian per Sampel (menit)', kind: 'number' },
            autoField('minutesSys', 'Durasi per Sampel oleh Sistem (menit)', (rec) =>
              rec.minutesSys ? `${text(rec.minutesSys)} · dari KKPA` : 'Belum ada pengujian',
            ),
          ],
        },
        {
          title: 'Atribut dari SOP (tidak ada di BRD)',
          fields: [
            selectField('nature', 'Sifat Kontrol', CONTROL_NATURES, { required: true }),
            selectField('autoType', 'Jenis Kontrol Otomatis', AUTOMATED_TYPES, { when: (rec) => rec.nature === 'Otomatis' }),
            selectField('scope', 'Kelas Ruang Lingkup', CONTROL_SCOPES, { required: true }),
            selectField('itgcArea', 'Area ITGC', ITGC_AREAS, { when: (rec) => rec.scope === 'ITGC' }),
          ],
        },
        {
          title: 'Informasi Kepatuhan (otomatis)',
          fields: [
            autoField('compliance', 'Compliance Status'),
            autoField('todRating', 'Rating Audit Efektivitas Desain'),
            autoField('toeRating', 'Rating Audit Efektivitas Operasional'),
            autoField('openFindings', 'Total Temuan Belum Terselesaikan', (rec) => text(rec.openFindings ?? 0)),
            autoField('totalFindings', 'Total Temuan', (rec) => text(rec.totalFindings ?? 0)),
          ],
        },
      ],
      maps: [ownMap('Unit Kerja', 'uk', 'units', { required: mapRequired }), reverseMap('Risiko', 'risk', 'risks', 'controls')],
      children: (d, rec) => [
        childGroup('Unit Kerja', rec, 'units'),
        {
          label: 'Risiko (dilepas dari MD Risiko)',
          ids: collection<MdRecord>(d, 'risks')
            .filter((r) => asList(r.controls).includes(rec.id))
            .map((r) => r.id),
        },
      ],
      blank: { units: [] },
    },
    bp: {
      key: 'bp',
      coll: 'businessProcesses',
      title: 'Business Process',
      brd: 'BRD Audit TI 10 MD Business Process',
      sop: 'RCL SOP Modul 6 (BPA)',
      prefix: 'BP',
      source: 'Sistem eksternal',
      sections: [
        {
          title: 'Informasi Business Process',
          fields: [
            nomorField,
            codeField('Kode BP'),
            activeField,
            nameField('Nama Business Process'),
            descField(),
            userField('manager', 'Business Process Manager', { required: true }),
            userField('owner', 'Business Process Owner', { required: true }),
            autoField('avgResidual', 'Level Residual Risk Rata-rata'),
            autoField('maxResidual', 'Level Residual Risk Maksimum'),
          ],
        },
      ],
      maps: [
        ownMap('IT Asset', 'it', 'assets', { required: mapRequired }),
        reverseMap('Risiko', 'risk', 'risks', 'bps'),
        reverseMap('Regulasi', 'reg', 'regulasi', 'bps'),
      ],
      children: (_d, rec) => [childGroup('IT Asset', rec, 'assets')],
      blank: { assets: [] },
    },
    user: {
      key: 'user',
      coll: 'mdUsers',
      title: 'User',
      brd: 'BRD Audit TI 11 MD User',
      sop: '',
      prefix: 'USR',
      source: 'HRIS',
      sections: [
        {
          title: 'Informasi User',
          fields: [
            nomorField,
            codeField('Kode User'),
            activeField,
            nameField('Nama User'),
            selectField('unit', 'Unit Kerja User', [], { opts: unitNames, ext: true }),
          ],
        },
        {
          title: 'Matriks Akses',
          fields: [
            { k: 'menus', label: 'Menu BRISMA', kind: 'multi', opts: () => MENUS, required: true },
            { k: 'authority', label: 'Tingkat Otoritas', kind: 'multi', opts: () => AUTHORITIES, required: true },
          ],
        },
      ],
      maps: [],
    },
    it: {
      key: 'it',
      coll: 'itAssets',
      title: 'IT Asset',
      brd: 'BRD Audit TI 12 MD IT Asset',
      sop: 'RCL SOP Modul 6 (Type Asset)',
      prefix: 'ITA',
      source: 'Sistem eksternal',
      sections: [
        {
          title: 'Informasi IT Asset',
          fields: [
            nomorField,
            codeField(),
            activeField,
            nameField('Nama IT Asset'),
            descField('Deskripsi', true),
            selectField('itType', 'Tipe IT Asset', ['Aplikasi', 'Non-Aplikasi'], { ext: true, required: true }),
            selectField('nonAppType', 'Tipe IT Asset Non-Aplikasi', NON_APP_TYPES, {
              when: (rec) => rec.itType === 'Non-Aplikasi',
            }),
            userField('owner', 'Pemilik IT Asset', { ext: true }),
            selectField('customer', 'Customer Impacting', YES_NO),
          ],
        },
      ],
      maps: [
        ownMap('IT Asset Non-Aplikasi', 'it', 'nonApps', {
          when: (rec) => rec.itType === 'Aplikasi',
          filter: (rec) => rec.itType === 'Non-Aplikasi',
        }),
        reverseMap('Business Process', 'bp', 'businessProcesses', 'assets'),
        reverseMap('Risiko', 'risk', 'risks', 'assets'),
        reverseMap('Regulasi', 'reg', 'regulasi', 'assets'),
      ],
      children: (_d, rec) => [childGroup('IT Asset Non-Aplikasi', rec, 'nonApps')],
      blank: { nonApps: [] },
    },
    reg: {
      key: 'reg',
      coll: 'regulasi',
      title: 'Regulasi',
      brd: 'BRD Audit TI 13 MD Regulasi',
      sop: '',
      prefix: 'REG',
      source: 'Sistem eksternal',
      sections: [
        {
          title: 'Informasi Regulasi',
          fields: [
            nomorField,
            codeField(),
            activeField,
            nameField('Nama Regulasi', false),
            { k: 'year', label: 'Tahun Dikeluarkan', kind: 'number', required: true },
            descField(),
            userField('owner', 'Pemilik Regulasi'),
          ],
        },
      ],
      maps: [
        ownMap('Business Process', 'bp', 'bps', { required: mapRequired }),
        ownMap('IT Asset', 'it', 'assets', { required: mapRequired }),
      ],
      children: (_d, rec) => [childGroup('Business Process', rec, 'bps'), childGroup('IT Asset', rec, 'assets')],
      blank: { bps: [], assets: [] },
    },
    kbj: {
      key: 'kbj',
      coll: 'kebijakan',
      title: 'Kebijakan Perusahaan',
      brd: 'BRD Audit TI 14 MD Kebijakan Perusahaan',
      sop: '',
      prefix: 'KBJ',
      source: 'Sistem eksternal',
      sections: [
        {
          title: 'Informasi Kebijakan',
          fields: [
            nomorField,
            codeField(),
            activeField,
            nameField('Nama Kebijakan'),
            { k: 'year', label: 'Tahun Dikeluarkan', kind: 'number', required: true, ext: true },
            descField(),
          ],
        },
      ],
      maps: [],
    },
    hom: {
      key: 'hom',
      coll: 'homogenitas',
      title: 'Homogenitas IT Asset',
      brd: 'BRD Audit TI 15 MD Homogenitas IT Asset',
      sop: '',
      prefix: 'HOM',
      source: 'Sistem eksternal',
      sections: [
        {
          title: 'Informasi Kelompok Homogen',
          fields: [nomorField, codeField(), activeField, nameField('Nama Kelompok', false), descField()],
        },
      ],
      maps: [ownMap('IT Asset', 'it', 'assets', { required: mapRequired })],
      children: (_d, rec) => [childGroup('IT Asset', rec, 'assets')],
      blank: { assets: [] },
    },
    uk: {
      key: 'uk',
      coll: 'unitKerja',
      title: 'Unit Kerja',
      brd: 'BRD Audit TI 16 MD Unit Kerja',
      sop: '',
      prefix: 'UK',
      source: 'Sistem eksternal',
      sections: [
        {
          title: 'Informasi Unit Kerja',
          fields: [
            nomorField,
            codeField(),
            activeField,
            nameField('Nama Unit Kerja'),
            descField(),
            userField('controlOwner', 'Business Unit Control Owner', { ext: true, required: true }),
            userField('manager', 'Business Unit Manager', { ext: true }),
          ],
        },
      ],
      maps: [
        ownMap('Divisi / Kantor Cabang', 'div', 'divs', { required: mapRequired }),
        reverseMap('Kontrol', 'ctl', 'controls', 'units'),
      ],
      children: (_d, rec) => [childGroup('Divisi / Kantor Cabang', rec, 'divs')],
      blank: { divs: [] },
    },
    div: {
      key: 'div',
      coll: 'divisi',
      title: 'Divisi / Kantor Cabang',
      brd: 'BRD Audit TI 17 MD Divisi Kantor Cabang',
      sop: '',
      prefix: 'DIV',
      source: 'Sistem eksternal',
      sections: [
        {
          title: 'Informasi Divisi / Kantor Cabang',
          fields: [
            nomorField,
            codeField(),
            activeField,
            nameField('Nama Divisi / Kantor Cabang'),
            descField(),
            userField('pic', 'PIC Divisi / Kantor Cabang', { ext: true }),
          ],
        },
      ],
      maps: [reverseMap('Unit Kerja', 'uk', 'unitKerja', 'divs')],
      children: (d, rec) => [
        {
          label: 'Unit Kerja',
          ids: collection<MdRecord>(d, 'unitKerja')
            .filter((r) => asList(r.divs).includes(rec.id))
            .map((r) => r.id),
        },
      ],
    },
  }
}

const riskScore = (value: unknown) => RISK_SCALE.indexOf(String(value)) + 1

const averageRisk = (likelihood: unknown, impact: unknown) =>
  riskScore(likelihood) && riskScore(impact)
    ? RISK_SCALE[Math.round((riskScore(likelihood) + riskScore(impact)) / 2) - 1]
    : '-'

function deriveMaster(d: Data, key: string, rec: MdRecord) {
  if (key === 'risk') {
    rec.inherentRisk = averageRisk(rec.inhLikelihood, rec.inhImpact)
    rec.residualRisk = averageRisk(rec.resLikelihood, rec.resImpact)
  }
  if (key === 'bp') {
    const scores = collection<MdRecord>(d, 'risks')
      .filter((risk) => asList(risk.bps).includes(rec.id))
      .map((risk) => riskScore(risk.residualRisk))
      .filter((score) => score > 0)
    rec.avgResidual = scores.length ? RISK_SCALE[Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) - 1] : '-'
    rec.maxResidual = scores.length ? RISK_SCALE[Math.max(...scores) - 1] : '-'
  }
}

function deriveAllMaster(d: Data) {
  for (const risk of collection<MdRecord>(d, 'risks')) deriveMaster(d, 'risk', risk)
  for (const process of collection<MdRecord>(d, 'businessProcesses')) deriveMaster(d, 'bp', process)
}

export const itMasterConfig: MasterDataConfig<Data> = {
  entities: buildEntities,
  base: '/it/ref',
  derive: deriveMaster,
  deriveAll: deriveAllMaster,
}
