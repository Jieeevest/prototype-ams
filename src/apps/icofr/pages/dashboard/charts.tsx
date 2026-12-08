import { useState, type ReactNode } from 'react'
import { cx } from '../../../../lib/cx'

export const C = {
  navy: '#102F5C',
  blue: '#1769D2',
  blueSoft: '#D6E4F7',
  bg: '#F5F8FD',
  border: '#E2E8F0',
  success: '#16A36A',
  warning: '#D99A20',
  danger: '#DC4545',
  neutral: '#94A3B8',
  grid: '#EEF2F7',
  series: ['#1769D2', '#f47230', '#00b894'],
}

export interface Segment {
  id: string
  label: string
  value: number
  color: string
}

function Tip({ x, y, children }: { x: number | string; y: number; children: ReactNode }) {
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+8px)] whitespace-nowrap rounded-lg bg-[#102F5C] px-2.5 py-1.5 text-12 leading-[18px] text-white shadow-pop"
      style={{ left: x, top: y }}
    >
      {children}
    </div>
  )
}

export function Legend({ items, onHover, active }: { items: Segment[]; onHover?: (id: string | null) => void; active?: string | null }) {
  const total = items.reduce((n, s) => n + s.value, 0)
  return (
    <ul className="m-0 p-0 list-none flex flex-col">
      {items.map((s) => (
        <li
          key={s.id}
          onMouseEnter={() => onHover?.(s.id)}
          onMouseLeave={() => onHover?.(null)}
          className={cx(
            'flex items-center gap-2 py-1.5 border-t border-[#EEF2F7] first:border-t-0 text-14 leading-[20px] transition-[opacity] duration-120',
            active && active !== s.id && 'opacity-45',
          )}
        >
          <i aria-hidden className="shrink-0 w-2.5 h-2.5 rounded-[3px]" style={{ background: s.color }} />
          <span className="flex-1 min-w-0 text-gray-700">{s.label}</span>
          <b className="font-semibold text-ink tabular-nums">{s.value}</b>
          <span className="w-10 text-end text-12 text-gray-700 tabular-nums">{total ? Math.round((100 * s.value) / total) : 0}%</span>
        </li>
      ))}
    </ul>
  )
}

