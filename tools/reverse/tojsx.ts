// Turns minified bundle functions (dumped by page.py) into a readable TSX draft.
// usage: bun tools/reverse/tojsx.ts page.json [names.json] [target.tsx] > draft.tsx
import { readFileSync } from 'node:fs'
import { dirname, relative } from 'node:path'
import { parseAst } from 'rolldown/parseAst'
import { analyze, bindingOf, children, patternIds, type Binding, type N, type Scope } from './scope'

type StyleEntry = [string, string | null][]
interface Input {
  fns: Record<string, string>
  styles: Record<string, Record<string, StyleEntry>>
  classes: Record<string, string>
  names: Record<string, string>
  imports: Record<string, [string, string]>
  reassigned: string[]
}

const input: Input = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const NAMES: Record<string, string> = { ...input.names, ...(process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : {}) }
const TARGET = process.argv[4]
const used = new Set<string>()
const WIDTH = 120

// ------------------------------------------------------------------ doc printer
type Doc = string | Doc[] | { t: 'group'; d: Doc; brk: boolean } | { t: 'indent'; d: Doc } | { t: 'line'; soft?: boolean; hard?: boolean } | { t: 'if'; b: Doc; f: Doc }
const line: Doc = { t: 'line' }
const softline: Doc = { t: 'line', soft: true }
const hardline: Doc = { t: 'line', hard: true }
const group = (d: Doc, brk = false): Doc => ({ t: 'group', d, brk })
const indent = (d: Doc): Doc => ({ t: 'indent', d })
const ifBreak = (b: Doc, f: Doc = ''): Doc => ({ t: 'if', b, f })
const join = (sep: Doc, docs: Doc[]): Doc => docs.flatMap((d, i) => (i ? [sep, d] : [d]))

function hasHard(d: Doc): boolean {
  if (typeof d === 'string') return false
  if (Array.isArray(d)) {
    let any = false
    for (const x of d) if (hasHard(x)) any = true
    return any
  }
  if (d.t === 'line') return !!d.hard
  if (d.t === 'group') {
    const h = hasHard(d.d)
    if (h) d.brk = true
    return h
  }
  if (d.t === 'indent') return hasHard(d.d)
  return hasHard(d.b) || hasHard(d.f)
}

function render(doc: Doc): string {
  hasHard(doc)
  let out = ''
  let col = 0
  const stack: [number, boolean, Doc][] = [[0, true, doc]]
  const fits = (rest: [number, boolean, Doc][], w: number): boolean => {
    const st = rest.slice()
    while (w >= 0 && st.length) {
      const [ind, brk, d] = st.pop()!
      if (typeof d === 'string') w -= d.length
      else if (Array.isArray(d)) for (let i = d.length - 1; i >= 0; i--) st.push([ind, brk, d[i]])
      else if (d.t === 'group') {
        if (d.brk) return true
        st.push([ind, false, d.d])
      } else if (d.t === 'indent') st.push([ind + 2, brk, d.d])
      else if (d.t === 'line') {
        if (brk || d.hard) return true
        if (!d.soft) w -= 1
      } else st.push([ind, brk, brk ? d.b : d.f])
    }
    return w >= 0
  }
  while (stack.length) {
    const [ind, brk, d] = stack.pop()!
    if (typeof d === 'string') {
      out += d
      col += d.length
    } else if (Array.isArray(d)) for (let i = d.length - 1; i >= 0; i--) stack.push([ind, brk, d[i]])
    else if (d.t === 'group') {
      const flat = !d.brk && fits([[ind, false, d.d]], WIDTH - col)
      stack.push([ind, !flat, d.d])
    } else if (d.t === 'indent') stack.push([ind + 2, brk, d.d])
    else if (d.t === 'line') {
      if (brk || d.hard) {
        out = out.replace(/[ \t]+$/, '') + '\n' + ' '.repeat(ind)
        col = ind
      } else if (!d.soft) {
        out += ' '
        col += 1
      }
    } else stack.push([ind, brk, brk ? d.b : d.f])
  }
  return out
}

