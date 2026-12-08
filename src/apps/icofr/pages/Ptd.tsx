import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Button } from '../../../components/ui/Button'
import { Checkbox } from '../../../components/ui/Checkbox'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, LinkList, MultiLine, MutedText, NotFound } from '../../../components/ui/Detail'
import { DateField } from '../../../components/ui/DateRangeField'
import { Dialog } from '../../../components/ui/Dialog'
import { EditSelect, EditText, SaveDraftButton } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList, breakSlashes } from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { Meta } from '../../../components/ui/Tag'
import { SteppedPage } from '../../../components/ui/Steps'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { cx } from '../../../lib/cx'
import { saveDraft, useDraft } from '../../../lib/draft'
import { formatDate, rupiah } from '../../../lib/format'
import { collection, currentRole } from '../../../lib/store'
import type { Tone } from '../../../lib/tones'
import { canSubmit, listWorkflow, pushHistory, type WfRecord } from '../../../lib/workflow'
import { store, useData, type Data } from '../data'
import type { Kkpe, KkpeKotak, Kkpt, Ptd } from '../data/types'
import { InnerLink, LevelPill, SubHeading, fail, lockNote, pickColumn } from '../fieldwork'
import { PROTOTYPE_DATE, ktaNames, ktasOf, names } from '../lookups'
import { materialityOf, useProjectFilter } from '../project'
import { deficiencyLevel, kkpeLevel, kkpeVerdict, type DeficiencyLevel } from '../ptd'
import { DONE_REMEDIATION } from '../workflow'
import { Gap } from '../../../components/review/Annotations'

type Box = keyof KkpeKotak | 'k7'
type KotakAnswers = Partial<Record<Box, { ans?: string; just?: string }>>
type SaveKotak = (box: Box, field: 'ans' | 'just', value: string) => void
type Ground = { key: string; fsli: string; dir: string; items: Array<{ kkpe: Kkpe; amount: number }> }
type Group = Ground & { no: string; total: number }
type Eligibility = { eligible: boolean; reason: string }
type Check = { errors: string[]; warnings?: string[] }
type KkpeSummary = { id: string; status: string; level: DeficiencyLevel | null }
type FsliSummary = { no: string; eligible: boolean; generated: boolean; level: DeficiencyLevel | null }
type FormedFsli = NonNullable<Ptd['fsliKkptd']>[number]
type Formed = FormedFsli & { g: Group & Eligibility }
type SaveFsli = (key: string, box: Box, field: 'ans' | 'just', value: string) => void
type KkptdStatus = 'Dihapus' | 'Belum terbentuk' | 'Proceed' | 'New'
type Option = { id: string; label: string }

export function KotakCard({
  title,
  meta,
  off = false,
  active = false,
  rows,
}: {
  title: string
  meta?: string
  off?: boolean
  active?: boolean
  rows: Array<{ label: string; value: ReactNode }>
}) {
  return (
    <div
      className={cx(
        'p-4 rounded-lg font-sans text-14 leading-[20px] transition-[box-shadow,opacity] duration-200',
        off ? 'bg-canvas text-gray-400' : 'text-ink',
        active ? 'shadow-[inset_0_0_0_1px_var(--color-brand-600),0_0_0_4px_var(--color-brand-100)]' : 'shadow-[inset_0_0_0_1px_var(--color-line)]',
      )}
    >
      <h4 className="mt-0 mx-0 mb-1 text-14 leading-[20px] font-semibold">{title}</h4>
      {meta && <span className="text-12 leading-[18px] text-gray-700 tracking-[.03em]">{meta}</span>}
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[128px_minmax(0,_1fr)] gap-3 items-start mt-3">
          <span className="text-14 font-medium leading-[20px] text-gray-700 pt-2">{row.label}</span>
          <div className="min-w-0">{row.value}</div>
        </div>
      ))}
    </div>
  )
}

const VERDICT_TONE = {
  none: 'bg-canvas text-gray-700',
  warn: 'bg-amber-25 text-amber-600',
  info: 'bg-brand-100 text-brand-800',
  danger: 'bg-red-25 text-red-700',
}

function Verdict({ tone = 'none', children }: { tone?: keyof typeof VERDICT_TONE; children: ReactNode }) {
  return (
    <div className={cx('py-3 px-4 rounded-lg text-center font-sans text-16 leading-[24px]', VERDICT_TONE[tone])}>{children}</div>
  )
}

const KOTAK_QUESTIONS: Array<{ k: Box; q: string; ref: string; rule: string }> = [
  {
    k: 'k1',
    q: 'Apakah defisiensi berhubungan langsung dengan pencapaian satu atau lebih asersi atas laporan keuangan?',
    ref: '',
    rule: 'Ya: Kotak 2; Tidak: Kotak 4',
  },
  {
    k: 'k2',
    q: 'Apakah terdapat kemungkinan (likelihood) dari salah saji dihasilkan dari defisiensi (atau kombinasi defisiensi)?',
    ref: 'AS2201.64-65',
    rule: 'Ya: Kotak 3; Tidak: Kotak 4',
  },
  {
    k: 'k3',
    q: 'Apakah terdapat kemungkinan magnitude dari potensi salah saji (dengan mempertimbangkan faktor-faktor material bagi laporan keuangan)?',
    ref: 'AS2201.66-67',
    rule: 'Ya: Kotak 5; Tidak: Kotak 4',
  },
  {
    k: 'k5',
    q: 'Apakah terdapat pengendalian yang dapat beroperasi secara efektif pada tingkat ketepatan yang cukup untuk mencegah atau mendeteksi salah saji material laporan keuangan?',
    ref: 'AS2201.68',
    rule: 'Ya: Kotak 4; Tidak: kesimpulan MW',
  },
  {
    k: 'k4',
    q: 'Apakah defisiensi (atau kombinasi defisiensi) cukup penting untuk mendapat perhatian dari yang bertanggung jawab atas pengawasan laporan keuangan perusahaan?',
    ref: 'AS2201.A11',
    rule: 'Ya: Kotak 6; Tidak: kesimpulan CD, Kotak 7 aktif',
  },
  {
    k: 'k6',
    q: 'Akankah individu yang berpengetahuan luas, kompeten dan objektif (seperti prudent official) menyimpulkan defisiensi (atau kombinasi defisiensi) sebagai material weakness?',
    ref: 'AS2201.18 & 70',
    rule: 'Ya: kesimpulan MW; Tidak: kesimpulan SD, Kotak 7 aktif',
  },
  {
    k: 'k7',
    q: 'Apakah terdapat beberapa pengendalian defisiensi dan/atau defisiensi signifikan yang mempengaruhi account balance atau disclosure dari laporan keuangan yang sama?',
    ref: 'AS2201.65',
    rule: 'Automated by System',
  },
]

export const BOX_NO: Record<Box, number> = { k1: 1, k2: 2, k3: 3, k4: 4, k5: 5, k6: 6, k7: 7 }

const LEVEL_NAME: Record<DeficiencyLevel, string> = {
  CD: 'Defisiensi Kontrol (CD)',
  SD: 'Defisiensi Signifikan (SD)',
  MW: 'Kelemahan Material (MW)',
}

const LEVEL_RANK: Record<DeficiencyLevel, number> = { CD: 1, SD: 2, MW: 3 }

export const MATERIALITY_THRESHOLD = 25e9

function highestLevel(d: Data, ptdId: string) {
  let top: DeficiencyLevel | null = null
  for (const kkpe of d.kkpe.filter((k) => k.ptd === ptdId)) {
    const level = kkpeLevel(kkpe)
    if (level && (!top || LEVEL_RANK[level] > LEVEL_RANK[top])) top = level
  }
  return top
}

export const financialRisk = (kkpe: Pick<Kkpe, 'fin'>) => (kkpe.fin ?? []).reduce((sum, f) => sum + (+f.amount || 0), 0)

export function pathLabel(verdict: { path: string[]; level: DeficiencyLevel | null }) {
  return verdict.path.map((box) => `Kotak ${BOX_NO[box as Box]}`).join(' → ') + (verdict.level ? ` → ${verdict.level}` : '')
}

