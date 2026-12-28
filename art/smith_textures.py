"""
Paints Bram's skin, and the strands of his beard. usage: python smith_textures.py <MakeHuman packs> <folder with skin.png, masks.png, marks.png, ao.png> <out>
"""
import glob, os, sys
import numpy as np
from PIL import Image, ImageFilter
MH, FROM, OUT = sys.argv[1:4]
one = lambda p: glob.glob(f'{MH}/{p}')[0]
LUMA = np.array([.2126, .7152, .0722])
S = 2048
r = np.random.default_rng(5)


def load(path, size=S, mode='RGB'):
    return np.asarray(Image.open(path).convert(mode).resize((size, size), Image.LANCZOS), float) / 255


def blur(a, s):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)), float) / 255


def cloud(cells, s=9):
    return np.asarray(Image.fromarray((r.random((cells, cells)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC).filter(ImageFilter.GaussianBlur(s)), float) / 255


def save(name, a, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    (im.resize((size, size), Image.LANCZOS) if size else im).save(f'{OUT}/{name}.png')


def hairs(count, long_, seed):
    """Short single hairs, seen from above: where the razor or the shears went last."""
    q = np.random.default_rng(seed)
    a = np.zeros((S, S))
    x, y = q.integers(0, S, count), q.integers(0, S, count)
    way = q.normal(0, .5, count) + 1.57
    for k in range(long_):
        a[(y + np.round(np.sin(way) * k).astype(int)) % S, (x + np.round(np.cos(way) * k).astype(int)) % S] = 1 - .5 * k / long_
    return blur(a, .7)


if os.path.exists(f'{FROM}/skin.png'):
    skin = load(f'{FROM}/skin.png')
    m, k, ao = load(f'{FROM}/masks.png'), load(f'{FROM}/marks.png'), load(f'{FROM}/ao.png')[..., 0]
    stubble, scalp, brow = m[..., 0], m[..., 1], m[..., 2]
    flush, grime, lip = k[..., 0], k[..., 1], k[..., 2]
    g = (skin @ LUMA)[..., None]
    # The wrinkles of the original are its dark lines. They go into the relief, and deeper into the colour.
    fine, broad = g[..., 0] - blur(g[..., 0], 5), g[..., 0] - blur(g[..., 0], 22)
    lines = np.clip(-fine, 0, .2) + np.clip(-broad, 0, .3) * .6
    pores = blur(r.random((S, S)), 1.0) - .5
    blotch = cloud(46)
    c = (g + (skin - g) * 1.25) * [.93, .77, .66]                                       # tanned by weather and by the forge
    c *= (1 - lines * 1.8)[..., None] * (1 + pores * .55)[..., None]
    c *= 1 + (blotch - .5)[..., None] * [.10, -.10, -.12]
    c *= 1 + flush[..., None] * [.10, -.24, -.24]
    c = c * (1 - lip[..., None]) + c * [.92, .66, .62] * lip[..., None]
    crop = hairs(90_000, 7, 2)
    grey = np.array([.40, .375, .35])
    under = np.clip(stubble * 1.15, 0, 1) ** .8 * .66
    c = c * (1 - under[..., None]) + c * [.40, .365, .34] * under[..., None]             # what shows between the strands of the beard
    c = c * (1 - (scalp * .34)[..., None]) + c * [.72, .66, .62] * (scalp * .34)[..., None]
    c = c * (1 - (crop * scalp * .62)[..., None]) + grey * (crop * scalp * .62)[..., None]
    c = c * (1 - (brow * .5)[..., None]) + c * .55 * (brow * .5)[..., None]
    sooty = np.clip(grime * (.55 + .9 * cloud(90, 4)) - .12, 0, 1)
    c = c * (1 - (sooty * .46)[..., None]) + np.array([.085, .075, .07]) * (sooty * .46)[..., None]
    save('smithskin.colour', c)
    h = blur(np.clip(.5 + fine * 1.6 * (1 - .8 * scalp) + broad * .9 + pores * .07 * (1 - stubble) + crop * scalp * .022, 0, 1), .8)
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 4.2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 4.2
    n = np.stack([-dx, dy, np.ones_like(h)], 2)
    save('smithskin.normal', n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5)
    # Sweat on brow and nose, dull where there is soot or stubble.
    rough = .60 - flush * .13 - scalp * .05 + sooty * .22 + stubble * .22 + pores * .30 - lip * .12
    save('smithskin.surface', np.dstack([.25 + .75 * ao, np.clip(rough, .3, .95), np.zeros_like(ao)]), S // 2)

# Strands. Above, six bunches: thick at the root, and thinner and thinner toward ends that never reach the same length.
# Below on the left, ten cells with only a few single hairs each, for the edge of a beard. Lashes lie below on the right.
W = 1024
sheet = np.zeros((W, W, 4)); sheet[..., :3] = .8


def lock(wide, tall, count, thick, spread, reach):
    """One card full of hairs that belong together. Drawn four times as large, so that no hair has steps in it."""
    k = 4; w, h = wide * k, tall * k
    layer, tone = np.zeros((h, w)), np.full((h, w), .8)
    t = (np.arange(h) + .5) / h; xs = np.arange(w) + .5
    bend = r.normal(0, .05)
    for _ in range(count):
        at, end = .5 + (r.random() - .5) * spread, r.uniform(*reach)
        line = (at + (at - .5) * -.45 * t ** 1.6 + bend * np.sin(t * 2.4) + r.normal(0, .035) * t + r.normal(0, .018) * np.sin(t * r.uniform(5, 11) + r.uniform(0, 6))) * w
        half = r.uniform(*thick) * k * np.sqrt(np.clip((end - t) / end, 0, 1)) * np.clip(t / .02, .5, 1)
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
    put(x0 + 4, 0, x1 - x0 - 8, W // 2 - 6, lock(x1 - x0 - 8, W // 2 - 6, 74, (.7, 1.5), .84, (.45, 1.0)))
for cell in range(10):
    x0, x1 = round(cell * W / 20), round((cell + 1) * W / 20)
    put(x0 + 3, W // 2 + 4, x1 - x0 - 6, W // 2 - 8, lock(x1 - x0 - 6, W // 2 - 8, 5, (1.0, 1.7), .6, (.55, 1.0)))
lash = load(one('makehuman_system_assets/eyelashes/eyelashes01/eyelashes01.png'), W // 2, 'RGBA')
sheet[W // 2:, W // 2:] = np.dstack([np.broadcast_to([.10, .08, .07], (W // 2, W // 2, 3)), lash[..., 3]])
save('smithhair.colour', sheet)

# His apron: one hide, thick as a finger is not, and thirty years beside a fire. The picture is .92 m wide, and lies on it unstretched:
# below is the hem, the belt sits at .59, and the bib ends at .95. Right of .86 runs the strip for the straps.
ORIG = os.environ['ORIGINALS'] + '/fabric_leather_02'
load_hide = lambda kind: np.asarray(Image.open(f'{ORIG}/{kind}.jpg').convert('RGB'), float)[:, 880:2040] / 255


def patchwork(kind, spots):
    """The piece beside the seam, laid down in several places and turned, each growing into the next."""
    src = load_hide(kind); out = None
    for n, (x, y, turn, flip) in enumerate(spots):
        q = np.asarray(Image.fromarray((src * 255).astype(np.uint8)).resize((760, 1340), Image.LANCZOS), float) / 255      # .58 of 50 cm on 68 cm: old hide has large creases
        q = np.rot90(q, turn)[:, ::flip]
        if kind == 'nor':                                # the bumps turn with it
            nx, ny = q[..., 0] * 2 - 1, q[..., 1] * 2 - 1
            for _ in range(turn % 4):
                nx, ny = -ny, nx
            q = np.dstack([nx * flip * .5 + .5, ny * .5 + .5, q[..., 2]])
        back = lambda i, n: n - 1 - np.abs(i % (2 * n - 2) - (n - 1))                             # at its end it runs back, so there is no seam
        yy, xx = np.meshgrid(back(np.arange(S_) + y, q.shape[0]), back(np.arange(S_) + x, q.shape[1]), indexing='ij')
        layer = q[yy, xx]
        if out is None:
            out = layer
        else:
            m = np.clip((HILLS[n] - .5) * 5 + .5, 0, 1)[..., None]
            out = out * (1 - m) + layer * m
    return out


S_ = 1024
clouds = lambda blur_, seed: (lambda a: (a - a.min()) / (a.max() - a.min()))(blur(np.random.default_rng(seed).random((S_ // 4, S_ // 4)), blur_))
big = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((S_, S_), Image.BICUBIC), float)
HILLS = [None] + [big(clouds(16, 30 + i)) for i in range(4)]
SPOTS = [(40, 100, 0, 1), (300, 620, 2, 1), (90, 400, 0, -1), (500, 60, 2, -1)]
c, n, a = (patchwork(k, SPOTS) for k in ('diff', 'nor', 'arm'))
g = (c @ LUMA)[..., None]
crease = np.clip((g[..., 0] - blur(g[..., 0], 14)) * 5, -1, 1)
c = g / g.mean() * np.array([.300, .205, .138]) * (1 + (c / np.maximum(g, .02) - 1) * .22)       # tanned dark, long ago
c = c * (1 + crease[..., None] * [.30, .28, .24])
c = c * (.78 + .44 * big(clouds(26, 41)))[..., None]
q = np.random.default_rng(8)
yy, xx = np.mgrid[0:S_, 0:S_] / S_; yy = 1 - yy                                                  # yy: 0 at the hem
rough, dent = .70 - crease * .10, np.zeros((S_, S_))


def smudge(x, y, rx, ry):
    return np.exp(-((xx - x) / rx) ** 2 - ((yy - y) / ry) ** 2)


# Where he leans on the anvil and wipes his hands it is dark and shines.
worn = np.clip(sum(smudge(*p) for p in ((.36, .44, .09, .12), (.64, .44, .09, .12), (.5, .66, .20, .07))) * (.55 + .9 * big(clouds(10, 43))), 0, 1)
c = c * (1 - .42 * worn[..., None] * [1, 1.02, 1.05]); rough = rough - .26 * worn
# Where cloth and iron rub all day, the dark top is gone: at the edges, over the belly and the knees.
fray = np.clip(1.1 - np.minimum.reduce([yy * 13, np.abs(np.abs(xx - .5) - .335) * 20 + (yy < .02), np.abs(yy - .955) * 22]), 0, 1)
pale = np.clip(np.maximum(fray, smudge(.5, .53, .24, .05) * .7 + smudge(.38, .22, .10, .10) * .8 + smudge(.63, .24, .09, .11) * .7) * (big(clouds(5, 44)) * 2.2 - .55) + crease * .25, 0, 1)
c = c * (1 - .62 * pale[..., None]) + np.array([.42, .305, .205]) * .62 * pale[..., None]; rough = rough + .10 * pale
# Burns: black where the iron touched, with a brown rim, and the hide drawn together around it.
edge = big(clouds(1.4, 45)) * .30 + big(clouds(4, 48)) * .35 + big(clouds(11, 46)) * .35; edge = np.clip((edge - edge.mean()) / edge.std() * .16 + .5, 0, 1)
char = np.zeros((S_, S_))
for x, y, rx, ry, much in ((.44, .30, .075, .045, 1), (.60, .37, .05, .065, .95), (.33, .17, .05, .04, .9), (.68, .15, .07, .045, 1), (.52, .12, .05, .03, .8), (.40, .52, .035, .03, .8), (.57, .78, .03, .035, .75), (.47, .84, .022, .018, .7)):
    char = np.maximum(char, smudge(x, y, rx, ry) * much)
char = np.maximum(char, np.clip((.055 - yy) / .055, 0, 1) * .75)
burnt = np.clip((char - .42 - (edge - .5) * 1.7) / .42, 0, 1); singed = np.clip((char - .14 - (edge - .5) * 1.5) / .45, 0, 1)
c = c * (1 - singed[..., None] * [.30, .42, .52]) * (1 - .74 * burnt[..., None] * (.75 + .5 * big(clouds(1.0, 49)))[..., None])
crack = big(np.clip(1 - np.abs(clouds(1.6, 47) - .5) * 26, 0, 1)) * burnt
c = c * (1 + .8 * crack[..., None]); rough = np.where(burnt > .02, rough + (.93 - rough) * burnt, rough); dent -= burnt * .5 + crack * .5
# Sparks: hundreds of small black pits, some with a pale rim.
for _ in range(420):
    x, y, r0 = q.random() * .70 + .15, q.beta(1.6, 2.2) * .92, q.gamma(2.0, .55) + .7
    i0, i1, j0, j1 = int((1 - y) * S_ - 12), int((1 - y) * S_ + 12), int(x * S_ - 12), int(x * S_ + 12)
    if i0 < 0 or j0 < 0 or i1 >= S_ or j1 >= S_:
        continue
    d = np.hypot(*np.mgrid[-12:12, -12:12]) + q.normal(0, .25)
    pit, rim = np.clip(r0 - d + .5, 0, 1), np.clip(1.2 - np.abs(d - r0 - 1.0), 0, 1) * (q.random() < .5)
    c[i0:i1, j0:j1] = c[i0:i1, j0:j1] * (1 - .82 * pit[..., None]) * (1 + .5 * rim[..., None]); dent[i0:i1, j0:j1] -= pit * .9
# Long scratches, drawn by whatever he carried.
for _ in range(70):
    x, y, way, long_ = q.random() * .7 + .15, q.random() * .9 + .03, q.normal(1.35, .55), q.uniform(.02, .13)
    t = np.linspace(0, 1, int(long_ * S_ * 1.5)); px = (x + np.cos(way) * long_ * t + .006 * np.sin(t * 3 + x * 9)) * S_; py = (1 - (y + np.sin(way) * long_ * t)) * S_
    ok = (px > 1) & (px < S_ - 2) & (py > 1) & (py < S_ - 2); i, j = py[ok].astype(int), px[ok].astype(int)
    k = (.12 + .25 * q.random()) * np.sin(t[ok] * np.pi); c[i, j] = c[i, j] * (1 - k[:, None]) + np.array([.50, .38, .27]) * k[:, None]; dent[i, j] -= k * 1.2
save('smithhide.colour', c)
h = blur(dent, .7); dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.5, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.5
m = np.dstack([(n[..., 0] * 2 - 1) * 1.7 - dx, (n[..., 1] * 2 - 1) * 1.7 + dy, n[..., 2] * 2 - 1])
save('smithhide.normal', m / np.linalg.norm(m, axis=2, keepdims=True) * .5 + .5)
save('smithhide.surface', np.dstack([np.clip(a[..., 0] * (1 - .4 * burnt), 0, 1), np.clip(rough, .3, .97), np.zeros((S_, S_))]), S_ // 2)
save('smitheye.colour', load(one('makehuman_system_assets/eyes/materials/brownlight_eye.png'), 512, 'RGBA')[..., :3] * [.90, .84, .78])
