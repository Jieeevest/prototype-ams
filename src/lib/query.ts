import { formatStamp } from './format'
import { SEVERITY_TONE, STATUS_TONE, statusLabel, type Tone } from './tones'

export type FieldType = 'text' | 'enum' | 'number' | 'date'

export interface FieldSpec<T> {
  k: string
  label: string
  type?: FieldType
  alias?: string[]
  get: (row: T) => unknown
  fmt?: (value: unknown) => string
  tone?: (value: unknown) => Tone | undefined
  order?: string[]
}

export interface Field<T> extends FieldSpec<T> {
  type: FieldType
  names: string[]
}

export interface Fields<T> {
  list: Field<T>[]
  by: Record<string, Field<T>>
}

export interface Rule {
  f: string
  op: string
  v: string | string[]
  v2?: string
}

export interface SortKey {
  f: string
  dir: 'asc' | 'desc'
}

export type Match = 'all' | 'any'

export interface QueryState {
  q: string
  rules: Rule[]
  match: Match
  sort: SortKey[]
}

export interface Terms<T> {
  free: string[]
  keyed: Array<{ f: Field<T>; v: string; neg: boolean }>
}

export interface Tester<T> {
  terms: Terms<T>
  q: (row: T) => boolean
  r: (row: T, except?: string) => boolean
  all: (row: T) => boolean
}

export const OPERATORS: Record<FieldType, Array<[string, string]>> = {
  enum: [
    ['in', 'is any of'],
    ['nin', 'is none of'],
  ],
  text: [
    ['has', 'contains'],
    ['nhas', 'does not contain'],
    ['starts', 'starts with'],
    ['empty', 'is empty'],
  ],
  number: [
    ['gte', 'at least'],
    ['lte', 'at most'],
    ['eq', 'equals'],
    ['btw', 'between'],
  ],
  date: [
    ['gte', 'on or after'],
    ['lte', 'on or before'],
    ['btw', 'between'],
  ],
}

const norm = (s: unknown) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '')

export function buildFields<T>(specs: FieldSpec<T>[]): Fields<T> {
  const list = specs.map((s) => ({
    ...s,
    type: s.type ?? 'text',
    names: [norm(s.k), norm(s.label), ...(s.alias ?? []).map(norm)].filter((n, i, all) => n && all.indexOf(n) === i),
  }))
  return { list, by: Object.fromEntries(list.map((f) => [f.k, f])) }
}

export function values<T>(f: Field<T>, row: T): unknown[] {
  return ([] as unknown[]).concat(f.get(row)).filter((v) => v != null && v !== '')
}

export function display<T>(f: Field<T>, v: unknown) {
  return f.fmt ? f.fmt(v) : f.type === 'date' ? formatStamp(String(v).slice(0, 10)) : statusLabel(String(v))
}

const displays = <T>(f: Field<T>, row: T) => values(f, row).map((v) => display(f, v))

export function toneOf<T>(f: Field<T>, v: unknown): Tone {
  const label = display(f, v)
  return STATUS_TONE[label] ?? STATUS_TONE[String(v)] ?? f.tone?.(v) ?? SEVERITY_TONE[label] ?? 'grey'
}

function compareValues<T>(f: Field<T>, a: string, b: string) {
  if (f.order) {
    const ia = f.order.indexOf(a)
    const ib = f.order.indexOf(b)
    if (ia !== ib) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)
  }
  return display(f, a).localeCompare(display(f, b))
}

export function distinct<T>(f: Field<T>, rows: T[]) {
  const counts = new Map<string, number>()
  for (const row of rows) for (const v of values(f, row)) counts.set(String(v), (counts.get(String(v)) ?? 0) + 1)
  return [...counts.keys()].sort((a, b) => compareValues(f, a, b)).map((v) => ({ v, n: counts.get(v) ?? 0, l: display(f, v) }))
}

function fieldByName<T>(F: Fields<T>, name: string) {
  const n = norm(name)
  return F.list.find((f) => f.names.includes(n))
}

