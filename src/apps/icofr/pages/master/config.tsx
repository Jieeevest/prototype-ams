import { useState, type ReactNode } from 'react'
import { ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { DataTable } from '../../../../components/ui/DataTable'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { formatDate, nowStamp } from '../../../../lib/format'
import { currentRole, currentUser } from '../../../../lib/store'
import { store, type Data } from '../../data'
import { keyLabel } from '../../fieldwork'
import { ITGC_SEGMEN, PROTOTYPE_DATE, jenisOf, segmenOf } from '../../lookups'
import type { Control } from '../../data/types'
import { NAV } from '../../nav'
import { RISK_LEVELS } from '../mapa/common'
import { RcmVersionsPanel } from '../mapa/Rcm'
import { CheckboxField } from '../../../../components/ui/CheckboxField'
import { asList, controlClass, controlResult, controlsOfDivision, isActive, isIcofr, itgcCoverage, inherentRating, lineageLabel, listed, nameOf, records, rupiahId, text, ITGC_DOMAINS, type Entity, type FieldDef, type MapDef, type MdKey, type MdRecord, type Opt, type SectionDef, type DraftGet, type DraftSet } from './shared'

const risksOf = (d: Data) => records(d, 'risks')

const controlsOf = (d: Data) => listed(d, 'controls')

const KEY_OPTIONS: Opt[] = [
  ['Ya', 'Key Control'],
  ['Tidak', 'Non-Key Control'],
]


const RR_FACTORS = [
  ['Risiko bawaan akun dan asersi terkait', '3 = siklus berisiko tinggi, 1 = siklus berisiko rendah'],
  ['Perubahan volume atau sifat transaksi', '3 = perubahan besar, 1 = tidak ada perubahan berarti'],
  ['Riwayat eror', '3 = adjustment di atas PM atau berulang, 1 = tidak ada atau di bawah PM'],
  ['Efektivitas ELC yang memantau kontrol lain', '3 = defisiensi ELC langsung, 1 = tidak ada temuan ELC'],
  ['Karakteristik dan frekuensi kontrol', '3 = ada judgement, 2 = non rutin, 1 = rutin'],
  ['Ketergantungan pada kontrol lain (ITGC, ITAC)', '3 = lebih dari satu kontrol, 1 = tidak bergantung'],
  [
    'Kompetensi personel dan perubahan pelaksana',
    '3 = SOP belum ada dan pelaksana berganti, 1 = SOP lengkap dan disosialisasikan',
  ],
  ['Manual atau otomatis', '3 = manual dengan judgement individu, 2 = manual sederhana, 1 = otomatis'],
  ['Kompleksitas dan signifikansi judgement', '3 = kompleks dan signifikan, 1 = tanpa judgement'],
]

function qualLevel(total: number) {
  return total >= 21 ? 'Tinggi' : total >= 15 ? 'Sedang' : 'Rendah'
}

function quantLevel(amount: number, thresholds: number[]) {
  return amount >= thresholds[1] ? 'Tinggi' : amount >= thresholds[0] ? 'Sedang' : 'Rendah'
}

type Level = 'Rendah' | 'Sedang' | 'Tinggi'

const CONTROL_RISK_MATRIX: Record<Level, Record<Level, Level>> = {
  Tinggi: { Rendah: 'Sedang', Sedang: 'Tinggi', Tinggi: 'Tinggi' },
  Sedang: { Rendah: 'Rendah', Sedang: 'Sedang', Tinggi: 'Tinggi' },
  Rendah: { Rendah: 'Rendah', Sedang: 'Rendah', Tinggi: 'Sedang' },
}

const DEFAULT_THRESHOLDS = [5e9, 5e10]

function controlRiskRating(factors: number[] | null | undefined, amount: number | null | undefined, thresholds = DEFAULT_THRESHOLDS) {
  if (
    !factors ||
    factors.length !== RR_FACTORS.length ||
    factors.some((f) => !Number.isInteger(f) || f < 1 || f > 3) ||
    amount == null ||
    !Number.isFinite(amount) ||
    amount < 0
  )
    return null
  const total = factors.reduce((sum, f) => sum + f, 0)
  const qual = qualLevel(total) as Level
  const quant = quantLevel(amount, thresholds) as Level
  return { total, qual, quant, level: CONTROL_RISK_MATRIX[quant][qual] }
}

const fraudFlag = (risks: MdRecord[]) => (risks.some((r) => r.fraudRisk === 'Y') ? 'Ya' : 'Tidak')

function addMonths(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 + months, day)).toISOString().slice(0, 10)
}

const reviewWindow = (nextReview: string, today: string) =>
  nextReview
    ? today < nextReview
      ? 'Terjadwal'
      : today <= addMonths(nextReview, 3)
        ? 'Dalam jendela pembaruan'
        : 'Terlambat'
    : '-'

function complianceStatus(design?: string, operation?: string) {
  const tested = [design, operation].filter((r): r is string => !!r && r !== 'Belum Diuji')
  return tested.length ? (tested.includes('Tidak Efektif') ? 'Tidak' : 'Ya') : '-'
}

function aggregateProfile(results: string[]) {
  const tested = results.filter((r) => r !== 'Belum Diuji')
  const ineffective = tested.filter((r) => r === 'Tidak Efektif').length
  const label = tested.length
    ? ineffective === 0
      ? 'Memadai'
      : ineffective / tested.length > 0.5
        ? 'Tidak memadai'
        : 'Perlu perbaikan'
    : 'Belum diuji'
  return { tested: tested.length, effective: tested.length - ineffective, ineffective, label }
}

const isItRelevant = (rec: MdRecord, d: Data) =>
  ['ITAC', 'ITGC'].includes(text(rec.scope)) ||
  controlsOf(d).some((c) => asList(c.risks).includes(rec.id) && ['ITAC', 'ITGC'].includes(controlClass(d, c)))

export function deriveMaster(d: Data, key: MdKey, rec: MdRecord) {
  if (key === 'ctl') {
    const risks = asList(rec.risks)
    if (risks.length) rec.risk = risks[0]
    rec.scope = controlClass(d, rec)
    rec.fraudRisk = fraudFlag(risksOf(d).filter((r) => risks.includes(r.id)))
    rec.riskRating = controlRiskRating(rec.rrFactors as number[] | null, rec.rrAmount as number | null)?.level ?? null
  }
  if (key === 'risk') {
    rec.bp = asList(rec.bps)[0] ?? ''
    if (rec.icofrRisk === 'Y') {
      rec.impact = null
      rec.likelihood = null
      rec.level = null
    }
  }
  if (rec.lastReview) rec.nextReview = addMonths(text(rec.lastReview), 6)
}

export function deriveAllMaster(d: Data) {
  for (const risk of records(d, 'risks')) deriveMaster(d, 'risk', risk)
  for (const ctl of listed(d, 'controls')) deriveMaster(d, 'ctl', ctl)
}

const nomorField: FieldDef = {
  k: 'nomor',
  label: 'Nomor',
  kind: 'text',
  auto: true,
  view: (e) => `${text(e.nomor) || '-'} (otomatis)`,
}

const idField: FieldDef = { k: 'id', label: 'Kode', kind: 'text', auto: true }

const activeField: FieldDef = {
  k: 'active',
  label: 'Status',
  kind: 'text',
  auto: true,
  view: (e) => (e.pendingActive ? `${text(e.active)} (menunggu ${text(e.pendingActive)})` : text(e.active) || 'Aktif'),
}

const nameField = (label: string, ext = false): FieldDef => ({ k: 'name', label, kind: 'text', required: true, ext })

const descField = (label: string, ext = false): FieldDef => ({
  k: 'desc',
  label,
  kind: 'area',
  required: !ext,
  full: true,
  ext,
})

const YES_NO = ['Ya', 'Tidak']

const yesNoField = (k: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
  k,
  label,
  kind: 'select',
  opts: () => YES_NO,
  ...extra,
})

