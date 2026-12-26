"""Dyes the clothes and packs the hair. usage: python person_textures.py <MakeHuman packs> <folder with skin.png> <out>"""
import glob, sys
import numpy as np
from PIL import Image, ImageFilter
MH, PERSON, OUT = sys.argv[1:4]
one = lambda p: glob.glob(f'{MH}/{p}')[0]
LUMA = np.array([.2126, .7152, .0722])


def load(path, size, mode='RGB'):
    return np.asarray(Image.open(path).convert(mode).resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS), float) / 255


def save(name, a):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.png')


def dye(c, target, contrast=1.2, keep=.25):
    g = (c @ LUMA)[..., None]
    t = np.array(target) / 255
    return np.clip(t * (1 + (g / g.mean() - 1) * contrast) + (c - g) * keep, 0, 1)


def surface(c, rough, spread=.25):
    g = c @ LUMA
    shade = np.asarray(Image.fromarray((np.clip(g / g.mean() * .5, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), float) / 255
    return np.dstack([np.clip(.55 + shade * .9, 0, 1), np.clip(rough + (.5 - np.clip(g / g.mean() * .5, 0, 1)) * spread, .05, 1), np.zeros_like(g)])


def relief(c, strength):
    h = c @ LUMA
    h = np.asarray(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), float) / 255
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], 2)
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


skin = load(f'{PERSON}/skin.png', 1024)
g = (skin @ LUMA)[..., None]
r = np.random.default_rng(3)
pores = np.asarray(Image.fromarray((r.random((1024, 1024)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)), float) / 255
blotch = np.asarray(Image.fromarray((r.random((40, 40)) * 255).astype(np.uint8)).resize((1024, 1024), Image.BICUBIC).filter(ImageFilter.GaussianBlur(9)), float) / 255
# Someone who works by a fire: pores, a little redness, a little unevenness.
skin = np.clip((g + (skin - g) * 1.1) * [.90, .82, .76] * (1 + (pores - .5) * .22)[..., None] * (1 + (blotch - .5)[..., None] * [.10, -.06, -.08]), 0, 1)
save('skin.colour', skin); save('skin.normal', relief(skin, 3.0))
oily = np.clip((skin @ LUMA) * .22, 0, .2)
save('skin.surface', np.dstack([np.ones_like(oily), .66 - oily + (pores - .5) * .3, np.zeros_like(oily)]))

robe = load(one('suits02/clothes/donitz_monk_robe/robe_brown__diffuse.png'), 1024)
save('robe.colour', dye(robe, (40, 63, 64), 1.25, .45))
save('robe.normal', load(one('suits02/clothes/donitz_monk_robe/robe__normal_gl.png'), 1024))
save('robe.surface', surface(robe, .92, .1))

eye = load(one('makehuman_system_assets/eyes/materials/brown_eye.png'), 512, 'RGBA')
save('eye.colour', eye[..., :3] * [.94, .92, .9])

sheet = np.zeros((1024, 1024, 4))
for path, box, tint in ((one('makehuman_system_assets/hair/short02/short02_diffuse.png'), (0, 0, 512, 1024), (.62, .46, .36)),
                        (one('makehuman_system_assets/eyebrows/eyebrow010/eyebrow010.png'), (512, 0, 512, 512), (.5, .4, .34)),
                        (one('makehuman_system_assets/eyelashes/eyelashes01/eyelashes01.png'), (512, 512, 512, 512), (.2, .16, .14))):
    x, y, w, h = box
    a = load(path, (w, h), 'RGBA')
    c = a[..., :3]
    if a[..., 3].min() < .5:
        c = np.where(a[..., 3:] > .15, c, (c * a[..., 3:]).sum((0, 1)) / a[..., 3].sum())
    lum = (c @ LUMA)[..., None]
    sheet[y:y + h, x:x + w] = np.dstack([np.clip((lum * .75 + c * .25) * tint * (.42 / max(lum.mean(), .05)) if path.endswith('diffuse.png') else c * tint, 0, 1), a[..., 3]])
save('hair.colour', sheet)
