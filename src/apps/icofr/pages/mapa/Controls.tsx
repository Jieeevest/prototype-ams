import { useState, type ReactNode } from 'react'
import { DataTable } from '../../../../components/ui/DataTable'
import { UploadDialog } from '../au/UploadDialog'
import { Button as AriaButton, Disclosure, DisclosurePanel } from 'react-aria-components'
import { Gap } from '../../../../components/review/Annotations'
import { Avatar } from '../../../../components/ui/Avatar'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { CoverageMatrix } from '../../../../components/plan/TeamPlan'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { KpiStrip, Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { cx } from '../../../../lib/cx'
import { currentRole, currentUser } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { useData } from '../../data'
import type { Mapa } from '../../data/types'
import { KesiapanBadge } from '../../KesiapanBadge'
import { kesiapan, liniDataOf } from '../../kesiapan'
import { controlLineage, isKeyControl, names } from '../../lookups'
import { ListSearch, SMALL_SECONDARY, masterOf, matches, riskLevel, sampleSize, startAddendum, updateMapa, type OpenDialog } from './common'

interface ControlRow {
  id: string
  name: string
  href?: string
  bc: string
  sc: string
  bp: string
  owner: string
  auditor: string
  app: string
  metode: string
  contributor: string
  scope: string
  justifikasi?: string
  unit: string
  kesiapan: ReactNode
  additional: boolean
  key: boolean
}

function ControlFact({ k, v }: { k: string; v?: string }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <dt className="text-12 leading-[18px] text-gray-700">{k}</dt>
      <dd className="m-0 text-14 leading-[20px] text-ink">{v || '-'}</dd>
    </div>
  )
}

const SCOPE_COLS = 'grid grid-cols-[8px_128px_minmax(0,1fr)_112px_120px_170px_16px] items-center gap-3'
const SCOPE_GRID = cx(SCOPE_COLS, 'w-full px-4 [box-sizing:border-box]')
const PAGE = 100

