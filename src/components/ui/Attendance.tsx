import { useState } from 'react'
import { Button as AriaButton } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { Avatar } from './Avatar'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { TextField } from './TextField'
import { toast } from './Toast'

export interface Attendee {
  name: string
  unit: string
  at: string
  via: string
}

const FACES = 5

function AttendeeRow({ person, manualTag }: { person: Attendee; manualTag?: boolean }) {
  return (
    <li className="flex items-center gap-2 py-2 border-b border-b-line min-w-0">
      <Avatar name={person.name} size="sm" />
      <span className="flex-1 flex flex-col min-w-0">
        <span className="overflow-hidden text-ellipsis whitespace-nowrap text-14 leading-[20px] text-ink">{person.name}</span>
        <span className="m-0 text-12 leading-[18px] text-gray-700">{person.unit}</span>
      </span>
      <span className="inline-flex items-center gap-1 shrink-0 text-12 leading-[18px] text-gray-700 tabular-nums">
        {manualTag && person.via === 'Manual' && (
          <span className="py-0 px-1 rounded-sm bg-brand-100 text-10 font-semibold text-brand-800">Added by hand</span>
        )}
        {person.at}
      </span>
    </li>
  )
}

export function AttendanceList({ list }: { list: Attendee[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-2 font-sans">
      <AriaButton
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'flex items-center gap-3 w-full py-2 px-3 border-0 rounded-lg text-start font-sans cursor-pointer outline-none',
            isHovered ? 'bg-line' : 'bg-canvas',
            isFocusVisible && 'shadow-[0_0_0_2px_var(--color-brand-600)]',
          )
        }
      >
        <span className="flex items-center" aria-hidden>
          {list.slice(0, FACES).map((p) => (
            <span key={p.name} className="inline-flex -ml-1.5 first:ml-0 rounded-full shadow-[0_0_0_2px_var(--color-canvas)]">
              <Avatar name={p.name} size="sm" />
            </span>
          ))}
          {list.length > FACES && (
            <span className="grid place-items-center min-w-6 h-6 -ml-1.5 px-1 rounded-full bg-white shadow-[0_0_0_2px_var(--color-canvas)] text-11 font-semibold text-ink">
              +{list.length - FACES}
            </span>
          )}
        </span>
        <span className="flex-1 flex flex-col min-w-0 whitespace-nowrap">
          <b className="text-14 leading-[20px] font-semibold text-ink">{list.length} attended</b>
          <span className="m-0 text-12 leading-[18px] text-gray-700">{open ? 'Hide list' : 'Show who came'}</span>
        </span>
        <span
          className={cx(
            'inline-flex text-gray-500 transition-[transform] duration-200',
            open ? 'transform-none' : '[transform:rotate(-90deg)]',
          )}
        >
          <Icon name="chev" size={16} />
        </span>
      </AriaButton>
      {open && (
        <ol className="grid grid-cols-[repeat(auto-fill,_minmax(220px,_1fr))] gap-[0_16px] m-0 p-0 list-none">
          {list.map((p) => (
            <AttendeeRow key={p.name} person={p} manualTag />
          ))}
        </ol>
      )}
    </div>
  )
}

export function AttendanceDialog({
  code,
  title,
  list,
  onCheckIn,
  onClose,
}: {
  code: string
  title: string
  list: Attendee[]
  onCheckIn: (person: Attendee) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={`Attendance: ${title}`}
      wide
      footer={<Button onPress={onClose}>Done</Button>}
    >
      <div className="grid grid-cols-[260px_minmax(0,_1fr)] max-[720px]:grid-cols-[1fr] gap-6">
        <div className="flex flex-col items-stretch gap-3">
          <span className="grid place-items-center p-4 rounded-xl bg-white shadow-[inset_0_0_0_1px_var(--color-line)]">
            <QrCode value={code} />
          </span>
          <span className="m-0 text-12 leading-[18px] text-gray-700 text-center">Scan with the phone camera to check in</span>
          <div className="flex flex-col gap-2 mt-2 p-3 rounded-xl bg-canvas">
            <span className="text-10 leading-[16px] font-medium tracking-[.04em] uppercase text-gray-700">Simulate a scan</span>
            <TextField label="Name" size="md" value={name} onChange={setName} />
            <TextField label="Unit kerja" size="md" value={unit} onChange={setUnit} />
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                if (!name.trim()) return toast({ tone: 'err', message: 'Name is required.' })
                if (list.some((p) => p.name.toLowerCase() === name.trim().toLowerCase()))
                  return toast({ tone: 'err', message: `${name.trim()} already checked in.` })
                const now = new Date()
                onCheckIn({
                  name: name.trim(),
                  unit: unit.trim() || '-',
                  at: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
                  via: 'QR',
                })
                setName('')
                setUnit('')
              }}
            >
              Check in
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-2 min-w-0">
          <span className="flex items-center gap-2">
            <i className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_0_3px_var(--color-green-100)]" aria-hidden />
            <b className="text-14 leading-[20px] font-semibold text-ink">{list.length} checked in</b>
          </span>
          {list.length ? (
            <ol className="grid gap-[0_16px] m-0 p-0 list-none grid-cols-[1fr] max-h-90 overflow-y-auto">
              {[...list].reverse().map((p) => (
                <AttendeeRow key={p.name} person={p} />
              ))}
            </ol>
          ) : (
            <p className="m-0 text-12 leading-[18px] text-gray-700">Nobody yet. Names appear here as people scan.</p>
          )}
        </div>
      </div>
    </Dialog>
  )
}

export function QrCode({ value }: { value: string }) {
  let seed = 2166136261
  for (const ch of value) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619)
  const rand = () =>
    ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) ^ Math.imul(seed ^ (seed >>> 13), 3266489909)) >>> 0) / 4294967296
  const inFinder = (x: number, y: number) =>
    [
      [0, 0],
      [18, 0],
      [0, 18],
    ].some(([fx, fy]) => x >= fx - 1 && x <= fx + 7 && y >= fy - 1 && y <= fy + 7)
  const cells: string[] = []
  for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) if (!inFinder(x, y) && rand() > 0.52) cells.push(`M${x} ${y}h1v1h-1z`)
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.5} fill="none" stroke="currentColor" strokeWidth={1} />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill="currentColor" />
    </g>
  )
  return (
    <svg viewBox="-1 -1 27 27" role="img" aria-label="Meeting QR code" className="w-50 h-50 text-ink">
      <path d={cells.join('')} fill="currentColor" />
      {finder(0, 0)}
      {finder(18, 0)}
      {finder(0, 18)}
    </svg>
  )
}
