import { useState, type ReactNode } from 'react'
import { Link, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { ListView } from '../../../components/list/ListView'
import { Gap, Illustrative } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { DataTable, Muted } from '../../../components/ui/DataTable'
import { Dialog } from '../../../components/ui/Dialog'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Callout, KpiStrip, Section, type Kpi } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { TabPanel, Tabs } from '../../../components/ui/Tabs'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { cx } from '../../../lib/cx'
import { formatDate, nowStamp, relativeTime } from '../../../lib/format'
import { collection, currentRole, currentUser, roleOf } from '../../../lib/store'
import { docHref, wfEntries, type WfRecord } from '../../../lib/workflow'
import { store, useData, type Data } from '../data'
import type { Dashboard, Kkpt } from '../data/types'
import type { Tone } from '../../../lib/tones'
import { controlLineage, names, nextNo } from '../lookups'
import { CheckboxField } from '../../../components/ui/CheckboxField'
import { ITGC_DOMAINS, controlResult, itgcCoverage } from './master/shared'

const KICKER = 'Library and reference'

interface CatalogRow {
  mod: string
  jenis: string
  nomor: string
  judul: string
  at: string | null
  href: string
  keep: number | null
}

const approvedAt = (rec: WfRecord) => (rec.history ?? []).find((h) => /^Approve|Send to DiO/.test(h.action))?.at ?? null

const isFinal = (rec: WfRecord) => rec.status === 'Approved' || rec.status === 'Closed'

function catalogRows(d: Data) {
  const ctlName = (id: string) => d.controls.find((c) => c.id === id)?.name ?? id
  const rows: CatalogRow[] = []
  const add = (
    mod: string,
    jenis: string,
    coll: string,
    keep: (rec: WfRecord) => boolean,
    prefix: string,
    title: (rec: WfRecord) => string,
  ) => {
    for (const rec of collection<WfRecord>(d, coll)) {
      if (!keep(rec)) continue
      const at = approvedAt(rec)
      rows.push({
        mod,
        jenis,
        nomor: rec.nomor ?? rec.id,
        judul: title(rec),
        at,
        href: prefix + rec.id,
        keep: at ? +at.slice(0, 4) + 30 : null,
      })
    }
  }
  add('PAT', 'PAT', 'pat', isFinal, '/icofr/pat/', (r) => r.name ?? `PAT ${String(r.tahun ?? '')}`)
  add('Project Audit', 'MAPA', 'mapa', isFinal, '/icofr/mapa/', (r) => r.name ?? '')
  add('Project Audit', 'Surat Penugasan', 'letters', (r) => !!r.sentAt, '/icofr/letters/', (r) => String(r.perihal ?? ''))
  add('Project Audit', 'KKPA', 'kkpa', isFinal, '/icofr/kkpa/', (r) => r.name ?? '')
  add('Project Audit', 'KKE ToD / ToE', 'kke', isFinal, '/icofr/kke/', (r) => `${r.kind}: ${ctlName(String(r.ctl))}`)
  add('Project Audit', 'Matriks Defisiensi', 'kkpt', isFinal, '/icofr/kkpt/', (r) => r.name ?? '')
  add('Project Audit', 'KKPE', 'kkpe', isFinal, '/icofr/kkpe/', (r) => r.name ?? r.id)
  add(
    'Project Audit',
    'LHA',
    'lha',
    (r) => r.tahap === 'Final' && isFinal(r),
    '/icofr/lha/',
    (r) => `${r.tipe === 'DCP' ? 'LHA DCP' : `LHA ${String(r.tipe)}`}${r.dio ? `, ${String(r.dio)}` : ''}`,
  )
  add('Project Audit', 'Berita Acara Exit Meeting', 'exitMeetings', isFinal, '/icofr/exit-meeting/', (r) => `Exit Meeting ${String(r.nomor ?? '')}`)
  add('RPM', 'Action Plan', 'ap', isFinal, '/icofr/rpm/ap/', (r) => r.name ?? '')
  return rows.sort((a, b) => ((a.at ?? '') < (b.at ?? '') ? 1 : -1))
}

interface ChainStep {
  stage: string
  code?: string
  label?: string
  href?: string
  status?: string
}

