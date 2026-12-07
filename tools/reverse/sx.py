import json
import re
import sys
from pathlib import Path

import os

BUNDLES = Path(__file__).resolve().parents[2] / 'docs/reference/bundles/2026-12-07'
APP = os.environ.get('AMS_APP', 'icofr')
ASSETS = BUNDLES / ('it/assets' if APP == 'it' else 'assets')
JS = next(ASSETS.glob('index-*.js')).read_text(encoding='utf-8')
CSS = next(ASSETS.glob('index-*.css')).read_text(encoding='utf-8')

# ---------------------------------------------------------------- tokens
COLOR = {
    'x1qtzo1t': 'brand-50', 'xtbxtqt': 'brand-100', 'x1i7b3bb': 'brand-300', 'x1dblpg0': 'brand-300',
    'x1ty76ze': 'brand-500', 'xct0n4w': 'brand-500', 'x7lg6j6': 'brand-600', 'x6djtmm': 'brand-700',
    'x1g4u5c5': 'brand-800', 'x1gyk5kc': 'brand-800', 'xn02hsb': 'brand-900', 'xhrcjh3': 'brand-900',
    'xqqir3j': 'brand-950', 'x2ryik4': 'canvas', 'xxpb2vx': 'canvas', 'x1ijd5fw': 'canvas',
    'x104g4c0': 'navy-800', 'x1upb6rg': 'navy-700', 'x123qua3': 'navy-50',
    'x1x7lyep': 'sky-50', 'xkn8ys8': 'sky-200', 'x1fpuh82': 'sky-300', 'x1thjz6u': 'sky-800',
    'x1qermsh': 'sky-500', 'x113n3mc': 'sky-25', 'x1bx0em2': 'sky-700', 'x8htcpp': 'white',
    'x1refikm': 'line', 'x1er85kd': 'line', 'xap7mnk': 'line', 'x7uhg65': 'line-strong',
    'xdxvpiu': 'gray-300', 'x1moomor': 'gray-400', 'x157uzly': 'gray-500', 'x1r35j2q': 'gray-700',
    'x1w5rwxa': 'gray-700', 'x1i5v2wn': 'ink', 'x1dtr5im': 'ink', 'x4kky0y': 'ink',
    'x1klc16j': 'teal-600', 'x15xhzir': 'teal-50', 'x12qhcb': 'red-700', 'x15xliww': 'red-700',
    'xlprqh3': 'red-700', 'x1sw30c7': 'red-50', 'xcjqi0g': 'red-200', 'x1cpz1am': 'red-500',
    'xrutjx0': 'red-25', 'x1wh3gtb': 'green-800', 'x1igtce8': 'green-800', 'x17kewta': 'green-600',
    'x1wai1pc': 'green-100', 'x1wjpopk': 'green-500', 'xafng96': 'green-25', 'xj0nwz1': 'amber-900',
    'x1t3p6y7': 'amber-100', 'xuhsxou': 'amber-400', 'xanxdjn': 'amber-600', 'xgxrtv6': 'amber-25',
    'x1f02nhr': 'gray-25', 'xws0br4': 'gray-50', 'x1id0xru': 'white/50',
    'xh4fauj': 'tone-neutral-fg', 'xtvnkz7': 'tone-neutral-bg', 'x12ebsp9': 'tone-info-fg',
    'xtnqv52': 'tone-info-bg', 'x1b3t9yr': 'tone-brand-fg', 'xk1ktbi': 'tone-brand-bg',
    'xyyg9zl': 'tone-success-fg', 'x1hp7zo': 'tone-success-bg', 'x99alhx': 'tone-warn-fg',
    'xcqydyu': 'tone-warn-bg', 'xbo8k68': 'tone-danger-fg', 'x1kmj1bv': 'tone-danger-bg',
    'xov8q1a': 'tone-dark-fg', 'x1esbh65': 'tone-dark-bg',
}
SHADOW = {'x13r2d6k': 'hairline', 'x18yz8mm': 'card', 'xtjtr56': 'pop', 'x5sxpl': 'stack', 'xk77te5': 'focus', 'xiw2jwo': 'field-focus'}
FILTER = {'xq445rx': 'blur(10px) saturate(1.4)'}
PX = {
    'x17fik93': 28, 'x1lh5pjn': 32, 'xaqw112': 36, 'x1o80hcz': 44, 'x1j12e4f': 20, 'x1kbhh3u': 16,
    'xqubcua': 20, 'x12hg9x7': 12, 'x114nh3o': 12, 'x1ttj5jc': 64, 'x1pdq7wh': 264, 'x1iq3lzq': 64, 'xr4zssj': 8,
    'xn6nxq8': 232, 'xx77e56': 580, 'xpoufq3': 920, 'xu8zp3x': 1280,
    'x1ums1sf': 50, 'xo8iam4': 40, 'x170pguw': 36, 'xorqm4w': 32, 'x73z5uy': 28, 'xrdi5nz': 24,
    'x1kme34o': 24, 'x9e2rwi': 20, 'x139vl22': 18, 'x1k8aebh': 16, 'x1rm8ogu': 36,
    'x42zfw7': 4, 'xr4zssj': 8, 'x1bep6t9': 12, 'x1k6qg6k': 16, 'xo865ta': 20, 'x1snmac8': 24,
    'x1q6llq1': 32, 'x1amhydy': 40, 'xmzd4oj': 48, 'x9dmg32': 64,
    'xeo16ai': 40, 'x7fbhjk': 32, 'x5ip68m': 28, 'xomao6s': 24, 'x1nd5t0d': 20, 'x1ycna80': 16,
    'xivhp48': 16, 'xrkxa72': 16, 'xevn453': 14, 'xgbqlkm': 14, 'xdb13ru': 12, 'x1l641r6': 10, 'x1p3zjg3': 28,
}
RADIUS = {'xpj9e2e': 4, 'x79tawx': 8, 'x1v77t5z': 16, 'x1fa7vh8': 12, 'x1hpdlbi': 16, 'x1v0y665': 24, 'x13v2pq3': 999}
DURATION = {'x756e3v': 120, 'x1ovimvo': 200, 'x11qzm5s': 360, 'x55c8f8': 320, 'x1hhpkbc': 380, 'xvr1gdu': 4200}
EASE = {'x2vgw5e': 'standard', 'x44bkf4': 'emph'}
FONT = {'x1crr9d', 'xt8c5w7', 'x1gcy2si'}
HEX = {
    '#fff': 'white', '#ffffff': 'white', '#000': 'black', '#181c21': 'ink', '#e9eef6': 'line', '#eff4fe': 'canvas',
    '#465668': 'gray-700', '#7b90a6': 'gray-500', '#0857c3': 'brand-600', '#ad1414': 'red-700', '#0000': 'transparent',
}
KEYFRAMES = {
    'x1t8mpq7-B': 'ams-page-in',
    'x1yui6m-B': 'ams-shimmer', 'x1s521bs-B': 'ams-pilar-pulse', 'xyxkhvr-B': 'ams-ring-pulse', 'x1mi9bte-B': 'ams-fade-out',
    'xw2c1lr-B': 'ams-fade-in', 'x1hjbfv-B': 'ams-pop-in', 'xygcz9m-B': 'ams-toast-in', 'x15tkohn-B': 'ams-pop-out',
    'x1412nrg-B': 'ams-drop-in', 'x3mu1zx-B': 'ams-menu-out', 'x8j5l4f-B': 'ams-menu-in', 'x4q569h-B': 'ams-dialog-in',
    'x12hefk8-B': 'ams-rise-in', 'xpi6v4w-B': 'ams-rise-in-sm', 'x1ni3chr-B': 'ams-drop-in-scale', 'xb9m57f-B': 'ams-dash',
    'x1fy8ia8-B': 'ams-spin', 'x27b05p-B': 'ams-bell-ring', 'xea11vb-B': 'ams-ping', 'x1jin9u2-B': 'ams-ripple',
    'x1o0j8ld-B': 'ams-shrink-x', 'x14kyhyr-B': 'ams-bob',
}
RADIUS_NAME = {4: 'sm', 6: 'md', 8: 'lg', 12: 'xl', 16: '2xl', 24: '3xl', 999: 'full', 9999: 'full'}


