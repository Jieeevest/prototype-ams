export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const LOCALES = {
  en: {
    months: MONTHS,
    short: MONTHS_SHORT,
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
  id: {
    months: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
    days: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
  },
}
export type Lang = keyof typeof LOCALES

export function formatDate(value?: string | null) {
  if (!value) return '-'
  const parts = value.split(/[- ]/)
  if (parts.length < 3) return value
  return `${+parts[2]} ${MONTHS_SHORT[+parts[1] - 1]} ${parts[0]}${parts[3] ? ` ${parts[3]}` : ''}`
}

export function formatStamp(value: string) {
  const [y, m, d, time] = value.split(/[- ]/)
  return `${Number(d)} ${MONTHS_SHORT[Number(m) - 1]} ${y}${time ? ` ${time}` : ''}`
}

export function relativeTime(value: string, now = Date.now()) {
  const seconds = (now - new Date(value.replace(' ', 'T')).getTime()) / 1000
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 86400) return formatStamp(value)
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  return `${Math.floor(seconds / 3600)} h ago`
}

interface Parts {
  y: number
  m: number
  d: number
  h: number
  min: number
  time: boolean
}

export function parseStamp(value?: string | null): Parts | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value ?? '')
  if (!m) return undefined
  return { y: +m[1], m: +m[2], d: +m[3], h: +(m[4] ?? 0), min: +(m[5] ?? 0), time: m[4] !== undefined }
}

const TOKENS = /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|mm/g
const pad = (n: number) => String(n).padStart(2, '0')

export function formatPattern(value: string | undefined | null, pattern: string, lang: Lang = 'en') {
  const p = parseStamp(value)
  if (!p) return ''
  const loc = LOCALES[lang]
  const weekday = new Date(p.y, p.m - 1, p.d).getDay()
  const map: Record<string, string> = {
    YYYY: String(p.y),
    YY: String(p.y).slice(-2),
    MMMM: loc.months[p.m - 1],
    MMM: loc.short[p.m - 1],
    MM: pad(p.m),
    M: String(p.m),
    DD: pad(p.d),
    D: String(p.d),
    dddd: loc.days[weekday],
    ddd: loc.days[weekday].slice(0, 3),
    HH: pad(p.h),
    H: String(p.h),
    mm: pad(p.min),
  }
  return pattern.replace(TOKENS, (token, literal: string | undefined) => (literal === undefined ? map[token] : literal))
}

export function formatRange(start?: string | null, end?: string | null, lang: Lang = 'en') {
  const a = parseStamp(start)
  const b = parseStamp(end)
  if (!a || !b) return formatPattern(start, 'D MMM YYYY', lang) || formatPattern(end, 'D MMM YYYY', lang)
  const head = a.y === b.y ? (a.m === b.m ? 'D' : 'D MMM') : 'D MMM YYYY'
  return `${formatPattern(start, head, lang)} – ${formatPattern(end, 'D MMM YYYY', lang)}`
}

export function parseDateText(text: string | undefined | null, withTime = false) {
  const value = (text ?? '').trim().toLowerCase().replace(/,/g, ' ')
  const clock = /\s+(\d{1,2})[:.](\d{2})$/.exec(value)
  const date = clock ? value.slice(0, clock.index).trim() : value
  const year = (digits: string) => (digits.length === 2 ? 2000 + +digits : +digits)
  let y: number | undefined
  let m: number | undefined
  let d: number | undefined
  let hit: RegExpExecArray | null
  if ((hit = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(date))) [y, m, d] = [+hit[1], +hit[2], +hit[3]]
  else if ((hit = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/.exec(date))) [d, m, y] = [+hit[1], +hit[2], year(hit[3])]
  else if ((hit = /^(\d{2})(\d{2})(\d{4})$/.exec(date))) [d, m, y] = [+hit[1], +hit[2], +hit[3]]
  else if ((hit = /^(\d{1,2})[-/. ]+([a-z]+)[-/. ]+(\d{2}|\d{4})$/.exec(date))) {
    const word = hit[2]
    const month = (['en', 'id'] as const)
      .map((lang) => [...LOCALES[lang].months, ...LOCALES[lang].short].findIndex((name) => name.toLowerCase().startsWith(word)) % 12)
      .find((i) => i >= 0)
    if (month !== undefined) [d, m, y] = [+hit[1], month + 1, year(hit[3])]
  }
  if (y === undefined || m === undefined || d === undefined) return undefined
  const check = new Date(Date.UTC(y, m - 1, d))
  if (m < 1 || m > 12 || check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return undefined
  const day = `${y}-${pad(m)}-${pad(d)}`
  if (!withTime) return day
  const h = clock ? +clock[1] : 0
  const min = clock ? +clock[2] : 0
  if (h > 23 || min > 59) return undefined
  return `${day} ${pad(h)}:${pad(min)}`
}

export function nowStamp() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function rupiah(value?: number | null) {
  if (value == null) return '-'
  return `Rp${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  )
}