function fsliGroups(d: Data, ptdId: string): Group[] {
  const groups: Record<string, Ground> = {}
  for (const kkpe of d.kkpe.filter((k) => k.ptd === ptdId)) {
    for (const f of kkpe.fin ?? []) {
      const key = `${f.fsli}|${f.dir}`
      ;(groups[key] ??= { key, fsli: f.fsli, dir: f.dir, items: [] }).items.push({ kkpe, amount: f.amount })
    }
  }
  return Object.keys(groups).sort().map((key, i) => ({
    ...groups[key],
    no: `KKPTD - FSLI ${String(i + 1).padStart(2, '0')}`,
    total: groups[key].items.reduce((sum, item) => sum + (+item.amount || 0), 0),
  }))
}

export const controlFsli = (d: Data, ctlId: string) => d.controls.find((c) => c.id === ctlId)?.fsli ?? []

export function kkpeControls(d: Data, kkpe: Pick<Kkpe, 'kkpts'>) {
  const list: string[] = []
  for (const id of kkpe.kkpts ?? []) {
    const kkpt = d.kkpt.find((k) => k.id === id)
    if (kkpt && !list.includes(kkpt.ctl)) list.push(kkpt.ctl)
  }
  return list
}

function fsliEligibility(levels: Array<DeficiencyLevel | null>): Eligibility {
  const severe = levels.filter((l) => l === 'SD' || l === 'MW')
  if (severe.length) return { eligible: true, reason: `Konklusi KKPTD KKPE ${[...new Set(severe)].join('/')}` }
  const cd = levels.filter((l) => l === 'CD').length
  return cd > 1
    ? { eligible: true, reason: `${cd} KKPTD KKPE dengan konklusi CD` }
    : { eligible: false, reason: cd ? 'Hanya satu KKPTD KKPE dengan konklusi CD' : 'Belum ada konklusi' }
}

function generateChecks(kkpes: KkpeSummary[], outstanding: string[]): Required<Check> {
  const errors: string[] = []
  if (outstanding.length) errors.push(`Matriks Defisiensi ${outstanding.join(', ')} belum dipilih ke dalam KKPE.`)
  const pending = kkpes.filter((k) => k.status !== 'Approved').map((k) => k.id)
  if (pending.length) errors.push(`KKPE ${pending.join(', ')} belum Approved.`)
  if (!kkpes.length) errors.push('Belum ada KKPE pada PTD ini.')
  const open = kkpes.filter((k) => !k.level).map((k) => k.id)
  return {
    errors,
    warnings: open.length ? [`KKPTD KKPE ${open.join(', ')} belum memiliki konklusi (CD, SD atau MW).`] : [],
  }
}

export function kkptdStatus(kkpe: Kkpe, inFsli: boolean): KkptdStatus {
  return kkpe.kkptdRemoved
    ? 'Dihapus'
    : kkpe.status !== 'Approved' || !(kkpe.fin ?? []).length ? 'Belum terbentuk' : inFsli ? 'Proceed' : 'New'
}

function fsliRemoveBlock(id: string, proceed: boolean) {
  return proceed ? `KKPTD - ${id} is part of a KKPTD Level FSLI. Remove that KKPTD FSLI first.` : undefined
}

function kkpeRemoveBlock(id: string, status: KkptdStatus) {
  return status === 'New' || status === 'Proceed' ? `${id} still has KKPTD - ${id}. Remove the KKPTD Level KKPE first.` : undefined
}

function ptdChecks(kkpes: KkpeSummary[], fsli: FsliSummary[], koordinasi: Ptd['koordinasi'] = []): Required<Check> {
  const errors: string[] = []
  if (!koordinasi.some((k) => k.lini1.trim() && k.lini2.trim() && k.lini3.trim()))
    errors.push('Belum ada koordinasi DoD yang melibatkan Lini 1, Lini 2, dan Lini 3.')
  if (!kkpes.length) errors.push('Belum ada KKPE.')
  const pending = kkpes.filter((k) => k.status !== 'Approved').map((k) => k.id)
  if (pending.length) errors.push(`KKPE ${pending.join(', ')} belum Approved.`)
  const open = kkpes.filter((k) => !k.level).map((k) => k.id)
  if (open.length) errors.push(`KKPTD KKPE ${open.join(', ')} belum memiliki konklusi.`)
  const ungenerated = fsli.filter((f) => f.eligible && !f.generated).map((f) => f.no)
  if (ungenerated.length) errors.push(`FSLI ${ungenerated.join(', ')} memenuhi syarat tetapi KKPTD FSLI belum di-generate.`)
  const unresolved = fsli.filter((f) => f.generated && !f.level).map((f) => f.no)
  if (unresolved.length) errors.push(`KKPTD FSLI ${unresolved.join(', ')} belum memiliki konklusi.`)
  const stale = fsli.filter((f) => f.generated && !f.eligible).map((f) => f.no)
  return { errors, warnings: stale.length ? [`KKPTD FSLI ${stale.join(', ')} tidak lagi memenuhi syarat pembentukan.`] : [] }
}

function thresholdLevel(amount: number, pm: number, om: number): DeficiencyLevel {
  return amount < pm ? 'CD' : amount <= om ? 'SD' : 'MW'
}

export function BlurText({
  edit,
  label,
  value,
  onSave,
  rows,
  view,
}: {
  edit: boolean
  label: string
  value?: string | number | null
  onSave: (value: string) => void
  rows?: number
  view?: ReactNode
}) {
  const [text, setText] = useState(value == null ? '' : String(value))
  useEffect(() => setText(value == null ? '' : String(value)), [value])
  return edit
    ? (
      <TextField
        label={label}
        labelHidden
        size="md"
        rows={rows}
        value={text}
        onChange={setText}
        onBlur={() => {
          if (text !== (value == null ? '' : String(value))) onSave(text)
        }}
      />
    )
    : <>{view ?? (rows ? <MultiLine>{value}</MultiLine> : value || '-')}</>
}

const fsliLevel = (ptd: Ptd, key: string) => deficiencyLevel(ptd.fsliEval?.[key] as KkpeKotak | undefined, 'k2').level

const YES_NO: Option[] = [{ id: 'Ya', label: 'Ya' }, { id: 'Tidak', label: 'Tidak' }]

export function KotakForm({
  kotak,
  start,
  edit,
  k7,
  onSave,
}: {
  kotak: KotakAnswers
  start: 'k1' | 'k2'
  edit: boolean
  k7: string
  onSave: SaveKotak
}) {
  const verdict = deficiencyLevel(kotak as KkpeKotak, start)
  const boxes = KOTAK_QUESTIONS.filter((q) => BOX_NO[q.k] >= BOX_NO[start] || q.k === 'k5').filter((q) => start === 'k1' || q.k !== 'k1')
  return (
    <div className="flex flex-col gap-3">
      {boxes.map((t) => {
        const o = verdict.path.includes(t.k)
        const s = kotak[t.k] ?? {}
        const c = t.k === 'k7'
          ? [
            {
              label: 'Jawaban sistem',
              value: (
                <span className="inline-flex flex-wrap items-center gap-2">
                  <StatusPill label={k7} tone={k7 === 'Ya' ? 'orange' : 'grey'} size="sm" />
                  <span className="text-12 leading-[18px] text-gray-700">
                    {k7 === 'Ya'
                      ? 'Ada KKPE lain pada PTD ini dengan FSLI yang sama: defisiensi dievaluasi ulang secara agregat pada KKPTD Level FSLI.'
                      : 'Tidak ada KKPE lain dengan FSLI yang sama.'}
                  </span>
                </span>
              ),
            },
          ]
          : [
            {
              label: 'Jawaban',
              value: (
                <Select
                  label={`Jawaban Kotak ${BOX_NO[t.k]}`}
                  labelHidden
                  size="md"
                  placeholder="- Pilih -"
                  isDisabled={!edit || !o}
                  items={YES_NO}
                  value={s.ans || null}
                  onChange={(e) => onSave(t.k, 'ans', e == null ? '' : String(e))}
                />
              ),
            },
            {
              label: 'Justifikasi',
              value: (
                <BlurText
                  edit={edit && o}
                  label={`Justifikasi Kotak ${BOX_NO[t.k]}`}
                  rows={2}
                  value={s.just ?? ''}
                  onSave={(e) => onSave(t.k, 'just', e)}
                />
              ),
            },
          ]
        return (
          <KotakCard
            key={t.k}
            off={!o}
            active={verdict.next === t.k}
            title={`[Kotak ${BOX_NO[t.k]}] ${t.q}`}
            meta={`${t.ref || 'Tanpa rujukan AS'}. ${t.rule}`}
            rows={c}
          />
        )
      })}
    </div>
  )
}

