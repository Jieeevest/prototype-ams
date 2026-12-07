import { useState, type ReactNode } from 'react'
import { Link, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { Illustrative } from '../../../components/review/Annotations'
import { LinkButton } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { StatusPill } from '../../../components/ui/StatusPill'
import type { Ap, Kke } from '../data/types'
import { cx } from '../../../lib/cx'
import { formatDate, MONTHS_SHORT } from '../../../lib/format'
import { deficiencyLevel, LEVEL_LABEL } from '../ptd'
import { collection, currentRole, roleOf } from '../../../lib/store'
import { store, useData, type Data } from '../data'
import { collectionOf, docHref, queueCounts, waitingOn, waitLabel, type WfRecord } from '../../../lib/workflow'
import { DOC_ICONS, DONE_REMEDIATION } from '../workflow'

type TestResult = 'ok' | 'bad' | 'rev' | 'draft' | 'none'
type PlanKind = 'ok' | 'rev' | 'idle'

const DASHED = 'bg-white text-gray-700 outline-dashed outline-1 outline-gray-300 -outline-offset-1'
const RESULT: Record<TestResult, { icon: string; label: string; className: string }> = {
  ok: { icon: 'check', label: 'Effective', className: 'bg-green-100 text-green-800' },
  bad: { icon: 'x', label: 'Not effective', className: 'bg-red-700 text-white' },
  rev: { icon: 'clock', label: 'In review', className: 'bg-sky-25 text-sky-700' },
  draft: { icon: 'more', label: 'Draft', className: DASHED },
  none: { icon: 'more', label: 'Not started', className: DASHED },
}
const BAR: Record<PlanKind, string> = {
  ok: '[--bar:var(--color-green-600)]',
  rev: '[--bar:var(--color-brand-600)]',
  idle: '[--bar:var(--color-gray-500)]',
}
const RANK: Record<string, number> = { Major: 3, Moderate: 2, Minor: 1 }

const SECTION = 'flex flex-col gap-3 p-4 bg-white border border-line rounded-2xl min-w-0'
const SECTION_HEAD = 'flex flex-wrap items-center gap-[4px_16px]'
const SECTION_TITLE = 'm-0 text-16 leading-[24px] font-semibold [flex:auto]'
const TH = 'text-start pt-0 px-3 pb-1 first:pl-0 text-14 leading-[20px] font-medium text-gray-700'
const TD = 'py-2 px-3 border-t border-t-line align-middle'

function cycleHeader(d: Data) {
  const pat = d.pat[0]
  const manning = pat?.manning
  return {
    kind: pat ? `${pat.nomor}${pat.start ? ` · ${formatDate(pat.start)} to ${formatDate(pat.end)}` : ''}` : '',
    title: `Audit cycle ${pat?.periode ?? ''}`,
    kpis: [
      { label: 'Manning', value: manning?.fte ? `${manning.fte} FTE` : '-' },
      { label: 'Man-hours', value: manning?.manhour ? manning.manhour.toLocaleString('en-US') : '-' },
      { label: 'Auditors', value: String(manning?.auditors ?? '-') },
      { label: 'Sub-cycles in scope', value: String(pat?.scope?.length ?? 0) },
    ],
  }
}

function stageDocs(d: Data, coll: string) {
  return collection<WfRecord>(d, coll).map((rec) => {
    const c = collectionOf(d, coll, rec)
    return {
      no: rec.nomor ?? rec.id,
      name: rec.name ?? rec.judul ?? rec.id,
      status: rec.status,
      wait: waitLabel(d, coll, rec),
      href: c ? docHref(c, rec) : `/icofr/${coll}`,
    }
  })
}

function stages(d: Data) {
  const open = d.ap.filter((a) => a.remediasi !== DONE_REMEDIATION)
  return [
    {
      id: 'scoping',
      phase: '01 Planning',
      label: 'Scoping',
      full: 'Evaluasi Ruang Lingkup ICoFR',
      sub: 'evaluations',
      n: d.scoping.length,
      icon: 'scale',
      href: '/icofr/scoping',
      desc: 'SKAI evaluates the Lini 2 scoping worksheet: materiality, significant accounts, entities, processes and applications.',
      docs: stageDocs(d, 'scoping'),
    },
    {
      id: 'au',
      phase: '01 Planning',
      label: 'Audit Universe',
      full: 'Audit Universe',
      sub: 'active',
      n: d.au.filter((a) => a.active === 'Aktif').length,
      icon: 'nv-universe',
      href: '/icofr/au',
      desc: 'Auditable business cycles behind the significant accounts of the financial statements.',
      docs: stageDocs(d, 'au'),
    },
    {
      id: 'pat',
      phase: '01 Planning',
      label: 'PAT',
      full: 'PAT · Annual Audit Plan',
      sub: 'plan',
      n: d.pat.length,
      icon: 'nv-plan',
      href: '/icofr/pat',
      desc: 'The approved annual plan: scope, manning and the audit projects that follow from it.',
      docs: stageDocs(d, 'pat'),
    },
    {
      id: 'mapa',
      phase: '02 Fieldwork',
      label: 'MAPA',
      full: 'MAPA · Audit Planning Memo',
      sub: 'projects',
      n: d.mapa.length,
      icon: 'nv-memo',
      href: '/icofr/mapa',
      desc: 'One planning memo per audit project, with its team, scope and the controls to test.',
      docs: stageDocs(d, 'mapa'),
    },
    {
      id: 'kkpa',
      phase: '02 Fieldwork',
      label: 'KKPA',
      full: 'KKPA · Audit Working Paper',
      sub: 'working papers',
      n: d.kkpa.length,
      icon: 'nv-test',
      href: '/icofr/kkpa',
      desc: 'Test of Design and Test of Operating Effectiveness for each control in scope.',
      docs: stageDocs(d, 'kkpa'),
    },
    {
      id: 'kkpt',
      phase: '02 Fieldwork',
      label: 'Matriks Defisiensi',
      full: 'Matriks Defisiensi dan RPM',
      sub: 'findings',
      n: d.kkpt.length,
      icon: 'nv-finding',
      href: '/icofr/kkpt',
      desc: 'Each ineffective test becomes a finding with condition, criteria, cause and impact.',
      docs: stageDocs(d, 'kkpt'),
    },
    {
      id: 'ptd',
      phase: '02 Fieldwork',
      label: 'PTD',
      full: 'PTD · Deficiency Severity Assessment',
      sub: 'KKPE scenarios',
      n: d.kkpe.length,
      icon: 'nv-gauge',
      href: '/icofr/ptd',
      desc: 'Quantifies each finding to conclude CD, SD or Material Weakness.',
      docs: stageDocs(d, 'kkpe'),
    },
    {
      id: 'lha',
      phase: '02 Fieldwork',
      label: 'LHA',
      full: 'LHA · Audit Report',
      sub: 'reports',
      n: d.lha.length,
      icon: 'nv-report',
      href: '/icofr/lha',
      desc: 'Interim, year-end and DCP reports and their distribution.',
      docs: stageDocs(d, 'lha').map((doc, i) => ({
        ...doc,
        name: `LHA ${d.lha[i].tipe}${d.lha[i].tahap ? ` (${d.lha[i].tahap})` : ''}`,
      })),
    },
    {
      id: 'rpm',
      phase: '03 Follow-up',
      label: 'RPM',
      full: 'RPM · Management Remediation',
      sub: 'open action plans',
      n: open.length,
      icon: 'nv-action',
      href: '/icofr/rpm',
      desc: 'Recommendations, the action plans recorded from the auditee and their verification.',
      docs: stageDocs(d, 'ap'),
    },
  ]
}

function queue(d: Data) {
  const role = currentRole(d)
  const counts = queueCounts(d)
  const roles = Object.keys(counts).sort((a, b) => counts[b] - counts[a])
  if (!roles.includes(role)) roles.unshift(role)
  return {
    role,
    roleName: roleOf(d, role).name,
    roles: roles.slice(0, 4).map((code) => ({ code, name: roleOf(d, code).name })),
    items: waitingOn(d).map(({ c, rec, step }) => {
      const last = rec.history?.[0]
      return {
        key: `${c.coll}:${rec.id}`,
        icon: DOC_ICONS[c.type] ?? 'file',
        title: rec.name ?? rec.judul ?? `${c.label} ${rec.ctl ?? ''}`,
        sub: `${rec.nomor ?? rec.id} · ${step.label ?? 'Approval'}${last ? ` · from ${last.user}` : ''}`,
        href: docHref(c, rec),
      }
    }),
  }
}

function testResult(k?: Kke): TestResult {
  if (!k) return 'none'
  if (k.status === 'Approved') return k.hasil === 'Efektif' ? 'ok' : 'bad'
  return k.status === 'In Review' ? 'rev' : 'draft'
}

function controlTesting(d: Data) {
  const kke = d.kke.filter((k) => k.status !== 'Canceled')
  const mapa = d.mapa.find((m) => d.kkpa.some((p) => p.mapa === m.id && kke.some((k) => k.kkpa === p.id)))
  if (!mapa) return null
  const papers = d.kkpa.filter((p) => p.mapa === mapa.id)
  const controls = papers.flatMap((p) =>
    p.controls.map((id) => ({
      id,
      kkpa: p.id,
      name: d.controls.find((c) => c.id === id)?.name ?? id,
      tod: testResult(kke.find((k) => k.kkpa === p.id && k.ctl === id && k.kind === 'ToD')),
      toe: testResult(kke.find((k) => k.kkpa === p.id && k.ctl === id && k.kind === 'ToE')),
      findings: d.kkpt.filter((f) => f.ctl === id).map((f) => f.id),
    })),
  )
  return {
    cycle: mapa.name.replace(/^.*? - /, ''),
    meta: `${mapa.nomor} · ${controls.length} controls · ${papers[0]?.periode ?? ''}`,
    first: papers[0],
    controls,
  }
}

function severity(d: Data) {
  const levels = d.kkpe.map((k) => deficiencyLevel(k.kotak).level)
  return {
    top: (['MW', 'SD', 'CD'] as const).find((l) => levels.includes(l)) ?? null,
    list: [...d.kkpt]
      .sort((a, b) => (RANK[b.kategori] ?? 0) - (RANK[a.kategori] ?? 0))
      .map((f) => ({
        id: f.id,
        name: f.name,
        status: f.status,
        rank: RANK[f.kategori] ?? 0,
        title: `${f.kategori} · ${f.tipeDefisiensi === 'OD' ? 'design (OD)' : 'operation (OE)'}`,
      })),
  }
}

function remediation(d: Data) {
  const plans = collection<Ap & WfRecord>(d, 'ap')
    .filter((a) => a.deadline)
    .sort((a, b) => (a.deadline < b.deadline ? -1 : 1))
  if (!plans.length) return null
  const [year, lastMonth] = plans[plans.length - 1].deadline.split('-').map(Number)
  const month = lastMonth - 1
  let startYear = year
  let startMonth = month - 5
  if (startMonth < 0) {
    startMonth += 12
    startYear--
  }
  const axis: string[] = []
  for (let back = 5; back >= 0; back--) {
    let m = month - back
    let y = year
    if (m < 0) {
      m += 12
      y--
    }
    axis.push(MONTHS_SHORT[m] + (back === 0 ? ` ${y}` : ''))
  }
  const from = new Date(startYear, startMonth, 1).getTime()
  const to = new Date(year, month + 1, 0).getTime()
  const done = plans.filter((a) => a.remediasi === DONE_REMEDIATION).length
  return {
    axis,
    meta: `${plans.length} action plans · ${done} done · ${plans.length - done} open`,
    plans: plans.map((a) => {
      const [y, m, day] = a.deadline.split('-').map(Number)
      const pos = Math.max(0, Math.min(100, ((new Date(y, m - 1, day).getTime() - from) / (to - from)) * 100))
      const kind: PlanKind =
        a.remediasi === DONE_REMEDIATION ? 'ok' : a.remediasi === 'Sedang Dalam Tahap Remediasi' ? 'rev' : 'idle'
      const wait = waitLabel(d, 'ap', a)
      return {
        id: a.id,
        name: a.name,
        sub: `${a.id} · ${a.kategori}${wait ? ` · ${wait.charAt(0).toLowerCase()}${wait.slice(1)}` : ''}`,
        due: `Due ${formatDate(a.deadline)}`,
        status: kind === 'ok' ? 'Done' : a.status,
        kind,
        pos,
        href: `/icofr/rpm/ap/${a.id}`,
      }
    }),
  }
}

function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'inline-flex items-center min-h-9 mt-auto font-semibold no-underline outline-none rounded-sm transition-[gap] duration-200',
          isHovered ? 'gap-2 text-brand-700' : 'gap-1 text-brand-600',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      {children}
      <Icon name="arrow" size={16} />
    </Link>
  )
}

