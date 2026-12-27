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
    under = stubble * .72
    c = c * (1 - under[..., None]) + c * [.44, .43, .45] * under[..., None]             # what shows between the strands of the beard
    c = c * (1 - (scalp * .34)[..., None]) + c * [.66, .67, .72] * (scalp * .34)[..., None]
    c = c * (1 - (crop * scalp * .62)[..., None]) + grey * (crop * scalp * .62)[..., None]
    c = c * (1 - (brow * .5)[..., None]) + c * .55 * (brow * .5)[..., None]
    sooty = np.clip(grime * (.55 + .9 * cloud(90, 4)) - .12, 0, 1)
    c = c * (1 - (sooty * .46)[..., None]) + np.array([.085, .075, .07]) * (sooty * .46)[..., None]
    save('smithskin.colour', c)
    h = blur(np.clip(.5 + fine * 1.6 + broad * .9 + pores * .10 * (1 - stubble) + crop * scalp * .05, 0, 1), .8)
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 4.2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 4.2
    n = np.stack([-dx, dy, np.ones_like(h)], 2)
    save('smithskin.normal', n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5)
    # Sweat on brow and nose, dull where there is soot or stubble.
    rough = .60 - flush * .13 - scalp * .05 + sooty * .22 + stubble * .22 + pores * .30 - lip * .12
    save('smithskin.surface', np.dstack([.25 + .75 * ao, np.clip(rough, .3, .95), np.zeros_like(ao)]), S // 2)

# Strands: eight bunches side by side above, each hair thin, tapered, and a little off its neighbours. Lashes lie below on the right.
W = 1024
sheet = np.zeros((W, W, 4)); sheet[..., :3] = .55
ys = (np.arange(W // 2) + .5) / (W // 2)
for cell in range(8):
    x0, wide = cell * W // 8, W // 8
    layer = np.zeros((W // 2, wide)); tone = np.full((W // 2, wide), .55)
    xs = np.arange(wide) + .5
    for _ in range(26):
        at, lean, curl, end = r.uniform(.14, .86), r.normal(0, .07), r.normal(0, .06), r.uniform(.55, 1.0)
        line = (at + (at - .5) * -.35 * ys ** 2 + lean * ys + curl * np.sin(ys * 5 + r.uniform(0, 6))) * wide
        thick = r.uniform(1.5, 2.9) * np.clip((end - ys) / end, 0, 1) ** .45
        a = np.clip(thick[:, None] - np.abs(xs[None] - line[:, None]) + .5, 0, 1)
        t = r.uniform(.42, 1.0) * (1 - .25 * (np.abs(xs[None] - line[:, None]) / 2.5).clip(0, 1))
        tone = np.where(a > .4, t, tone); layer = np.maximum(layer, a)
    sheet[:W // 2, x0:x0 + wide, 3] = layer
    sheet[:W // 2, x0:x0 + wide, :3] = tone[..., None] * [1, .985, .96]
lash = load(one('makehuman_system_assets/eyelashes/eyelashes01/eyelashes01.png'), W // 2, 'RGBA')
sheet[W // 2:, W // 2:] = np.dstack([np.broadcast_to([.10, .08, .07], (W // 2, W // 2, 3)), lash[..., 3]])
save('smithhair.colour', sheet)
save('smitheye.colour', load(one('makehuman_system_assets/eyes/materials/brownlight_eye.png'), 512, 'RGBA')[..., :3] * [.90, .84, .78])