def var_name(v):
    m = re.fullmatch(r'var\(--([a-z0-9]+)\)', v.strip())
    return m.group(1) if m else None


def sp(v, neg_ok=True):
    """spacing value -> tailwind suffix"""
    v = v.strip()
    vn = var_name(v)
    if vn and vn in PX:
        v = f'{PX[vn]}px'
    if v in ('0', '0px'):
        return '0'
    if v == 'auto':
        return 'auto'
    if v == '100%':
        return 'full'
    m = re.fullmatch(r'(-?)(\d+(?:\.\d+)?)px', v)
    if m:
        n = float(m.group(2))
        if n % 2 == 0 or n in (1,):
            q = n / 4
            s = ('%g' % q)
            if n == 1:
                s = 'px'
            return ('-' if m.group(1) else '') + s
        return ('-' if m.group(1) else '') + f'[{m.group(2)}px]'
    return '[' + v.replace(' ', '_') + ']'


def neg_prefix(prefix, suffix):
    if suffix.startswith('-'):
        return '-' + prefix + suffix[1:]
    return prefix + suffix


def color(v):
    v = v.strip()
    vn = var_name(v)
    if vn and vn in COLOR:
        return COLOR[vn]
    if v.lower() in HEX:
        return HEX[v.lower()]
    if v in ('transparent', 'currentColor', 'inherit'):
        return {'currentColor': 'current'}.get(v, v)
    return '[' + v.replace(' ', '_') + ']'


def arb(prop, v):
    return f'[{prop}:{v.replace(" ", "_")}]'