// ------------------------------------------------------------------ classes
const decodeClasses = (s: string) => {
  let out: string[] = []
  for (const c of s.trim().split(/\s+/).filter(Boolean)) for (const t of (input.classes[c] ?? c).split(' ')) if (t && !out.includes(t)) out.push(t)
  const cut = (t: string) => {
    let depth = 0
    let at = -1
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '[') depth++
      else if (t[i] === ']') depth--
      else if (t[i] === ':' && depth === 0) at = i
    }
    return at + 1
  }
  const pre = (t: string) => t.slice(0, cut(t))
  const bare = (t: string) => t.slice(cut(t))
  if (out.some((t) => /^line-clamp-\d+$/.test(bare(t))))
    out = out.filter((t) => !['[display:-webkit-box]', '[-webkit-box-orient:vertical]', 'overflow-hidden'].includes(bare(t)))
  const side: Record<string, string> = { top: 't', right: 'r', bottom: 'b', left: 'l' }
  out = out.filter((t) => {
    const m = /^\[border-(top|right|bottom|left)-style:solid\]$/.exec(bare(t))
    if (m) return !out.some((x) => pre(x) === pre(t) && new RegExp(`^border-${side[m[1]]}(-|$)`).test(bare(x)) && !/^border-[trbl]-(line|gray|brand|red|green|amber|sky|white|black|transparent|\[#)/.test(bare(x)))
    if (bare(t) === 'border-solid') return !out.some((x) => pre(x) === pre(t) && /^border(-[0-9]|$|-\[\d)/.test(bare(x)))
    return true
  })
  return out
}
const isStyleVar = (name: string) => name in input.styles

// ------------------------------------------------------------------ renaming
const RESERVED = new Set(
  'break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static enum await implements package protected interface private public arguments eval undefined'.split(
    ' ',
  ),
)
const validId = (s: string) => /^[A-Za-z_$][\w$]*$/.test(s) && !RESERVED.has(s)

function namesInSubtree(s: Scope, out = new Set<string>()) {
  for (const b of s.vars.values()) out.add(b.rename ?? b.name)
  for (const r of s.refs) out.add(r)
  for (const c of s.children) namesInSubtree(c, out)
  return out
}
function tryRename(b: Binding, name: string) {
  if (!validId(name) || name === b.name) return
  const taken = namesInSubtree(b.scope)
  for (let s = b.scope.parent; s; s = s.parent) for (const x of s.vars.values()) taken.add(x.rename ?? x.name)
  for (const n of Object.values(NAMES)) taken.add(n)
  if (taken.has(name)) return
  b.rename = name
}

const INIT_NAMES: Record<string, string[]> = {
  useData: ['d'],
  names: ['n', 'nm'],
  useNavigate: ['navigate'],
  currentRole: ['role'],
  currentUser: ['me'],
  useParams: ['params'],
}
function collectRenames(node: N) {
  const walk = (n: N) => {
    if (!n || typeof n !== 'object') return
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init?.type === 'CallExpression') {
      const callee = strip(n.init.callee)
      const target = callee.type === 'Identifier' && !bindingOf.get(callee) ? INIT_NAMES[NAMES[callee.name] ?? ''] : undefined
      const b = bindingOf.get(n.id)
      if (target && b) for (const name of target) if (!b.rename) tryRename(b, name)
    }
    if (n.type === 'ObjectPattern')
      for (const pr of n.properties) {
        if (pr.type !== 'Property' || pr.computed) continue
        const key = pr.key.type === 'Identifier' ? pr.key.name : typeof pr.key.value === 'string' ? pr.key.value : null
        const val = pr.value.type === 'AssignmentPattern' ? pr.value.left : pr.value
        if (key && val.type === 'Identifier') {
          const b = bindingOf.get(val)
          if (b && !b.rename) tryRename(b, key)
        }
      }
    if ((n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression') && n.params[0]?.type === 'Identifier' && n.body?.body) {
      const p = n.params[0]
      const destructured = n.body.body.some(
        (st: N) => st.type === 'VariableDeclaration' && st.declarations.some((d: N) => d.id.type === 'ObjectPattern' && d.init?.type === 'Identifier' && d.init.name === p.name),
      )
      const b = bindingOf.get(p)
      if (destructured && b && !b.rename) tryRename(b, 'props')
    }
    for (const c of children(n)) walk(c)
  }
  walk(node)
}

// ------------------------------------------------------------------ printing helpers
const PREC: Record<string, number> = {
  ',': 1, '??': 4, '||': 4, '&&': 5, '|': 6, '^': 7, '&': 8, '==': 9, '!=': 9, '===': 9, '!==': 9,
  '<': 10, '>': 10, '<=': 10, '>=': 10, instanceof: 10, in: 10, '<<': 11, '>>': 11, '>>>': 11,
  '+': 12, '-': 12, '*': 13, '/': 13, '%': 13, '**': 14,
}
function prec(n: N): number {
  switch (n.type) {
    case 'SequenceExpression':
      return 1
    case 'ArrowFunctionExpression':
    case 'AssignmentExpression':
    case 'YieldExpression':
      return 2
    case 'ConditionalExpression':
      return 3
    case 'LogicalExpression':
    case 'BinaryExpression':
      return PREC[n.operator] ?? 10
    case 'UnaryExpression':
    case 'AwaitExpression':
      return isBoolLit(n) || isUndef(n) ? 20 : 15
    case 'UpdateExpression':
      return 16
    case 'NewExpression':
      return n.arguments.length ? 18 : 17
    case 'CallExpression':
    case 'MemberExpression':
    case 'ChainExpression':
    case 'TaggedTemplateExpression':
      return 18
    case 'ParenthesizedExpression':
      return prec(n.expression)
    default:
      return 20
  }
}
const isBoolLit = (n: N) => n?.type === 'UnaryExpression' && n.operator === '!' && n.argument.type === 'Literal' && (n.argument.value === 0 || n.argument.value === 1)
const isUndef = (n: N) => n?.type === 'UnaryExpression' && n.operator === 'void' && n.argument.type === 'Literal' && n.argument.value === 0
const strip = (n: N): N => (n?.type === 'ParenthesizedExpression' ? strip(n.expression) : n)
const isJsxCall = (n: N) => {
  n = strip(n)
  if (n?.type !== 'CallExpression') return false
  const c = strip(n.callee)
  const m = c.type === 'SequenceExpression' ? c.expressions[c.expressions.length - 1] : c
  return m?.type === 'MemberExpression' && !m.computed && /^jsxs?$|^jsxDEV$/.test(m.property.name)
}

function quote(s: string) {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'"
  return q + s.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), '\\' + q).replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + q
}
const staticString = (n: N): string | null => {
  n = strip(n)
  if (n?.type === 'Literal' && typeof n.value === 'string') return n.value
  if (n?.type === 'TemplateLiteral' && n.expressions.length === 0) return n.quasis[0].value.cooked ?? n.quasis[0].value.raw
  return null
}

const unknown = new Set<string>()
const imports = new Set<string>()
const styleMaps = new Map<string, string>()

function idName(n: N): string {
  const b = bindingOf.get(n)
  if (b) return b.rename ?? b.name
  if (n.name in NAMES) {
    used.add(NAMES[n.name])
    return NAMES[n.name]
  }
  if (n.name in input.fns) return n.name
  if (!/^(window|document|Math|JSON|Object|Array|String|Number|Boolean|Date|Promise|Set|Map|RegExp|Error|Intl|console|setTimeout|clearTimeout|setInterval|clearInterval|requestAnimationFrame|cancelAnimationFrame|localStorage|sessionStorage|navigator|location|history|URL|Symbol|parseInt|parseFloat|isNaN|encodeURIComponent|decodeURIComponent|structuredClone|globalThis|IntersectionObserver|ResizeObserver|MutationObserver|Blob|FileReader|getComputedStyle|matchMedia|alert|confirm|crypto|Infinity|NaN|undefined|URLSearchParams|FormData|TextEncoder|Image|performance)$/.test(n.name))
    unknown.add(n.name)
  return n.name
}

function jsxTagName(n: N): string {
  const s = staticString(n)
  if (s !== null) return s
  n = strip(n)
  if (n.type === 'MemberExpression' && !n.computed && n.property.name === 'Fragment') return ''
  if (n.type === 'Identifier') {
    const name = idName(n)
    return /^[a-z]/.test(name) && !bindingOf.get(n) ? 'X_' + name : name
  }
  return '{' + render(expr(n, 0)) + '}'
}

// ------------------------------------------------------------------ className resolution
interface MergeEntry {
  cond: string | null
  props?: Map<string, string>
  opaque?: Doc
}
function entriesOf(n: N, cond: string | null, out: MergeEntry[]) {
  n = strip(n)
  if (!n || (n.type === 'Literal' && (n.value === null || n.value === false)) || isBoolLit(n) || isUndef(n)) return
  if (n.type === 'LogicalExpression' && n.operator === '&&') return entriesOf(n.right, andCond(cond, text(n.left)), out)
  if (n.type === 'ConditionalExpression') {
    const c = text(n.test)
    entriesOf(n.consequent, andCond(cond, c), out)
    entriesOf(n.alternate, andCond(cond, negate(c)), out)
    return
  }
  const props = styleProps(n)
  if (props) out.push({ cond, props })
  else out.push({ cond, opaque: cond ? [cond, ' && ', expr(n, 6)] : expr(n, 2) })
}
function styleProps(n: N): Map<string, string> | null {
  let entry: StyleEntry | undefined
  if (n.type === 'MemberExpression' && n.object.type === 'Identifier' && isStyleVar(n.object.name) && !bindingOf.get(n.object)) {
    const key = n.computed ? staticString(n.property) : n.property.name
    if (key === null) return null
    entry = input.styles[n.object.name][key]
    if (!entry) return null
  } else if (n.type === 'ObjectExpression' && n.properties.some((p: N) => p.key && (p.key.name === '$$css' || p.key.value === '$$css'))) {
    entry = n.properties
      .filter((p: N) => p.type === 'Property' && !(p.key.name === '$$css'))
      .map((p: N) => [p.key.name ?? p.key.value, staticString(p.value)] as [string, string | null])
  } else return null
  const m = new Map<string, string>()
  for (const [k, c] of entry!) m.set(k, c ? decodeClasses(c).join(' ') : '')
  return m
}
const andCond = (a: string | null, b: string) => (a ? `${wrapCond(a)} && ${wrapCond(b)}` : b)
const wrapCond = (c: string) => (/\?|\|\||\?\?/.test(c) && !/^\(.*\)$/.test(c) ? `(${c})` : c)
const negate = (c: string) => {
  if (/^!\(.*\)$/.test(c) || /^![\w$.]+$/.test(c)) return c.slice(1).replace(/^\((.*)\)$/, '$1')
  return /^[\w$.?]+$/.test(c) ? '!' + c : `!(${c})`
}
const text = (n: N) => render(expr(n, 0))

function mergeClasses(args: N[]): Doc {
  const entries: MergeEntry[] = []
  for (const a of args) entriesOf(a, null, entries)
  const keys: string[] = []
  for (const e of entries) if (e.props) for (const k of e.props.keys()) if (!keys.includes(k)) keys.push(k)
  const groups = new Map<string, { conds: string[]; base: string[]; vals: string[][] }>()
  for (const k of keys) {
    const chain = entries.filter((e) => e.props?.has(k)).map((e) => ({ cond: e.cond, val: e.props!.get(k)! }))
    let base = ''
    let start = 0
    for (let i = chain.length - 1; i >= 0; i--)
      if (chain[i].cond === null) {
        base = chain[i].val
        start = i + 1
        break
      }
    const rest = chain.slice(start)
    const sig = rest.map((r) => r.cond).join('\u0001')
    let g = groups.get(sig)
    if (!g) groups.set(sig, (g = { conds: rest.map((r) => r.cond!), base: [], vals: rest.map(() => []) }))
    if (base) g.base.push(base)
    rest.forEach((r, i) => r.val && g!.vals[i].push(r.val))
  }
  const parts: Doc[] = []
  let statics = ''
  for (const g of groups.values()) {
    const base = g.base.join(' ')
    if (!g.conds.length) {
      statics = [statics, base].filter(Boolean).join(' ')
      continue
    }
    let doc: string | null = base ? quote(base) : null
    for (let i = 0; i < g.conds.length; i++) {
      const v = g.vals[i].join(' ')
      const c = g.conds[i]
      if (doc === null) doc = v ? `${wrapCond(c)} && ${quote(v)}` : null
      else doc = `${wrapCond(c)} ? ${quote(v)} : ${doc}`
    }
    if (doc) parts.push(doc)
  }
  for (const e of entries) if (e.opaque) parts.push(e.opaque)
  if (!parts.length) return quote(statics)
  used.add('cx')
  const all = statics ? [quote(statics), ...parts] : parts
  return group(['cx(', indent([softline, join([',', line], all)]), ifBreak(','), softline, ')'])
}

// {...{0:{className:a},1:{className:b}}[idx]}
function variantClassName(n: N): Doc | null {
  n = strip(n)
  if (n.type !== 'MemberExpression' || !n.computed || strip(n.object).type !== 'ObjectExpression') return null
  const variants = new Map<number, string[]>()
  for (const p of strip(n.object).properties) {
    if (p.type !== 'Property' || strip(p.value).type !== 'ObjectExpression') return null
    const idx = Number(p.key.value ?? p.key.name)
    const cls = strip(p.value).properties.find((q: N) => (q.key?.name ?? q.key?.value) === 'className')
    const s = cls && staticString(cls.value)
    if (s === null || s === undefined || Number.isNaN(idx)) return null
    variants.set(idx, decodeClasses(s))
  }
  const bits: { cond: string; bit: number }[] = []
  const collect = (x: N) => {
    x = strip(x)
    if (x.type === 'BinaryExpression' && x.operator === '|') {
      collect(x.left)
      collect(x.right)
    } else if (x.type === 'BinaryExpression' && x.operator === '<<' && x.right.type === 'Literal') bits.push({ cond: condText(x.left), bit: x.right.value })
    else if (x.type === 'Literal' && x.value === 0) return
    else bits.push({ cond: condText(x), bit: 0 })
  }
  collect(n.property)
  const all = [...variants.values()]
  const common = all[0].filter((t) => all.every((v) => v.includes(t)))
  const parts: Doc[] = []
  const leftover = new Set(all.flatMap((v) => v.filter((t) => !common.includes(t))))
  const byBit = bits.map(() => ({ on: [] as string[], off: [] as string[] }))
  const rest: string[] = []
  for (const t of leftover) {
    const has = [...variants.entries()].filter(([, v]) => v.includes(t)).map(([i]) => i)
    let placed = false
    bits.forEach((b, j) => {
      if (placed) return
      const on = [...variants.keys()].filter((i) => (i >> b.bit) & 1)
      const off = [...variants.keys()].filter((i) => !((i >> b.bit) & 1))
      if (sameSet(has, on)) (byBit[j].on.push(t), (placed = true))
      else if (sameSet(has, off)) (byBit[j].off.push(t), (placed = true))
    })
    if (!placed) rest.push(t)
  }
  bits.forEach((b, j) => {
    const { on, off } = byBit[j]
    if (on.length && off.length) parts.push(`${wrapCond(b.cond)} ? ${quote(on.join(' '))} : ${quote(off.join(' '))}`)
    else if (on.length) parts.push(`${wrapCond(b.cond)} && ${quote(on.join(' '))}`)
    else if (off.length) parts.push(`${wrapCond(negate(b.cond))} && ${quote(off.join(' '))}`)
  })
  if (rest.length) {
    const leaf = (i: number) => (variants.get(i) ?? []).filter((t) => rest.includes(t)).join(' ')
    const order = [...bits].sort((a, b) => a.bit - b.bit)
    const decide = (k: number, fixed: number, mask: number): string => {
      const idxs = [...variants.keys()].filter((i) => (i & mask) === fixed)
      const vals = [...new Set(idxs.map(leaf))]
      if (vals.length <= 1) return quote(vals[0] ?? '')
      const b = order[k]
      const m = 1 << b.bit
      return `${wrapCond(b.cond)} ? ${decide(k + 1, fixed | m, mask | m)} : ${decide(k + 1, fixed, mask | m)}`
    }
    parts.push(decide(0, 0, 0).replace(/ \? '([^']*)' : ''$/, (_, v) => ` && '${v}'`))
  }
  if (!parts.length) return quote(common.join(' '))
  used.add('cx')
  const docs = common.length ? [quote(common.join(' ')), ...parts] : parts
  return group(['cx(', indent([softline, join([',', line], docs)]), ifBreak(','), softline, ')'])
}
const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x))
const condText = (n: N): string => {
  n = strip(n)
  if (n.type === 'UnaryExpression' && n.operator === '!' && strip(n.argument).type === 'UnaryExpression' && strip(n.argument).operator === '!') return text(strip(n.argument).argument)
  return text(n)
}

