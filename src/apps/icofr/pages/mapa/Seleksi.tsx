import { useState } from 'react'
import { Pager } from '../../../../components/list/parts'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { DataTable } from '../../../../components/ui/DataTable'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { Callout, KpiStrip, Section } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Tag } from '../../../../components/ui/Tag'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { canSubmit, pushHistory, type WfRecord } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { Mapa, Seleksi } from '../../data/types'
import { workingPaperOf } from '../../kke'
import { ACAK_OPTIONS, ROTASI_OPTIONS, createSelection, inScopeOf, needsSelection, selectionChecks, selectionRows, seleksiOf, type SeleksiRow } from '../../seleksi'
import { reject } from './common'
import { SortHead, sortRows, toggleSort, type SortState } from './Controls'

const ALL = 'all'

const usulanOf = (r: SeleksiRow) => (r.locked ? 'Sudah ada WP' : r.wajib ? 'Wajib' : r.acak ? 'Sampel' : 'Tidak diusulkan')

const USULAN = ['Wajib', 'Sampel', 'Tidak diusulkan', 'Sudah ada WP']

function updateSel(id: string, fn: (rec: Seleksi) => void) {
  store.update((x) => {
    const rec = x.seleksi.find((s) => s.id === id)
    if (rec) fn(rec)
  })
}

