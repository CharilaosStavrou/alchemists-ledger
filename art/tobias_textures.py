"""
Paints Tobias's skin. usage: python tobias_textures.py <MakeHuman packs> <out> <folder with skin.png, masks.png, marks.png, burns.png, ao.png>
His hair takes its strands from womanhair, see woman_textures.py.
"""
import glob, sys
import numpy as np
from PIL import Image, ImageFilter
MH, OUT, FROM = sys.argv[1:4]
one = lambda p: sorted(glob.glob(f'{MH}/{p}'))[0]
LUMA = np.array([.2126, .7152, .0722])
S = 2048
r = np.random.default_rng(28)


def load(path, size=S, mode='RGB'):
    return np.asarray(Image.open(path).convert(mode).resize((size, size), Image.LANCZOS), float) / 255


def blur(a, s):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)), float) / 255


def cloud(cells, s=9):
    return np.asarray(Image.fromarray((r.random((cells, cells)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC).filter(ImageFilter.GaussianBlur(s)), float) / 255


def save(name, a, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    (im.resize((size, size), Image.LANCZOS) if size else im).save(f'{OUT}/{name}.png')


def dots(where, count, size, seed):
    """Small round-ish spots, none quite like the other, where the mask wants them."""
    q = np.random.default_rng(seed); a = np.zeros((S, S)); R_ = 18
    x, y, r0 = q.integers(R_ + 1, S - R_ - 1, count), q.integers(R_ + 1, S - R_ - 1, count), q.uniform(*size, count)
    keep = q.random(count) < where[y, x]
    yy, xx = np.mgrid[-R_:R_ + 1, -R_:R_ + 1]
    for i, j, k in zip(x[keep], y[keep], r0[keep]):
        e, t = q.uniform(.65, 1.5), q.uniform(0, 3.1)
        u, v = xx * np.cos(t) + yy * np.sin(t), -xx * np.sin(t) + yy * np.cos(t)
        p = a[j - R_:j + R_ + 1, i - R_:i + R_ + 1]
        a[j - R_:j + R_ + 1, i - R_:i + R_ + 1] = np.maximum(p, np.clip((k - np.hypot(u * e, v / e)) / 1.6 + .5, 0, 1) * q.uniform(.55, 1))
    return blur(a, .8)


def hairs(count, long_, seed):
    """Short single hairs, seen from above: where the razor went, some days ago."""
    q = np.random.default_rng(seed); a = np.zeros((S, S))
    x, y = q.integers(0, S, count), q.integers(0, S, count); way = q.normal(0, .5, count) + 1.57
    for k in range(long_):
        a[(y + np.round(np.sin(way) * k).astype(int)) % S, (x + np.round(np.cos(way) * k).astype(int)) % S] = 1 - .5 * k / long_
    return blur(a, .7)


skin = load(f'{FROM}/skin.png')
m, k, burn, ao = load(f'{FROM}/masks.png'), load(f'{FROM}/marks.png'), load(f'{FROM}/burns.png')[..., 0], load(f'{FROM}/ao.png')[..., 0]
scalp, brow, lip = m[..., 0], m[..., 1], m[..., 2]
flush, stubble, soot = k[..., 0], k[..., 1], k[..., 2]
g = (skin @ LUMA)[..., None]
fine, broad = g[..., 0] - blur(g[..., 0], 5), g[..., 0] - blur(g[..., 0], 22)
lines = np.clip(-fine, 0, .2) + np.clip(-broad, 0, .3) * .6
pores = blur(r.random((S, S)), 1.0) - .5
blotch = .5 + (blur(cloud(46), 20) - .5) * .8
c = (g + (skin - g) * 1.02) * [.95, .83, .745]
c *= (1 - lines * .9)[..., None] * (1 + pores * .42)[..., None]
c *= 1 + (blotch - .5)[..., None] * [.08, -.09, -.11]
c *= 1 + .8 * flush[..., None] * [.08, -.23, -.21]
c = c * (1 - lip[..., None]) + c * [.97, .69, .64] * lip[..., None]
freckle = dots(np.clip(flush * .55, 0, 1), 9000, (1.2, 2.8), 3)
c = c * (1 - (freckle * .34)[..., None] * [.42, .62, .78])
beard = hairs(110_000, 5, 2) * stubble
c = c * (1 - (stubble * .10)[..., None]) + np.array([.50, .38, .27]) * (stubble * .10)[..., None]
c = c * (1 - (beard * .42)[..., None]) + np.array([.36, .22, .11]) * (beard * .42)[..., None]
hair = np.array([.36, .22, .11])
c = c * (1 - (scalp * .5)[..., None]) + hair * (scalp * .5)[..., None]
c = c * (1 - (brow * .26)[..., None]) + hair * 1.5 * (brow * .26)[..., None]
sooty = np.clip(soot * (.5 + .9 * cloud(90, 4)) - .20, 0, 1)
c = c * (1 - (sooty * .42)[..., None]) + np.array([.10, .085, .075]) * (sooty * .42)[..., None]
# Burns: old ones are pale and shine, last week's are red with a dark rim, and there is always one from this morning.
old, new = dots(burn * .32, 5200, (4, 11), 5), dots(burn * .22, 3600, (4, 10), 6)
rim = np.clip(blur(new, 2.2) * 1.6 - new, 0, 1)
c = c * (1 - (old * .55)[..., None]) + np.array([.93, .70, .62]) * (old * .55)[..., None]
c = c * (1 - (new * .72)[..., None]) + np.array([.66, .235, .175]) * (new * .72)[..., None]
c = c * (1 - (rim * .45)[..., None] * [.30, .55, .60])
save('tobiasskin.colour', c)
h = blur(np.clip(.5 + fine * 1.3 + broad * .7 + pores * .060 + beard * .03 + old * .035 - new * .025, 0, 1), .8)
dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 3.8, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 3.8
n = np.stack([-dx, dy, np.ones_like(h)], 2)
save('tobiasskin.normal', n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5)
rough = .60 - flush * .08 + sooty * .2 + stubble * .10 + pores * .28 - lip * .14 - old * .16 - new * .20
save('tobiasskin.surface', np.dstack([.25 + .75 * ao, np.clip(rough, .3, .95), np.zeros_like(ao)]), S // 2)
save('tobiaseye.colour', load(one('makehuman_system_assets/eyes/materials/blue_eye.png'), 512, 'RGBA')[..., :3] * [.90, .92, .90])