// ------------------------------------------------------------------ JSX
function jsxDoc(n: N): Doc {
  n = strip(n)
  const [typeNode, propsNode, keyNode] = n.arguments
  const tag = jsxTagName(typeNode)
  const attrs: Doc[] = []
  let kids: N | null = null
  if (keyNode) attrs.push(['key=', attrValue(keyNode)])
  const props = strip(propsNode)
  if (props?.type === 'ObjectExpression') {
    for (const p of props.properties) {
      if (p.type === 'SpreadElement') {
        const v = variantClassName(p.argument)
        if (v) {
          attrs.push(['className=', wrapAttr(v)])
          continue
        }
        const arg = strip(p.argument)
        if (arg.type === 'CallExpression' && arg.callee.type === 'Identifier' && !bindingOf.get(arg.callee) && NAMES[arg.callee.name] === '@sxprops') {
          attrs.push(['className=', wrapAttr(mergeClasses(arg.arguments))])
          continue
        }
        attrs.push(['{...', expr(p.argument, 2), '}'])
        continue
      }
      const key = p.key.type === 'Identifier' ? p.key.name : String(p.key.value)
      if (key === 'children') {
        kids = p.value
        continue
      }
      if (key === 'className') {
        const s = staticString(p.value)
        if (s !== null) {
          attrs.push(['className=', quoteAttr(decodeClasses(s).join(' '))])
          continue
        }
      }
      if (isBoolLit(p.value) && p.value.argument.value === 0) {
        attrs.push(key)
        continue
      }
      attrs.push([key, '=', attrValue(p.value)])
    }
  } else if (propsNode) attrs.push(['{...', expr(propsNode, 2), '}'])
  const inline = kids ? !(strip(kids).type === 'ArrayExpression' ? strip(kids).elements : [kids]).some((c: N) => c && isJsxCall(c)) : true
  const childDocs = kids ? jsxChildren(kids, inline) : []
  const open = tag === '' && !attrs.length ? '<' : '<' + (tag || 'Fragment')
  if (tag === '' && attrs.length) imports.add('react:Fragment')
  const name = tag === '' && !attrs.length ? '' : tag || 'Fragment'
  const head: Doc = group([open, indent(attrs.map((a) => [line, a])), childDocs.length ? [softline, '>'] : [line, '/>']])
  if (!childDocs.length) return head
  const close = `</${name}>`
  return group([head, indent([softline, join(inline ? '' : softline, childDocs)]), softline, close])
}
function quoteAttr(s: string): Doc {
  return /["\\\n]/.test(s) ? ['{', quote(s), '}'] : `"${s}"`
}
function wrapAttr(d: Doc): Doc {
  return typeof d === 'string' && /^'[^'"\\]*'$/.test(d) ? `"${d.slice(1, -1)}"` : ['{', d, '}']
}
function attrValue(v: N): Doc {
  const s = staticString(v)
  if (s !== null) return quoteAttr(s)
  return ['{', expr(v, 2), '}']
}
function jsxChildren(n: N, inline = false): Doc[] {
  n = strip(n)
  const list = (n.type === 'ArrayExpression' ? n.elements : [n]).filter((c: N) => c && staticString(c) !== '')
  const out: Doc[] = []
  for (const [i, c] of list.entries()) {
    const s = staticString(c)
    if (s !== null) {
      const lead = /^\s/.test(s) && !(inline && i > 0 && / $/.test(s.slice(0, 1)) && !/^\s{2}/.test(s))
      const trail = /\s$/.test(s) && !(inline && i < list.length - 1 && / $/.test(s) && !/\s{2}$/.test(s))
      if (!lead && /^ /.test(s) && !/^\s{2}/.test(s) && s.trim()) {
        const core = s.trim()
        if (!/[{}<>]/.test(core) && !/\s{2,}|\n/.test(core)) {
          out.push([' ', core, trail ? "{' '}" : / $/.test(s) ? ' ' : ''])
          continue
        }
      }
      const core = s.trim()
      if (!core || /[{}<>]/.test(core) || /\s{2,}|\n/.test(core)) {
        out.push(['{', quote(s), '}'])
        continue
      }
      const space = ifBreak("{' '}", ' ')
      out.push([lead ? (inline ? "{' '}" : space) : '', core, trail ? (inline ? "{' '}" : space) : / $/.test(s) ? ' ' : ''])
      continue
    }
    if (isJsxCall(c)) out.push(jsxDoc(c))
    else out.push(['{', expr(c, 0), '}'])
  }
  return out
}
const wrapJsx = (n: N, d: Doc): Doc => (isJsxCall(n) ? group([ifBreak('('), indent([softline, d]), softline, ifBreak(')')]) : d)

// ------------------------------------------------------------------ expressions
function expr(n: N, min: number): Doc {
  const d = exprInner(n)
  return prec(n) < min ? ['(', d, ')'] : d
}
const simple = (n: N): boolean => {
  n = strip(n)
  if (/Identifier|Literal|ThisExpression/.test(n.type)) return true
  if (n.type === 'TemplateLiteral') return n.expressions.every(simple)
  if (n.type === 'MemberExpression') return simple(n.object) && (!n.computed || simple(n.property))
  if (n.type === 'ArrayExpression') return n.elements.length <= 4 && n.elements.every((e: N) => e && simple(e))
  if (n.type === 'UnaryExpression') return simple(n.argument)
  return false
}
const huggable = (n: N) => /FunctionExpression|ArrowFunctionExpression|ObjectExpression|ArrayExpression/.test(strip(n).type) || isJsxCall(n)
function args(list: N[]): Doc {
  if (!list.length) return '()'
  const last = list[list.length - 1]
  const first = list[0]
  if (huggable(last) && list.slice(0, -1).every(simple)) return ['(', join(', ', list.map((a) => expr(a, 2))), ')']
  if (/FunctionExpression|ArrowFunctionExpression/.test(strip(first).type) && list.slice(1).every(simple)) return ['(', join(', ', list.map((a) => expr(a, 2))), ')']
  return group(['(', indent([softline, join([',', line], list.map((a) => expr(a, 2)))]), ifBreak(','), softline, ')'])
}
function params(list: N[]): Doc {
  return group(['(', indent([softline, join([',', line], list.map(pattern))]), softline, ')'])
}
function pattern(p: N): Doc {
  switch (p.type) {
    case 'Identifier':
      return idName(p)
    case 'ObjectPattern': {
      const props = p.properties.map((pr: N) => {
        if (pr.type === 'RestElement') return ['...', pattern(pr.argument)]
        const key = propKey(pr)
        const val = pr.value
        const inner = val.type === 'AssignmentPattern' ? val.left : val
        if (!pr.computed && inner.type === 'Identifier' && idName(inner) === key)
          return val.type === 'AssignmentPattern' ? [key, ' = ', expr(val.right, 2)] : key
        return [key, ': ', pattern(val)]
      })
      if (!props.length) return '{}'
      return group(['{', indent([line, join([',', line], props)]), ifBreak(','), line, '}'])
    }
    case 'ArrayPattern':
      return group(['[', join(', ', p.elements.map((e: N) => (e ? pattern(e) : ''))), ']'])
    case 'AssignmentPattern':
      return [pattern(p.left), ' = ', expr(p.right, 2)]
    case 'RestElement':
      return ['...', pattern(p.argument)]
    default:
      return expr(p, 2)
  }
}
function propKey(p: N): Doc {
  if (p.computed) return ['[', expr(p.key, 2), ']']
  if (p.key.type === 'Identifier') return p.key.name
  if (typeof p.key.value === 'string') return validId(p.key.value) || /^[A-Za-z_$][\w$]*$/.test(p.key.value) ? p.key.value : quote(p.key.value)
  return String(p.key.value)
}
function fnBody(n: N): Doc {
  if (n.body.type === 'BlockStatement') return block(n.body.body)
  const b = strip(n.body)
  if (b.type === 'ObjectExpression') return ['(', expr(n.body, 2), ')']
  if (b.type === 'SequenceExpression') return block([{ type: 'ReturnStatement', argument: b }])
  return wrapJsx(b, expr(n.body, 2))
}

function exprInner(n: N): Doc {
  switch (n.type) {
    case 'ParenthesizedExpression':
      return exprInner(n.expression)
    case 'Identifier':
      return idName(n)
    case 'Literal':
      if (n.regex) return `/${n.regex.pattern}/${n.regex.flags}`
      if (typeof n.value === 'string') return quote(n.value)
      if (n.bigint) return n.bigint + 'n'
      return n.raw ?? String(n.value)
    case 'TemplateLiteral': {
      if (!n.expressions.length) return quote(n.quasis[0].value.cooked ?? n.quasis[0].value.raw)
      const parts: Doc[] = ['`']
      n.quasis.forEach((q: N, i: number) => {
        parts.push(q.value.raw)
        if (i < n.expressions.length) parts.push('${', expr(n.expressions[i], 0), '}')
      })
      parts.push('`')
      return parts
    }
    case 'TaggedTemplateExpression':
      return [expr(n.tag, 18), exprInner(n.quasi)]
    case 'ThisExpression':
      return 'this'
    case 'Super':
      return 'super'
    case 'ArrayExpression': {
      if (!n.elements.length) return '[]'
      return group(['[', indent([softline, join([',', line], n.elements.map((e: N) => (e ? expr(e, 2) : '')))]), ifBreak(','), softline, ']'])
    }
    case 'ObjectExpression': {
      if (!n.properties.length) return '{}'
      const props = n.properties.map((p: N) => {
        if (p.type === 'SpreadElement') return ['...', expr(p.argument, 4)]
        const key = propKey(p)
        if (p.method || p.kind === 'get' || p.kind === 'set')
          return [p.kind === 'get' ? 'get ' : p.kind === 'set' ? 'set ' : '', p.value.async ? 'async ' : '', key, params(p.value.params), ' ', fnBody(p.value)]
        const v = strip(p.value)
        if (!p.computed && v.type === 'Identifier' && idName(v) === key) return key
        return [key, ': ', wrapJsx(v, expr(p.value, 2))]
      })
      return group(['{', indent([line, join([',', line], props)]), ifBreak(','), line, '}'])
    }
    case 'SpreadElement':
      return ['...', expr(n.argument, 4)]
    case 'FunctionExpression':
      return [n.async ? 'async ' : '', 'function', n.generator ? '*' : '', n.id ? ' ' + idName(n.id) : '', params(n.params), ' ', fnBody(n)]
    case 'ArrowFunctionExpression':
      return [n.async ? 'async ' : '', params(n.params), ' => ', fnBody(n)]
    case 'UnaryExpression':
      if (isBoolLit(n)) return n.argument.value === 0 ? 'true' : 'false'
      if (isUndef(n)) return 'undefined'
      return [n.operator, /[a-z]/.test(n.operator) ? ' ' : '', expr(n.argument, 15)]
    case 'UpdateExpression':
      return n.prefix ? [n.operator, expr(n.argument, 16)] : [expr(n.argument, 16), n.operator]
    case 'AwaitExpression':
      return ['await ', expr(n.argument, 15)]
    case 'YieldExpression':
      return ['yield', n.delegate ? '*' : '', n.argument ? [' ', expr(n.argument, 2)] : '']
    case 'BinaryExpression':
    case 'LogicalExpression': {
      const p = PREC[n.operator] ?? 10
      const right = strip(n.right)
      const mixNullish = (x: N) => x.type === 'LogicalExpression' && (x.operator === '??') !== (n.operator === '??') && n.type === 'LogicalExpression'
      const l = mixNullish(strip(n.left)) ? ['(', expr(n.left, 0), ')'] : expr(n.left, n.operator === '**' ? p + 1 : p)
      const r = mixNullish(right) ? ['(', expr(n.right, 0), ')'] : expr(n.right, n.operator === '**' ? p : p + 1)
      if (n.operator === '&&' && isJsxCall(right)) return group([l, ' && ', wrapJsx(right, r)])
      const left = strip(n.left)
      if (n.operator === '??' && staticString(right) === '' && left.type === 'MemberExpression' && !left.computed && left.property.name === 'className' && variantClassName(left.object))
        return expr(n.left, 0)
      return group([l, ' ', n.operator, indent([line, r])])
    }
    case 'AssignmentExpression':
      return [n.left.type === 'Identifier' ? idName(n.left) : pattern(n.left), ' ', n.operator, ' ', expr(n.right, 2)]
    case 'ConditionalExpression': {
      const c = strip(n.consequent)
      const a = strip(n.alternate)
      return group([
        expr(n.test, 4),
        indent([line, '? ', wrapJsx(c, expr(n.consequent, 2)), line, ': ', a.type === 'ConditionalExpression' ? expr(n.alternate, 2) : wrapJsx(a, expr(n.alternate, 2))]),
      ])
    }
    case 'SequenceExpression':
      return group(join([',', line], n.expressions.map((e: N) => expr(e, 2))))
    case 'ChainExpression':
      return exprInner(n.expression)
    case 'MemberExpression': {
      if (!n.computed && n.property.name === 'className') {
        const v = variantClassName(n.object)
        if (v) return v
      }
      const obj = strip(n.object)
      const o = obj.type === 'Literal' && typeof obj.value === 'number' ? ['(', expr(n.object, 0), ')'] : expr(n.object, 18)
      if (obj.type === 'Identifier' && !bindingOf.get(obj) && /^React(DOM)?$/.test(NAMES[obj.name] ?? '') && !n.computed) {
        imports.add(`${input.imports[NAMES[obj.name]][0]}:${n.property.name}`)
        return n.property.name
      }
      if (n.computed) return [o, n.optional ? '?.[' : '[', expr(n.property, 0), ']']
      return [o, n.optional ? '?.' : '.', n.property.name ?? n.property.value]
    }
    case 'CallExpression': {
      if (isJsxCall(n)) return jsxDoc(n)
      const callee = strip(n.callee)
      if (callee.type === 'Identifier' && !bindingOf.get(callee) && /^@sx/.test(NAMES[callee.name] ?? '')) return mergeClasses(n.arguments)
      if (callee.type === 'SequenceExpression' && callee.expressions.length === 2 && callee.expressions[0].type === 'Literal') {
        const m = strip(callee.expressions[1])
        if (m.type === 'MemberExpression' && !m.computed) {
          const ns = strip(m.object).type === 'Identifier' ? NAMES[strip(m.object).name] : undefined
          imports.add(`${(ns && input.imports[ns]?.[0]) || '?'}:${m.property.name}`)
          return [m.property.name, n.optional ? '?.' : '', args(n.arguments)]
        }
      }
      return [expr(n.callee, 18), n.optional ? '?.' : '', args(n.arguments)]
    }
    case 'NewExpression':
      return ['new ', expr(n.callee, 18), args(n.arguments)]
    case 'MetaProperty':
      return `${n.meta.name}.${n.property.name}`
    case 'ImportExpression':
      return ['import(', expr(n.source, 2), ')']
    case 'ClassExpression':
    case 'ClassDeclaration':
      return SRC.slice(n.start, n.end)
    default:
      return `/*?${n.type}*/` + SRC.slice(n.start, n.end)
  }
}

// ------------------------------------------------------------------ statements
function block(body: N[]): Doc {
  const sts = body.flatMap(statement)
  if (!sts.length) return '{}'
  return ['{', indent([hardline, join(hardline, sts)]), hardline, '}']
}
function seqParts(n: N): N[] {
  n = strip(n)
  return n.type === 'SequenceExpression' ? n.expressions : [n]
}
function asStatements(e: N): Doc[] {
  e = strip(e)
  if (e.type === 'SequenceExpression') return e.expressions.flatMap(asStatements)
  if (e.type === 'LogicalExpression' && (e.operator === '&&' || e.operator === '||') && strip(e.right).type !== 'Literal') {
    const test = e.operator === '&&' ? expr(e.left, 0) : negate(text(e.left))
    return [ifDoc(test, asStatements(e.right), null)]
  }
  if (e.type === 'ConditionalExpression') return [ifDoc(expr(e.test, 0), asStatements(e.consequent), asStatements(e.alternate))]
  return [expr(e, 0)]
}
function ifDoc(test: Doc, cons: Doc[], alt: Doc[] | null): Doc {
  const body = (sts: Doc[]) => (sts.length === 1 && !alt ? indent([hardline, sts[0]]) : [' {', indent([hardline, join(hardline, sts)]), hardline, '}'])
  if (!alt) {
    if (cons.length === 1) return group(['if (', test, ')', indent([line, cons[0]])])
    return ['if (', test, ') {', indent([hardline, join(hardline, cons)]), hardline, '}']
  }
  return ['if (', test, ')', body(cons), ' else', alt.length === 1 && typeof alt[0] !== 'string' && false ? '' : body(alt)]
}
function stmtList(n: N): Doc[] {
  if (!n) return []
  if (n.type === 'BlockStatement') return n.body.flatMap(statement)
  return statement(n)
}
function statement(n: N): Doc[] {
  switch (n.type) {
    case 'EmptyStatement':
      return []
    case 'ExpressionStatement':
      return asStatements(n.expression)
    case 'VariableDeclaration':
      return n.declarations.map((d: N) => {
        const ids = patternIds(d.id)
        const kind = n.kind === 'var' ? 'let' : ids.some((id) => bindingOf.get(id)?.reassigned) ? 'let' : 'const'
        return [kind, ' ', pattern(d.id), d.init ? [' = ', wrapJsx(d.init, expr(d.init, 2))] : '']
      })
    case 'FunctionDeclaration':
      return [functionDoc(n)]
    case 'ReturnStatement': {
      if (!n.argument) return ['return']
      const parts = seqParts(n.argument)
      const last = parts[parts.length - 1]
      return [...parts.slice(0, -1).flatMap(asStatements), ['return ', wrapJsx(last, expr(last, 2))]]
    }
    case 'IfStatement': {
      const cons = stmtList(n.consequent)
      const alt = n.alternate ? (n.alternate.type === 'IfStatement' ? null : stmtList(n.alternate)) : null
      if (n.alternate?.type === 'IfStatement') {
        const body = cons.length === 1 ? indent([hardline, cons[0]]) : [' {', indent([hardline, join(hardline, cons)]), hardline, '}']
        return [['if (', expr(n.test, 0), ')', body, cons.length === 1 ? [hardline, 'else '] : ' else ', statement(n.alternate)[0]]]
      }
      return [ifDoc(expr(n.test, 0), cons, alt)]
    }
    case 'BlockStatement':
      return [block(n.body)]
    case 'ForStatement':
      return [['for (', n.init ? (n.init.type === 'VariableDeclaration' ? declInline(n.init) : expr(n.init, 0)) : '', '; ', n.test ? expr(n.test, 0) : '', '; ', n.update ? expr(n.update, 0) : '', ') ', block(stmtListRaw(n.body))]]
    case 'ForInStatement':
    case 'ForOfStatement':
      return [['for (', n.left.type === 'VariableDeclaration' ? declInline(n.left, true) : expr(n.left, 0), n.type === 'ForInStatement' ? ' in ' : ' of ', expr(n.right, 0), ') ', block(stmtListRaw(n.body))]]
    case 'WhileStatement':
      return [['while (', expr(n.test, 0), ') ', block(stmtListRaw(n.body))]]
    case 'DoWhileStatement':
      return [['do ', block(stmtListRaw(n.body)), ' while (', expr(n.test, 0), ')']]
    case 'BreakStatement':
      return [n.label ? 'break ' + n.label.name : 'break']
    case 'ContinueStatement':
      return [n.label ? 'continue ' + n.label.name : 'continue']
    case 'ThrowStatement':
      return [['throw ', expr(n.argument, 0)]]
    case 'TryStatement':
      return [['try ', block(n.block.body), n.handler ? [' catch', n.handler.param ? ['(', pattern(n.handler.param), ')'] : '', ' ', block(n.handler.body.body)] : '', n.finalizer ? [' finally ', block(n.finalizer.body)] : '']]
    case 'SwitchStatement':
      return [
        [
          'switch (',
          expr(n.discriminant, 0),
          ') {',
          indent(n.cases.map((c: N) => [hardline, c.test ? ['case ', expr(c.test, 0), ':'] : 'default:', indent(c.consequent.flatMap(statement).map((s: Doc) => [hardline, s]))])),
          hardline,
          '}',
        ],
      ]
    case 'LabeledStatement':
      return [[n.label.name, ': ', statement(n.body)[0] ?? '']]
    default:
      return [`/*?${n.type}*/` + SRC.slice(n.start, n.end)]
  }
}
function stmtListRaw(n: N): N[] {
  return n.type === 'BlockStatement' ? n.body : [n]
}
function declInline(d: N, noInit = false): Doc {
  const kind = d.kind === 'var' ? 'let' : d.declarations.some((x: N) => patternIds(x.id).some((id) => bindingOf.get(id)?.reassigned)) ? 'let' : 'const'
  return [kind, ' ', join(', ', d.declarations.map((x: N) => [pattern(x.id), x.init && !noInit ? [' = ', expr(x.init, 2)] : '']))]
}
function functionDoc(n: N): Doc {
  const name = n.id ? (NAMES[n.id.name] && !NAMES[n.id.name].startsWith('@') ? NAMES[n.id.name] : n.id.name) : ''
  return [n.async ? 'async ' : '', 'function ', name, params(n.params), ' ', fnBody(n)]
}

// ------------------------------------------------------------------ main
let SRC = ''
const out: string[] = []
for (const [name, src] of Object.entries(input.fns)) {
  SRC = src
  const ast = parseAst(src)
  analyze(ast)
  collectRenames(ast)
  const st = ast.body[0]
  if (st.type === 'VariableDeclaration') {
    const docs = st.declarations.map((d: N) => {
      const kind = patternIds(d.id).some((id) => input.reassigned?.includes(id.name)) ? 'let' : 'const'
      return [kind, ' ', pattern(d.id), d.init ? [' = ', wrapJsx(d.init, expr(d.init, 2))] : '']
    })
    out.push(render(group(join(hardline, docs))))
  } else out.push(render(group(st.type === 'FunctionDeclaration' ? functionDoc(st) : statement(st))))
  void name
}
const modules = new Map<string, Set<string>>()
const addImport = (mod: string, spec: string) => {
  if (!modules.has(mod)) modules.set(mod, new Set())
  modules.get(mod)!.add(spec)
}
for (const x of imports) {
  const i = x.indexOf(':')
  addImport(x.slice(0, i), x.slice(i + 1))
}
const missing: string[] = []
for (const name of used) {
  if (name.startsWith('@') || /^React(DOM)?$/.test(name)) continue
  const info = input.imports[name]
  if (!info) {
    missing.push(name)
    continue
  }
  const [mod, exported] = info
  addImport(mod, exported === name ? name : `${exported} as ${name}`)
}
const modPath = (mod: string) => {
  if (!mod.startsWith('src/') || !TARGET) return mod
  let rel = relative(dirname(TARGET), mod.replace(/\.tsx?$/, '').replace(/\/index$/, ''))
  if (!rel.startsWith('.')) rel = './' + rel
  return rel
}
const header: string[] = []
for (const [mod, specs] of [...modules].sort(([a], [b]) => (a.startsWith('src/') ? 1 : 0) - (b.startsWith('src/') ? 1 : 0) || a.localeCompare(b)))
  header.push(`import { ${[...specs].sort().join(', ')} } from '${modPath(mod)}'`)
if (missing.length) header.push(`// no module for: ${missing.sort().join(' ')}`)
const unk = [...unknown].filter((u) => !(u in input.fns) && !isStyleVar(u))
if (unk.length) header.push(`// unmapped: ${unk.sort().join(' ')}`)
const usedStyles = [...unknown].filter((u) => isStyleVar(u))
if (usedStyles.length) header.push(`// raw style refs: ${usedStyles.join(' ')}`)
for (const [k, v] of styleMaps) header.push(`const ${k} = ${v}`)
console.log([...header, '', out.join('\n\n')].join('\n'))
