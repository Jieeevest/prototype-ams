import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, MutedText, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { CheckList, RelatedRecords } from '../../../components/ui/Doc'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { InfoNote, InfoPair, InfoTile, InfoTiles } from '../../../components/ui/Info'
import { Callout, Section } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { rupiah } from '../../../lib/format'
import { collection, currentRole, currentUser } from '../../../lib/store'
import { canSubmit, missingFields, type WfRecord } from '../../../lib/workflow'
import { store, useData, type Data } from '../data'
import type { Kkpe, KkpeKotak } from '../data/types'
import { Attachments, LevelPill, SubHeading, fail, lockNote } from '../fieldwork'
import { PROTOTYPE_DATE, controlLineage, names } from '../lookups'
import { materialityOf } from '../project'
import { kkpeVerdict } from '../ptd'
import {
  BlurText,
  BOX_NO,
  Conclusion,
  KotakForm,
  MATERIALITY_THRESHOLD,
  Note,
  controlFsli,
  financialRisk,
  fsliName,
  kkpeControls,
  kkptdStatus,
  pathLabel,
} from './Ptd'

const DIRECTIONS = [{ id: 'Overstated', label: 'Overstated' }, { id: 'Understated', label: 'Understated' }]

type Option = { id: string; label: string }

const YA_TIDAK: Option[] = [{ id: 'Ya', label: 'Ya' }, { id: 'Tidak', label: 'Tidak' }]

const OTHER_FACTORS: Array<[string, string]> = [
  ['late', 'Penyesuaian terlambat atau koreksi setelah tutup buku (late adjustment)'],
  ['sampling', 'Perbedaan risiko sampling: ekstrapolasi sampel dapat melebihi eksposur yang dihitung'],
  ['post', 'Perubahan setelah akhir periode pelaporan (kejadian atau penyesuaian setelah tanggal pelaporan)'],
]
type SelectField = 'tema' | 'coso' | 'entitas' | 'statusKerja' | 'metode' | 'completeness'
type TextField = 'judul' | 'divisi' | 'objective' | 'data' | 'prosedur' | 'businessRisk' | 'otherRisk' | 'completenessNote' | 'limitasi' | 'regulasi' | 'itgcEval'

