import {
  endOfMonth,
  endOfYear,
  getLocalTimeZone,
  parseDate,
  parseDateTime,
  startOfMonth,
  startOfYear,
  today,
  type CalendarDate,
} from '@internationalized/date'
import { Fragment, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarStateContext,
  DateInput,
  DateSegment,
  Heading,
  I18nProvider,
  Popover,
  RangeCalendar,
  RangeCalendarStateContext,
  TimeField,
} from 'react-aria-components'
import { cx } from '../../lib/cx'
import { formatPattern, formatRange, parseDateText, parseStamp, type Lang } from '../../lib/format'
import { Icon } from './Icon'

export interface DateRangeValue {
  start: string
  end: string
}

const LOCALE: Record<Lang, string> = { en: 'en-GB', id: 'id-ID' }

const WORDS = {
  en: {
    open: 'Open calendar',
    prev: 'Previous month',
    next: 'Next month',
    prevYear: 'Previous year',
    nextYear: 'Next year',
    pickMonth: 'Choose month and year',
    today: 'Today',
    clear: 'Clear',
    done: 'Done',
    time: 'Time',
    start: 'Start',
    end: 'End',
    pickStart: 'Pick the first day',
    pickEnd: 'Now pick the last day',
    thisMonth: 'Month',
    thisQuarter: 'Quarter',
    thisYear: 'Year',
    presetTitle: (period: string) => `This ${period.toLowerCase()}`,
    days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    format: 'Type the date as',
    order: 'The end date is before the start date.',
  },
  id: {
    open: 'Buka kalender',
    prev: 'Bulan sebelumnya',
    next: 'Bulan berikutnya',
    prevYear: 'Tahun sebelumnya',
    nextYear: 'Tahun berikutnya',
    pickMonth: 'Pilih bulan dan tahun',
    today: 'Hari ini',
    clear: 'Hapus',
    done: 'Selesai',
    time: 'Waktu',
    start: 'Mulai',
    end: 'Selesai',
    pickStart: 'Pilih hari pertama',
    pickEnd: 'Sekarang pilih hari terakhir',
    thisMonth: 'Bulan',
    thisQuarter: 'Kuartal',
    thisYear: 'Tahun',
    presetTitle: (period: string) => `${period} ini`,
    days: (n: number) => `${n} hari`,
    format: 'Ketik tanggal seperti',
    order: 'Tanggal akhir sebelum tanggal mulai.',
  },
}
type Words = (typeof WORDS)['en']

const SR_ONLY = 'absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap'
const RING = 'shadow-focus'
const TEXT =
  'min-w-0 h-full p-0 border-0 bg-transparent font-sans text-14 leading-[20px] text-ink tabular-nums outline-none placeholder:text-gray-500'
const POP = 'rounded-xl bg-white border border-line-strong shadow-pop outline-none'
const POP_IN = '[animation-name:ams-drop-in-scale] [animation-duration:200ms] [animation-timing-function:var(--ease-standard)]'
const CAL = 'flex flex-col gap-1 w-[calc(7_*_32px)]'
const TIME_ROW = 'flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-t-line'
const TIME_LABEL = 'text-12 leading-[18px] text-gray-700'

const pad = (n: number) => String(n).padStart(2, '0')

function dayOf(value?: string) {
  const p = parseStamp(value)
  return p ? parseDate(`${p.y}-${pad(p.m)}-${pad(p.d)}`) : null
}

function dayTimeOf(value?: string) {
  const p = parseStamp(value)
  return p ? parseDateTime(`${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`) : null
}

function stamp(date: { year: number; month: number; day: number; hour?: number; minute?: number }, withTime: boolean) {
  const day = `${date.year}-${pad(date.month)}-${pad(date.day)}`
  return withTime ? `${day} ${pad(date.hour ?? 0)}:${pad(date.minute ?? 0)}` : day
}

const clockOf = (value: string) => (parseStamp(value)?.time ? value.slice(10) : ' 00:00')

const daysBetween = (end: string, start: string) => Math.round((Date.parse(end.slice(0, 10)) - Date.parse(start.slice(0, 10))) / 864e5) + 1