export function MapaSeleksiSection({ m }: { m: Mapa }) {
  const d = useData()
  const sel = seleksiOf(d, m.id)
  const [q, setQ] = useState('')
  const [usulan, setUsulan] = useState(ALL)
  const [keputusan, setKeputusan] = useState(ALL)
  const [sort, setSort] = useState<SortState>()
  const [picked, setPicked] = useState<string[]>([])
  const [alasan, setAlasan] = useState('')
  if (!needsSelection(m))
    return <Callout>DCP project: every In Scope control is tested by Lini 3, no selection needed.</Callout>
  if (!sel) {
    const create = () => {
      if (!canSubmit(d, 'seleksi', { status: 'New' })) return reject('Only the KTA proposes the selection. Switch role in the top bar.')
      store.update((x) => {
        const mapa = x.mapa.find((r) => r.id === m.id)
        if (mapa) createSelection(x, mapa)
      })
    }
    return (
      <Section title="Pemilihan Uji Lini 3">
        <MutedText>
          {inScopeOf(m).length} In Scope controls. The system proposes which ones Lini 3 retests; the rest rely on the Lini 2 result. The KTA adjusts the proposal and the MA approves it.
        </MutedText>
        <span>
          <Button size="sm" onPress={create}>
            Create selection proposal
          </Button>
        </span>
      </Section>
    )
  }
  const editable = canSubmit(d, 'seleksi', sel)
  const approvedState = sel.status === 'Approved'
  const approvedSet = new Set(sel.approved)
  const rows = selectionRows(d, m, sel)
  const decided = (r: SeleksiRow) => (approvedState ? approvedSet.has(r.ctl) || r.locked : r.uji)
  const kkpa = d.kkpa.find((k) => k.mapa === m.id)
  const found = rows.filter(
    (r) =>
      (!q.trim() || `${r.ctl} ${r.name}`.toLowerCase().includes(q.trim().toLowerCase())) &&
      (usulan === ALL || usulanOf(r) === usulan) &&
      (keputusan === ALL ||
        (keputusan === 'Diuji' && decided(r)) ||
        (keputusan === 'Lini 2' && !decided(r)) ||
        (keputusan === 'Override' && !!r.override)),
  )
  const sortValue = (r: SeleksiRow, key: string) =>
    key === 'ctl' ? r.ctl : key === 'usulan' ? usulanOf(r) : decided(r) ? 'Diuji Lini 3' : 'Mengandalkan Lini 2'
  const filtered = sortRows(found, sort, sortValue)
  const onSort = (id: string) => setSort(toggleSort(sort, id))
  const chosen = rows.filter(decided).length
  const setParam = (key: 'acakPct' | 'rotasiTahun', v: number) => {
    if (!editable) return reject('The selection can be changed by the KTA while it is New or Rejected.')
    updateSel(sel.id, (rec) => {
      rec[key] = v
    })
  }
  const decide = (uji: 'Ya' | 'Tidak' | 'reset') => {
    if (!editable) return reject('The selection can be changed by the KTA while it is New or Rejected.')
    if (uji !== 'reset' && !alasan.trim()) return reject('Fill the justification for changing the system proposal.')
    const blocked = uji === 'Tidak' ? rows.filter((r) => picked.includes(r.ctl) && r.locked).map((r) => r.ctl) : []
    const targets = rows.filter((r) => picked.includes(r.ctl) && !blocked.includes(r.ctl))
    updateSel(sel.id, (rec) => {
      const pilih = { ...(rec.pilih ?? {}) }
      targets.forEach((r) => {
        const proposed = r.wajib || r.acak ? 'Ya' : 'Tidak'
        if (uji === 'reset' || uji === proposed) delete pilih[r.ctl]
        else pilih[r.ctl] = { uji, alasan: alasan.trim() }
      })
      rec.pilih = pilih
    })
    if (blocked.length) toast({ tone: 'info', message: `${blocked.join(', ')} already has a working paper and stays tested.` })
    toast({ tone: 'ok', message: `${targets.length} control${targets.length > 1 ? 's' : ''} updated.` })
    setPicked([])
    setAlasan('')
  }
  const applyProposal = () => {
    if (!editable) return reject('The selection can be changed by the KTA while it is New or Rejected.')
    updateSel(sel.id, (rec) => {
      rec.pilih = {}
    })
    store.update((x) => {
      const rec = x.seleksi.find((s) => s.id === sel.id)
      if (rec) pushHistory(x, rec, 'Terapkan usulan sistem', `${rows.filter((r) => r.wajib || r.acak).length} kontrol diusulkan`)
    })
  }
  const revise = () =>
    store.update((x) => {
      const rec = x.seleksi.find((s) => s.id === sel.id)
      if (!rec) return
      rec.status = 'New'
      rec.step = -1
      pushHistory(x, rec, 'Revisi pemilihan', 'Dibuka kembali; kontrol yang sudah punya working paper tetap diuji.')
    })
  const allPicked = filtered.length > 0 && filtered.every((r) => picked.includes(r.ctl))
  const filter = (set: (v: string) => void) => (v: unknown) => set(String(v ?? ALL))
  return (
    <div className="flex flex-col gap-6">
      <KpiStrip
        label="Pemilihan kontrol uji Lini 3"
        items={[
          { label: 'In scope', value: rows.length },
          { label: 'Wajib diuji', value: rows.filter((r) => r.wajib).length, tone: 'red' },
          { label: 'Sampel acak/rotasi', value: rows.filter((r) => r.acak).length, tone: 'amber' },
          { label: approvedState ? 'Diuji Lini 3 (approved)' : 'Dipilih diuji', value: chosen, tone: 'brand', foot: `${rows.filter((r) => r.override).length} diubah KTA` },
          { label: 'Mengandalkan Lini 2', value: rows.length - chosen, tone: 'green' },
        ]}
      />
      <Section
        title={`Pemilihan Uji Lini 3 (${sel.nomor})`}
        actions={
          <>
            <Gap ids={['SEL-1']} note="Mandatory criteria, sample size and rotation are an assumption; BRI to confirm them." />
            {editable && (
              <Button size="sm" variant="secondary" onPress={applyProposal}>
                Apply system proposal
              </Button>
            )}
            {approvedState && canSubmit(d, 'seleksi', { status: 'New' }) && (
              <Button size="sm" variant="secondary" onPress={revise}>
                Revise selection
              </Button>
            )}
          </>
        }
      >
        <MutedText>
          Mandatory: high-risk key controls, new or changed controls, open gaps or remediation, fraud risk, ineffective Lini 1/2 results and controls without Lini data. Of the other key controls, a sample is added, controls due for rotation first. The rest rely on the Lini 2 result; if that result is Tidak Efektif the control still goes to Kuantifikasi. Working papers open only for the approved selection.
        </MutedText>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3 items-end">
          <Select
            label="Sampel acak dari key control lain"
            size="md"
            items={ACAK_OPTIONS.map((v) => ({ id: String(v), label: `${v}%` }))}
            value={String(sel.acakPct)}
            onChange={(v) => setParam('acakPct', Number(v))}
            isDisabled={!editable}
          />
          <Select
            label="Rotasi: diuji ulang setelah"
            size="md"
            items={ROTASI_OPTIONS.map((v) => ({ id: String(v), label: `${v} tahun` }))}
            value={String(sel.rotasiTahun)}
            onChange={(v) => setParam('rotasiTahun', Number(v))}
            isDisabled={!editable}
          />
        </div>
        <div role="search" aria-label="Filter pemilihan kontrol" className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 items-end">
          <TextField label="Search" size="md" placeholder="Kode atau nama kontrol" value={q} onChange={filter(setQ)} />
          <Select label="Usulan sistem" size="md" items={[{ id: ALL, label: 'All' }, ...USULAN.map((k) => ({ id: k, label: k }))]} value={usulan} onChange={filter(setUsulan)} />
          <Select
            label="Keputusan"
            size="md"
            items={[{ id: ALL, label: 'All' }, { id: 'Diuji', label: 'Diuji Lini 3' }, { id: 'Lini 2', label: 'Mengandalkan Lini 2' }, { id: 'Override', label: 'Diubah KTA' }]}
            value={keputusan}
            onChange={filter(setKeputusan)}
          />
        </div>
        {editable && (
          <div className="flex flex-wrap items-end gap-3">
            <Checkbox isSelected={allPicked} isIndeterminate={!allPicked && picked.length > 0} onChange={(on) => setPicked(on ? filtered.map((r) => r.ctl) : [])}>
              Select all {filtered.length} filtered
            </Checkbox>
            <span aria-live="polite" className="font-sans text-12 leading-[18px] text-gray-700">
              {picked.length} selected
            </span>
            {picked.length > 0 && (
              <>
                <div className="min-w-[280px] flex-1">
                  <TextField label="Justifikasi perubahan" size="md" placeholder="Wajib diisi bila berbeda dari usulan sistem" value={alasan} onChange={setAlasan} />
                </div>
                <Button size="sm" onPress={() => decide('Ya')}>
                  Test by Lini 3
                </Button>
                <Button size="sm" variant="secondary" onPress={() => decide('Tidak')}>
                  Rely on Lini 2
                </Button>
                <Button size="sm" variant="secondary" onPress={() => decide('reset')}>
                  Reset to proposal
                </Button>
              </>
            )}
          </div>
        )}
        <Pager rows={filtered} noun={['control', 'controls']} initialSize={50} resetKey={q}>
          {(page, footer) => (
            <>
        <DataTable
          label="Kontrol In Scope dan keputusan uji Lini 3"
          rows={page}
          rowKey={(r) => r.ctl}
          empty="No control matches the filters."
          columns={[
            ...(editable
              ? [
                  {
                    id: 'pick',
                    header: <span className="sr-only">Pilih</span>,
                    cell: (r: SeleksiRow) => (
                      <Checkbox
                        aria-label={`Pilih ${r.ctl}`}
                        isSelected={picked.includes(r.ctl)}
                        onChange={(on) => setPicked((x) => (on ? [...x, r.ctl] : x.filter((c) => c !== r.ctl)))}
                      />
                    ),
                  },
                ]
              : []),
            {
              id: 'ctl',
              header: <SortHead label="Kontrol" id="ctl" sort={sort} onSort={onSort} />,
              isRowHeader: true,
              cell: (r: SeleksiRow) => (
                <span className="flex flex-col min-w-0">
                  <b className="font-semibold whitespace-nowrap">{r.ctl}</b>
                  <MutedText>{r.name}</MutedText>
                </span>
              ),
            },
            { id: 'l2', header: 'Hasil Lini 2', cell: (r: SeleksiRow) => r.lini2 },
            { id: 'last', header: 'Terakhir diuji Lini 3', nowrap: true, cell: (r: SeleksiRow) => r.terakhir || '-' },
            { id: 'usulan', header: <SortHead label="Usulan sistem" id="usulan" sort={sort} onSort={onSort} />, nowrap: true, cell: (r: SeleksiRow) => <Tag label={usulanOf(r)} tone={r.wajib ? 'red' : r.acak ? 'amber' : 'grey'} size="sm" /> },
            { id: 'alasan', header: 'Alasan', cell: (r: SeleksiRow) => r.alasan.join('; ') },
            {
              id: 'dec',
              header: <SortHead label="Keputusan" id="dec" sort={sort} onSort={onSort} />,
              nowrap: true,
              cell: (r: SeleksiRow) => {
                const wp = kkpa?.controls.includes(r.ctl) ? workingPaperOf(d, kkpa, r.ctl) : undefined
                const kke = wp?.toe ?? wp?.tod
                return (
                  <span className="flex flex-col gap-1 items-start">
                    {decided(r) ? <StatusPill label="Diuji Lini 3" tone="blue" size="sm" /> : <StatusPill label="Mengandalkan Lini 2" tone="grey" size="sm" />}
                    {wp && kke && <DocLink href={`/icofr/kke/${kke.id}`}>{wp.no}</DocLink>}
                  </span>
                )
              },
            },
            { id: 'just', header: 'Justifikasi KTA', cell: (r: SeleksiRow) => (r.override ? r.override.alasan || <MutedText>Belum diisi</MutedText> : '-') },
          ]}
        />
        {filtered.length > 10 && <div className="flex items-center flex-wrap gap-3 pt-3 border-t border-line text-14 text-gray-700">{footer}</div>}
            </>
          )}
        </Pager>
      </Section>
      <WorkflowPanel coll="seleksi" rec={sel as Seleksi & WfRecord} title="Persetujuan pemilihan" checks={() => selectionChecks(d, m, sel)} />
    </div>
  )
}
