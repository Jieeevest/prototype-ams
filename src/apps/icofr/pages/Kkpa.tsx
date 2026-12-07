import { Fragment, useId, useState, type ReactNode } from 'react'
import { Link } from 'react-aria-components'
import { Navigate, useNavigate, useParams } from 'react-router'
import { store, useData, type Data } from '../data'
import type { Kkpa, Kke } from '../data/types'
import { SubHeading, fail, keyLabel, lockNote, pickColumn } from '../fieldwork'
import { TESTER_ONLY, canGenerateToe, controlOf, generateToe, generateToeFrom, isTester, mapaControlOf, nextKkeId } from '../kke'
import { todGateMessage, toeBlockReason, liniDisagreement } from '../kesiapan'
import { controlLineage, isKeyControl, names } from '../lookups'
import { kkpaOfMapa, mapaOfProject, useProjectFilter } from '../project'
import { MapaSegmentStatus } from './mapa/Kkpa'
import { ProposalNote } from '../../../components/review/Annotations'
import { Avatar } from '../../../components/ui/Avatar'
import { Button, LinkButton } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { DateRangeField } from '../../../components/ui/DateRangeField'
import { DetailPage, DocLink, LinkList, MutedText, NotFound, type LinkRow } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { EditText, SaveDraftButton } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { InfoGroup, InfoPair, InfoTile, InfoTiles, PeopleList, PeriodBar, breakSlashes } from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TextField } from '../../../components/ui/TextField'
import { simulated, toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { cx } from '../../../lib/cx'
import { saveDraft, useDraft } from '../../../lib/draft'
import { formatDate, nowStamp } from '../../../lib/format'
import { collection, currentRole, currentUser } from '../../../lib/store'
import { canSubmit, pushHistory, transition, type WfRecord } from '../../../lib/workflow'

type KkpaRecord = Kkpa & WfRecord

interface EvidenceRow {
  icon: string
  href?: string
  title: string
  sub?: string
}

function EvidenceList({ title, rows }: { title: string; rows: EvidenceRow[] }) {
  if (!rows.length) return null
  return (
    <section className="flex flex-col gap-1 p-4 bg-white border border-line rounded-2xl font-sans">
      <h2 className="m-0 pt-1 px-3 pb-2 text-14 leading-[24px] font-semibold text-ink">{title}</h2>
      {rows.map((row, i) => {
        const content = (
          <>
            <Icon name={row.icon} size={20} />
            <span className="flex flex-col min-w-0 wrap-anywhere">
              {row.sub
                ? (
                  <>
                    <b className="font-medium">{row.title}</b>
                    <small className="text-12 leading-[18px] text-gray-700">{row.sub}</small>
                  </>
                )
                : row.title}
            </span>
          </>
        )
        return row.href
          ? (
            <Link
              key={i}
              href={row.href}
              className={({ isHovered, isFocusVisible }) => cx(
                'flex items-center gap-3 min-h-9 py-2 px-3 rounded-lg text-14 no-underline outline-none',
                isHovered ? 'text-brand-600 bg-canvas' : 'text-ink',
                isFocusVisible && 'shadow-focus',
              )}
            >
              {content}
            </Link>
          )
          : (
            <span
              key={i}
              className="flex items-center gap-3 min-h-9 py-2 px-3 rounded-lg text-ink text-14 no-underline outline-none"
            >
              {content}
            </span>
          )
      })}
    </section>
  )
}

const kkesOf = (d: Data, kkpaId: string, kind?: string) => d.kke.filter((k) => k.kkpa === kkpaId && (!kind || k.kind === kind))

const activeOnly = (kkes: Kke[]) => kkes.filter((k) => k.status !== 'Canceled')

interface ChecklistRow {
  ctl: string
  st: string
  ok: boolean
  why: string
}

function checklistRows(d: Data, k: Kkpa): ChecklistRow[] {
  return k.controls.map((ctl) => {
    const st = k.ctlStatus[ctl] || 'New'
    const tod = activeOnly(kkesOf(d, k.id, 'ToD')).find((e) => e.ctl === ctl)
    const toe = activeOnly(kkesOf(d, k.id, 'ToE')).find((e) => e.ctl === ctl)
    const kkpts = d.kkpt.filter((t) => t.kkpa === k.id && t.ctl === ctl)
    let ok: boolean
    let why: string
    if (tod && tod.status === 'Approved' && tod.keyControl === 'Tidak') {
      ok = true
      why = 'Non-Key Control: walkthrough disetujui, tanpa ToE'
    } else if (st === 'ToE Approved') {
      const ineffective = toe?.hasil === 'Tidak Efektif'
      ok = !ineffective || kkpts.length > 0
      why = ok ? `ToE disetujui${ineffective ? '; tidak efektif, Matriks Defisiensi tersedia' : ''}` : 'ToE tidak efektif tetapi belum ada Matriks Defisiensi'
    } else if (tod && tod.status === 'Approved' && tod.hasil === 'Tidak Efektif') {
      ok = kkpts.length > 0
      why = ok ? 'ToD tidak efektif; Matriks Defisiensi tersedia' : 'ToD tidak efektif tetapi belum ada Matriks Defisiensi'
    } else {
      ok = false
      why = `Status kontrol ${st}: ToE belum disetujui`
    }
    return { ctl, st, ok, why }
  })
}

function generateTodKkes(d: Data, kkpaId: string, onlyCtl?: string) {
  const k = d.kkpa.find((x) => x.id === kkpaId)
  const refused: string[] = []
  if (!k || k.tipePengujian === 'DCP') return { created: [] as string[], refused }
  const hasTod = (ctl: string) => activeOnly(kkesOf(d, k.id, 'ToD')).some((e) => e.ctl === ctl)
  const created = (onlyCtl ? [onlyCtl] : k.controls)
    .filter((ctl) => (k.ctlStatus[ctl] || 'New') === 'New' && !hasTod(ctl))
    .filter((ctl) => {
      const why = todGateMessage(d, k.mapa, ctl)
      if (why) refused.push(why)
      return !why
    })
    .map((ctl) => {
      const id = nextKkeId(d, 'ToD')
      const kke: Kke = {
        id,
        kind: 'ToD',
        kkpa: k.id,
        ctl,
        ata: String(mapaControlOf(d, k, ctl).auditor || k.ata),
        keyControl: 'Ya',
        points: ['', '', '', '', '', ''],
        sample: 1,
        walkthrough: '',
        hasil: 'Belum Diuji',
        status: 'New',
        step: -1,
        history: [],
        docs: [],
        toeGenerated: 'Tidak',
      }
      if (k.tipePengujian === 'Remediasi') {
        const kkptId = (k.remediasi as Record<string, string> | undefined)?.[ctl]
        const kkpt = d.kkpt.find((t) => t.id === kkptId)
        const recs = (d.rekomendasi ?? []).filter((r) => r.kkpt === kkptId)
        kke.rem = {
          kkpt: kkptId,
          observasi: kkpt?.kondisi ?? '',
          rekomendasi: recs.map((r) => r.uraian).join(' '),
          status: '',
          bukti: '',
          kesimpulan: '',
        }
      }
      d.kke.push(kke)
      k.ctlStatus[ctl] = 'WP Generated'
      return id
    })
  return { created, refused }
}

const dcpSeed = () => ({
  laporan: [
    {
      id: 'LK-Q3',
      nama: 'Laporan Keuangan Konsolidasian Triwulan III 2027',
      pjd: 'Finance & Management Accounting Group',
    },
    { id: 'LK-FY', nama: 'Laporan Keuangan Konsolidasian Tahunan 2027', pjd: 'Finance & Management Accounting Group' },
    { id: 'LT-FY', nama: 'Laporan Tahunan 2027', pjd: 'Corporate Secretary' },
  ],
  kontributor: [
    { unit: 'Divisi Akuntansi Keuangan', checklist: '', subsertifikasi: '' },
    { unit: 'Divisi Manajemen Risiko Kredit', checklist: '', subsertifikasi: '' },
    { unit: 'Divisi Treasury', checklist: '', subsertifikasi: '' },
  ],
  cells: {},
})

function generateDcpToeKkes(d: Data, kkpaId: string): string[] {
  const k = d.kkpa.find((x) => x.id === kkpaId)
  if (!k || k.tipePengujian !== 'DCP') return []
  const hasToe = (ctl: string) => activeOnly(kkesOf(d, k.id, 'ToE')).some((e) => e.ctl === ctl)
  return k.controls
    .filter((ctl) => (k.ctlStatus[ctl] || 'New') === 'New' && !hasToe(ctl))
    .map((ctl) => {
      const id = generateToe(d, k.id, ctl, String(mapaControlOf(d, k, ctl).auditor || k.ata), {
        dcp: dcpSeed(),
        sumberPopulasi: 'Report Sistem',
      } as Partial<Kke>)
      k.ctlStatus[ctl] = 'WP Generated'
      return id
    })
}

const toTime = (at: string) => Date.parse(at.length > 10 ? at.replace(' ', 'T') : `${at}T00:00`)

const DAY = 864e5

interface TimeRange {
  from: number
  to: number
}

function targetRange(d: Data, k: Kkpa): TimeRange | undefined {
  if (k.periodeAwal && k.periodeAkhir) return { from: toTime(k.periodeAwal), to: toTime(k.periodeAkhir) + DAY }
  const word = (k.periode.split(' ')[0] ?? '').toLowerCase()
  const milestones = (d.mapa.find((m) => m.id === k.mapa)?.milestones ?? []).filter(
    (m) => m.start && m.end && /^Pengujian Efektivitas/.test(m.name) && m.name.toLowerCase().includes(word),
  )
  if (milestones.length) {
    return { from: Math.min(...milestones.map((m) => toTime(m.start))), to: Math.max(...milestones.map((m) => toTime(m.end))) + DAY }
  }
}

interface Span {
  kind: 'work' | 'wait'
  from: number
  to: number
}

type ClockState = 'idle' | 'work' | 'wait' | 'done'

interface Clock {
  state: ClockState
  start?: number
  end?: number
  spans: Span[]
  workMs: number
  waitMs: number
  target?: TimeRange
}

function clockOf(d: Data, k: Kkpa, now = Date.now()): Clock {
  const marks = (k.history ?? []).map((h) => ({ t: toTime(h.at), a: h.action }))
  const childTimes = kkesOf(d, k.id).flatMap((e) => (e.history ?? []).map((h) => toTime(h.at)))
  const all = [...marks.map((m) => m.t), ...childTimes].filter((t) => !Number.isNaN(t))
  const target = targetRange(d, k)
  if (!all.length) return { state: 'idle', spans: [], workMs: 0, waitMs: 0, target }
  const end0 = Math.max(now, ...all)
  const start = Math.min(...all)
  const spans: Span[] = []
  let kind: Span['kind'] = 'work'
  let from = start
  let finished: number | undefined
  for (const m of [...marks].sort((a, b) => a.t - b.t)) {
    const next: Span['kind'] = /^Submit/.test(m.a) ? 'wait' : /^(Reject|Reset)/.test(m.a) ? 'work' : kind
    if (next !== kind) {
      spans.push({ kind, from, to: m.t })
      kind = next
      from = m.t
    }
  }
  if (k.status === 'Approved') finished = Math.max(from, ...marks.map((m) => m.t))
  spans.push({ kind, from, to: finished ?? end0 })
  const sum = (x: Span['kind']) => spans.filter((s) => s.kind === x).reduce((acc, s) => acc + (s.to - s.from), 0)
  return {
    state: finished ? 'done' : kind,
    start,
    end: finished ?? end0,
    spans,
    workMs: sum('work'),
    waitMs: sum('wait'),
    target,
  }
}

interface ClockEvent {
  t: number
  user: string
  action: string
  rec: string
}

function clockEvents(d: Data, k: Kkpa): ClockEvent[] {
  const kkes = kkesOf(d, k.id)
  const fromHistory = (rec: { id: string; history?: Array<{ at: string; user: string; action: string }> }) =>
    (rec.history ?? []).map((h) => ({ t: toTime(h.at), user: h.user, action: h.action, rec: rec.id }))
  const ids = new Set([k.id, ...kkes.map((e) => e.id)])
  const comments = (d.comments ?? []).filter((c) => ids.has(c.rec)).map((c) => ({
    t: toTime(c.at),
    user: c.user,
    action: `Catatan di ${c.seg}`,
    rec: c.rec,
  }))
  const sessions = (k.timesheet?.entries ?? []).map((e) => ({
    t: toTime(e.start),
    user: e.by,
    action: e.note || 'Sesi kerja',
    rec: k.id,
  }))
  return [
    fromHistory(k),
    ...kkes.map(fromHistory),
    ...d.kkpt.filter((t) => t.kkpa === k.id).map(fromHistory),
    comments,
    sessions,
  ].flat().filter((e) => !Number.isNaN(e.t)).sort((a, b) => b.t - a.t)
}

const durationLabel = (ms: number) => ms < DAY ? `${Math.max(0, Math.round(ms / 36e5))} jam` : `${Math.round(ms / DAY)} hari`

const pad2 = (n: number) => String(n).padStart(2, '0')

const dayKey = (ms: number) => {
  const t = new Date(ms)
  return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`
}

const CLOCK_STATE: Record<ClockState, { label: string; dot: string }> = {
  idle: { label: 'Belum dimulai', dot: 'idle' },
  work: { label: 'Berjalan', dot: 'work' },
  wait: { label: 'Dijeda, menunggu persetujuan', dot: 'wait' },
  done: { label: 'Selesai', dot: 'done' },
}

type DueTone = 'good' | 'warn' | 'bad'

function dueOf(c: Clock): { text: string; tone: DueTone | undefined } | undefined {
  if (!c.target) return
  const left = Math.round((Date.parse(dayKey(c.target.to - DAY)) - Date.parse(dayKey(c.end ?? Date.now()))) / DAY)
  return left < 0
    ? { text: `Lewat ${-left} hari`, tone: 'bad' }
    : c.state === 'done'
      ? { text: 'Tepat waktu', tone: 'good' }
      : { text: `Sisa ${left} hari`, tone: left <= 7 ? 'warn' : undefined }
}

const SWATCH_CLASS: Record<string, string> = { work: 'bg-brand-600', wait: 'bg-amber-400', late: 'bg-red-500' }

const DOT_CLASS: Record<string, string> = {
  idle: 'bg-gray-400',
  work: 'bg-brand-600 shadow-[0_0_0_3px_var(--color-brand-100)]',
  wait: 'bg-amber-400',
  done: 'bg-green-500',
}

const TONE_CLASS: Record<DueTone, string> = { good: 'text-green-500', warn: 'text-amber-400', bad: 'text-red-500' }

function ClockPanel({ d, k }: { d: Data; k: Kkpa }) {
  const [open, setOpen] = useState(false)
  const clock = clockOf(d, k)
  const events = clockEvents(d, k)
  const state = CLOCK_STATE[clock.state]
  const due = dueOf(clock)
  const bodyId = useId()
  return (
    <section
      aria-label="Waktu Pengerjaan"
      className="flex flex-col mb-4 p-1 rounded-2xl border border-line bg-white font-sans"
    >
      <header
        className="flex flex-wrap items-center gap-2 min-h-13 px-4 rounded-xl border border-line bg-white shadow-card text-gray-700 cursor-pointer"
        onClick={(e) => {
          const hit = (e.target as HTMLElement).closest('button, a, [role="button"]')
          if (!hit || hit.hasAttribute('data-clock-toggle')) setOpen((v) => !v)
        }}
      >
        <Icon name="clock" size={18} />
        <h2 className="m-0 text-14 leading-[20px] font-semibold text-ink whitespace-nowrap">Waktu Pengerjaan</h2>
        <button
          type="button"
          data-clock-toggle
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex flex-wrap items-center justify-end max-[640px]:justify-start gap-x-4 gap-y-1 grow shrink basis-0 max-[640px]:basis-full min-w-0 py-2 px-0 border-0 font-sans cursor-pointer outline-none rounded-lg bg-transparent focus-visible:bg-canvas"
        >
          <span
            className={cx(
              'py-0 px-2 rounded-lg text-white text-14 leading-[24px] font-semibold tabular-nums whitespace-nowrap',
              clock.state === 'work' ? 'bg-brand-600' : 'bg-ink',
            )}
          >
            {clock.state === 'idle' ? '0 hari' : durationLabel(clock.workMs)}
          </span>
          <span
            className="inline-flex items-center gap-1.5 text-12 leading-[18px] font-medium text-ink whitespace-nowrap"
          >
            <i className={cx('w-2 h-2 rounded-full', DOT_CLASS[state.dot])} aria-hidden />
            {state.label}
          </span>
          {due && (
            <span
              className={cx('text-12 leading-[18px] font-semibold whitespace-nowrap', due.tone ? TONE_CLASS[due.tone] : 'text-ink')}
            >
              {due.text}
            </span>
          )}
          <span
            className={cx(
              'grid place-items-center text-gray-700 transition-[transform] duration-200 ease-standard',
              open && '[transform:rotate(180deg)]',
            )}
            aria-hidden
          >
            <Icon name="chev" size={18} />
          </span>
        </button>
      </header>
      {open && (
        <div id={bodyId} className="flex flex-col gap-4 pt-5 px-4 pb-4">
          {clock.start && clock.end
            ? <ClockTimeline clock={clock} start={clock.start} end={clock.end} />
            : (
              <p className="m-0 text-14 leading-[20px] text-gray-700">
                Mulai otomatis saat KKE pertama dikerjakan, tanpa perlu menekan tombol.
              </p>
            )}
          <ClockStats clock={clock} />
          <ActivityMap clock={clock} events={events} />
        </div>
      )}
    </section>
  )
}

interface StatRow {
  label: string
  value: string
  swatch?: string
  tone?: DueTone
}

function ClockStats({ clock }: { clock: Clock }) {
  const late = clock.target && clock.end && clock.end > clock.target.to ? clock.end - clock.target.to : 0
  const due = dueOf(clock)
  const rows: StatRow[] = [
    { label: 'Pengerjaan', value: durationLabel(clock.workMs), swatch: 'work' },
    ...(clock.waitMs > 0 ? [{ label: 'Menunggu persetujuan', value: durationLabel(clock.waitMs), swatch: 'wait' }] : []),
    ...(late > 0 ? [{ label: 'Melewati target', value: durationLabel(late), swatch: 'late' }] : []),
    ...(clock.target ? [{ label: 'Target selesai', value: formatDate(dayKey(clock.target.to - DAY)) }] : []),
    ...(due && !late
      ? [{ label: clock.state === 'done' ? 'Terhadap target' : 'Sisa waktu', value: due.text, tone: due.tone }]
      : []),
  ]
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,_minmax(150px,_1fr))] gap-2 m-0">
      {rows.map((row) => (
        <div key={row.label} className="flex flex-col gap-0.5 py-2 px-3 rounded-xl bg-canvas">
          <dt className="inline-flex items-center gap-1.5 text-12 leading-[18px] text-gray-700">
            {row.swatch && <i className={cx('w-2 h-2 rounded-full', SWATCH_CLASS[row.swatch])} aria-hidden />}{row.label}
          </dt>
          <dd className={cx('m-0 text-14 leading-[20px] font-semibold tabular-nums', row.tone ? TONE_CLASS[row.tone] : 'text-ink')}>
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

const WEEKDAYS = ['Sen', '', 'Rab', '', 'Jum', '', '']

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

const LEVELS = ['l0', 'l1', 'l2', 'l3', 'l4']

const LEVEL_CLASS: Record<string, string> = {
  l0: 'bg-line',
  l1: 'bg-brand-300',
  l2: 'bg-brand-500',
  l3: 'bg-brand-600',
  l4: 'bg-brand-800',
}

const levelOf = (n: number) => LEVELS[Math.min(n, 4)]

const weekStart = (ms: number) => {
  const t = new Date(ms)
  t.setHours(0, 0, 0, 0)
  t.setDate(t.getDate() - (t.getDay() + 6) % 7)
  return t.getTime()
}

interface HeatDay {
  key: string
  n: number
  out: boolean
}

function ActivityMap({ clock, events }: { clock: Clock; events: ClockEvent[] }) {
  const times = events.map((e) => e.t)
  const first = Math.min(clock.target?.from ?? 1 / 0, clock.start ?? 1 / 0, ...times)
  const last = Math.max(clock.target?.to ?? 0, clock.end ?? 0, ...times)
  const latest = events[0]
  if (!Number.isFinite(first) || !latest) return null
  const perDay = new Map<string, number>()
  for (const t of times) perDay.set(dayKey(t), (perDay.get(dayKey(t)) ?? 0) + 1)
  const weeks: Array<{ start: number; days: HeatDay[] }> = []
  for (let start = weekStart(first); start <= last; start += 7 * DAY) {
    weeks.push({
      start,
      days: Array.from({ length: 7 }, (_, i) => {
        const day = new Date(start).setDate(new Date(start).getDate() + i)
        return { key: dayKey(day), n: perDay.get(dayKey(day)) ?? 0, out: day < weekStart(first) || day > last }
      }),
    })
  }
  const activeDays = perDay.size
  return (
    <div className="grid grid-cols-[minmax(0,_1fr)_minmax(200px,_260px)] max-[760px]:grid-cols-[1fr] gap-2">
      <div className="flex flex-col gap-2 min-w-0 p-3 rounded-xl border border-line overflow-x-auto">
        <span className="inline-flex items-center gap-1.5 text-12 leading-[18px] text-gray-700">
          Aktivitas · {events.length} perubahan dalam {activeDays} hari
        </span>
        <div
          className="grid justify-start gap-[3px] text-10 leading-[12px] text-gray-700"
          style={{ gridTemplateColumns: `auto repeat(${weeks.length}, 12px)` }}
          role="img"
          aria-label={`${events.length} perubahan dalam ${activeDays} hari`}
        >
          <span />
          {weeks.map((w, i) => {
            const month = new Date(w.start + 6 * DAY).getMonth()
            const prev = i ? new Date(weeks[i - 1].start + 6 * DAY).getMonth() : -1
            return <span key={w.start} className="whitespace-nowrap overflow-visible w-3">{month === prev ? '' : MONTHS[month]}</span>
          })}
          {WEEKDAYS.map((label, row) => (
            <Fragment key={row}>
              <span className="pr-2">{label}</span>
              {weeks.map((w) => {
                const day = w.days[row]
                return (
                  <span
                    key={day.key}
                    title={day.out ? undefined : `${day.n} perubahan, ${formatDate(day.key)}`}
                    className={cx('block w-3 h-3 rounded-[3px]', day.out && 'bg-transparent', !day.out && LEVEL_CLASS[levelOf(day.n)])}
                  />
                )
              })}
            </Fragment>
          ))}
        </div>
        <span className="flex items-center justify-end gap-[3px] text-12 leading-[18px] text-gray-700">
          Sedikit{LEVELS.map((l) => <i key={l} className={cx('block w-3 h-3 rounded-[3px]', LEVEL_CLASS[l])} aria-hidden />)}Banyak
        </span>
      </div>
      <div className="flex flex-col gap-2 p-3 rounded-xl bg-canvas">
        <span className="inline-flex items-center gap-1.5 text-12 leading-[18px] text-gray-700">Terakhir diubah</span>
        <span className="flex items-start gap-2 min-w-0">
          <Avatar name={latest.user} size="sm" />
          <span className="flex flex-col min-w-0">
            <b className="m-0 text-14 leading-[20px] font-semibold text-ink tabular-nums">{latest.user}</b>
            <span className="inline-flex items-center gap-1.5 text-12 leading-[18px] text-gray-700">
              {latest.action} · {latest.rec}
            </span>
            <span className="inline-flex items-center gap-1.5 text-12 leading-[18px] text-gray-700">
              {`${formatDate(dayKey(latest.t))}, ${new Date(latest.t).toTimeString().slice(0, 5)}`}
            </span>
          </span>
        </span>
      </div>
    </div>
  )
}

function ClockTimeline({ clock, start, end }: { clock: Clock; start: number; end: number }) {
  const target = clock.target?.to
  const total = Math.max(end, target ?? end)
  const pct = (ms: number) => `${(ms - start) / (total - start || 1) * 100}%`
  const bars = clock.spans.flatMap((s) => target && s.from < target && s.to > target
    ? [{ ...s, to: target, late: false }, { ...s, from: target, late: true }]
    : [{ ...s, late: !!target && s.from >= target }])
  const endLabel = clock.state === 'done' ? `Disetujui ${formatDate(dayKey(end))}` : `Hari ini, ${formatDate(dayKey(end))}`
  return (
    <div className="flex flex-col gap-2">
      <div
        className="relative h-2 rounded-full bg-line"
        role="img"
        aria-label={`Pengerjaan ${durationLabel(clock.workMs)}, menunggu persetujuan ${durationLabel(clock.waitMs)}`}
      >
        {bars.map((b, i) => (
          <span
            key={i}
            className={cx(
              'absolute top-0 bottom-0 rounded-full',
              !(b.kind === 'wait') && !b.late ? 'bg-brand-600' : !(b.kind === 'wait') && b.late ? 'bg-red-500' : b.kind === 'wait' && 'bg-amber-400',
            )}
            style={{ left: pct(b.from), width: `max(3px, calc(${pct(b.to)} - ${pct(b.from)}))` }}
          />
        ))}{target && (
          <span
            className="absolute -top-1 -bottom-1 w-0.5 -ml-px rounded-full bg-ink"
            style={{ left: pct(target) }}
            aria-hidden
          />
        )}
      </div>
      <div className="flex justify-between gap-4 text-12 leading-[18px] text-gray-700 tabular-nums">
        <span>Mulai {formatDate(dayKey(start))}</span>
        <span>{target && target > end ? `Target ${formatDate(dayKey(target - DAY))}` : endLabel}</span>
      </div>
    </div>
  )
}

interface InfoSummaryData {
  nomor: string
  status: string
  mapa?: { id: string; nomor: string; name: string }
  tipe: string
  periode: string
  awal?: string
  akhir?: string
  lead: string
  ma: string
  members: string[]
  controls: number
  keys: number
  uraian: string
}

function InfoSummary({ f }: { f: InfoSummaryData }) {
  return (
    <div className="flex flex-col gap-4 font-sans">
      <InfoTiles>
        <InfoTile
          icon="file"
          label="Nomor KKPA"
          value={<span className="font-sans tabular-nums">{breakSlashes(f.nomor)}</span>}
          sub={<StatusPill label={f.status} size="sm" />}
        />
        <InfoTile
          icon="nv-memo"
          label="MAPA"
          value={f.mapa ? <DocLink href={`/icofr/mapa/${f.mapa.id}`}>{breakSlashes(f.mapa.nomor)}</DocLink> : '-'}
          sub={f.mapa?.name}
        />
        <InfoTile icon="nv-test" label="Tipe pengujian" value={f.tipe} sub={f.periode} />
        <InfoTile
          icon="shield"
          label="Kontrol"
          value={`${f.controls} control${f.controls === 1 ? '' : 's'}`}
          sub={`${f.keys} key control${f.keys === 1 ? '' : 's'}`}
        />
      </InfoTiles>
      <InfoPair>
        <InfoGroup label="Tim audit">
          <PeopleList
            list={[
              ...(f.ma && f.ma !== '-' ? [{ name: f.ma, role: 'Manajer Audit' }] : []),
              { name: f.lead, role: 'Ketua Tim Audit' },
              ...f.members.map((name) => ({ name, role: 'Anggota Tim Audit' })),
            ]}
          />
        </InfoGroup>
        <InfoGroup label="Periode penugasan">
          <PeriodBar start={f.awal} end={f.akhir} unset="Not set yet. The KTA fills it in while the KKPA is New." />
        </InfoGroup>
      </InfoPair>
      {f.uraian && (
        <InfoGroup label="Uraian KKPA">
          <p className="m-0 max-w-[80ch] text-14 leading-[20px] text-ink">{f.uraian}</p>
        </InfoGroup>
      )}
    </div>
  )
}

interface ProgressRow {
  label: string
  ok: number
  bad: number
}

function ProgressSummary({ total, rows }: { total: number; rows: ProgressRow[] }) {
  return (
    <div className="grid grid-cols-[160px_minmax(0,_1fr)] max-[640px]:grid-cols-[1fr] items-center gap-4 font-sans">
      <div className="flex flex-col pr-6 border-r max-[640px]:border-r-0 border-r-line">
        <b className="text-24 leading-[32px] font-semibold text-ink tabular-nums">{total}</b>
        <span className="text-12 leading-[18px] text-gray-700">key controls in scope</span>
      </div>
      <div className="flex flex-col gap-4">
        {rows.map((row) => {
          const open = Math.max(0, total - row.ok - row.bad)
          return (
            <div
              key={row.label}
              className="grid grid-cols-[40px_minmax(0,_1fr)_auto] max-[640px]:grid-cols-[40px_minmax(0,_1fr)] items-center gap-[4px_16px]"
            >
              <span className="text-14 leading-[20px] font-medium text-ink">{row.label}</span>
              <div
                className="flex gap-0.5 h-2.5 rounded-full overflow-hidden bg-line"
                role="img"
                aria-label={`${row.label}: ${row.ok} efektif, ${row.bad} tidak efektif, ${open} belum selesai`}
              >
                {row.ok > 0 && <span className="basis-0 bg-green-500" style={{ flexGrow: row.ok }} />}{row.bad > 0 && (
                  <span className="basis-0 bg-red-500" style={{ flexGrow: row.bad }} />
                )}{open > 0 && <span className="basis-0 bg-line-strong" style={{ flexGrow: open }} />}
              </div>
              <span
                className="flex flex-wrap gap-4 col-[auto] max-[640px]:col-[2] text-12 leading-[18px] text-gray-700 tabular-nums"
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <i className="w-2 h-2 rounded-full bg-green-500" />
                  {row.ok}
                  {' '}Efektif
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <i className="w-2 h-2 rounded-full bg-red-500" />
                  {row.bad}
                  {' '}Tidak Efektif
                </span>
                {open > 0 && (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <i className="w-2 h-2 rounded-full bg-line-strong" />
                    {open}
                    {' '}open
                  </span>
                )}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

type KkpaDialog = 'submit' | 'rm'

export function KkpaDetail() {
  const { id } = useParams()
  const d = useData()
  const navigate = useNavigate()
  const k = collection<KkpaRecord>(d, 'kkpa').find((x) => x.id === id)
  const dr = useDraft(k)
  const [dialog, setDialog] = useState<KkpaDialog | null>(null)
  if (!k) return <NotFound what="KKPA" back="/icofr/kkpa" />
  const n = names(d)
  const role = currentRole(d)
  const tester = isTester(d)
  const edit = canSubmit(d, 'kkpa', k)
  const mapa = d.mapa.find((m) => m.id === k.mapa)
  const tods = activeOnly(kkesOf(d, k.id, 'ToD'))
  const toes = activeOnly(kkesOf(d, k.id, 'ToE'))
  const countOf = (kkes: Kke[], hasil: string) => kkes.filter((e) => e.hasil === hasil).length
  const ownerOf = (ctl: string) => controlOf(d, ctl)?.owner ?? '-'
  const stepDef = k.step >= 0 ? d.workflows.kkpa.steps[k.step] : undefined
  const submitted = (k.history ?? []).find((h) => /^Submit/.test(h.action))
  const dcp = k.tipePengujian === 'DCP'
  const manager = mapa?.ma ? n.user(String(mapa.ma)) : '-'
  const members = [k.ata, ...k.controls.map((c) => mapaControlOf(d, k, c).auditor)]
    .filter((u, i, all): u is string => !!u && all.indexOf(u) === i)
    .map((u) => n.user(u))
  const keyCount = k.controls.filter((c) => isKeyControl(controlOf(d, c)?.key)).length
  const save = () => {
    saveDraft('kkpa', k.id, dr.draft, undefined, 'KKPA draft saved.')
    dr.clear()
  }
  const generateTod = () => {
    if (!tester) return fail(TESTER_ONLY)
    if (dcp) return fail('A DCP KKPA has no ToD: use Generate WP TOE.')
    if (!k.ktaReview) return fail('The KTA reviews the team and scope first (Informasi, Reviu awal KTA).')
    let created: string[] = []
    let refused: string[] = []
    store.update((data) => {
      ;({ created, refused } = generateTodKkes(data, k.id))
    })
    if (refused.length)
      toast({ tone: 'err', title: `${refused.length} control tidak bisa di-generate ToD`, message: refused.join(' ') })
    if (!created.length) return refused.length ? undefined : fail('No control with status New is without a ToD KKE.')
    toast({ tone: 'ok', message: `ToD KKE created: ${created.join(', ')}.` })
    if (created.length === 1) navigate(`/icofr/kke/${created[0]}`)
  }
  const generateToeKke = () => {
    if (!tester) return fail(TESTER_ONLY)
    if (dcp) {
      if (!k.ktaReview) return fail('The KTA reviews the team and scope first (Informasi, Reviu awal KTA).')
      let created: string[] = []
      store.update((data) => {
        created = generateDcpToeKkes(data, k.id)
      })
      if (!created.length) return fail('No control with status New is without a ToE KKE.')
      toast({ tone: 'ok', message: `ToE KKE created: ${created.join(', ')}.` })
      if (created.length === 1) navigate(`/icofr/kke/${created[0]}`)
      return
    }
    const eligible = tods.filter((e) => canGenerateToe(e))
    if (!eligible.length) {
      const reasons = tods.filter((e) => e.toeGenerated !== 'Ya').map((e) => `${e.ctl}: ToE tidak dilakukan. ${toeBlockReason(e)}`)
      return fail(reasons.length ? reasons.join(' ') : 'No approved ToD KKE qualifies for Generate WP TOE yet.')
    }
    let created: string[] = []
    store.update((data) => {
      created = eligible.map((e) => generateToeFrom(data, e.id)!)
    })
    toast({ tone: 'ok', message: `ToE KKE created: ${created.join(', ')}.` })
    if (created.length === 1) navigate(`/icofr/kke/${created[0]}`)
  }
  const review = k.ktaReview
    ? <Callout tone="ok">Reviu awal KTA selesai: {k.ktaReview.by}, {k.ktaReview.at}.</Callout>
    : (
      <Callout tone="warn">
        Reviu awal KTA: periksa tim (KTA, MA, ATA) dan ruang lingkup, hapus kontrol yang tidak diuji dengan Remove Control, lalu tandai selesai. Kertas kerja baru dapat dibuat setelahnya.{' '}{role ===
          'KTA' && (
          <Button
            size="sm"
            variant="secondary"
            onPress={() => {
              if (role !== 'KTA') return fail('The KTA does the opening review. Switch role in the top bar.')
              store.update((data) => {
                const rec = data.kkpa.find((x) => x.id === k.id)!
                rec.ktaReview = { by: currentUser(data).name, at: nowStamp() }
                pushHistory(data, rec, 'Reviu awal KTA', 'Tim dan ruang lingkup diperiksa')
              })
              toast({ tone: 'ok', message: 'Opening review recorded. The team can generate the working papers.' })
            }}
          >
            Selesai reviu awal
          </Button>
        )}
      </Callout>
    )
  const infoFields = edit
    ? (
      <FieldGrid
        fields={[
          { label: 'Nomor MAPA', value: mapa ? <DocLink href={`/icofr/mapa/${mapa.id}`}>{mapa.nomor}</DocLink> : k.mapa },
          { label: 'Status KKPA', value: <StatusPill label={k.status} /> },
          { label: 'Nomor KKPA', value: k.nomor },
          { label: 'Nama KTA', value: n.user(k.kta) },
          { label: 'Manajer Audit', value: manager },
          { label: 'Anggota Tim Audit', value: members.join(', ') },
          { label: 'Tipe Pengujian', full: true, value: <>{k.tipePengujian}{' '}<MutedText>{k.periode}</MutedText></> },
          {
            label: 'Periode Penugasan',
            full: true,
            value: (
              <DateRangeField
                label="Periode Penugasan"
                labelHidden
                value={{ start: String(dr.get('periodeAwal') ?? ''), end: String(dr.get('periodeAkhir') ?? '') }}
                onChange={(v) => {
                  dr.set('periodeAwal', v.start)
                  dr.set('periodeAkhir', v.end)
                }}
              />
            ),
          },
          {
            label: 'Uraian KKPA',
            full: true,
            value: (
              <EditText
                edit={edit}
                rows={2}
                label="Uraian KKPA"
                value={dr.get('uraian')}
                onChange={(v) => dr.set('uraian', v)}
              />
            ),
          },
        ]}
      />
    )
    : (
      <InfoSummary
        f={{
          nomor: k.nomor,
          status: k.status,
          mapa: mapa && { id: mapa.id, nomor: mapa.nomor, name: mapa.name },
          tipe: k.tipePengujian,
          periode: k.periode,
          awal: k.periodeAwal,
          akhir: k.periodeAkhir,
          lead: n.user(k.kta),
          ma: manager,
          members: members.filter((m) => m !== n.user(k.kta)),
          controls: k.controls.length,
          keys: keyCount,
          uraian: k.uraian,
        }}
      />
    )
  const remediasi = k.remediasi as Record<string, string> | undefined
  const controlList = (
    <LinkList
      empty="No control in this KKPA yet."
      rows={k.controls.map((c): LinkRow => {
        const ctl = controlOf(d, c)
        const lineage = controlLineage(d, c)
        return {
          key: c,
          icon: 'shield',
          id: c,
          title: ctl?.name ?? c,
          href: `/icofr/ref/ctl/${c}`,
          meta: [
            remediasi?.[c] && `Remediasi ${n.kkptNo(remediasi[c])}`,
            lineage.sc?.name,
            `Owner ${ownerOf(c)}`,
            mapaControlOf(d, k, c).contributor && `Pelaksana ${mapaControlOf(d, k, c).contributor}`,
            `Auditor ${n.user(String(mapaControlOf(d, k, c).auditor || k.ata))}`,
          ],
          side: (
            <>
              {isKeyControl(ctl?.key) && <StatusPill label="Key control" tone="grey" size="sm" />}
              <StatusPill label={k.ctlStatus[c] || 'New'} size="sm" />
            </>
          ),
        }
      })}
    />
  )
  const hasilTone = (hasil: string) => hasil === 'Efektif' ? 'ok' : hasil === 'Tidak Efektif' ? 'bad' : undefined
  const todList = (
    <LinkList
      empty="No ToD KKE yet. Use Generate Testing Working Paper."
      rows={kkesOf(d, k.id, 'ToD').map((e): LinkRow => ({
        key: e.id,
        icon: 'nv-test',
        id: `${e.id} · ${e.ctl}`,
        title: controlOf(d, e.ctl)?.name ?? e.ctl,
        href: `/icofr/kke/${e.id}`,
        tone: hasilTone(e.hasil),
        meta: [
          `Auditor ${n.user(e.ata)}`,
          `Owner ${ownerOf(e.ctl)}`,
          keyLabel(e.keyControl),
          e.toeGenerated === 'Ya' && 'ToE generated',
        ],
        side: <>{e.hasil && <StatusPill label={e.hasil} size="sm" />}<StatusPill label={e.status} size="sm" /></>,
      }))}
    />
  )
  const toeList = (
    <LinkList
      empty="No ToE KKE yet. Use Generate WP TOE once a ToD is approved."
      rows={kkesOf(d, k.id, 'ToE').map((e): LinkRow => ({
        key: e.id,
        icon: 'nv-test',
        id: `${e.id} · ${e.ctl}`,
        title: controlOf(d, e.ctl)?.name ?? e.ctl,
        href: `/icofr/kke/${e.id}`,
        tone: hasilTone(e.hasil),
        meta: [`Auditor ${n.user(e.ata)}`, `Owner ${ownerOf(e.ctl)}`],
        side: <>{e.hasil && <StatusPill label={e.hasil} size="sm" />}<StatusPill label={e.status} size="sm" /></>,
      }))}
    />
  )
  const todCount = kkesOf(d, k.id, 'ToD').length
  const toeCount = kkesOf(d, k.id, 'ToE').length
  const evidence: EvidenceRow[] = kkesOf(d, k.id).flatMap((e) => (e.docs ?? []).map((doc) => ({
    icon: 'link',
    href: `/icofr/kke/${e.id}`,
    title: doc,
    sub: `${e.id} · ${e.ctl}`,
  })))
  const linked: EvidenceRow[] = [
    ...(mapa ? [{ icon: 'file', href: `/icofr/mapa/${mapa.id}`, title: mapa.nomor, sub: mapa.name }] : []),
    ...(d.meetings ?? []).filter((m) => m.mapa === k.mapa).map((m) => ({
      icon: 'users',
      href: `/icofr/meeting/${m.id}`,
      title: `${m.id} · ${formatDate(m.tanggal)}`,
      sub: m.judul,
    })),
    ...d.kkpt.filter((t) => t.kkpa === k.id).map((t) => ({
      icon: 'search',
      href: `/icofr/kkpt/${t.id}`,
      title: `${t.nomor} · ${t.kategori}`,
      sub: t.name,
    })),
    ...d.kkpe.filter((p) => (p.kkpts ?? []).some((tid) => d.kkpt.find((t) => t.id === tid)?.kkpa === k.id)).map((p) => ({
      icon: 'scale',
      href: `/icofr/kkpe/${p.id}`,
      title: p.id,
      sub: String(p.judul ?? ''),
    })),
  ]
  const aside = (
    <>
      <EvidenceList title={`Evidence · ${evidence.length} file${evidence.length === 1 ? '' : 's'}`} rows={evidence} />
      <EvidenceList title="Linked records" rows={linked} />
    </>
  )
  return (
    <DetailPage
      kicker={`KKPA · ${k.nomor}`}
      title={k.name}
      statuses={[k.status]}
      meta={<MutedText>
        {stepDef ? `${stepDef.label ?? 'Approval'} · ` : ''}{k.tipePengujian} · {k.periode} · Auditor {n.user(k.ata)} · Team lead {n.user(
          k.kta,
        )} · {k.controls.length} controls{submitted ? ` · Submitted ${formatDate(submitted.at)}` : ''}
      </MutedText>}
      actions={<>
        {edit && (
          <Button variant="secondary" icon={<Icon name="send" size={18} />} onPress={() => setDialog('submit')}>
            Submit for Approval
          </Button>
        )}{edit && <SaveDraftButton dirty={dr.dirty} onSave={save} />}{stepDef?.role === role && (
          <LinkButton href="/icofr/inbox" icon={<Icon name="inbox" size={18} />}>Review in approval desk</LinkButton>
        )}
      </>}
    >
      <ClockPanel d={d} k={k} />
      <ControlsStrip d={d} k={k} />
      <SteppedPage
        label="KKPA steps"
        lock={edit ? undefined : lockNote(d, 'kkpa', k, 'KKPA')}
        approval={<WorkflowPanel coll="kkpa" rec={k} title="KKPA" noSubmit />}
        aside={aside}
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: 'Penugasan dan tim',
            state: k.ktaReview ? 'done' : 'warn',
            content: <Section title="Kertas Kerja Pelaksanaan Audit Information">{review}{infoFields}</Section>,
          },
          {
            id: 'scope',
            label: 'Ruang Lingkup',
            sub: `${keyCount} key control`,
            content: (
              <>
                <Section title="Ringkasan Status Kemajuan KKPA">
                  <ProgressSummary
                    total={keyCount}
                    rows={[
                      ...(dcp
                        ? []
                        : [{
                          label: 'ToD',
                          ok: countOf(tods, 'Efektif') + countOf(tods, 'Remediated'),
                          bad: countOf(tods, 'Tidak Efektif'),
                        }]),
                      { label: 'ToE', ok: countOf(toes, 'Efektif'), bad: countOf(toes, 'Tidak Efektif') },
                    ]}
                  />
                </Section>
                <Section
                  title="Ruang Lingkup Penugasan Audit ICOFR"
                  actions={tester && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Icon name="trash" size={16} />}
                      onPress={() => k.controls.length ? setDialog('rm') : fail('No control in this KKPA yet.')}
                    >
                      Remove Control
                    </Button>
                  )}
                >
                  {controlList}
                </Section>
                {mapa && <MapaSegmentStatus m={mapa} />}
              </>
            ),
          },
          {
            id: 'test',
            label: 'Pengujian',
            sub: `${todCount} ToD · ${toeCount} ToE`,
            state: todCount ? 'done' : undefined,
            content: (
              <Section
                title="Kertas Kerja Pengujian"
                actions={<>
                  {tester && (
                    <>
                      <Button size="sm" variant={dcp ? 'primary' : 'secondary'} onPress={generateToeKke}>Generate WP TOE</Button>
                      {!dcp && <Button size="sm" onPress={generateTod}>Generate Testing Working Paper</Button>}
                    </>
                  )}
                </>}
              >
                {dcp
                  ? (
                    <Callout>
                      KKPA DCP: tanpa ToD. Generate WP TOE membuat kertas kerja DCP untuk setiap kontrol berstatus New.
                    </Callout>
                  )
                  : (
                    <>
                      <SubHeading>
                        {k.tipePengujian === 'Remediasi'
                          ? 'Kertas Kerja Pengujian Hasil Remediasi (TOD)'
                          : 'Kertas Kerja Pengujian Efektivitas Rancangan Pengendalian (TOD)'}
                      </SubHeading>
                      {todList}
                    </>
                  )}
                {tods.map((e) => {
                  const diff = liniDisagreement(d, k.mapa, e.ctl, e.hasil)
                  return diff ? (
                    <Callout key={`diff-${e.id}`} tone="warn">
                      {e.ctl}: hasil ToD Lini 3 ({e.hasil}) berbeda dari {diff.test} Lini 2 ({diff.hasil}). Selesaikan lewat Notulen Kesepakatan di KKE {e.id}.
                    </Callout>
                  ) : null
                })}
                {tods
                  .filter((e) => e.status === 'Approved' && e.toeGenerated !== 'Ya' && toeBlockReason(e))
                  .map((e) => (
                    <Callout key={`noToe-${e.id}`} tone="info">
                      {e.ctl}: ToE tidak dilakukan. {toeBlockReason(e)}
                    </Callout>
                  ))}
                <SubHeading>Kertas Kerja Pengujian Efektivitas Operasi Pengendalian (TOE)</SubHeading>
                {toeList}
              </Section>
            ),
          },
          {
            id: 'doc',
            label: 'Dokumen KKPA',
            short: 'Dokumen',
            sub: 'Dibentuk dari isi layar',
            content: (
              <Section
                title="Dokumen KKPA"
                actions={<>
                  <Button size="sm" variant="secondary" icon={<Icon name="file" size={16} />} onPress={simulated}>
                    Generate Dokumen KKPA
                  </Button>
                </>}
              >
                <ProposalNote>The KKPA document is built from this screen (BRD Lampiran 1).</ProposalNote>
              </Section>
            ),
          },
        ]}
      />
      {dialog === 'submit' && <SubmitDialog k={k} rows={checklistRows(d, k)} onClose={() => setDialog(null)} />}
      {dialog === 'rm' && <RemoveControlDialog k={k} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}

function ControlsStrip({ d, k }: { d: Data; k: Kkpa }) {
  if (!k.controls.length) return null
  const kkeStatus = (kind: 'ToD' | 'ToE', ctl: string): ReactNode => {
    const kke = activeOnly(kkesOf(d, k.id, kind)).find((e) => e.ctl === ctl)
    if (!kke) return <StatusPill label={`${kind} · not started`} tone="idle" size="sm" />
    const approved = kke.status === 'Approved'
    const label = approved ? `${kind} · ${kke.hasil}` : `${kind} · ${kke.status}`
    const tone = approved ? kke.hasil === 'Efektif' ? 'ok' : 'bad' : kke.status === 'In Review' ? 'rev' : 'idle'
    return (
      <Link
        href={`/icofr/kke/${kke.id}`}
        className={({ isFocusVisible }) => cx(
          'inline-flex no-underline outline-none rounded-full',
          isFocusVisible && 'shadow-focus',
        )}
      >
        <StatusPill label={label} tone={tone} size="sm" />
      </Link>
    )
  }
  return (
    <section aria-label="Controls in this paper" className="flex flex-wrap gap-3 mb-4">
      {k.controls.map((c) => {
        const ctl = controlOf(d, c)
        return (
          <div
            key={c}
            className="[flex:340px] min-w-0 flex flex-col gap-3 py-3 px-4 bg-white border border-line rounded-2xl font-sans"
          >
            <div className="flex items-center gap-2">
              <Link
                href={`/icofr/ref/ctl/${c}`}
                className={({ isHovered, isFocusVisible }) => cx(
                  'flex-1 text-ink text-14 leading-[24px] font-semibold outline-none rounded-sm',
                  isHovered ? 'underline' : 'no-underline',
                  isFocusVisible && 'shadow-focus',
                )}
              >
                {c}
              </Link>
              {ctl?.nature && (
                <StatusPill
                  label={/Otomatis/.test(ctl.nature) ? 'Automated' : isKeyControl(ctl.key) ? 'Key control' : 'Manual'}
                  tone="grey"
                  size="sm"
                />
              )}
            </div>
            <span className="text-14 leading-[20px] text-gray-700">{ctl?.name ?? c}</span>
            <div className="flex flex-wrap gap-2 mt-auto">{kkeStatus('ToD', c)}{kkeStatus('ToE', c)}</div>
          </div>
        )
      })}
    </section>
  )
}

function SubmitDialog({ k, rows, onClose }: { k: Kkpa; rows: ChecklistRow[]; onClose: () => void }) {
  const [note, setNote] = useState('')
  const blocked = rows.filter((r) => !r.ok).length
  const submit = () => {
    const result = transition('kkpa', k.id, 'submit', note.trim())
    toast({
      tone: 'ok',
      title: `Submitted · ${k.nomor}`,
      message: `Status: ${result.status}.${result.next ? ` Next: ${result.next}.` : ''}`,
    })
    onClose()
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Submit for Approval"
      footer={(close) => (
        <><Button variant="secondary" onPress={close}>Cancel</Button>{!blocked && <Button onPress={submit}>Submit</Button>}</>
      )}
    >
      <p className="m-0">Checklist before finalization, from the BRD rules (04_KKPA p.68-69).</p>
      <DataTable
        label="Daftar periksa finalisasi"
        rowKey={(r) => r.ctl}
        rows={rows}
        columns={[
          { id: 'ctl', header: 'Kontrol', nowrap: true, cell: (r) => r.ctl },
          { id: 'st', header: 'Status', cell: (r) => <StatusPill label={r.st} size="sm" /> },
          {
            id: 'why',
            header: 'Pemeriksaan',
            cell: (r) => <><StatusPill label={r.ok ? 'Memadai' : 'Belum Memadai'} size="sm" />{' '}{r.why}</>,
          },
        ]}
      />
      {blocked
        ? (
          <Callout tone="error">
            Finalization is blocked: {blocked} control{blocked === 1 ? ' does' : 's do'} not qualify yet. Finish the ToE, or create a Matriks Defisiensi for an ineffective result.
          </Callout>
        )
        : <TextField label="Note to the approver" rows={2} size="md" value={note} onChange={setNote} />}
    </Dialog>
  )
}

function RemoveControlDialog({ k, onClose }: { k: Kkpa; onClose: () => void }) {
  const d = useData()
  const [picked, setPicked] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const remove = (close: () => void) => {
    if (!picked.length) return fail('Pick at least one control.')
    if (!reason.trim()) return fail('Justifikasi is required.')
    const active = activeOnly(kkesOf(d, k.id)).filter((e) => picked.includes(e.ctl))
    if (active.length) return fail(`Cannot remove: active KKE remain (${active.map((e) => e.id).join(', ')}). Cancel them first.`)
    store.update((data) => {
      const rec = data.kkpa.find((x) => x.id === k.id)!
      rec.controls = rec.controls.filter((c) => !picked.includes(c))
      for (const c of picked) delete rec.ctlStatus[c]
      pushHistory(data, rec, `Remove Control ${picked.join(', ')}`, reason.trim())
    })
    toast({ tone: 'ok', message: `Removed ${picked.join(', ')}.` })
    close()
  }
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Remove Control"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button variant="danger" onPress={() => remove(close)}>Remove</Button>
        </>
      )}
    >
      <DataTable
        label="Pilih kontrol"
        rowKey={(r) => r.c}
        rows={k.controls.map((c) => ({ c }))}
        columns={[
          pickColumn<{ c: string }>((r) => r.c, picked, setPicked),
          { id: 'no', header: 'Nama Kontrol', nowrap: true, isRowHeader: true, cell: (r) => r.c },
          { id: 'desc', header: 'Deskripsi Kontrol', cell: (r) => controlOf(d, r.c)?.name ?? r.c },
        ]}
      />
      <TextField label="Justifikasi" isRequired rows={3} value={reason} onChange={setReason} />
      <span>
        <Button size="sm" variant="secondary" icon={<Icon name="upload" size={16} />} onPress={simulated}>
          File Pendukung Justifikasi
        </Button>
      </span>
    </Dialog>
  )
}

export function KkpaList() {
  const d = useData()
  const { project } = useProjectFilter()
  const mapa = mapaOfProject(d, project?.id)
  const kkpa = kkpaOfMapa(d, mapa?.id)
  if (kkpa) return <Navigate to={`/icofr/kkpa/${kkpa.id}`} replace />
  return (
    <ListPage
      kicker={`2 · Fieldwork · ${project?.name ?? 'No project'}`}
      title="Audit Working Papers (KKPA)"
      sub="Each project has one KKPA that holds every testing working paper of its MAPA."
      actions={
        mapa && (
          <LinkButton href={`/icofr/mapa/${mapa.id}`} icon={<Icon name="nv-memo" size={20} />}>
            Open MAPA
          </LinkButton>
        )
      }
    >
      <Callout>
        {mapa
          ? `The KKPA is created automatically when ${mapa.nomor} is Approved. The MAPA is ${mapa.status} now.`
          : `${project?.name ?? 'This project'} has no MAPA yet. Create the project and its MAPA from the PAT.`}
      </Callout>
    </ListPage>
  )
}