export function Conclusion({ level }: { level: DeficiencyLevel | null }) {
  return level
    ? <Verdict tone={level === 'CD' ? 'warn' : level === 'SD' ? 'info' : 'danger'}>{LEVEL_NAME[level]}</Verdict>
    : <Verdict>Belum ada kesimpulan</Verdict>
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="m-0 font-sans text-12 leading-[18px] text-gray-700">{children}</p>
}

export const fsliName = (d: Data, id: string) => d.fsli.find((f) => f.id === id)?.name ?? id

export const dirTone = (dir: string): Tone => (dir === 'Overstated' ? 'blue' : 'teal')

const LEVELS = ['CD', 'SD', 'MW']

function outstandingKkpts(d: Data, mapaId: string): Kkpt[] {
  const taken = d.kkpe.flatMap((k) => k.kkpts ?? [])
  return d.kkpt.filter((k) => k.mapa === mapaId && k.status === 'Approved' && k.remediasi !== DONE_REMEDIATION &&
    d.kkpa.find((a) => a.id === k.kkpa)?.tipePengujian !== 'DCP' &&
    !taken.includes(k.id))
}

type PtdDialog = 'gen' | 'rm' | 'rmTd' | 'rmFsli' | 'lini2' | 'koord'

export function PtdDetail() {
  const { id } = useParams()
  const t = useData()
  const navigate = useNavigate()
  const r = collection<Ptd & WfRecord>(t, 'ptd').find((x) => x.id === id)
  const i = useDraft(r)
  const [a, o] = useState<string | null>(null)
  const [s, c] = useState<PtdDialog | null>(null)
  const [fsliIds, setFsliIds] = useState<string[]>([])
  if (!r) return <NotFound what="PTD" back="/icofr/ptd" />
  const nm = names(t)
  const u = canSubmit(t, 'ptd', r)
  const d = i.get('mapa')
  const f = t.mapa.find((e) => e.id === d)
  const p = t.kkpe.filter((e) => e.ptd === r.id)
  const m = highestLevel(t, r.id)
  const h = r.fsliKkptd ?? []
  const g = (e: Kkpe) => h.some((t) => (e.fin ?? []).some((e) => t.key === `${e.fsli}|${e.dir}`))
  const v = (e: Kkpe) => kkptdStatus(e, g(e))
  const y = p.filter((e) => ['New', 'Proceed'].includes(v(e)))
  const b = fsliGroups(t, r.id)
    .map((e) => ({ ...e, items: e.items.filter((e) => !e.kkpe.kkptdRemoved && e.amount > 0) }))
    .filter((e) => e.items.length)
    .map((e) => ({
      ...e,
      total: e.items.reduce((e, t) => e + t.amount, 0),
      ...fsliEligibility(e.items.map((e) => kkpeVerdict(t, e.kkpe).level)),
    }))
  const x: Formed[] = h.flatMap((e) => {
    const grouped = b.find((t) => t.key === e.key)
    return grouped ? [{ ...e, g: grouped }] : []
  })
  const S = x.find((e) => e.key === a)
  const sdmw = significantRows(t, p, x, r)
  const mat = materialityOf(t, d)
  const C = Number(i.get('om')) || 0
  const w = Number(i.get('pm')) || 0
  const T = r.lini2 ?? []
  const E: Array<[string, string]> = t.mapa.filter((e) => e.status === 'Closed' || e.id === r.mapa).map((e) => [e.id, e.nomor])
  const D = () => {
    if (!i.get('mapa')) return fail('Nomor MAPA is required.')
    if (i.get('pm') && i.get('om') && w > C) return fail('PM cannot exceed OM.')
    saveDraft('ptd', r.id, i.draft, undefined, 'PTD draft saved.')
    i.clear()
  }
  const O: SaveFsli = (key, box, field, value) => {
    store.update((a) => {
      const o = a.ptd.find((e) => e.id === r.id)
      if (!o) return
      o.fsliEval ??= {}
      const s = (o.fsliEval[key] ??= {}) as KotakAnswers
      s[box] = { ...s[box] ?? {}, [field]: value }
    })
    if (field === 'just') toast({ tone: 'ok', message: 'Justification saved.' })
  }
  const k = (e: Kkpe[]): KkpeSummary[] => e.map((e) => ({ id: e.id, status: e.status, level: kkpeVerdict(t, e).level }))
  const A = () => {
    const e = generateChecks(k(p.filter((e) => !e.kkptdRemoved)), outstandingKkpts(t, r.mapa).map((e) => e.id))
    if (e.errors.length)
      return toast({ tone: 'err', title: 'Cannot generate KKPTD FSLI', message: e.errors.join('; ') })
    const n = b.filter((e) => e.eligible && !h.some((t) => t.key === e.key))
    store.update((e) => {
      const t = e.ptd.find((e) => e.id === r.id)
      if (!t) return
      const i = t.fsliKkptd ??= []
      for (const e of n) {
        i.push({ key: e.key, no: `KKPTD - FSLI ${String(i.length + 1).padStart(2, '0')}`, at: PROTOTYPE_DATE })
      }
      pushHistory(
        e,
        t,
        'Generate KKPTD FSLI',
        n.length ? n.map((t) => `${fsliName(e, t.fsli)} ${t.dir}`).join(', ') : 'Diperbarui dari revisi KKPTD KKPE',
      )
    })
    toast({
      tone: e.warnings.length ? 'info' : 'ok',
      title: n.length ? `${n.length} KKPTD FSLI formed` : 'KKPTD FSLI updated',
      message: [...e.warnings, `${b.filter((e) => !e.eligible).length} FSLI not eligible.`].join(' '),
    })
  }
  const j = (): Check =>
    i.dirty
      ? { errors: ['Save the draft first.'] }
      : ptdChecks(
        k(p.filter((e) => !e.kkptdRemoved)),
        b.map((e) => {
          const n = h.find((t) => t.key === e.key)
          return {
            no: n?.no ?? `${fsliName(t, e.fsli)} ${e.dir}`,
            eligible: e.eligible,
            generated: !!n,
            level: n ? fsliLevel(r, e.key) : null,
          }
        }),
        r.koordinasi,
      )
  const M = u
    ? (
      <FieldGrid
        fields={[
          {
            label: 'Nomor MAPA',
            value: (
              <EditSelect
                edit={u}
                label="Nomor MAPA"
                value={d}
                options={E}
                onChange={(e) => i.set('mapa', e)}
                view={f ? <DocLink href={`/icofr/mapa/${f.id}`}>{f.nomor}</DocLink> : '-'}
              />
            ),
          },
          { label: 'Status', value: <StatusPill label={r.status} solid /> },
          { label: 'Nama MAPA', full: true, value: f?.name ?? '-' },
          { label: 'Ketua Tim Audit', full: true, value: ktaNames(t, f) },
          { label: 'Manajer Audit', full: true, value: f ? nm.user(f.ma) : '-' },
          {
            label: 'Deskripsi PTD',
            full: true,
            value: (
              <EditText
                edit={u}
                rows={3}
                label="Deskripsi PTD"
                value={i.get('desc')}
                onChange={(e) => i.set('desc', e)}
              />
            ),
          },
          { label: 'Nomor PTD', value: <>{r.nomor}{' '}<MutedText>Automated by system</MutedText></> },
          { label: 'Tingkat tertinggi', value: m ? <LevelPill level={m} /> : '-' },
        ]}
      />
    )
    : (
      <div className="flex flex-col gap-4 font-sans">
        <InfoTiles>
          <InfoTile
            icon="file"
            label="Nomor PTD"
            value={<span className="font-sans tabular-nums">{breakSlashes(r.nomor)}</span>}
            sub={<StatusPill label={r.status} size="sm" />}
          />
          <InfoTile
            icon="nv-memo"
            label="MAPA"
            value={f ? <DocLink href={`/icofr/mapa/${f.id}`}>{breakSlashes(f.nomor)}</DocLink> : '-'}
            sub={f?.name}
          />
          <InfoTile
            icon="scale"
            label="Tingkat tertinggi"
            value={m ? <LevelPill level={m} /> : 'Belum diuji'}
            sub={`Across ${p.length} KKPE`}
          />
          <InfoTile
            icon="chart"
            label="OM / PM"
            value={C ? `${rupiah(C)}` : '-'}
            sub={w ? `PM ${rupiah(w)}` : mat ? `ERL PM ${rupiah(mat.pm)}` : 'No ERL'}
          />
        </InfoTiles>
        <InfoPair>
          <InfoGroup label="Penanggung jawab">
            <PeopleList
              list={f
                ? [...ktasOf(f).map((u) => ({ name: nm.user(u), role: 'Ketua Tim Audit' })), { name: nm.user(f.ma), role: 'Manajer Audit' }]
                : []}
            />
          </InfoGroup>
          <InfoNote icon="info" label="Deskripsi PTD">{String(r.desc ?? '-')}</InfoNote>
        </InfoPair>
      </div>
    )
  const ee = b.reduce((e, t) => e + t.total, 0)
  const te = T.reduce((e, t) => e + (+t.amount || 0), 0)
  const ne = Number(i.get('priorExposure')) || 0
  const re = (key: string, label: string) => (
    <EditText
      edit={u}
      type="number"
      label={label}
      value={i.get(key, 0)}
      onChange={(v) => i.set(key, +v || 0)}
      view={Number(i.get(key)) ? rupiah(Number(i.get(key))) : '-'}
    />
  )
  const ie = (
    <Section title="Materialitas dan Agregasi">
      {mat ? (
        <Callout tone={C && C !== mat.om ? 'warn' : undefined}>
          Acuan {mat.erl.nomor}: OM {rupiah(mat.om)}, PM {rupiah(mat.pm)}.
          {C && C !== mat.om ? ' The OM used here differs from the ERL; explain the recalculation in the description.' : ''}{' '}
          {u && (
            <Button size="sm" variant="secondary" onPress={() => { i.set('om', mat.om); i.set('pm', mat.pm) }}>
              Use ERL values
            </Button>
          )}
        </Callout>
      ) : (
        <Callout tone="warn">The project has no Scoping Evaluation, so OM and PM have no reference.</Callout>
      )}
      <FieldGrid
        fields={[
          { label: 'Overall Materiality (OM)', value: re('om', 'Overall Materiality') },
          { label: 'Performance Materiality (PM)', value: re('pm', 'Performance Materiality') },
          { label: 'Eksposur tahun lalu', value: re('priorExposure', 'Eksposur tahun lalu') },
          {
            label: 'Eksposur tahun berjalan (Lini 3 + Lini 2)',
            value: (
              <>
                <b>{rupiah(ee + te)}</b>
                {' '}
                {ne > 0 && (
                  <MutedText>{`fluktuasi ${((ee + te - ne) / ne * 100).toFixed(0)}% dibanding tahun lalu`}</MutedText>
                )}
              </>
            ),
          },
          { label: 'Eksposur Business Risk', value: re('bizExposure', 'Eksposur Business Risk') },
          {
            label: 'Kesimpulan Business Risk',
            value: (
              <EditSelect
                edit={u}
                label="Kesimpulan Business Risk"
                value={i.get('bizLevel')}
                options={LEVELS}
                onChange={(e) => i.set('bizLevel', e)}
                view={i.get('bizLevel') ? <LevelPill level={i.get('bizLevel') as DeficiencyLevel} size="sm" /> : '-'}
              />
            ),
          },
          {
            label: 'Catatan Business Risk',
            full: true,
            value: (
              <EditText
                edit={u}
                rows={2}
                label="Catatan Business Risk"
                value={i.get('bizNote')}
                onChange={(e) => i.set('bizNote', e)}
              />
            ),
          },
        ]}
      />
      <SubHeading>Agregasi per FSLI (Lini 3 dan Lini 2)</SubHeading>
      <DataTable
        label="Agregasi per FSLI"
        rowKey={(e) => e.key}
        rows={[...new Set([...b.map((e) => e.key), ...T.map((e) => `${e.fsli}|${e.dir}`)])].map((e) => {
          const [t, n] = e.split('|')
          return {
            key: e,
            fsli: t,
            dir: n,
            l3: b.find((t) => t.key === e)?.total ?? 0,
            l2: T.filter((t) => `${t.fsli}|${t.dir}` === e).reduce((e, t) => e + (+t.amount || 0), 0),
          }
        })}
        empty="No exposure yet."
        columns={[
          { id: 'fsli', header: 'Akun FSLI', isRowHeader: true, cell: (e) => fsliName(t, e.fsli) },
          { id: 'dir', header: 'Over / Under', cell: (e) => <StatusPill label={e.dir} tone={dirTone(e.dir)} size="sm" /> },
          { id: 'l3', header: 'Lini 3', align: 'end', cell: (e) => rupiah(e.l3) },
          { id: 'l2', header: 'Lini 2', align: 'end', cell: (e) => rupiah(e.l2) },
          { id: 'tot', header: 'Gabungan', align: 'end', cell: (e) => <b>{rupiah(e.l3 + e.l2)}</b> },
          {
            id: 'lvl',
            header: 'Indikasi ambang (PM / OM)',
            cell: (e) => C && w
              ? <LevelPill level={thresholdLevel(e.l3 + e.l2, w, C)} size="sm" />
              : <MutedText>Isi OM dan PM</MutedText>,
          },
        ]}
      />
      <Note>
        Below PM is CD, PM up to OM is SD, above OM is MW (INFERRED from the working papers). The Kotak conclusion stays the BRD's result.
      </Note>
      <SubHeading>Kuantifikasi Lini 2</SubHeading>
      <DataTable
        label="Kuantifikasi Lini 2"
        rowKey={(e) => e.i}
        rows={T.map((e, t) => ({ ...e, i: t }))}
        empty="No Lini 2 quantification yet."
        columns={[
          { id: 'judul', header: 'Skenario Lini 2', isRowHeader: true, cell: (e) => e.judul },
          { id: 'fsli', header: 'Akun FSLI', cell: (e) => fsliName(t, e.fsli) },
          { id: 'dir', header: 'Over / Under', cell: (e) => <StatusPill label={e.dir} tone={dirTone(e.dir)} size="sm" /> },
          { id: 'amt', header: 'Eksposur', align: 'end', cell: (e) => rupiah(e.amount) },
          {
            id: 'rm',
            header: 'Aksi',
            cell: (e) => u && (
              <Button
                size="sm"
                variant="ghost"
                onPress={() => store.update((t) => {
                  const n = t.ptd.find((e) => e.id === r.id)
                  if (n) n.lini2 = (n.lini2 ?? []).filter((_, k) => k !== e.i)
                })}
              >
                Hapus
              </Button>
            ),
          },
        ]}
      />
      {u && (
        <span>
          <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={() => c('lini2')}>
            Add Kuantifikasi Lini 2
          </Button>
        </span>
      )}
    </Section>
  )
  const ae = (e: Kkpe, t = '') => <DocLink href={`/icofr/kkpe/${e.id}`}>{t + e.id}</DocLink>
  const oe = (
    <LinkList
      empty="No KKPE yet. Use Generate KKPE."
      rows={p.map((e) => ({
        key: e.id,
        icon: 'scale',
        id: e.id,
        title: e.judul,
        href: `/icofr/kkpe/${e.id}`,
        meta: [`Kontrol ${kkpeControls(t, e).join(', ')}`, `Matriks Defisiensi ${e.kkpts.join(', ')}`],
        side: <StatusPill label={e.status} size="sm" />,
      }))}
    />
  )
  const se = (
    <LinkList
      empty="No KKPE yet."
      rows={p.map((e) => {
        const n = kkpeVerdict(t, e)
        const r = [...new Set((e.fin ?? []).map((e) => e.fsli))].map((e) => fsliName(t, e)).join(', ')
        const i = v(e)
        return {
          key: e.id,
          icon: 'scale',
          id: `KKPTD - ${e.id} (${i})`,
          title: e.judul,
          href: `/icofr/kkpe/${e.id}`,
          tone: n.level === 'MW' || n.level === 'SD' ? 'bad' : undefined,
          meta: [r || 'No FSLI yet', `Financial risk ${rupiah(financialRisk(e))}`, pathLabel(n), n.k7 === 'Ya' && 'Kotak 7: Ya'],
          side: <LevelPill level={n.level} size="sm" />,
        }
      })}
    />
  )
  const ce = (
    <DataTable
      label="Tingkat defisiensi level FSLI"
      rowKey={(e) => e.key}
      rows={x}
      empty="No KKPTD Level FSLI yet. Use Generate KKPTD FSLI once every KKPE is Approved."
      rowActions={
        u
          ? (e) => [
              {
                id: 'rm',
                label: 'Remove KKPTD Level FSLI',
                danger: true,
                onAction: () => {
                  setFsliIds([e.key])
                  c('rmFsli')
                },
              },
            ]
          : undefined
      }
      columns={[
        {
          id: 'no',
          header: 'KKPTD - FSLI ID',
          nowrap: true,
          cell: (e) => (
            <Button size="sm" variant={a === e.key ? 'primary' : 'ghost'} onPress={() => o(a === e.key ? null : e.key)}>
              {e.no}
            </Button>
          ),
        },
        { id: 'fsli', header: 'Akun FSLI', cell: (e) => <b>{fsliName(t, e.g.fsli)}</b> },
        { id: 'dir', header: 'Over / Under', cell: (e) => <StatusPill label={e.g.dir} tone={dirTone(e.g.dir)} size="sm" /> },
        { id: 'fin', header: 'Financial Risk', align: 'end', cell: (e) => <b>{rupiah(e.g.total)}</b> },
        {
          id: 'why',
          header: 'Dasar pembentukan',
          cell: (e) => e.g.eligible
            ? e.g.reason
            : <Meta icon="alert" tone="warn">Tidak lagi memenuhi: {e.g.reason}</Meta>,
        },
        {
          id: 'lvl',
          header: 'Konklusi KKPTD FSLI',
          cell: (e) => {
            const t = fsliLevel(r, e.key)
            return t ? <LevelPill level={t} size="sm" /> : <MutedText>Not evaluated yet</MutedText>
          },
        },
      ]}
    />
  )
  const le = b.filter((e) => !h.some((t) => t.key === e.key))
  const ue = S && (
    <Section title={`Kertas Kerja Perhitungan Tingkat Defisiensi Level FSLI: ${S.no}`}>
      <FieldGrid
        fields={[
          { label: 'KKPTD - FSLI ID', value: S.no },
          { label: 'Akun FSLI', value: fsliName(t, S.g.fsli) },
          { label: 'Aggregated Financial Risk Amount', value: <b>{rupiah(S.g.total)}</b> },
          { label: 'Overstated / Understated', value: <StatusPill label={S.g.dir} tone={dirTone(S.g.dir)} size="sm" /> },
        ]}
      />
      <DataTable
        label="KKPE dalam FSLI ini"
        rowKey={(e) => e.kkpe.id}
        rows={S.g.items}
        columns={[
          { id: 'id', header: 'KKPTD - KKPE ID', nowrap: true, cell: (e) => ae(e.kkpe, 'KKPTD - ') },
          { id: 'amt', header: 'Individual Financial Risk Amount', align: 'end', cell: (e) => rupiah(e.amount) },
          {
            id: 'lvl',
            header: 'Konklusi KKPTD',
            cell: (e) => <LevelPill level={kkpeVerdict(t, e.kkpe).level} size="sm" />,
          },
        ]}
      />
      <SubHeading>Kotak 2 - 7</SubHeading>
      <Callout>Kotak 2 sampai 7 dijawab atas nilai agregat {rupiah(S.g.total)} dari {S.g.items.length} KKPE.</Callout>
      <KotakForm
        kotak={r.fsliEval?.[S.key] ?? {}}
        start="k2"
        edit={u}
        k7={S.g.items.length > 1 ? 'Ya' : 'Tidak'}
        onSave={(e, t, n) => O(S.key, e, t, n)}
      />
      <SubHeading>Kesimpulan Akhir tentang Tingkat Pengendalian Tidak Efektif</SubHeading>
      <Conclusion level={fsliLevel(r, S.key)} />
      <Note>{pathLabel(deficiencyLevel(r.fsliEval?.[S.key] as KkpeKotak | undefined, 'k2'))}</Note>
      <span className="flex justify-end">
        <Button variant={u ? 'primary' : 'ghost'} onPress={() => o(null)}>{u ? 'Save' : 'Close'}</Button>
      </span>
    </Section>
  )
  return (
    <DetailPage
      kicker={r.nomor}
      title={`${r.nomor}: ${f?.name ?? ''}`}
      statuses={[r.status]}
      actions={u && <SaveDraftButton dirty={i.dirty} onSave={D} />}
    >
      <SteppedPage
        label="PTD steps"
        lock={u ? undefined : lockNote(t, 'ptd', r, 'PTD')}
        approval={<WorkflowPanel coll="ptd" rec={r} title="PTD" checks={j} />}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: r.nomor,
            content: <><Section title="Penentuan Tingkat Defisiensi Information">{M}</Section>{ie}</>,
          },
          {
            id: 'kkpe',
            label: 'Eksposur (KKPE)',
            sub: `${p.length} KKPE`,
            state: p.length && p.every((e) => e.status === 'Approved') ? 'done' : undefined,
            content: (
              <Section
                title="Kertas Kerja Perhitungan Eksposur"
                actions={u && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Icon name="trash" size={16} />}
                      isDisabled={!p.length}
                      onPress={() => c('rm')}
                    >
                      Remove KKPE
                    </Button>
                    <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => c('gen')}>
                      Generate KKPE
                    </Button>
                  </>
                )}
              >
                {oe}
              </Section>
            ),
          },
          {
            id: 'td',
            label: 'Tingkat Defisiensi KKPE',
            short: 'Defisiensi KKPE',
            sub: 'Kotak 1 sampai 7 per KKPE',
            content: (
              <Section
                title="Kertas Kerja Perhitungan Tingkat Defisiensi Level KKPE"
                actions={u && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Icon name="trash" size={16} />}
                    isDisabled={!y.length}
                    onPress={() => c('rmTd')}
                  >
                    Remove KKPTD Level KKPE
                  </Button>
                )}
              >
                <Note>
                  A KKPTD Level KKPE forms when its KKPE is Approved with Financial Risk (status New) and turns Proceed once a KKPTD Level FSLI takes it in.
                </Note>
                {se}
              </Section>
            ),
          },
          {
            id: 'fsli',
            label: 'Tingkat Defisiensi FSLI',
            short: 'Defisiensi FSLI',
            sub: `${x.length} KKPTD FSLI`,
            content: (
              <>
                <Section
                  title="Kertas Kerja Perhitungan Tingkat Defisiensi Level FSLI"
                  actions={u && (
                    <>
                      <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={A}>
                        Generate KKPTD FSLI
                      </Button>
                    </>
                  )}
                >
                  {ce}{le.length > 0 && (
                    <Note>
                      Not formed: {le.map((e) => `${fsliName(t, e.fsli)} ${e.dir} (${e.eligible
                        ? 'eligible, generate to form'
                        : e.reason})`).join('; ')}. A KKPTD FSLI forms for SD or MW, or more than one CD on the same FSLI and direction.
                    </Note>
                  )}
                </Section>
                {ue}
              </>
            ),
          },
          {
            id: 'koord',
            label: 'Koordinasi DoD',
            short: 'Koordinasi',
            sub: `${(r.koordinasi ?? []).length} pertemuan`,
            state: (r.koordinasi ?? []).some((k) => k.lini1.trim()) ? 'done' : undefined,
            content: (
              <Section
                title="Koordinasi penentuan tingkat defisiensi"
                actions={u && (
                  <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={() => c('koord')}>
                    Add Coordination
                  </Button>
                )}
              >
                <Note>Konklusi DoD dikoordinasikan antara Lini 3, Lini 1 (pemilik proses), dan Lini 2 sebelum PTD diajukan.</Note>
                <DataTable
                  label="Koordinasi DoD"
                  rowKey={(e) => e.i}
                  rows={(r.koordinasi ?? []).map((e, i) => ({ ...e, i }))}
                  empty="No coordination recorded yet."
                  columns={[
                    { id: 'tgl', header: 'Tanggal', nowrap: true, cell: (e) => formatDate(e.tanggal) },
                    { id: 'l1', header: 'Lini 1', cell: (e) => e.lini1 || <MutedText>-</MutedText> },
                    { id: 'l2', header: 'Lini 2', cell: (e) => e.lini2 || <MutedText>-</MutedText> },
                    { id: 'l3', header: 'Lini 3', cell: (e) => e.lini3 || <MutedText>-</MutedText> },
                    { id: 'hasil', header: 'Kesepakatan', cell: (e) => <><StatusPill label={e.kesepakatan} tone={e.kesepakatan === 'Sepakat' ? 'green' : 'amber'} size="sm" />{e.catatan && <> <MultiLine>{e.catatan}</MultiLine></>}</> },
                  ]}
                />
              </Section>
            ),
          },
          {
            id: 'sdmw',
            label: 'Lampiran 2 SD/MW',
            short: 'SD/MW',
            sub: `${sdmw.length} defisiensi`,
            content: (
              <Section
                title="Daftar Significant Deficiency dan Material Weakness"
                actions={
                  <Button size="sm" variant="secondary" icon={<Icon name="download" size={16} />} isDisabled={!sdmw.length} onPress={() => exportSdmw(r.nomor, sdmw)}>
                    Export CSV
                  </Button>
                }
              >
                <Note>SR 500 Lampiran 2: tabel tersendiri untuk setiap SD dan MW, disusun dari KKPTD Level KKPE dan Level FSLI.</Note>
                <DataTable
                  label="Daftar SD dan MW"
                  rowKey={(e) => e.key}
                  rows={sdmw}
                  empty="No SD or MW in this PTD."
                  columns={[
                    { id: 'desc', header: 'Deskripsi defisiensi', isRowHeader: true, cell: (e) => <>{e.desc}{e.href && <>{' '}<DocLink href={e.href}>{e.ref}</DocLink></>}</> },
                    { id: 'fsli', header: 'FSLI terkait', cell: (e) => e.fsli || '-' },
                    { id: 'by', header: 'Ditemukan oleh', nowrap: true, cell: (e) => e.by },
                    { id: 'lvl', header: 'Jenis', cell: (e) => <LevelPill level={e.level} size="sm" /> },
                    { id: 'plan', header: 'Rencana remediasi', cell: (e) => e.plan || <MutedText>Belum ada rekomendasi</MutedText> },
                    { id: 'target', header: 'Target', nowrap: true, cell: (e) => e.target || <MutedText>-</MutedText> },
                  ]}
                />
                <Gap ids="SR500-L2" note="Rekomendasi has no target date field yet; the Target column reads the remediation status." />
              </Section>
            ),
          },
        ]}
      />
      {s === 'gen' && <GenerateKkpeDialog d={t} p={r} onClose={() => c(null)} onDone={(e) => navigate(`/icofr/kkpe/${e}`)} />}
      {s === 'rm' && <RemoveKkpeDialog p={r} kkpes={p} tdOf={v} onClose={() => c(null)} />}
      {s === 'rmTd' && <RemoveKkptdDialog p={r} kkpes={y} proceedOf={g} onClose={() => c(null)} />}
      {s === 'rmFsli' && <RemoveFsliDialog d={t} p={r} formed={x.filter((f) => fsliIds.includes(f.key))} onClose={() => c(null)} />}
      {s === 'lini2' && <Lini2Dialog d={t} p={r} onClose={() => c(null)} />}
      {s === 'koord' && <CoordinationDialog p={r} onClose={() => c(null)} />}
    </DetailPage>
  )
}