function parseQuery<T>(F: Fields<T>, q: string): Terms<T> {
  const out: Terms<T> = { free: [], keyed: [] }
  const re = /(-?)(?:([A-Za-z_][\w.]*):)?(?:"([^"]*)"?|(\S+))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(q))) {
    if (!m[0]) {
      re.lastIndex++
      continue
    }
    const v = (m[3] === undefined ? (m[4] ?? '') : m[3]).toLowerCase()
    const f = m[2] ? fieldByName(F, m[2]) : undefined
    if (f) {
      if (v) out.keyed.push({ f, v, neg: !!m[1] })
    } else {
      const token = m[0].replace(/"/g, '').toLowerCase()
      if (!(/:$/.test(token) && fieldByName(F, token.slice(0, -1)))) out.free.push(token)
    }
  }
  return out
}

function compare(a: number | string, op: string, b: number | string) {
  return op === '>' ? a > b : op === '<' ? a < b : op === '>=' ? a >= b : op === '<=' ? a <= b : a === b
}

function testTerm<T>(term: Terms<T>['keyed'][number], row: T) {
  const f = term.f
  const [, op, v] = /^(>=|<=|>|<|=)?(.*)$/.exec(term.v) ?? []
  const hit =
    op && f.type === 'number'
      ? values(f, row).some((x) => compare(+String(x), op, +v))
      : op && f.type === 'date'
        ? values(f, row).some((x) => compare(String(x).slice(0, v.length), op, v))
        : `${displays(f, row).join(' ')} ${values(f, row).join(' ')}`.toLowerCase().includes(v)
  return term.neg ? !hit : hit
}

export const isActive = (r: Rule) => r.op === 'empty' || (Array.isArray(r.v) ? r.v.length > 0 : r.v !== '' && r.v != null)

function testRule<T>(F: Fields<T>, rule: Rule, row: T) {
  const f = F.by[rule.f]
  const vs = values(f, row)
  if (f.type === 'enum') {
    const hit = vs.some((v) => (rule.v as string[]).includes(String(v)))
    return rule.op === 'nin' ? !hit : hit
  }
  const a = String(rule.v ?? '')
  if (f.type === 'number')
    return vs.some((v) => {
      const n = +String(v)
      return rule.op === 'gte'
        ? n >= +a
        : rule.op === 'lte'
          ? n <= +a
          : rule.op === 'eq'
            ? n === +a
            : n >= +a && (!rule.v2 || n <= +rule.v2)
    })
  if (f.type === 'date')
    return vs.some((v) => {
      const d = String(v).slice(0, 10)
      return rule.op === 'gte' ? d >= a : rule.op === 'lte' ? d <= a : d >= a && (!rule.v2 || d <= rule.v2)
    })
  const text = displays(f, row).join(' ').toLowerCase()
  const s = a.toLowerCase()
  return rule.op === 'empty'
    ? !text
    : rule.op === 'nhas'
      ? !text.includes(s)
      : rule.op === 'starts'
        ? text.startsWith(s)
        : text.includes(s)
}

export function describeRule<T>(F: Fields<T>, rule: Rule): [string, string] {
  const f = F.by[rule.f]
  const op = (OPERATORS[f.type].find((o) => o[0] === rule.op) ?? OPERATORS[f.type][0])[1]
  if (f.type === 'enum')
    return [f.label, `${rule.op === 'nin' ? 'is not ' : ''}${(rule.v as string[]).map((v) => display(f, v)).join(', ')}`]
  if (rule.op === 'empty') return [f.label, 'is empty']
  const fmt = (v: string) => (f.type === 'date' ? formatStamp(v) : v)
  return [f.label, `${op} ${fmt(String(rule.v))}${rule.op === 'btw' && rule.v2 ? ` and ${fmt(rule.v2)}` : ''}`]
}

export function tester<T>(F: Fields<T>, st: Pick<QueryState, 'q' | 'rules' | 'match'>, extra?: (row: T) => string): Tester<T> {
  const terms = parseQuery(F, st.q || '')
  const active = st.rules.filter((r) => F.by[r.f] && isActive(r))
  const any = st.match === 'any'
  const haystack = (row: T) =>
    `${F.list.map((f) => `${displays(f, row).join(' ')} ${values(f, row).join(' ')}`).join(' ')} ${extra ? extra(row) : ''}`.toLowerCase()
  const q = (row: T) => {
    if (terms.keyed.some((t) => !testTerm(t, row))) return false
    if (!terms.free.length) return true
    const text = haystack(row)
    return terms.free.every((t) => text.includes(t))
  }
  const r = (row: T, except?: string) => {
    const rules = except && !any ? active.filter((x) => x.f !== except) : active
    return rules.length ? (any ? rules.some((x) => testRule(F, x, row)) : rules.every((x) => testRule(F, x, row))) : true
  }
  return { terms, q, r, all: (row) => q(row) && r(row) }
}