const monthLabel = (date: { year: number; month: number }, locale: string, style: 'long' | 'short' = 'long') =>
  new Intl.DateTimeFormat(locale, { month: style, year: style === 'long' ? 'numeric' : undefined, timeZone: 'UTC' }).format(
    new Date(Date.UTC(date.year, date.month - 1, 1)),
  )

type Picker = ReturnType<typeof usePicker>

// A modal marks everything outside it inert and traps focus inside its dialog, so the calendar portals into that dialog.
const portalOf = (el: HTMLElement | null) => el?.closest('[role="dialog"],[role="alertdialog"]') ?? undefined

function usePicker(locked: boolean) {
  const box = useRef<HTMLDivElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [focusCal, setFocusCal] = useState(false)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!box.current?.contains(target) && !pop.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open])
  const show = (focus: boolean) => {
    if (locked) return
    setFocusCal(focus)
    setOpen(true)
  }
  return { box, pop, open, setOpen, focusCal, show }
}

type Typed = ReturnType<typeof useTyped>

function useTyped(value: string, withTime: boolean, fmt: (v: string) => string, commit: (v: string) => void) {
  const [text, setText] = useState(fmt(value))
  const [bad, setBad] = useState(false)
  // A calendar pick blurs the input after the value changes but before the text resyncs; only typed text may commit.
  const edited = useRef(false)
  useEffect(() => {
    setText(fmt(value))
    setBad(false)
    edited.current = false
  }, [value])
  const type = (next: string) => {
    edited.current = true
    setText(next)
  }
  const done = () => {
    if (!edited.current) return true
    const typed = text.trim()
    if (!typed) {
      edited.current = false
      setBad(false)
      if (value) commit('')
      return true
    }
    const parsed = parseDateText(typed, withTime)
    if (!parsed) {
      setBad(true)
      return false
    }
    edited.current = false
    setBad(false)
    setText(fmt(parsed))
    if (parsed !== value) commit(parsed)
    return true
  }
  return { text, setText: type, bad, done }
}

function onKey(e: KeyboardEvent, picker: Picker, done: () => boolean) {
  if (e.key === 'Enter') {
    e.preventDefault()
    if (done()) picker.setOpen(false)
  } else if (e.key === 'Escape' && picker.open) {
    e.preventDefault()
    picker.setOpen(false)
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    picker.show(true)
  }
}

function FieldLabel({ id, label, hidden, required }: { id: string; label: ReactNode; hidden?: boolean; required?: boolean }) {
  return (
    <label htmlFor={id} className={cx('flex gap-0.5 text-14 leading-[20px] font-medium text-gray-700', hidden && SR_ONLY)}>
      {label}
      {required && (
        <span aria-hidden className="text-red-700">
          *
        </span>
      )}
    </label>
  )
}

function FieldHelp({ description, errorMessage }: { description?: ReactNode; errorMessage?: ReactNode }) {
  if (errorMessage)
    return (
      <span role="alert" className="text-12 leading-[18px] text-red-700">
        {errorMessage}
      </span>
    )
  if (description) return <span className="text-12 leading-[18px] text-gray-700">{description}</span>
  return null
}