const lovOpts =
  (key: keyof Data['lov']) =>
  (d: Data): Opt[] =>
    d.lov[key] ?? []

const employeeNames = (d: Data) => (d.pegawai ?? []).map((p) => p.name)

const divisionPairs = (d: Data): Opt[] => records(d, 'divisi').map((r) => [r.id, text(r.name)])

const divisionNames = (d: Data) => records(d, 'divisi').map((r) => text(r.name))

const viaName = (coll: string, key: string) => (rec: MdRecord, d: Data) => nameOf(d, coll)(rec[key]) || '-'

const reviewSection = (rcl: boolean): SectionDef => ({
  title: 'RCL dan siklus reviu',
  fields: [
    { k: 'source', label: 'Sumber data', kind: 'text', auto: true },
    ...(rcl
      ? ([
          { k: 'rcl', label: 'Versi RCL', kind: 'text', auto: true },
          { k: 'rclChange', label: 'Kelas perubahan RCL', kind: 'select', opts: lovOpts('rclChange'), required: true },
        ] as FieldDef[])
      : []),
    { k: 'lastReview', label: 'Reviu terakhir', kind: 'date' },
    {
      k: 'nextReview',
      label: 'Reviu berikutnya',
      kind: 'date',
      auto: true,
      view: (e) => (e.nextReview ? `${text(e.nextReview)} (${reviewWindow(text(e.nextReview), PROTOTYPE_DATE)})` : '-'),
    },
  ],
})

function mapReverse(title: string, target: MdKey, coll: string, field: string): MapDef {
  return {
    title,
    target,
    get: (d, rec) => records(d, coll).filter((r) => r[field] === rec.id).map((r) => r.id),
    set: (d, rec, ids) => {
      for (const r of records(d, coll)) {
        if (ids.includes(r.id)) {
          r[field] = rec.id
        } else {
          if (r[field] === rec.id) r[field] = ''
        }
      }
    },
    parentOf: (d, id) => text(records(d, coll).find((r) => r.id === id)?.[field]) || undefined,
    required: () => true,
  }
}

function mapList(title: string, target: MdKey, field: string, extra: Partial<MapDef> = {}): MapDef {
  return {
    title,
    target,
    get: (_, rec) => asList(rec[field]),
    set: (_, rec, ids) => {
      rec[field] = ids
    },
    ...extra,
  }
}

function mapMany(title: string, target: MdKey, coll: string, field: string, extra: Partial<MapDef> = {}): MapDef {
  return {
    title,
    target,
    get: (d, rec) => records(d, coll).filter((r) => asList(r[field]).includes(rec.id)).map((r) => r.id),
    set: (d, rec, ids) => {
      for (const r of records(d, coll)) {
        const mapped = asList(r[field]).includes(rec.id)
        if (ids.includes(r.id) && !mapped) r[field] = [...asList(r[field]), rec.id]
        if (!ids.includes(r.id) && mapped) r[field] = asList(r[field]).filter((x) => x !== rec.id)
      }
    },
    ...extra,
  }
}

const mapReadOnly = (map: MapDef): MapDef => ({ ...map, set: undefined, required: undefined })

const activeIds = (d: Data, coll: string, test: (r: MdRecord) => boolean) =>
  records(d, coll).filter((r) => isActive(r) && test(r)).map((r) => r.id)