function traceChain(d: Data, kkpt: Kkpt): ChainStep[] {
  const ctl = d.controls.find((c) => c.id === kkpt.ctl)
  const lineage = controlLineage(d, kkpt.ctl)
  const risk = ctl?.risk ? (d.risks ?? []).find((r) => r.id === ctl.risk) : undefined
  const mapa = d.mapa.find((m) => m.id === kkpt.mapa)
  const kkpa = d.kkpa.find((k) => k.id === kkpt.kkpa)
  const kke = d.kke.find((k) => k.id === kkpt.kke)
  const recs = d.rekomendasi.filter((r) => r.kkpt === kkpt.id)
  const aps = d.ap.filter((a) => recs.some((r) => r.id === a.rek))
  return [
    { stage: 'Business Cycle', code: lineage.bc?.id, label: lineage.bc?.name, href: lineage.bc && `/icofr/ref/bc/${lineage.bc.id}` },
    { stage: 'Sub-Cycle', code: lineage.sc?.id, label: lineage.sc?.name },
    { stage: 'Business Process', code: lineage.bp?.id, label: lineage.bp?.name },
    { stage: 'Risiko', code: risk?.id, label: risk?.desc, status: risk?.level ?? undefined },
    { stage: 'Kontrol', code: ctl?.id, label: ctl?.name, href: ctl && `/icofr/ref/ctl/${ctl.id}` },
    { stage: 'MAPA', code: mapa?.nomor, label: mapa?.name, href: mapa && `/icofr/mapa/${mapa.id}`, status: mapa?.status },
    { stage: 'KKPA', code: kkpa?.nomor, label: kkpa?.name, href: kkpa && `/icofr/kkpa/${kkpa.id}`, status: kkpa?.status },
    {
      stage: 'KKE',
      code: kke?.id,
      label: kke && `${kke.kind}: ${kke.hasil}`,
      href: kke && `/icofr/kke/${kke.id}`,
      status: kke?.status,
    },
    { stage: 'Matriks Defisiensi', code: kkpt.nomor, label: kkpt.name, href: `/icofr/kkpt/${kkpt.id}`, status: kkpt.status },
    {
      stage: 'Rekomendasi',
      code: recs.map((r) => r.id).join(', '),
      label: recs.map((r) => r.judul).join('; '),
      href: recs[0] && `/icofr/rpm/rek/${recs[0].id}`,
    },
    {
      stage: 'Action Plan',
      code: aps.map((a) => a.id).join(', '),
      label: aps.map((a) => a.name).join('; '),
      href: aps[0] && `/icofr/rpm/ap/${aps[0].id}`,
      status: aps[0]?.remediasi,
    },
  ]
}

function countBy<T>(rows: T[], key: (row: T) => string | undefined) {
  const counts: Record<string, number> = {}
  for (const row of rows) {
    const k = key(row) || '-'
    counts[k] = (counts[k] ?? 0) + 1
  }
  return Object.keys(counts)
    .map((k) => ({ k, n: counts[k] }))
    .sort((a, b) => b.n - a.n)
}

interface PresetQuery {
  id: string
  title: string
  sql: string
  head: string
  run: (d: Data) => Array<{ k: string; n: number }>
}

const QUERIES: PresetQuery[] = [
  {
    id: 'q1',
    title: 'Temuan per kategori',
    sql: 'SELECT kategori, COUNT(*) FROM ewp.kkpt GROUP BY kategori',
    head: 'Kategori temuan',
    run: (d) => countBy(d.kkpt, (r) => r.kategori),
  },
  {
    id: 'q2',
    title: 'Hasil pengujian KKE',
    sql: "SELECT kind || ' ' || hasil, COUNT(*) FROM ewp.kke GROUP BY 1",
    head: 'Jenis dan hasil',
    run: (d) => countBy(d.kke, (r) => `${r.kind}: ${r.hasil}`),
  },
  {
    id: 'q3',
    title: 'Action plan per status remediasi',
    sql: 'SELECT remediasi, COUNT(*) FROM rpm.action_plan GROUP BY remediasi',
    head: 'Status remediasi',
    run: (d) => countBy(d.ap, (r) => r.remediasi),
  },
  {
    id: 'q4',
    title: 'Kontrol per siklus bisnis',
    sql: 'SELECT bc.name, COUNT(*) FROM ref.kontrol k JOIN ref.business_cycle bc ON ... GROUP BY bc.name',
    head: 'Business cycle',
    run: (d) => countBy(d.controls, (r) => controlLineage(d, r.id).bc?.name),
  },
]