def shorthand4(vals):
    if len(vals) == 1:
        return {'': vals[0]}
    if len(vals) == 2:
        return {'y': vals[0], 'x': vals[1]}
    if len(vals) == 3:
        return {'t': vals[0], 'x': vals[1], 'b': vals[2]}
    t, r, b, l = vals
    out = {}
    if t == b:
        out['y'] = t
    else:
        out['t'] = t
        out['b'] = b
    if r == l:
        out['x'] = r
    else:
        out['r'] = r
        out['l'] = l
    return out


def split_ws(v):
    parts, depth, cur = [], 0, ''
    for ch in v:
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        if ch == ' ' and depth == 0:
            if cur:
                parts.append(cur)
            cur = ''
        else:
            cur += ch
    if cur:
        parts.append(cur)
    return parts


SIMPLE = {
    ('display', 'flex'): 'flex', ('display', 'grid'): 'grid', ('display', 'block'): 'block',
    ('display', 'inline-block'): 'inline-block', ('display', 'inline-flex'): 'inline-flex',
    ('display', 'none'): 'hidden', ('display', 'contents'): 'contents', ('display', 'inline'): 'inline',
    ('display', 'inline-grid'): 'inline-grid', ('display', 'table'): 'table',
    ('flex-direction', 'column'): 'flex-col', ('flex-direction', 'row'): 'flex-row',
    ('flex-direction', 'column-reverse'): 'flex-col-reverse', ('flex-direction', 'row-reverse'): 'flex-row-reverse',
    ('flex-wrap', 'wrap'): 'flex-wrap', ('flex-wrap', 'nowrap'): 'flex-nowrap',
    ('align-items', 'center'): 'items-center', ('align-items', 'flex-start'): 'items-start',
    ('align-items', 'start'): 'items-start', ('align-items', 'flex-end'): 'items-end', ('align-items', 'end'): 'items-end',
    ('align-items', 'baseline'): 'items-baseline', ('align-items', 'stretch'): 'items-stretch',
    ('align-self', 'center'): 'self-center', ('align-self', 'flex-start'): 'self-start', ('align-self', 'start'): 'self-start',
    ('align-self', 'flex-end'): 'self-end', ('align-self', 'end'): 'self-end', ('align-self', 'stretch'): 'self-stretch',
    ('align-self', 'baseline'): 'self-baseline',
    ('justify-content', 'center'): 'justify-center', ('justify-content', 'space-between'): 'justify-between',
    ('justify-content', 'flex-end'): 'justify-end', ('justify-content', 'end'): 'justify-end',
    ('justify-content', 'flex-start'): 'justify-start', ('justify-content', 'start'): 'justify-start',
    ('justify-content', 'space-around'): 'justify-around', ('justify-content', 'space-evenly'): 'justify-evenly',
    ('justify-items', 'center'): 'justify-items-center', ('justify-items', 'start'): 'justify-items-start',
    ('justify-self', 'end'): 'justify-self-end', ('justify-self', 'start'): 'justify-self-start',
    ('justify-self', 'center'): 'justify-self-center', ('justify-self', 'stretch'): 'justify-self-stretch',
    ('place-items', 'center'): 'place-items-center', ('align-content', 'start'): 'content-start',
    ('align-content', 'center'): 'content-center', ('align-content', 'flex-start'): 'content-start',
    ('flex-grow', '1'): 'grow', ('flex-grow', '0'): 'grow-0', ('flex-shrink', '0'): 'shrink-0', ('flex-shrink', '1'): 'shrink',
    ('font-weight', '400'): 'font-normal', ('font-weight', '500'): 'font-medium', ('font-weight', '600'): 'font-semibold',
    ('font-weight', '700'): 'font-bold', ('font-weight', '800'): 'font-extrabold',
    ('font-style', 'italic'): 'italic', ('font-style', 'normal'): 'not-italic',
    ('text-align', 'left'): 'text-left', ('text-align', 'center'): 'text-center', ('text-align', 'right'): 'text-right',
    ('text-align', 'start'): 'text-start', ('text-align', 'end'): 'text-end',
    ('text-transform', 'uppercase'): 'uppercase', ('text-transform', 'none'): 'normal-case',
    ('text-transform', 'capitalize'): 'capitalize',
    ('text-decoration-line', 'none'): 'no-underline', ('text-decoration-line', 'underline'): 'underline',
    ('text-decoration', 'none'): 'no-underline', ('text-decoration', 'underline'): 'underline',
    ('white-space', 'nowrap'): 'whitespace-nowrap', ('white-space', 'pre-wrap'): 'whitespace-pre-wrap',
    ('white-space', 'normal'): 'whitespace-normal', ('white-space', 'pre-line'): 'whitespace-pre-line',
    ('white-space', 'pre'): 'whitespace-pre',
    ('text-overflow', 'ellipsis'): 'text-ellipsis', ('text-wrap', 'balance'): 'text-balance', ('text-wrap', 'pretty'): 'text-pretty',
    ('overflow-wrap', 'anywhere'): 'wrap-anywhere', ('overflow-wrap', 'break-word'): 'wrap-break-word',
    ('word-break', 'break-word'): 'wrap-break-word', ('word-break', 'break-all'): 'break-all',
    ('position', 'relative'): 'relative', ('position', 'absolute'): 'absolute', ('position', 'fixed'): 'fixed',
    ('position', 'sticky'): 'sticky', ('position', 'static'): 'static',
    ('cursor', 'pointer'): 'cursor-pointer', ('cursor', 'not-allowed'): 'cursor-not-allowed', ('cursor', 'default'): 'cursor-default',
    ('cursor', 'grab'): 'cursor-grab', ('cursor', 'text'): 'cursor-text', ('cursor', 'help'): 'cursor-help',
    ('pointer-events', 'none'): 'pointer-events-none', ('pointer-events', 'auto'): 'pointer-events-auto',
    ('user-select', 'none'): 'select-none', ('user-select', 'all'): 'select-all', ('user-select', 'text'): 'select-text',
    ('visibility', 'hidden'): 'invisible', ('visibility', 'visible'): 'visible', ('isolation', 'isolate'): 'isolate',
    ('appearance', 'none'): 'appearance-none', ('resize', 'none'): 'resize-none', ('resize', 'vertical'): 'resize-y',
    ('object-fit', 'cover'): 'object-cover', ('object-fit', 'contain'): 'object-contain',
    ('font-variant-numeric', 'tabular-nums'): 'tabular-nums', ('list-style', 'none'): 'list-none',
    ('container-type', 'inline-size'): '@container', ('box-shadow', 'none'): 'shadow-none',
    ('outline', 'none'): 'outline-none', ('outline-style', 'none'): 'outline-none',
    ('border-collapse', 'collapse'): 'border-collapse', ('table-layout', 'fixed'): 'table-fixed',
    ('vertical-align', 'middle'): 'align-middle', ('vertical-align', 'top'): 'align-top',
    ('vertical-align', 'baseline'): 'align-baseline', ('vertical-align', 'bottom'): 'align-bottom',
    ('overscroll-behavior', 'contain'): 'overscroll-contain', ('scroll-behavior', 'smooth'): 'scroll-smooth',
    ('flex', '1'): 'flex-1', ('flex', '1 1 0%'): 'flex-1', ('flex', 'none'): 'flex-none', ('flex', '0 0 auto'): 'flex-none',
    ('border-style', 'solid'): 'border-solid', ('border-style', 'dashed'): 'border-dashed', ('border-style', 'none'): 'border-none',
    ('border-style', 'dotted'): 'border-dotted', ('content', '""'): "content-['']", ('content', "''"): "content-['']",
    ('background-color', 'transparent'): 'bg-transparent', ('background', 'none'): 'bg-none',
    ('background', 'transparent'): 'bg-transparent', ('font-family', 'inherit'): 'font-[inherit]',
    ('font', 'inherit'): '[font:inherit]', ('color', 'inherit'): 'text-inherit',
    ('text-underline-offset', '2px'): 'underline-offset-2', ('text-underline-offset', '3px'): 'underline-offset-3',
    ('text-underline-offset', '4px'): 'underline-offset-4',
}