function Control({
  picker,
  md,
  fixed,
  disabled,
  invalid,
  words,
  children,
}: {
  picker: Picker
  md: boolean
  fixed: boolean
  disabled?: boolean
  invalid: boolean
  words: Words
  children: ReactNode
}) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const active = (focused || picker.open) && !fixed
  return (
    <div
      ref={picker.box}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      onClick={(e) => {
        const target = e.target as HTMLElement
        if (target.closest('button')) return
        if (target === e.currentTarget) e.currentTarget.querySelector('input')?.focus()
        picker.show(false)
      }}
      className={cx(
        'relative flex items-center gap-2 w-full [box-sizing:border-box] ps-3 pe-1 rounded-lg transition-[box-shadow] duration-120',
        md ? 'h-8' : 'h-9',
        fixed ? 'bg-gray-50' : 'bg-white',
        invalid
          ? 'shadow-[inset_0_0_0_1px_var(--color-red-700)]'
          : active
            ? 'shadow-field-focus'
            : fixed
              ? 'shadow-[inset_0_0_0_1px_var(--color-line)]'
              : hovered
                ? 'shadow-[inset_0_0_0_1px_var(--color-gray-400)]'
                : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
        disabled && 'cursor-not-allowed',
      )}
    >
      {children}
      {!fixed && (
        <Button
          aria-label={words.open}
          aria-expanded={picker.open}
          excludeFromTabOrder
          onPress={() => (picker.open ? picker.setOpen(false) : picker.show(true))}
          className={({ isHovered, isPressed, isFocusVisible }) =>
            cx(
              'grid place-items-center ml-auto shrink-0 p-0 border-0 rounded-sm cursor-pointer outline-none',
              md ? 'w-6 h-6' : 'w-7 h-7',
              isHovered || isPressed ? 'bg-canvas text-brand-600' : 'bg-transparent text-gray-700',
              isFocusVisible && RING,
            )
          }
        >
          <Icon name="calendar" size={16} />
        </Button>
      )}
    </div>
  )
}

function PickerDialog({ label, onClose, children, ref }: { label: string; onClose: () => void; children: ReactNode; ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className="flex flex-col [box-sizing:border-box] w-[calc(7_*_32px_+_2_*_12px)] p-3 outline-none font-sans"
    >
      {children}
    </div>
  )
}

function Chip({
  children,
  onPress,
  primary,
  quiet,
  label,
}: {
  children: ReactNode
  onPress: () => void
  primary?: boolean
  quiet?: boolean
  label?: string
}) {
  return (
    <Button
      aria-label={label}
      onPress={onPress}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'h-6 px-2 whitespace-nowrap border-0 rounded-full font-sans text-12 leading-[18px] font-medium cursor-pointer outline-none',
          primary ? (isHovered ? 'bg-brand-700' : 'bg-brand-600') : isHovered ? 'bg-canvas' : 'bg-transparent',
          primary ? 'text-white' : isHovered ? 'text-brand-600' : quiet ? 'text-gray-700' : 'text-ink',
          isFocusVisible ? RING : primary || quiet ? 'shadow-none' : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
        )
      }
    >
      {children}
    </Button>
  )
}

function TimeInput({
  value,
  onChange,
  label,
}: {
  value: ReturnType<typeof dayTimeOf>
  onChange: (value: ReturnType<typeof dayTimeOf>) => void
  label: string
}) {
  return (
    <TimeField aria-label={label} value={value} onChange={onChange} hourCycle={24} shouldForceLeadingZeros isDisabled={!value} className="flex">
      <DateInput className="flex items-center text-14 leading-[20px] text-ink tabular-nums outline-none h-7 px-2 rounded-lg shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
        {(segment) => (
          <DateSegment
            segment={segment}
            className={({ isFocused, isPlaceholder }) =>
              cx(
                'px-px rounded-[3px] outline-none caret-transparent',
                isFocused ? 'bg-brand-600 text-white' : isPlaceholder && 'text-gray-500',
              )
            }
          />
        )}
      </DateInput>
    </TimeField>
  )
}