function buildEntities(): Record<MdKey, Entity> {
  return {
    bc: {
      key: 'bc',
      coll: 'businessCycles',
      title: 'Segmen',
      brd: 'BRD 10',
      sop: 'SOP: Segmen (L1)',
      prefix: 'SEG',
      source: 'IRMS',
      blank: { desc: '', sop: 'Segmen (L1)', kode: '' },
      sections: [
        {
          title: 'Informasi Segmen',
          fields: [
            nomorField,
            idField,
            nameField('Nama Segmen'),
            { k: 'kode', label: 'Kode kontrol', kind: 'text', required: true },
            activeField,
            descField('Deskripsi'),
            {
              k: 'jenis',
              label: 'Jenis Pengendalian',
              kind: 'text',
              auto: true,
              view: (e) => (e.id === ITGC_SEGMEN ? 'ITGC' : 'PLC, ITAC'),
            },
          ],
        },
        {
          title: 'Dokumen BPM & RCM',
          fields: [
            { k: 'rcmNomor', label: 'Nomor dokumen', kind: 'text', required: true },
            { k: 'rcmTanggal', label: 'Tanggal RCM', kind: 'date', required: true },
            { k: 'rcmVersi', label: 'Versi', kind: 'text' },
            { k: 'rcmFile', label: 'File RCM', kind: 'text' },
            { k: 'rcmBpm', label: 'File BPM', kind: 'text' },
          ],
        },
        {
          title: 'Stakeholder',
          fields: [
            { k: 'owner', label: 'Pemilik Segmen', kind: 'select', opts: employeeNames, required: true },
            { k: 'pic', label: 'PIC Segmen', kind: 'select', opts: employeeNames },
          ],
        },
        reviewSection(false),
      ],
      maps: [mapReverse('Proses', 'sc', 'subCycles', 'bc')],
      children: (e, t) => [{ label: 'Proses', ids: activeIds(e, 'subCycles', (e) => e.bc === t.id) }],
      reuse: (e, t) => e.au.filter((e) => e.cycles.includes(t.id) && e.active === 'Aktif').length
        ? [
          `Masih dipakai di Audit Universe ${e.au.filter((e) => e.cycles.includes(t.id)).map((e) => e.nomor).join(', ')}.`,
        ]
        : [],
    },
    sc: {
      key: 'sc',
      coll: 'subCycles',
      title: 'Proses',
      brd: 'BRD 11',
      sop: 'SOP: Proses (L2)',
      prefix: 'PRS',
      source: 'IRMS',
      blank: { bc: '', owner: '', desc: '', sop: 'Proses (L2)' },
      sections: [
        { title: 'Informasi Proses', fields: [nomorField, idField, nameField('Nama Proses'), activeField, descField('Deskripsi')] },
        {
          title: 'Stakeholder',
          fields: [{ k: 'owner', label: 'Pemilik Proses', kind: 'select', opts: divisionNames, required: true }],
        },
        reviewSection(false),
      ],
      maps: [
        mapReadOnly({ title: 'Segmen', target: 'bc', get: (_, t) => t.bc ? [text(t.bc)] : [] }),
        mapReverse('Sub-proses', 'bp', 'businessProcesses', 'sc'),
      ],
      children: (e, t) => [{ label: 'Sub-proses', ids: activeIds(e, 'businessProcesses', (e) => e.sc === t.id) }],
      reuse: (e, t) => e.pat.filter((e) => e.scope.includes(t.id)).map((e) => `Masuk ruang lingkup ${e.nomor ?? e.id}.`),
    },
    bp: {
      key: 'bp',
      coll: 'businessProcesses',
      title: 'Sub-proses',
      brd: 'BRD 12',
      sop: 'SOP: Sub-proses (L3)',
      prefix: 'SP',
      source: 'IRMS',
      blank: { sc: '', apps: [], desc: '', significant: 'Tidak' },
      sections: [
        {
          title: 'Informasi Sub-proses',
          fields: [
            nomorField,
            idField,
            nameField('Nama Sub-proses'),
            activeField,
            descField('Deskripsi'),
            {
              k: 'businessUnit',
              label: 'Business Unit',
              kind: 'select',
              opts: divisionPairs,
              required: true,
              view: viaName('divisi', 'businessUnit'),
            },
          ],
        },
        {
          title: 'Stakeholder',
          fields: [
            { k: 'manager', label: 'Manajer Sub-proses', kind: 'select', opts: employeeNames, required: true },
            { k: 'bpo', label: 'Pemilik Sub-proses', kind: 'select', opts: employeeNames, required: true },
          ],
        },
        {
          title: 'Ruang lingkup ICoFR (Lini 2)',
          fields: [
            yesNoField('significant', 'Sub-proses signifikan', {
              auto: true,
              view: (e) => `${text(e.significant) || '-'} (hasil penentuan ruang lingkup Department ICOFR)`,
            }),
          ],
        },
        reviewSection(false),
      ],
      maps: [
        mapReadOnly({ title: 'Proses', target: 'sc', get: (_, t) => t.sc ? [text(t.sc)] : [] }),
        mapMany('Risiko', 'risk', 'risks', 'bps', { required: () => true }),
        mapList('Aplikasi', 'it', 'apps', { filter: (e) => e.assetClass === 'Aplikasi' }),
      ],
      children: (e, t) => [{ label: 'Risiko', ids: activeIds(e, 'risks', (e) => asList(e.bps).includes(t.id)) }],
      reuse: (e, t) => e.mapa.filter((e) => e.bps.includes(t.id)).map((e) => `Masuk ruang lingkup ${e.nomor}.`),
    },
    risk: {
      key: 'risk',
      coll: 'risks',
      title: 'Risiko',
      brd: 'BRD 13',
      sop: 'SOP Lampiran RCL kolom risiko',
      prefix: 'RSK',
      source: 'IRMS',
      blank: {
        bp: '',
        bps: [],
        desc: '',
        icofrRisk: 'Y',
        rating: null,
        impact: null,
        likelihood: null,
        level: null,
        subCategories: [],
        impactTypes: [],
        fraudRisk: 'T',
        fraudCategories: [],
        itAssets: [],
        cia: [],
        rcl: 'RCL v.1.1.0',
        rclChange: 'Major',
        scope: 'ICOFR',
      },
      sections: [
        {
          title: 'Informasi Risiko',
          fields: [
            nomorField,
            idField,
            nameField('Nama Risiko'),
            activeField,
            descField('Deskripsi Risiko'),
            { k: 'irmsId', label: 'ID record IRMS', kind: 'text', auto: true },
            { k: 'rcmCode', label: 'Kode RCM ICoFR', kind: 'text', when: (e) => e.icofrRisk !== 'N' },
            {
              k: 'icofrRisk',
              label: 'ICOFR Risk',
              kind: 'select',
              opts: () => [['Y', 'Y'], ['N', 'N']],
              required: true,
            },
            {
              k: 'scope',
              label: 'Klasifikasi (turunan)',
              kind: 'text',
              auto: true,
              view: (e, t) => e.icofrRisk === 'N'
                ? 'Non-ICOFR'
                : isItRelevant(e, t) ? `ICOFR, relevan TI (${text(e.scope)})` : 'ICOFR',
            },
          ],
        },
        {
          title: 'Taksonomi risiko',
          fields: [
            { k: 'category', label: 'Kategori risiko (OJK)', kind: 'select', opts: lovOpts('riskCategory'), required: true },
            { k: 'lossEvent', label: 'Jenis kejadian kerugian', kind: 'select', opts: lovOpts('lossEvent'), required: true },
            { k: 'subCategories', label: 'Sub-kategori', kind: 'multi', opts: lovOpts('riskSubCategory') },
            { k: 'impactTypes', label: 'Dampak risiko', kind: 'multi', opts: lovOpts('riskImpact'), required: true },
          ],
        },
        {
          title: 'Stakeholder',
          fields: [
            {
              k: 'businessUnit',
              label: 'Business Unit',
              kind: 'select',
              opts: divisionPairs,
              required: true,
              view: viaName('divisi', 'businessUnit'),
            },
            {
              k: 'riskOwner',
              label: 'Business Unit Risk Owner',
              kind: 'select',
              opts: (e) => [...new Set(records(e, 'subCycles').map((e) => text(e.owner)))],
              required: true,
            },
            { k: 'riskManager', label: 'Risk Manager', kind: 'select', opts: employeeNames, required: true },
          ],
        },
        {
          title: 'Penilaian risiko',
          fields: [
            {
              k: 'rating',
              label: 'Penilaian Risiko (ICoFR)',
              kind: 'select',
              opts: lovOpts('riskRating'),
              required: true,
              when: (e) => e.icofrRisk !== 'N',
            },
            {
              k: 'inhImpact',
              label: 'Inherent Impact',
              kind: 'select',
              opts: (e) => e.lov.impact.map((e, t) => [String(t + 1), e]),
              required: true,
              when: (e) => e.icofrRisk === 'N',
              view: (e, t) => t.lov.impact[Number(e.inhImpact) - 1] ?? '-',
            },
            {
              k: 'inhLikelihood',
              label: 'Inherent Likelihood',
              kind: 'select',
              opts: (e) => e.lov.likelihood.map((e, t) => [String(t + 1), e]),
              required: true,
              when: (e) => e.icofrRisk === 'N',
              view: (e, t) => t.lov.likelihood[Number(e.inhLikelihood) - 1] ?? '-',
            },
            {
              k: 'inhImpactWhy',
              label: 'Inherent Impact Justification',
              kind: 'area',
              when: (e) => e.icofrRisk === 'N',
            },
            {
              k: 'inhLikelihoodWhy',
              label: 'Inherent Likelihood Justification',
              kind: 'area',
              when: (e) => e.icofrRisk === 'N',
            },
            {
              k: 'resImpact',
              label: 'Residual Impact',
              kind: 'select',
              opts: (e) => e.lov.impact.map((e, t) => [String(t + 1), e]),
              required: true,
              when: (e) => e.icofrRisk === 'N',
              view: (e, t) => t.lov.impact[Number(e.resImpact) - 1] ?? '-',
            },
            {
              k: 'resLikelihood',
              label: 'Residual Likelihood',
              kind: 'select',
              opts: (e) => e.lov.likelihood.map((e, t) => [String(t + 1), e]),
              required: true,
              when: (e) => e.icofrRisk === 'N',
              view: (e, t) => t.lov.likelihood[Number(e.resLikelihood) - 1] ?? '-',
            },
            {
              k: 'resImpactWhy',
              label: 'Residual Impact Justification',
              kind: 'area',
              when: (e) => e.icofrRisk === 'N',
            },
            {
              k: 'resLikelihoodWhy',
              label: 'Residual Likelihood Justification',
              kind: 'area',
              when: (e) => e.icofrRisk === 'N',
            },
            {
              k: 'inh',
              label: 'Inherent Risk / Residual Risk',
              kind: 'text',
              auto: true,
              when: (e) => e.icofrRisk === 'N',
              view: (e) => `${inherentRating(Number(e.inhImpact), Number(e.inhLikelihood))} / ${inherentRating(
                Number(e.resImpact),
                Number(e.resLikelihood),
              )} (dihitung sistem)`,
            },
            { k: 'responseType', label: 'Response Type', kind: 'select', opts: lovOpts('responseType'), required: true },
          ],
        },
        {
          title: 'Fraud risk',
          fields: [
            {
              k: 'fraudRisk',
              label: 'Fraud Risk',
              kind: 'select',
              opts: () => [['Y', 'Y'], ['T', 'T']],
              required: true,
            },
            {
              k: 'fraudCategories',
              label: 'Kategori fraud risk',
              kind: 'multi',
              opts: lovOpts('fraudCategory'),
              required: true,
              when: (e) => e.fraudRisk === 'Y',
            },
            {
              k: 'fraudJustification',
              label: 'Justifikasi',
              kind: 'area',
              full: true,
              required: true,
              when: (e) => e.fraudRisk === 'Y',
            },
          ],
        },
        {
          title: 'Risiko digital',
          fields: [
            { k: 'threat', label: 'Threat', kind: 'text', when: isItRelevant },
            { k: 'vulnerability', label: 'Vulnerability', kind: 'text', when: isItRelevant },
            { k: 'digitalDomain', label: 'Digital Risk Domain', kind: 'select', opts: lovOpts('digitalDomain'), when: isItRelevant },
            {
              k: 'cia',
              label: 'C, I, dan A',
              kind: 'multi',
              opts: lovOpts('cia'),
              when: isItRelevant,
              view: (e) => asList(e.cia).join(', ') || '-',
            },
          ],
        },
        reviewSection(true),
      ],
      maps: [
        mapReadOnly({ title: 'Sub-proses', target: 'bp', get: (_, t) => asList(t.bps) }),
        mapMany('Kontrol', 'ctl', 'controls', 'risks', { filter: (e) => !e.additional }),
        mapList('IT Asset', 'it', 'itAssets', { when: isItRelevant }),
      ],
      children: (e, t) => [
        { label: 'Kontrol', ids: controlsOf(e).filter((e) => isActive(e) && asList(e.risks).includes(t.id)).map((e) => e.id) },
      ],
      reuse: (_, t) => asList(t.bps).length > 1
        ? [`Risiko ini dipakai di ${asList(t.bps).length} Sub-proses: ${asList(t.bps).join(', ')}.`]
        : [],
    },
    ctl: {
      key: 'ctl',
      coll: 'controls',
      title: 'Kontrol',
      brd: 'BRD 14',
      sop: 'SOP Modul 6 Lampiran RCL',
      prefix: 'KTR',
      source: 'IRMS',
      blank: {
        bp: '',
        risk: '',
        risks: [],
        owner: '',
        nature: '',
        type: '',
        autoType: 'Not Applicable',
        frequency: '',
        level: 'TLC',
        scope: 'ICOFR',
        ipo: [],
        assertions: [],
        fsli: [],
        key: 'Ya',
        fraudRisk: 'Tidak',
        attributes: [],
        testMethods: [],
        unitKerja: [],
        itAssets: [],
        itgcLinks: [],
        cobit: [],
        cosoPrinciples: [],
        changeStatus: 'Baru',
        rcl: 'RCL v.1.1.0',
        rclChange: 'Major',
        rrFactors: null,
        rrAmount: null,
        riskRating: null,
      },
      sections: [
        {
          title: 'Informasi Kontrol',
          fields: [
            nomorField,
            { ...idField, label: 'Kode Kontrol (RCL)' },
            activeField,
            { k: 'irmsId', label: 'ID record IRMS', kind: 'text', auto: true },
            { k: 'rcmCode', label: 'Kode RCM ICoFR', kind: 'text', when: (e, t) => isIcofr(t, e) },
            { ...nameField('Nama / Deskripsi Kontrol'), kind: 'area', full: true },
            { k: 'objective', label: 'Objektif Kontrol', kind: 'area', full: true, required: true },
            {
              k: 'businessUnit',
              label: 'Business Unit',
              kind: 'select',
              opts: divisionPairs,
              required: true,
              view: viaName('divisi', 'businessUnit'),
            },
            { k: 'owner', label: 'Business Unit Control Owner', kind: 'select', opts: divisionNames, required: true },
            {
              k: 'picAuditor',
              label: 'PIC Auditor',
              kind: 'select',
              opts: (e) => e.users.filter((e) => ['ATA', 'ATA2', 'KTA'].includes(e.role)).map((e) => [e.id, e.name]),
              view: viaName('users', 'picAuditor'),
            },
            {
              k: 'key',
              label: 'Key Control',
              kind: 'select',
              opts: () => KEY_OPTIONS,
              required: true,
              view: (e) => keyLabel(text(e.key)) || '-',
            },
            { k: 'changeStatus', label: 'Status perubahan', kind: 'select', opts: lovOpts('changeStatus'), required: true },
            { k: 'periodeEfektif', label: 'Periode Efektif', kind: 'text', required: true },
            { k: 'lokasi', label: 'Lokasi', kind: 'text' },
            { k: 'fungsiPelaksana', label: 'Fungsi pelaksana', kind: 'text' },
          ],
        },
        {
          title: 'Library ICoFR',
          fields: [
            {
              k: 'siklus',
              label: 'Segmen',
              kind: 'text',
              auto: true,
              view: (e, t) => nameOf(t, 'businessCycles')(segmenOf(t, e as unknown as Control)) || '-',
            },
            {
              k: 'jenis',
              label: 'Jenis Pengendalian',
              kind: 'text',
              auto: true,
              view: (e, t) => jenisOf(t, e as unknown as Control),
            },
            { k: 'proses', label: 'Proses', kind: 'text', when: (e, t) => isIcofr(t, e) },
            { k: 'subproses', label: 'Subproses', kind: 'text', when: (e, t) => isIcofr(t, e) },
            {
              k: 'bpa',
              label: 'Lineage BPA (IRMS)',
              kind: 'text',
              auto: true,
              full: true,
              view: (e, t) => lineageLabel(t, text(e.bp)),
            },
          ],
        },
        {
          title: 'Atribut ICoFR',
          fields: [
            { k: 'nature', label: 'Sifat Pengendalian', kind: 'select', opts: lovOpts('nature'), required: true },
            { k: 'type', label: 'Preventif / Detektif', kind: 'select', opts: lovOpts('ctlType'), required: true },
            {
              k: 'autoType',
              label: 'Jenis Pengendalian Otomatis',
              kind: 'select',
              opts: lovOpts('autoType'),
              when: (e) => e.nature === 'Pengendalian Otomatis',
            },
            {
              k: 'autoSubType',
              label: 'Sub-tipe otomatis',
              kind: 'text',
              when: (e) => e.nature === 'Pengendalian Otomatis',
            },
            { k: 'frequency', label: 'Frekuensi', kind: 'select', opts: lovOpts('frequency'), required: true },
            { k: 'level', label: 'Level', kind: 'select', opts: lovOpts('levels'), required: true },
            { k: 'scope', label: 'Klasifikasi (turunan)', kind: 'text', auto: true, view: (e, t) => controlClass(t, e) },
            {
              k: 'fraudRisk',
              label: 'Fraud Risk ICoFR (dari risiko)',
              kind: 'text',
              auto: true,
              view: (e, t) => fraudFlag(risksOf(t).filter((t) => asList(e.risks).includes(t.id))),
            },
            { k: 'coso', label: 'Komponen COSO', kind: 'select', opts: lovOpts('coso'), required: true },
            {
              k: 'cosoPrinciples',
              label: 'Prinsip COSO (ELC)',
              kind: 'multi',
              full: true,
              opts: () => COSO_PRINCIPLES.map((e, t) => [String(t + 1), `${t + 1}. ${e}`]),
              when: (e) => e.level === 'ELC',
              view: (e) => asList(e.cosoPrinciples).map(String).join(', ') || '-',
            },
            {
              k: 'cobit',
              label: 'Pemetaan COBIT',
              kind: 'multi',
              opts: lovOpts('cobit'),
              when: (e, t) => controlClass(t, e) === 'ITAC',
              view: (e) => asList(e.cobit).join(', ') || '-',
            },
          ],
        },
        {
          title: 'Dokumen dan referensi',
          fields: [
            { k: 'dokumenUtama', label: 'Dokumen Kontrol (utama)', kind: 'area' },
            { k: 'dokumenPendukung', label: 'Dokumen Kontrol di BRI (pendukung)', kind: 'area' },
            { k: 'referensiInternal', label: 'Referensi Internal', kind: 'area' },
            { k: 'referensiEksternal', label: 'Referensi Eksternal', kind: 'area' },
          ],
        },
        reviewSection(true),
      ],
      maps: [
        mapRequired('Risiko yang dimitigasi', 'risk', 'risks'),
        mapList('Unit Kerja', 'uk', 'unitKerja', { required: () => true }),
        mapList('IT Asset', 'it', 'itAssets', {
          required: (e, t) => ['ITAC', 'ITGC'].includes(controlClass(t, e)) || /ITDM/.test(text(e.nature)),
        }),
        mapList('FSLI', 'fsli', 'fsli', { required: (e, t) => isIcofr(t, e) && e.level !== 'ITGC', when: (e, t) => isIcofr(t, e) }),
        mapList('Kontrol ITGC terkait (IT Audit)', 'ctl', 'itgcLinks', {
          filter: (e) => e.level === 'ITGC' && !e.additional,
          when: (e) => e.level !== 'ITGC',
        }),
      ],
      children: (_, t) => [
        { label: 'Unit Kerja', ids: asList(t.unitKerja) },
        { label: 'IT Asset', ids: asList(t.itAssets) },
        { label: 'FSLI', ids: asList(t.fsli) },
      ],
      reuse: (e, t) => e.mapa.filter((e) => e.status !== 'Closed' && e.controls.some((e) => e.ctl === t.id)).map((e) => `Masih dalam program ${e.nomor}.`),
    },
    fsli: {
      key: 'fsli',
      coll: 'fsli',
      title: 'FSLI',
      brd: 'BRD 19',
      sop: 'RCM Process Summary',
      prefix: 'FSLI',
      source: 'IRMS',
      blank: { bs: 'Tidak', pl: 'Tidak', group: 'BS', significant: 'Tidak', inScope: [], glAccounts: [], desc: '' },
      sections: [
        {
          title: 'Informasi FSLI',
          fields: [
            nomorField,
            idField,
            nameField('Nama FSLI'),
            activeField,
            descField('Deskripsi FSLI'),
            { k: 'group', label: 'Kelompok', kind: 'select', opts: lovOpts('fsliGroup'), required: true },
            yesNoField('bs', 'Impact terhadap Balance Sheet', { required: true }),
            yesNoField('pl', 'Impact terhadap Profit and Loss', { required: true }),
          ],
        },
        {
          title: 'Ruang lingkup ICoFR (Lini 2)',
          fields: [
            yesNoField('significant', 'Akun signifikan', {
              auto: true,
              view: (e) => `${text(e.significant) || '-'} (hasil penentuan ruang lingkup Department ICOFR)`,
            }),
            {
              k: 'inScope',
              label: 'In-scope per siklus',
              kind: 'multi',
              opts: lovOpts('icofrSiklus'),
              view: (e) => asList(e.inScope).join(', ') || '-',
            },
          ],
        },
      ],
      maps: [
        mapReadOnly({
          title: 'Kontrol',
          target: 'ctl',
          get: (e, t) => controlsOf(e).filter((e) => asList(e.fsli).includes(t.id)).map((e) => e.id),
        }),
      ],
    },
    it: {
      key: 'it',
      coll: 'itAssets',
      title: 'IT Asset',
      brd: 'BRD 18',
      sop: 'SOP Type Asset',
      prefix: 'ITA',
      source: 'Sistem eksternal',
      blank: {
        type: 'Aplikasi',
        assetClass: 'Aplikasi',
        customerImpacting: 'Tidak',
        owner: '',
        significant: 'Tidak',
        components: [],
        desc: '',
      },
      sections: [
        {
          title: 'Informasi IT Asset',
          fields: [
            nomorField,
            idField,
            nameField('Nama IT Asset', true),
            activeField,
            descField('Deskripsi IT Asset', true),
            {
              k: 'assetClass',
              label: 'Tipe IT Asset',
              kind: 'select',
              opts: lovOpts('assetClass'),
              ext: true,
              required: true,
            },
            {
              k: 'nonAppType',
              label: 'Tipe IT Asset Non-aplikasi',
              kind: 'select',
              opts: lovOpts('nonAppType'),
              ext: true,
              when: (e) => e.assetClass === 'Non-Aplikasi',
            },
            yesNoField('customerImpacting', 'Customer Impacting', { required: true }),
            { k: 'owner', label: 'Pemilik IT Asset', kind: 'select', opts: divisionNames, ext: true },
          ],
        },
        {
          title: 'Ruang lingkup ICoFR (Lini 2)',
          fields: [
            yesNoField('significant', 'Aplikasi signifikan', {
              auto: true,
              when: (e) => e.assetClass === 'Aplikasi',
              view: (e) => e.significant === 'Ya' ? 'Ya, wajib diuji ITGC penuh' : 'Tidak',
            }),
          ],
        },
      ],
      maps: [
        mapList('IT Asset Non-Aplikasi', 'it', 'components', {
          filter: (e) => e.assetClass === 'Non-Aplikasi',
          when: (e) => e.assetClass === 'Aplikasi',
        }),
        mapReadOnly({
          title: 'Kontrol',
          target: 'ctl',
          get: (e, t) => controlsOf(e).filter((e) => asList(e.itAssets).includes(t.id)).map((e) => e.id),
        }),
        mapReadOnly({
          title: 'Risiko',
          target: 'risk',
          get: (e, t) => risksOf(e).filter((e) => asList(e.itAssets).includes(t.id)).map((e) => e.id),
        }),
      ],
      children: (_, t) => [{ label: 'IT Asset Non-Aplikasi', ids: asList(t.components) }],
      reuse: (e, t) => controlsOf(e).some((e) => asList(e.itAssets).includes(t.id))
        ? [`Masih dipetakan ke ${controlsOf(e).filter((e) => asList(e.itAssets).includes(t.id)).length} kontrol.`]
        : [],
    },
    div: {
      key: 'div',
      coll: 'divisi',
      title: 'Divisi / Kantor Cabang',
      brd: 'BRD 16',
      sop: '',
      prefix: 'DIV',
      source: 'Sistem eksternal',
      blank: { type: 'Divisi', desc: '' },
      sections: [
        {
          title: 'Informasi Divisi / Kantor Cabang',
          fields: [
            nomorField,
            idField,
            nameField('Nama Divisi / Kantor Cabang', true),
            activeField,
            descField('Deskripsi', true),
            {
              k: 'type',
              label: 'Tipe',
              kind: 'select',
              opts: () => ['Divisi', 'Regional Office', 'Department', 'Group'],
              ext: true,
            },
          ],
        },
        {
          title: 'Stakeholder',
          fields: [
            { k: 'pic', label: 'PIC Divisi / Kantor Cabang', kind: 'select', opts: employeeNames, ext: true, required: true },
          ],
        },
      ],
      maps: [
        mapReadOnly({
          title: 'Unit Kerja',
          target: 'uk',
          get: (e, t) => records(e, 'unitKerja').filter((e) => e.parent === t.id).map((e) => e.id),
        }),
        mapReadOnly({ title: 'Kontrol', target: 'ctl', get: (e, t) => controlsOfDivision(e, t.id) }),
      ],
      children: (e, t) => [{ label: 'Unit Kerja', ids: activeIds(e, 'unitKerja', (e) => e.parent === t.id) }],
    },
    uk: {
      key: 'uk',
      coll: 'unitKerja',
      title: 'Unit Kerja',
      brd: 'BRD 15',
      sop: 'SOP Modul 1 tipologi Unit Kerja',
      prefix: 'UK',
      source: 'Sistem eksternal',
      blank: { type: 'Desk', parent: '', desc: '' },
      sections: [
        {
          title: 'Informasi Unit Kerja',
          fields: [
            nomorField,
            idField,
            nameField('Nama Unit Kerja', true),
            activeField,
            descField('Deskripsi', true),
            {
              k: 'type',
              label: 'Tipe',
              kind: 'select',
              opts: () => ['Desk', 'Team', 'Kantor Cabang', 'BRI Unit'],
              ext: true,
            },
          ],
        },
        {
          title: 'Stakeholder',
          fields: [
            { k: 'manager', label: 'Business Unit Manager', kind: 'select', opts: employeeNames, ext: true, required: true },
          ],
        },
      ],
      maps: [
        {
          title: 'Divisi / Kantor Cabang',
          target: 'div',
          one: true,
          get: (_, t) => t.parent ? [text(t.parent)] : [],
          set: (_, t, n) => {
            t.parent = n[0] ?? ''
          },
          required: () => true,
        },
        mapReadOnly({
          title: 'Kontrol',
          target: 'ctl',
          get: (e, t) => controlsOf(e).filter((e) => asList(e.unitKerja).includes(t.id)).map((e) => e.id),
        }),
      ],
      children: (_, t) => [{ label: 'Divisi / Kantor Cabang', ids: t.parent ? [text(t.parent)] : [] }],
      reuse: (e, t) => controlsOf(e).some((e) => asList(e.unitKerja).includes(t.id))
        ? [`Masih dipetakan ke ${controlsOf(e).filter((e) => asList(e.unitKerja).includes(t.id)).length} kontrol.`]
        : [],
    },
    user: {
      key: 'user',
      coll: 'users',
      title: 'User',
      brd: 'BRD 17',
      sop: '',
      prefix: 'USR',
      source: 'HRIS',
      blank: { role: 'ATA', unit: '', jabatan: '' },
      sections: [
        {
          title: 'Informasi User',
          fields: [
            nomorField,
            { ...idField, label: 'ID' },
            nameField('Nama User', true),
            activeField,
            { k: 'nip', label: 'Kode User (NIP)', kind: 'text', ext: true },
            { k: 'jabatan', label: 'Jabatan', kind: 'text', ext: true },
            { k: 'unit', label: 'Unit (HRIS)', kind: 'text', ext: true },
            { k: 'uk', label: 'Unit Kerja / Divisi', kind: 'select', opts: divisionPairs, ext: true, view: viaName('divisi', 'uk') },
          ],
        },
      ],
      maps: [],
    },
  }
}

