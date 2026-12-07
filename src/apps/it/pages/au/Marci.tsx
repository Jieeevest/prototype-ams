import { Link } from 'react-aria-components'
import { QUADRANTS, type AuScore } from '../../au'
import type { Data } from '../../data'
import { DocLink } from '../../../../components/ui/Detail'
import { cx } from '../../../../lib/cx'

export function nextYearWork(quadrant?: string) {
  if (quadrant === 'Assurance' || quadrant === 'Cumulative Impact') return 'Assurance'
  if (quadrant === 'Mitigate') return 'Advisory'
}

export const fixed = (value: number | undefined, digits = 2) => (value === undefined ? '-' : value.toFixed(digits))

const CELLS: Record<string, { row: number; col: number; tone: 'hi' | 'mid' | 'low' }> = {
  Assurance: { row: 1, col: 1, tone: 'mid' },
  Mitigate: { row: 1, col: 2, tone: 'hi' },
  Redeploy: { row: 2, col: 1, tone: 'low' },
  'Cumulative Impact': { row: 2, col: 2, tone: 'mid' },
}

const MAX_DOTS = 4

const TONE_CLASS = {
  hi: 'bg-red-25 border-red-200',
  mid: 'bg-amber-25 border-amber-900',
  low: 'bg-green-25 border-green-500',
}

const DOT_CLASS = { hi: 'bg-red-500', mid: 'bg-amber-400', low: 'bg-green-500' }

const HEAD = 'text-12 leading-[18px] font-medium text-gray-700 text-center'
const SIDE = 'self-center text-12 leading-[18px] font-medium text-gray-700 whitespace-nowrap pr-2'

export function MarciMatrix({ d, scores, only }: { d: Data; scores: Record<string, AuScore>; only?: string }) {
  return (
    <div className="grid grid-cols-[auto_repeat(2,_minmax(0,_1fr))] grid-rows-[auto_repeat(2,_auto)] gap-2 items-stretch">
      <span />
      <span className={HEAD}>Vulnerability low</span>
      <span className={HEAD}>Vulnerability high</span>
      <span className={SIDE}>Impact high</span>
      <span className={SIDE} style={{ gridRow: 3 }}>Impact low</span>
      {QUADRANTS.map((quadrant) => {
        const cell = CELLS[quadrant]
        const ids = Object.keys(scores).filter((id) => scores[id].quadrant === quadrant)
        const work = nextYearWork(quadrant)
        return (
          <div
            key={quadrant}
            className={cx(
              'flex flex-col gap-1 p-4 rounded-xl border border-solid min-h-30',
              only && only !== quadrant && 'opacity-35',
              TONE_CLASS[cell.tone],
            )}
            style={{ gridRow: cell.row + 1, gridColumn: cell.col + 1 }}
          >
            <b className="text-16 leading-[24px] font-semibold text-ink">{quadrant}</b>
            <span className="text-12 leading-[18px] text-gray-700">
              {work ? `Next year: ${work}` : 'Next year: no work (BRD silent)'}
            </span>
            {!only && ids.length > MAX_DOTS && (
              <div className="flex flex-col gap-2">
                <span className="text-gray-700 text-12">{ids.length} Audit Universes, one dot each</span>
                <div className="flex flex-wrap gap-1">
                  {ids.map((id) => {
                    const label = `${d.au.find((a) => a.id === id)?.name ?? id}: impact ${fixed(scores[id].impact, 1)}, vulnerability ${fixed(
                      scores[id].vulnerability,
                    )}`
                    return (
                      <span key={id} title={label}>
                        <Link
                          href={`/it/au/${id}`}
                          aria-label={label}
                          className={({ isHovered, isFocusVisible }) => cx(
                            'block w-3 h-3 rounded-full outline-none transition-[transform] duration-120',
                            (isHovered || isFocusVisible) && '[transform:scale(1.4)] shadow-[0_0_0_2px_var(--color-white),0_0_0_3px_var(--color-brand-600)]',
                            DOT_CLASS[cell.tone],
                          )}
                        />
                      </span>
                    )
                  })}
                </div>
              </div>
            )}
            {!only && ids.length <= MAX_DOTS && (
              <ul className="m-0 pl-4 flex flex-col gap-1 text-14 leading-[20px]">
                {ids.map((id) => (
                  <li key={id}>
                    <DocLink href={`/it/au/${id}`}>{d.au.find((a) => a.id === id)?.name ?? id}</DocLink>
                    {' '}
                    <span className="text-gray-700 text-12">
                      impact {fixed(scores[id].impact, 1)} · vulnerability {fixed(scores[id].vulnerability)}
                    </span>
                  </li>
                ))}
                {!ids.length && <li className="text-gray-700 text-12">None</li>}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}
