"""Carry names across bundles: declarations whose code is identical apart from identifier names get the same name.

usage (from the project root):
  python3 tools/reverse/xmatch.py fp > fp.json          # with AMS_APP set: fingerprint every declaration of that bundle
  python3 tools/reverse/xmatch.py names <from.json> <to.json> <names-from.json>   # names for the second bundle, as JSON

Exact matches are taken as they are. A named declaration with no exact match takes its most similar declaration in the
second bundle (4-token shingles, Jaccard >= 0.6, listed on stderr for review).
"""
import hashlib
import json
import os
import re
import sys

KEYWORDS = set('''break case catch class const continue debugger default delete do else export extends false finally for function
if import in instanceof let new null of return static super switch this throw true try typeof var void while with yield async await
get set undefined arguments'''.split())
TOKEN = re.compile(r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'|`(?:[^`\\]|\\.)*`|[A-Za-z_$][\w$]*|\d[\w.]*|\S')


def normalized(code):
    out, prev = [], ''
    toks = TOKEN.findall(code)
    for i, t in enumerate(toks):
        if t[0] == '`':
            t = re.sub(r'\$\{[^}]*\}', '${}', t)
        elif re.match(r'[A-Za-z_$]', t) and t not in KEYWORDS:
            nxt = toks[i + 1] if i + 1 < len(toks) else ''
            if not (prev in ('.', '?.') or (nxt == ':' and prev in ('{', ','))):
                t = '#'
        out.append(t)
        prev = t
    return out


def shingles(toks, k=4):
    return {' '.join(toks[i:i + k]) for i in range(max(1, len(toks) - k + 1))}


if sys.argv[1] == 'fp':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import page as P

    mapped, _ = P.names_map()
    out = {}
    for n, (s, e) in P.FNS.items():
        toks = normalized(P.JS[s:e])
        out[n] = {'fp': hashlib.sha1(' '.join(toks).encode()).hexdigest(), 'size': e - s, 'name': mapped.get(n), 'toks': toks}
    json.dump(out, sys.stdout)
elif sys.argv[1] == 'names':
    src, dst = json.load(open(sys.argv[2])), json.load(open(sys.argv[3]))
    base = json.load(open(sys.argv[4]))
    by_fp = {}
    for n, v in src.items():
        if n in base:
            by_fp.setdefault(v['fp'], set()).add(base[n])
    out = {}
    for n, v in sorted(dst.items()):
        names = by_fp.get(v['fp'], set())
        if len(names) == 1 and v['size'] >= 12:
            out[n] = next(iter(names))
    found = set(out.values())
    free = {n: v for n, v in dst.items() if n not in out and v['size'] >= 40}
    cache = {}
    for n, v in sorted(src.items(), key=lambda x: -x[1]['size']):
        name = base.get(n)
        if not name or name in found or v['size'] < 40:
            continue
        mine = shingles(v['toks'])
        best = (0.0, None)
        for m, w in free.items():
            if not 0.5 <= w['size'] / v['size'] <= 2:
                continue
            theirs = cache.get(m) or cache.setdefault(m, shingles(w['toks']))
            score = len(mine & theirs) / len(mine | theirs)
            if score > best[0]:
                best = (score, m)
        if best[0] >= 0.6:
            out[best[1]] = name
            found.add(name)
            free.pop(best[1])
            print(f'fuzzy {name:24} {n:>4} -> {best[1]:>4} {best[0]:.2f}', file=sys.stderr)
        elif best[1]:
            print(f'none  {name:24} {n:>4}    best {best[1]:>4} {best[0]:.2f}', file=sys.stderr)
    json.dump(out, sys.stdout, indent=2, ensure_ascii=False, sort_keys=True)
    sys.stdout.write('\n')