function mapRequired(title: string, target: MdKey, field: string): MapDef {
  return mapList(title, target, field, { required: () => true })
}

const COSO_PRINCIPLES = [
  'Komitmen pada integritas dan nilai etika',
  'Independensi dan pengawasan oleh Dewan',
  'Struktur, wewenang, dan tanggung jawab',
  'Komitmen pada kompetensi',
  'Akuntabilitas',
  'Tujuan yang jelas',
  'Identifikasi dan analisis risiko',
  'Penilaian risiko kecurangan',
  'Identifikasi perubahan signifikan',
  'Pemilihan aktivitas pengendalian',
  'Pengendalian umum atas teknologi',
  'Penerapan melalui kebijakan dan prosedur',
  'Informasi yang relevan dan berkualitas',
  'Komunikasi internal',
  'Komunikasi eksternal',
  'Evaluasi berkelanjutan dan terpisah',
  'Evaluasi dan komunikasi defisiensi',
]

const LEVEL_TONE = { Rendah: 'green', Sedang: 'amber', Tinggi: 'red' } as const

interface DraftProps {
  edit: boolean
  get: DraftGet
  set: DraftSet
}

function IpoAssertions({ d, edit, get, set }: DraftProps & { d: Data }) {
  const groups: Array<[string, string, [string, string][]]> = [
    ['ipo', 'Information Processing Objective', d.lov.ipo],
    ['assertions', 'Asersi Laporan Keuangan', d.lov.assertions],
  ]
  return edit ? (
    <div className="flex flex-col gap-4 min-w-0">
      {groups.map(([key, label, items]) => (
        <CheckboxField
          key={key}
          label={label}
          columns={2}
          value={get<string[]>(key, [])}
          onChange={(value) => set(key, value)}
          items={items.map(([code, name]) => ({ id: code, label: `${code} ${name}` }))}
        />
      ))}
    </div>
  ) : (
    <div className="flex flex-col gap-4 min-w-0">
      {groups.map(([key, label, items]) => (
        <DataTable
          key={key}
          label={label}
          rowKey={(row) => row[0]}
          rows={items}
          columns={[
            { id: 'c', header: label, cell: (row) => `${row[0]}, ${row[1]}` },
            {
              id: 'v',
              header: 'Tanda',
              align: 'end',
              cell: (row) => (get<string[]>(key, []).includes(row[0]) ? <Icon name="check" size={16} /> : '-'),
            },
          ]}
        />
      ))}
    </div>
  )
}

