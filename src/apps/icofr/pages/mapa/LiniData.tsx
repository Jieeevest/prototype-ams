import { useState } from 'react'
import { Pager } from '../../../../components/list/parts'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { Icon } from '../../../../components/ui/Icon'
import { Select } from '../../../../components/ui/Select'
import { DataTable, RowMenu } from '../../../../components/ui/DataTable'
import { DateField } from '../../../../components/ui/DateRangeField'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { FormGrid, FormSection } from '../../../../components/ui/FormSection'
import { Callout, Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Meta } from '../../../../components/ui/Tag'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { nowStamp } from '../../../../lib/format'
import { currentRole, currentUser } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { LiniData, Mapa } from '../../data/types'
import { controlOf, isTester, syncWorkingPapers, TESTER_ONLY, workingPaperOf } from '../../kke'
import { GAPS, GAP_FASE, HASIL, KESIAPAN_STATUSES, KLASIFIKASI, YES_NO, blankLini, kesiapan, liniDataOf, nextLiniId, retestProposals } from '../../kesiapan'
import { inScopeOf, seleksiOf } from '../../seleksi'
import { UploadDialog } from '../au/UploadDialog'
import { KesiapanBadge } from '../../KesiapanBadge'
import { names } from '../../lookups'
import { ChoiceSelect, StepDialog, reject } from './common'
import { SortHead, sortRows, toggleSort, type SortState } from './Controls'

const done = (ya: string, hasil: string) => (ya === 'Ya' ? `Ya, ${hasil || '-'}` : ya || '-')

function LiniDialog({ m, ctl, onClose }: { m: Mapa; ctl: string; onClose: () => void }) {
  const d = useData()
  const [form, setForm] = useState<LiniData>(() => ({ ...(liniDataOf(d, m.id, ctl) ?? blankLini(m.id, ctl)) }))
  const set = (key: keyof LiniData) => (value: string) => setForm({ ...form, [key]: value })
  const hasGap = form.gap !== 'Tidak ada'
  const save = () => {
    if (!form.key) return reject('Key control is required.')
    if (form.key === 'Ya' && !form.klasifikasi) return reject('Klasifikasi is required for a key control.')
    if (hasGap && (!form.gapFase || !form.remediasi)) return reject('A gap needs the phase it was found in and its remediation status.')
    store.update((x) => {
      const clean = hasGap ? form : { ...form, gapFase: '', kodeGap: '', remediasi: '', tooRemediasi: '', tooRemediasiHasil: '' }
      let rec = liniDataOf(x, m.id, ctl)
      if (rec) Object.assign(rec, clean)
      else {
        rec = { ...clean, id: nextLiniId(x) }
        x.liniData.push(rec)
      }
      rec.inputBy = currentUser(x).id
      rec.inputAt = nowStamp()
      rec.verifiedBy = ''
      rec.verifiedAt = ''
      const mapa = x.mapa.find((r) => r.id === m.id)
      if (mapa) pushHistory(x, mapa, `Data Lini 1 & 2 ${ctl}`, `${rec.klasifikasi || '-'}, key ${rec.key}`)
    })
    toast({ tone: 'ok', message: `Data Lini 1 & 2 ${ctl} saved. The KTA verifies it next.` })
  }
  return (
    <StepDialog title={`Data Lini 1 & 2: ${ctl}`} wide onClose={onClose} action="Simpan" onAction={save}>
      <div className="@container/section flex flex-col min-w-0">
        <FormSection title="Klasifikasi kontrol">
          <FormGrid>
            <ChoiceSelect label="Key control" value={form.key} onChange={set('key')} options={YES_NO} isRequired />
            <ChoiceSelect label="Klasifikasi" value={form.klasifikasi} onChange={set('klasifikasi')} options={KLASIFIKASI} description="Wajib untuk key control." />
            <ChoiceSelect label="Siklus baru" value={form.siklusBaru} onChange={set('siklusBaru')} options={YES_NO} />
          </FormGrid>
        </FormSection>
        <FormSection title="Lini 1 (CSA)">
          <FormGrid>
            <ChoiceSelect label="CSA dilakukan" value={form.csa} onChange={set('csa')} options={YES_NO} />
            <ChoiceSelect label="Hasil CSA" value={form.csaHasil} onChange={set('csaHasil')} options={HASIL} />
          </FormGrid>
        </FormSection>
        <FormSection title="Lini 1 (TOO)" description="Test of operating effectiveness.">
          <FormGrid>
            <ChoiceSelect label="TOO dilakukan" value={form.too} onChange={set('too')} options={YES_NO} />
            <ChoiceSelect label="Hasil TOO" value={form.tooHasil} onChange={set('tooHasil')} options={HASIL} />
            <DateField label="Tanggal TOO" size="md" value={form.tooTanggal} onChange={set('tooTanggal')} />
          </FormGrid>
        </FormSection>
        <FormSection title="Lini 2 (TOD)" description="Test of design oleh Lini 2.">
          <FormGrid>
            <ChoiceSelect label="TOD dilakukan" value={form.tod} onChange={set('tod')} options={YES_NO} />
            <ChoiceSelect label="Hasil TOD" value={form.todHasil} onChange={set('todHasil')} options={HASIL} />
          </FormGrid>
        </FormSection>
        <FormSection title="Gap dan remediasi">
          <FormGrid>
            <ChoiceSelect label="Gap" value={form.gap} onChange={set('gap')} options={GAPS} />
            <ChoiceSelect label="Fase ditemukan" value={form.gapFase} onChange={set('gapFase')} options={GAP_FASE} />
            <TextField label="Kode gap" size="md" value={form.kodeGap} onChange={set('kodeGap')} />
            <ChoiceSelect label="Status remediasi" value={form.remediasi} onChange={set('remediasi')} options={d.lov.lini2Status} />
            <ChoiceSelect label="TOO remediasi dilakukan" value={form.tooRemediasi} onChange={set('tooRemediasi')} options={YES_NO} />
            <ChoiceSelect label="Hasil TOO remediasi" value={form.tooRemediasiHasil} onChange={set('tooRemediasiHasil')} options={HASIL} />
            <DateField label="Tanggal efektif kontrol/remediasi" size="md" value={form.tanggalEfektif} onChange={set('tanggalEfektif')} />
          </FormGrid>
        </FormSection>
        <FormSection title="Dokumen sumber" description="Dasar data yang dicatat.">
          <TextField label="Dokumen sumber" size="md" value={form.dokumen} onChange={set('dokumen')} />
        </FormSection>
      </div>
    </StepDialog>
  )
}