export function Donut({ segments, centerLabel, size = 152 }: { segments: Segment[]; centerLabel: string; size?: number }) {
  const [hover, setHover] = useState<string | null>(null)
  const total = segments.reduce((n, s) => n + s.value, 0)
  const stroke = 16
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const gap = segments.filter((s) => s.value).length > 1 ? 2 : 0
  let offset = 0
  const shown = segments.find((s) => s.id === hover)
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(', ')}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.grid} strokeWidth={stroke} />
          {total > 0 &&
            segments.map((s) => {
              const len = (s.value / total) * circ
              const dash = Math.max(0, len - gap)
              const el = s.value ? (
                <circle
                  key={s.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hover === s.id ? stroke + 4 : stroke}
                  strokeDasharray={`${dash} ${circ - dash}`}
                  strokeDashoffset={-offset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  opacity={hover && hover !== s.id ? 0.35 : 1}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                  className="cursor-default transition-[opacity,stroke-width] duration-150"
                />
              ) : null
              offset += len
              return el
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <span className="flex flex-col">
            <b className="text-24 leading-[28px] font-semibold text-ink tabular-nums">{shown ? shown.value : total}</b>
            <span className="text-12 leading-[16px] text-gray-700">{shown ? shown.label : centerLabel}</span>
          </span>
        </div>
      </div>
      <div className="flex-1 min-w-50">
        <Legend items={segments} onHover={setHover} active={hover} />
      </div>
    </div>
  )
}

export function SegmentBar({ segments, label }: { segments: Segment[]; label: string }) {
  const [tip, setTip] = useState<{ x: number; s: Segment } | null>(null)
  const total = segments.reduce((n, s) => n + s.value, 0)
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      <div role="img" aria-label={`${label}: ${segments.map((s) => `${s.label} ${s.value}`).join(', ')}`} className="flex gap-0.5 h-3 rounded-full overflow-hidden bg-[#EEF2F7]">
        {total > 0 &&
          segments
            .filter((s) => s.value)
            .map((s) => (
              <span
                key={s.id}
                className="h-full transition-[opacity] duration-120 hover:opacity-80"
                style={{ width: `${(100 * s.value) / total}%`, background: s.color }}
                onMouseMove={(e) => {
                  const box = e.currentTarget.parentElement!.getBoundingClientRect()
                  setTip({ x: e.clientX - box.left, s })
                }}
              />
            ))}
      </div>
      {tip && (
        <Tip x={tip.x} y={0}>
          {tip.s.label}: <b className="font-semibold">{tip.s.value}</b> ({Math.round((100 * tip.s.value) / total)}%)
        </Tip>
      )}
    </div>
  )
}

export interface BarRow {
  label: string
  total: number
  done: number
}

export function StackedBars({ rows, doneLabel, restLabel }: { rows: BarRow[]; doneLabel: string; restLabel: string }) {
  const [tip, setTip] = useState<{ x: number; y: number; r: BarRow } | null>(null)
  const max = Math.max(1, ...rows.map((r) => r.total))
  return (
    <div className="relative flex flex-col gap-2.5" onMouseLeave={() => setTip(null)}>
      {rows.map((r) => (
        <div
          key={r.label}
          className="grid grid-cols-[minmax(0,_38%)_minmax(0,_1fr)_auto] items-center gap-3"
          onMouseMove={(e) => {
            const box = e.currentTarget.parentElement!.getBoundingClientRect()
            setTip({ x: e.clientX - box.left, y: e.currentTarget.getBoundingClientRect().top - box.top, r })
          }}
        >
          <span title={r.label} className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
            {r.label}
          </span>
          <span className="flex gap-0.5 h-2.5">
            {r.done > 0 && <span className="h-full rounded-l-[4px] first:rounded-l-[4px]" style={{ width: `${(100 * r.done) / max}%`, background: C.blue }} />}
            {r.total - r.done > 0 && (
              <span
                className={cx('h-full rounded-r-[4px]', !r.done && 'rounded-l-[4px]')}
                style={{ width: `${(100 * (r.total - r.done)) / max}%`, background: C.blueSoft }}
              />
            )}
          </span>
          <span className="text-12 leading-[18px] font-medium text-ink tabular-nums">
            {r.done}/{r.total}
          </span>
        </div>
      ))}
      {tip && (
        <Tip x={tip.x} y={tip.y}>
          <span className="flex flex-col">
            <b className="font-semibold">{tip.r.label}</b>
            <span>
              {doneLabel} {tip.r.done}, {restLabel} {tip.r.total - tip.r.done}
            </span>
          </span>
        </Tip>
      )}
    </div>
  )
}

export function LineChart({ labels, series }: { labels: string[]; series: Array<{ label: string; color: string; values: number[] }> }) {
  const [at, setAt] = useState<number | null>(null)
  const W = 560
  const H = 200
  const pad = { l: 28, r: 12, t: 12, b: 24 }
  const max = Math.max(1, ...series.flatMap((s) => s.values))
  const x = (i: number) => pad.l + (labels.length > 1 ? (i * (W - pad.l - pad.r)) / (labels.length - 1) : 0)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max)
  const ticks = [0, Math.round(max / 2), max]
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label={series.map((s) => `${s.label}: ${s.values.join(', ')}`).join('; ')}
        onMouseLeave={() => setAt(null)}
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - box.left) / box.width) * W
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (labels.length - 1))
          setAt(Math.max(0, Math.min(labels.length - 1, i)))
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={C.grid} strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="fill-gray-700 text-[11px]">
              {t}
            </text>
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={l} x={x(i)} y={H - 6} textAnchor="middle" className="fill-gray-700 text-[11px]">
            {l}
          </text>
        ))}
        {at != null && <line x1={x(at)} x2={x(at)} y1={pad.t} y2={H - pad.b} stroke={C.border} strokeWidth={1} />}
        {series.map((s) => (
          <g key={s.label}>
            <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            {at != null && <circle cx={x(at)} cy={y(s.values[at])} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />}
          </g>
        ))}
      </svg>
      {at != null && (
        <Tip x={`${(x(at) / W) * 100}%`} y={0}>
          <span className="flex flex-col gap-0.5">
            <b className="font-semibold">{labels[at]}</b>
            {series.map((s) => (
              <span key={s.label} className="flex items-center gap-1.5">
                <i className="w-2 h-2 rounded-[2px]" style={{ background: s.color }} />
                {s.label} {s.values[at]}
              </span>
            ))}
          </span>
        </Tip>
      )}
    </div>
  )
}