interface QueryLog {
  id: string
  at: string
  user: string
  role: string
  title: string
}

type QueryData = Data & { queries?: QueryLog[] }

interface ActivityEntry {
  at: string
  user: string
  role: string
  what: string
  obj: string
  href?: string
  kind: 'Persetujuan' | 'Catatan' | 'Playground' | 'Login'
}

function activityLog(d: Data) {
  const entries: ActivityEntry[] = []
  for (const { c, rec } of wfEntries(d)) {
    for (const h of rec.history ?? []) {
      entries.push({
        at: h.at,
        user: h.user,
        role: h.role,
        what: h.action,
        obj: `${c.label} ${rec.nomor ?? rec.id}`,
        href: docHref(c, rec),
        kind: 'Persetujuan',
      })
    }
  }
  for (const c of d.comments ?? []) {
    entries.push({
      at: c.at,
      user: c.user,
      role: c.role,
      what: `Catatan: ${c.seg}`,
      obj: `${c.coll.toUpperCase()} ${c.rec}`,
      href: `/icofr/${c.coll}/${c.rec}`,
      kind: 'Catatan',
    })
  }
  for (const q of (d as QueryData).queries ?? []) {
    entries.push({
      at: q.at,
      user: q.user,
      role: q.role,
      what: 'Jalankan query',
      obj: q.title,
      href: '/icofr/playground',
      kind: 'Playground',
    })
  }
  for (const login of d.loginLog ?? []) {
    const user = d.users.find((u) => u.id === login.user)
    entries.push({
      at: login.at,
      user: user ? user.name : login.user,
      role: user ? user.role : '',
      what: `Login ${login.result}`,
      obj: `${login.deviceType}, ${login.ip}`,
      kind: 'Login',
    })
  }
  return entries.sort((a, b) => (a.at < b.at ? 1 : -1))
}

function sharedLogins(d: Data) {
  const logins = d.loginLog ?? []
  return new Set(logins.filter((l) => l.flag || logins.some((o) => o.device === l.device && o.user !== l.user && o.at < l.at)))
}

const KIND_TONE: Record<string, Tone> = { Persetujuan: 'blue', Catatan: 'amber', Playground: 'teal', Login: 'grey' }

