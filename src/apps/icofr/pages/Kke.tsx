import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { store, useData } from '../data'
import type { Kke } from '../data/types'
import { fail, keyLabel, lockNote, SubHeading } from '../fieldwork'
import { canGenerateToe, controlOf, generateToeFrom, isTester, TESTER_ONLY } from '../kke'
import { isBlocked, kesiapan, liniDisagreement, todGateMessage } from '../kesiapan'
import { controlLineage, names } from '../lookups'
import { Gap, ProposalNote } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { DetailPage, DocLink, LinkList, MutedText, NotFound } from '../../../components/ui/Detail'
import { FactList, FlowSteps } from '../../../components/ui/Doc'
import { EditDateRange, EditSelect, EditText, SaveDraftButton } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { ChipList, InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList } from '../../../components/ui/Info'
import { Callout, Section } from '../../../components/ui/Panels'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage, type PageStep } from '../../../components/ui/Steps'
import { TabPanel, Tabs } from '../../../components/ui/Tabs'
import { simulated, toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { collection } from '../../../lib/store'
import { canSubmit, missingFields, type WfRecord } from '../../../lib/workflow'
import { ASSERTION_LABELS, KEY_OPTIONS, NATURE_LABELS, TYPE_LABELS, applyDraft, attributesOf, coverageWarnings, frequencyLabel, gateChecks, isAutomated, locationOptions, needsValidation, nodinBlock, periodResult, reuseTodSamples, samplePlan, sampleStats, sampleTotals, sopLabel, testerOptions } from './kke/calc'
import type { Ctl, KkeCtx, SelectOptions } from './kke/calc'
import { PartsTabs, type Part } from './kke/parts'
import { AddAttributeDialog, CancelDialog, CreateKkptDialog, RegisterLocationDialog } from './kke/dialogs'
import { AllocationPanel, DcpPanel, DesignChecks, FollowUpPanel, LiniPanel, LocationResults, PopulationKpis, PopulationPanel, PreparationPanel, RcmComparison, RemediationPanel, ReviewPanel, SampleCountPanel, SampleTable, ScenarioPanel, TestOfOnePanel, UploadedPopulation } from './kke/panels'

export function KkeDetail() {
  const { id } = useParams()
  const t = useData()
  const navigate = useNavigate()
  const r = collection<Kke & WfRecord>(t, 'kke').find((x) => x.id === id)
  const i = useDraft(r)
  const [a, o] = useState<'int' | 'ye'>('int')
  const [s, c] = useState<'attr' | 'loc' | 'cancel' | 'kkpt' | null>(null)
  if (!r) return <NotFound what="KKE" back="/icofr/kkpa" />
  const nm = names(t)
  const u = t.kkpa.find((e) => e.id === r.kkpa)
  const d = controlLineage(t, r.ctl)
  const f: Ctl = controlOf(t, r.ctl) ?? { id: r.ctl, name: r.ctl, bp: '', attributes: [], testMethods: [] }
  const p = canSubmit(t, 'kke', r)
  const m = r.kind === 'ToD'
  const h = r.kind.toUpperCase()
  const g = t.lov
  const v = t.kkpt.filter((e) => e.kke === r.id)
  const y = () => isTester(t) ? true : (fail(TESTER_ONLY), false)
  const mapaId = u?.mapa ?? ''
  const x = (e: string, t?: string | number) => i.get(e, t)
  const S = (e: string, t: string, n: { rows?: number; type?: string } = {}) => (
    <EditText edit={p} label={t} rows={n.rows} type={n.type} value={x(e)} onChange={(t) => i.set(e, t)} />
  )
  const C = (e: string, t: string, n: SelectOptions, r?: string) => <EditSelect edit={p} label={t} value={x(e, r)} options={n} onChange={(t) => i.set(e, t)} />
  const w: KkeCtx = { d: t, e: r, c: f, edit: p, f: { v: x, txt: S, sel: C } }
  const T = () => {
    if (+(x('adjust') ?? 0) && !String(x('adjustJust') ?? '').trim())
      return fail('Uraian Penyesuaian Jumlah Sampel is required.')
    if (x('teknikSampling') === 'Pemilihan Sistematik' && !(+(x('interval') ?? 0) > 0))
      return fail('Interval Sampling is required for Pemilihan Sistematik.')
    const e: Kke = JSON.parse(JSON.stringify(r))
    applyDraft(e, i.draft, f)
    saveDraft<Kke>('kke', r.id, i.draft, (e, t) => applyDraft(e, t, f), `KKE saved. Kesimpulan: ${e.hasil}.`)
    i.clear()
  }
  const E = (e: Array<[string, string]>, t?: string[], n: Record<string, string> = {}) => (t ?? []).map((t) => n[t] ?? e.find((e) => Array.isArray(e) && e[0] === t)?.[1] ?? t).join(
    ', ',
  )
  const D = t.risks?.find((e) => e.id === f.risk)
  const O = t.itAssets ?? []
  const k = (e: string) => O.find((t) => t.id === e)?.name ?? e
  const A = d.bp
  const j = (A?.apps ?? []).map(k)
  const M = j.length ? j : O.map((e) => e.name)
  const ee = j.join(', ')
  const te = (t.divisi ?? []).map((e) => e.name)
  const ne = locationOptions(t, f)
  const re = f.level === 'ITGC' || f.scope === 'ITGC'
  const ie = {
    divisi: { label: 'Divisi Pelaksana Kontrol', value: C('divisiPelaksana', 'Divisi Pelaksana Kontrol', te) },
    nama: { label: 'Nama Pelaksana Kontrol', value: S('namaPelaksana', 'Nama Pelaksana Kontrol') },
    email: { label: 'Email Pelaksana Kontrol', value: S('emailPelaksana', 'Email Pelaksana Kontrol') },
    risk: { label: 'ICOFR Risk', value: D?.desc || '-' },
  }
  const ae = <DocLink href={`/icofr/ref/ctl/${r.ctl}`}>{r.ctl}</DocLink>
  const oe = (e?: string) => e ? e.split(/,\s*|;\s*/).filter(Boolean) : []
  const se = (f.fsli ?? []).map((e) => t.fsli.find((t) => t.id === e)?.name ?? e)
  const ce = (e?: ReactNode) => (
    <div className="flex flex-col gap-4 font-sans">
      <InfoTiles>
        <InfoTile icon="shield" label="Nomor kontrol" value={ae} sub={keyLabel(f.key) || '-'} />
        <InfoTile
          icon="workflow"
          label="Sifat pengendalian"
          value={NATURE_LABELS[f.nature ?? ''] ?? f.nature ?? '-'}
          sub={[TYPE_LABELS[f.type ?? ''] ?? f.type, f.autoType].filter(Boolean).join(' · ') || undefined}
        />
        <InfoTile
          icon="clock"
          label="Frekuensi"
          value={frequencyLabel(f.frequency)}
          sub={f.periodeEfektif ? `Effective ${f.periodeEfektif}` : undefined}
        />
        <InfoTile
          icon="user"
          label="Anggota tim audit"
          value={nm.user(r.ata)}
          sub={`Control owner ${f.owner ?? '-'}`}
        />
      </InfoTiles>
      <InfoPair>
        <InfoNote icon="workflow" label="Aktivitas pengendalian">
          {f.aktivitas && <b>{f.aktivitas}.{' '}</b>}{f.aktivitasDesc || f.name}
        </InfoNote>
        <InfoNote icon="alert" label="ICoFR risk">{D?.desc || '-'}</InfoNote>
      </InfoPair>
      <InfoGroup label="Laporan keuangan">
        <FactList
          items={[
            { label: 'Item laporan keuangan', value: <ChipList items={se} /> },
            { label: 'Asersi', value: <ChipList items={oe(E(g.assertions, f.assertions, ASSERTION_LABELS))} /> },
            { label: 'Information processing objective', value: <ChipList items={oe(E(g.ipo, f.ipo))} /> },
          ]}
        />
      </InfoGroup>
      {e
        ? (
          <>
            <InfoGroup label="Aplikasi dan dokumen">
              <ChipList icon="server" items={oe(ee)} />
              <ChipList icon="file" items={oe(f.dokumenPendukung)} />
            </InfoGroup>
            <InfoGroup label="Pelaksana kontrol">{e}</InfoGroup>
          </>
        )
        : (
          <InfoPair>
            <InfoGroup label="Pelaksana kontrol">
              {r.namaPelaksana
                ? (
                  <PeopleList
                    list={[
                      {
                        name: String(r.namaPelaksana),
                        role: [r.divisiPelaksana, r.emailPelaksana].filter(Boolean).join(' · '),
                      },
                    ]}
                  />
                )
                : <span className="text-12 leading-[18px] text-gray-700">Not filled yet.</span>}{f.fungsiPelaksana && (
                <span className="text-12 leading-[18px] text-gray-700">{f.fungsiPelaksana}</span>
              )}
            </InfoGroup>
            <InfoGroup label="Aplikasi dan dokumen">
              <ChipList icon="server" items={oe(ee)} />
              <ChipList icon="file" items={oe(f.dokumenPendukung)} />
            </InfoGroup>
          </InfoPair>
        )}
    </div>
  )
  const le = ce()
  const ue = () => {
    if (i.dirty) return { errors: ['Save as Draft first, then submit.'] }
    const e = d.sc
    const n = (t.au ?? []).filter((e) => e.active === 'Aktif' && e.status === 'Approved')
    const a = {
      ctl: r.ctl,
      ctlActive: (f.active ?? 'Aktif') === 'Aktif',
      ctlPending: !!f.status && f.status !== 'Approved',
      bpActive: (A?.active ?? 'Aktif') === 'Aktif',
      scActive: (e?.active ?? 'Aktif') === 'Aktif',
      appsInactive: O.filter((e) => A?.apps?.includes(e.id) && e.active && e.active !== 'Aktif').map((e) => e.name),
      inAu: !e?.bc || n.some((t) => t.cycles?.includes(String(e.bc))),
    }
    const o = (m
      ? [
        ['walkthrough', 'Dokumentasi Walkthrough'],
        ['keyControl', 'Hasil Key Control?'],
        ...(r.rem
          ? [
            ['rem.status', 'Status Remediasi'],
            ['rem.bukti', 'Bukti Remediasi'],
            ['rem.kesimpulan', 'Kesimpulan Hasil Pengujian Remediasi'],
          ]
          : []),
      ]
      : r.dcp
        ? []
        : [
          ['teknikSampling', 'Teknik Sampling'],
          ['sumberPopulasi', 'Sumber Populasi'],
          ...(r.teknikSampling === 'Pemilihan Sistematik' ? [['interval', 'Interval Sampling']] : []),
          ...(r.teknikSampling === 'Lainnya' ? [['teknikLain', 'Teknik Sampling Lainnya']] : []),
          ...(needsValidation(String(r.sumberPopulasi ?? '')) ? [['kelengkapan', 'Kelengkapan dan Akurasi Populasi']] : []),
        ]) as Array<[string, string]>
    const s = missingFields(r, o)
    if (m && r.keyControl !== 'Tidak' && !r.rem && r.hasil === 'Belum Diuji')
      s.push('Pengujian ToD (poin penilaian dan sampel)')
    const c = attributesOf(r, f).map((e) => e.id)
    const l = sampleTotals(r, f)
    const u = r.samples?.length ? sampleStats(r.samples, c, 'ye').diuji : +(r.ye?.sampel ?? 0)
    const p = f.scope === 'ITAC' || re
    const h = r.testOfOne === 'Ya' && r.tooItgc === 'Ya' && r.tooChange === 'Ya' ||
      r.hasil === 'Efektif, tidak ada populasi'
    return gateChecks({
      kind: r.kind,
      md: a,
      gate: r.status === 'Approved' ? undefined : todGateMessage(t, mapaId, r.ctl),
      notulenMissing: m && !!liniDisagreement(t, mapaId, r.ctl, r.hasil) && !String(r.notulen ?? '').trim(),
      rencana: samplePlan(t, r).rencana,
      diuji: l.sampel,
      yeDiuji: u,
      lokasiTotal: (r.lokasi ?? []).reduce((e, t) => e + (+t.sampel || 0), 0),
      lokasiCount: (r.lokasi ?? []).length,
      appsMissing: !m && r.hasil === 'Tidak Efektif' && p && !(r.appTerdampak ?? []).length,
      testOfOne: h,
      dcp: !!r.dcp,
      missing: s,
      coverage: m ? [] : coverageWarnings(f.frequency, (r.samples ?? []).map((e) => e.tanggal ?? '').filter(Boolean)),
    })
  }
  const de = (): PageStep[] => {
    const e = [
      { label: 'Nomor Kontrol', value: ae },
      { label: 'Anggota Tim Audit', value: nm.user(r.ata) },
      { label: 'Deskripsi Kontrol', value: f.name },
      { label: 'Control Owner', value: f.owner ?? '-' },
      { label: 'Frekuensi Kontrol', value: frequencyLabel(f.frequency) },
      { label: 'Preventif / Detektif', value: sopLabel(TYPE_LABELS, f.type) },
      ie.risk,
      { label: 'Sifat Pelaksanaan Pengendalian', value: sopLabel(NATURE_LABELS, f.nature) },
      { label: 'Nama Aktivitas Pengendalian', value: f.aktivitas || '-' },
      { label: 'Jenis Pengendalian Otomatis', value: f.autoType ?? '-' },
      { label: 'Deskripsi Aktivitas Pengendalian', value: f.aktivitasDesc || '-' },
      { label: 'Aplikasi Pendukung', value: ee || '-' },
      { label: 'Dokumen Pendukung', value: f.dokumenPendukung || '-' },
      { label: 'Fungsi Pelaksana Aktivitas Pengendalian', value: f.fungsiPelaksana || '-' },
      { label: 'Information Processing Objective (IPO)', value: E(g.ipo, f.ipo) || '-' },
      { label: 'Item Laporan Keuangan yang Terdampak', value: se.join(', ') || '-' },
      { label: 'Asersi Laporan Keuangan', value: E(g.assertions, f.assertions, ASSERTION_LABELS) || '-' },
      { label: 'Periode Efektif', value: f.periodeEfektif || '-' },
      { label: 'Default Key Control', full: true, value: keyLabel(f.key) || '-' },
      { ...ie.divisi, full: true },
      { ...ie.nama, full: true },
      { ...ie.email, full: true },
    ]
    const n = r.rem
      ? '1 sampai 2 (pengujian remediasi)'
      : isAutomated(f) ? `${Math.max(1, r.skenario?.length ?? 0)} (1 per skenario)` : '1'
    const a = [
      { label: 'Jumlah Populasi', value: S('populasi', 'Jumlah Populasi', { type: 'number' }) },
      {
        label: 'Jumlah Sampel',
        value: (
          <>
            {n}
            {' '}
            <ProposalNote>
              Jumlah sampel untuk TOD selalu 1 (BRD p.84); SOP: 1 per skenario untuk kontrol otomatis
            </ProposalNote>
          </>
        ),
      },
      { label: 'Uraian Pengambilan Populasi', value: S('uraianPopulasi', 'Uraian Pengambilan Populasi', { rows: 2 }) },
      { label: 'Penyesuaian Jumlah Sampel', value: S('adjust', 'Penyesuaian Jumlah Sampel', { type: 'number' }) },
      {
        label: 'Periode Populasi',
        value: (
          <EditDateRange
            edit={p}
            label="Periode Populasi"
            start={x('popMulai')}
            end={x('popAkhir')}
            onChange={(e, t) => {
              i.set('popMulai', e)
              i.set('popAkhir', t)
            }}
          />
        ),
      },
      {
        label: 'Uraian Penyesuaian Jumlah Sampel',
        value: S('adjustJust', 'Uraian Penyesuaian Jumlah Sampel', { rows: 2 }),
      },
      { label: 'Periode Sampel (opsional)', value: S('periodeSampel', 'Periode Sampel', { type: 'date' }) },
      { label: 'Teknik Pengujian', full: true, value: C('teknik', 'Teknik Pengujian', g.testTech, 'Inspeksi') },
      {
        label: 'Lokasi/Divisi/Application Owner Pengambilan Sampel',
        full: true,
        value: C('lokasiSampel', 'Lokasi Pengambilan Sampel', ne, f.owner),
      },
    ]
    const o = t.todPoints.flatMap((e, t) => {
      const n = x(`p${t}`, r.points?.[t] ?? '')
      return [
        {
          label: `${t + 1}. ${e}`,
          value: (
            <EditSelect
              edit={p}
              label={`Poin ${t + 1}`}
              value={n}
              options={['Ya', 'Tidak']}
              onChange={(e) => i.set(`p${t}`, e)}
              view={<StatusPill
                label={n || 'Belum Diuji'}
                tone={n === 'Tidak' ? 'red' : n ? 'green' : 'grey'}
                size="sm"
              />}
            />
          ),
        },
        {
          label: `Catatan Tambahan (Poin ${t + 1})`,
          value: (
            <EditText
              edit={p}
              rows={2}
              label={`Catatan Tambahan Poin ${t + 1}`}
              value={x(`pn${t}`, r.pointNotes?.[t] ?? '')}
              onChange={(e) => i.set(`pn${t}`, e)}
            />
          ),
        },
      ]
    })
    const d = [
      { label: 'Kesimpulan Pengujian TOD', value: <StatusPill label={r.hasil ?? 'Belum Diuji'} /> },
      {
        label: 'Keterangan Kesimpulan Pengujian',
        full: true,
        value: S('catatan', 'Keterangan Kesimpulan Pengujian', { rows: 3 }),
      },
      { label: 'Keterangan Hasil Diskusi', full: true, value: S('diskusi', 'Keterangan Hasil Diskusi', { rows: 3 }) },
    ]
    const m = x('keyControl') === 'Tidak'
    const h = (
      <>
        <SubHeading>Dokumen Pendukung TOD</SubHeading>
        {(r.docs ?? []).length
          ? (
            <ul className="m-0 pl-5 font-sans text-14 leading-[24px] text-ink">
              {(r.docs ?? []).map((e) => <li key={e}>{e}</li>)}
            </ul>
          )
          : <MutedText>No document yet.</MutedText>}
      </>
    )
    const _ = m
      ? (
        <Callout>
          Non-Key Control: area pengujian ToD tidak aktif. Cukup dokumentasikan walkthrough lalu Submit for Approval; kontrol tidak diuji ToE (BRD 04 #17).
        </Callout>
      )
      : r.rem
        ? (
          <>
            <RemediationPanel ctx={w} />
            <SubHeading>Sampel setelah remediasi (1 sampai 2)</SubHeading>
            <UploadedPopulation ctx={w} />
            <SampleTable ctx={w} scope="tod" apps={M} />
            {h}
          </>
        )
        : (
          <>
            <FieldGrid fields={a} />
            <SubHeading>Populasi dan Data Sampel</SubHeading>
            <UploadedPopulation ctx={w} />
            {p && (
              <span>
                <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={() => c('attr')}>
                  Add Atribut Kontrol
                </Button>
              </span>
            )}
            <SampleTable ctx={w} scope="tod" apps={M} />
            <ScenarioPanel ctx={w} />
            <SubHeading>Poin penilaian rancangan</SubHeading>
            <FieldGrid fields={o} />
            <DesignChecks ctx={w} />
            <SubHeading>Kesimpulan</SubHeading>
            <FieldGrid fields={d} />
            <FollowUpPanel ctx={w} apps={M} />
            {h}
          </>
        )
    return [
      {
        id: 'ctl',
        label: 'Kontrol',
        sub: r.ctl,
        content: <Section title="General Information">{p ? <FieldGrid fields={e} /> : le}</Section>,
      },
      {
        id: 'walk',
        label: 'Walkthrough',
        sub: r.keyControl ? keyLabel(r.keyControl) : 'Belum diisi',
        state: r.walkthrough ? 'done' : undefined,
        content: (
          <Section title="Walkthrough">
            <FieldGrid
              fields={[
                {
                  label: 'Dokumentasi Walkthrough',
                  full: true,
                  value: S('walkthrough', 'Dokumentasi Walkthrough', { rows: 5 }),
                },
                {
                  label: 'Hasil Key Control?',
                  full: true,
                  value: (
                    <EditSelect
                      edit={p}
                      label="Hasil Key Control"
                      value={x('keyControl')}
                      options={KEY_OPTIONS}
                      onChange={(e) => i.set('keyControl', e)}
                      view={keyLabel(r.keyControl)}
                    />
                  ),
                },
              ]}
            />
            <RcmComparison ctx={w} mapaId={u?.mapa} />
          </Section>
        ),
      },
      {
        id: 'test',
        label: r.rem ? 'Pengujian Remediasi' : 'Pengujian ToD',
        sub: r.hasil || 'Belum diuji',
        state: r.hasil === 'Efektif' || r.hasil === 'Remediated'
          ? 'done'
          : r.hasil === 'Tidak Efektif' ? 'warn' : undefined,
        content: (
          <>
            <Section title="Status Lini 1 / Lini 2"><LiniPanel ctx={w} mapaId={mapaId} /></Section>
            <Section
              title={r.rem ? 'Pengujian Hasil Remediasi (ToD)' : 'Pengujian Efektivitas Rancangan Pengendalian (TOD)'}
            >
              {_}
            </Section>
          </>
        ),
      },
    ]
  }
  const fe = (): PageStep[] => {
    const e = samplePlan(t, r)
    const n = sampleTotals(r, f)
    const s = [
      { label: 'Nomor Kontrol', value: ae },
      { label: 'Jumlah Populasi', value: S('populasi', 'Jumlah Populasi', { type: 'number' }) },
      { label: 'Deskripsi Kontrol', value: f.name },
      { label: 'Uraian Pengambilan Populasi', value: S('uraianPopulasi', 'Uraian Pengambilan Populasi', { rows: 2 }) },
      { label: 'Objektif Kontrol', value: f.objective || '-' },
      {
        label: 'Periode Populasi',
        value: (
          <EditDateRange
            edit={p}
            label="Periode Populasi"
            start={x('popMulai')}
            end={x('popAkhir')}
            onChange={(e, t) => {
              i.set('popMulai', e)
              i.set('popAkhir', t)
            }}
          />
        ),
      },
      { label: 'Testing Procedure', value: S('testingProcedure', 'Testing Procedure', { rows: 2 }) },
      {
        label: 'Anggota Tim Audit',
        value: (
          <EditSelect
            edit={p}
            label="Anggota Tim Audit"
            value={x('ata')}
            options={testerOptions(t, r)}
            onChange={(e) => i.set('ata', e)}
            view={nm.user(r.ata)}
          />
        ),
      },
      { label: 'Control Owner', value: f.owner ?? '-' },
      { label: 'Jumlah Sampel', value: <b>{e.rencana}</b> },
      { label: 'Frekuensi Kontrol', value: frequencyLabel(f.frequency) },
      {
        label: 'Penyesuaian Jumlah Sampel',
        value: (
          <EditText
            edit={p}
            type="number"
            label="Penyesuaian Jumlah Sampel"
            value={x('adjust', 0)}
            onChange={(e) => i.set('adjust', e)}
          />
        ),
      },
      ie.risk,
      {
        label: 'Uraian Penyesuaian Jumlah Sampel',
        value: S('adjustJust', 'Uraian Penyesuaian Jumlah Sampel', { rows: 2 }),
      },
      ie.divisi,
      { label: 'Periode Sampel (opsional)', value: S('periodeSampel', 'Periode Sampel', { type: 'date' }) },
      ie.nama,
      { label: 'Jumlah Sampel Bermasalah', value: String(n.bermasalah) },
      ie.email,
      { label: 'Jumlah Sampel Diuji', value: String(n.sampel) },
      { label: 'Jumlah Penambahan Sampel', full: true, value: String(Math.max(0, n.diambil - e.rencana)) },
      {
        label: 'Uraian Kebutuhan Penambahan Sampel',
        full: true,
        value: S('uraianTambah', 'Uraian Kebutuhan Penambahan Sampel', { rows: 2 }),
      },
    ]
    const u = (
      <div className="flex flex-col gap-4 font-sans">
        {le}
        <InfoGroup label="Populasi dan sampel">
          <FlowSteps
            steps={[
              { label: 'Populasi', value: String(r.populasi ?? '-') },
              { label: `Sampel (${String(r.teknikSampling || 'teknik belum dipilih')})`, value: e.rencana },
              { label: 'Diuji', value: n.sampel },
              { label: 'Bermasalah', value: n.bermasalah, tone: n.bermasalah ? 'bad' : 'ok' },
            ]}
          />
        </InfoGroup>
      </div>
    )
    const d = [
      { label: 'Jumlah Populasi', value: S('populasi', 'Jumlah Populasi', { type: 'number' }) },
      {
        label: 'Periode Populasi',
        value: (
          <EditDateRange
            edit={p}
            label="Periode Populasi"
            start={x('popMulai')}
            end={x('popAkhir')}
            onChange={(e, t) => {
              i.set('popMulai', e)
              i.set('popAkhir', t)
            }}
          />
        ),
      },
      {
        label: 'Uraian Pengambilan Populasi',
        full: true,
        value: S('uraianPopulasi', 'Uraian Pengambilan Populasi', { rows: 2 }),
      },
    ]
    const m = [
      {
        label: 'Penyesuaian Jumlah Sampel',
        value: (
          <EditText
            edit={p}
            type="number"
            label="Penyesuaian Jumlah Sampel"
            value={x('adjust', 0)}
            onChange={(e) => i.set('adjust', e)}
          />
        ),
      },
      { label: 'Periode Sampel (opsional)', value: S('periodeSampel', 'Periode Sampel', { type: 'date' }) },
      {
        label: 'Uraian Penyesuaian Jumlah Sampel',
        full: true,
        value: S('adjustJust', 'Uraian Penyesuaian Jumlah Sampel', { rows: 2 }),
      },
      {
        label: 'Uraian Kebutuhan Penambahan Sampel',
        full: true,
        value: S('uraianTambah', 'Uraian Kebutuhan Penambahan Sampel', { rows: 2 }),
      },
    ]
    const h = (e: string) => p || !['', '0', 'undefined', 'null'].includes(String(r[e] ?? '').trim())
    const v = d.filter((_, t) => [h('populasi'), h('popMulai') || h('popAkhir'), h('uraianPopulasi')][t])
    const y = m.filter((_, t) => [h('adjust'), h('periodeSampel'), h('adjustJust'), h('uraianTambah')][t])
    const T = (
      <FieldGrid
        fields={[
          ie.divisi,
          {
            label: 'Anggota Tim Audit',
            value: (
              <EditSelect
                edit={p}
                label="Anggota Tim Audit"
                value={x('ata')}
                options={testerOptions(t, r)}
                onChange={(e) => i.set('ata', e)}
                view={nm.user(r.ata)}
              />
            ),
          },
          ie.nama,
          ie.email,
          { label: 'Testing Procedure', full: true, value: S('testingProcedure', 'Testing Procedure', { rows: 2 }) },
        ]}
      />
    )
    const E = r.populasiRows ?? []
    const D = E.filter((e) => (r.samples ?? []).some((t) => t.ref === e.ref)).length
    const O = [0, 1, 2, 3, 4, 5].every((e) => !!r[`homog${e}`])
    const k = (r.nodin ?? []).length
    const A = coverageWarnings(f.frequency, (r.samples ?? []).map((e) => e.tanggal ?? '').filter(Boolean))
    const j: Part[] = [
      {
        id: 'kontrol',
        label: 'Kontrol yang diuji',
        icon: 'shield',
        summary: `${r.ctl} · ${frequencyLabel(f.frequency)}`,
        state: r.namaPelaksana && r.divisiPelaksana ? 'done' : 'open',
        content: <Section title="Kontrol yang diuji">{p ? ce(T) : le}</Section>,
      },
      {
        id: 'persiapan',
        label: 'Persiapan Pengujian',
        icon: 'send',
        summary: r.reviewDesain ? `Direviu · ${k} dari 2 nota dinas` : 'Belum direviu KTA',
        state: r.reviewDesain && k >= 2 ? 'done' : 'open',
        content: <Section title="Persiapan Pengujian"><PreparationPanel ctx={w} /></Section>,
      },
      {
        id: 'populasi',
        label: 'Populasi dan Sampel',
        icon: 'users',
        summary: `${r.populasi ?? '-'} populasi · ${r.teknikSampling
          ? String(r.teknikSampling).replace(/ \(.*\)$/, '')
          : 'teknik belum dipilih'}`,
        state: r.sumberPopulasi && r.teknikSampling && O ? 'done' : 'open',
        content: <Section title="Populasi dan Sampel"><PopulationKpis ctx={w} /><PopulationPanel ctx={w} population={v} adjust={y} /></Section>,
      },
      {
        id: 'unggah',
        label: 'Populasi diunggah',
        icon: 'upload',
        summary: E.length ? `${E.length} baris · ${D} terpilih` : 'Belum diunggah',
        state: E.length && D ? 'done' : 'open',
        content: <Section title="Populasi yang diunggah"><UploadedPopulation ctx={w} blocked={nodinBlock(r)} /></Section>,
      },
      {
        id: 'jumlah',
        label: 'Jumlah Sampel',
        icon: 'chart',
        summary: `${n.diambil} dari ${e.rencana} sampel diambil`,
        state: A.length ? 'warn' : n.diambil >= e.rencana ? 'done' : 'open',
        content: (
          <>
            <Section title="Jumlah Sampel (SOP Modul 4)"><SampleCountPanel ctx={w} /></Section>
            {re && <Section title="Alokasi Sampel ITGC"><AllocationPanel ctx={w} apps={M} /></Section>}
          </>
        ),
      },
    ]
    const ee = {
      id: 'ctl',
      label: 'Kontrol dan Populasi',
      sub: r.ctl,
      content: r.dcp
        ? <Section title="General Information">{p ? <FieldGrid fields={s} /> : u}</Section>
        : <PartsTabs label="Kontrol dan Populasi" parts={j} />,
    }
    const te = {
      id: 'rev',
      label: 'Reviu',
      sub: `${(r.catatanReviu ?? []).length} catatan`,
      content: <Section title="Status Reviu dan Catatan Reviu"><ReviewPanel ctx={w} /></Section>,
    }
    if (r.dcp)
      return [
        ee,
        {
          id: 'dcp',
          label: 'Kertas Kerja DCP',
          sub: r.hasil || 'Belum diuji',
          state: r.hasil === 'Efektif' ? 'done' : r.hasil === 'Tidak Efektif' ? 'warn' : undefined,
          content: (
            <Section title="Pengujian Disclosure Control and Procedure">
              <DcpPanel ctx={w} />
              <SubHeading>Kesimpulan</SubHeading>
              <StatusPill label={r.hasil ?? 'Belum Diuji'} />
              <FollowUpPanel ctx={w} apps={M} />
            </Section>
          ),
        },
        te,
      ]
    const oe = (r.lokasi ?? []).map((e) => e.divisi).filter((e, t, n) => n.indexOf(e) === t)
    const se = (e: string) => (r.samples ?? []).some((t) => t.scope === e && !oe.includes(t.lokasi ?? ''))
    const ue = (e: 'int' | 'ye') => {
      const t = (e === 'int' ? r.interim : r.ye) ?? { sampel: 0, bermasalah: 0 }
      const n = e === 'int' ? 'Interim' : 'Year-End'
      return (
        <>
          <FieldGrid
            fields={[
              { label: 'Teknik Pengujian', full: true, value: C('teknikPengujian', 'Teknik Pengujian', g.testTech) },
              { label: `Jumlah Sampel ${n} diuji`, value: String(t.sampel) },
              { label: 'Jumlah Sampel Bermasalah', value: String(t.bermasalah) },
            ]}
          />
          {oe.map((t) => (
            <div key={t} className="flex flex-col gap-2">
              <SubHeading>{n} · {t}</SubHeading>
              <SampleTable ctx={w} scope={e} lokasi={t} apps={M} />
            </div>
          ))}
          {(se(e) || !oe.length) && (
            <div className="flex flex-col gap-2">
              <SubHeading>{n} · tanpa lokasi</SubHeading>
              <SampleTable ctx={w} scope={e} lokasi="" apps={M} />
            </div>
          )}
          <SubHeading>Kesimpulan</SubHeading>
          <FieldGrid
            fields={[
              { label: `Kesimpulan Pengujian ${n}`, full: true, value: <StatusPill label={periodResult(r, e, f)} /> },
              {
                label: `Keterangan Kesimpulan Pengujian ${n}`,
                full: true,
                value: (
                  <EditText
                    edit={p}
                    rows={3}
                    label={`Keterangan Kesimpulan ${n}`}
                    value={x(`${e}_ket`, t.ket ?? '')}
                    onChange={(t) => i.set(`${e}_ket`, t)}
                  />
                ),
              },
            ]}
          />
        </>
      )
    }
    return [
      ee,
      {
        id: 'loc',
        label: 'Lokasi Sampel',
        sub: `${(r.lokasi ?? []).length} divisi/wilayah`,
        state: (r.lokasi ?? []).length ? 'done' : undefined,
        content: (
          <Section
            title="Divisi/Wilayah Pengambilan Sampel"
            actions={<>
              {p && (
                <>
                  <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={() => c('loc')}>
                    Register Divisi/Wilayah Pengambilan Sampel
                  </Button>
                  <Button size="sm" onPress={() => o('int')}>Generate Kertas Kerja Pengujian ToE</Button>
                </>
              )}
            </>}
          >
            <LinkList
              empty="No division or region yet."
              rows={(r.lokasi ?? []).map((e, t) => ({
                key: String(t),
                icon: 'globe',
                title: e.divisi,
                meta: [
                  e.pic ? `PIC ${e.pic}` : 'No PIC yet',
                  ne.includes(e.divisi) ? '' : 'Tidak terpetakan ke control owner',
                ],
                side: <b>{e.sampel} sampel</b>,
              }))}
            />
            <SubHeading>Hasil per lokasi (Interim dan Year-End)</SubHeading>
            <LocationResults ctx={w} />
          </Section>
        ),
      },
      {
        id: 'test',
        label: 'Pengujian ToE',
        sub: r.hasil || 'Belum diuji',
        state: r.hasil === 'Efektif' || r.hasil === 'Efektif, tidak ada populasi'
          ? 'done'
          : r.hasil === 'Tidak Efektif' ? 'warn' : undefined,
        content: (
          <>
            <Section title="Status Lini 1 / Lini 2"><LiniPanel ctx={w} mapaId={mapaId} /></Section>
            <Section
              title="Sub-Sheet Pengujian Efektivitas Operasi Pengendalian (TOE)"
              actions={p && (
                <>
                  <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={() => c('attr')}>
                    Add Atribut Kontrol
                  </Button>
                  <Button size="sm" variant="secondary" onPress={() => reuseTodSamples(t, r)}>Pakai sampel ToD</Button>
                </>
              )}
            >
              <TestOfOnePanel ctx={w} />
              <Tabs
                label="Periode pengujian"
                selectedKey={a}
                onSelectionChange={(e) => o(e as 'int' | 'ye')}
                items={[
                  { id: 'int', label: 'Interim', count: (r.samples ?? []).filter((e) => e.scope === 'int').length },
                  { id: 'ye', label: 'Year-End', count: (r.samples ?? []).filter((e) => e.scope === 'ye').length },
                ]}
              >
                <TabPanel id="int">{ue('int')}</TabPanel>
                <TabPanel id="ye">{ue('ye')}</TabPanel>
              </Tabs>
              <SubHeading>Kesimpulan ToE (Interim dan Year-End)</SubHeading>
              <FieldGrid
                fields={[
                  { label: 'Kesimpulan ToE', value: <StatusPill label={r.hasil ?? 'Belum Diuji'} /> },
                  {
                    label: 'Tidak ada populasi pada periode pengujian',
                    value: (
                      <>
                        {C('tanpaPopulasi', 'Tidak ada populasi', ['Ya', 'Tidak'], 'Tidak')}
                        {' '}
                        <Gap
                          ids="M4-27"
                          note="'Efektif, tidak ada populasi' is practice in the LHA, not an SOP value: BRI to confirm."
                        />
                      </>
                    ),
                  },
                ]}
              />
              <FollowUpPanel ctx={w} apps={M} />
            </Section>
          </>
        ),
      },
      te,
    ]
  }
  const pe = (
    <Section title="Matriks Defisiensi dari KKE ini">
      <LinkList
        empty="No Matriks Defisiensi yet."
        rows={v.map((e) => ({
          key: e.id,
          icon: 'nv-finding',
          id: e.nomor,
          title: e.name,
          href: `/icofr/kkpt/${e.id}`,
          tone: 'bad',
          meta: [e.kategori, e.remediasi],
          side: <StatusPill label={e.status} size="sm" />,
        }))}
      />
    </Section>
  )
  const me = {
    id: 'rev',
    label: 'Reviu',
    sub: `${(r.catatanReviu ?? []).length} catatan`,
    content: <Section title="Status Reviu dan Catatan Reviu"><ReviewPanel ctx={w} /></Section>,
  }
  return (
    <DetailPage
      kicker={`KKE ${r.kind} · ${u?.nomor ?? r.kkpa}`}
      title={`Kertas Kerja Elektronik ${h} ${r.id}`}
      statuses={[
        r.status,
        r.hasil ?? 'Belum Diuji',
        ...(!['Approved', 'Canceled'].includes(r.status) && isBlocked(kesiapan(t, mapaId, r.ctl)) ? [kesiapan(t, mapaId, r.ctl).status] : []),
      ]}
      meta={<MutedText>{f.name}</MutedText>}
      actions={<>
        <Button variant="secondary" icon={<Icon name="upload" size={18} />} onPress={simulated}>
          Upload File Dokumen Pendukung {h}
        </Button>
        {!['Approved', 'Canceled'].includes(r.status) && (
          <Button variant="danger" onPress={() => y() && c('cancel')}>Cancel {h}</Button>
        )}
        {r.hasil === 'Tidak Efektif' && r.status !== 'Canceled' && (
          <Button variant="secondary" icon={<Icon name="flag" size={18} />} onPress={() => y() && c('kkpt')}>
            Create Matriks Defisiensi
          </Button>
        )}
        {canGenerateToe(r) && (
          <Button
            variant="secondary"
            onPress={() => {
              if (!y()) return
              let e = ''
              store.update((t) => {
                e = generateToeFrom(t, r.id)!
              })
              toast({ tone: 'ok', message: `ToE KKE ${e} created.` })
              navigate(`/icofr/kke/${e}`)
            }}
          >
            Generate WP ToE
          </Button>
        )}
        {p && <SaveDraftButton dirty={i.dirty} onSave={T} />}
      </>}
    >
      <SteppedPage
        key={r.id}
        label="KKE steps"
        lock={p ? undefined : lockNote(t, 'kke', r, `KKE ${r.kind}`)}
        approval={<WorkflowPanel coll="kke" rec={r} title={r.kind} checks={ue} />}
        steps={[
          ...(m ? [...de(), me] : fe()),
          { id: 'kkpt', label: 'Temuan', sub: `${v.length} Matriks Defisiensi`, state: v.length ? 'done' : undefined, content: pe },
        ]}
      />
      {s === 'attr' && <AddAttributeDialog kke={r} onClose={() => c(null)} />}
      {s === 'loc' && <RegisterLocationDialog d={t} kke={r} options={ne} plan={samplePlan(t, r).rencana} onClose={() => c(null)} />}
      {s === 'cancel' && <CancelDialog kke={r} onClose={() => c(null)} />}
      {s === 'kkpt' && <CreateKkptDialog d={t} kke={r} onClose={() => c(null)} onDone={(e) => navigate(`/icofr/kkpt/${e}`)} />}
    </DetailPage>
  )
}