interface SdmwRow {
  key: string
  ref: string
  href?: string
  desc: string
  fsli: string
  by: string
  level: DeficiencyLevel
  plan: string
  target: string
}

function significantRows(d: Data, kkpes: Kkpe[], formed: Formed[], ptd: Ptd): SdmwRow[] {
  const plans = (kkptIds: string[]) => {
    const recs = d.rekomendasi.filter((x) => kkptIds.includes(x.kkpt))
    return {
      plan: recs.map((x) => `${x.judul}${x.tanggapan ? ` (${x.tanggapan})` : ''}`).join('; '),
      target: [...new Set(recs.map((x) => x.remediasi).filter(Boolean))].join(', '),
    }
  }
  const byKkpe = kkpes.flatMap((e): SdmwRow[] => {
    const level = kkpeVerdict(d, e).level
    if (level !== 'SD' && level !== 'MW') return []
    return [{
      key: e.id,
      ref: e.id,
      href: `/icofr/kkpe/${e.id}`,
      desc: e.judul,
      fsli: [...new Set((e.fin ?? []).map((f) => fsliName(d, f.fsli)))].join(', '),
      by: 'Lini 3 (SKAI)',
      level,
      ...plans(e.kkpts),
    }]
  })
  const byFsli = formed.flatMap((e): SdmwRow[] => {
    const level = fsliLevel(ptd, e.key)
    if (level !== 'SD' && level !== 'MW') return []
    const members = e.g.items.map((i) => i.kkpe)
    return [{
      key: e.key,
      ref: e.no,
      desc: `Agregasi defisiensi ${fsliName(d, e.g.fsli)} ${e.g.dir}: ${members.map((m) => m.id).join(', ')}`,
      fsli: fsliName(d, e.g.fsli),
      by: 'Lini 3 (SKAI)',
      level,
      ...plans(members.flatMap((m) => m.kkpts)),
    }]
  })
  return [...byKkpe, ...byFsli]
}

