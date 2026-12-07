import { cx } from '../../lib/cx'
import { formatStamp, relativeTime } from '../../lib/format'
import { Avatar } from './Avatar'

export interface HistoryEvent {
  at: string
  user: string
  action: string
  role?: string
  note?: string
}

type Kind = 'submit' | 'approve' | 'reject' | 'reset'

export const actionKind = (action: string): Kind =>
  /^Reject/.test(action) ? 'reject' : /^Approve/.test(action) ? 'approve' : /^Reset/.test(action) ? 'reset' : 'submit'

export const RING: Record<Kind, string> = { submit: '#A9DCF3', approve: '#8CCBA8', reject: '#F0A39C', reset: '#C9D2DE' }
const ACTION_TEXT: Record<Kind, string> = { submit: 'text-ink', approve: 'text-[#14653f]', reject: 'text-red-700', reset: 'text-ink' }

export function History({
  events,
  empty = 'No history yet.',
  showRole = true,
}: {
  events: HistoryEvent[]
  empty?: string
  showRole?: boolean
}) {
  if (!events.length) return <p className="text-gray-700 m-0">{empty}</p>
  return (
    <ol className="list-none m-0 p-0 font-sans text-14">
      {events.map((ev, i) => {
        const kind = actionKind(ev.action)
        return (
          <li
            key={`${ev.at}-${i}`}
            className={cx(
              "relative grid grid-cols-[28px_minmax(0,1fr)] gap-3 pb-4 text-ink leading-[20px] [animation:ams-rise-in_.45s_var(--ease-emph)_both] motion-reduce:[animation:none] after:content-[''] after:absolute after:left-[13.5px] after:top-8 after:bottom-0.5 after:w-px after:[background-image:linear-gradient(var(--color-line-strong),var(--color-line))]",
              i === events.length - 1 && 'after:hidden',
            )}
          >
            <Avatar name={ev.user} size="sm" ring={RING[kind]} breathe={i === 0} />
            <div className="min-w-0 pt-[3px]">
              <div>
                <b className={ACTION_TEXT[kind]}>{ev.action.replace(/ \(.*\)$/, '')}</b> by {ev.user}
                {showRole && <span className="text-gray-700"> {ev.role}</span>}
              </div>
              <time
                dateTime={ev.at.replace(' ', 'T')}
                title={formatStamp(ev.at)}
                className="font-sans text-12 text-gray-700 tracking-[.02em]"
              >
                {relativeTime(ev.at)}
              </time>
              {ev.note && (
                <div className="mt-1.5 py-2 px-3 rounded-md bg-canvas shadow-[inset_0_0_0_1px_var(--color-line)] text-ink">
                  {ev.note}
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