export function AuditTrail() {
  const d = useData()
  const nm = names(d)
  const [tab, setTabState] = useState(() => sessionStorage.getItem('ams-trail-tab') ?? 'act')
  const shared = sharedLogins(d)
  const setTab = (key: string) => {
    setTabState(key)
    try {
      sessionStorage.setItem('ams-trail-tab', key)
    } catch {}
  }
  return (
    <div>
      <PageHeader
        kicker="Library and reference"
        title="Audit Trail"
        sub="Sign-ins and user activity, including signs that one account is shared."
      />
      <div className="flex flex-col gap-4 min-w-0">
        {shared.size > 0 && (
          <Callout tone="warn"><b>{shared.size} login</b> terindikasi berbagi akun. Cek tab Login dan perangkat.</Callout>
        )}
        <Tabs
          label="Audit trail"
          items={[
            { id: 'act', label: 'Aktivitas' },
            { id: 'login', label: 'Login dan perangkat', count: shared.size || undefined },
          ]}
          selectedKey={tab}
          onSelectionChange={(key) => setTab(String(key))}
        >
          <TabPanel id="act">
            <ListView
              id="trail-act"
              rows={activityLog(d).slice(0, 60)}
              fields={[
                { k: 'waktu', label: 'Waktu', type: 'date', get: (e) => e.at, fmt: (e) => formatDate(String(e)) },
                { k: 'jenis', label: 'Jenis', type: 'enum', get: (e) => e.kind, tone: (e) => KIND_TONE[String(e)] },
                { k: 'pengguna', label: 'Pengguna', type: 'enum', get: (e) => e.user },
                { k: 'peran', label: 'Peran', type: 'enum', get: (e) => e.role, fmt: (t) => roleOf(d, String(t)).name },
                { k: 'aktivitas', label: 'Aktivitas', get: (e) => e.what },
                { k: 'objek', label: 'Objek', get: (e) => e.obj },
              ]}
              noun={['activity', 'activities']}
              quick="jenis"
              layout="table"
              pins={['pengguna']}
              rowKey={(e) => [e.at, e.user, e.what, e.obj].join('|')}
              href={(e) => e.href}
              card={(t) => ({
                code: relativeTime(t.at),
                title: t.what,
                sub: t.obj,
                date: t.at.slice(0, 10),
                status: ['jenis'],
                facts: [['Pengguna', t.user], ['Peran', roleOf(d, t.role).name], ['Waktu', formatDate(t.at)]],
                people: [t.user],
                note: '',
              })}
            />
          </TabPanel>
          <TabPanel id="login">
            <ListView
              id="trail-login"
              rows={d.loginLog ?? []}
              fields={[
                { k: 'waktu', label: 'Waktu', type: 'date', get: (e) => e.at, fmt: (e) => formatDate(String(e)) },
                { k: 'akun', label: 'Akun', type: 'enum', get: (e) => e.user, fmt: (e) => nm.user(String(e)) },
                { k: 'device', label: 'Device ID', get: (e) => e.device },
                { k: 'perangkat', label: 'Perangkat', type: 'enum', get: (e) => e.deviceType },
                { k: 'ip', label: 'IP', get: (e) => e.ip },
                { k: 'lokasi', label: 'Lokasi', type: 'enum', get: (e) => e.loc },
                {
                  k: 'hasil',
                  label: 'Hasil',
                  type: 'enum',
                  get: (e) => e.result,
                  tone: (e) => /^Success/.test(String(e)) ? 'green' : 'red',
                },
                {
                  k: 'indikasi',
                  label: 'Indikasi',
                  type: 'enum',
                  get: (e) => shared.has(e) ? 'Berbagi akun?' : 'Tidak ada',
                  tone: (e) => e === 'Tidak ada' ? 'grey' : 'red',
                },
              ]}
              noun={['sign-in', 'sign-ins']}
              quick="indikasi"
              layout="table"
              pins={['akun']}
              sort="waktu:desc"
              rowKey={(e) => `${e.at}|${e.user}|${e.device}`}
              card={(e) => {
                const isShared = shared.has(e)
                return {
                  code: e.device,
                  title: nm.user(e.user),
                  sub: isShared ? e.flag || 'Perangkat yang sama dipakai akun lain.' : e.deviceType,
                  date: e.at.slice(0, 10),
                  status: isShared ? ['indikasi', 'hasil'] : ['hasil'],
                  facts: [
                    ['Perangkat', e.deviceType],
                    ['IP dan Lokasi', `${e.ip}, ${e.loc}`],
                    ['Waktu', formatDate(e.at)],
                  ],
                  people: [nm.user(e.user)],
                  note: '',
                }
              }}
            />
          </TabPanel>
        </Tabs>
      </div>
    </div>
  )
}

const DASHBOARD_ADMINS = ['ADM', 'KDASQ', 'TLASQ']

const sourceTone = (source: string): Tone => (source === 'Superset' ? 'teal' : 'blue')