SPACE_PROPS = {
    'gap': 'gap-', 'row-gap': 'gap-y-', 'column-gap': 'gap-x-',
    'padding-top': 'pt-', 'padding-right': 'pr-', 'padding-bottom': 'pb-', 'padding-left': 'pl-',
    'padding-inline': 'px-', 'padding-block': 'py-', 'padding-inline-start': 'ps-', 'padding-inline-end': 'pe-',
    'margin-top': 'mt-', 'margin-right': 'mr-', 'margin-bottom': 'mb-', 'margin-left': 'ml-',
    'margin-inline': 'mx-', 'margin-block': 'my-', 'margin-inline-start': 'ms-', 'margin-inline-end': 'me-',
    'margin-block-start': 'mt-', 'margin-block-end': 'mb-', 'padding-block-start': 'pt-', 'padding-block-end': 'pb-',
    'top': 'top-', 'right': 'right-', 'bottom': 'bottom-', 'left': 'left-', 'inset': 'inset-',
    'inset-inline-start': 'start-', 'inset-inline-end': 'end-',
    'width': 'w-', 'height': 'h-', 'min-width': 'min-w-', 'min-height': 'min-h-', 'max-width': 'max-w-',
    'max-height': 'max-h-', 'inline-size': 'w-', 'block-size': 'h-', 'flex-basis': 'basis-',
}
SIZE_KW = {'100vh': 'screen', '100dvh': 'dvh', 'fit-content': 'fit', 'min-content': 'min', 'max-content': 'max', '100vw': 'screen'}