function exportSdmw(nomor: string, rows: SdmwRow[]) {
  const head = ['Deskripsi defisiensi', 'FSLI terkait', 'Ditemukan oleh', 'Jenis', 'Rencana remediasi', 'Target']
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`
  const csv = [head, ...rows.map((r) => [`${r.ref} ${r.desc}`, r.fsli, r.by, r.level, r.plan, r.target])].map((r) => r.map(cell).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `Lampiran2-SDMW-${nomor.replace(/\//g, '-')}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

function GenerateKkpeDialog({
  d,
  p,
  onClose,
  onDone,
}: {
  d: Data
  p: Ptd
  onClose: () => void
  onDone: (id: string) => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const available = outstandingKkpts(d, p.mapa)
  const generate = (close: () => void) => {
    if (!picked.length || !title.trim()) return fail('Pick a Matriks Defisiensi and fill in the scenario title.')
    let created = ''
    store.update((e) => {
      const first = e.kkpt.find((k) => k.id === picked[0])
      if (!first) return
      const ctl = e.controls.find((c) => c.id === first.ctl)
      const sc = ctl && e.businessProcesses.find((b) => b.id === ctl.bp)?.sc
      const bc = sc && e.subCycles.find((x) => x.id === sc)?.bc
      const fin = [...new Set(picked.map((id) => e.kkpt.find((k) => k.id === id)?.ctl ?? ''))].filter(Boolean).flatMap((ctlId) =>
        controlFsli(e, ctlId).map((fsli) => ({ bc: bc ?? '', ctl: ctlId, fsli, amount: 0, dir: '' })),
      )
      let n = e.kkpe.length + 1
      while (e.kkpe.some((k) => k.id === `KKPE-${String(n).padStart(2, '0')}`)) n++
      created = `KKPE-${String(n).padStart(2, '0')}`
      e.kkpe.push({
        id: created,
        ptd: p.id,
        judul: title.trim(),
        kkpts: picked,
        segmen: bc ?? '',
        divisi: first.lokasi,
        tema: first.tema ?? '',
        objective: '',
        data: '',
        prosedur: '',
        fin,
        businessRisk: '',
        otherRisk: '',
        context: { ref: picked.join(', '), desc: first.name, remediated: 'Tidak', periode: '', eksposur: 0 },
        kotak: {},
        statusKerja: 'Penyusunan Skenario',
        status: 'New',
        step: -1,
        history: [],
      } as unknown as Kkpe)
    })
    close()
    onDone(created)
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Generate KKPE"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          {available.length > 0 && <Button onPress={() => generate(close)}>Generate</Button>}
        </>
      )}
    >
      {available.length
        ? (
          <>
            <p className="m-0">
              Outstanding Matriks Defisiensi of this MAPA: Non-DCP, Approved and Open, not yet in an exposure scenario. Several Matriks Defisiensi can share one KKPE.
            </p>
            <DataTable
              label="Matriks Defisiensi tersedia"
              rowKey={(k) => k.id}
              rows={available}
              columns={[
                pickColumn<Kkpt>((k) => k.id, picked, setPicked),
                {
                  id: 'kkpa',
                  header: 'Nomor KKPA',
                  nowrap: true,
                  cell: (k) => d.kkpa.find((a) => a.id === k.kkpa)?.nomor ?? k.kkpa,
                },
                { id: 'ctl', header: 'Nomor Kontrol', nowrap: true, cell: (k) => k.ctl },
                { id: 'id', header: 'Nomor Matriks Defisiensi', nowrap: true, isRowHeader: true, cell: (k) => k.id },
                { id: 'name', header: 'Judul Matriks Defisiensi', cell: (k) => k.name },
                { id: 'tipe', header: 'Tipe', cell: () => <StatusPill label="Non-DCP" tone="blue" size="sm" /> },
              ]}
            />
            <TextField label="Judul Skenario DA" isRequired size="md" value={title} onChange={setTitle} />
          </>
        )
        : <Callout>No Non-DCP, Approved and Open Matriks Defisiensi of this MAPA is left outside a KKPE.</Callout>}
    </Dialog>
  )
}

function RemoveKkpeDialog({
  p,
  kkpes,
  tdOf,
  onClose,
}: {
  p: Ptd
  kkpes: Kkpe[]
  tdOf: (kkpe: Kkpe) => KkptdStatus
  onClose: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const remove = (close: () => void) => {
    if (!picked.length) return fail('Pick the KKPEs to remove.')
    if (!reason.trim()) return fail('Justifikasi Penghapusan is required.')
    const blocked = picked.map((id) => kkpeRemoveBlock(id, tdOf(kkpes.find((k) => k.id === id) as Kkpe))).find(Boolean)
    if (blocked) return fail(blocked)
    store.update((d) => {
      d.kkpe = d.kkpe.filter((k) => !picked.includes(k.id))
      const ptd = d.ptd.find((x) => x.id === p.id)
      if (!ptd) return
      for (const id of picked) pushHistory(d, ptd, `Remove KKPE ${id}`, reason.trim())
    })
    toast({ tone: 'ok', message: `Removed ${picked.join(', ')}.` })
    close()
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Remove KKPE"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button variant="danger" onPress={() => remove(close)}>Remove</Button>
        </>
      )}
    >
      <DataTable
        label="Pilih KKPE"
        rowKey={(k) => k.id}
        rows={kkpes}
        columns={[
          pickColumn<Kkpe>((k) => k.id, picked, setPicked),
          { id: 'id', header: 'KKPE ID', nowrap: true, isRowHeader: true, cell: (k) => k.id },
          { id: 'judul', header: 'Judul Skenario DA', cell: (k) => k.judul },
          { id: 'td', header: 'KKPTD KKPE', cell: (k) => <StatusPill label={tdOf(k)} size="sm" /> },
        ]}
      />
      <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={reason} onChange={setReason} />
    </Dialog>
  )
}

function RemoveKkptdDialog({
  p,
  kkpes,
  proceedOf,
  onClose,
}: {
  p: Ptd
  kkpes: Kkpe[]
  proceedOf: (kkpe: Kkpe) => boolean
  onClose: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const remove = (close: () => void) => {
    if (!picked.length || !reason.trim()) return fail('Pick a KKPTD KKPE and fill in Justifikasi Penghapusan.')
    const blocked = picked.map((id) => fsliRemoveBlock(id, proceedOf(kkpes.find((k) => k.id === id) as Kkpe))).find(Boolean)
    if (blocked) return fail(blocked)
    store.update((d) => {
      const ptd = d.ptd.find((x) => x.id === p.id)
      if (!ptd) return
      for (const id of picked) {
        const kkpe = d.kkpe.find((k) => k.id === id)
        if (kkpe) kkpe.kkptdRemoved = true
        pushHistory(d, ptd, `Remove KKPTD - ${id}`, reason.trim())
      }
    })
    toast({ tone: 'ok', message: `Removed KKPTD ${picked.join(', ')}.` })
    close()
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Remove KKPTD Level KKPE"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button variant="danger" onPress={() => remove(close)}>Remove</Button>
        </>
      )}
    >
      <DataTable
        label="Pilih KKPTD KKPE"
        rowKey={(k) => k.id}
        rows={kkpes}
        columns={[
          pickColumn<Kkpe>((k) => k.id, picked, setPicked),
          { id: 'id', header: 'KKPTD - KKPE ID', nowrap: true, isRowHeader: true, cell: (k) => `KKPTD - ${k.id}` },
          { id: 'st', header: 'Status', cell: (k) => <StatusPill label={proceedOf(k) ? 'Proceed' : 'New'} size="sm" /> },
        ]}
      />
      <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={reason} onChange={setReason} />
    </Dialog>
  )
}