export function RetestProposals({ mapaId }: { mapaId: string }) {
  const d = useData()
  const proposals = retestProposals(d, mapaId)
  if (!proposals.length) return null
  const accept = (l: LiniData) => {
    if (currentRole(d) !== 'KTA') return reject('Only the KTA accepts a remediation retest. Switch role in the top bar.')
    store.update((x) => {
      const rec = liniDataOf(x, l.mapa, l.ctl)
      const mapa = x.mapa.find((r) => r.id === l.mapa)
      if (!rec) return
      rec.klasifikasi = 'Remediasi'
      rec.verifiedBy = currentUser(x).id
      rec.verifiedAt = nowStamp()
      if (mapa) pushHistory(x, mapa, `Retest remediasi ${l.ctl}`, 'Usulan retest remediasi diterima KTA; klasifikasi Remediasi.')
      x.kkpa.filter((k) => k.mapa === l.mapa).forEach((k) => syncWorkingPapers(x, k))
    })
    toast({ tone: 'ok', message: `${l.ctl} is now classified Remediasi. Its readiness follows the remediation TOO.` })
  }
  return (
    <Section title="Usulan retest remediasi">
      <MutedText>
        Temuan terbawa dari Interim yang remediasinya sudah Completed. KTA menerima usulan untuk menetapkan klasifikasi Remediasi pada kontrol.
      </MutedText>
      <DataTable
        label="Usulan retest remediasi"
        rows={proposals}
        rowKey={(l) => l.id}
        columns={[
          { id: 'ctl', header: 'Kontrol', isRowHeader: true, nowrap: true, cell: (l) => l.ctl },
          { id: 'gap', header: 'Gap', cell: (l) => `${l.gap}${l.kodeGap ? ` (${l.kodeGap})` : ''}` },
          { id: 'rem', header: 'Remediasi', cell: (l) => l.remediasi },
          { id: 'too', header: 'TOO remediasi', cell: (l) => done(l.tooRemediasi, l.tooRemediasiHasil) },
          { id: 'eff', header: 'Tanggal efektif', nowrap: true, cell: (l) => l.tanggalEfektif || '-' },
          {
            id: 'act',
            header: 'Aksi',
            nowrap: true,
            cell: (l) => (
              <Button size="sm" variant="secondary" onPress={() => accept(l)}>
                Terima retest
              </Button>
            ),
          },
        ]}
      />
    </Section>
  )
}

const ALL = 'all'

const verifyState = (l?: LiniData) => (!l ? 'Belum diinput' : l.verifiedBy ? 'Terverifikasi' : 'Menunggu KTA')