def one(prop, v):
    v = v.strip().replace('!important', '').strip()
    if (prop, v) in SIMPLE:
        return SIMPLE[(prop, v)]
    vn = var_name(v)
    if prop in SPACE_PROPS:
        pre = SPACE_PROPS[prop]
        if v in SIZE_KW and pre[0] in 'wmh':
            return pre + SIZE_KW[v]
        if v == '50%' and prop in ('top', 'left', 'right', 'bottom'):
            return pre + '1/2'
        return neg_prefix(pre, sp(v))
    if prop in ('padding', 'margin'):
        parts = split_ws(v)
        pre = 'p' if prop == 'padding' else 'm'
        return ' '.join(neg_prefix(f'{pre}{k}-', sp(x)) for k, x in shorthand4(parts).items())
    if prop in ('color', 'background-color', 'border-color', 'fill', 'stroke', 'outline-color', 'caret-color',
                'accent-color', 'text-decoration-color', 'border-top-color', 'border-bottom-color',
                'border-left-color', 'border-right-color', 'border-inline-start-color', 'border-inline-end-color'):
        pre = {'color': 'text-', 'background-color': 'bg-', 'border-color': 'border-', 'fill': 'fill-',
               'stroke': 'stroke-', 'outline-color': 'outline-', 'caret-color': 'caret-', 'accent-color': 'accent-',
               'text-decoration-color': 'decoration-', 'border-top-color': 'border-t-', 'border-bottom-color': 'border-b-',
               'border-left-color': 'border-l-', 'border-right-color': 'border-r-',
               'border-inline-start-color': 'border-s-', 'border-inline-end-color': 'border-e-'}[prop]
        return pre + color(v)
    if prop == 'background' and (vn or v.startswith('#')):
        return 'bg-' + color(v)
    if prop == 'font-size':
        if vn in PX:
            return f'text-{PX[vn]}'
        m = re.fullmatch(r'(\d+(?:\.\d+)?)px', v)
        if m:
            return f'text-{m.group(1)}'
        return 'text-[' + v.replace(' ', '_') + ']'
    if prop == 'line-height':
        if v == '1':
            return 'leading-none'
        return f'leading-[{v}]'
    if prop == 'letter-spacing':
        return f'tracking-[{v}]'
    if prop == 'font-family' and (vn in FONT or 'Inter' in v):
        return 'font-sans'
    if prop == 'font-family' and 'mono' in v:
        return 'font-mono'
    if prop in ('overflow', 'overflow-x', 'overflow-y'):
        return prop + '-' + v if prop != 'overflow' else 'overflow-' + v
    if prop == 'border-radius' or prop.startswith('border-') and prop.endswith('-radius'):
        corner = {'border-radius': '', 'border-top-left-radius': 'tl-', 'border-top-right-radius': 'tr-',
                  'border-bottom-left-radius': 'bl-', 'border-bottom-right-radius': 'br-',
                  'border-start-start-radius': 'ss-', 'border-start-end-radius': 'se-',
                  'border-end-start-radius': 'es-', 'border-end-end-radius': 'ee-'}.get(prop)
        if corner is None:
            return arb(prop, v)
        px = RADIUS.get(vn) if vn else None
        if px is None:
            m = re.fullmatch(r'(\d+)px', v)
            px = int(m.group(1)) if m else None
        if v == '50%':
            px = 999
        if v in ('0', '0px'):
            return f'rounded-{corner}none'
        if px in RADIUS_NAME:
            return f'rounded-{corner}{RADIUS_NAME[px]}'.replace('--', '-')
        if px is not None:
            return f'rounded-{corner}[{px}px]'
        return f'rounded-{corner}[' + v.replace(' ', '_') + ']'
    if prop in ('border-width', 'border-top-width', 'border-bottom-width', 'border-left-width', 'border-right-width',
                'border-inline-start-width', 'border-inline-end-width', 'border-block-start-width', 'border-block-end-width'):
        side = {'border-width': '', 'border-top-width': '-t', 'border-bottom-width': '-b', 'border-left-width': '-l',
                'border-right-width': '-r', 'border-inline-start-width': '-s', 'border-inline-end-width': '-e',
                'border-block-start-width': '-t', 'border-block-end-width': '-b'}[prop]
        m = re.fullmatch(r'(\d+)px', v)
        if v in ('0', '0px'):
            return f'border{side}-0'
        if m:
            n = int(m.group(1))
            return f'border{side}' if n == 1 else f'border{side}-{n}'
        return arb(prop, v)
    if prop in ('border', 'border-top', 'border-bottom', 'border-left', 'border-right', 'border-inline-start',
                'border-inline-end', 'border-block-start', 'border-block-end'):
        side = {'border': '', 'border-top': '-t', 'border-bottom': '-b', 'border-left': '-l', 'border-right': '-r',
                'border-inline-start': '-s', 'border-inline-end': '-e', 'border-block-start': '-t', 'border-block-end': '-b'}[prop]
        if v in ('none', '0'):
            return f'border{side}-0'
        parts = split_ws(v)
        out = []
        for p in parts:
            m = re.fullmatch(r'(\d+)px', p)
            if m:
                n = int(m.group(1))
                out.append(f'border{side}' if n == 1 else f'border{side}-{n}')
            elif p in ('solid', 'dashed', 'dotted'):
                out.append(f'border-{p}')
            else:
                out.append(f'border{side}-' + color(p))
        return ' '.join(out)
    if prop == 'box-shadow':
        if vn in SHADOW:
            return 'shadow-' + SHADOW[vn]
        return 'shadow-[' + v.replace(' ', '_') + ']'
    if prop in ('backdrop-filter', '-webkit-backdrop-filter') and vn in FILTER:
        return 'backdrop-blur-[10px] backdrop-saturate-[1.4]'
    if prop == 'outline':
        if v in ('none', '0'):
            return 'outline-none'
        return arb(prop, v)
    if prop == 'outline-offset':
        m = re.fullmatch(r'(-?)(\d+)px', v)
        return (('-' if m.group(1) else '') + f'outline-offset-{m.group(2)}') if m else arb(prop, v)
    if prop == 'outline-width':
        m = re.fullmatch(r'(\d+)px', v)
        return f'outline-{m.group(1)}' if m else arb(prop, v)
    if prop == 'z-index':
        return f'z-{v}' if re.fullmatch(r'\d+', v) else arb(prop, v)
    if prop == 'opacity':
        try:
            return f'opacity-{int(round(float(v) * 100))}'
        except ValueError:
            return arb(prop, v)
    if prop == 'transition-property':
        if v == 'all':
            return 'transition-all'
        return 'transition-[' + v.replace(' ', '') + ']'
    if prop == 'transition-duration':
        if vn in DURATION:
            return f'duration-{DURATION[vn]}'
        m = re.fullmatch(r'(\d*\.?\d+)(m?s)', v)
        if m:
            ms = float(m.group(1)) * (1 if m.group(2) == 'ms' else 1000)
            return f'duration-{int(ms)}'
        return arb(prop, v)
    if prop == 'transition-timing-function':
        if vn in EASE:
            return 'ease-' + EASE[vn]
        return 'ease-[' + v.replace(' ', '') + ']'
    if prop == 'grid-template-columns':
        return 'grid-cols-[' + v.replace(' ', '_') + ']'
    if prop == 'grid-template-rows':
        return 'grid-rows-[' + v.replace(' ', '_') + ']'
    if prop == 'grid-column':
        return 'col-[' + v.replace(' ', '_') + ']'
    if prop == 'grid-row':
        return 'row-[' + v.replace(' ', '_') + ']'
    if prop == 'aspect-ratio':
        return 'aspect-[' + v.replace(' ', '') + ']'
    if prop == '-webkit-line-clamp':
        return f'line-clamp-{v}'
    if prop == 'stroke-width':
        return f'stroke-[{v}]'
    if prop == 'flex' and re.fullmatch(r'[\d.]+ [\d.]+ .+', v):
        return 'flex-[' + v.replace(' ', '_') + ']'
    if prop == 'transform' and v == 'none':
        return 'transform-none'
    if prop == 'animation-name':
        return arb(prop, KEYFRAMES.get(v, v))
    if vn and vn in COLOR:
        return arb(prop, f'var(--color-{COLOR[vn].replace("/", "-")})')
    if vn and vn in PX:
        return arb(prop, f'{PX[vn]}px')
    return arb(prop, v)


