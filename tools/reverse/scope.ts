// Scope analysis shared by tojsx.ts and graph.ts.
export type N = any
export interface Binding {
  name: string
  rename?: string
  reassigned: boolean
  scope: Scope
  propKey?: string
}
export interface Scope {
  parent?: Scope
  vars: Map<string, Binding>
  fn: boolean
  node: N
  children: Scope[]
  refs: Set<string>
}
export const bindingOf = new Map<N, Binding>()
export const free = new Set<string>()

const KEYS_SKIP = new Set(['type', 'start', 'end', 'range', 'loc', 'raw', 'regex'])
export function children(node: N): N[] {
  const out: N[] = []
  for (const k of Object.keys(node)) {
    if (KEYS_SKIP.has(k)) continue
    const v = node[k]
    if (Array.isArray(v)) for (const x of v) x && typeof x.type === 'string' && out.push(x)
    else if (v && typeof v.type === 'string') out.push(v)
  }
  return out
}

export function patternIds(p: N, out: N[] = []): N[] {
  if (!p) return out
  if (p.type === 'Identifier') out.push(p)
  else if (p.type === 'ObjectPattern') for (const pr of p.properties) patternIds(pr.type === 'RestElement' ? pr.argument : pr.value, out)
  else if (p.type === 'ArrayPattern') for (const e of p.elements) patternIds(e, out)
  else if (p.type === 'AssignmentPattern') patternIds(p.left, out)
  else if (p.type === 'RestElement') patternIds(p.argument, out)
  return out
}

function bindId(scope: Scope, id: N) {
  let b = scope.vars.get(id.name)
  if (!b) {
    b = { name: id.name, reassigned: false, scope }
    scope.vars.set(id.name, b)
  }
  bindingOf.set(id, b)
}

function hoist(body: N[], scope: Scope, fnScope: Scope, deep: boolean) {
  for (const st of body) {
    if (!st) continue
    if (st.type === 'VariableDeclaration') {
      const target = st.kind === 'var' ? fnScope : scope
      if (st.kind === 'var' || !deep) for (const d of st.declarations) for (const id of patternIds(d.id)) bindId(target, id)
    } else if (st.type === 'FunctionDeclaration' && !deep) bindId(scope, st.id)
    else if (st.type === 'ClassDeclaration' && !deep && st.id) bindId(scope, st.id)
    if (st.type !== 'FunctionDeclaration' && st.type !== 'FunctionExpression' && st.type !== 'ArrowFunctionExpression') {
      for (const c of children(st)) if (c.type.endsWith('Statement') || c.type === 'VariableDeclaration' || c.type === 'SwitchCase') hoistVar(c, fnScope)
    }
  }
}
function hoistVar(node: N, fnScope: Scope) {
  if (!node || /Function/.test(node.type)) return
  if (node.type === 'VariableDeclaration' && node.kind === 'var') for (const d of node.declarations) for (const id of patternIds(d.id)) bindId(fnScope, id)
  for (const c of children(node)) hoistVar(c, fnScope)
}

function newScope(parent: Scope | undefined, node: N, fn: boolean): Scope {
  const s: Scope = { parent, vars: new Map(), fn, node, children: [], refs: new Set() }
  parent?.children.push(s)
  return s
}
export function lookup(scope: Scope | undefined, name: string): Binding | undefined {
  for (let s = scope; s; s = s.parent) {
    const b = s.vars.get(name)
    if (b) return b
  }
}
function ref(id: N, scope: Scope) {
  const b = lookup(scope, id.name)
  if (b) bindingOf.set(id, b)
  else free.add(id.name)
  for (let s: Scope | undefined = scope; s; s = s.parent) s.refs.add(id.name)
}
function markAssigned(target: N, scope: Scope) {
  for (const id of patternIds(target.type === 'Identifier' ? target : target)) {
    const b = lookup(scope, id.name)
    if (b) b.reassigned = true
  }
}

function visitPattern(p: N, scope: Scope) {
  if (!p) return
  if (p.type === 'ObjectPattern')
    for (const pr of p.properties) {
      if (pr.type === 'RestElement') visitPattern(pr.argument, scope)
      else {
        if (pr.computed) visit(pr.key, scope)
        visitPattern(pr.value, scope)
      }
    }
  else if (p.type === 'ArrayPattern') for (const e of p.elements) visitPattern(e, scope)
  else if (p.type === 'AssignmentPattern') {
    visitPattern(p.left, scope)
    visit(p.right, scope)
  } else if (p.type === 'RestElement') visitPattern(p.argument, scope)
  else if (p.type !== 'Identifier') visit(p, scope)
}

function visitFunction(node: N, scope: Scope) {
  const s = newScope(scope, node, true)
  if (node.type === 'FunctionExpression' && node.id) bindId(s, node.id)
  for (const p of node.params) for (const id of patternIds(p)) bindId(s, id)
  for (const p of node.params) visitPattern(p, s)
  if (node.body.type === 'BlockStatement') {
    hoist(node.body.body, s, s, false)
    for (const st of node.body.body) visit(st, s)
  } else visit(node.body, s)
}

function visit(node: N, scope: Scope) {
  if (!node) return
  switch (node.type) {
    case 'Identifier':
      return ref(node, scope)
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return visitFunction(node, scope)
    case 'BlockStatement': {
      const s = newScope(scope, node, false)
      hoist(node.body, s, nearestFn(scope), false)
      for (const st of node.body) visit(st, s)
      return
    }
    case 'VariableDeclaration':
      for (const d of node.declarations) {
        visitPattern(d.id, scope)
        visit(d.init, scope)
      }
      return
    case 'ForStatement':
    case 'ForInStatement':
    case 'ForOfStatement': {
      const s = newScope(scope, node, false)
      const head = node.init ?? node.left
      if (head?.type === 'VariableDeclaration') for (const d of head.declarations) for (const id of patternIds(d.id)) bindId(s, id)
      else if (head && node.type !== 'ForStatement') markAssigned(head, s)
      for (const c of children(node)) visit(c, s)
      return
    }
    case 'CatchClause': {
      const s = newScope(scope, node, false)
      if (node.param) for (const id of patternIds(node.param)) bindId(s, id)
      visitPattern(node.param, s)
      visit(node.body, s)
      return
    }
    case 'MemberExpression':
      visit(node.object, scope)
      if (node.computed) visit(node.property, scope)
      return
    case 'Property':
      if (node.computed) visit(node.key, scope)
      visit(node.value, scope)
      return
    case 'MethodDefinition':
    case 'PropertyDefinition':
      if (node.computed) visit(node.key, scope)
      visit(node.value, scope)
      return
    case 'LabeledStatement':
      return visit(node.body, scope)
    case 'BreakStatement':
    case 'ContinueStatement':
      return
    case 'AssignmentExpression':
      if (node.left.type === 'Identifier' || /Pattern/.test(node.left.type)) markAssigned(node.left, scope)
      if (node.left.type === 'Identifier') ref(node.left, scope)
      else visitPattern(node.left, scope)
      visit(node.right, scope)
      return
    case 'UpdateExpression':
      if (node.argument.type === 'Identifier') markAssigned(node.argument, scope)
      return visit(node.argument, scope)
    default:
      for (const c of children(node)) visit(c, scope)
  }
}
function nearestFn(s: Scope): Scope {
  let x = s
  while (!x.fn && x.parent) x = x.parent
  return x
}

export function analyze(program: N): Scope {
  const top = newScope(undefined, program, true)
  hoist(program.body, top, top, false)
  for (const st of program.body) visit(st, top)
  return top
}