function ControlRiskPanel({ edit, get, set }: DraftProps) {
  const factors = get<number[] | null>('rrFactors', null) ?? []
  const amount = get<number | null>('rrAmount', null)
  const rating = controlRiskRating(factors, amount)
  const setFactor = (index: number, score: number) => {
    set(
      'rrFactors',
      RR_FACTORS.map((_, i) => (i === index ? score : (factors[i] ?? 0))),
    )
  }
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <DataTable
        label="Faktor kualitatif"
        rowKey={(row) => row[0]}
        rows={RR_FACTORS}
        columns={[
          {
            id: 'f',
            header: 'Faktor kualitatif',
            cell: (row) => (
              <>
                {row[0]}
                <div>
                  <MutedText>{row[1]}</MutedText>
                </div>
              </>
            ),
          },
          {
            id: 's',
            header: 'Skor (1-3)',
            align: 'end',
            cell: (row) => {
              const index = RR_FACTORS.indexOf(row)
              return edit ? (
                <Select
                  label={`Skor ${row[0]}`}
                  labelHidden
                  size="md"
                  items={['1', '2', '3'].map((s) => ({ id: s, label: s }))}
                  value={factors[index] ? String(factors[index]) : null}
                  onChange={(key) => setFactor(index, Number(key))}
                />
              ) : (
                (factors[index] ?? '-')
              )
            },
          },
        ]}
      />
      <FieldGrid
        columns="auto"
        fields={[
          {
            label: 'Nilai terdampak (kuantitatif)',
            value: edit ? (
              <TextField
                label="Nilai terdampak"
                labelHidden
                size="md"
                type="number"
                value={amount == null ? '' : String(amount)}
                onChange={(value) => set('rrAmount', value === '' ? null : Number(value))}
              />
            ) : amount == null ? (
              '-'
            ) : (
              rupiahId(amount)
            ),
          },
          {
            label: 'Ambang kuantitatif',
            value: `Rendah < ${rupiahId(DEFAULT_THRESHOLDS[0])} ≤ Sedang < ${rupiahId(DEFAULT_THRESHOLDS[1])} ≤ Tinggi`,
          },
          { label: 'Total kualitatif', value: rating ? `${rating.total} (${rating.qual})` : '-' },
          {
            label: 'Tingkat Risiko Pengendalian',
            value: rating ? (
              <StatusPill label={rating.level} tone={LEVEL_TONE[rating.level]} />
            ) : (
              <MutedText>Isi sembilan skor dan nilai terdampak</MutedText>
            ),
          },
        ]}
      />
      <DataTable
        label="Matriks risiko pengendalian"
        rowKey={(row) => `row-${row}`}
        rows={[...RISK_LEVELS].reverse() as Level[]}
        columns={[
          { id: 'q', header: 'Kuantitatif \\ Kualitatif', cell: (row) => <b>{row}</b> },
          ...(RISK_LEVELS as Level[]).map((qual) => ({
            id: `col-${qual}`,
            header: qual,
            cell: (quant: Level) =>
              rating && rating.quant === quant && rating.qual === qual ? (
                <StatusPill
                  label={CONTROL_RISK_MATRIX[quant][qual]}
                  tone={LEVEL_TONE[CONTROL_RISK_MATRIX[quant][qual]]}
                  size="sm"
                />
              ) : (
                CONTROL_RISK_MATRIX[quant][qual]
              ),
          })),
        ]}
      />
      <ProposalNote>
        Ambang kuantitatif di sini ilustrasi; BRI menetapkannya per periode dari Performance Materiality. Tingkat Risiko
        Pengendalian disimpan di kontrol (riskRating) dan dibaca pengujian untuk ukuran sampel.
      </ProposalNote>
    </div>
  )
}