def subst_vars(v):
    def rep(m):
        n = m.group(1)
        if n in COLOR:
            return 'var(--color-' + COLOR[n].replace('/', '-') + ')'
        if n in PX:
            return f'{PX[n]}px'
        if n in RADIUS:
            return f'{RADIUS[n]}px'
        if n in SHADOW:
            return 'var(--shadow-' + SHADOW[n] + ')'
        if n in DURATION:
            return f'{DURATION[n]}ms'
        if n in EASE:
            return 'var(--ease-' + EASE[n] + ')'
        if n in FILTER:
            return FILTER[n]
        return m.group(0)
    return re.sub(r'var\(--([a-z0-9]+)\)', rep, v)


def tw(prop, v):
    out = one(prop, v)
    if out.startswith('[') and 'var(--x' in out:
        out = arb(prop, subst_vars(v))
    elif 'var(--x' in out:
        out = out.replace(v.replace(' ', '_'), subst_vars(v).replace(' ', '_'))
    return out


# ---------------------------------------------------------------- css parse
def parse_css(css):
    rules = []
    n = len(css)

    def find_brace(i):
        depth = 0
        while i < n:
            if css[i] == '{':
                depth += 1
            elif css[i] == '}':
                depth -= 1
                if depth == 0:
                    return i
            i += 1
        return n

    def block(i, at):
        while i < n:
            while i < n and css[i] in ' \n\t':
                i += 1
            if i >= n:
                return n
            if css[i] == '}':
                return i + 1
            j = i
            while j < n and css[j] not in '{;}':
                j += 1
            prelude = css[i:j].strip()
            if j >= n:
                return n
            if css[j] == ';':
                i = j + 1
                continue
            if css[j] == '}':
                i = j
                continue
            if prelude.startswith(('@media', '@container', '@supports')):
                i = block(j + 1, at + [prelude])
            elif prelude.startswith('@'):
                i = find_brace(j) + 1
            else:
                k = css.find('}', j)
                rules.append((tuple(at), prelude, css[j + 1:k]))
                i = k + 1
        return n
    block(0, [])
    return rules