export function Dashboards() {
  const d = useData()
  const [adding, setAdding] = useState(false)
  const canManage = DASHBOARD_ADMINS.includes(currentRole(d))
  const dashboards = d.dashboards ?? []
  const toggle = (dashboard: Dashboard) => {
    let active = ''
    store.update((data) => {
      const target = data.dashboards.find((x) => x.id === dashboard.id)
      if (target) {
        target.active = target.active === 'Aktif' ? 'Tidak Aktif' : 'Aktif'
        active = target.active
      }
    })
    toast({ tone: 'ok', message: `${dashboard.name}: ${active}.` })
  }
  return (
    <div>
      <PageHeader
        kicker="Dashboard"
        title="Manage Dashboards"
        sub="Register a Superset or Tableau EDM dashboard by its embed id, then choose the roles that may see it."
        actions={
          canManage && (
            <Button icon={<Icon name="plus" size={20} />} onPress={() => setAdding(true)}>
              Add dashboard
            </Button>
          )
        }
      />
      <div className="flex flex-col gap-4 min-w-0">
        {!canManage && (
          <Callout>
            Hanya Admin dan ASQ yang bisa mengubah daftar ini.
          </Callout>
        )}
        <Section title="Dashboards">
          <DataTable
            label="Dashboards"
            rowKey={(e) => e.id}
            rows={dashboards}
            columns={[
              { id: 'name', header: 'Dashboard', cell: (e) => <><b>{e.name}</b><Muted>{e.note}</Muted></> },
              {
                id: 'src',
                header: 'Sumber',
                cell: (e) => <StatusPill label={e.source} tone={sourceTone(e.source)} size="sm" />,
              },
              {
                id: 'embed',
                header: 'Embed ID',
                nowrap: true,
                cell: (e) => <span className="font-sans tracking-[.03em] text-14 text-ink">{e.embed}</span>,
              },
              { id: 'roles', header: 'Pembaca', cell: (e) => e.roles.join(', ') },
              { id: 'status', header: 'Status', cell: (e) => <StatusPill label={e.active} size="sm" /> },
              {
                id: 'act',
                header: (
                  <span className="absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap">
                    Actions
                  </span>
                ),
                align: 'end',
                cell: (e) => canManage
                  ? (
                    <Button variant="ghost" size="sm" onPress={() => toggle(e)}>
                      {e.active === 'Aktif' ? 'Deactivate' : 'Activate'}
                    </Button>
                  )
                  : null,
              },
            ]}
          />
        </Section>
      </div>
      {adding && <AddDashboardDialog onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddDashboardDialog({ onClose }: { onClose: () => void }) {
  const d = useData()
  const [name, setName] = useState('')
  const [source, setSource] = useState('Superset')
  const [embed, setEmbed] = useState('')
  const [roles, setRoles] = useState<string[]>([])
  const [note, setNote] = useState('')
  const save = (close: () => void) => {
    if (!name.trim() || !embed.trim()) return toast({ tone: 'err', message: 'Nama dashboard and Embed ID are required.' })
    if (!roles.length) return toast({ tone: 'err', message: 'Pick at least one role that may see it.' })
    store.update((data) => {
      const list = (data.dashboards ??= [])
      list.push({
        id: nextNo(list, 'DSB-', 2),
        name: name.trim(),
        source,
        embed: embed.trim(),
        roles,
        active: 'Aktif',
        note: note.trim(),
      })
    })
    toast({ tone: 'ok', message: 'Dashboard added.' })
    close()
  }
  return (
    <Dialog
      isOpen
      wide
      isDismissable={!name && !embed}
      onOpenChange={(open) => !open && onClose()}
      title="Add dashboard"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button onPress={() => save(close)}>Save</Button>
        </>
      )}
    >
      <TextField label="Nama dashboard" isRequired size="md" value={name} onChange={setName} />
      <div className="grid grid-cols-[1fr_1fr] gap-3">
        <Select
          label="Sumber"
          size="md"
          items={['Superset', 'Tableau EDM'].map((e) => ({ id: e, label: e }))}
          value={source}
          onChange={(key) => setSource(String(key ?? 'Superset'))}
        />
        <TextField label="Embed ID" isRequired size="md" value={embed} onChange={setEmbed} />
      </div>
      <CheckboxField
        label="Boleh dilihat oleh"
        columns={2}
        items={d.roles.map((r) => ({ id: r.code, label: r.name }))}
        value={roles}
        onChange={setRoles}
      />
      <TextField label="Keterangan" rows={2} value={note} onChange={setNote} />
    </Dialog>
  )
}

function ChoiceGroup({
  label,
  value,
  onChange,
  items,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  items: Array<{ id: string; content: ReactNode }>
}) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => onChange(String([...keys][0]))}
      className="flex flex-wrap gap-2"
    >
      {items.map((e) => (
        <ToggleButton
          key={e.id}
          id={e.id}
          className={({ isSelected, isHovered, isFocusVisible }) => cx(
            'inline-flex items-center gap-2 min-h-10 py-1 px-3 border border-solid rounded-lg font-sans text-14 leading-[20px] text-start cursor-pointer outline-none',
            isSelected ? 'border-brand-600 text-brand-800' : 'border-line text-ink',
            isSelected ? 'bg-brand-100' : isHovered && !isSelected ? 'bg-canvas' : 'bg-white',
            isFocusVisible && 'shadow-focus',
          )}
        >
          {e.content}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={({ isHovered, isFocusVisible }) => cx(
        'text-brand-600 font-medium tracking-[.03em] outline-none rounded-sm',
        isHovered ? 'underline' : 'no-underline',
        isFocusVisible && 'shadow-focus',
      )}
    >
      {children}
    </Link>
  )
}

const Dash = () => <span className="text-gray-700">-</span>

export function Catalog() {
  const d = useData()
  return (
    <div>
      <PageHeader
        kicker={KICKER}
        title="Catalog"
        sub={<>
          Every final PAT, Project Audit and RPM document, ready to search and download. Kept for{' '}
          {30}
          {' '}years.
          {' '}
          <Gap
            ids="T-4"
            note="Diminta TOR: katalog dokumen final per modul plus unduh. Di produksi datanya lewat ETL ke ClickHouse dengan retensi 30 tahun."
          />
        </>}
      />
      <ListView
        id="catalog"
        rows={catalogRows(d)}
        fields={[
          {
            k: 'modul',
            label: 'Modul',
            type: 'enum',
            get: (e) => e.mod,
            order: ['PAT', 'Project Audit', 'RPM'],
            tone: (e) => e === 'PAT' ? 'blue' : e === 'Project Audit' ? 'teal' : 'amber',
          },
          { k: 'jenis', label: 'Jenis', type: 'enum', get: (e) => e.jenis },
          { k: 'nomor', label: 'Nomor', get: (e) => e.nomor },
          { k: 'judul', label: 'Judul', get: (e) => e.judul },
          { k: 'final', label: 'Final', type: 'date', get: (e) => e.at ? e.at.slice(0, 10) : null },
          { k: 'retensi', label: 'Retensi s.d.', type: 'number', get: (e) => e.keep },
        ]}
        noun={['final document', 'final documents']}
        rowKey={(e) => e.href}
        href={(e) => e.href}
        quick="modul"
        layout="rows"
        sort="final:desc"
        empty="Belum ada dokumen final."
        card={(e) => ({
          code: e.nomor,
          title: e.judul,
          icon: 'file',
          status: ['modul'],
          tags: ['jenis'],
          facts: [['Final', e.at ? formatDate(e.at.slice(0, 10)) : ''], ['Retensi s.d.', e.keep ? String(e.keep) : '']],
          note: '',
        })}
      />
    </div>
  )
}

let lastTrace: string | undefined

export function Trace() {
  const d = useData()
  const [selected, setSelected] = useState(lastTrace ?? d.kkpt[0]?.id)
  const select = (id: string) => {
    lastTrace = id
    setSelected(id)
  }
  const i = d.kkpt.find((e) => e.id === selected) ?? d.kkpt[0]
  const a = i ? traceChain(d, i) : []
  return (
    <div>
      <PageHeader
        kicker={KICKER}
        title="Traceability"
        sub={<>
          Follow one finding from business cycle to action plan, and back.
          {' '}
          <Gap
            ids="T-13"
            note="Ide dari proposal kita (Lampiran I layar 22), bukan permintaan BRD. Datanya sudah ada, layar ini cuma menyambungkannya."
          />
        </>}
      />
      <div className="flex flex-col gap-4">
        <Section title="Pilih temuan (Matriks Defisiensi)">
          <ChoiceGroup
            label="Finding"
            value={i?.id ?? ''}
            onChange={select}
            items={d.kkpt.map((e) => ({
              id: e.id,
              content: (
                <><b className="py-0 px-2 rounded-sm bg-brand-100 text-brand-600 font-normal">{e.id}</b>{' '}{e.name}</>
              ),
            }))}
          />
        </Section>
        {i
          ? (
            <>
              <Section title={`Rantai ${i.id}`}>
                <ol className="list-none m-0 p-0 grid grid-cols-[repeat(auto-fill,_minmax(180px,_1fr))] gap-4">
                  {a.map((e, t) => <ChainNode key={e.stage} node={e} last={t === a.length - 1} />)}
                </ol>
              </Section>
              <Section title="Rincian rantai">
                <DataTable
                  label="Rincian rantai"
                  rowKey={(e) => e.stage}
                  rows={a}
                  columns={[
                    { id: 'stage', header: 'Tahap', cell: (e) => e.stage },
                    {
                      id: 'code',
                      header: 'Kode',
                      nowrap: true,
                      cell: (e) => e.href && e.code ? <TextLink href={e.href}>{e.code}</TextLink> : e.code || '-',
                    },
                    { id: 'label', header: 'Uraian', cell: (e) => e.label || '-' },
                    {
                      id: 'status',
                      header: 'Status',
                      cell: (e) => e.status ? <StatusPill label={e.status} size="sm" /> : <Dash />,
                    },
                  ]}
                />
              </Section>
            </>
          )
          : <Section title="Belum ada Matriks Defisiensi"><p className="text-gray-700 m-0">-</p></Section>}
      </div>
    </div>
  )
}

function ChainNode({ node, last }: { node: ChainStep; last: boolean }) {
  const n = (
    <>
      <small className="text-14 leading-[20px] font-medium text-gray-700">{node.stage}</small>
      <b className={cx('text-14 leading-[20px] font-semibold tracking-[.03em]', node.href && 'text-brand-600')}>
        {node.code || '-'}
      </b>
      <span className="text-12 leading-[18px] text-gray-700 line-clamp-3">{node.label || 'Belum ada'}</span>
      {node.status && <span className="mt-auto pt-2"><StatusPill label={node.status} size="sm" /></span>}
    </>
  )
  return (
    <li className="relative flex">
      {node.href
        ? (
          <Link
            href={node.href}
            className={({ isHovered, isFocusVisible }) => cx(
              'flex-1 min-w-0 flex flex-col items-start gap-1 p-4 border rounded-xl bg-white text-ink no-underline outline-none',
              !node.code ? 'border-dashed' : 'border-solid',
              isHovered ? 'border-brand-300' : !node.code ? 'border-gray-300' : 'border-line',
              isFocusVisible && 'shadow-focus',
            )}
          >
            {n}
          </Link>
        )
        : (
          <div
            className={cx(
              'flex-1 min-w-0 flex flex-col items-start gap-1 p-4 border rounded-xl bg-white text-ink no-underline outline-none',
              !node.code ? 'border-dashed border-gray-300' : 'border-line',
            )}
          >
            {n}
          </div>
        )}{!last && <i aria-hidden className="absolute top-1/2 right-[calc(-1_*_16px)] w-4 h-0.5 bg-brand-300" />}
    </li>
  )
}

const ITGC_TONE: Record<string, 'green' | 'red'> = { Efektif: 'green', 'Tidak Efektif': 'red' }

export function Itgc() {
  const d = useData()
  const t = itgcCoverage(d)
  const n: Kpi[] = [
    ...ITGC_DOMAINS.map(([e, n]) => {
      const r = t.dom[e]
      return {
        label: n,
        value: r.ctls.length,
        tone: ITGC_TONE[r.status] ?? 'brand',
        foot: (
          <span className="inline-flex items-center gap-2 flex-wrap">
            <StatusPill label={r.status} size="sm" />
            {' '}
            <span className="text-gray-700">{r.ctls.length} kontrol ITGC</span>
          </span>
        ),
      }
    }),
    {
      label: 'Kontrol ICoFR bergantung ITGC',
      value: t.reliant.length,
      tone: 'amber',
      foot: <span className="text-gray-700">bergantung pada {ITGC_DOMAINS.length} domain ITGC</span>,
    },
  ]
  return (
    <div>
      <PageHeader
        kicker={KICKER}
        title="ITGC Linkage"
        sub={<>
          An automated or system-dependent ICoFR control can be relied on only when the ITGC over its application is effective.
          {' '}
          <Gap
            ids="T-12"
            note="Ide dari proposal kita (Lampiran I layar 21). BRD belum minta layar ini; pemetaan domain ITGC ke aplikasi masih asumsi kita."
          />
          {' '}
          <Illustrative>Pemetaan domain ilustrasi</Illustrative>
        </>}
      />
      <div className="flex flex-col gap-4">
        <KpiStrip label="ITGC domains" items={n} />
        <Section title="Cakupan ITGC per aplikasi">
          <DataTable
            label="Cakupan ITGC per aplikasi"
            rowKey={(e) => e}
            rows={t.appIds}
            columns={[
              {
                id: 'app',
                header: 'Aplikasi pendukung',
                cell: (e) => <><b>{t.appName(e)}</b><div className="text-gray-700">{e}</div></>,
              },
              ...ITGC_DOMAINS.map(([e, n]) => ({
                id: e,
                header: n,
                cell: (app: string) => t.covers(e, app)
                  ? <StatusPill label={t.dom[e].status} size="sm" />
                  : <span className="text-gray-700">Belum dipetakan</span>,
              })),
              {
                id: 'n',
                header: 'Kontrol ICoFR bergantung',
                align: 'end',
                cell: (e) => String(t.reliant.filter((n) => t.appsOf(n).includes(e)).length),
              },
            ]}
          />
        </Section>
        <Section title="Dampak ke kontrol ICoFR">
          <DataTable
            label="Dampak ke kontrol ICoFR"
            rowKey={(e) => e.id}
            rows={t.reliant}
            columns={[
              {
                id: 'ctl',
                header: 'Kontrol ICoFR',
                cell: (e) => <><TextLink href={`/icofr/ref/ctl/${e.id}`}>{e.id}</TextLink><div>{e.name}</div></>,
              },
              { id: 'nature', header: 'Sifat', cell: (e) => e.nature ?? '-' },
              { id: 'apps', header: 'Aplikasi', cell: (e) => t.appsOf(e).map(t.appName).join(', ') },
              { id: 'res', header: 'Hasil uji kontrol', cell: (t) => <StatusPill label={controlResult(d, t.id)} size="sm" /> },
              {
                id: 'rel',
                header: 'Keandalan',
                cell: (e) => {
                  const [n, r] = t.impact(e)
                  return <StatusPill label={n} tone={r} size="sm" />
                },
              },
            ]}
          />
        </Section>
      </div>
    </div>
  )
}

let lastQuery = 'q1'

function runQuery(d: Data, queryId: string) {
  const query = QUERIES.find((q) => q.id === queryId) ?? QUERIES[0]
  store.update((data) => {
    const log = data as QueryData
    const entries = log.queries ?? []
    log.queries = [
      ...entries,
      {
        id: `QRY-${String(entries.length + 1).padStart(3, '0')}`,
        at: nowStamp(),
        user: currentUser(data).name,
        role: currentRole(data),
        title: query.title,
      },
    ]
  })
  toast({
    tone: 'ok',
    title: 'Playground',
    message: `${query.run(d).length} rows. The query is logged in the audit trail.`,
    href: '/icofr/audit-trail',
    link: 'View audit trail',
  })
}

export function Playground() {
  const d = useData()
  const [selected, setSelected] = useState(lastQuery)
  const select = (id: string) => {
    lastQuery = id
    setSelected(id)
  }
  const i = QUERIES.find((e) => e.id === selected) ?? QUERIES[0]
  const a = i.run(d)
  const o = a[0]?.n || 1
  return (
    <div>
      <PageHeader
        kicker={KICKER}
        title="Playground"
        sub={<>
          Read-only queries over PAT, Project Audit and RPM data. Every query run is logged in the audit trail.
          {' '}
          <Gap
            ids="T-11"
            note="Diminta TOR (playground query data transaksional). Di produksi pakai PostgreSQL mirror, read only, ada batas resource. Di sini query-nya preset."
          />
        </>}
      />
      <div className="flex flex-col gap-4">
        <Section title="Pilih query">
          <ChoiceGroup label="Query" value={i.id} onChange={select} items={QUERIES.map((e) => ({ id: e.id, content: e.title }))} />
        </Section>
        <Section title={i.title}>
          <pre
            className="m-0 py-3 px-4 rounded-lg bg-canvas border border-line font-mono text-12 leading-[18px] whitespace-pre-wrap text-ink"
          >
            {i.sql}
          </pre>
          <div className="flex justify-end">
            <Button icon={<Icon name="right" size={18} />} onPress={() => runQuery(d, i.id)}>Run and log</Button>
          </div>
          <DataTable
            label={i.title}
            rowKey={(e) => e.k}
            rows={a}
            columns={[
              { id: 'k', header: i.head, cell: (e) => e.k },
              { id: 'n', header: 'Jumlah', align: 'end', cell: (e) => String(e.n) },
              {
                id: 'bar',
                header: (
                  <span className="absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap">
                    Share
                  </span>
                ),
                cell: (e) => (
                  <span className="block w-full min-w-30 h-1.5 rounded-full bg-canvas">
                    <span
                      className="block h-full rounded-full [background-image:linear-gradient(90deg,var(--color-brand-600),var(--color-sky-300))]"
                      style={{ width: `${Math.round(e.n / o * 100)}%` }}
                    />
                  </span>
                ),
              },
            ]}
          />
        </Section>
      </div>
    </div>
  )
}