function ControlScope({
  rows,
  actions,
  onEdit,
  bulk,
  children,
}: {
  rows: ControlRow[]
  actions?: ReactNode
  onEdit?: (index: number) => void
  bulk?: (ids: string[]) => ReactNode
  children?: ReactNode
}) {
  const [openId, setOpenId] = useState<string>()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [limit, setLimit] = useState(PAGE)
  const shown = rows.filter((e) => matches(q, e.id, e.name, e.bc, e.sc, e.bp, e.auditor, e.metode, e.scope))
  const ids = new Set(rows.map((e) => e.id))
  const selected = picked.filter((id) => ids.has(id))
  const pickedShown = shown.filter((e) => selected.includes(e.id)).length
  const toggleAll = (on: boolean) => {
    const shownIds = shown.map((e) => e.id)
    setPicked(on ? [...new Set([...selected, ...shownIds])] : selected.filter((id) => !shownIds.includes(id)))
  }
  const toggle = (id: string, on: boolean) => setPicked(on ? [...selected, id] : selected.filter((x) => x !== id))
  const auditors = [...new Set(rows.map((e) => e.auditor))]
  const inScope = rows.filter((e) => e.scope === 'In Scope').length
  return (
    <>
      <KpiStrip
        label="Control scope"
        items={[
          { label: 'Controls', value: rows.length },
          { label: 'Key controls', value: rows.filter((e) => e.key).length, tone: 'deep' },
          {
            label: 'In scope',
            value: inScope,
            foot: rows.length - inScope ? `${rows.length - inScope} out of scope` : undefined,
            tone: 'green',
          },
          { label: 'Auditors', value: auditors.length, tone: 'amber' },
        ]}
      />
      {rows.length > 0 && (
        <Section title="Coverage">
          <CoverageMatrix
            rows={rows.map((e) => ({ group: e.sc, auditor: e.auditor }))}
            groupLabel="Sub-cycle"
            label="Controls per sub-cycle and auditor"
          />
        </Section>
      )}
      <Section title="Ruang Lingkup Control Audit" actions={actions}>
        {!rows.length && (
          <p className="m-0 text-14 leading-[20px] text-gray-700">
            No control yet. Use Generate Control to pull the Master Data controls of the business processes in scope.
          </p>
        )}
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <ListSearch
              label="Search controls"
              placeholder="Search code, name, cycle, process or auditor"
              value={q}
              onChange={(v) => {
                setQ(v)
                setLimit(PAGE)
              }}
            />
            <span className="text-12 leading-[18px] text-gray-700 tabular-nums">
              {shown.length === rows.length ? `${rows.length} controls` : `${shown.length} of ${rows.length} controls`}
            </span>
          </div>
        )}
        {bulk && selected.length > 0 && (
          <div
            role="toolbar"
            aria-label="Selected controls"
            className="sticky top-[calc(64px_+_8px)] z-10 flex flex-wrap items-center gap-2 py-2 px-3 rounded-lg bg-brand-50 shadow-[inset_0_0_0_1px_var(--color-brand-300)]"
          >
            <b className="text-14 leading-[20px] font-semibold text-ink tabular-nums">{selected.length} selected</b>
            <span className="flex-1" />
            {bulk(selected)}
            <Button size="sm" variant="ghost" onPress={() => setPicked([])}>
              Clear selection
            </Button>
          </div>
        )}
        <div className={cx('flex flex-col mx-[calc(-1_*_16px)]', !rows.length && 'mt-[calc(-1_*_16px)]')}>
          {rows.length > 0 && (
            <div className={cx('flex items-center border-t border-t-line bg-gray-25 border-b border-b-line', bulk && 'pl-4')}>
              {bulk && (
                <Checkbox
                  aria-label={q ? 'Select all controls in the search result' : 'Select all controls'}
                  isSelected={shown.length > 0 && pickedShown === shown.length}
                  isIndeterminate={pickedShown > 0 && pickedShown < shown.length}
                  isDisabled={!shown.length}
                  onChange={toggleAll}
                />
              )}
              <div aria-hidden className={cx(SCOPE_GRID, 'py-2 text-12 leading-[18px] font-medium text-gray-700')}>
              <span />
              <span>Kode</span>
              <span>Nama kontrol</span>
              <span>Tipe</span>
              <span>Metode pengujian</span>
              <span>Auditor</span>
              <span />
              </div>
            </div>
          )}
          {rows.length > 0 && !shown.length && (
            <p className="m-0 py-6 px-4 text-center text-14 leading-[20px] text-gray-700">No control matches "{q.trim()}".</p>
          )}
          {shown.slice(0, limit).map((e) => {
            const index = rows.indexOf(e)
            const expanded = openId === e.id
            return (
              <div key={e.id} className="border-t first:border-t-0 border-t-line">
                <div className={cx('flex items-center', bulk && 'pl-4', selected.includes(e.id) && 'bg-brand-50')}>
                {bulk && (
                  <Checkbox aria-label={`Select ${e.id}`} isSelected={selected.includes(e.id)} onChange={(on) => toggle(e.id, on)} />
                )}
                <AriaButton
                  aria-expanded={expanded}
                  onPress={() => setOpenId(expanded ? undefined : e.id)}
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      SCOPE_GRID,
                      'min-h-12 py-0 border-0 font-sans text-14 leading-[20px] text-ink text-start cursor-pointer outline-none',
                      isHovered || expanded ? 'bg-canvas' : 'bg-transparent',
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  <i
                    title={e.scope}
                    className={cx('shrink-0 w-2 h-2 rounded-full', e.scope !== 'In Scope' ? 'bg-gray-400' : 'bg-green-500')}
                  />
                  <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-sans text-12 leading-[18px] text-gray-700">{e.id}</span>
                  <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-medium">{e.name}</span>
                  <span className="flex flex-wrap gap-1 min-w-0">
                    {e.additional && <StatusPill label="Additional" tone="blue" size="sm" />}
                    {e.key && <StatusPill label="Key" tone="blue" size="sm" />}
                    {!e.additional && !e.key && <span className="text-12 leading-[18px] text-gray-500">-</span>}
                  </span>
                  <span className="min-w-0 text-12 leading-[18px] text-gray-700">{e.metode}</span>
                  <span className="flex items-center gap-2 min-w-0">
                    <Avatar name={e.auditor} size="sm" />
                    <span className="overflow-hidden text-ellipsis whitespace-nowrap text-12 leading-[18px] text-ink">
                      {e.auditor}
                    </span>
                  </span>
                  <span
                    className={cx(
                      'inline-flex text-gray-400 transition-[transform] duration-200',
                      expanded ? 'transform-none' : '[transform:rotate(-90deg)]',
                    )}
                  >
                    <Icon name="chev" size={16} />
                  </span>
                </AriaButton>
                </div>
                {expanded && (
                  <div className="flex items-start gap-4 pt-3 pb-4 pr-5 pl-13 bg-canvas">
                    <dl className="flex-1 grid grid-cols-[repeat(auto-fill,_minmax(200px,_1fr))] gap-3 m-0">
                      <ControlFact k="Business cycle" v={e.bc} />
                      <ControlFact k="Sub-cycle" v={e.sc} />
                      <ControlFact k="Business process" v={e.bp} />
                      <ControlFact k="Control owner" v={e.owner} />
                      <ControlFact k="Application" v={e.app} />
                      <ControlFact k="Contributor data" v={e.contributor} />
                      <ControlFact k="Unit Kerja Audit" v={e.unit ?? '-'} />
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <dt className="text-12 leading-[18px] text-gray-700">Kesiapan uji</dt>
                        <dd className="m-0">{e.kesiapan}</dd>
                      </div>
                      <ControlFact k="In / Out Scope" v={e.scope + (e.justifikasi ? `, ${e.justifikasi}` : '')} />
                    </dl>
                    <span className="flex flex-col items-end gap-2">
                      {e.href && <DocLink href={e.href}>Lihat MD Kontrol</DocLink>}
                      {onEdit && (
                        <Button size="sm" variant="secondary" onPress={() => onEdit(index)}>
                          Ubah
                        </Button>
                      )}
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {shown.length > limit && (
          <Button size="sm" variant="secondary" onPress={() => setLimit(limit + PAGE)}>
            Show {Math.min(PAGE, shown.length - limit)} more of {shown.length - limit} remaining
          </Button>
        )}
        {children}
      </Section>
    </>
  )
}

const RISK_TONE = { Tinggi: 'red', Sedang: 'amber', Rendah: 'green' } as const

const PROGRAM_GRID =
  'grid grid-cols-[20px_minmax(160px,_1.1fr)_minmax(200px,_2fr)_96px_64px_minmax(110px,_.8fr)] items-center gap-4 w-full py-3 px-4 [box-sizing:border-box]'

export function MapaProgramSection({ m }: { m: Mapa }) {
  const d = useData()
  const nm = names(d)
  const md = masterOf(d)
  const cycles = new Map<string, { bc: string; key: number; all: number; aud: Set<string> }>()
  m.controls.forEach((c) => {
    const lineage = controlLineage(d, c.ctl)
    const bcId = lineage.bc?.id ?? '-'
    const cycle = cycles.get(bcId) ?? { bc: bcId, key: 0, all: 0, aud: new Set<string>() }
    cycle.all++
    if (isKeyControl(lineage.ctl?.key)) cycle.key++
    if (c.auditor) cycle.aud.add(c.auditor)
    cycles.set(bcId, cycle)
  })
  const inScope = m.controls.filter((c) => c.scope === 'In Scope')
  return (
    <Section title="Program Audit">
      <div
        role="list"
        aria-label="Program Audit per business cycle"
        className="grid grid-cols-[repeat(auto-fill,_minmax(240px,_1fr))] gap-3 mb-4"
      >
        {[...cycles.values()].map((e) => (
          <div key={e.bc} role="listitem" className="flex flex-col gap-1 p-4 rounded-xl border border-line bg-white">
            <span className="text-12 leading-[18px] text-gray-700">Business cycle</span>
            <b className="text-16 leading-[24px] font-semibold text-ink">{nm.bc(e.bc)}</b>
            <span className="flex items-center gap-2 mt-1">
              <span aria-hidden className="flex-1 h-1.5 rounded-full bg-canvas overflow-hidden">
                <span
                  className="block h-full rounded-full bg-brand-600"
                  style={{ width: `${e.all ? (e.key / e.all) * 100 : 0}%` }}
                />
              </span>
              <span className="text-12 leading-[18px] text-ink">
                {e.key} of {e.all} key controls
              </span>
            </span>
            <span className="text-12 leading-[18px] text-gray-700">
              {[...e.aud].map((u) => nm.user(u)).join(', ') || 'No auditor yet'}
            </span>
          </div>
        ))}
      </div>
      {inScope.length === 0 ? (
        <MutedText>No In Scope control yet.</MutedText>
      ) : (
        <div className="border border-line rounded-xl overflow-hidden bg-white">
          <div
            aria-hidden
            className={cx(
              PROGRAM_GRID,
              'py-2 bg-gray-25 text-12 leading-[18px] font-medium text-gray-700 border-b border-b-line',
            )}
          >
            <span />
            <span>Kontrol</span>
            <span>Risiko ICoFR</span>
            <span>Tingkat</span>
            <span className="text-end">Sampel</span>
            <span>Metode</span>
          </div>
          {inScope.map((c) => {
            const ctl = md.ctl(c.ctl)
            const bp = md.bp(ctl?.bp ?? '')
            const risk = (d.risks ?? []).find((r) => r.id === ctl?.risk)
            const level = riskLevel(risk?.level)
            const sample = c.plan?.sampel ?? sampleSize(ctl?.frequency ?? 'Bulanan', level)
            const attributes = (ctl?.attributes ?? []).map((a) => a.id.split('-').pop()).join(', ')
            const apps = (c.apps ?? bp?.apps ?? []).map(md.app).join(', ')
            return (
              <Disclosure key={c.ctl} className="border-b last:border-b-0 border-b-line">
                {({ isExpanded }) => (
                  <>
                    <AriaButton
                      slot="trigger"
                      className={({ isHovered, isFocusVisible }) =>
                        cx(
                          PROGRAM_GRID,
                          'border-0 font-sans text-14 leading-[20px] text-ink text-start cursor-pointer outline-none',
                          isHovered ? 'bg-canvas' : 'bg-transparent',
                          isFocusVisible && 'shadow-focus',
                        )
                      }
                    >
                      <span
                        className={cx(
                          'inline-flex text-gray-700 transition-[transform] duration-120',
                          isExpanded ? 'transform-none' : '[transform:rotate(-90deg)]',
                        )}
                      >
                        <Icon name="chev" size={14} />
                      </span>
                      <span className="flex flex-col min-w-0">
                        <b className="font-semibold whitespace-nowrap">{c.ctl}</b>
                        <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
                          {ctl?.name ?? '-'}
                        </span>
                      </span>
                      <span title={risk?.desc} className="line-clamp-2 text-gray-700">
                        {risk?.desc ?? '-'}
                      </span>
                      <span>
                        <StatusPill label={level} tone={RISK_TONE[level as keyof typeof RISK_TONE]} size="sm" />
                      </span>
                      <span className="text-end tabular-nums font-semibold">{sample}</span>
                      <span className="text-12 leading-[18px] text-ink">{c.metode ?? '-'}</span>
                    </AriaButton>
                    <DisclosurePanel>
                      <div className="pt-0 pb-4 pr-4 pl-[calc(var(--x1k6qg6k)_+_20px_+_var(--x1k6qg6k))]">
                        <FieldGrid
                          columns={3}
                          fields={[
                            { label: 'Risiko ICoFR', value: risk?.desc ?? '-', full: true },
                            { label: 'Unit Kerja Audit', value: c.unit ?? '-' },
                            { label: 'Populasi', value: c.plan?.populasi || '-' },
                            { label: 'Frekuensi', value: ctl?.frequency ?? '-' },
                            { label: 'Kriteria Pemilihan Sampel', value: c.plan?.kriteria || '-' },
                            { label: 'Dokumen', value: c.plan?.dokumen || '-' },
                            { label: 'Atribut', value: attributes || '-' },
                            { label: 'Aplikasi', value: apps || '-', full: true },
                          ]}
                        />
                      </div>
                    </DisclosurePanel>
                  </>
                )}
              </Disclosure>
            )
          })}
        </div>
      )}
      <MutedText>
        Open a control for its population, sample criteria, documents, attributes and applications. Jumlah Sampel defaults to the SOP table by frequency and risk; the KTA adjusts the plan per control under Ubah.
      </MutedText>
    </Section>
  )
}

export function MapaControlsSection({ m, open }: { m: Mapa; open?: OpenDialog }) {
  const d = useData()
  const nm = names(d)
  const md = masterOf(d)
  const role = currentRole(d)
  const userId = currentUser(d).id
  const canManage = ['KTA', 'HOA'].includes(role) && m.status !== 'In Review'
  const [uploading, setUploading] = useState(false)
  const candidates = () => {
    const listed = new Set(m.controls.map((c) => c.ctl))
    return md.controls().filter((c) => m.bps.includes(c.bp) && !listed.has(c.id) && c.status === 'Approved' && c.active === 'Aktif')
  }
  const generate = (limit?: number, source = 'Generate Control') => {
    const pulled = candidates().slice(0, limit)
    const staleBps = [...new Set(pulled.map((c) => c.bp))].filter(
      (id) => m.docs?.[id]?.bpm !== 'Terkini' || m.docs?.[id]?.rcm !== 'Terkini',
    )
    let addendum: number | undefined
    updateMapa(m.id, (rec, data) => {
      if (pulled.length) addendum = startAddendum(data, rec, `${source}: ${pulled.map((c) => c.id).join(', ')}`)
      pulled.forEach((c) => {
        const outOfScope = liniDataOf(data, rec.id, c.id)?.key === 'Tidak'
        rec.controls.push({
          ctl: c.id,
          auditor: rec.team?.[0] ?? '',
          metode: c.testMethods?.[0] || 'Inspeksi',
          scope: outOfScope ? 'Out Scope' : 'In Scope',
          justifikasi: outOfScope ? 'Bukan key control menurut Data Lini 1 & 2: tidak diuji' : undefined,
          contributor: '-',
          unit: 'WHA',
        })
      })
      if (pulled.length)
        pushHistory(data, rec, source, pulled.map((c) => c.id).join(', '))
    })
    if (staleBps.length)
      toast({
        tone: 'info',
        title: 'BPM or RCM not current',
        message: `${staleBps.join(', ')}: request the current BPM and RCM before testing.`,
      })
    toast({
      tone: pulled.length ? 'ok' : 'info',
      message: pulled.length
        ? `${pulled.length} control${pulled.length > 1 ? 's' : ''} pulled from Master Data${
            addendum ? `; version ${addendum} opened as an addendum` : ''
          }.`
        : 'No new control for the business processes in scope.',
    })
  }
  const rows: ControlRow[] = m.controls.map((c) => {
    const ctl = md.ctl(c.ctl)
    const bp = md.bp(ctl?.bp ?? '')
    const lineage = controlLineage(d, c.ctl)
    return {
      id: c.ctl,
      name: ctl?.name ?? '',
      href: ctl?.additional ? undefined : `/icofr/ref/ctl/${c.ctl}`,
      bc: lineage.bc?.name ?? '-',
      sc: lineage.sc?.name ?? '-',
      bp: bp?.name ?? '-',
      owner: ctl?.owner ?? '-',
      auditor: nm.user(c.auditor),
      app:
        (c.apps ?? bp?.apps ?? []).map((a) => `${md.app(a)}${m.appVersions?.[a as keyof typeof m.appVersions] ? ` (${m.appVersions[a as keyof typeof m.appVersions]})` : ''}`).join(', ') ||
        '-',
      metode: c.metode ?? '-',
      contributor: c.contributor || '-',
      scope: c.scope ?? '-',
      justifikasi: c.justifikasi ? String(c.justifikasi) + (c.file ? ` · ${c.file}` : '') : undefined,
      unit: c.unit ?? '-',
      kesiapan: <KesiapanBadge info={kesiapan(d, m.id, c.ctl)} ctl={c.ctl} />,
      additional: !!ctl?.additional,
      key: isKeyControl(ctl?.key),
    }
  })
  const canEditRow = (i: number) =>
    canManage || (!!m.controls[i].auditor && m.controls[i].auditor === userId && m.status !== 'In Review')
  return (
    <ControlScope
      rows={rows}
      onEdit={
        open && (canManage || m.controls.some((c) => c.auditor === userId))
          ? (i) =>
              canEditRow(i)
                ? open({ k: 'ctlEdit', i })
                : toast({ tone: 'err', message: 'Only the assigned auditor changes Metode Pengujian on this control.' })
          : undefined
      }
      bulk={
        canManage && open
          ? (ids) => (
              <>
                <Button {...SMALL_SECONDARY} icon={<Icon name="users" size={16} />} onPress={() => open({ k: 'ctlAssign', ids })}>
                  Assign auditor
                </Button>
                <Button {...SMALL_SECONDARY} icon={<Icon name="trash" size={16} />} onPress={() => open({ k: 'ctlRm', ids })}>
                  Set Out Scope
                </Button>
              </>
            )
          : undefined
      }
      actions={
        canManage &&
        open && (
          <>
            <Gap
              ids={['WP-2']}
              note="Kesiapan uji follows the MAPA 3.5 guide decision table; BRI to confirm it."
            />
            <Button {...SMALL_SECONDARY} icon={<Icon name="plus" size={16} />} onPress={() => open({ k: 'addCtl' })}>
              Create Additional Control
            </Button>
            <Button {...SMALL_SECONDARY} icon={<Icon name="trash" size={16} />} onPress={() => open({ k: 'ctlRm' })}>
              Remove Control/Aplikasi
            </Button>
            <Button {...SMALL_SECONDARY} icon={<Icon name="plus" size={16} />} onPress={() => open({ k: 'ctlAdd' })}>
              Add Control/Aplikasi
            </Button>
            <Button {...SMALL_SECONDARY} icon={<Icon name="upload" size={16} />} onPress={() => setUploading(true)}>
              Upload Daftar Kontrol
            </Button>
            <Button size="sm" icon={<Icon name="refresh" size={16} />} onPress={() => generate()}>
              Generate Control
            </Button>
          </>
        )
      }
    >
      {uploading && (
        <UploadDialog
          kind="mapaCtl"
          onClose={() => setUploading(false)}
          onUpload={() => generate(20, 'Upload Daftar Kontrol')}
          preview={() => (
            <DataTable
              label="Kontrol dari file"
              rowKey={(c) => c.id}
              rows={candidates().slice(0, 20)}
              empty="Every control in the file is already in the MAPA."
              columns={[
                { id: 'id', header: 'Kode Kontrol', nowrap: true, cell: (c) => c.id },
                { id: 'name', header: 'Nama', isRowHeader: true, cell: (c) => c.name },
                { id: 'key', header: 'Key', cell: (c) => c.key },
                { id: 'scope', header: 'In/Out Scope', cell: (c) => (liniDataOf(d, m.id, c.id)?.key === 'Tidak' ? 'Out Scope' : 'In Scope') },
              ]}
            />
          )}
        />
      )}
      <MutedText>
        Control Owner and Metode Pengujian are filled from Master Data. KTA assigns the auditor; the assigned auditor changes Metode Pengujian; Lini 1 and Lini 2 data are uploaded and verified in Kesiapan Uji. A change to an Approved MAPA opens the next version.
      </MutedText>
    </ControlScope>
  )
}