function AuditDataPanel({ d, ctl }: { d: Data; ctl: MdRecord }) {
  const kkpas = d.kkpa.filter((k) => k.controls.includes(ctl.id))
  const latest = (kind: string) =>
    d.kke.filter((k) => k.ctl === ctl.id && k.kind === kind && k.hasil !== 'Belum Diuji').map((k) => k.hasil)[0]
  const design = latest('ToD')
  const operation = latest('ToE')
  const findings = d.kkpt.filter((k) => k.ctl === ctl.id)
  const open = findings.filter((k) => k.status !== 'Closed' && k.remediasi !== 'Remediasi Telah Selesai Dilakukan')
  const minutes = (kkpa: (typeof kkpas)[number]) => {
    const total = (kkpa.timesheet?.entries ?? []).reduce((sum, entry) => sum + entry.min, 0)
    return total ? Math.round(total / Math.max(1, kkpa.controls.length)) : null
  }
  const actual = kkpas.map(minutes).filter((m): m is number => m != null)
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <FieldGrid
        columns={3}
        fields={[
          { label: 'Program Audit', full: true, value: text(ctl.programAudit) || '-' },
          { label: 'Metode Pengujian', value: asList(ctl.testMethods).join(', ') || '-' },
          {
            label: 'Durasi pengujian per sampel (manual)',
            value: ctl.durasiManual ? `${text(ctl.durasiManual)} menit` : '-',
          },
          {
            label: 'Durasi pengujian (sistem, rata-rata KKPA)',
            value: actual.length ? `${Math.round(actual.reduce((sum, m) => sum + m, 0) / actual.length)} menit` : '-',
          },
          { label: 'Rating Efektivitas Desain (ToD terakhir)', value: design ?? 'Belum Diuji' },
          { label: 'Rating Efektivitas Operasional (ToE terakhir)', value: operation ?? 'Belum Diuji' },
          { label: 'Compliance Status', value: complianceStatus(design, operation) },
          { label: 'Total Temuan', value: findings.length },
          { label: 'Total Temuan Belum Terselesaikan', value: open.length },
        ]}
      />
      <DataTable
        label="Aktualisasi pengujian kontrol"
        rowKey={(row) => row.id}
        rows={kkpas}
        empty="Belum pernah diuji."
        columns={[
          {
            id: 'mapa',
            header: 'Nomor MAPA',
            cell: (row) => (
              <DocLink href={`/icofr/mapa/${row.mapa}`}>{d.mapa.find((m) => m.id === row.mapa)?.nomor ?? row.mapa}</DocLink>
            ),
          },
          { id: 'kkpa', header: 'Nomor KKPA', cell: (row) => <DocLink href={`/icofr/kkpa/${row.id}`}>{row.nomor}</DocLink> },
          { id: 'ata', header: 'ATA', cell: (row) => d.users.find((u) => u.id === row.ata)?.name ?? row.ata },
          {
            id: 'tod',
            header: 'Efektivitas Desain',
            cell: (row) => d.kke.find((k) => k.kkpa === row.id && k.ctl === ctl.id && k.kind === 'ToD')?.hasil ?? '-',
          },
          {
            id: 'toe',
            header: 'Efektivitas Operasional',
            cell: (row) => d.kke.find((k) => k.kkpa === row.id && k.ctl === ctl.id && k.kind === 'ToE')?.hasil ?? '-',
          },
          {
            id: 'dur',
            header: 'Durasi aktual',
            align: 'end',
            cell: (row) => (minutes(row) == null ? '-' : `${minutes(row)} menit`),
          },
        ]}
      />
    </div>
  )
}