export function KkpeDetail() {
  const { id } = useParams()
  const t = useData()
  const n = collection<Kkpe & WfRecord>(t, 'kkpe').find((x) => x.id === id)
  const [r, i] = useState(false)
  if (!n) return <NotFound what="KKPE" back="/icofr/ptd" />
  const nm = names(t)
  const o = t.ptd.find((e) => e.id === n.ptd)
  const mat = materialityOf(t, o?.mapa)
  const s = canSubmit(t, 'kkpe', n)
  const c = kkpeVerdict(t, n)
  const l: Partial<Kkpe['context']> = n.context ?? {}
  const u = kkpeControls(t, n)
  const d = kkptdStatus(n, (o?.fsliKkptd ?? []).some((e) => (n.fin ?? []).some((t) => e.key === `${t.fsli}|${t.dir}`)))
  const f = u.flatMap((e) => t.controls.find((t) => t.id === e) ?? [])
  const p = f.some((e) => e.scope === 'ITGC' || e.level === 'ITGC')
  const m = t.controls.filter((e) => e.scope === 'ITAC')
  const h = [...new Set(f.flatMap((e) => e.assertions ?? []))]
  const g = [...new Set(u.map((e) => controlLineage(t, e).bp?.name).filter(Boolean))]
  const v = t.tema
  const S = (edit: (kkpe: Kkpe) => void, message = 'Saved.') => {
    store.update((d) => {
      const kkpe = d.kkpe.find((e) => e.id === n.id)
      if (kkpe) edit(kkpe)
    })
    if (message) toast({ tone: 'ok', message })
  }
  const y = (field: SelectField, label: string, items: Option[]) => s
    ? (
      <Select
        label={label}
        labelHidden
        size="md"
        items={items}
        value={n[field] || null}
        onChange={(v) => S((k) => {
          k[field] = v == null ? '' : String(v)
        })}
      />
    )
    : items.find((x) => x.id === n[field])?.label ?? '-'
  const b = (key: 'coso' | 'entitas' | 'statusKerjaKuantifikasi' | 'metodeKuantifikasi') =>
    (t.lov[key] ?? []).map((e) => ({ id: e, label: e }))
  const x = (): { errors: string[]; warnings: string[] } => {
    const e = missingFields(n, [
      ['judul', 'Judul Skenario DA'],
      ['objective', 'Objective'],
      ['data', 'Data yang dibutuhkan'],
      ['prosedur', 'Prosedur'],
      ['fin', 'Financial Risk'],
    ]).map((e) => `${e} is required.`)
    const t = (n.fin ?? []).filter((e) => !(e.amount > 0) || !e.dir).map((e) => `${e.ctl} ${e.fsli}`)
    if (t.length)
      e.push(`Financial Risk ${t.join(', ')}: fill a positive Amount and Overstated/Understated, or remove the row.`)
    const r = c.level ? [] : ['Kotak 1-7 belum lengkap: KKPTD KKPE belum memiliki konklusi.']
    if (!(n.statusKerja && n.statusKerja === 'Completed'))
      r.push(`Status pekerjaan kuantifikasi: ${n.statusKerja || 'Belum Dimulai'}.`)
    const unanswered = OTHER_FACTORS.filter(([key]) => !n.faktorLain?.[key]?.ans).length
    if (unanswered) r.push(`Faktor lain SR 500 butir 7: ${unanswered} belum dijawab.`)
    if (n.siber?.ada === 'Ya' && !n.siber.dampak?.trim()) e.push('Insiden siber: dampak terhadap pelaporan keuangan is required.')
    return { errors: e, warnings: r }
  }
  const C = (field: TextField, label: string, rows?: number) => (
    <BlurText
      edit={s}
      label={label}
      rows={rows}
      value={n[field]}
      onSave={(value) => S((k) => {
        k[field] = value
      })}
    />
  )
  const w = (field: keyof Kkpe['context'], label: string, view?: ReactNode) => (
    <BlurText
      edit={s}
      label={label}
      value={l[field]}
      view={view}
      onSave={(value) => S((k) => {
        k.context = { ...k.context, [field]: field === 'eksposur' ? +value.replace(/\D/g, '') || 0 : value }
      })}
    />
  )
  const factor = (key: string, field: 'ans' | 'note', value: string) => S((k) => {
    const cur = k.faktorLain?.[key] ?? { ans: '', note: '' }
    k.faktorLain = { ...k.faktorLain, [key]: { ...cur, [field]: value } }
  }, '')
  const cyber = (field: 'ada' | 'uraian' | 'sistem' | 'dampak', value: string) => S((k) => {
    k.siber = { ada: '', uraian: '', sistem: '', dampak: '', ...k.siber, [field]: value }
  }, field === 'ada' ? '' : 'Saved.')
  const T = (box: string, field: string, value: string) => S(
    (k) => {
      const kotak = (k.kotak ?? {}) as unknown as Record<string, Record<string, string>>
      k.kotak = { ...kotak, [box]: { ...kotak[box], [field]: value } } as unknown as KkpeKotak
    },
    field === 'just' ? 'Justification saved.' : '',
  )
  const E = s
    ? (
      <FieldGrid
        fields={[
          { label: 'KKPE ID', full: true, value: <>{n.id}{' '}<MutedText>Automated by system</MutedText></> },
          { label: 'Judul Skenario DA', full: true, value: C('judul', 'Judul Skenario DA') },
          { label: 'Segmen (Business Cycle)', full: true, value: nm.bc(n.segmen) },
          {
            label: 'Daftar Kontrol',
            full: true,
            value: u.map((e) => (
              <div key={e}>
                <DocLink href={`/icofr/ref/ctl/${e}`}>{e}</DocLink>
                {' '}
                {t.controls.find((t) => t.id === e)?.name}
              </div>
            )),
          },
          {
            label: 'Tema Defisiensi',
            full: true,
            value: y('tema', 'Tema Defisiensi', v.map((e) => ({ id: e.id, label: `${e.kode} · ${e.judul}` }))),
          },
          { label: 'Divisi yang Terlibat', full: true, value: C('divisi', 'Divisi yang Terlibat') },
          { label: 'Objective', full: true, value: C('objective', 'Objective', 3) },
          { label: 'Data yang dibutuhkan', full: true, value: C('data', 'Data yang dibutuhkan', 3) },
          { label: 'Prosedur', full: true, value: C('prosedur', 'Prosedur', 3) },
          { label: 'PTD', value: o ? <DocLink href={`/icofr/ptd/${o.id}`}>{o.nomor}</DocLink> : '-' },
          {
            label: 'Matriks Defisiensi',
            value: n.kkpts.map((e, t) => (
              <span key={e}>{t > 0 && ', '}<DocLink href={`/icofr/kkpt/${e}`}>{e}</DocLink></span>
            )),
          },
        ]}
      />
    )
    : (
      <div className="flex flex-col gap-4 font-sans">
        <InfoTiles>
          <InfoTile
            icon="file"
            label="KKPE"
            value={n.id}
            sub={<StatusPill label={String(n.status ?? 'New')} size="sm" />}
          />
          <InfoTile
            icon="scale"
            label="Tingkat defisiensi"
            value={<LevelPill level={c.level} />}
            sub={`Kotak ${c.path.join(', ').replace(/k/g, '') || '-'}`}
          />
          <InfoTile
            icon="nv-universe"
            label="Segmen"
            value={nm.bc(n.segmen)}
            sub={String(n.divisi ?? '') || undefined}
          />
          <InfoTile
            icon="shield"
            label="Kontrol"
            value={`${u.length} control${u.length === 1 ? '' : 's'}`}
            sub={u.join(', ')}
          />
        </InfoTiles>
        <RelatedRecords
          items={[
            { label: 'PTD', value: o ? <DocLink href={`/icofr/ptd/${o.id}`}>{o.nomor}</DocLink> : '-' },
            {
              label: 'Matriks Defisiensi',
              value: n.kkpts.length
                ? n.kkpts.map((e, t) => (
                  <span key={e}>{t > 0 && ', '}<DocLink href={`/icofr/kkpt/${e}`}>{e}</DocLink></span>
                ))
                : '-',
            },
            ...u.map((e) => ({ label: 'Kontrol', value: <DocLink href={`/icofr/ref/ctl/${e}`}>{e}</DocLink> })),
          ]}
        />
        {n.tema && (
          <Note>Tema Defisiensi {v.find((e) => e.id === n.tema)?.kode} · {v.find((e) => e.id === n.tema)?.judul}</Note>
        )}
        <InfoNote icon="flag" label="Objective">{String(n.objective ?? '-')}</InfoNote>
        <InfoPair>
          <InfoNote icon="db" label="Data yang dibutuhkan">{String(n.data ?? '-')}</InfoNote>
          <InfoNote icon="task" label="Prosedur">{String(n.prosedur ?? '-')}</InfoNote>
        </InfoPair>
      </div>
    )
  const D = (n.fin ?? []).map((e, t) => ({ ...e, i: t }))
  const O = (
    <Section
      title="Informasi Eksposur"
      actions={s && (
        <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => i(true)}>Add Financial Risk</Button>
      )}
    >
      <SubHeading>Financial Risk</SubHeading>
      <DataTable
        label="Financial risk"
        rowKey={(e) => e.i}
        rows={D}
        empty="No Financial Risk yet. Rows come from the control to FSLI mapping in MD Kontrol when the KKPE is generated."
        columns={[
          { id: 'bc', header: 'Business Cycle', cell: (e) => nm.bc(e.bc) },
          {
            id: 'ctl',
            header: 'Kontrol Number',
            nowrap: true,
            cell: (e) => <DocLink href={`/icofr/ref/ctl/${e.ctl}`}>{e.ctl}</DocLink>,
          },
          { id: 'fsli', header: 'FSLI Number', cell: (e) => fsliName(t, e.fsli) },
          {
            id: 'amt',
            header: 'Amount',
            align: 'end',
            nowrap: true,
            cell: (e) => (
              <BlurText
                edit={s}
                label={`Amount ${e.fsli}`}
                value={e.amount || ''}
                view={rupiah(e.amount)}
                onSave={(t) => {
                  const n = +t.replace(/\D/g, '') || 0
                  S((t) => {
                    t.fin = (t.fin ?? []).map((t, r) => r === e.i ? { ...t, amount: n } : t)
                  })
                }}
              />
            ),
          },
          {
            id: 'dir',
            header: 'Overstated atau Understated',
            cell: (e) => s
              ? (
                <Select
                  label={`Arah ${e.fsli}`}
                  labelHidden
                  size="md"
                  items={DIRECTIONS}
                  value={e.dir || null}
                  onChange={(t) => S((n) => {
                    n.fin = (n.fin ?? []).map((n, r) => r === e.i ? { ...n, dir: String(t ?? '') } : n)
                  })}
                />
              )
              : e.dir ? <StatusPill label={e.dir} tone={e.dir === 'Overstated' ? 'blue' : 'teal'} size="sm" /> : '-',
          },
          {
            id: 'rm',
            header: '',
            cell: (e) => s && (
              <Button
                size="sm"
                variant="ghost"
                onPress={() => S((t) => {
                  t.fin = (t.fin ?? []).filter((_, n) => n !== e.i)
                }, 'Financial Risk removed.')}
              >
                Hapus
              </Button>
            ),
          },
        ]}
      />
      <Note>Total: <b>{rupiah(financialRisk(n))}</b> · {mat ? <>PM {rupiah(mat.pm)} dari {mat.erl.nomor} (OM {rupiah(mat.om)})</> : <>Ambang materialitas {rupiah(MATERIALITY_THRESHOLD)} (illustrative; project has no ERL)</>}</Note>
      <SubHeading>Business Risk</SubHeading>
      <FieldGrid fields={[{ label: 'Narasi', full: true, value: C('businessRisk', 'Business Risk', 3) }]} />
      <SubHeading>Other Risk</SubHeading>
      <FieldGrid fields={[{ label: 'Narasi', full: true, value: C('otherRisk', 'Other Risk', 3) }]} />
    </Section>
  )
  const k = [...new Set((n.fin ?? []).map((e) => e.fsli))].map((e) => fsliName(t, e)).join(', ') || '-'
  const A = (
    <Section title="Kertas Kerja Perhitungan Tingkat Defisiensi Level KKPE">
      <FieldGrid
        fields={[
          { label: 'KKPTD - KKPE ID', value: `KKPTD - ${n.id}` },
          {
            label: 'Status KKPTD KKPE',
            value: (
              <>
                <StatusPill label={d} tone={d === 'Proceed' ? 'blue' : d === 'New' ? 'grey' : 'amber'} size="sm" />
                {' '}
                <MutedText>
                  {d === 'Belum terbentuk'
                    ? 'Formed when the KKPE is Approved with Financial Risk'
                    : d === 'Proceed' ? 'Taken into a KKPTD Level FSLI' : ''}
                </MutedText>
              </>
            ),
          },
          { label: 'Judul Skenario DA', value: n.judul },
          { label: 'Akun FSLI', value: k },
          { label: 'Financial Risk', value: rupiah(financialRisk(n)) },
        ]}
      />
      <SubHeading>Konteks defisiensi</SubHeading>
      <FieldGrid
        fields={[
          { label: 'Referensi Defisiensi', value: w('ref', 'Referensi Defisiensi') },
          { label: 'Deskripsi Defisiensi', value: w('desc', 'Deskripsi Defisiensi') },
          {
            label: 'Telah diremediasi pada, atau sebelum akhir tahun, dan diuji ulang secara memadai?',
            value: s
              ? (
                <Select
                  label="Telah diremediasi"
                  labelHidden
                  size="md"
                  items={[{ id: 'Ya', label: 'Ya' }, { id: 'Tidak', label: 'Tidak' }]}
                  value={l.remediated || null}
                  onChange={(e) => S((t) => {
                    t.context = { ...t.context ?? {}, remediated: e == null ? '' : String(e) }
                  })}
                />
              )
              : l.remediated || '-',
          },
          {
            label: 'Periode pengendalian tidak beroperasi efektif',
            value: w('periode', 'Periode pengendalian tidak beroperasi efektif'),
          },
          {
            label: 'Nilai Eksposur Defisiensi (Rp)',
            full: true,
            value: w('eksposur', 'Nilai Eksposur Defisiensi', rupiah(l.eksposur ?? 0)),
          },
        ]}
      />
      <SubHeading>Kotak 1 - 7</SubHeading>
      {!s && <Callout>Only the maker (ATA) changes the answers, while the KKPE is New or Rejected.</Callout>}
      <KotakForm kotak={n.kotak ?? {}} start="k1" edit={s} k7={c.k7} onSave={T} />
      <SubHeading>Faktor lain yang dipertimbangkan (SR 500 butir 7)</SubHeading>
      <FieldGrid
        fields={OTHER_FACTORS.flatMap(([key, label]) => [
          {
            label,
            value: s
              ? <Select label={label} labelHidden size="md" items={YA_TIDAK} value={n.faktorLain?.[key]?.ans || null} onChange={(v) => factor(key, 'ans', v == null ? '' : String(v))} />
              : n.faktorLain?.[key]?.ans || '-',
          },
          {
            label: 'Pertimbangan',
            value: <BlurText edit={s} label={`Pertimbangan ${label}`} value={n.faktorLain?.[key]?.note ?? ''} onSave={(v) => factor(key, 'note', v)} />,
          },
        ])}
      />
      {OTHER_FACTORS.some(([key]) => n.faktorLain?.[key]?.ans === 'Ya') && (
        <Callout tone="warn">At least one other factor applies: consider whether the conclusion below should be raised, and record the reasoning.</Callout>
      )}
      <SubHeading>Kesimpulan Akhir tentang Tingkat Pengendalian Tidak Efektif</SubHeading>
      <Conclusion level={c.level} />
      <Note>Jalur: {pathLabel(c)}</Note>
      {c.next && <Callout tone="warn">Waiting for the answer to Kotak {BOX_NO[c.next]}.</Callout>}
      {c.k7 === 'Ya' && c.level && (
        <Callout>Kotak 7 = Ya: continue the aggregate evaluation in KKPTD Level FSLI on the PTD page.</Callout>
      )}
      {s && <span><Button onPress={() => toast({ tone: 'ok', message: 'Saved.' })}>Save</Button></span>}
    </Section>
  )
  const j = (n.loq ?? []).map((e, t) => ({ ...e, i: t }))
  const M = (
    <>
      <Section title="Konteks Defisiensi (SOP DoD)">
        <FieldGrid
          fields={[
            {
              label: 'Akun Terdampak (FSLI)',
              value: [...new Set((n.fin ?? []).map((e) => fsliName(t, e.fsli)))].join(', ') || '-',
            },
            { label: 'Asersi', value: h.join(', ') || '-' },
            { label: 'Komponen COSO', value: y('coso', 'Komponen COSO', b('coso')) },
            { label: 'Proses', value: g.join(', ') || '-' },
            { label: 'Unit', value: String(n.divisi ?? '-') },
            { label: 'Entitas', value: y('entitas', 'Entitas', b('entitas')) },
            ...(p
              ? [
                {
                  label: 'ITAC terdampak (defisiensi ITGC)',
                  full: true,
                  value: s
                    ? (
                      <CheckList
                        label="ITAC terdampak"
                        items={m.map((e) => ({ id: e.id, label: e.id, hint: e.name }))}
                        value={n.itac ?? []}
                        onChange={(e) => S((t) => {
                          t.itac = e
                        }, '')}
                      />
                    )
                    : (n.itac ?? []).join(', ') || '-',
                },
                {
                  label: 'Evaluasi dampak ITGC Tidak Efektif terhadap ITAC, IPE, dan pengendalian kompensasi (SR 500 butir 9)',
                  full: true,
                  value: C('itgcEval', 'Evaluasi dampak ITGC Tidak Efektif', 3),
                },
              ]
              : []),
          ]}
        />
      </Section>
      <Section title="Insiden siber (SR 500 butir 9)">
        <FieldGrid
          fields={[
            {
              label: 'Ada insiden siber pada periode pelaporan yang terkait defisiensi ini?',
              full: true,
              value: s
                ? <Select label="Insiden siber" labelHidden size="md" items={YA_TIDAK} value={n.siber?.ada || null} onChange={(v) => cyber('ada', v == null ? '' : String(v))} />
                : n.siber?.ada || '-',
            },
            ...(n.siber?.ada === 'Ya'
              ? [
                { label: 'Uraian insiden', full: true, value: <BlurText edit={s} rows={2} label="Uraian insiden" value={n.siber.uraian} onSave={(v) => cyber('uraian', v)} /> },
                { label: 'Sistem atau aplikasi terdampak', full: true, value: <BlurText edit={s} label="Sistem terdampak" value={n.siber.sistem} onSave={(v) => cyber('sistem', v)} /> },
                { label: 'Dampak terhadap pelaporan keuangan', full: true, value: <BlurText edit={s} rows={2} label="Dampak insiden" value={n.siber.dampak} onSave={(v) => cyber('dampak', v)} /> },
              ]
              : []),
          ]}
        />
      </Section>
      <Section title="Kertas Kerja Kuantifikasi">
        <FieldGrid
          fields={[
            { label: 'Status Pekerjaan', value: y('statusKerja', 'Status Pekerjaan', b('statusKerjaKuantifikasi')) },
            { label: 'Metode Perhitungan', value: y('metode', 'Metode Perhitungan', b('metodeKuantifikasi')) },
            {
              label: 'Completeness Check',
              value: y('completeness', 'Completeness Check', [
                { id: 'Ya', label: 'Ya, data lengkap' },
                { id: 'Tidak', label: 'Tidak, ada selisih' },
              ]),
            },
            { label: 'Catatan Completeness Check', value: C('completenessNote', 'Catatan Completeness Check', 2) },
            { label: 'Limitasi', full: true, value: C('limitasi', 'Limitasi', 2) },
            { label: 'Regulasi Terkait', full: true, value: C('regulasi', 'Regulasi Terkait', 2) },
          ]}
        />
        <SubHeading>List of Questions</SubHeading>
        <DataTable
          label="List of Questions"
          rowKey={(e) => e.i}
          rows={j}
          empty="No question to the auditee yet."
          columns={[
            { id: 'no', header: 'No.', nowrap: true, cell: (e) => e.i + 1 },
            { id: 'q', header: 'Pertanyaan', isRowHeader: true, cell: (e) => e.q },
            {
              id: 'a',
              header: 'Jawaban Auditee',
              cell: (e) => (
                <BlurText
                  edit={s}
                  label={`Jawaban ${e.i + 1}`}
                  value={e.a ?? ''}
                  view={e.a || <MutedText>Belum dijawab</MutedText>}
                  onSave={(t) => S((n) => {
                    n.loq = (n.loq ?? []).map((n, r) => r === e.i ? { ...n, a: t } : n)
                  })}
                />
              ),
            },
          ]}
        />
        {s && (
          <QuestionForm
            onAdd={(e: string) => S((t) => {
              t.loq = [...t.loq ?? [], { q: e }]
            }, 'Question added.')}
          />
        )}
        <SubHeading>Dokumen Pendukung</SubHeading>
        <Attachments
          label="Upload Dokumen Pendukung"
          list={n.attachments}
          edit={s}
          onAdd={(e) => {
            store.update((t) => {
              const r = t.kkpe.find((e) => e.id === n.id)
              if (!r) return
              r.attachments = [...r.attachments ?? [], { ...e, at: PROTOTYPE_DATE, by: currentUser(t).name }]
              r.history = [
                {
                  at: PROTOTYPE_DATE,
                  role: currentRole(t),
                  user: currentUser(t).name,
                  action: 'Upload Dokumen Pendukung',
                  note: e.name,
                },
                ...r.history ?? [],
              ]
            })
            toast({ tone: 'ok', message: `${e.name} uploaded.` })
          }}
          onRemove={(e) => S((t) => {
            t.attachments = (t.attachments ?? []).filter((_, n) => n !== e)
          }, 'File removed.')}
        />
      </Section>
    </>
  )
  return (
    <DetailPage
      kicker={`KKPE · ${o?.nomor ?? n.ptd}`}
      title={`${n.id} · ${n.judul}`}
      statuses={[n.status, ...(c.level ? [c.level] : [])]}
    >
      <SteppedPage
        label="KKPE steps"
        lock={s ? undefined : lockNote(t, 'kkpe', n, 'KKPE')}
        approval={<WorkflowPanel coll="kkpe" rec={n} title="KKPE" checks={x} />}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: n.id,
            content: <Section title="KKPE General Information">{E}</Section>,
          },
          { id: 'expo', label: 'Eksposur', sub: rupiah(financialRisk(n)), content: O },
          {
            id: 'kuant',
            label: 'Kuantifikasi',
            sub: n.statusKerja || 'Belum Dimulai',
            state: n.statusKerja === 'Completed' ? 'done' : undefined,
            content: M,
          },
          {
            id: 'td',
            label: 'Tingkat Defisiensi',
            sub: c.level || 'Belum disimpulkan',
            state: c.level ? 'done' : c.next ? 'warn' : undefined,
            content: A,
          },
        ]}
      />
      {r && <FinancialRiskDialog d={t} k={n} ctls={u} onClose={() => i(false)} />}
    </DetailPage>
  )
}