function CalendarBody({ words, locale }: { words: Words; locale: string }) {
  const single = useContext(CalendarStateContext)
  const range = useContext(RangeCalendarStateContext)
  const state = single ?? range
  const [picking, setPicking] = useState(false)
  const focused = state?.focusedDate
  const setFocused = (date: CalendarDate) => state?.setFocusedDate(date)
  const now = today(getLocalTimeZone())
  const navButton = ({ isHovered, isFocusVisible }: { isHovered: boolean; isFocusVisible: boolean }) =>
    cx(
      'grid place-items-center w-7 h-7 p-0 border-0 rounded-sm cursor-pointer outline-none',
      isHovered ? 'bg-canvas text-brand-600' : 'bg-transparent text-ink',
      isFocusVisible && RING,
    )
  return (
    <>
      <header className="flex items-center justify-between gap-1 mb-1">
        <Heading className={SR_ONLY} />
        <Button
          slot={null}
          aria-label={words.pickMonth}
          aria-expanded={picking}
          onPress={() => setPicking(!picking)}
          className={({ isHovered, isFocusVisible }) =>
            cx(
              'inline-flex items-center gap-1 h-7 px-2 ml-[calc(-1_*_8px)] border-0 rounded-sm font-sans text-14 leading-[20px] font-semibold text-ink cursor-pointer outline-none',
              isHovered ? 'bg-canvas' : 'bg-transparent',
              isFocusVisible && RING,
            )
          }
        >
          {focused && (picking ? String(focused.year) : monthLabel(focused, locale))}
          <span className={cx('inline-flex text-gray-700 transition-[transform] duration-120', picking && '[transform:rotate(180deg)]')}>
            <Icon name="chev" size={12} />
          </span>
        </Button>
        <span className="flex gap-0.5">
          {picking ? (
            <>
              <Button slot={null} aria-label={words.prevYear} onPress={() => focused && setFocused(focused.subtract({ years: 1 }))} className={navButton}>
                <Icon name="left" size={16} />
              </Button>
              <Button slot={null} aria-label={words.nextYear} onPress={() => focused && setFocused(focused.add({ years: 1 }))} className={navButton}>
                <Icon name="right" size={16} />
              </Button>
            </>
          ) : (
            <>
              <Button slot="previous" aria-label={words.prev} className={navButton}>
                <Icon name="left" size={16} />
              </Button>
              <Button slot="next" aria-label={words.next} className={navButton}>
                <Icon name="right" size={16} />
              </Button>
            </>
          )}
        </span>
      </header>
      {picking && focused ? (
        <div role="group" aria-label={words.pickMonth} className="grid grid-cols-[repeat(3,_1fr)] gap-1 py-1">
          {Array.from({ length: 12 }, (_, i) => {
            const month = focused.set({ month: i + 1, day: 1 })
            const on = i + 1 === focused.month
            const current = month.year === now.year && i + 1 === now.month
            return (
              <Button
                key={i}
                slot={null}
                onPress={() => {
                  setFocused(month)
                  setPicking(false)
                }}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'h-8 border-0 rounded-full font-sans text-12 leading-[18px] cursor-pointer outline-none',
                    on ? 'bg-brand-600' : isHovered ? 'bg-canvas' : 'bg-transparent',
                    on ? 'text-white' : current ? 'text-brand-600' : 'text-ink',
                    (on || current) && 'font-semibold',
                    isFocusVisible && RING,
                  )
                }
              >
                {monthLabel(month, locale, 'short')}
              </Button>
            )
          })}
        </div>
      ) : (
        <CalendarGrid weekdayStyle="short" className="w-full table-fixed border-collapse [border-spacing:0]">
          <CalendarGridHeader>
            {(day) => (
              <CalendarHeaderCell className="w-8 h-6 text-12 leading-[18px] font-medium text-gray-700 text-center">{day.slice(0, 2)}</CalendarHeaderCell>
            )}
          </CalendarGridHeader>
          <CalendarGridBody>
            {(date) => (
              <CalendarCell
                date={date}
                className={({ isSelected, isSelectionStart, isSelectionEnd, isOutsideMonth }) =>
                  cx(
                    'grid place-items-center w-full min-w-8 h-7 my-0.5 outline-none',
                    !!range && isSelected && !isOutsideMonth && 'bg-brand-50',
                    !!range && isSelectionStart && 'rounded-ss-full rounded-es-full',
                    !!range && isSelectionEnd && 'rounded-se-full rounded-ee-full',
                    isOutsideMonth ? 'cursor-default' : 'cursor-pointer',
                  )
                }
              >
                {({
                  formattedDate,
                  isSelected,
                  isSelectionStart,
                  isSelectionEnd,
                  isToday,
                  isHovered,
                  isFocusVisible,
                  isDisabled,
                  isUnavailable,
                  isOutsideMonth,
                }) => {
                  const on = range ? isSelectionStart || isSelectionEnd : isSelected
                  const off = isDisabled || isUnavailable
                  return (
                    <span
                      className={cx(
                        'relative grid place-items-center w-7 h-7 rounded-full text-12 leading-[18px] tabular-nums',
                        on ? 'bg-brand-600 font-semibold' : isHovered && 'bg-canvas',
                        off ? 'text-gray-400 cursor-not-allowed [text-decoration:line-through]' : on ? 'text-white' : 'text-ink',
                        isFocusVisible && RING,
                        isOutsideMonth && 'invisible',
                      )}
                    >
                      {formattedDate}
                      {isToday && (
                        <i
                          aria-hidden
                          className={cx('absolute bottom-[3px] left-1/2 w-1 h-1 -ml-0.5 rounded-full', on ? 'bg-white' : 'bg-brand-600')}
                        />
                      )}
                    </span>
                  )
                }}
              </CalendarCell>
            )}
          </CalendarGridBody>
        </CalendarGrid>
      )}
    </>
  )
}

