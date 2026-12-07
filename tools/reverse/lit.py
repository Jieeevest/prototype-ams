import json
import re
import sys

sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from sx import JS  # noqa: E402

UNDEF = '__undefined__'


class P:
    def __init__(self, s, i=0, resolve=True, near=None):
        self.s, self.i, self.resolve, self.near = s, i, resolve, near

    def ws(self):
        while self.i < len(self.s) and self.s[self.i] in ' \n\t\r':
            self.i += 1

    def peek(self, k=1):
        return self.s[self.i:self.i + k]

    def value(self):
        self.ws()
        s, i = self.s, self.i
        c = s[i]
        if c == '{':
            return self.obj()
        if c == '[':
            return self.arr()
        if c in '"\'`':
            return self.string()
        if s.startswith('!0', i):
            self.i += 2
            return True
        if s.startswith('!1', i):
            self.i += 2
            return False
        if s.startswith('void 0', i):
            self.i += 6
            return UNDEF
        if s.startswith('null', i):
            self.i += 4
            return None
        if s.startswith('true', i):
            self.i += 4
            return True
        if s.startswith('false', i):
            self.i += 5
            return False
        if s.startswith('JSON.parse(', i):
            self.i += len('JSON.parse(')
            inner = self.string()
            self.ws()
            assert s[self.i] == ')', s[self.i:self.i + 40]
            self.i += 1
            return json.loads(inner)
        m = re.compile(r'-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?').match(s, i)
        if m:
            self.i = m.end()
            t = m.group(0)
            return float(t) if any(ch in t for ch in '.e') else int(t)
        m = re.compile(r'[A-Za-z_$][\w$]*').match(s, i)
        if m:
            name = m.group(0)
            self.i = m.end()
            if self.resolve:
                return resolve_var(name, self.near)
            return {'__ref__': name}
        raise ValueError('unexpected at %d: %r' % (i, s[i:i + 80]))

    def string(self):
        s = self.s
        q = s[self.i]
        j = self.i + 1
        out = []
        while s[j] != q:
            if s[j] == '\\':
                nxt = s[j + 1]
                if nxt == 'n':
                    out.append('\n')
                elif nxt == 't':
                    out.append('\t')
                elif nxt == 'u':
                    if s[j + 2] == '{':
                        k = s.index('}', j)
                        out.append(chr(int(s[j + 3:k], 16)))
                        j = k - 1
                    else:
                        out.append(chr(int(s[j + 2:j + 6], 16)))
                        j += 4
                elif nxt == 'x':
                    out.append(chr(int(s[j + 2:j + 4], 16)))
                    j += 2
                elif nxt == '\n':
                    pass
                else:
                    out.append(nxt)
                j += 2
                continue
            if q == '`' and s[j] == '$' and s[j + 1] == '{':
                raise ValueError('template interpolation at %d' % j)
            out.append(s[j])
            j += 1
        self.i = j + 1
        return ''.join(out)

    def key(self):
        self.ws()
        c = self.s[self.i]
        if c in '"\'`':
            return self.string()
        m = re.compile(r'[A-Za-z_$][\w$]*|\d+').match(self.s, self.i)
        self.i = m.end()
        return m.group(0)

    def obj(self):
        self.i += 1
        out = {}
        while True:
            self.ws()
            if self.s[self.i] == '}':
                self.i += 1
                return out
            if self.s.startswith('...', self.i):
                self.i += 3
                v = self.value()
                if isinstance(v, dict):
                    out.update(v)
            else:
                k = self.key()
                self.ws()
                if self.s[self.i] == ':':
                    self.i += 1
                    v = self.value()
                    if v != UNDEF:
                        out[k] = v
                else:
                    out[k] = resolve_var(k) if self.resolve else {'__ref__': k}
            self.ws()
            if self.s[self.i] == ',':
                self.i += 1

    def arr(self):
        self.i += 1
        out = []
        while True:
            self.ws()
            if self.s[self.i] == ']':
                self.i += 1
                return out
            if self.s[self.i] == ',':
                out.append(None)
                self.i += 1
                continue
            if self.s.startswith('...', self.i):
                self.i += 3
                v = self.value()
                out.extend(v if isinstance(v, list) else [])
            else:
                v = self.value()
                out.append(None if v == UNDEF else v)
            self.ws()
            if self.s[self.i] == ',':
                self.i += 1


_cache = {}


def resolve_var(name, near=None):
    if (name, near) in _cache:
        return _cache[(name, near)]
    hits = list(re.finditer(r'(?:var |let |const |,)' + re.escape(name) + r'=(?![>=])', JS))
    if near is not None:
        hits = [h for h in hits if h.start() < near][-1:]
    if not hits:
        raise ValueError('cannot resolve ' + name)
    p = P(JS, hits[0].end(), near=near)
    v = p.value()
    _cache[(name, near)] = v
    return v


if __name__ == '__main__':
    name = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else None
    v = resolve_var(name)
    txt = json.dumps(v, ensure_ascii=False, indent=1)
    if out:
        open(out, 'w', encoding='utf-8').write(txt)
        print(name, '->', out, len(txt), 'chars')
    else:
        print(txt[:3000])
