"""
Grades the Poly Haven originals for a room at dusk, and draws the few maps that no library has.
usage: python textures.py <folder with originals> <out>
Each set becomes <name>.colour.png, <name>.normal.png and <name>.surface.png (red shade, green roughness, blue metal).
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
# The game's own typeface, unpacked so that Pillow can draw with it. Needs: pip install fonttools brotli
from fontTools.ttLib import TTFont
FONT = f'{OUT}/../uncial.ttf'
_f = TTFont(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../node_modules/@fontsource/uncial-antiqua/files/uncial-antiqua-latin-400-normal.woff2'))
_f.flavor = None
_f.save(FONT)
LUMA = np.array([.2126, .7152, .0722])


def load(name, kind, size, box=None):
    p = next(f'{SRC}/{name}/{kind}.{e}' for e in ('jpg', 'png') if os.path.exists(f'{SRC}/{name}/{kind}.{e}'))
    im = Image.open(p).convert('RGB')
    if box:
        im = im.crop([round(b * im.width) for b in box])
    return np.asarray(im.resize((size, size), Image.LANCZOS), float) / 255


def grade(c, target, saturation=.6, contrast=1.0, keep=.0):
    """Moves the average colour to target (sRGB 0..255) and calms saturation, keeping the detail."""
    g = (c @ LUMA)[..., None]
    c = g + (c - g) * saturation
    mean = c.mean((0, 1))
    t = np.array(target) / 255
    ratio = t / np.maximum(mean, .02)
    c = c * (ratio * (1 - keep) + keep)
    return np.clip(t + (c - t) * contrast, 0, 1)


def save(name, kind, a):
    a = np.clip(a, 0, 1)
    Image.fromarray((a * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.{kind}.png')


def library(name, src, size, target, saturation=.6, contrast=1.0, rough=(1.0, 0.0), box=None, bump=1.0, paint=None):
    c = grade(load(src, 'diff', size, box), target, saturation, contrast)
    n = load(src, 'nor', size, box) * 2 - 1
    n[..., :2] *= bump
    s = load(src, 'arm', size, box)
    s[..., 1] = np.clip(s[..., 1] * rough[0] + rough[1], .05, 1)
    s[..., 2] = 0
    if paint:
        paint(c, n, s)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    save(name, 'colour', c); save(name, 'normal', n * .5 + .5); save(name, 'surface', s)


def value_noise(size, cells, seed, octaves=4):
    """Noise that repeats at the edges, 0..1."""
    r, out, amp, total = np.random.default_rng(seed), np.zeros((size, size)), 1.0, 0.0
    for o in range(octaves):
        n = cells * 2 ** o
        g = r.random((n, n))
        t = np.arange(size) * n / size
        i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f); j = (i + 1) % n
        a = g[np.ix_(i, i)] * (1 - f)[None] + g[np.ix_(i, j)] * f[None]
        b = g[np.ix_(j, i)] * (1 - f)[None] + g[np.ix_(j, j)] * f[None]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None]); total += amp; amp *= .5
    return out / total


def normal_of(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], 2)
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def hammered(size, count, seed):
    """Shallow round dents, close together, the way a smith leaves them."""
    r = np.random.default_rng(seed)
    side = int(math.sqrt(count))
    y, x = np.mgrid[0:size, 0:size] / size
    best = np.full((size, size), 9.0)
    for i in range(side):
        for j in range(side):
            cx, cy, k = (i + .5 + r.uniform(-.38, .38)) / side, (j + .5 + r.uniform(-.38, .38)) / side, r.uniform(.8, 1.25)
            dx, dy = np.abs(x - cx), np.abs(y - cy)
            best = np.minimum(best, (np.minimum(dx, 1 - dx) ** 2 + np.minimum(dy, 1 - dy) ** 2) * side * side * k)
    return np.clip(best, 0, 1)


def table_marks(c, n, s):
    """Knife cuts, rings of wet cups, ink and burns on the table."""
    size = c.shape[0]
    r = np.random.default_rng(4)
    dark, cut = Image.new('L', (size, size), 0), Image.new('L', (size, size), 0)
    d, k = ImageDraw.Draw(dark), ImageDraw.Draw(cut)
    for _ in range(9):
        x, y, q = r.random() * size, r.random() * size, size * r.uniform(.035, .07)
        a = r.uniform(0, 360)
        d.arc([x - q, y - q, x + q, y + q], a, a + r.uniform(150, 350), fill=int(r.uniform(60, 130)), width=max(2, size // 200))
    for _ in range(14):
        x, y, q = r.random() * size, r.random() * size, size * r.uniform(.008, .05)
        d.ellipse([x - q, y - q * .8, x + q, y + q * .8], fill=int(r.uniform(40, 150)))
    for _ in range(130):
        x, y, a, l = r.random() * size, r.random() * size, r.normal(0, .7), size * r.uniform(.02, .16)
        k.line([x, y, x + math.cos(a) * l, y + math.sin(a) * l], fill=int(r.uniform(70, 255)), width=1 if r.random() < .8 else 2)
    dark = np.asarray(dark.filter(ImageFilter.GaussianBlur(size / 340)), float) / 255
    cut = np.asarray(cut.filter(ImageFilter.GaussianBlur(.6)), float) / 255
    c *= (1 - dark * .55)[..., None]
    c += (cut * .085)[..., None] * np.array([1, .86, .66])
    m = normal_of(-cut, 1.6)
    n[..., :2] += m[..., :2]
    wear = value_noise(size, 5, 8)
    s[..., 1] = np.clip(s[..., 1] * (.8 + .4 * wear) + cut * .2 - dark * .12, .2, 1)


def soften_wood(c, n, s):
    wear = value_noise(c.shape[0], 4, 21)
    s[..., 1] = np.clip(s[..., 1] * (.72 + .45 * wear), .25, 1)
    c *= (.86 + .3 * wear)[..., None]


library('stone', 'rock_boulder_dry', 1024, (136, 128, 116), .55, .9, (1.0, 0), bump=1.15)
# Calm, hand-laid plaster. Its few holes would show up again and again, so they are filled from another part of the wall.
def heal(size=1024):
    src = {k: load('grey_plaster_03', k, size) for k in ('diff', 'nor', 'arm')}
    g = src['diff'] @ LUMA
    odd = (np.abs(g - value_blur(g, 40)) > .13) & (value_blur(((np.abs(g - value_blur(g, 40)) > .13) * 1.0), 6) > .12)
    wide = np.asarray(Image.fromarray((np.tile(odd, (3, 3)) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(51)), float)[size:2 * size, size:2 * size] / 255
    left = wide > .5
    for dy, dx in ((330, 190), (610, 480), (120, 700), (760, 300), (460, 860), (240, 400), (880, 620)):
        good = left & ~np.roll(wide > .5, (dy, dx), (0, 1))
        k_ = np.clip(value_blur(good * 1.0, 9) * 1.5, 0, 1)[..., None] * (left[..., None] | (value_blur(left * 1.0, 9) > .02)[..., None])
        for k in src:
            src[k] = src[k] * (1 - k_) + np.roll(src[k], (dy, dx), (0, 1)) * k_
        left = left & ~good
    return src


def value_blur(a, r):
    big = np.tile(a, (3, 3)); n = a.shape[0]
    return np.asarray(Image.fromarray((np.clip(big, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), float)[n:2 * n, n:2 * n] / 255


wall_ = heal()
c = grade(wall_['diff'], (188, 179, 162), .42, .62)
# Wide clouds of tone would repeat over a long wall. The room lays its own over it.
low = np.dstack([value_blur(c[..., k], 90) for k in range(3)])
c = np.clip(c - (low - low.mean((0, 1))) * .75, 0, 1)
n = wall_['nor'] * 2 - 1; n[..., :2] *= 1.15; n /= np.linalg.norm(n, axis=2, keepdims=True)
save('plaster', 'colour', c); save('plaster', 'normal', n * .5 + .5)
save('plaster', 'surface', np.dstack([wall_['arm'][..., 0], np.clip(wall_['arm'][..., 1] * .35 + .62, 0, 1), np.zeros((1024, 1024))]))
library('floor', 'dark_wooden_planks', 1024, (112, 88, 66), 1.0, 1.25, (.92, 0), paint=soften_wood)
library('timber', 'rough_wood', 1024, (84, 64, 48), .55, .95, (1, 0))
library('table', 'wood_table_worn', 1024, (118, 84, 56), .8, 1.05, (.85, .05), paint=table_marks)
library('bark', 'bark_willow', 512, (78, 62, 50), .7, 1.2, (1, .05), box=(0, 0, .5, .5))
library('leather', 'fabric_leather_01', 512, (112, 78, 54), .6, 1.15, (.35, .62), box=(.3, .1, .9, .7), bump=1.3)


def apron():
    """One picture for one apron: a worn bib and skirt, a pocket, hems with stitches, stains of the trade."""
    size = 1024
    a = load('fabric_leather_01', 'diff', size, (.26, .02, .98, .74))
    c = grade(a, (94, 69, 50), .5, 1.25)
    n = load('fabric_leather_01', 'nor', size, (.26, .02, .98, .74)) * 2 - 1
    n[..., :2] *= 1.5
    rough = load('fabric_leather_01', 'arm', size, (.26, .02, .98, .74))[..., 1]
    r = np.random.default_rng(12)
    y, x = np.mgrid[0:size, 0:size] / size
    sx, ty = (x - .02) / .96, (1 - y - .02) / .80                 # the same s and t as in character.py
    inside = (sx > 0) & (sx < 1) & (ty > 0) & (ty < 1)
    cloud, fine = value_noise(size, 5, 61, 5), value_noise(size, 24, 62, 4)
    # Hands wipe at the hips, knees and belly rub the grain away: paler, drier, rougher there.
    rub = np.exp(-((sx - .27) / .13) ** 2 - ((ty - .40) / .16) ** 2) + np.exp(-((sx - .72) / .13) ** 2 - ((ty - .38) / .16) ** 2) + .8 * np.exp(-((sx - .5) / .22) ** 2 - ((ty - .66) / .09) ** 2)
    rub = np.clip(rub * (.35 + 1.1 * cloud) * (.7 + .6 * fine), 0, 1)
    c = c * (1 + rub[..., None] * np.array([.34, .33, .32]))
    # Splashes and drips, dark and soft.
    ink = Image.new('L', (size, size), 0); d = ImageDraw.Draw(ink)
    at = lambda s_, t_: (int((.02 + s_ * .96) * size), int((1 - .02 - t_ * .80) * size))
    for _ in range(26):
        px, py = at(r.uniform(.08, .92), r.uniform(.04, .72)); q = r.uniform(4, 34) ** 1.05
        d.ellipse([px - q, py - q * r.uniform(.6, 1.1), px + q, py + q * r.uniform(.6, 1.2)], fill=int(r.uniform(40, 140)))
        if r.random() < .4:
            d.line([px, py, px + r.uniform(-4, 4), py + r.uniform(30, 120)], fill=int(r.uniform(50, 110)), width=int(r.uniform(3, 9)))
    stain = np.asarray(ink.filter(ImageFilter.GaussianBlur(7)), float) / 255 * (.6 + .8 * cloud)
    c = c * (1 - np.clip(stain, 0, 1)[..., None] * np.array([.52, .56, .6]))
    c = c * (1 - .28 * np.clip(1 - ty / .16, 0, 1) * inside)[..., None]
    # Hems, a pocket and the scratches of years.
    dark, light, bump = (Image.new('L', (size, size), 0) for _ in range(3))
    d, l, b = (ImageDraw.Draw(q) for q in (dark, light, bump))

    def seam(points, gap=11):
        pts = [np.array(at(*q), float) for q in points]
        for p0, p1 in zip(pts, pts[1:]):
            d.line([*p0, *p1], fill=150, width=5)
            L = np.linalg.norm(p1 - p0); w = (p1 - p0) / max(L, 1)
            for k in np.arange(0, L, gap):
                q0, q1 = p0 + w * k, p0 + w * min(L, k + gap * .62)
                l.line([*q0, *q1], fill=230, width=3); b.line([*q0, *q1], fill=255, width=4)
    e = .030
    for inset in (e, e + .014):
        seam([(inset, .985 - inset * 1.1), (inset, inset * 1.2), (1 - inset, inset * 1.2), (1 - inset, .985 - inset * 1.1), (inset, .985 - inset * 1.1)])
    pocket = [(.30, .565), (.30, .405), (.33, .375), (.67, .375), (.70, .405), (.70, .565)]
    seam(pocket); seam([(.312, .565), (.312, .409), (.336, .387), (.664, .387), (.688, .409), (.688, .565)])
    lip = [at(.295, .572), at(.705, .572), at(.705, .552), at(.295, .552)]
    d.line([at(.295, .575), at(.705, .575)], fill=255, width=9)
    seam([(.30, .548), (.70, .548)])
    for _ in range(70):
        px, py = at(r.random(), r.random()); a_ = r.normal(1.2, .8); L = r.uniform(8, 90)
        l.line([px, py, px + math.cos(a_) * L, py + math.sin(a_) * L], fill=int(r.uniform(25, 85)), width=1 if r.random() < .7 else 2)
    dark, light, bump = (np.asarray(q.filter(ImageFilter.GaussianBlur(k)), float) / 255 for q, k in ((dark, 2.2), (light, .7), (bump, 1.0)))
    c = c * (1 - dark[..., None] * .5)
    c = c + light[..., None] * (np.array([176, 146, 104]) / 255 - c) * .62
    m = normal_of(bump * 1.1 - dark * .9, 2.2)
    n[..., :2] += m[..., :2]
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    # The top strip belongs to the straps and rivets.
    save('apron', 'colour', c); save('apron', 'normal', n * .5 + .5)
    save('apron', 'surface', np.dstack([1 - dark * .55, np.clip(.80 + .16 * rough + .06 * rub - .12 * stain, .6, 1), np.zeros((size, size))]))
library('linen', 'rough_linen', 512, (186, 172, 146), .25, 1.3, (1, 0), box=(0, 0, .5, .5))
library('sackcloth', 'hessian_230', 512, (150, 126, 92), .8, 1.1, (1, 0), box=(0, 0, .5, .5))
library('wool', 'poly_wool_herringbone', 512, (150, 150, 150), .1, 1.5, (1, 0), box=(0, 0, .5, .5))
library('cloak', 'caban', 512, (40, 60, 58), .35, 1.25, (.4, .58), box=(0, 0, .5, .5), bump=1.2)
library('ash', 'burned_ground_01', 512, (92, 88, 84), .3, .9, (1, 0))
library('clay', 'grey_plaster_02', 512, (170, 164, 156), .35, .75, (.62, .02), bump=.5)

apron()

# Iron and copper share the dents. Only the colour and the shine differ.
S = 512
dents = hammered(S, 180, 3)
grit = value_noise(S, 48, 5)
patches = value_noise(S, 4, 6, 5)
soft = np.asarray(Image.fromarray((np.tile(dents, (3, 3)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3.2)), float)[S:2 * S, S:2 * S] / 255
height = soft * .55 + grit * .1
iron_n = normal_of(height, 4.2)
rusty = np.clip((patches - .56) * 5, 0, 1)
scale = value_noise(S, 16, 16, 4)
base = np.array([64, 62, 60]) / 255
c = base * (.72 + .55 * scale)[..., None] * (.8 + .3 * dents)[..., None]
c = c * (1 - rusty[..., None] * .5) + np.array([98, 62, 40]) / 255 * rusty[..., None] * .5
save('iron', 'colour', c); save('iron', 'normal', iron_n * .5 + .5)
save('iron', 'surface', np.stack([.72 + .28 * dents, np.clip(.42 + .28 * scale + rusty * .3, 0, 1), .92 - rusty * .6], 2))
copper_n = normal_of(soft * .5 + grit * .03, 5)
tarnish = np.clip((patches - .42) * 2.6, 0, 1) * (.6 + .4 * scale)
green = np.clip((value_noise(S, 7, 31, 5) - .66) * 9, 0, 1)
c = np.array([214, 134, 92]) / 255 * (.9 + .14 * scale)[..., None]
c = c * (1 - tarnish[..., None] * .62) + np.array([92, 50, 34]) / 255 * tarnish[..., None] * .62
c = c * (1 - green[..., None] * .5) + np.array([88, 128, 108]) / 255 * green[..., None] * .5
save('copper', 'colour', c); save('copper', 'normal', copper_n * .5 + .5)
save('copper', 'surface', np.stack([.8 + .2 * dents, np.clip(.2 + .2 * scale + tarnish * .28 + green * .35, 0, 1), 1 - green * .8], 2))

# Sawn ends of logs: rings, cracks and a dark edge.
y, x = np.mgrid[0:256, 0:256] / 255 * 2 - 1
w = value_noise(256, 5, 9)
rad = np.hypot(x * 1.04, y) + (w - .5) * .16
ang = np.arctan2(y, x)
rings = .5 + .5 * np.sin(rad * 78 + (w - .5) * 5)
cracks = np.zeros_like(rad)
for a, reach, k in ((.4, .9, .016), (2.3, .7, .012), (-1.9, .8, .014), (3.0, .45, .01)):
    d = np.abs(np.sin(ang - a + (w - .5) * .35)) * rad
    cracks = np.maximum(cracks, np.clip(1 - d / k, 0, 1) * (np.cos(ang - a) > 0) * (rad < reach))
c = np.array([176, 136, 92]) / 255 * (.78 + .22 * rings)[..., None] * (1.05 - .3 * rad)[..., None]
c *= (1 - cracks * .8)[..., None]
c[rad > .93] *= .4
save('sawn', 'colour', c)

# One sheet for paper things: aged paper, a written page, and labels for jars.
P = 1024
grain = value_noise(P, 32, 12, 5); stain = value_noise(P, 5, 13, 5)
c = np.array([206, 184, 142]) / 255 * (.86 + .2 * grain)[..., None] * (.74 + .42 * stain)[..., None]
ink = Image.new('L', (P, P), 0)
d = ImageDraw.Draw(ink)
font = lambda px: ImageFont.truetype(FONT, px)
r = np.random.default_rng(2)
words = 'of willow bark take three handfuls and grind it fine let it simmer gently never boil the water strain through linen and keep it from the light when the moon is young gather ash of oak and store it dry'.split()


def write(box, px, lines):
    x0, y0, x1, y1 = box
    for i in range(lines):
        x = x0
        while x < x1 - px * 2:
            word = words[r.integers(len(words))]
            f = font(px)
            if x + f.getlength(word) > x1:
                break
            d.text((x, y0 + i * (y1 - y0) / lines + r.uniform(-1, 1)), word, font=f, fill=int(r.uniform(150, 215)))
            x += f.getlength(word) + px * .5


write((40, 40, 480, 480), 21, 13)
LABELS = ['Salvia', 'Cinis', 'Thymus', 'Acetum', 'Salix', 'Sal', 'Ruta', 'Mel']
for i, name in enumerate(LABELS):
    x0, y0 = 512 + (i % 2) * 256, (i // 2) * 256
    d.rectangle([x0 + 20, y0 + 40, x0 + 236, y0 + 216], outline=190, width=4)
    d.rectangle([x0 + 30, y0 + 50, x0 + 226, y0 + 206], outline=120, width=2)
    f = font(46)
    d.text((x0 + 128 - f.getlength(name) / 2, y0 + 92), name, font=f, fill=225)
write((40, 560, 480, 980), 26, 9)
ink = np.asarray(ink.filter(ImageFilter.GaussianBlur(.7)), float) / 255
c = c * (1 - ink[..., None] * .86) + np.array([52, 34, 22]) / 255 * ink[..., None] * .5
save('paper', 'colour', c)

# A cobweb for a corner: alpha in the picture.
W = 512
web = Image.new('L', (W * 2, W * 2), 0)
d = ImageDraw.Draw(web)
r = np.random.default_rng(7)
spokes = [(.03 + i * .163 + r.uniform(-.03, .03)) for i in range(10)]
ends = [(math.cos(a) * W * 2 * r.uniform(.72, .98), math.sin(a) * W * 2 * r.uniform(.72, .98)) for a in spokes]
for e in ends:
    d.line([0, 0, *e], fill=120, width=2)
for k in range(5, 40):
    t = (k / 40) ** 1.12
    for a, b in zip(ends, ends[1:]):
        if r.random() < .1:
            continue
        p, q = np.array(a) * t, np.array(b) * t
        m = (p + q) / 2 * (1 - .07 * r.uniform(.5, 1.4))
        pts = [tuple((1 - u) ** 2 * p + 2 * u * (1 - u) * m + u * u * q) for u in np.linspace(0, 1, 7)]
        d.line(pts, fill=int(r.uniform(35, 105)), width=1 if r.random() < .6 else 2)
web = np.asarray(web.filter(ImageFilter.GaussianBlur(.8)).resize((W, W), Image.LANCZOS), float) / 255
save('web', 'alpha', np.dstack([np.full((W, W, 3), .82), np.clip(web * 1.5, 0, 1)]))

# Dusk behind the small window: deep blue above, a last pale band, roofs and trees.
H = 512
t = np.linspace(0, 1, H)[:, None, None]
stops = [(0, (30, 52, 96)), (.4, (62, 98, 150)), (.66, (132, 160, 190)), (.8, (196, 180, 168)), (1, (150, 130, 130))]
sky = np.zeros((H, H, 3))
for (a, ca), (b, cb) in zip(stops, stops[1:]):
    k = np.clip((t - a) / (b - a), 0, 1)
    m = (t >= a) & (t <= b)
    sky = np.where(m, np.array(ca) * (1 - k) + np.array(cb) * k, sky)
clouds = np.clip((value_noise(H, 3, 40, 5) - .5) * 3, 0, 1)[..., None] * np.clip(1 - np.abs(t - .55) * 3, 0, 1)
sky = sky * (1 - clouds * .3) + np.array([92, 112, 146]) * clouds * .3
im = Image.fromarray(sky.astype(np.uint8)); d = ImageDraw.Draw(im)
ridge = value_noise(H, 4, 44, 5)[0]
d.polygon([(0, H)] + [(i, H * (.8 + .1 * (ridge[i] - .5) * 2)) for i in range(H)] + [(H, H)], fill=(58, 70, 92))
for x, w, h in ((60, 90, 70), (170, 70, 52), (300, 110, 84), (430, 80, 56)):
    y = H * .93
    d.polygon([(x, H), (x, y - h * .35), (x + w / 2, y - h), (x + w, y - h * .35), (x + w, H)], fill=(34, 40, 54))
    d.rectangle([x + w * .4, y - h * .2, x + w * .52, y - h * .02], fill=(236, 168, 84))
save('dusk', 'colour', np.asarray(im.filter(ImageFilter.GaussianBlur(5)), float) / 255)
print(sorted(os.listdir(OUT)))