function sortValue<T>(f: Field<T>, row: T) {
  const v = values(f, row)[0]
  if (v === undefined) return null
  return f.type === 'number' ? +String(v) : f.type === 'enum' || f.type === 'date' ? String(v) : display(f, v).toLowerCase()
}

export function applyQuery<T>(F: Fields<T>, rows: T[], st: QueryState, extra?: (row: T) => string) {
  const t = tester(F, st, extra)
  let out = rows.filter(t.all)
  const keys = st.sort.filter((s) => F.by[s.f])
  if (keys.length)
    out = out
      .map((row, i) => [row, i] as const)
      .sort((a, b) => {
        for (const k of keys) {
          const f = F.by[k.f]
          const x = sortValue(f, a[0])
          const y = sortValue(f, b[0])
          if (x === null || y === null) {
            if (x === y) continue
            return x === null ? 1 : -1
          }
          const s = f.type === 'enum' ? compareValues(f, String(x), String(y)) : x < y ? -1 : +(x > y)
          if (s) return k.dir === 'desc' ? -s : s
        }
        return a[1] - b[1]
      })
      .map((e) => e[0])
  return { rows: out, tester: t }
}

export function facet<T>(F: Fields<T>, rows: T[], st: QueryState, key: string, t: Tester<T>) {
  const field = F.by[key]
  if (!field) return null
  const scoped = rows.filter((row) => t.q(row) && t.r(row, key))
  const picked = (st.rules.find((r) => r.f === key && r.op === 'in')?.v ?? []) as string[]
  const vals = distinct(field, scoped)
  for (const p of picked) if (!vals.some((v) => v.v === p)) vals.push({ v: p, n: 0, l: display(field, p) })
  return {
    field,
    total: scoped.length,
    picked,
    values: vals.map((v) => ({ ...v, tone: toneOf(field, v.v), pct: Math.round((100 * v.n) / (scoped.length || 1)) })),
  }
}

export function groupRows<T>(F: Fields<T>, rows: T[], key: string) {
  const f = F.by[key]
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const vs = values(f, row)
    for (const v of vs.length ? vs : ['']) {
      const k = String(v)
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k)?.push(row)
    }
  }
  const keys = [...groups.keys()]
  if (f.type === 'enum') keys.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : compareValues(f, a, b)))
  else keys.sort()
  return keys.map((k) => ({
    value: k,
    label: k === '' ? 'None' : display(f, k),
    tone: (k === '' ? 'grey' : toneOf(f, k)) as Tone,
    rows: groups.get(k) ?? [],
  }))
}

export function toggleValue(rules: Rule[], f: string, v: string, keep = false): Rule[] {
  const i = rules.findIndex((r) => r.f === f && r.op === 'in')
  if (v === '') return rules.filter((_, j) => j !== i)
  if (i < 0) return [...rules, { f, op: 'in', v: [v] }]
  const cur = rules[i].v as string[]
  const next = cur.includes(v) ? (keep ? cur : cur.filter((x) => x !== v)) : [...cur, v]
  return next.length ? rules.map((r, j) => (j === i ? { ...r, v: next } : r)) : rules.filter((_, j) => j !== i)
}

export const parseSort = (s?: string): SortKey[] =>
  s ? [{ f: s.split(':')[0], dir: s.split(':')[1] === 'desc' ? 'desc' : 'asc' }] : []

type StoreKind = 'session' | 'local'

export function readStore<V>(kind: StoreKind, key: string): Record<string, V> {
  try {
    const s = kind === 'session' ? sessionStorage : localStorage
    return JSON.parse(s.getItem(key) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

export function writeStore<V>(kind: StoreKind, key: string, id: string, value: V) {
  try {
    const s = kind === 'session' ? sessionStorage : localStorage
    const all = readStore<V>(kind, key)
    all[id] = value
    s.setItem(key, JSON.stringify(all))
  } catch {
    // Storage blocked: list state just isn't remembered.
  }
}