function ResultCell({ v }: { v: TestResult }) {
  const r = RESULT[v]
  return (
    <span
      className={cx(
        'inline-flex items-center gap-2 h-8 py-0 pr-3 pl-2 rounded-lg text-12 leading-[18px] font-medium whitespace-nowrap',
        r.className,
      )}
    >
      <Icon name={r.icon} size={16} />
      {r.label}
    </span>
  )
}

export function Dashboard() {
  const d = useData()
  const [stageId, setStageId] = useState('kkpa')
  const header = cycleHeader(d)
  const all = stages(d)
  const stage = all.find((s) => s.id === stageId) ?? all[3]
  const q = queue(d)
  const testing = controlTesting(d)
  const sev = severity(d)
  const timeline = remediation(d)

  return (
    <div className="flex flex-col gap-4 font-sans text-14 leading-[20px] text-ink">
      <PageHeader
        kicker={header.kind}
        title={header.title}
        sub={<Illustrative>Dashboard is a proposal; the BRD marks reports and dashboards TBC</Illustrative>}
        actions={
          <LinkButton href="/icofr/inbox" variant="primary" icon={<Icon name="inbox" size={20} />}>
            My approvals · {q.items.length}
          </LinkButton>
        }
      />

      <section aria-label="Audit cycle pipeline" className="flex flex-col gap-4 p-4 rounded-3xl bg-brand-900 text-white">
        <div className="flex flex-wrap items-center gap-[12px_32px]">
          <div className="[flex:280px] flex flex-col gap-1">
            <h2 className="m-0 text-16 leading-[24px] font-semibold text-white">Where every document stands</h2>
            <p className="m-0 text-brand-100">Pick a stage to see its documents and who they wait on.</p>
          </div>
          <dl className="m-0 flex flex-wrap gap-[8px_32px]">
            {header.kpis.map((k) => (
              <div key={k.label}>
                <dt className="text-14 leading-[20px] font-medium text-sky-200">{k.label}</dt>
                <dd className="m-0 text-20 leading-[28px] font-semibold">{k.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <ToggleButtonGroup
          aria-label="Stage"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[stage.id]}
          onSelectionChange={(keys) => setStageId(String([...keys][0]))}
          className="grid grid-cols-[repeat(auto-fill,_minmax(120px,_1fr))] gap-2"
        >
          {all.map((s) => (
            <ToggleButton
              key={s.id}
              id={s.id}
              className={({ isSelected, isHovered, isFocusVisible }) =>
                cx(
                  'min-w-0 flex flex-col gap-2 p-3 border rounded-xl text-start cursor-pointer outline-none font-sans transition-[background-color,color] duration-120',
                  isSelected
                    ? 'bg-white border-white text-ink'
                    : cx('border-[#ffffff1a] text-white', isHovered ? 'bg-[#ffffff4d]' : 'bg-[#ffffff1a]'),
                  isFocusVisible && 'shadow-focus',
                )
              }
            >
              {({ isSelected }) => (
                <>
                  <span className={cx('flex items-center justify-between gap-2', isSelected && 'text-brand-600')}>
                    <span
                      title={s.phase}
                      className={cx('text-14 leading-[20px] font-medium', isSelected ? 'text-gray-700' : 'text-sky-200')}
                    >
                      {s.phase.split(' ')[0]}
                    </span>
                    <Icon name={s.icon} size={20} />
                  </span>
                  <span className="text-24 leading-[32px] font-semibold tracking-[-.01em]">{s.n}</span>
                  <span className="flex flex-col min-w-0">
                    <b className="text-14 leading-[20px] font-semibold tracking-[-.01em] wrap-anywhere">{s.label}</b>
                    <small className={cx('text-12 leading-[18px]', isSelected ? 'text-gray-700' : 'text-brand-100')}>
                      {s.sub}
                    </small>
                  </span>
                </>
              )}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <div className="flex flex-wrap gap-2 p-2 rounded-2xl bg-white text-ink">
          <div className="[flex:240px] flex flex-col items-start gap-2 p-4">
            <span className="text-14 leading-[20px] font-medium text-gray-700">{stage.phase}</span>
            <h3 className="m-0 text-16 leading-[24px] font-semibold">{stage.full}</h3>
            <p className="m-0 text-gray-700">{stage.desc}</p>
            <ArrowLink href={stage.href}>Open {stage.label}</ArrowLink>
          </div>
          <div className="[flex:3_480px] min-w-0 flex flex-col gap-1 p-2 rounded-xl bg-canvas">
            {stage.docs.length ? (
              stage.docs.map((doc) => (
                <Link
                  key={doc.no}
                  href={doc.href}
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      'flex flex-wrap items-center gap-[4px_16px] py-3 px-4 rounded-lg bg-white text-ink no-underline outline-none',
                      isFocusVisible ? 'shadow-focus' : isHovered && 'shadow-[inset_0_0_0_1px_var(--color-brand-600)]',
                    )
                  }
                >
                  <span className="[flex:260px] min-w-0 flex flex-col">
                    <small className="text-12 leading-[18px] text-gray-700">{doc.no}</small>
                    <b className="overflow-hidden text-ellipsis whitespace-nowrap">{doc.name}</b>
                  </span>
                  <span className="text-12 leading-[18px] text-gray-700 [flex:0_220px]">{doc.wait}</span>
                  <StatusPill label={doc.status} />
                </Link>
              ))
            ) : (
              <p className="m-0 text-gray-700">No documents yet.</p>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Waiting on you" className={SECTION}>
        <div className={SECTION_HEAD}>
          <h2 className={SECTION_TITLE}>Waiting on you</h2>
          <ToggleButtonGroup
            aria-label="Acting role"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[q.role]}
            onSelectionChange={(keys) => store.setRole(String([...keys][0]))}
            className="flex gap-0.5 p-1 rounded-xl bg-canvas"
          >
            {q.roles.map((r) => (
              <ToggleButton
                key={r.code}
                id={r.code}
                aria-label={r.name}
                className={({ isSelected, isHovered, isFocusVisible }) =>
                  cx(
                    'h-9 min-w-13 py-0 px-3 border-0 rounded-lg font-sans text-14 font-medium cursor-pointer outline-none',
                    isSelected ? 'bg-white text-brand-600' : cx('bg-transparent', isHovered ? 'text-ink' : 'text-gray-700'),
                    isFocusVisible ? 'shadow-focus' : isSelected && 'shadow-card',
                  )
                }
              >
                {r.code}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>
        {q.items.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,_minmax(320px,_1fr))] gap-2">
            {q.items.slice(0, 4).map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'flex items-center gap-3 py-3 px-4 border border-line rounded-xl text-gray-700 no-underline outline-none',
                    isHovered && 'bg-canvas',
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                <span className="shrink-0 grid place-items-center w-10 h-10 rounded-lg bg-brand-100 text-brand-700">
                  <Icon name={item.icon} size={20} />
                </span>
                <span className="flex-1 min-w-0 flex flex-col text-ink">
                  <b className="overflow-hidden text-ellipsis whitespace-nowrap">{item.title}</b>
                  <small className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
                    {item.sub}
                  </small>
                </span>
                <Icon name="right" size={20} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="m-0 text-gray-700">Nothing waits on {q.roleName}. Pick another role to see its queue.</p>
        )}
        <ArrowLink href="/icofr/inbox">Open the approval desk</ArrowLink>
      </section>

      <section aria-label="Control testing" className={SECTION}>
        <div className={SECTION_HEAD}>
          <h2 className={SECTION_TITLE}>Control testing{testing ? `, ${testing.cycle}` : ''}</h2>
          {testing && <span className="text-12 leading-[18px] text-gray-700">{testing.meta}</span>}
        </div>
        {testing ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-150 [border-collapse:separate] [border-spacing:0_4px]">
              <thead>
                <tr>
                  <th scope="col" className={TH}>
                    Control
                  </th>
                  <th scope="col" title="Test of Design" className={TH}>
                    ToD · design
                  </th>
                  <th scope="col" title="Test of Operating Effectiveness" className={TH}>
                    ToE · operation
                  </th>
                  <th scope="col" className={TH}>
                    Finding
                  </th>
                </tr>
              </thead>
              <tbody>
                {testing.controls.map((c) => (
                  <tr key={`${c.kkpa}-${c.id}`}>
                    <td className={cx(TD, 'pl-0')}>
                      <Link
                        href={`/icofr/kkpa/${c.kkpa}`}
                        className={({ isHovered, isFocusVisible }) =>
                          cx(
                            'font-semibold no-underline outline-none rounded-sm',
                            isHovered ? 'text-brand-600' : 'text-ink',
                            isFocusVisible && 'shadow-focus',
                          )
                        }
                      >
                        {c.id}
                      </Link>
                      <div className="text-12 leading-[18px] text-gray-700 max-w-75">{c.name}</div>
                    </td>
                    <td className={TD}>
                      <ResultCell v={c.tod} />
                    </td>
                    <td className={TD}>
                      <ResultCell v={c.toe} />
                    </td>
                    <td className={cx(TD, 'text-12 leading-[18px] font-medium')}>{c.findings.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="m-0 text-gray-700">No tests yet.</p>
        )}
        {testing?.first && (
          <ArrowLink href={`/icofr/kkpa/${testing.first.id}`}>Open working paper {testing.first.nomor}</ArrowLink>
        )}
      </section>

      <div className="grid grid-cols-[repeat(2,_minmax(0,_1fr))] max-[900px]:grid-cols-[minmax(0,_1fr)] gap-4 items-stretch">
        <section aria-label="Findings by severity" className={cx(SECTION, 'h-full [box-sizing:border-box]')}>
          <div className={SECTION_HEAD}>
            <h2 className={SECTION_TITLE}>Findings by severity</h2>
          </div>
          <div
            className={cx(
              'flex items-center gap-3 py-3 px-4 rounded-xl',
              sev.top === 'MW'
                ? 'bg-red-25 text-red-700'
                : sev.top === 'SD'
                  ? 'bg-amber-25 text-amber-600'
                  : sev.top
                    ? 'bg-brand-100 text-brand-700'
                    : 'bg-canvas text-ink',
            )}
          >
            <Icon name="nv-gauge" size={20} />
            <span className="flex flex-col">
              <span className="text-14 leading-[20px] font-medium text-gray-700">Highest level, PTD</span>
              <b className="text-16 leading-[24px] font-semibold">{sev.top ? LEVEL_LABEL[sev.top] : 'Not concluded yet'}</b>
            </span>
          </div>
          <div className="flex flex-col">
            {sev.list.map((f) => (
              <Link
                key={f.id}
                href={`/icofr/kkpt/${f.id}`}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'flex flex-col gap-2 py-3 px-0 border-t border-t-line no-underline outline-none',
                    isHovered ? 'text-brand-600' : 'text-gray-700',
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                <span className="flex items-center gap-3">
                  <span role="img" aria-label={f.title} className="inline-flex gap-0.5">
                    {[1, 2, 3].map((n) => (
                      <i key={n} className={cx('w-5 h-2 rounded-full', n <= f.rank ? 'bg-ink' : 'bg-line-strong')} />
                    ))}
                  </span>
                  <b className="[flex:auto] font-semibold text-ink">{f.title}</b>
                  <StatusPill label={f.status} />
                </span>
                <span>
                  <b className="font-semibold text-ink">{f.id}</b> {f.name}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {timeline && (
          <section aria-label="Remediation deadlines" className={cx(SECTION, 'h-full [box-sizing:border-box]')}>
            <div className={SECTION_HEAD}>
              <h2 className={SECTION_TITLE}>Remediation deadlines</h2>
              <span className="text-12 leading-[18px] text-gray-700">{timeline.meta}</span>
            </div>
            <div aria-hidden className="flex">
              {timeline.axis.map((m) => (
                <span key={m} className="text-14 leading-[20px] font-medium text-gray-700 [flex:auto]">
                  {m}
                </span>
              ))}
            </div>
            <div className="flex flex-col gap-4">
              {timeline.plans.map((p) => (
                <Link
                  key={p.id}
                  href={p.href}
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      'flex flex-col gap-2 no-underline outline-none rounded-sm',
                      isHovered ? 'text-brand-600' : 'text-ink',
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  <span className={cx('relative h-2 rounded-full bg-line', BAR[p.kind])}>
                    <i
                      className="absolute left-0 top-0 h-2 rounded-full bg-[color:var(--bar)]"
                      style={{ width: `${p.pos.toFixed(1)}%` }}
                    />
                    <b
                      className="absolute -top-1 -ml-2 w-4 h-4 [box-sizing:border-box] rounded-full bg-white border-4 border-[color:var(--bar)]"
                      style={{ left: `${p.pos.toFixed(1)}%` }}
                    />
                  </span>
                  <span className="flex flex-wrap items-center gap-[4px_12px]">
                    <span className="[flex:280px] min-w-0 flex flex-col">
                      <b>{p.name}</b>
                      <small className="text-12 leading-[18px] text-gray-700">{p.sub}</small>
                    </span>
                    <span className="text-12 leading-[18px] font-medium text-ink">{p.due}</span>
                    <StatusPill label={p.status} />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