export function MapaLiniSection({ m }: { m: Mapa }) {
  const d = useData()
  const kkpa = d.kkpa.find((k) => k.mapa === m.id)
  const n = names(d)
  const role = currentRole(d)
  const [editing, setEditing] = useState<string | null>(null)
  const [uploading, setUploading] = useState<'lini1' | 'lini2' | null>(null)
  const [q, setQ] = useState('')
  const [kls, setKls] = useState(ALL)
  const [ver, setVer] = useState(ALL)
  const [ready, setReady] = useState(ALL)
  const [sort, setSort] = useState<SortState>()
  const [picked, setPicked] = useState<string[]>([])
  const sel = seleksiOf(d, m.id)
  const tested = new Set(sel?.approved ?? [])
  const inScope = new Set(inScopeOf(m))
  const rows = m.controls.map((c) => ({ c, l: liniDataOf(d, m.id, c.ctl), info: kesiapan(d, m.id, c.ctl), name: controlOf(d, c.ctl)?.name ?? '' }))
  const found = rows.filter(
    (r) =>
      (!q.trim() || `${r.c.ctl} ${r.name}`.toLowerCase().includes(q.trim().toLowerCase())) &&
      (kls === ALL || (r.l?.klasifikasi || '-') === kls) &&
      (ver === ALL || verifyState(r.l) === ver) &&
      (ready === ALL || r.info.status === ready),
  )
  const sortValue = (r: (typeof rows)[number], key: string) =>
    key === 'ctl' ? r.c.ctl : key === 'kls' ? r.l?.klasifikasi || '-' : key === 'ready' ? r.info.status : verifyState(r.l)
  const filtered = sortRows(found, sort, sortValue)
  const onSort = (id: string) => setSort(toggleSort(sort, id))
  const verifyMany = (ctls: string[]) => {
    if (role !== 'KTA') return reject('Only the KTA verifies Lini 1 & 2 data. Switch role in the top bar.')
    const todo = ctls.filter((c) => {
      const l = liniDataOf(d, m.id, c)
      return l && !l.verifiedBy
    })
    if (!todo.length) return reject('No unverified row in the selection.')
    store.update((x) => {
      todo.forEach((ctl) => {
        const rec = liniDataOf(x, m.id, ctl)
        if (!rec) return
        rec.verifiedBy = currentUser(x).id
        rec.verifiedAt = nowStamp()
      })
      const mapa = x.mapa.find((r) => r.id === m.id)
      if (mapa) pushHistory(x, mapa, 'Verifikasi Data Lini 1 & 2', todo.length > 5 ? `${todo.length} kontrol` : todo.join(', '))
      x.kkpa.filter((k) => k.mapa === m.id).forEach((k) => syncWorkingPapers(x, k))
    })
    setPicked([])
    toast({ tone: 'ok', message: `Data Lini 1 & 2 verified for ${todo.length} control${todo.length > 1 ? 's' : ''}.` })
  }
  const upload = (jenis: 'lini1' | 'lini2') => {
    let created = 0
    let updated = 0
    store.update((x) => {
      const file = jenis === 'lini1' ? `CSA_Lini1_${m.id}.xlsx` : `Hasil_Lini2_${m.id}.xlsx`
      for (const ctl of inScopeOf(m)) {
        let rec = liniDataOf(x, m.id, ctl)
        if (!rec) {
          rec = { ...blankLini(m.id, ctl), id: nextLiniId(x), key: controlOf(x, ctl)?.key ?? 'Ya', klasifikasi: 'Tidak Berubah', siklusBaru: 'Tidak' }
          x.liniData.push(rec)
          created++
        } else if (jenis === 'lini1' ? rec.csa === 'Ya' : rec.tod === 'Ya') continue
        else updated++
        if (jenis === 'lini1') Object.assign(rec, { csa: 'Ya', csaHasil: 'Efektif' })
        else Object.assign(rec, { tod: 'Ya', todHasil: 'Efektif', tanggalEfektif: rec.tanggalEfektif || nowStamp().slice(0, 10) })
        Object.assign(rec, { dokumen: file, inputBy: currentUser(x).id, inputAt: nowStamp(), verifiedBy: '', verifiedAt: '' })
      }
      x.liniUploads.push({
        id: `UPL-${String(x.liniUploads.length + 1).padStart(3, '0')}`,
        mapa: m.id,
        jenis: jenis === 'lini1' ? 'CSA Lini 1' : 'Hasil Lini 2',
        file,
        by: currentUser(x).id,
        at: nowStamp(),
        rows: inScopeOf(m).length,
        ok: created + updated,
        gagal: 0,
      })
    })
    toast({
      tone: 'ok',
      message: created + updated ? `${created} rows created, ${updated} updated. The KTA verifies them next.` : 'Every row in the file matches the recorded data.',
    })
  }
  const edit = (ctl: string) => (isTester(d) ? setEditing(ctl) : reject(TESTER_ONLY))
  const allPicked = filtered.length > 0 && filtered.every((r) => picked.includes(r.c.ctl))
  const uploads = d.liniUploads.filter((u) => u.mapa === m.id).slice().reverse()
  return (
    <>
      <Section
        title={`Data Lini 1 & 2 (${m.controls.length} kontrol)`}
        actions={
          <>
            <Button size="sm" variant="secondary" icon={<Icon name="upload" size={16} />} onPress={() => (isTester(d) ? setUploading('lini1') : reject(TESTER_ONLY))}>
              Upload CSA Lini 1
            </Button>
            <Button size="sm" variant="secondary" icon={<Icon name="upload" size={16} />} onPress={() => (isTester(d) ? setUploading('lini2') : reject(TESTER_ONLY))}>
              Upload Hasil Lini 2
            </Button>
          </>
        }
      >
        <MutedText>
          Lini 1 and Lini 2 work outside the system. The ATA uploads their results (or edits one control), the KTA verifies.
        </MutedText>
        {!!m.carriedFindings?.length && <Callout tone="warn">Temuan terbuka terbawa dari project Interim: {m.carriedFindings.join(', ')}.</Callout>}
        <div role="search" aria-label="Filter Data Lini 1 & 2" className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 items-end">
          <TextField label="Search" size="md" placeholder="Kode atau nama kontrol" value={q} onChange={setQ} />
          <Select label="Klasifikasi" size="md" items={[{ id: ALL, label: 'All' }, ...[...KLASIFIKASI, '-'].map((k) => ({ id: k, label: k === '-' ? 'Belum diisi' : k }))]} value={kls} onChange={(v) => setKls(String(v ?? ALL))} />
          <Select label="Verifikasi KTA" size="md" items={[{ id: ALL, label: 'All' }, ...['Menunggu KTA', 'Terverifikasi', 'Belum diinput'].map((k) => ({ id: k, label: k }))]} value={ver} onChange={(v) => setVer(String(v ?? ALL))} />
          <Select label="Kesiapan uji" size="md" items={[{ id: ALL, label: 'All' }, ...KESIAPAN_STATUSES.map((k) => ({ id: k, label: k }))]} value={ready} onChange={(v) => setReady(String(v ?? ALL))} />
        </div>
        <div className="flex flex-wrap items-center gap-3 font-sans text-12 leading-[18px] text-gray-700">
          <Checkbox
            isSelected={allPicked}
            isIndeterminate={!allPicked && picked.length > 0}
            onChange={(on) => setPicked(on ? filtered.map((r) => r.c.ctl) : [])}
          >
            Select all {filtered.length} filtered
          </Checkbox>
          <span aria-live="polite">{picked.length} selected, {filtered.length} of {rows.length} shown by filter</span>
          {picked.length > 0 && (
            <Button size="sm" onPress={() => verifyMany(picked)}>
              Verify selected
            </Button>
          )}
        </div>
        <Pager rows={filtered} noun={['control', 'controls']} initialSize={50} resetKey={q}>
          {(page, footer) => (
            <>
        <DataTable
          label="Data Lini 1 dan Lini 2"
          rows={page}
          rowKey={(r) => r.c.ctl}
          empty="No control matches the filters."
          columns={[
            {
              id: 'pick',
              header: <span className="sr-only">Pilih</span>,
              cell: (r) => (
                <Checkbox
                  aria-label={`Pilih ${r.c.ctl}`}
                  isSelected={picked.includes(r.c.ctl)}
                  onChange={(on) => setPicked((x) => (on ? [...x, r.c.ctl] : x.filter((c) => c !== r.c.ctl)))}
                />
              ),
            },
            {
              id: 'ctl',
              header: <SortHead label="Kontrol" id="ctl" sort={sort} onSort={onSort} />,
              isRowHeader: true,
              cell: (r) => (
                <span className="flex flex-col min-w-0">
                  <b className="font-semibold whitespace-nowrap">{r.c.ctl}</b>
                  <MutedText>{r.name}</MutedText>
                </span>
              ),
            },
            { id: 'kls', header: <SortHead label="Klasifikasi" id="kls" sort={sort} onSort={onSort} />, cell: (r) => r.l?.klasifikasi || '-' },
            { id: 'key', header: 'Key', cell: (r) => r.l?.key || '-' },
            { id: 'csa', header: 'CSA', cell: (r) => done(r.l?.csa ?? '', r.l?.csaHasil ?? '') },
            { id: 'too', header: 'TOO', cell: (r) => done(r.l?.too ?? '', r.l?.tooHasil ?? '') },
            { id: 'tod', header: 'TOD Lini 2', cell: (r) => done(r.l?.tod ?? '', r.l?.todHasil ?? '') },
            { id: 'gap', header: 'Gap', cell: (r) => (r.l?.gap && r.l.gap !== 'Tidak ada' ? `${r.l.gap}, ${r.l.remediasi || '-'}` : '-') },
            { id: 'ready', header: <SortHead label="Kesiapan uji" id="ready" sort={sort} onSort={onSort} />, nowrap: true, cell: (r) => <KesiapanBadge info={r.info} ctl={r.c.ctl} /> },
            {
              id: 'l3',
              header: 'Uji Lini 3',
              nowrap: true,
              cell: (r) =>
                !inScope.has(r.c.ctl) ? <MutedText>Out Scope</MutedText>
                : !sel?.approved.length ? <MutedText>Belum dipilih</MutedText>
                : tested.has(r.c.ctl) ? <StatusPill label="Diuji Lini 3" tone="blue" size="sm" />
                : <StatusPill label="Mengandalkan Lini 2" tone="grey" size="sm" />,
            },
            {
              id: 'wp',
              header: 'Working paper',
              nowrap: true,
              cell: (r) => {
                const wp = kkpa?.controls.includes(r.c.ctl) ? workingPaperOf(d, kkpa, r.c.ctl) : undefined
                const kke = wp?.toe ?? wp?.tod
                return wp && kke ? <DocLink href={`/icofr/kke/${kke.id}`}>{wp.no}</DocLink> : <MutedText>-</MutedText>
              },
            },
            {
              id: 'ver',
              header: <SortHead label="Verifikasi" id="ver" sort={sort} onSort={onSort} />,
              cell: (r) =>
                !r.l ? <StatusPill label="Belum diinput" tone="grey" size="sm" />
                : r.l.verifiedBy ? <span title={r.l.verifiedAt}><Meta icon="check" tone="ok">{n.user(r.l.verifiedBy)}</Meta></span>
                : <StatusPill label="Menunggu KTA" tone="amber" size="sm" />,
            },
            {
              id: 'act',
              header: 'Aksi',
              nowrap: true,
              cell: (r) => (
                <RowMenu
                  actions={[
                    { id: 'edit', label: r.l ? 'Ubah' : 'Input', onAction: () => edit(r.c.ctl) },
                    ...(r.l && !r.l.verifiedBy ? [{ id: 'verify', label: 'Verifikasi', onAction: () => verifyMany([r.c.ctl]) }] : []),
                  ]}
                />
              ),
            },
          ]}
        />
        {filtered.length > 10 && <div className="flex items-center flex-wrap gap-3 pt-3 border-t border-line text-14 text-gray-700">{footer}</div>}
            </>
          )}
        </Pager>
      </Section>
      <Section title={`Riwayat upload (${uploads.length})`}>
        <DataTable
          label="Riwayat upload Data Lini 1 & 2"
          rows={uploads}
          rowKey={(u) => u.id}
          empty="No upload yet."
          columns={[
            { id: 'at', header: 'Waktu', nowrap: true, cell: (u) => u.at },
            { id: 'jenis', header: 'Jenis', cell: (u) => u.jenis },
            { id: 'file', header: 'File', isRowHeader: true, cell: (u) => u.file },
            { id: 'by', header: 'Oleh', cell: (u) => n.user(u.by) },
            { id: 'rows', header: 'Baris', align: 'end', cell: (u) => `${u.ok} lolos${u.gagal ? `, ${u.gagal} gagal` : ''} dari ${u.rows}` },
          ]}
        />
      </Section>
      <RetestProposals mapaId={m.id} />
      {editing && <LiniDialog m={m} ctl={editing} onClose={() => setEditing(null)} />}
      {uploading && (
        <UploadDialog
          kind={uploading}
          onClose={() => setUploading(null)}
          onUpload={() => upload(uploading)}
          preview={() => (
            <p className="m-0 text-14 leading-[20px] text-ink">
              {inScopeOf(m).length} kontrol In Scope di {m.nomor}. Baris yang berubah kembali berstatus Menunggu KTA.
            </p>
          )}
        />
      )}
    </>
  )
}