def split_top(s, sep=','):
    parts, depth, cur = [], 0, ''
    for ch in s:
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        if ch == sep and depth == 0:
            parts.append(cur)
            cur = ''
        else:
            cur += ch
    parts.append(cur)
    return [p.strip() for p in parts if p.strip()]


CLASSMAP = {}
for at, sel, body in parse_css(CSS):
    decls = []
    for d in split_top(body, ';'):
        if ':' in d:
            p, v = d.split(':', 1)
            decls.append((p.strip(), v.strip()))
    for s in split_top(sel):
        m = re.match(r'\.(x[a-z0-9]+)', s)
        if not m:
            continue
        cls = m.group(1)
        rest = s[m.end():].replace(':not(#\\#)', '')
        rest = rest.replace('.' + cls, '')
        CLASSMAP.setdefault(cls, []).append((at, rest, decls))


def at_variant(at):
    out = ''
    for a in at:
        a = a.strip()
        m = re.fullmatch(r'@media \(width <= ([\d.]+px)\)', a)
        if m:
            out += f'max-[{m.group(1)}]:'
            continue
        m = re.fullmatch(r'@media \(width >= ([\d.]+px)\) and \(width <= ([\d.]+px)\)', a)
        if m:
            out += f'min-[{m.group(1)}]:max-[{m.group(2)}]:'
            continue
        m = re.fullmatch(r'@media \(width >= ([\d.]+px)\)', a)
        if m:
            out += f'min-[{m.group(1)}]:'
            continue
        m = re.fullmatch(r'@container \(width <= ([\d.]+px)\)', a)
        if m:
            out += f'@max-[{m.group(1)}]:'
            continue
        if 'prefers-reduced-motion' in a:
            out += 'motion-reduce:'
            continue
        if '(hover: hover)' in a:
            continue
        out += '{' + a + '}:'
    return out


PSEUDO = {
    '': '', ':hover': 'hover:', ':focus-visible': 'focus-visible:', ':focus': 'focus:', ':active': 'active:',
    ':disabled': 'disabled:', '::placeholder': 'placeholder:', '::before': 'before:', '::after': 'after:',
    ':first-child': 'first:', ':last-child': 'last:', ':not(:last-child)': 'not-last:', ':focus-within': 'focus-within:',
    ':not(:first-child)': 'not-first:', ':checked': 'checked:', '::-webkit-scrollbar': '[&::-webkit-scrollbar]:',
    ':nth-child(2n)': 'even:', ':empty': 'empty:', '::selection': 'selection:', ':root': '',
}


def pseudo_variant(p):
    if p in PSEUDO:
        return PSEUDO[p]
    return '[&' + p.replace(' ', '_') + ']:'


def cls_to_tw(cls):
    if cls not in CLASSMAP:
        return [f'?{cls}']
    out = []
    for at, rest, decls in CLASSMAP[cls]:
        pre = at_variant(at) + pseudo_variant(rest)
        for p, v in decls:
            if p.startswith('--'):
                out.append(f'[{p}:{subst_vars(v).replace(" ", "_")}]')
                continue
            for c in tw(p, v).split(' '):
                out.append(pre + c)
    return out


def classes(s):
    res = []
    for c in s.split():
        res.extend(cls_to_tw(c))
    seen = []
    for c in res:
        if c not in seen:
            seen.append(c)
    return ' '.join(seen)


# ---------------------------------------------------------------- js helpers
def match_close(s, i):
    """s[i] is an opening bracket; return index of matching close, aware of strings/templates."""
    depth = 0
    j = i
    n = len(s)
    stack = []
    while j < n:
        c = s[j]
        if c in '"\'':
            q = c
            j += 1
            while j < n and s[j] != q:
                if s[j] == '\\':
                    j += 1
                j += 1
        elif c == '`':
            j += 1
            while j < n and s[j] != '`':
                if s[j] == '\\':
                    j += 1
                elif s[j] == '$' and j + 1 < n and s[j + 1] == '{':
                    k = match_close(s, j + 1)
                    j = k
                j += 1
        elif c in '([{':
            stack.append(c)
        elif c in ')]}':
            stack.pop()
            if not stack:
                return j
        j += 1
    return n


def stylex_obj_to_tw(m):
    body = m.group(0)
    vals = re.findall(r':`([^`]*)`', body)
    return '"' + classes(' '.join(vals)) + '"'


SX_OBJ = re.compile(r'\{(?:(?:[kK][A-Za-z0-9$_]{4,7}|"--[\w-]+"):(?:`[^`]*`|null),?)+\$\$css:!0\}')


