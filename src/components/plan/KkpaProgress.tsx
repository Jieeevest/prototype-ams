import type { ReactNode } from 'react'
import { Link } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { KpiStrip, Section } from '../ui/Panels'
import { StatusPill } from '../ui/StatusPill'

const CONTROL_STAGES = ['WP Generated', 'ToD Approved', 'ToE Approved']

const stageIndex = (stage?: string) => Math.max(0, CONTROL_STAGES.indexOf(stage ?? ''))

export interface KkpaControlRow {
  id: string
  name: string
  sc: string
  owner: string
  stage?: string
  auditor?: string
}

export interface KkpaGroup {
  id: string
  nomor: string
  name: string
  status: string
  auditor: string
  tipe: string
  periode: string
  href: string
  controls: KkpaControlRow[]
}

function ControlRow({ c, right, groupLabel }: { c: KkpaControlRow; right: ReactNode; groupLabel: string }) {
  return (
    <li
      className="grid grid-cols-[minmax(0,_1.6fr)_minmax(0,_1fr)_minmax(0,_1fr)_150px] items-center gap-4 py-3 px-4 border-t first:border-t-0 border-t-line"
    >
      <span className="flex flex-col gap-0.5 min-w-0">
        <span className="shrink-0 font-sans text-12 leading-[18px] text-gray-700">{c.id}</span>
        <span title={c.name} className="line-clamp-2 text-14 leading-[20px] text-ink">{c.name}</span>
      </span>
      <span className="flex flex-col min-w-0 text-14 leading-[20px] text-ink">
        <span className="text-12 leading-[18px] text-gray-700">{groupLabel}</span>
        {c.sc}
      </span>
      <span className="flex flex-col min-w-0 text-14 leading-[20px] text-ink">
        <span className="text-12 leading-[18px] text-gray-700">Control owner</span>
        {c.owner}
      </span>
      <span className="flex justify-end text-14 leading-[20px] text-ink">{right}</span>
    </li>
  )
}

function StageMeter({ stage }: { stage?: string }) {
  const reached = stage ? stageIndex(stage) : -1
  return (
    <span title={stage ?? 'Not started'} className="flex flex-col items-end gap-1">
      <span className="flex gap-[3px]" aria-hidden>
        {['WP', 'ToD', 'ToE'].map((label, i) => (
          <i
            key={label}
            className={cx(
              'w-5.5 h-1 rounded-full',
              i <= reached && reached === 2 && 'bg-green-500',
              i <= reached && reached === 2 ? '' : i <= reached ? 'bg-brand-600' : 'bg-line',
            )}
          />
        ))}
      </span>
      <span className="text-12 leading-[18px] text-gray-700">{stage ?? 'Not started'}</span>
    </span>
  )
}

function KkpaCard({ k, groupLabel }: { k: KkpaGroup; groupLabel: string }) {
  const approved = k.controls.filter((c) => c.stage === 'ToE Approved').length
  const percent = k.controls.length ? Math.round((approved / k.controls.length) * 100) : 0
  return (
    <section aria-label={k.name} className="flex flex-col rounded-xl border border-line bg-white overflow-hidden font-sans">
      <Link
        href={k.href}
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'grid grid-cols-[minmax(0,_1fr)_190px_170px_20px] items-center gap-4 py-3 px-4 border-b border-b-line text-ink no-underline outline-none transition-[background-color] duration-120',
            isHovered ? 'bg-canvas' : 'bg-gray-25',
            isFocusVisible && 'shadow-[inset_var(--shadow-focus)]',
          )
        }
      >
        <span className="flex flex-col gap-0.5 min-w-0">
          <span className="flex items-center gap-2">
            <span className="shrink-0 font-sans text-12 leading-[18px] text-gray-700">{k.nomor}</span>
            <StatusPill label={k.status} size="sm" />
          </span>
          <b className="text-16 leading-[20px] font-semibold text-ink">{k.name}</b>
          <span className="text-12 leading-[18px] text-gray-700">
            {k.tipe} · {k.periode}
          </span>
        </span>
        <span className="flex items-center gap-2 min-w-0">
          <Avatar name={k.auditor} size="sm" />
          <span className="flex flex-col min-w-0 text-14 leading-[20px]">
            <span className="text-12 leading-[18px] text-gray-700">Auditor</span>
            {k.auditor}
          </span>
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-12 leading-[18px] text-gray-700">
            ToE approved {approved} / {k.controls.length}
          </span>
          <span className="block h-1.5 rounded-full bg-line overflow-hidden">
            <i className="block h-full rounded-full bg-green-500" style={{ width: `${percent}%` }} />
          </span>
        </span>
        <span className="inline-flex text-gray-400 [transform:rotate(-90deg)]">
          <Icon name="chev" size={16} />
        </span>
      </Link>
      <ul className="flex flex-col m-0 p-0 list-none">
        {k.controls.map((c) => (
          <ControlRow key={c.id} c={c} right={<StageMeter stage={c.stage} />} groupLabel={groupLabel} />
        ))}
      </ul>
    </section>
  )
}

export function KkpaGroups({
  kkpas,
  unmapped,
  actions,
  children,
  groupLabel = 'Sub-cycle',
}: {
  kkpas: KkpaGroup[]
  unmapped: KkpaControlRow[]
  actions: ReactNode
  children?: ReactNode
  groupLabel?: string
}) {
  const listed = kkpas.flatMap((k) => k.controls)
  const approved = listed.filter((c) => c.stage === 'ToE Approved').length
  return (
    <>
      <KpiStrip
        label="KKPA"
        items={[
          { label: 'KKPA', value: kkpas.length },
          { label: 'Controls in a KKPA', value: listed.length, tone: 'deep' },
          { label: 'ToE approved', value: `${approved} / ${listed.length}`, tone: 'green' },
          { label: 'Not yet in a KKPA', value: unmapped.length, tone: unmapped.length ? 'amber' : 'green' },
        ]}
      />
      <Section title="Kertas Kerja Pelaksanaan Audit" actions={actions}>
        {!kkpas.length && <p className="m-0 text-14 leading-[20px] text-gray-700">No KKPA yet.</p>}
        {kkpas.map((k) => (
          <KkpaCard key={k.id} k={k} groupLabel={groupLabel} />
        ))}
        {unmapped.length > 0 && (
          <section
            aria-label="Controls not yet in a KKPA"
            className="flex flex-col rounded-xl border bg-white overflow-hidden font-sans border-amber-400 border-dashed"
          >
            <header
              className="grid-cols-[minmax(0,_1fr)_190px_170px_20px] items-center gap-4 py-3 px-4 bg-gray-25 border-b border-b-line text-ink no-underline outline-none transition-[background-color] duration-120 flex"
            >
              <span className="flex flex-col gap-0.5 min-w-0">
                <b className="text-16 leading-[20px] font-semibold text-ink">Controls not yet in a KKPA</b>
                <span className="text-12 leading-[18px] text-gray-700">Add them to an existing KKPA or create a new one.</span>
              </span>
            </header>
            <ul className="flex flex-col m-0 p-0 list-none">
              {unmapped.map((c) => (
                <ControlRow key={c.id} c={c} right={c.auditor} groupLabel={groupLabel} />
              ))}
            </ul>
          </section>
        )}
        {children}
      </Section>
    </>
  )
}
