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
    # Some sets are shaded all over. Shade is only for the hollows.
    s[..., 0] = np.clip(s[..., 0] / max(np.percentile(s[..., 0], 80), .05), 0, 1)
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
base = np.array([112, 106, 100]) / 255
c = base * (.72 + .55 * scale)[..., None] * (.8 + .3 * dents)[..., None]
c = c * (1 - rusty[..., None] * .5) + np.array([128, 76, 46]) / 255 * rusty[..., None] * .5
save('iron', 'colour', c); save('iron', 'normal', iron_n * .5 + .5)
save('iron', 'surface', np.stack([.72 + .28 * dents, np.clip(.40 + .24 * scale + rusty * .3, 0, 1), .80 - rusty * .6], 2))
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


# ---------------------------------------------------------------- the rug
def rug():
    """Knotted wool, 2.3 by 1.55 m: a dark border with diamonds, a red field, a medallion. Worn where people stand."""
    w, h = 1024, 696
    k = 3
    im = Image.new('RGB', (w * k, h * k), (92, 32, 26)); d = ImageDraw.Draw(im)
    teal, red, cream, gold, dark = (28, 62, 62), (112, 36, 28), (190, 168, 128), (160, 112, 44), (40, 26, 22)
    box = lambda m, c: d.rectangle([m * k, m * k, (w - m) * k, (h - m) * k], fill=c)
    diamond = lambda x, y, a, b, c: d.polygon([((x - a) * k, y * k), (x * k, (y - b) * k), ((x + a) * k, y * k), (x * k, (y + b) * k)], fill=c)
    box(0, dark); box(14, teal); box(104, gold); box(112, dark); box(118, red)
    step = lambda a, b, n: [a + (b - a) * (i + .5) / n for i in range(n)]
    for i, x in enumerate(step(24, w - 24, 17)):
        for y in (59, h - 59):
            diamond(x, y, 25, 34, cream if i % 2 else gold); diamond(x, y, 17, 23, teal); diamond(x, y, 9, 12, red if i % 2 else cream)
    for i, y in enumerate(step(110, h - 110, 8)):
        for x in (59, w - 59):
            diamond(x, y, 34, 25, gold if i % 2 else cream); diamond(x, y, 23, 17, teal); diamond(x, y, 12, 9, cream if i % 2 else red)
    cx, cy = w / 2, h / 2
    for a, b, c in ((330, 200, gold), (318, 192, dark), (306, 184, teal), (214, 130, cream), (204, 123, red), (112, 70, gold), (102, 63, teal), (44, 28, cream)):
        # Stepped edges, the way knots make them.
        pts = []
        n = 11
        for q in range(4):
            for i in range(n):
                t = i / n
                x0, y0 = [(-a, 0), (0, -b), (a, 0), (0, b)][q]; x1, y1 = [(0, -b), (a, 0), (0, b), (-a, 0)][q]
                pts += [((cx + x0 + (x1 - x0) * t) * k, (cy + y0 + (y1 - y0) * t) * k), ((cx + x0 + (x1 - x0) * ((i + 1) / n if q % 2 else t)) * k, (cy + y0 + (y1 - y0) * (t if q % 2 else (i + 1) / n)) * k)]
        d.polygon(pts, fill=c)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for i in range(3):
                diamond(cx + sx * (335 + i * 22), cy + sy * (188 - i * 52), 21, 21, (gold, cream, teal)[i]); diamond(cx + sx * (335 + i * 22), cy + sy * (188 - i * 52), 10, 10, dark)
    c = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255
    n1, n2 = value_noise(1024, 7, 71, 5)[:h], value_noise(1024, 90, 72, 2)[:h]
    y, x = np.mgrid[0:h, 0:w]
    # Knots in rows, and dye that never took quite evenly.
    knots = (.5 + .5 * np.sin(y * math.pi / 2)) * .5 + (.5 + .5 * np.sin(x * math.pi / 2 + (y // 2 % 2) * math.pi / 2)) * .5
    bars = value_noise(1024, 40, 73, 2)[:h, :1].repeat(w, 1)
    c = c * (.72 + .22 * n1 + .22 * n2 + .20 * (bars - .5) + .14 * (knots - .5))[..., None]
    worn = np.clip(np.exp(-((x - cx) / 270) ** 2 - ((y - cy) / 150) ** 2) * 1.2 * n1 + .5 * np.clip(n1 - .62, 0, 1), 0, .62)[..., None]
    g = (c @ LUMA)[..., None]
    c = c * (1 - worn) + (g * .4 + np.array([112, 90, 66]) / 255 * .72) * worn
    edge = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y))
    c = c * (.62 + .38 * np.clip(edge / 46, 0, 1))[..., None]
    height = np.asarray(Image.fromarray(((knots * .6 + n2 * .4) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6)), float) / 255
    save('rug', 'colour', c); save('rug', 'normal', normal_of(height, 1.5) * .5 + .5)
    save('rug', 'surface', np.dstack([.72 + .28 * knots, np.full((h, w), .97), np.zeros((h, w))]))


# ---------------------------------------------------------------- cracks and stains, each laid on the plaster where it is wanted
def stains():
    size = 1024; half = size // 2
    out = np.zeros((size, size, 4)); out[..., :3] = np.array([44, 36, 28]) / 255
    r = np.random.default_rng(31)

    def crack(seed, turns):
        q = np.random.default_rng(seed)
        big = Image.new('L', (half * 2, half * 2), 0); d = ImageDraw.Draw(big)

        def run(x, y, a, length, wide, depth=0):
            while length > 0 and wide > .4:
                s = q.uniform(5, 16)
                a += q.normal(0, .42); a += (turns - a) * .12
                nx, ny = x + math.cos(a) * s, y + math.sin(a) * s
                d.line([x, y, nx, ny], fill=int(min(255, 110 + wide * 40)), width=max(1, round(wide)))
                if depth < 2 and q.random() < .055:
                    run(nx, ny, a + q.choice([-1, 1]) * q.uniform(.5, 1.2), length * q.uniform(.2, .5), wide * .6, depth + 1)
                x, y, length, wide = nx, ny, length - s, wide * .993
        run(half * (1 - .86 * math.cos(turns)), half * (1 - .86 * math.sin(turns)), turns, half * 1.75, 4.2)
        return np.asarray(big.filter(ImageFilter.GaussianBlur(.9)).resize((half, half), Image.LANCZOS), float) / 255
    out[:half, :half, 3] = np.clip(crack(3, 1.25) * 1.3, 0, .92)
    out[:half, half:, 3] = np.clip(crack(12, .35) * 1.3, 0, .92)
    y, x = np.mgrid[0:half, 0:half] / half
    n = value_noise(half, 4, 33, 6); fine = value_noise(half, 26, 34, 4)
    # Damp that rose, dried, and left a rim.
    d_ = np.hypot((x - .5) * 1.0, (y - .52) * 1.15) + (n - .5) * .42
    inside = np.clip((.36 - d_) / .10, 0, 1); rim = np.exp(-((d_ - .335) / .016) ** 2)
    out[half:, :half, 3] = np.clip(inside * (.16 + .16 * fine) + rim * (.20 + .2 * n), 0, .5) * np.clip(1.15 - np.hypot(x - .5, y - .5) * 2.2, 0, 1) ** .5
    out[half:, :half, :3] = np.array([86, 66, 42]) / 255
    # Drips under a sill.
    a = np.zeros((half, half))
    for _ in range(26):
        x0, w_, l_ = r.uniform(.1, .9), r.uniform(.006, .03), r.uniform(.25, .95)
        a = np.maximum(a, np.exp(-((x - x0 - (n - .5) * .03) / w_) ** 2) * np.clip(1 - y / l_, 0, 1) * r.uniform(.12, .42))
    out[half:, half:, 3] = a * (.6 + .6 * fine) * np.clip(np.minimum(x, 1 - x) / .08, 0, 1); out[half:, half:, :3] = np.array([58, 50, 40]) / 255
    save('stain', 'alpha', out)


# ---------------------------------------------------------------- the Ledger
def ledger():
    """The cover of Phase 1, line for line, now tooled into green leather with gold leaf that has worn off in places."""
    W_, H_ = 920, 1200
    k = 2
    gold = Image.new('L', (W_ * k, H_ * k), 0); d = ImageDraw.Draw(gold)
    P_ = lambda *p: [v * k for v in p]
    line = lambda pts, w: (d.line([tuple(P_(*p)) for p in pts], fill=255, width=round(w * k), joint='curve'), [d.ellipse(P_(p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2), fill=255) for p in (pts[0], pts[-1])])
    for inset, w in ((58, 9), (80, 3), (128, 3)):
        line([(inset, inset), (W_ - inset, inset), (W_ - inset, H_ - inset), (inset, H_ - inset), (inset, inset)], w)

    def knot(x, y):
        line([(x, y - 15), (x + 15, y), (x, y + 15), (x - 15, y), (x, y - 15)], 4)
        d.ellipse(P_(x - 4, y - 4, x + 4, y + 4), fill=255)
    for i in range(15):
        for y in (104, H_ - 104):
            knot(152 + i * (W_ - 304) / 14, y)
    for i in range(21):
        for x in (104, W_ - 104):
            knot(x, 152 + i * (H_ - 304) / 20)
    import re as _re
    text = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/i18n/en.ts')).read()
    lines = _re.findall(r"'([^']*)'|\"([^\"]*)\"", _re.search(r'titleLines:\s*\[([^\]]*)\]', text)[1])
    for (a, b), y, size in zip(lines, (292, 432, 584), (104, 176, 176)):
        t_ = a or b; f = ImageFont.truetype(FONT, size * k)
        wide = f.getlength(t_)
        if wide > (W_ - 320) * k:
            f = ImageFont.truetype(FONT, int(size * k * (W_ - 320) * k / wide))
        d.text((W_ * k / 2, y * k), t_, font=f, fill=255, anchor='ms')
    cx, cy = W_ / 2, 830
    ring = lambda q, w: d.ellipse(P_(cx - q - w / 2, cy - q - w / 2, cx + q + w / 2, cy + q + w / 2), outline=255, width=round(w * k))
    ring(150, 6); ring(134, 3)
    for i in range(24):
        a = i / 24 * math.tau; far = 176 if i % 2 else 200
        line([(cx + math.cos(a) * 162, cy + math.sin(a) * 162), (cx + math.cos(a) * far, cy + math.sin(a) * far)], 4 if i % 2 else 7)
    bez = lambda p0, p1, p2, p3: [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e for a, b, c, e in zip(p0, p1, p2, p3)) for t in np.linspace(0, 1, 24)]
    line([(cx - 20, cy - 92), (cx - 20, cy - 30)] + bez((cx - 20, cy - 30), (cx - 92, cy + 6), (cx - 82, cy + 86), (cx - 30, cy + 86)) + [(cx + 30, cy + 86)] + bez((cx + 30, cy + 86), (cx + 82, cy + 86), (cx + 92, cy + 6), (cx + 20, cy - 30)) + [(cx + 20, cy - 92)], 8)
    line([(cx - 32, cy - 94), (cx + 32, cy - 94)], 8)
    line([(cx, cy + 4), (cx + 40, cy + 66), (cx - 40, cy + 66), (cx, cy + 4)], 5)

    w, h = 1024, 1336
    g = np.asarray(gold.resize((w, h), Image.LANCZOS), float) / 255
    y, x = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / w
    n = value_noise(1344, 5, 81, 6)[:h, :w]; fine = value_noise(1344, 60, 82, 4)[:h, :w]; mid = value_noise(1344, 16, 83, 4)[:h, :w]
    src = [np.asarray(Image.open(f'{SRC}/brown_leather/{q}.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS), float) / 255 for q in ('diff', 'nor')]
    grain = np.tile(src[0] @ LUMA, (2, 1))[:h]; grain = grain / grain.mean()
    # Once a rich green. A hundred years of hands and candle smoke have made it dark and brown.
    green, smoke, raw = (np.array(q) / 255 for q in ([37, 62, 19], [48, 38, 17], [128, 92, 52]))
    age = np.clip(.18 + .75 * (n - .35) + .35 * np.clip(1 - edge / .20, 0, 1), 0, .8)[..., None]
    c = (green * (1 - age) + smoke * age) * (1 + (grain[..., None] - 1) * 1.1) * (.70 + .5 * mid)[..., None]
    # The finish is rubbed off where it was held: ragged along the edges, most of all at the corners and by the clasps.
    corner = np.hypot(np.minimum(x, w - x), np.minimum(y, h - y)) / w
    opening = np.clip(1 - (w - x) / w / .05, 0, 1) * np.exp(-((y / h - .5) / .16) ** 2)
    ragged = .55 * mid + .45 * fine
    uneven = np.clip((value_noise(1344, 7, 88, 3)[:h, :w] - .32) * 2.6, 0, 1)
    rub = np.clip((np.clip(1 - edge / .034, 0, 1) * (.22 + .66 * uneven) + np.clip(1 - corner / .15, 0, 1) * .66 + opening * .6 + ragged - .90) * 2.1, 0, 1)
    rub = np.maximum(rub, np.clip(1 - edge / .008, 0, 1) * (.45 + .5 * uneven))                      # the very edge is nearly bare
    rub = np.maximum(rub, np.clip(fine * mid - .44, 0, 1) * 1.8)
    bare = raw * (.62 + .55 * fine)[..., None] * (1 + (grain[..., None] - 1) * .6)
    c = c * (1 - rub[..., None]) + bare * rub[..., None]
    # Dirt has settled beside every bare place. One cup too many stood here.
    halo = np.asarray(Image.fromarray((rub * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14)), float) / 255
    c = c * (1 - .28 * np.clip(halo * 1.6 - rub, 0, 1))[..., None]
    cup = np.hypot(x - w * .73, y - h * .845) / w + (n - .5) * .012
    c = c * (1 - .30 * np.exp(-((cup - .105) / .006) ** 2) * (.4 + .9 * mid) - .10 * (cup < .105))[..., None]
    # Dry leather cracks: a fine net, deepest near the spine.
    net = np.abs(value_noise(1344, 26, 86, 3)[:h, :w] - .5) + .35 * np.abs(value_noise(1344, 70, 87, 2)[:h, :w] - .5)
    crack = np.clip(1 - net / .030, 0, 1) * np.clip(.25 + np.clip(1 - x / w / .22, 0, 1) + np.clip(1 - edge / .10, 0, 1) * .6 - .5 * n, 0, 1)
    c = c * (1 - .55 * crack[..., None])
    scratches = Image.new('L', (w, h), 0); sd = ImageDraw.Draw(scratches); r = np.random.default_rng(8)
    for i in range(260):
        px, py, a, L = r.random() * w, r.random() * h, r.uniform(0, math.tau), r.uniform(10, 150)
        sd.line([px, py, px + math.cos(a) * L, py + math.sin(a) * L], fill=int(r.uniform(30, 130)), width=2 if i % 24 == 0 else 1)
    scratches = np.asarray(scratches.filter(ImageFilter.GaussianBlur(.6)), float) / 255
    c = c + scratches[..., None] * np.array([.12, .10, .07])
    # Gold leaf: full in most places, thin or gone where it was touched most.
    keep = np.clip((.80 - (fine * .55 + mid * .62) + .06) * 6, 0, 1)
    keep = np.maximum(keep, .34) * (1 - .8 * rub) * (1 - .6 * scratches) * (1 - .5 * crack)
    leaf = g * keep
    tone = np.array([188, 138, 62]) / 255 * (.66 + .46 * fine)[..., None]
    c = c * (1 - .38 * g[..., None]) * (1 - leaf[..., None]) + tone * leaf[..., None]
    press = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), float) / 255
    m = normal_of(-press * .95 - scratches * .15 - crack * .5 - rub * .25, 3.0)
    nn = np.tile(src[1], (2, 1, 1))[:h] * 2 - 1
    nn[..., :2] = nn[..., :2] * (1 - .6 * leaf[..., None]) * .9 + m[..., :2]
    nn /= np.linalg.norm(nn, axis=2, keepdims=True)
    save('ledger', 'colour', c); save('ledger', 'normal', nn * .5 + .5)
    save('ledger', 'surface', np.dstack([1 - .35 * np.clip(press * 1.4 - g, 0, 1), np.clip(.62 + .22 * (1 - np.clip(grain, .6, 1.4) + .5) + rub * .15 - leaf * .34, .28, 1), leaf * .92]))


# ---------------------------------------------------------------- the open pages
def pages():
    """Two pages, side by side: brown ink on parchment, a red heading, a plant and a flask drawn by hand."""
    w, h = 768, 1024
    sheet_ = np.zeros((h, w * 2, 3))
    for side in (0, 1):
        ink, red = Image.new('L', (w, h), 0), Image.new('L', (w, h), 0)
        d, e = ImageDraw.Draw(ink), ImageDraw.Draw(red)
        r = np.random.default_rng(20 + side)
        # As much as the page holds. Where the text ends the page stays empty, it never begins again.
        words = (('Willow grows by still water. Take the bark in spring, when it peels in long strips, and dry it above the fire but never in the smoke. Three handfuls and four ladles of water make one pot. Grind it like flour, and stop before it turns to dust, for dust clouds the brew. Let it simmer and do not let it boil, because what is bitter comes out last. When it has the colour of dark honey, take it from the heat. Ash must come from clean oak. Burn the wood until it is white, sift it twice, and keep it in a dry pot with a lid. Crush only the largest lumps. Ash is slow to give, so it wants a strong boil and a patient cook.'),
                 ('Iron is slow to warm and slow to cool. Whoever takes the wood away when it boils has taken it away too late. Copper is quick and honest, and glass hides nothing. Never scrub a black pot bright. The black keeps the rust out. Do not fill the still to the neck, or it will spit. Light a small flame, and wait. One drop at a time is fast enough. What comes first is thin, what comes in the middle is good, and what comes last smells of the bottom. Stop at the red thread. A clean flask is worth more than a clever hand. Wash it with sand and hot water, dry it with linen, and set it upside down. Then let it rest.'))[side].split()
        at_word = 0
        f, big = ImageFont.truetype(FONT, 27), ImageFont.truetype(FONT, 58)
        x0, x1 = (74, w - 96) if side == 0 else (96, w - 74)
        e.text((x0, 66), ('Of Simples', 'Of Vessels')[side], font=big, fill=235)
        y = 162
        gap = (470, 712) if side == 0 else (300, 560)
        while y < h - 96:
            x = x0; right = x1 if not gap[0] - 20 < y < gap[1] else x0 + (x1 - x0) * .46
            while True:
                if at_word == len(words) or x + f.getlength(words[at_word]) > right:
                    break
                t_ = words[at_word]; L = f.getlength(t_)
                at_word += 1
                d.text((x, y + r.uniform(-1.2, 1.2)), t_, font=f, fill=int(r.uniform(150, 225))); x += L + 12
            y += 38
        print(f'page {side}: {at_word} of {len(words)} words')
        ox, oy = x0 + (x1 - x0) * .74, (gap[0] + gap[1]) / 2
        if side == 0:          # a willow twig
            d.line([(ox - 8, oy + 118), (ox - 2, oy + 30), (ox + 10, oy - 60), (ox + 4, oy - 118)], fill=210, width=4)
            for i in range(9):
                yy = oy + 88 - i * 24; s = 1 if i % 2 else -1
                tip = (ox + s * r.uniform(66, 92), yy - r.uniform(26, 46))
                d.line([(ox, yy), tip], fill=190, width=2)
                for q in (-1, 1):
                    mx, my = (ox + tip[0]) / 2, (yy + tip[1]) / 2 + q * 11
                    d.line([(ox, yy), (mx, my), tip], fill=175, width=2)
        else:                  # a flask over a flame
            d.line([(ox - 16, oy - 112), (ox - 16, oy - 30)], fill=210, width=4); d.line([(ox + 16, oy - 112), (ox + 16, oy - 30)], fill=210, width=4)
            d.arc([ox - 62, oy - 44, ox + 62, oy + 80], -75, 255, fill=210, width=4); d.line([(ox - 26, oy - 114), (ox + 26, oy - 114)], fill=210, width=5)
            d.arc([ox - 58, oy + 0, ox + 58, oy + 26], 0, 360, fill=150, width=2)
            for q in range(-2, 3):
                e.line([(ox + q * 13, oy + 118), (ox + q * 17, oy + 104), (ox + q * 9, oy + 90)], fill=200, width=4)
        ink, red = (np.asarray(q.filter(ImageFilter.GaussianBlur(.75)), float)[..., None] / 255 for q in (ink, red))
        n = value_noise(1024, 5, 91 + side, 6)[:h, :w]; fine = value_noise(1024, 40, 95 + side, 4)[:h, :w]
        c = np.array([214, 190, 144]) / 255 * (.80 + .26 * n + .10 * fine)[..., None]
        yy, xx = np.mgrid[0:h, 0:w]
        rim = np.minimum(np.minimum(yy, h - yy), (xx if side == 0 else w - xx)) / 120
        c = c * (.56 + .44 * np.clip(rim + (n - .5) * .9, 0, 1) ** .7)[..., None]
        fox = np.clip((value_noise(1024, 46, 99 + side, 3)[:h, :w] - .775) * 6, 0, .45)[..., None]
        c = c * (1 - fox * np.array([.2, .34, .46]))
        fade = (.72 + .5 * n)[..., None]
        c = c * (1 - ink * .86 * fade) + np.array([58, 36, 22]) / 255 * ink * .5 * fade
        c = c * (1 - red * .85) + np.array([128, 34, 22]) / 255 * red * .8
        sheet_[:, side * w:(side + 1) * w] = c
    save('page', 'colour', sheet_)


rug(); stains(); ledger(); pages()
print('and the rug, the stains, the Ledger')