interface SkaiInput {
  at: string
  user: string
  text: string
}

interface RclStep {
  step: string
  by: string
  at: string
}

function RclFlowPanel({ d, coll, rec }: { d: Data; coll: string; rec: MdRecord }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const flow = asList<RclStep>(rec.rclFlow)
  const inputs = asList<SkaiInput>(rec.skaiInput)
  const canGive = ['SKAI', 'KAI', 'KDASQ', 'TLASQ'].includes(currentRole(d))
  const send = () => {
    store.update((data) => {
      const target = records(data, coll).find((r) => r.id === rec.id)
      if (target)
        target.skaiInput = [{ at: nowStamp(), user: currentUser(data).name, text: input.trim() }, ...asList(target.skaiInput)]
    })
    toast({
      tone: 'ok',
      title: 'Masukan terkirim',
      message: 'Masukan SKAI dicatat dan diteruskan ke ORD/DRD (simulasi).',
    })
    setInput('')
    setOpen(false)
  }
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <DataTable
        label="Alur RCL"
        rowKey={(row) => row.step}
        rows={flow}
        empty="Belum ada alur RCL dari IRMS (record dibuat di BRISMA)."
        columns={[
          { id: 'step', header: 'Tahap', cell: (row) => <b>{row.step}</b> },
          { id: 'by', header: 'Oleh', cell: (row) => row.by },
          { id: 'at', header: 'Tanggal', cell: (row) => formatDate(row.at) },
        ]}
      />
      {inputs.map((item) => (
        <Callout key={item.at + item.text}>
          <b>Masukan SKAI</b> ({item.user}, {formatDate(item.at)}): {item.text}
        </Callout>
      ))}
      {canGive && (
        <div>
          <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setOpen(true)}>
            Beri masukan SKAI
          </Button>
        </div>
      )}
      {open && (
        <Dialog
          isOpen
          onOpenChange={(isOpen) => !isOpen && setOpen(false)}
          title="Masukan SKAI untuk RCL"
          footer={(close) => (
            <>
              <Button variant="secondary" onPress={close}>
                Cancel
              </Button>
              <Button isDisabled={!input.trim()} onPress={send}>
                Kirim
              </Button>
            </>
          )}
        >
          <TextField label="Masukan" isRequired rows={3} value={input} onChange={setInput} autoFocus />
        </Dialog>
      )}
    </div>
  )
}

function AuditHistoryPanel({ d, ctlIds }: { d: Data; ctlIds: string[] }) {
  const mapas = d.mapa.filter((m) => m.controls.some((c) => ctlIds.includes(c.ctl)))
  const profile = aggregateProfile(ctlIds.map((id) => controlResult(d, id)))
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <DataTable
        label="Historikal audit"
        rowKey={(row) => row.id}
        rows={mapas}
        empty="Belum ada MAPA atas kontrol unit ini."
        columns={[
          { id: 'nomor', header: 'Nomor MAPA', cell: (row) => <DocLink href={`/icofr/mapa/${row.id}`}>{row.nomor}</DocLink> },
          {
            id: 'tahun',
            header: 'Tahun Audit',
            cell: (row) => (row.start ?? row.nomor.match(/20\d\d/)?.[0] ?? '-').slice(0, 4),
          },
          {
            id: 'n',
            header: 'Kontrol unit diuji',
            align: 'end',
            cell: (row) => row.controls.filter((c) => ctlIds.includes(c.ctl)).length,
          },
          {
            id: 'res',
            header: 'Hasil',
            cell: (row) =>
              aggregateProfile(row.controls.filter((c) => ctlIds.includes(c.ctl)).map((c) => controlResult(d, c.ctl))).label,
          },
        ]}
      />
      <FieldGrid
        columns={3}
        fields={[
          { label: 'Agregasi Profil Audit', value: <StatusPill label={profile.label} size="sm" /> },
          { label: 'Kontrol diuji', value: `${profile.tested} dari ${ctlIds.length}` },
          { label: 'Efektif / Tidak Efektif', value: `${profile.effective} / ${profile.ineffective}` },
        ]}
      />
      <ProposalNote>
        Rumus agregasi profil audit adalah usulan (hasil terakhir ToE atau ToD per kontrol) sampai BRI menetapkannya.
      </ProposalNote>
    </div>
  )
}

const controlsOfUnit = (d: Data, unitId: string) =>
  d.controls.filter((c) => !c.additional && asList(c.unitKerja).includes(unitId)).map((c) => c.id)

interface GlAccount {
  gl: string
  sap: string
  name: string
}

