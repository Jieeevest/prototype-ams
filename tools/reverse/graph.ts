// Dependency graph of a bundle's top-level declarations, for page.py.
// usage: bun tools/reverse/graph.ts <bundle.js> > graph.json
import { readFileSync } from 'node:fs'
import { parseAst } from 'rolldown/parseAst'
import { analyze, bindingOf, children, patternIds, type N } from './scope'

const src = readFileSync(process.argv[2], 'utf8')
const program = parseAst(src)
const top = analyze(program)

interface Decl {
  s: number
  e: number
  kind: string
  stmt: number
}
const decls: Record<string, Decl> = {}
const owners: { s: number; e: number; name: string }[] = []
const stmts: { s: number; e: number; names: string[] }[] = []

program.body.forEach((st: N, i: number) => {
  const names: string[] = []
  if (st.type === 'FunctionDeclaration' || st.type === 'ClassDeclaration') {
    decls[st.id.name] = { s: st.start, e: st.end, kind: st.type === 'FunctionDeclaration' ? 'function' : 'class', stmt: i }
    owners.push({ s: st.start, e: st.end, name: st.id.name })
    names.push(st.id.name)
  } else if (st.type === 'VariableDeclaration') {
    for (const d of st.declarations)
      for (const id of patternIds(d.id)) {
        decls[id.name] = { s: d.start, e: d.end, kind: st.kind, stmt: i }
        owners.push({ s: d.start, e: d.end, name: id.name })
        names.push(id.name)
      }
  } else {
    const name = `@${i}`
    owners.push({ s: st.start, e: st.end, name })
    names.push(name)
  }
  stmts.push({ s: st.start, e: st.end, names })
})
owners.sort((a, b) => a.s - b.s)

function ownerOf(pos: number): string | null {
  let lo = 0
  let hi = owners.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const o = owners[mid]
    if (pos < o.s) hi = mid - 1
    else if (pos >= o.e) lo = mid + 1
    else return o.name
  }
  return null
}

const refs: Record<string, Set<string>> = {}
const routes: [string, string][] = []
const walk = (node: N) => {
  if (node.type === 'Identifier') {
    const b = bindingOf.get(node)
    if (b && b.scope === top) {
      const from = ownerOf(node.start)
      if (from && from !== node.name) (refs[from] ??= new Set()).add(node.name)
    }
  } else if (node.type === 'ObjectExpression') {
    const prop = (k: string) => node.properties.find((p: N) => p.type === 'Property' && !p.computed && (p.key.name ?? p.key.value) === k)
    const el = prop('element')
    const path = prop('path')
    const index = prop('index')
    if (el && (path || index) && el.value.type === 'CallExpression' && el.value.arguments[0]?.type === 'Identifier') {
      const p = path ? (path.value.type === 'TemplateLiteral' ? path.value.quasis[0].value.cooked : path.value.value) : '(index)'
      routes.push([p, el.value.arguments[0].name])
    }
  }
  for (const c of children(node)) walk(c)
}
walk(program)

const reassigned = [...top.vars.values()].filter((b) => b.reassigned).map((b) => b.name)
const out = {
  reassigned,
  decls,
  stmts,
  refs: Object.fromEntries(Object.entries(refs).map(([k, v]) => [k, [...v]])),
  routes,
}
process.stdout.write(JSON.stringify(out))
