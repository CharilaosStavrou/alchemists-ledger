"""
Pictures for the square: ground, walls, roofs, leaves and painted signs.
usage: python village_textures.py <folder with originals> <out>
Red of a surface picture is shade, green roughness. Blue is metal indoors. Here nothing is metal, so it holds the height of the surface:
where stones meet mud, and how far rain fills the gaps, follows from it.
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1:3]
LUMA = np.array([.2126, .7152, .0722])


def load(name, kind, size, mode='RGB'):
    p = next(f'{SRC}/{name}/{kind}.{e}' for e in ('jpg', 'png') if os.path.exists(f'{SRC}/{name}/{kind}.{e}'))
    im = Image.open(p)
    if im.mode.startswith('I'):
        a = np.asarray(im, float); im = Image.fromarray(((a - a.min()) / max(np.ptp(a), 1) * 255).astype(np.uint8))
    return np.asarray(im.convert(mode).resize((size, size), Image.LANCZOS), float) / 255


def grade(c, target, saturation=.8, contrast=1.0):
    g = (c @ LUMA)[..., None]
    c = g + (c - g) * saturation
    t = np.array(target) / 255
    return np.clip(t + (c * (t / np.maximum(c.mean((0, 1)), .02)) - t) * contrast, 0, 1)


def save(name, kind, a):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.{kind}.png')


def surface(name, src, size, target, saturation=.8, contrast=1.0, bump=1.0, rough=(1.0, 0.0), change=None):
    c, n, s = grade(load(src, 'diff', size), target, saturation, contrast), load(src, 'nor', size) * 2 - 1, load(src, 'arm', size)
    h = load(src, 'disp', size, 'L')
    lo, hi = np.percentile(h, (1, 99)); h = np.clip((h - lo) / max(hi - lo, .02), 0, 1)
    s[..., 0] = np.clip(s[..., 0] / max(np.percentile(s[..., 0], 85), .05), 0, 1)
    s[..., 1] = np.clip(s[..., 1] * rough[0] + rough[1], .05, 1)
    s[..., 2] = h
    if change:
        c = change(c, h)
    n[..., :2] *= bump
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    save(name, 'colour', c); save(name, 'normal', n * .5 + .5); save(name, 'surface', s)
    print(name, 'mean', (c.mean((0, 1)) * 255).round())


# The numbers are the colour each one has on a grey day.
surface('cobble', 'cobblestone_floor_04', 1024, (118, 108, 94), .8, 1.05, 1.0)
surface('mud', 'brown_mud_02', 1024, (84, 68, 52), .9, 1.0, .9)
surface('sand', 'gravelly_sand', 512, (150, 124, 92), .8, 1.0, 1.0)
surface('turf', 'leafy_grass', 512, (84, 88, 46), .95, 1.05, 1.0)
surface('masonry', 'rustic_stone_wall', 1024, (134, 120, 100), .65, 1.05, 1.0)
surface('thatch', 'reed_roof_04', 1024, (126, 104, 74), .75, 1.15, 1.15)
surface('shingle', 'roof_slates_02', 1024, (112, 100, 88), .7, 1.1, 1.1)
surface('tile', 'clay_roof_tiles_03', 1024, (134, 78, 56), .62, 1.0, 1.0)

# ---------------------------------------------------------------- leaves: whole twigs and tufts, put together from scanned leaves
r = np.random.default_rng(8)


def cut(path, box, floor=14):
    im = Image.open(f'{SRC}/{path}').convert('RGB')
    im = im.crop([round(b * im.width) for b in box])
    a = np.asarray(im, float)
    solid = np.clip((np.asarray(Image.fromarray(a.max(2).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), float) - floor) * 10, 0, 255)
    return Image.fromarray(np.dstack([a, solid]).astype(np.uint8), 'RGBA')


ISLAND = 'island_tree_02/textures/island_tree_02_leaves_diff_1k.jpg'
leaves = [cut(ISLAND, b) for b in ((.0, .0, .16, .42), (.155, .0, .35, .40), (.50, .02, .66, .37), (.02, .62, .19, 1), (.20, .57, .37, 1), (.41, .59, .57, .98))]
N = 512


def twig(count, size, spread, seed, tones, stem=True, down=False):
    """A handful of leaves on thin stems, darker below and inside."""
    q = np.random.default_rng(seed)
    im = Image.new('RGBA', (N * 2, N * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    root = (N, N * (.1 if down else 1.96))
    for _ in range(9 if stem else 0):
        a = q.uniform(0, math.tau); far = q.uniform(.4, .8) * N * spread
        d.line([root, (N + math.cos(a) * far * .5, N + math.sin(a) * far * .4), (N + math.cos(a) * far, N + math.sin(a) * far)], fill=(62, 48, 32, 255), width=5)
    for i in range(count):
        t = i / count
        a, far = q.uniform(0, math.tau), math.sqrt(q.uniform(.02, 1)) * N * spread * (1.0 - .25 * t)
        leaf = leaves[q.integers(len(leaves))]
        k = size * q.uniform(.7, 1.2) * N / leaf.height
        leaf = leaf.resize((max(4, int(leaf.width * k * 1.25)), max(4, int(leaf.height * k))), Image.LANCZOS).rotate(q.uniform(0, 360) if not down else q.normal(0, 40), expand=True, resample=Image.BICUBIC)
        tone = np.array(tones[q.integers(len(tones))]) * q.uniform(.75, 1.12) * (.48 + .62 * t)
        z = np.asarray(leaf, float); lum = (z[..., :3] @ LUMA)[..., None] / 92
        z = np.dstack([np.clip(lum * tone * .8 + z[..., :3] * tone.mean() / 110 * .3, 0, 255), z[..., 3]])
        im.alpha_composite(Image.fromarray(z.astype(np.uint8), 'RGBA'), (int(max(0, min(N * 2 - leaf.width, N + math.cos(a) * far - leaf.width / 2))), int(max(0, min(N * 2 - leaf.height, N + math.sin(a) * far - leaf.height / 2)))))
    return im.resize((N, N), Image.LANCZOS)


def tuft():
    """Grass, from the tufts at the foot of the scan."""
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    src = 'grass_medium_01/textures/grass_medium_01_diff_1k.jpg'
    parts = [cut(src, b, 20) for b in ((.20, .745, .48, .875), (.60, .75, .82, .87), (.02, .88, .17, .995), (.25, .895, .48, 1), (.57, .885, .79, .995))]
    for i in range(15):
        p = parts[r.integers(len(parts))]
        k = N * r.uniform(.45, .85) / p.width
        p = p.resize((int(p.width * k), int(p.height * k * r.uniform(1.3, 2.3))), Image.LANCZOS)
        if r.random() < .5:
            p = p.transpose(Image.FLIP_LEFT_RIGHT)
        z = np.asarray(p, float) * np.append(np.array([1.35, 1.35, 1.0]) * r.uniform(.8, 1.15), 1)
        im.alpha_composite(Image.fromarray(np.clip(z, 0, 255).astype(np.uint8), 'RGBA'), (int(r.uniform(0, max(1, N - p.width))), max(0, N - p.height)))
    return im


def weeds():
    """Dandelions, the way they sit in the corner of every wall."""
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    src = 'dandelion_01/textures/dandelion_01_diff_1k.jpg'
    leaf, flower, stalk = cut(src, (.0, .20, .17, .93)), cut(src, (.58, .0, .79, .25)), cut(src, (.40, .33, .95, .42))
    for i in range(17):
        a = (i / 16 * 2 - 1) * 74 + r.normal(0, 6)
        p = leaf.resize((int(N * .11), int(N * r.uniform(.36, .52))), Image.LANCZOS)
        z = np.asarray(p, float) * np.append(np.array([1.15, 1.2, .95]) * r.uniform(.7, 1.1), 1)
        pad = Image.new('RGBA', (p.width, p.height * 2)); pad.paste(Image.fromarray(np.clip(z, 0, 255).astype(np.uint8), 'RGBA'), (0, 0))
        pad = pad.rotate(-a, expand=True, resample=Image.BICUBIC)
        im.alpha_composite(pad.crop((0, 0, pad.width, min(pad.height, pad.height // 2 + 6))), (max(0, min(N - pad.width, N // 2 - pad.width // 2)), max(0, N - 6 - pad.height // 2)))
    d = ImageDraw.Draw(im)
    for x, y in ((.40, .30), (.63, .42), (.52, .20)):
        d.line([(N * .5, N * .96), (N * (x * .6 + .2), N * .6), (N * x, N * y)], fill=(112, 96, 62, 255), width=7)
        f = flower.resize((int(N * .15), int(N * .13)), Image.LANCZOS); im.alpha_composite(f, (int(N * x - f.width / 2), int(N * y - f.height / 2)))
    return im


sheet = Image.new('RGBA', (N * 2, N * 2))
GREEN = [(92, 104, 44), (104, 112, 50), (78, 94, 40), (120, 118, 54)]
cells = [twig(190, .20, .84, 3, GREEN), twig(120, .17, .86, 5, [(70, 88, 42), (84, 98, 48), (60, 76, 38), (108, 84, 44)], down=True), tuft(), weeds()]
for i, im in enumerate(cells):
    # The colour of the leaves goes on beyond their edge, so that no dark line shows there.
    under = Image.new('RGBA', im.size, (78, 86, 40, 255))
    for k in (30, 12, 5, 2):
        b = np.asarray(im.convert('RGBa').filter(ImageFilter.GaussianBlur(k)).convert('RGBA'), float)
        q = np.clip(b[..., 3:] / 40, 0, 1)
        under = Image.fromarray(np.dstack([b[..., :3] * q + np.asarray(under, float)[..., :3] * (1 - q), np.full(im.size, 255)]).astype(np.uint8), 'RGBA')
    a = np.asarray(im, float); q = a[..., 3:] / 255
    a = np.dstack([a[..., :3] * q + np.asarray(under, float)[..., :3] * (1 - q), a[..., 3]])
    sheet.paste(Image.fromarray(a.astype(np.uint8), 'RGBA'), ((i % 2) * N, (i // 2) * N))
sheet.save(f'{OUT}/greens.colour.png')

# ---------------------------------------------------------------- two signs, painted long ago
W, H = 1024, 512
wood = np.asarray(Image.open(f'{OUT}/table.colour.png').convert('RGB').resize((W, H)), float) / 255
ground = Image.new('L', (W, H), 0); g = ImageDraw.Draw(ground)
paint = Image.new('RGBA', (W * 2, H * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(paint)
GOLD, RED, IVORY, INK = (196, 146, 62, 255), (132, 42, 30, 255), (214, 198, 160, 255), (34, 28, 24, 255)
S2 = 2


def at(x0, pts):
    return [((x0 + x) * S2, y * S2) for x, y in pts]


# The flask of the alchemist, with something green in it, a flame below and three stars.
g.rounded_rectangle((26, 26, 486, 486), 40, fill=255)
d.rounded_rectangle((44 * 2, 44 * 2, 468 * 2, 468 * 2), 56, outline=GOLD, width=16)
flask = [(226, 110), (226, 210), (150, 330), (150, 372), (178, 396), (334, 396), (362, 372), (362, 330), (286, 210), (286, 110)]
d.polygon(at(0, flask), fill=(178, 196, 178, 255)); d.polygon(at(0, [(186, 286), (150, 340), (150, 372), (178, 396), (334, 396), (362, 372), (362, 340), (326, 286), (290, 296), (250, 280), (215, 294)]), fill=(70, 122, 58, 255))
d.line(at(0, flask + flask[:1]), fill=INK, width=14, joint='curve'); d.rounded_rectangle((206 * 2, 88 * 2, 306 * 2, 116 * 2), 14, fill=GOLD, outline=INK, width=10)
for x, y, k in ((226, 344, 13), (270, 322, 9), (296, 356, 11), (252, 250, 7), (262, 214, 5)):
    d.ellipse(((x - k) * 2, (y - k) * 2, (x + k) * 2, (y + k) * 2), fill=(178, 206, 142, 255))
for x, y, k in ((110, 150, 26), (404, 150, 26), (404, 250, 15), (108, 250, 15)):
    d.polygon([((x + math.sin(i * math.pi / 4) * (k if i % 2 == 0 else k * .36)) * 2, (y - math.cos(i * math.pi / 4) * (k if i % 2 == 0 else k * .36)) * 2) for i in range(8)], fill=GOLD)
d.polygon(at(0, [(214, 452), (228, 416), (244, 434), (256, 402), (270, 434), (284, 416), (298, 452)]), fill=RED)
# The horseshoe of the smith, and his hammer across it.
g.rounded_rectangle((538, 26, 998, 486), 40, fill=255)
d.rounded_rectangle(((512 + 44) * 2, 88, (512 + 468) * 2, 936), 56, outline=IVORY, width=16)
shoe, inner = [], []
for i in range(41):
    a = math.pi * (.80 + 1.40 * i / 40) + math.pi / 2 + math.pi * .0
    a = -math.pi * .5 + (i / 40 - .5) * math.pi * 1.52
    shoe.append((256 + math.cos(a) * 142, 250 + math.sin(a) * 150)); inner.append((256 + math.cos(a) * 88, 254 + math.sin(a) * 98))
d.polygon(at(512, shoe + inner[::-1]), fill=(58, 56, 60, 255)); d.line(at(512, shoe + inner[::-1] + shoe[:1]), fill=INK, width=10, joint='curve')
for i in (6, 11, 16, 24, 29, 34):
    x, y = (shoe[i][0] + inner[i][0]) / 2, (shoe[i][1] + inner[i][1]) / 2
    d.ellipse(((512 + x - 8) * 2, (y - 8) * 2, (512 + x + 8) * 2, (y + 8) * 2), fill=IVORY)
hammer = Image.new('RGBA', paint.size, (0, 0, 0, 0)); h = ImageDraw.Draw(hammer)
h.rounded_rectangle(((512 + 244) * 2, 190 * 2, (512 + 268) * 2, 440 * 2), 10, fill=(146, 98, 54, 255), outline=INK, width=8)
h.polygon(at(512, [(186, 150), (300, 150), (338, 172), (338, 184), (300, 206), (186, 206)]), fill=(150, 146, 142, 255)); h.line(at(512, [(186, 150), (300, 150), (338, 172), (338, 184), (300, 206), (186, 206), (186, 150)]), fill=INK, width=9)
paint.alpha_composite(hammer.rotate(-24, center=((512 + 256) * 2, 290 * 2), resample=Image.BICUBIC))
paint = np.asarray(paint.resize((W, H), Image.LANCZOS), float) / 255
ground = np.asarray(ground.filter(ImageFilter.GaussianBlur(1)), float)[..., None] / 255
noise = np.asarray(Image.fromarray((r.random((H // 8, W // 8)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(3)), float) / 255
fine = np.asarray(Image.fromarray((r.random((H // 2, W // 2)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), float) / 255
grain = wood @ LUMA; grain = grain / grain.mean()
worn = np.clip((noise * .75 + fine * .35 + (grain - 1) * .7 - .66) * 6, 0, 1)[..., None]          # weather has taken the paint from the raised grain
back = np.where(np.arange(W)[None, :, None] < W // 2, np.array([44, 62, 66]) / 255, np.array([92, 34, 26]) / 255) * (.75 + .3 * grain[..., None])
c = wood * .9 * (1 - ground) + back * ground
c = c * (1 - paint[..., 3:]) + paint[..., :3] * (.72 + .3 * grain[..., None]) * paint[..., 3:]
c = c * (1 - worn * .75) + wood * .85 * worn * .75
save('sign', 'colour', c)
