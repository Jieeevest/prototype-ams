import type { ReactNode } from 'react'
import { Checkbox as AriaCheckbox, CheckboxGroup, Label, Radio, RadioGroup } from 'react-aria-components'
import { Avatar } from '../../../../components/ui/Avatar'
import type { DateRangeValue } from '../../../../components/ui/DateRangeField'
import { Icon } from '../../../../components/ui/Icon'
import { Tag } from '../../../../components/ui/Tag'
import { cx } from '../../../../lib/cx'
import type { User } from '../../../../lib/types'
import { useData, type Data } from '../../data'

export function RadioDot({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cx('shrink-0 mt-0.5 grid place-items-center w-4 h-4 rounded-full border', on ? 'border-brand-600' : 'border-gray-400 bg-white')}>
      {on && <span className="w-2 h-2 rounded-full bg-brand-600" />}
    </span>
  )
}

function CheckMark({ on, disabled }: { on: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden
      className={cx('shrink-0 mt-0.5 grid place-items-center w-4 h-4 rounded-sm border text-white', on ? 'border-brand-600 bg-brand-600' : 'border-gray-400 bg-white', disabled && 'opacity-60')}
    >
      {on && <Icon name="check" size={12} />}
    </span>
  )
}

export function GroupLabel({ required, children }: { required?: boolean; children: ReactNode }) {
  return (
    <Label className="text-14 leading-[20px] font-medium text-ink font-sans">
      {children}
      {required && (
        <span aria-hidden className="ml-0.5 text-red-700">
          *
        </span>
      )}
    </Label>
  )
}

function loadOf(d: Data, uid: string, period: DateRangeValue, skipMapa?: string) {
  const active = d.mapa.filter((m) => m.id !== skipMapa && m.status !== 'Closed' && [m.ma, m.kta, ...(m.ktas ?? []), ...m.team].includes(uid))
  const overlap = active.filter((m) => !!period.start && !!period.end && !!m.start && !!m.end && m.start <= period.end && m.end >= period.start)
  return { active: active.length, overlap: overlap.map((m) => m.name) }
}

const PERSON_LIST = 'flex flex-col min-w-0 rounded-lg border border-line bg-white divide-y divide-line overflow-hidden'

const personControl = ({ isFocusVisible, isDisabled }: { isFocusVisible: boolean; isDisabled: boolean }) =>
  cx(
    'flex-1 flex items-center gap-3 min-w-0 px-3 py-2.5 font-sans',
    isDisabled ? 'cursor-not-allowed' : 'cursor-pointer',
    isFocusVisible ? 'outline-2 -outline-offset-2 outline-brand-600' : 'outline-none',
  )

function PersonOption({
  user,
  on,
  multiple,
  sub,
  load,
  isDisabled,
  children,
}: {
  user: User
  on: boolean
  multiple?: boolean
  sub?: string
  load: ReturnType<typeof loadOf>
  isDisabled?: boolean
  children?: ReactNode
}) {
  const content = (
    <>
      {multiple ? <CheckMark on={on} disabled={isDisabled} /> : <RadioDot on={on} />}
      <Avatar name={user.name} size="sm" />
      <span className="flex-1 flex flex-col min-w-0">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 min-w-0">
          <span className="flex items-baseline gap-2 min-w-0">
            <b className="text-14 leading-[20px] font-semibold text-ink truncate">{user.name}</b>
            {sub && <span className="shrink-0 text-12 leading-[18px] text-gray-700">{sub}</span>}
          </span>
          <Tag label={load.active ? `${load.active} project aktif` : 'Tersedia'} tone={load.active ? 'grey' : 'green'} size="sm" />
        </span>
        {load.overlap.length > 0 && <span className="text-12 leading-[18px] text-gray-700">Beririsan: {load.overlap.join(', ')}</span>}
      </span>
    </>
  )
  return (
    <div className={cx('flex items-center min-w-0 transition-colors duration-120', on ? 'bg-brand-50' : 'has-[>label[data-hovered]]:bg-gray-50')}>
      {multiple ? (
        <AriaCheckbox value={user.id} isDisabled={isDisabled} className={personControl}>
          {content}
        </AriaCheckbox>
      ) : (
        <Radio value={user.id} className={personControl}>
          {content}
        </Radio>
      )}
      {children}
    </div>
  )
}