function RangeStatus({ words, locale }: { words: Words; locale: Lang }) {
  const state = useContext(RangeCalendarStateContext)
  if (!state) return null
  const picked = state.value
  const set = !!picked && !state.anchorDate
  const text = state.anchorDate
    ? words.pickEnd
    : picked
      ? `${formatRange(stamp(picked.start, false), stamp(picked.end, false), locale)} (${words.days(daysBetween(stamp(picked.end, false), stamp(picked.start, false)))})`
      : words.pickStart
  return (
    <p aria-live="polite" className={cx('m-0 mt-1 text-12 leading-[18px] text-center', set ? 'text-ink font-medium' : 'text-gray-700')}>
      {text}
    </p>
  )
}

interface DateFieldBaseProps {
  label: string
  withTime?: boolean
  format?: string
  locale?: Lang
  minValue?: string
  maxValue?: string
  description?: ReactNode
  errorMessage?: ReactNode
  labelHidden?: boolean
  size?: 'lg' | 'md'
  isRequired?: boolean
  isDisabled?: boolean
  isReadOnly?: boolean
  id?: string
}

export function DateField({
  label,
  value = '',
  onChange,
  withTime = false,
  format,
  locale = 'en',
  minValue,
  maxValue,
  description,
  errorMessage,
  labelHidden,
  size = 'lg',
  isRequired,
  isDisabled,
  isReadOnly,
  id,
}: DateFieldBaseProps & { value?: string; onChange?: (value: string) => void }) {
  const words = WORDS[locale]
  const fixed = !!(isReadOnly || isDisabled)
  const fmt = (v: string) => formatPattern(v, format ?? (withTime ? 'D MMM YYYY, HH:mm' : 'D MMM YYYY'), locale)
  const picker = usePicker(fixed)
  const typed = useTyped(value, withTime, fmt, (v) => onChange?.(v))
  const autoId = useId()
  const inputId = id ?? autoId
  const pick = (date: CalendarDate) => {
    onChange?.(stamp(date, false) + (withTime ? clockOf(value) : ''))
    if (!withTime) picker.setOpen(false)
  }
  return (
    <div className="flex flex-col gap-1 w-full min-w-0 font-sans">
      <FieldLabel id={inputId} label={label} hidden={labelHidden} required={isRequired} />
      <Control picker={picker} md={size === 'md'} fixed={fixed} disabled={isDisabled} invalid={typed.bad || !!errorMessage} words={words}>
        <input
          id={inputId}
          value={typed.text}
          placeholder={withTime ? 'DD-MM-YYYY HH:mm' : 'DD-MM-YYYY'}
          readOnly={isReadOnly}
          disabled={isDisabled}
          required={isRequired}
          aria-invalid={typed.bad || undefined}
          autoComplete="off"
          onChange={(e) => typed.setText(e.target.value)}
          onBlur={() => typed.done()}
          onKeyDown={(e) => onKey(e, picker, typed.done)}
          className={cx('flex-1', TEXT)}
        />
      </Control>
      <FieldHelp
        description={description}
        errorMessage={typed.bad ? `${words.format} ${withTime ? '22-11-2026 14:30' : '22-11-2026'}.` : errorMessage}
      />
      <Popover
        triggerRef={picker.box}
        isOpen={picker.open}
        onOpenChange={(open) => open && picker.setOpen(true)}
        isNonModal
        UNSTABLE_portalContainer={portalOf(picker.box.current)}
        offset={4}
        placement="bottom start"
        className={({ isEntering }) => cx(POP, isEntering && POP_IN)}
      >
        <PickerDialog label={label} ref={picker.pop} onClose={() => picker.setOpen(false)}>
          <I18nProvider locale={LOCALE[locale]}>
            <Calendar
              aria-label={label}
              value={dayOf(value)}
              onChange={pick}
              autoFocus={picker.focusCal}
              minValue={dayOf(minValue) ?? undefined}
              maxValue={dayOf(maxValue) ?? undefined}
              className={CAL}
            >
              <CalendarBody words={words} locale={LOCALE[locale]} />
            </Calendar>
            {withTime && (
              <div className={TIME_ROW}>
                <span className={TIME_LABEL}>{words.time}</span>
                <TimeInput value={dayTimeOf(value)} onChange={(t) => t && onChange?.(stamp(t, true))} label={words.time} />
              </div>
            )}
          </I18nProvider>
          <footer className="flex flex-wrap items-center gap-1 mt-2 pt-2 border-t border-t-line">
            <Chip onPress={() => pick(today(getLocalTimeZone()))}>{words.today}</Chip>
            <span className="flex-1" />
            {value && (
              <Chip
                quiet
                onPress={() => {
                  onChange?.('')
                  picker.setOpen(false)
                }}
              >
                {words.clear}
              </Chip>
            )}
            {withTime && (
              <Chip primary onPress={() => picker.setOpen(false)}>
                {words.done}
              </Chip>
            )}
          </footer>
        </PickerDialog>
      </Popover>
    </div>
  )
}