function RemoveFsliDialog({ d, p, formed, onClose }: { d: Data; p: Ptd; formed: Formed[]; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const picked = formed.map((f) => f.key)
  const remove = (close: () => void) => {
    if (!picked.length || !reason.trim()) return fail('Justifikasi Penghapusan is required.')
    store.update((e) => {
      const ptd = e.ptd.find((x) => x.id === p.id)
      if (!ptd) return
      ptd.fsliKkptd = (ptd.fsliKkptd ?? []).filter((f) => !picked.includes(f.key))
      for (const key of picked) {
        if (ptd.fsliEval) delete ptd.fsliEval[key]
        pushHistory(e, ptd, `Remove ${formed.find((f) => f.key === key)?.no ?? key}`, reason.trim())
      }
    })
    toast({ tone: 'ok', message: 'KKPTD Level FSLI removed; its KKPTD KKPE are no longer Proceed.' })
    close()
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Remove KKPTD Level FSLI"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button variant="danger" isDisabled={!picked.length} onPress={() => remove(close)}>Remove</Button>
        </>
      )}
    >
      <DataTable
        label="KKPTD FSLI yang dihapus"
        rowKey={(f) => f.key}
        rows={formed}
        columns={[
          { id: 'no', header: 'KKPTD - FSLI ID', nowrap: true, isRowHeader: true, cell: (f) => f.no },
          { id: 'fsli', header: 'Akun FSLI', cell: (f) => `${fsliName(d, f.g.fsli)} (${f.g.dir})` },
        ]}
      />
      <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={reason} onChange={setReason} />
    </Dialog>
  )
}

