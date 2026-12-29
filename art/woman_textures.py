"""
Paints the skin of Elsa, Marta and Rowan, and long hair for all of them.
usage: python woman_textures.py <MakeHuman packs> <out> [<elsa, marta or rowan> <folder with skin.png, masks.png, marks.png, ao.png>]   Without a name: the hair.
"""
import glob, sys
import numpy as np
from PIL import Image, ImageFilter
MH, OUT, *who = sys.argv[1:]
one = lambda p: sorted(glob.glob(f'{MH}/{p}'))[0]
LUMA = np.array([.2126, .7152, .0722])
S = 2048


def load(path, size=S, mode='RGB'):
    return np.asarray(Image.open(path).convert(mode).resize((size, size), Image.LANCZOS), float) / 255


def blur(a, s):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)), float) / 255


def save(name, a, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    (im.resize((size, size), Image.LANCZOS) if size else im).save(f'{OUT}/{name}.png')


if who:
    NAME, FROM = who
    r = np.random.default_rng({'elsa': 11, 'marta': 12, 'rowan': 13}[NAME])
    cloud = lambda cells, s=9: np.asarray(Image.fromarray((r.random((cells, cells)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC).filter(ImageFilter.GaussianBlur(s)), float) / 255
    skin = load(f'{FROM}/skin.png')
    m, k, ao = load(f'{FROM}/masks.png'), load(f'{FROM}/marks.png'), load(f'{FROM}/ao.png')[..., 0]
    scalp, brow, lip = m[..., 0], m[..., 1], m[..., 2]
    flush, freckle, grime = k[..., 0], k[..., 1], k[..., 2]
    g = (skin @ LUMA)[..., None]
    fine, broad = g[..., 0] - blur(g[..., 0], 5), g[..., 0] - blur(g[..., 0], 22)
    lines = np.clip(-fine, 0, .2) + np.clip(-broad, 0, .3) * .6
    pores = blur(r.random((S, S)), 1.0) - .5
    blotch = cloud(46)
    tone, deep, rosy = {'elsa': ([.94, .82, .735], .9, .65), 'marta': ([.99, .87, .79], .95, .80), 'rowan': ([.93, .83, .755], .75, .60)}[NAME]
    c = (g + (skin - g) * (1.05 if NAME == 'elsa' else .88)) * tone
    c *= (1 - lines * deep)[..., None] * (1 + pores * .38)[..., None]
    # Life in the skin. On Elsa's, which is thin and fair, more than a breath of it looks like patches of paint.
    if NAME != 'marta':
        blotch = .5 + (blur(blotch, 34) - .5) * .5
    c *= 1 + (blotch - .5)[..., None] * [.07, -.08, -.10]
    c *= 1 + rosy * flush[..., None] * [.07, -.22, -.20]
    c = c * (1 - lip[..., None]) + c * ([.93, .74, .71] if NAME == 'rowan' else [.98, .66, .63]) * lip[..., None]
    if NAME == 'elsa':
        # Freckles: many small ones, a few larger, none quite round, and they run together where the sun is strongest.
        dots = np.zeros((S, S)); n = 15000
        x, y, r0 = r.integers(4, S - 4, n), r.integers(4, S - 4, n), r.gamma(2.6, .62, n) + .6
        dens = blur(freckle, 3)[y, x]
        keep = r.random(n) < np.clip(dens * 1.05, 0, 1) ** 1.2
        yy, xx = np.mgrid[-7:8, -7:8]
        for a, b, q, d in zip(x[keep], y[keep], r0[keep], dens[keep]):
            if 7 < a < S - 8 and 7 < b < S - 8:
                e = r.uniform(.7, 1.3); t = r.uniform(0, 3.1)
                u, v = xx * np.cos(t) + yy * np.sin(t), -xx * np.sin(t) + yy * np.cos(t)
                spot = np.clip(q + .8 - np.hypot(u * e, v / e), 0, 1) * r.uniform(.35, 1.0) * (.45 + .55 * d)
                p = dots[b - 7:b + 8, a - 7:a + 8]; dots[b - 7:b + 8, a - 7:a + 8] = np.maximum(p, spot)
        dots = blur(dots, .7)
        c = c * (1 - (dots * .55)[..., None] * [.42, .62, .78])
    root = scalp * (.8 if NAME == 'rowan' else .45)
    hair = np.array({'elsa': [.42, .24, .15], 'marta': [.55, .50, .46], 'rowan': [.085, .055, .042]}[NAME])
    c = c * (1 - root[..., None]) + c * hair * 1.35 * root[..., None]
    c = c * (1 - (brow * .30)[..., None]) + c * hair * 1.3 * (brow * .30)[..., None]
    earth = np.clip(grime * (.35 + 1.1 * cloud(80, 4)) - .18, 0, 1)
    stain = np.array([.20, .27, .40] if NAME == 'rowan' else [.27, .185, .12])               # woad does not wash off
    c = c * (1 - (earth * .55)[..., None]) + stain * (earth * .55)[..., None]
    save(f'{NAME}skin.colour', c)
    h = blur(np.clip(.5 + fine * 1.3 * deep ** .5 + broad * .7 + pores * .055, 0, 1), .8)
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 3.6, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 3.6
    n = np.stack([-dx, dy, np.ones_like(h)], 2)
    save(f'{NAME}skin.normal', n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5)
    rough = .62 - flush * (.10 if NAME == 'marta' else .05) + earth * .2 + pores * .26 - lip * .16
    save(f'{NAME}skin.surface', np.dstack([.25 + .75 * ao, np.clip(rough, .3, .95), np.zeros_like(ao)]), S // 2)
    save(f'{NAME}eye.colour', load(one(f"makehuman_system_assets/eyes/materials/{ {'elsa': 'green', 'marta': 'brown', 'rowan': 'brown'}[NAME]}_eye.png"), 512, 'RGBA')[..., :3] * [.92, .88, .82])
    sys.exit()

# Long hair. Above, six broad locks, dense for most of their length. Below on the left ten cells of a few single hairs. Lashes lie below on the right.
r = np.random.default_rng(6)
W = 1024
sheet = np.zeros((W, W, 4)); sheet[..., :3] = .8


def lock(wide, tall, count, thick, spread, reach, wave=.05):
    k = 4; w, h = wide * k, tall * k
    layer, tone = np.zeros((h, w)), np.full((h, w), .8)
    t = (np.arange(h) + .5) / h; xs = np.arange(w) + .5
    bend = r.normal(0, wave)
    for _ in range(count):
        at, end = .5 + (r.random() - .5) * spread, r.uniform(*reach)
        line = (at + (at - .5) * -.22 * t ** 2.2 + bend * np.sin(t * 2.4) + r.normal(0, .02) * t + r.normal(0, .008) * np.sin(t * r.uniform(5, 11) + r.uniform(0, 6))) * w
        half = r.uniform(*thick) * k * np.sqrt(np.clip((end - t) / end, 0, 1)) ** .7 * np.clip(t / .02, .5, 1)
        d = np.abs(xs[None] - line[:, None])
        a = np.clip(half[:, None] - d + .5, 0, 1)
        shade_ = r.uniform(.74, 1.0) * (1 - .10 * np.clip(d / np.maximum(half[:, None], 1), 0, 1))
        tone = np.where(a > .5, shade_, tone); layer = np.maximum(layer, a)
    small = lambda q: q.reshape(tall, k, wide, k).mean((1, 3))
    return small(layer), small(tone * layer) / np.maximum(small(layer), 1e-3)


def put(x, y, wide, tall, drawn):
    a, tone = drawn
    sheet[y:y + tall, x:x + wide, 3] = a
    sheet[y:y + tall, x:x + wide, :3] = np.where(a > .02, tone, .8)[..., None] * [1, .99, .97]


for cell in range(6):
    x0, x1 = round(cell * W / 6), round((cell + 1) * W / 6)
    put(x0 + 4, 0, x1 - x0 - 8, W // 2 - 6, lock(x1 - x0 - 8, W // 2 - 6, 120, (.7, 1.4), .92, (.62, 1.0)))
for cell in range(10):
    x0, x1 = round(cell * W / 20), round((cell + 1) * W / 20)
    put(x0 + 3, W // 2 + 4, x1 - x0 - 6, W // 2 - 8, lock(x1 - x0 - 6, W // 2 - 8, 4, (.9, 1.5), .5, (.6, 1.0), .12))
# The plait takes its strands from a patch without holes, over the first single hairs' place at their left edge.
lash = load(one('makehuman_system_assets/eyelashes/eyelashes02/eyelashes02.png'), W // 2, 'RGBA')
sheet[W // 2:, W // 2:] = np.dstack([np.broadcast_to([.11, .08, .065], (W // 2, W // 2, 3)), lash[..., 3]])
save('womanhair.colour', sheet)

# Linen that has lain on the meadow for a summer. It shares its relief with the other one.
c = np.asarray(Image.open(f'{OUT}/linen.colour.png').convert('RGB'), float) / 255
g = (c @ LUMA)[..., None]; g = g / g.mean()
save('bleached.colour', np.clip(np.array([.905, .885, .845]) * (1 + (g - 1) * .55), 0, 1))