export function DateRangeField({
  label,
  value,
  onChange,
  withTime = false,
  format,
  locale = 'en',
  minValue,
  maxValue,
  description,
  errorMessage,
  labelHidden,
  size = 'lg',
  isRequired,
  isDisabled,
  isReadOnly,
  id,
}: DateFieldBaseProps & { value?: DateRangeValue | null; onChange?: (value: DateRangeValue) => void }) {
  const words = WORDS[locale]
  const fixed = !!(isReadOnly || isDisabled)
  const start = value?.start ?? ''
  const end = value?.end ?? ''
  const fmt = (v: string) => formatPattern(v, format ?? (withTime ? 'D MMM YYYY, HH:mm' : 'D MMM YYYY'), locale)
  const picker = usePicker(fixed)
  const first = useTyped(start, withTime, fmt, (v) => onChange?.({ start: v, end }))
  const last = useTyped(end, withTime, fmt, (v) => onChange?.({ start, end: v }))
  const autoId = useId()
  const inputId = id ?? autoId
  const from = dayOf(start)
  const to = dayOf(end)
  const reversed = !!start && !!end && start.slice(0, 10) > end.slice(0, 10)
  const pickRange = (range: { start: CalendarDate; end: CalendarDate } | null) =>
    onChange?.({
      start: range ? stamp(range.start, false) + (withTime ? clockOf(start) : '') : '',
      end: range ? stamp(range.end, false) + (withTime ? clockOf(end) : '') : '',
    })
  const now = today(getLocalTimeZone())
  const quarter = startOfMonth(now.set({ month: Math.floor((now.month - 1) / 3) * 3 + 1 }))
  const preset = (a: CalendarDate, b: CalendarDate) => {
    pickRange({ start: a, end: b })
    picker.setOpen(false)
  }
  const days = start && end && !reversed ? daysBetween(end, start) : 0
  const error = first.bad || last.bad ? `${words.format} 22-11-2026.` : reversed ? words.order : errorMessage
  return (
    <div className="flex flex-col gap-1 w-full min-w-0 font-sans">
      <FieldLabel id={inputId} label={label} hidden={labelHidden} required={isRequired} />
      <Control
        picker={picker}
        md={size === 'md'}
        fixed={fixed}
        disabled={isDisabled}
        invalid={first.bad || last.bad || reversed || !!errorMessage}
        words={words}
      >
        {[first, last].map((typed: Typed, i) => (
          <Fragment key={i}>
            {i === 1 && (
              <span aria-hidden className="inline-flex shrink-0 text-gray-500">
                <Icon name="right" size={14} />
              </span>
            )}
            <input
              id={i === 0 ? inputId : undefined}
              aria-label={i === 0 ? undefined : `${label}, ${words.end.toLowerCase()}`}
              value={typed.text}
              placeholder="DD-MM-YYYY"
              readOnly={isReadOnly}
              disabled={isDisabled}
              required={isRequired}
              aria-invalid={typed.bad || undefined}
              autoComplete="off"
              onChange={(e) => typed.setText(e.target.value)}
              onBlur={() => typed.done()}
              onKeyDown={(e) => onKey(e, picker, typed.done)}
              className={cx(TEXT, '[flex:0_auto] w-[11.5ch]')}
            />
          </Fragment>
        ))}
        <span className="flex-1" />
        {days > 0 && (
          <span className="shrink-0 px-2 rounded-full bg-canvas text-12 leading-[18px] text-gray-700 whitespace-nowrap">{words.days(days)}</span>
        )}
      </Control>
      <FieldHelp description={description} errorMessage={error} />
      <Popover
        triggerRef={picker.box}
        isOpen={picker.open}
        onOpenChange={(open) => open && picker.setOpen(true)}
        isNonModal
        UNSTABLE_portalContainer={portalOf(picker.box.current)}
        offset={4}
        placement="bottom start"
        className={({ isEntering }) => cx(POP, isEntering && POP_IN)}
      >
        <PickerDialog label={label} ref={picker.pop} onClose={() => picker.setOpen(false)}>
          <I18nProvider locale={LOCALE[locale]}>
            <RangeCalendar
              aria-label={label}
              value={from && to && !reversed ? { start: from, end: to } : null}
              onChange={(range) => {
                pickRange(range)
                if (!withTime) picker.setOpen(false)
              }}
              autoFocus={picker.focusCal}
              minValue={dayOf(minValue) ?? undefined}
              maxValue={dayOf(maxValue) ?? undefined}
              className={CAL}
            >
              <CalendarBody words={words} locale={LOCALE[locale]} />
              <RangeStatus words={words} locale={locale} />
            </RangeCalendar>
            {withTime && start && end && (
              <div className={TIME_ROW}>
                <span className={TIME_LABEL}>{words.start}</span>
                <TimeInput value={dayTimeOf(start)} onChange={(t) => t && onChange?.({ start: stamp(t, true), end })} label={words.start} />
                <span className={TIME_LABEL}>{words.end}</span>
                <TimeInput value={dayTimeOf(end)} onChange={(t) => t && onChange?.({ start, end: stamp(t, true) })} label={words.end} />
              </div>
            )}
          </I18nProvider>
          <footer className="items-center gap-1 mt-2 pt-2 border-t border-t-line grid grid-cols-[repeat(3,_minmax(0,_1fr))]">
            <Chip onPress={() => preset(startOfMonth(now), endOfMonth(now))} label={words.presetTitle(words.thisMonth)}>
              {words.thisMonth}
            </Chip>
            <Chip onPress={() => preset(quarter, endOfMonth(quarter.add({ months: 2 })))} label={words.presetTitle(words.thisQuarter)}>
              {words.thisQuarter}
            </Chip>
            <Chip onPress={() => preset(startOfYear(now), endOfYear(now))} label={words.presetTitle(words.thisYear)}>
              {words.thisYear}
            </Chip>
          </footer>
          {(start || withTime) && (
            <footer className="flex justify-end gap-1 mt-1">
              {start && (
                <Chip
                  quiet
                  onPress={() => {
                    onChange?.({ start: '', end: '' })
                    picker.setOpen(false)
                  }}
                >
                  {words.clear}
                </Chip>
              )}
              {withTime && (
                <Chip primary onPress={() => picker.setOpen(false)}>
                  {words.done}
                </Chip>
              )}
            </footer>
          )}
        </PickerDialog>
      </Popover>
    </div>
  )
}