def decode(code):
    code = re.sub(r'className:`([^`]*)`', lambda m: 'className:"' + classes(m.group(1)) + '"', code)
    code = SX_OBJ.sub(stylex_obj_to_tw, code)
    code = code.replace("return(0,V.", "return (0,V.")
    code = code.replace('(0,V.jsxs)', 'jsxs').replace('(0,V.jsx)', 'jsx').replace('(0,M.', '(React.')
    code = re.sub(r'\(React\.(useState|useEffect|useMemo|useRef|useCallback|useId|useLayoutEffect|Fragment)\)', r'\1', code)
    return code


def pretty(code, width=150):
    out, depth, i, n = [], 0, 0, len(code)
    line = ''
    while i < n:
        c = code[i]
        if c in '"\'`':
            q = c
            j = i + 1
            while j < n and code[j] != q:
                if code[j] == '\\':
                    j += 1
                elif q == '`' and code[j] == '$' and j + 1 < n and code[j + 1] == '{':
                    j = match_close(code, j + 1)
                j += 1
            line += code[i:j + 1]
            i = j + 1
            continue
        if code.startswith('jsx', i) and line.strip() and len(line) > 40:
            out.append(line)
            line = '  ' * depth
        if c in '([{':
            depth += 1
        elif c in ')]}':
            depth = max(0, depth - 1)
        line += c
        if c == ';' or (c == ',' and len(line) > width):
            out.append(line)
            line = '  ' * depth
        i += 1
    out.append(line)
    return '\n'.join(l.rstrip() for l in out if l.strip())


def fn_src(name):
    m = re.search(r'function ' + re.escape(name) + r'\(', JS)
    if not m:
        m = re.search(r'(?:var |let |const |,)' + re.escape(name) + r'=(?:\([^)]*\)|[a-z])=>', JS)
        if not m:
            return None
    i = JS.find('{', JS.find(')', m.end() - 1))
    j = match_close(JS, i)
    return JS[m.start():j + 1]


def var_src(name):
    m = re.search(r'(?:var |let |,)' + re.escape(name) + r'=', JS)
    if not m:
        return None
    i = m.end()
    if JS[i] in '{[(':
        j = match_close(JS, i)
        return JS[m.start():j + 1]
    j = i
    while JS[j] not in ',;':
        j += 1
    return JS[m.start():j]


def styles(name):
    src = var_src(name)
    if not src:
        return None
    body = src[src.find('=') + 1:]
    out = {}
    for m in re.finditer(r'([A-Za-z_$][\w$]*):(\{(?:(?:[kK][A-Za-z0-9$_]{4,7}|"--[\w-]+"):(?:`[^`]*`|null),?)+\$\$css:!0\})', body):
        vals = re.findall(r':`([^`]*)`', m.group(2))
        out[m.group(1)] = classes(' '.join(vals))
    return out


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'fn':
        for nm in sys.argv[2:]:
            src = fn_src(nm)
            print(f'// ===== {nm} ({len(src) if src else 0} chars)')
            print(pretty(decode(src)) if src else 'NOT FOUND')
    elif cmd == 'var':
        for nm in sys.argv[2:]:
            src = var_src(nm)
            print(f'// ===== {nm}')
            print(pretty(decode(src)) if src else 'NOT FOUND')
    elif cmd == 'styles':
        for nm in sys.argv[2:]:
            print(f'// ===== styles {nm}')
            st = styles(nm)
            if st is None:
                print('NOT FOUND')
                continue
            for k, v in st.items():
                print(f'{k}: {v}')
    elif cmd == 'cls':
        print(classes(' '.join(sys.argv[2:])))
    elif cmd == 'raw':
        pos, ln = int(sys.argv[2]), int(sys.argv[3])
        print(pretty(decode(JS[pos:pos + ln])))
    elif cmd == 'find':
        for m in re.finditer(sys.argv[2], JS):
            print(m.start(), JS[max(0, m.start() - 60):m.start() + 100].replace('\n', ' '))
    elif cmd == 'where':
        seen = set()
        for m in re.finditer(sys.argv[2], JS):
            best = None
            for f in re.finditer(r'function ([\w$]+)\(', JS[max(0, m.start() - 60000):m.start()]):
                start = max(0, m.start() - 60000) + f.start()
                i = JS.find('{', JS.find(')', start + len(f.group(0)) - 1))
                if match_close(JS, i) > m.start():
                    best = f.group(1)
            if best not in seen:
                seen.add(best)
                print(m.start(), best)
    elif cmd == 'unknown':
        allc = set(re.findall(r'\bx[a-z0-9]{5,8}\b', JS))
        miss = [c for c in allc if c not in CLASSMAP]
        print(len(allc), 'classes;', len(miss), 'unmapped:', ' '.join(sorted(miss)[:80]))
        arbs = {}
        for c in allc:
            for t in cls_to_tw(c):
                if '[' in t and ':' in t.split('[', 1)[1]:
                    p = t.split('[', 1)[1].split(':', 1)[0]
                    arbs[p] = arbs.get(p, 0) + 1
        print('arbitrary props:', sorted(arbs.items(), key=lambda x: -x[1])[:60])
