"""Page-level helpers for porting: route table, per-page local functions, and JSON dumps for tojsx.ts.

usage (from the project root, AMS_APP=icofr|it):
  python3 tools/reverse/page.py routes
  python3 tools/reverse/page.py local <component>
  python3 tools/reverse/page.py dump <name>... > page.json
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sx  # noqa: E402

JS = sx.JS


ROOT = Path(__file__).resolve().parents[2]
BUNDLE = next(sx.ASSETS.glob('index-*.js'))
CACHE = ROOT / 'node_modules/.cache/ams-reverse' / f'graph-{sx.APP}.json'


def load_graph():
    if not CACHE.exists() or CACHE.stat().st_mtime < max(BUNDLE.stat().st_mtime, (ROOT / 'tools/reverse/graph.ts').stat().st_mtime):
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        out = subprocess.run(['bun', str(ROOT / 'tools/reverse/graph.ts'), str(BUNDLE)], capture_output=True, text=True, check=True, cwd=ROOT).stdout
        CACHE.write_text(out)
    return json.loads(CACHE.read_text())


GRAPH = load_graph()
DECLS = GRAPH['decls']
FNS = {n: (d['s'], d['e']) for n, d in DECLS.items()}
REFS = GRAPH['refs']
STMTS = GRAPH['stmts']


def closure(root):
    seen, todo = set(), [root]
    while todo:
        x = todo.pop()
        if x in seen:
            continue
        seen.add(x)
        todo.extend(REFS.get(x, []))
    return seen


ROUTES = [tuple(r) for r in GRAPH['routes']]
ROOTS = list(dict.fromkeys(n for _, n in ROUTES))
CLOSURES = {r: closure(r) for r in ROOTS}
USERS = {}
for r, c in CLOSURES.items():
    for x in c:
        USERS.setdefault(x, set()).add(r)


def source(name):
    d = DECLS[name]
    text = JS[d['s']:d['e']]
    return text if d['kind'] in ('function', 'class') else f"{d['kind']} {text}"


def local(root):
    return sorted((x for x in CLOSURES[root] if USERS[x] == {root}), key=lambda x: FNS[x][0])


STYLE_VARS = set(re.findall(r'(?:^|[,;{ ])([A-Za-z_$][\w$]*)=\{[\w$]+:\{(?:[kK][\w$]{4,7}|"--)', JS))


def style_vars(src):
    names = []
    for g in re.finditer(r'(?<![\w$.])([A-Za-z_$][\w$]*)(?:\.[A-Za-z_$][\w$]*|\[)', src):
        n = g.group(1)
        if n in STYLE_VARS and n not in names:
            names.append(n)
    return names


ENTRY = re.compile(r'([A-Za-z_$][\w$]*):(\{(?:(?:[kK][A-Za-z0-9$_]{4,7}|"--[\w-]+"):(?:`[^`]*`|null),?)+\$\$css:!0\})')


def style_obj(name):
    src = sx.var_src(name)
    if not src:
        return None
    body = src[src.find('=') + 1:]
    out = {}
    for m in ENTRY.finditer(body):
        pairs = re.findall(r'([kK][A-Za-z0-9$_]{4,7}|"--[\w-]+"):(`[^`]*`|null)', m.group(2))
        out[m.group(1)] = [[k.strip('"'), None if v == 'null' else v.strip('`')] for k, v in pairs]
    return out


NAMES_FILE = ROOT / 'tools/reverse' / f'names-{sx.APP}.json'
ARIA_CLASH = {'Button', 'Select', 'TextField', 'Tabs', 'TabPanel', 'Checkbox', 'Dialog', 'Tab', 'Table'}
MODULES = {'React': 'react', 'ReactDOM': 'react-dom'}
ROUTER = {'useParams', 'useNavigate', 'useLocation', 'useSearchParams', 'Outlet', 'Navigate'}
ARIA_NAMED = {'DialogTrigger', 'FileTrigger', 'Label', 'Text', 'TabList', 'Tab', 'Heading', 'Group', 'Form'}
ARIA_UTILS = {'filterDOMProps', 'mergeProps'}


def word(name):
    return re.compile(r'(?<![\w$.])' + re.escape(name) + r'(?![\w$])')


def duplicate_classes():
    rep = {n: n for n in DECLS}
    for _ in range(3):
        groups = {}
        for n, d in DECLS.items():
            if d['e'] - d['s'] > 6000:
                continue
            text = word(n).sub('#', JS[d['s']:d['e']])
            for r in REFS.get(n, []):
                if rep.get(r, r) != r:
                    text = word(r).sub(rep[r], text)
            groups.setdefault(text, []).append(n)
        for members in groups.values():
            if len(members) > 1:
                first = min(members, key=lambda x: DECLS[x]['s'])
                for x in members:
                    rep[x] = first
    out = {}
    for n, r in rep.items():
        out.setdefault(r, []).append(n)
    return {r: ms for r, ms in out.items() if len(ms) > 1}


def names_map():
    base = json.loads(NAMES_FILE.read_text()) if NAMES_FILE.exists() else {}
    out = {}
    imports = {}
    for n, d in DECLS.items():
        found = set(re.findall(r'defaultClassName:`react-aria-(\w+)`', JS[d['s']:d['e']]))
        if len(found) == 1 and d['e'] - d['s'] < 20000:
            x = found.pop()
            out[n] = 'Aria' + x if x in ARIA_CLASH else x
            imports[out[n]] = ['react-aria-components', x]
    out.update(base)
    for members in duplicate_classes().values():
        named = [x for x in members if x in base]
        for x in members:
            if named and x not in base:
                out[x] = base[named[0]]
    for v in base.values():
        if v in ROUTER:
            imports[v] = ['react-router', v]
        elif v in ARIA_UTILS:
            imports[v] = ['react-aria', v]
        elif v in ARIA_NAMED:
            imports[v] = ['react-aria-components', v]
        elif v.startswith('Aria') and v[4:5].isupper():
            imports[v] = ['react-aria-components', v[4:]]
    return out, imports


def export_index():
    out = {}
    order = lambda f: (0 if f.as_posix().find(f'/apps/{sx.APP}/') >= 0 else 1 if '/components/' in f.as_posix() else 2, f.as_posix())
    for f in sorted((ROOT / 'src').rglob('*.ts*'), key=order):
        rel = f.relative_to(ROOT).as_posix()
        if '/data/' in rel and not rel.endswith('data/index.ts'):
            continue
        if '/apps/' in rel and f'/apps/{sx.APP}/' not in rel:
            continue
        text = f.read_text()
        for m in re.finditer(r'^export (?:async )?(?:function|const|let|class|interface|type) ([\w$]+)', text, re.M):
            out.setdefault(m.group(1), rel)
        for m in re.finditer(r'^export \{([^}]*)\}', text, re.M):
            for part in m.group(1).split(','):
                name = part.strip().split(' as ')[-1].replace('type ', '').strip()
                if name:
                    out.setdefault(name, rel)
    return out


def dump(names):
    fns, styles, classes = {}, {}, {}
    for n in names:
        if n not in FNS:
            print('missing', n, file=sys.stderr)
            continue
        fns[n] = source(n)
    for src in fns.values():
        for v in style_vars(src):
            if v not in styles:
                obj = style_obj(v)
                if obj:
                    styles[v] = obj
    texts = list(fns.values()) + [c or '' for o in styles.values() for e in o.values() for _, c in e]
    for t in texts:
        for c in re.findall(r'\bx[a-z0-9]{5,8}\b', t):
            if c not in classes and c in sx.CLASSMAP:
                classes[c] = ' '.join(sx.cls_to_tw(c))
    mapped, imports = names_map()
    for name, path in export_index().items():
        imports.setdefault(name, [path, name])
    for name, mod in MODULES.items():
        imports[name] = [mod, '*']
    reassigned = [n for n in GRAPH['reassigned'] if n in fns]
    return {'fns': fns, 'styles': styles, 'classes': classes, 'names': mapped, 'imports': imports, 'reassigned': reassigned}


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'routes':
        for p, r in ROUTES:
            loc = local(r)
            size = sum(FNS[x][1] - FNS[x][0] for x in loc)
            print(f'{p:20} {r:5} local={len(loc):3} size={size:7}')
    elif cmd == 'refs':
        for x in sys.argv[2:]:
            print(x, ' '.join(sorted(REFS.get(x, []))))
    elif cmd == 'local':
        for r in sys.argv[2:]:
            print(r, ' '.join(local(r)))
    elif cmd == 'users':
        for x in sys.argv[2:]:
            print(x, sorted(USERS.get(x, [])))
    elif cmd == 'dupes':
        for r, ms in sorted(duplicate_classes().items(), key=lambda x: DECLS[x[0]]['s']):
            print(' '.join(ms))
    elif cmd == 'dump':
        json.dump(dump(sys.argv[2:]), sys.stdout)
