import type { ReactNode } from 'react'
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Icon } from './Icon'
import { Section } from './Panels'

export interface ScopeProcess {
  id: string
  name: string
  desc?: string
  owner: string
  apps: string[]
  docs?: { bpm: string; rcm: string }
}

export interface ScopeSubCycle {
  id: string
  name: string
  desc?: string
  bps: ScopeProcess[]
}

export interface ScopeCycle {
  name: string
  scs: ScopeSubCycle[]
}

const APP_DOTS = ['bg-brand-600', 'bg-teal-600', 'bg-amber-400', 'bg-sky-500', 'bg-green-500', 'bg-brand-900']

function ColumnLabel({ label, count }: { label: string; count: number }) {
  return (
    <span className="inline-flex items-center gap-2 text-12 leading-[18px] font-semibold text-gray-700">
      {label}
      <span className="inline-grid place-items-center min-w-5 h-4.5 px-1.5 rounded-full bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-11 font-semibold text-ink tabular-nums">
        {count}
      </span>
    </span>
  )
}

function About({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DialogTrigger>
      <Button
        aria-label={`About ${title}`}
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'inline-grid [vertical-align:-4px] ml-0.5 place-items-center w-5 h-5 p-0 border-0 rounded-full cursor-pointer outline-none shrink-0',
            isHovered ? 'bg-canvas text-brand-600' : 'bg-transparent text-gray-500',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <Icon name="info" size={14} />
      </Button>
      <Popover
        placement="bottom start"
        offset={6}
        className="max-w-95 rounded-xl bg-white border border-line-strong shadow-pop outline-none"
      >
        <Dialog aria-label={title} className="flex flex-col gap-1 p-3 outline-none font-sans">
          <b className="text-14 leading-[20px] font-semibold text-ink">{title}</b>
          <p className="m-0 text-14 leading-[20px] text-gray-700">{children}</p>
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

const META = 'flex items-center flex-wrap gap-1 min-w-0 text-12 leading-[18px] text-gray-700'

export function ScopeTree({
  bcs,
  actions,
  empty,
  title = 'Ruang Lingkup Objek Audit',
  docAction,
}: {
  bcs: ScopeCycle[]
  actions?: ReactNode
  empty?: ReactNode
  title?: string
  docAction?: (bp: ScopeProcess) => ReactNode
}) {
  const allApps = [...new Set(bcs.flatMap((bc) => bc.scs).flatMap((sc) => sc.bps).flatMap((bp) => bp.apps))]
  const dot = (app: string) => APP_DOTS[allApps.indexOf(app) % APP_DOTS.length]

  return (
    <Section title={title} actions={actions}>
      {!bcs.length && empty}
      {bcs.map((bc) => {
        const bps = bc.scs.flatMap((sc) => sc.bps)
        const apps = new Set(bps.flatMap((bp) => bp.apps))
        return (
          <section
            key={bc.name}
            aria-label={`Scope of ${bc.name}`}
            className="flex flex-col rounded-xl border border-line bg-white overflow-hidden font-sans"
          >
            <div className="flex items-center py-3 px-4 border-b border-b-line">
              <span className="flex flex-col text-16 leading-[20px] font-semibold text-ink">
                <span className="text-10 leading-[16px] font-medium tracking-[.04em] uppercase text-gray-700">Business cycle</span>
                {bc.name}
              </span>
            </div>
            <div className="grid max-[760px]:hidden grid-cols-[minmax(0,_1fr)_minmax(0,_2.5fr)] gap-x-6 py-2 px-4 bg-canvas border-b border-b-line">
              <ColumnLabel label="Sub-cycle" count={bc.scs.length} />
              <span className="grid grid-cols-[minmax(0,_1.5fr)_minmax(0,_1fr)] gap-x-6 pl-[calc(16px_+_2px)]">
                <ColumnLabel label="Business process" count={bps.length} />
                <ColumnLabel label="Application" count={apps.size} />
              </span>
            </div>
            {bc.scs.map((sc) => (
              <div
                key={sc.id}
                className="grid grid-cols-[minmax(0,_1fr)_minmax(0,_2.5fr)] max-[760px]:grid-cols-[1fr] gap-x-6 gap-y-2 py-0 px-4 border-t [&:nth-child(3)]:border-t-0 border-t-line"
              >
                <div className="flex flex-col gap-0.5 min-w-0 py-3">
                  <span className="block min-w-0">
                    <b className="text-14 leading-[20px] font-semibold text-ink">{sc.name}</b>
                    {sc.desc && <About title={sc.name}>{sc.desc}</About>}
                  </span>
                  <span className={META}>
                    <span className="font-sans tabular-nums">{sc.id}</span>
                    <span aria-hidden>·</span>
                    {sc.bps.length} process{sc.bps.length === 1 ? '' : 'es'}
                  </span>
                </div>
                <ul className="flex flex-col m-0 py-0 pr-0 pl-4 max-[760px]:pt-0 max-[760px]:pb-3 list-none border-l-2 border-l-line">
                  {sc.bps.length === 0 && (
                    <li className="py-3 text-14 leading-[20px] text-gray-700">Every business process of this sub-cycle was removed from the scope.</li>
                  )}
                  {sc.bps.map((bp) => (
                    <li
                      key={bp.id}
                      className="grid grid-cols-[minmax(0,_1.5fr)_minmax(0,_1fr)] max-[760px]:grid-cols-[1fr] items-center gap-x-6 gap-y-2 py-3 border-t first:border-t-0 [--tw-border-style:dashed] border-t-line"
                    >
                      <span className="flex flex-col gap-0.5 min-w-0">
                        <span className="block min-w-0">
                          <span className="text-14 leading-[20px] font-medium text-ink">{bp.name}</span>
                          {bp.desc && bp.desc !== '-' && <About title={bp.name}>{bp.desc}</About>}
                        </span>
                        <span className={cx(META, 'gap-x-2')}>
                          <span className="font-sans tabular-nums">{bp.id}</span>
                          <span className="inline-flex items-center gap-1 min-w-0" title="Business Process Owner">
                            <Icon name="user" size={12} />
                            {bp.owner}
                          </span>
                          {bp.docs && (
                            <span
                              title="Business Process Model and Risk Control Matrix"
                              className={bp.docs.bpm === 'Terkini' && bp.docs.rcm === 'Terkini' ? 'text-green-800' : 'text-amber-600'}
                            >
                              BPM {bp.docs.bpm} · RCM {bp.docs.rcm}
                            </span>
                          )}
                          {docAction?.(bp)}
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-1">
                        {bp.apps.length ? (
                          bp.apps.map((app) => (
                            <span
                              key={app}
                              className="inline-flex items-center gap-1.5 py-0.5 px-2 rounded-full bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-12 leading-[18px] text-ink whitespace-nowrap"
                            >
                              <i className={cx('w-1.5 h-1.5 rounded-full shrink-0', dot(app))} aria-hidden />
                              {app}
                            </span>
                          ))
                        ) : (
                          <span className={META}>No application</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )
      })}
    </Section>
  )
}