function CoordinationDialog({ p, onClose }: { p: Ptd; onClose: () => void }) {
  const [tanggal, setTanggal] = useState('')
  const [lini1, setLini1] = useState('')
  const [lini2, setLini2] = useState('')
  const [lini3, setLini3] = useState('')
  const [kesepakatan, setKesepakatan] = useState('Sepakat')
  const [catatan, setCatatan] = useState('')
  const add = (close: () => void) => {
    if (!tanggal || !lini1.trim() || !lini2.trim() || !lini3.trim()) return fail('Tanggal and the attendees of Lini 1, Lini 2 and Lini 3 are required.')
    store.update((e) => {
      const ptd = e.ptd.find((x) => x.id === p.id)
      if (!ptd) return
      ptd.koordinasi = [...ptd.koordinasi ?? [], { tanggal, lini1: lini1.trim(), lini2: lini2.trim(), lini3: lini3.trim(), kesepakatan, catatan: catatan.trim() }]
      pushHistory(e, ptd, 'Koordinasi DoD', `${tanggal}, ${kesepakatan}`)
    })
    close()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Add Coordination"
      footer={(close) => (
        <><Button variant="secondary" onPress={close}>Cancel</Button><Button onPress={() => add(close)}>Add</Button></>
      )}
    >
      <DateField label="Tanggal" isRequired size="md" value={tanggal} onChange={setTanggal} />
      <TextField label="Peserta Lini 1 (pemilik proses)" isRequired size="md" value={lini1} onChange={setLini1} />
      <TextField label="Peserta Lini 2" isRequired size="md" value={lini2} onChange={setLini2} />
      <TextField label="Peserta Lini 3" isRequired size="md" value={lini3} onChange={setLini3} />
      <Select
        label="Kesepakatan"
        size="md"
        items={[{ id: 'Sepakat', label: 'Sepakat' }, { id: 'Tidak sepakat', label: 'Tidak sepakat' }]}
        value={kesepakatan}
        onChange={(v) => setKesepakatan(String(v ?? 'Sepakat'))}
      />
      <TextField label="Catatan kesepakatan" rows={3} size="md" value={catatan} onChange={setCatatan} />
    </Dialog>
  )
}

