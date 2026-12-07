import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lit  # noqa: E402
import sx  # noqa: E402

JS = sx.JS
OUT = Path(__file__).resolve().parents[2] / 'src/apps' / sx.APP / 'data'


def literal_at(pos):
    return lit.P(JS, pos, near=pos).value()


def call_arg(pattern):
    m = re.search(pattern, JS)
    if not m:
        raise SystemExit('not found: ' + pattern)
    return m


def write(name, value):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('wrote', OUT / name)


if sx.APP == 'icofr':
    m = call_arg(r'cL\(\{key:`ams-icofr-proto-v5`,seed:')
    write('seed.json', literal_at(m.end()))
    m = call_arg(r'oR\(\{gaps:([\w$]+)\.gaps,sources:\1\.sources,gapDoc:[\w$]+,brdDocs:([\w$]+)\}\)')
    review = lit.resolve_var(m.group(1), m.start())
    write('review.json', {'gaps': review['gaps'], 'sources': review['sources'],
                          'brdDocs': lit.resolve_var(m.group(2), m.start())})
else:
    if len(sys.argv) < 2:
        raise SystemExit('usage: AMS_APP=it extract.py <seed captured from localStorage ams-it-proto-v4>')
    seed = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
    seed.pop('session', None)
    write('seed.json', seed)
    m = call_arg(r'\bCL\(\{gaps:')
    p = lit.P(JS, m.end(), near=m.end())
    gaps = p.value()
    assert JS.startswith(',sources:', p.i), JS[p.i:p.i + 40]
    write('review.json', {'gaps': gaps, 'sources': literal_at(p.i + len(',sources:')), 'brdDocs': {}})
