import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { MONTHS_SHORT } from '../../lib/format'

export const money = (value: number) =>
  Math.abs(value) < 1e6
    ? `Rp${Math.round(value).toLocaleString('id-ID')}`
    : `Rp${(value / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`

export interface BudgetPlan {
  tipe: string
  jumlah: number
  catatan?: string
}

export interface BudgetExpense {
  tipe: string
  jumlah: number
  tanggal?: string
  catatan?: string
  id?: string
  by?: string
}

export function BudgetSummary({ rencana, realisasi, empty }: { rencana: BudgetPlan[]; realisasi: BudgetExpense[]; empty: ReactNode }) {
  const planned = rencana.reduce((sum, x) => sum + (+x.jumlah || 0), 0)
  const spent = realisasi.reduce((sum, x) => sum + (+x.jumlah || 0), 0)
  if (!planned && !spent) return <>{empty}</>
  const types = [...new Set([...rencana, ...realisasi].map((x) => x.tipe))]
  const percent = (value: number, of: number) => (of ? Math.min(100, Math.round((value / of) * 100)) : 0)
  const over = spent > planned
  return (
    <div className="flex flex-col gap-3 font-sans">
      <div className="flex items-baseline justify-between gap-3">
        <span>
          <b className="text-24 leading-[32px] font-semibold text-ink tabular-nums">{money(spent)}</b>
          <span className="m-0 text-12 leading-[18px] text-gray-700"> spent of {money(planned)} planned</span>
        </span>
        <b className={cx('text-16 leading-[20px] font-semibold', over ? 'text-red-500' : 'text-green-500')}>
          {planned ? Math.round((spent / planned) * 100) : 0}%
        </b>
      </div>
      <span
        className="block h-2.5 rounded-full bg-line overflow-hidden"
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent(spent, planned)}
      >
        <i
          className={cx('block h-full rounded-full', over ? 'bg-red-500' : 'bg-green-500')}
          style={{ width: `${percent(spent, planned)}%` }}
        />
      </span>
      <ul className="flex flex-col mt-2 mx-0 mb-0 p-0 list-none">
        {types.map((type) => {
          const typePlanned = rencana.filter((x) => x.tipe === type).reduce((sum, x) => sum + x.jumlah, 0)
          const typeSpent = realisasi.filter((x) => x.tipe === type).reduce((sum, x) => sum + x.jumlah, 0)
          const note = rencana.find((x) => x.tipe === type)?.catatan
          return (
            <li
              key={type}
              className="grid grid-cols-[minmax(0,_1fr)_minmax(140px,_220px)_48px] max-[720px]:grid-cols-[minmax(0,_1fr)_48px] items-center gap-4 py-3 border-t border-t-line"
            >
              <span className="flex flex-col gap-0.5 min-w-0">
                <b className="text-14 leading-[20px] font-medium text-ink">{type}</b>
                {note && <span className="text-12 leading-[18px] text-gray-700">{note}</span>}
              </span>
              <span className="flex flex-col gap-1 col-[auto] max-[720px]:col-[1_/_-1] [order:0] max-[720px]:[order:1]">
                <span className="block h-1.5 rounded-full bg-line overflow-hidden">
                  <i
                    className={cx('block h-full rounded-full', typeSpent > typePlanned ? 'bg-red-500' : 'bg-green-500')}
                    style={{ width: `${percent(typeSpent, typePlanned)}%` }}
                  />
                </span>
                <span className="text-12 leading-[18px] text-gray-700">
                  {money(typeSpent)} of {money(typePlanned)}
                </span>
              </span>
              <b className="text-right text-14 leading-[20px] font-semibold text-ink tabular-nums">
                {typePlanned ? `${Math.round((typeSpent / typePlanned) * 100)}%` : '-'}
              </b>
            </li>
          )
        })}
      </ul>
      {realisasi.length > 0 && (
        <>
          <span className="text-10 leading-[16px] font-medium tracking-[.04em] uppercase text-gray-700">Expenses</span>
          <ul className="flex flex-col gap-2 m-0 p-0 list-none">
            {realisasi.map((x, i) => (
              <li key={x.id ?? i} className="flex items-center gap-3 py-2 px-3 rounded-xl border border-line">
                <span
                  className="shrink-0 flex flex-col items-center w-10 py-0.5 rounded-lg bg-brand-100 text-12 leading-[18px] text-brand-800"
                >
                  <b className="text-16 leading-[20px] font-semibold">{x.tanggal ? +x.tanggal.slice(8, 10) : '-'}</b>
                  {x.tanggal ? MONTHS_SHORT[+x.tanggal.slice(5, 7) - 1] : ''}
                </span>
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-14 leading-[20px] font-medium text-ink">{x.catatan || x.tipe}</span>
                  <span className="text-12 leading-[18px] text-gray-700">
                    {[x.id, x.tipe, x.by].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <b className="ml-auto whitespace-nowrap text-14 leading-[20px] font-semibold text-ink tabular-nums">
                  {money(x.jumlah)}
                </b>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
