"""Migra colores fijos de CSS a tokens del modo oscuro sin cambiar el modo claro.

Cada color neutro o de estado se reemplaza por var(--ui-<token>, <color original>). Los tokens
solo se definen en html.dark-theme, así que en claro se usa el color original tal cual.

Uso (desde frontend/): python scripts/tokenizar-colores.py src [--write] [--report]
Sin --write solo muestra qué cambiaría. Es idempotente: no toca valores que ya usan var(--ui-*).
"""
import colorsys
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(sys.argv[1])
WRITE = '--write' in sys.argv
REPORT = '--report' in sys.argv

COLOR_RE = re.compile(r'#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*[\d.]+%?\s*)?\)|\bwhite\b')
DECL_RE = re.compile(r'(?P<prop>(?<![\w-])(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|fill|stroke|caret-color|text-decoration-color|column-rule-color))\s*:\s*(?P<val>[^;{}]+)')


def parse(c):
    c = c.strip().lower()
    if c == 'white':
        return 255, 255, 255, 1.0
    if c.startswith('#'):
        h = c[1:]
        if len(h) in (3, 4):
            h = ''.join(x * 2 for x in h)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a
    nums = [float(x.strip().rstrip('%')) for x in c[c.index('(') + 1:-1].split(',')]
    a = nums[3] if len(nums) == 4 else 1.0
    return int(nums[0]), int(nums[1]), int(nums[2]), a


def lum(r, g, b):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def family(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    deg = h * 360
    if 190 <= deg <= 250:
        return 'accent'
    if 85 <= deg < 175:
        return 'success'
    if deg >= 330 or deg < 15:
        return 'danger'
    if 15 <= deg < 55:
        return 'warning'
    return None


# Casos que la regla general clasifica mal
OVERRIDES = {('bg', '#dfe6ef'): 'surface-strong'}


def classify(kind, color):
    if (kind, color.lower()) in OVERRIDES:
        return OVERRIDES[(kind, color.lower())]
    r, g, b, a = parse(color)
    chroma = max(r, g, b) - min(r, g, b)
    L = lum(r, g, b)
    navy_or_black = chroma < 70 and L < 0.06  # rgba(0,0,0,x) o rgba(15,23,42,x)

    if kind == 'text':
        if a < 1:
            return None
        if L < 0.035:
            return 'text-strong'
        fam = family(r, g, b)
        # azules de marca muy saturados; los grises azulados (navy) siguen como neutros
        if fam == 'accent' and chroma > 120 and L < 0.4:
            return 'accent-text'
        if fam in ('success', 'danger', 'warning') and chroma > 55 and L < 0.4:
            return f'{fam}-text'
        if chroma > 55 and (fam != 'accent' or colorsys.rgb_to_hls(r / 255, g / 255, b / 255)[2] > 0.6):
            return None  # colores vivos claros (cian del hero, lilas): se quedan
        if L < 0.10:
            return 'text-body'
        if L < 0.30:
            return 'text-muted'
        if L < 0.55:
            return 'text-subtle'
        return None  # texto claro: ya vive sobre fondos oscuros o de color

    if kind == 'bg':
        if a < 1:
            if navy_or_black and a <= 0.08:
                return 'hover'
            if r > 240 and g > 240 and b > 240 and a >= 0.7:
                return 'surface-glass'
            return None
        fam = family(r, g, b)
        if L >= 0.78 and ((fam in ('success', 'danger', 'warning') and chroma >= 8) or (fam == 'accent' and chroma >= 15)):
            return f'tint-{fam}'
        if L >= 0.97 and chroma <= 6:
            return 'surface'
        if chroma <= 12 and L >= 0.92:
            return 'surface-muted'
        if chroma <= 14 and L >= 0.84:
            return 'surface-sunken'
        if chroma <= 18 and L >= 0.72:
            return 'surface-strong'
        return None

    if kind == 'border':
        if a < 1:
            if navy_or_black and a <= 0.2:
                return 'border'
            return None
        if L >= 0.97 and chroma <= 6:
            return 'surface'  # aro blanco que imita el fondo de la tarjeta
        if chroma <= 24:
            if L >= 0.88:
                return 'border-soft'
            if L >= 0.70:
                return 'border'
            if L >= 0.52:
                return 'border-strong'
            return None
        if L >= 0.55 and family(r, g, b) == 'accent':
            return 'border-accent'
        return None
    return None


def kind_of(prop):
    if prop in ('color', 'fill', 'stroke', 'caret-color', 'text-decoration-color'):
        return 'text'
    if prop.startswith('background'):
        return 'bg'
    return 'border'


stats = Counter()
samples = {}


def transform_value(prop, val):
    if 'var(--ui-' in val:
        return val
    k = kind_of(prop)
    out, i = [], 0
    # no tocar url(...)
    protected = [(m.start(), m.end()) for m in re.finditer(r'url\([^)]*\)', val)]
    for m in COLOR_RE.finditer(val):
        if any(s <= m.start() < e for s, e in protected):
            continue
        if m.group(0).lower() == 'white' and k == 'text':
            continue
        tok = classify(k, m.group(0))
        if not tok:
            continue
        out.append(val[i:m.start()])
        out.append(f'var(--ui-{tok}, {m.group(0)})')
        i = m.end()
        stats[f'{k}:{tok}'] += 1
        samples.setdefault(f'{k}:{tok}', Counter())[m.group(0).lower()] += 1
    out.append(val[i:])
    return ''.join(out)


def strip_comments_positions(css):
    return [(m.start(), m.end()) for m in re.finditer(r'/\*.*?\*/', css, re.S)]


def transform(css):
    comments = strip_comments_positions(css)

    def repl(m):
        if any(s <= m.start() < e for s, e in comments):
            return m.group(0)
        prop = m.group('prop').lower()
        return f"{m.group('prop')}{m.group(0)[len(m.group('prop')):m.start('val') - m.start()]}{transform_value(prop, m.group('val'))}"

    return DECL_RE.sub(repl, css)


changed = 0
for path in sorted(ROOT.rglob('*.css')):
    css = path.read_bytes().decode('utf-8')
    new = transform(css)
    if new != css:
        changed += 1
        if WRITE:
            path.write_bytes(new.encode('utf-8'))

print(f'archivos con cambios: {changed}  reemplazos: {sum(stats.values())}')
for k, v in sorted(stats.items(), key=lambda x: -x[1]):
    top = ', '.join(f'{c}×{n}' for c, n in samples[k].most_common(8)) if REPORT else ''
    print(f'  {k:28} {v:5}  {top}')