function FinancialRiskDialog({ d, k, ctls, onClose }: { d: Data; k: Kkpe; ctls: string[]; onClose: () => void }) {
  const nm = names(d)
  const [ctl, setCtl] = useState(ctls[0] ?? '')
  const [fsli, setFsli] = useState('')
  const mapped = controlFsli(d, ctl)
  const options = d.fsli.filter((f) => mapped.includes(f.id))
  const [amount, setAmount] = useState('')
  const [dir, setDir] = useState('Understated')
  const create = (close: () => void) => {
    if (!fsli || !(+amount > 0)) return fail('FSLI and Amount are required.')
    const bc = controlLineage(d, ctl).bc?.id ?? k.segmen
    store.update((e) => {
      const kkpe = e.kkpe.find((x) => x.id === k.id)
      if (kkpe) kkpe.fin = [...kkpe.fin ?? [], { bc, ctl, fsli, amount: +amount, dir }]
    })
    close()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Add Financial Risk"
      footer={(close) => (
        <><Button variant="secondary" onPress={close}>Cancel</Button><Button onPress={() => create(close)}>Create</Button></>
      )}
    >
      <TextField label="Business Cycle" size="md" isReadOnly value={nm.bc(k.segmen)} />
      <Select
        label="Nomor Kontrol"
        size="md"
        items={ctls.map((c) => ({ id: c, label: `${c} · ${d.controls.find((x) => x.id === c)?.name ?? ''}` }))}
        value={ctl || null}
        onChange={(v) => {
          setCtl(v == null ? '' : String(v))
          setFsli('')
        }}
      />
      <Select
        label="Nomor FSLI"
        isRequired
        size="md"
        items={options.map((f) => ({ id: f.id, label: `${f.id} · ${f.name}` }))}
        value={fsli || null}
        onChange={(v) => setFsli(v == null ? '' : String(v))}
        description={options.length ? 'FSLI mapped to this control in MD Kontrol.' : 'This control has no FSLI in MD Kontrol.'}
      />
      <TextField label="Amount (Rp)" isRequired type="number" size="md" value={amount} onChange={setAmount} />
      <Select
        label="Overstated/Understated"
        size="md"
        items={[{ id: 'Overstated', label: 'Overstated' }, { id: 'Understated', label: 'Understated' }]}
        value={dir}
        onChange={(v) => setDir(v == null ? 'Understated' : String(v))}
      />
    </Dialog>
  )
}

function QuestionForm({ onAdd }: { onAdd: (question: string) => void }) {
  const [text, setText] = useState('')
  return (
    <span>
      <TextField label="Pertanyaan baru ke auditee" size="md" value={text} onChange={setText} />
      <Button
        size="sm"
        variant="secondary"
        icon={<Icon name="plus" size={16} />}
        isDisabled={!text.trim()}
        onPress={() => {
          onAdd(text.trim())
          setText('')
        }}
      >
        Add question
      </Button>
    </span>
  )
}