function Lini2Dialog({ d, p, onClose }: { d: Data; p: Ptd; onClose: () => void }) {
  const [scenario, setScenario] = useState('')
  const [fsli, setFsli] = useState('')
  const [dir, setDir] = useState('Understated')
  const [amount, setAmount] = useState('')
  const add = (close: () => void) => {
    if (!scenario.trim() || !fsli || !(+amount > 0)) return fail('Skenario, FSLI and a positive Eksposur are required.')
    store.update((e) => {
      const ptd = e.ptd.find((x) => x.id === p.id)
      if (ptd) ptd.lini2 = [...ptd.lini2 ?? [], { judul: scenario.trim(), fsli, dir, amount: +amount }]
    })
    close()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Add Kuantifikasi Lini 2"
      footer={(close) => (
        <><Button variant="secondary" onPress={close}>Cancel</Button><Button onPress={() => add(close)}>Add</Button></>
      )}
    >
      <TextField label="Skenario Lini 2" isRequired size="md" value={scenario} onChange={setScenario} />
      <Select
        label="Akun FSLI"
        isRequired
        size="md"
        items={d.fsli.map((f) => ({ id: f.id, label: `${f.id}: ${f.name}` }))}
        value={fsli || null}
        onChange={(v) => setFsli(String(v ?? ''))}
      />
      <Select
        label="Overstated/Understated"
        size="md"
        items={[{ id: 'Overstated', label: 'Overstated' }, { id: 'Understated', label: 'Understated' }]}
        value={dir}
        onChange={(v) => setDir(String(v ?? 'Understated'))}
      />
      <TextField label="Eksposur (Rp)" isRequired type="number" size="md" value={amount} onChange={setAmount} />
    </Dialog>
  )
}

function CreatePtdButton() {
  const d = useData()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [mapa, setMapa] = useState('')
  const [desc, setDesc] = useState('')
  const [all, setAll] = useState(false)
  const mapas = d.mapa.filter((m) => all || m.status === 'Closed')
  const start = () => {
    if (currentRole(d) !== 'ATA') return fail('A PTD is prepared by an Anggota Tim Audit. Switch role in the top bar.')
    setMapa('')
    setDesc('')
    setOpen(true)
  }
  const create = (close: () => void) => {
    if (!mapa) return fail('MAPA is required.')
    let created = ''
    store.update((e) => {
      let n = e.ptd.length + 1
      while (e.ptd.some((x) => x.id === `PTD-2027-${String(n).padStart(3, '0')}`)) n++
      const no = String(n).padStart(3, '0')
      created = `PTD-2027-${no}`
      e.ptd.push({ id: created, nomor: `PTD/2027/${no}`, mapa, desc: desc.trim(), status: 'New', step: -1, history: [] } as unknown as Ptd)
    })
    close()
    navigate(`/icofr/ptd/${created}`)
  }
  return (
    <>
      <Button icon={<Icon name="plus" size={20} />} onPress={start}>Create New PTD</Button>
      {open && (
        <Dialog
          isOpen
          onOpenChange={setOpen}
          title="Create New PTD"
          footer={(close) => (
            <><Button variant="secondary" onPress={close}>Cancel</Button><Button onPress={() => create(close)}>Create</Button></>
          )}
        >
          <Select
            label="MAPA"
            isRequired
            size="md"
            items={mapas.map((m) => ({ id: m.id, label: `${m.nomor}: ${m.name} (${m.status})` }))}
            value={mapa || null}
            onChange={(v) => setMapa(v == null ? '' : String(v))}
            description={mapas.length ? 'BRD 07 req 2: MAPA with status Closed.' : 'No MAPA is Closed yet.'}
          />
          <Checkbox
            isSelected={all}
            onChange={(on) => {
              setAll(on)
              setMapa('')
            }}
          >
            Show every MAPA of the current audit period (BRD 07 Lampiran 1 wording)
          </Checkbox>
          <TextField label="Deskripsi" rows={3} value={desc} onChange={setDesc} />
        </Dialog>
      )}
    </>
  )
}

export function PtdList() {
  const d = useData()
  const nm = names(d)
  const { project, inProject } = useProjectFilter()
  const kkpesOf = (ptd: Ptd) => d.kkpe.filter((k) => k.ptd === ptd.id)
  const levelOf = (ptd: Ptd) =>
    kkpesOf(ptd).map(kkpeLevel).filter((l): l is DeficiencyLevel => !!l).sort((a, b) => LEVEL_RANK[b] - LEVEL_RANK[a])[0] ?? null
  return (
    <ListPage
      kicker={`${project?.name ?? 'Semua project'}`}
      title="Deficiency Severity Assessment (PTD)"
      sub="Exposure quantification (KKPE) and the CD / SD / MW severity conclusion per scenario and per FSLI."
      actions={project?.kind === 'Year-End' && <CreatePtdButton />}
    >
      <ListView
        id="ptd"
        rows={d.ptd.filter(inProject)}
        fields={[
          { k: 'nomor', label: 'Nomor PTD', get: (p) => p.nomor },
          { k: 'mapa', label: 'MAPA', type: 'enum', get: (p) => p.mapa, fmt: (v) => nm.mapaNo(String(v)) },
          { k: 'desc', label: 'Deskripsi', get: (p) => p.desc },
          { k: 'kkpe', label: 'KKPE', type: 'number', get: (p) => kkpesOf(p).length },
          { k: 'tingkat', label: 'Tingkat tertinggi', type: 'enum', get: levelOf, order: ['MW', 'SD', 'CD'] },
          { k: 'status', label: 'Status', type: 'enum', get: (p) => p.status },
        ]}
        noun={['assessment', 'assessments']}
        href={(p) => `/icofr/ptd/${p.id}`}
        {...listWorkflow(d, 'ptd')}
        card={(p) => {
          const mapa = d.mapa.find((m) => m.id === p.mapa)
          const level = levelOf(p)
          return {
            code: p.nomor,
            title: p.desc || p.nomor,
            sub: mapa?.name ?? '',
            icon: 'nv-gauge',
            status: ['tingkat', 'status'],
            facts: [
              ['MAPA', mapa ? <InnerLink href={`/icofr/mapa/${mapa.id}`}>{mapa.nomor}</InnerLink> : p.mapa],
              ['KKPE', kkpesOf(p).length],
              ['Tingkat tertinggi', level ? <StatusPill label={level} size="sm" /> : ''],
            ],
          }
        }}
      />
    </ListPage>
  )
}