interface Scope {
  period: DateRangeValue
  skipMapa?: string
}

export function MaList({ value, onChange, period, skipMapa }: Scope & { value: string; onChange: (id: string) => void }) {
  const d = useData()
  return (
    <RadioGroup value={value || null} onChange={onChange} isRequired className="flex flex-col gap-1.5 min-w-0">
      <GroupLabel required>Manajer Audit (MA)</GroupLabel>
      <div className={PERSON_LIST}>
        {d.users
          .filter((u) => u.role === 'MA')
          .map((u) => (
            <PersonOption key={u.id} user={u} on={value === u.id} load={loadOf(d, u.id, period, skipMapa)} />
          ))}
      </div>
    </RadioGroup>
  )
}

export function KtaList({
  value,
  inisiator,
  onChange,
  onInisiator,
  period,
  skipMapa,
}: Scope & { value: string[]; inisiator: string; onChange: (ids: string[]) => void; onInisiator: (id: string) => void }) {
  const d = useData()
  return (
    <CheckboxGroup value={value} onChange={onChange} isRequired className="flex flex-col gap-1.5 min-w-0">
      <span className="flex items-end justify-between gap-3">
        <GroupLabel required>Ketua Tim Audit (KTA)</GroupLabel>
        <span aria-hidden className="shrink-0 w-20 max-[640px]:w-14 text-center text-12 leading-[18px] text-gray-700 font-sans">
          Inisiator
        </span>
      </span>
      <RadioGroup aria-label="KTA Inisiator" value={inisiator || null} onChange={onInisiator} className={PERSON_LIST}>
        {d.users
          .filter((u) => u.role === 'KTA')
          .map((u) => (
            <PersonOption key={u.id} user={u} on={value.includes(u.id)} multiple load={loadOf(d, u.id, period, skipMapa)}>
              <span className="shrink-0 w-20 max-[640px]:w-14 grid place-items-center">
                {value.includes(u.id) && (
                  <Radio
                    value={u.id}
                    aria-label={u.name}
                    className={({ isFocusVisible }) => cx('grid place-items-center w-8 h-8 rounded-full cursor-pointer', isFocusVisible ? 'outline-2 outline-brand-600' : 'outline-none')}
                  >
                    {({ isSelected }) => <RadioDot on={isSelected} />}
                  </Radio>
                )}
              </span>
            </PersonOption>
          ))}
      </RadioGroup>
    </CheckboxGroup>
  )
}

export function AtaList({
  value,
  onChange,
  period,
  skipMapa,
  roles = ['ATA', 'ATA2'],
  lockedNote,
  extra,
}: Scope & {
  value: string[]
  onChange: (ids: string[]) => void
  roles?: string[]
  lockedNote?: (id: string) => string | undefined
  extra?: (user: User) => ReactNode
}) {
  const d = useData()
  return (
    <CheckboxGroup value={value} onChange={onChange} aria-label="Anggota Tim Audit" className={PERSON_LIST}>
      {d.users
        .filter((u) => roles.includes(u.role))
        .map((u) => {
          const note = lockedNote?.(u.id)
          return (
            <PersonOption key={u.id} user={u} on={value.includes(u.id)} multiple sub={note ?? u.jabatan} isDisabled={!!note} load={loadOf(d, u.id, period, skipMapa)}>
              {value.includes(u.id) && extra?.(u)}
            </PersonOption>
          )
        })}
    </CheckboxGroup>
  )
}