function GlAccountsTable({ rec }: { rec: MdRecord }) {
  return (
    <DataTable
      label="Akun GL"
      rowKey={(row) => row.gl}
      rows={asList<GlAccount>(rec.glAccounts)}
      empty="Belum ada akun GL."
      columns={[
        { id: 'gl', header: 'GL BRINET', cell: (row) => row.gl },
        { id: 'sap', header: 'Akun SAP', cell: (row) => row.sap },
        { id: 'name', header: 'Nama akun', cell: (row) => row.name },
      ]}
    />
  )
}

function ItgcCoverageTable({ d, rec }: { d: Data; rec: MdRecord }) {
  const coverage = itgcCoverage(d)
  return (
    <DataTable
      label="Cakupan ITGC"
      rowKey={(row) => row[0]}
      rows={ITGC_DOMAINS}
      columns={[
        { id: 'dom', header: 'Domain ITGC', cell: (row) => row[1] },
        {
          id: 'cov',
          header: 'Mencakup aplikasi ini',
          cell: (row) => (coverage.covers(row[0], rec.id) ? 'Ya' : <span className="text-gray-700">Belum dipetakan</span>),
        },
        { id: 'st', header: 'Hasil', cell: (row) => <StatusPill label={coverage.dom[row[0]].status} size="sm" /> },
      ]}
    />
  )
}

function RclProposalTable({ d, ctl }: { d: Data; ctl: string }) {
  const proposed = d.kkpt.filter((k) => k.ctl === ctl && k.usulanRcl)
  return proposed.length ? (
    <DataTable
      label="Usulan pemutakhiran RCL"
      rowKey={(row) => row.id}
      rows={proposed}
      columns={[
        {
          id: 'k',
          header: 'Matriks Defisiensi',
          nowrap: true,
          cell: (row) => <DocLink href={`/icofr/kkpt/${row.id}`}>{row.nomor ?? row.id}</DocLink>,
        },
        { id: 'n', header: 'Usulan', cell: (row) => row.usulanRcl?.note },
        { id: 'b', header: 'Diajukan', cell: (row) => `${row.usulanRcl?.by}, ${row.usulanRcl?.at}` },
        {
          id: 's',
          header: 'Status',
          cell: (row) => <StatusPill label={row.usulanRcl?.status ?? ''} tone="blue" size="sm" />,
        },
      ]}
    />
  ) : (
    <MutedText>No finding proposed an RCL change for this control.</MutedText>
  )
}

const ACCESS_ACTIONS = ['Create', 'Read', 'Update', 'Delete']

const MENU_ITEMS = NAV.flatMap((section) =>
  section.items.map((item) => ({ href: item.href, label: `${section.title}: ${item.label}` })),
)

function AccessMatrix({ edit, get, set, role }: DraftProps & { role: string }) {
  const access = get<Record<string, string[]>>('access', {})
  const hasAccess = (href: string, action: string) =>
    (access[href] ?? (Object.keys(access).length ? [] : ['Read'])).includes(action)
  const toggle = (href: string, action: string, on: boolean) => {
    const current = access[href] ?? (Object.keys(access).length ? [] : ['Read'])
    set('access', {
      ...(Object.keys(access).length ? access : Object.fromEntries(MENU_ITEMS.map((item) => [item.href, ['Read']]))),
      [href]: on ? [...current.filter((a) => a !== action), action] : current.filter((a) => a !== action),
    })
  }
  const active = get<string>('accessActive', 'Aktif')
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <FieldGrid
        fields={[
          { label: 'Peran', value: role || '-' },
          {
            label: 'Status User Access Matrix',
            value: edit ? (
              <Select
                label="Status User Access Matrix"
                size="md"
                items={['Aktif', 'Tidak Aktif'].map((s) => ({ id: s, label: s }))}
                value={active}
                onChange={(key) => set('accessActive', String(key ?? 'Aktif'))}
              />
            ) : (
              <StatusPill label={active} size="sm" />
            ),
          },
        ]}
      />
      <DataTable
        label="User Access Matrix"
        rowKey={(row) => row.href}
        rows={MENU_ITEMS}
        columns={[
          { id: 'menu', header: 'Menu BRISMA', cell: (row) => row.label },
          ...ACCESS_ACTIONS.map((action) => ({
            id: action,
            header: action,
            align: 'end' as const,
            cell: (row: (typeof MENU_ITEMS)[number]) =>
              edit ? (
                <Checkbox
                  aria-label={`${action} ${row.href}`}
                  isSelected={hasAccess(row.href, action)}
                  onChange={(on) => toggle(row.href, action, on)}
                />
              ) : hasAccess(row.href, action) ? (
                <Icon name="check" size={16} />
              ) : (
                '-'
              ),
          })),
        ]}
      />
      {!edit && (
        <MutedText>
          The Admin BRISMA changes the matrix with Change, then submits it for approval; it applies when approved.
        </MutedText>
      )}
    </div>
  )
}

export function extraSections(d: Data, key: MdKey, rec: MdRecord, edit: boolean, get: DraftGet, set: DraftSet): ReactNode {
  return key === 'ctl' ? (
    <>
      {isIcofr(d, rec) && (
        <Section title="IPO dan asersi">
          <IpoAssertions d={d} edit={edit} get={get} set={set} />
        </Section>
      )}
      <Section title="Atribut Kontrol">
        <DataTable
          label="Atribut kontrol"
          rowKey={(row) => row.id}
          rows={asList<{ id: string; desc: string; docs?: string[] }>(rec.attributes)}
          empty="Belum ada atribut."
          columns={[
            { id: 'id', header: 'Kode atribut', nowrap: true, cell: (row) => row.id },
            { id: 'desc', header: 'Deskripsi atribut kontrol', cell: (row) => row.desc },
            {
              id: 'docs',
              header: 'Dokumen pendukung',
              cell: (row) => (row.docs?.length ? <ol className="m-0 pl-4">{row.docs.map((doc) => <li key={doc}>{doc}</li>)}</ol> : '-'),
            },
          ]}
        />
      </Section>
      <Section title="Tingkat risiko pengendalian">
        <ControlRiskPanel edit={edit} get={get} set={set} />
      </Section>
      <Section title="Data audit (Lini 3)">
        <AuditDataPanel d={d} ctl={rec} />
      </Section>
      <Section title="Usulan pemutakhiran RCL dari temuan">
        <RclProposalTable d={d} ctl={rec.id} />
      </Section>
      <Section title="Alur RCL (IRMS)">
        <RclFlowPanel d={d} coll="controls" rec={rec} />
      </Section>
    </>
  ) : key === 'bc' ? (
    <Section title="Versi RCM">
      <RcmVersionsPanel seg={rec.id} />
    </Section>
  ) : key === 'risk' ? (
    <Section title="Alur RCL (IRMS)">
      <RclFlowPanel d={d} coll="risks" rec={rec} />
    </Section>
  ) : key === 'user' ? (
    <Section title="User Access Matrix">
      <AccessMatrix edit={edit} get={get} set={set} role={text(rec.role)} />
    </Section>
  ) : key === 'uk' ? (
    <Section title="Historikal Audit">
      <AuditHistoryPanel d={d} ctlIds={controlsOfUnit(d, rec.id)} />
    </Section>
  ) : key === 'div' ? (
    <Section title="Historikal Audit">
      <AuditHistoryPanel d={d} ctlIds={controlsOfDivision(d, rec.id)} />
    </Section>
  ) : key === 'fsli' ? (
    <Section title="Akun GL">
      <GlAccountsTable rec={rec} />
    </Section>
  ) : key === 'it' && rec.assetClass === 'Aplikasi' && rec.significant === 'Ya' ? (
    <Section title="ITGC wajib (aplikasi signifikan)">
      <ItgcCoverageTable d={d} rec={rec} />
    </Section>
  ) : null
}

export const ENTITIES = buildEntities()
