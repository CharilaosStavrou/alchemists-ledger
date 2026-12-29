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


def spray(kind, seed):
    """What grows in Elsa's garden, on thin stems: lavender, chamomile, and comfrey with its heavy leaves."""
    q = np.random.default_rng(seed); K = 3
    im = Image.new('RGBA', (N * K, N * K), (0, 0, 0, 0)); d = ImageDraw.Draw(im); n = N * K
    green = lambda k=1.0: tuple(int(v * k) for v in np.array({'lavender': (122, 134, 104), 'chamomile': (98, 118, 54), 'comfrey': (84, 106, 48)}[kind]) * q.uniform(.75, 1.15)) + (255,)
    if kind == 'comfrey':
        for i in range(15):                              # broad leaves, laid out like a fan
            a = (i / 14 * 2 - 1) * 1.30 + q.normal(0, .08); far = n * q.uniform(.40, .72) * (1.05 - .3 * abs(a)); w = far * q.uniform(.17, .23); tone = q.uniform(.7, 1.15)
            t = np.linspace(0, 1, 18); mid = np.stack([n / 2 + np.sin(a) * far * t, n * .985 - np.cos(a) * far * t + np.abs(a) * far * .28 * t ** 2], 1)
            side = np.stack([np.cos(a) * np.ones(18), np.sin(a) * np.ones(18)], 1) * (w * np.sin(np.clip(t * 1.08, 0, 1) * math.pi) ** .8)[:, None]
            d.polygon([tuple(p) for p in np.vstack([mid + side, (mid - side)[::-1]])], fill=green(tone)); d.line([tuple(p) for p in mid], fill=green(tone * 1.35), width=10)
            for k in range(3, 16, 2):
                d.line([tuple(mid[k]), tuple(mid[min(17, k + 2)] + side[k] * .86)], fill=green(tone * .80), width=4); d.line([tuple(mid[k]), tuple(mid[min(17, k + 2)] - side[k] * .86)], fill=green(tone * .80), width=4)
        for i in range(5):
            x0, top = n * q.uniform(.25, .75), n * q.uniform(.10, .26); d.line([(n * .5, n * .9), ((n * .5 + x0) / 2, n * .5), (x0, top)], fill=green(.9), width=11)
            for k in range(9):
                x, y = x0 + q.normal(0, n * .028), top + k * n * .012 + q.uniform(0, n * .02); c = [(148, 92, 142), (176, 118, 158), (122, 80, 140)][k % 3]
                d.ellipse((x - 13, y - 9, x + 13, y + 24), fill=c + (255,))
    else:
        for i in range(46 if kind == 'lavender' else 34):
            x0 = n * (.5 + q.normal(0, .035)); a = q.normal(0, .34); far = n * q.uniform(.55, .93); x1, y1 = x0 + math.sin(a) * far, n - math.cos(a) * far
            d.line([(x0, n), ((x0 + x1) / 2 + q.normal(0, 14), (n + y1) / 2), (x1, y1)], fill=green(q.uniform(.7, 1.1)), width=6)
            if kind == 'lavender':
                for k in range(15):
                    t = k / 14 * .24; x, y = x1 + (x0 - x1) * t + q.normal(0, 7), y1 + (n - y1) * t; r0 = 8 + 8 * math.sin(min(1, k / 6) * 1.57)
                    d.ellipse((x - r0, y - r0 * .8, x + r0, y + r0 * .8), fill=tuple(int(v) for v in np.array([(118, 96, 158), (138, 112, 172), (98, 80, 138)][k % 3]) * q.uniform(.8, 1.1)) + (255,))
            else:
                for k in range(16):                      # feathery leaves
                    t = q.uniform(.15, .95); x, y = x0 + (x1 - x0) * t, n + (y1 - n) * t; b = q.uniform(0, 6.28); l = n * q.uniform(.02, .05); d.line([(x, y), (x + math.cos(b) * l, y + math.sin(b) * l)], fill=green(q.uniform(.7, 1.2)), width=4)
                r0 = n * q.uniform(.020, .030); flat = q.uniform(.55, .95); lean = q.uniform(0, 6.28); tone = q.uniform(.86, 1.04)
                # Single petals, each in the shade of the next, darker toward the heart. White is only what the light makes of them.
                for k in range(13):
                    b = lean + k / 13 * 6.283 + q.normal(0, .06); far = r0 * q.uniform(1.25, 1.5); c_, s_ = math.cos(b), math.sin(b); wide = r0 * .27
                    for step, colour in ((1.0, (118, 116, 104)), (.86, (176, 173, 160)), (.52, (190, 188, 176))):
                        t = np.linspace(0, 1, 9); h = np.sin(np.clip(t * .92 + .08, 0, 1) * math.pi) ** .55 * wide * step; o = (.30 + .70 * t) * far
                        up = np.stack([x1 + c_ * o - s_ * h, y1 + (s_ * o + c_ * h) * flat], 1); dn = np.stack([x1 + c_ * o + s_ * h, y1 + (s_ * o - c_ * h) * flat], 1)
                        d.polygon([tuple(p) for p in np.vstack([up, dn[::-1]])], fill=tuple(int(v * tone * (.93 if s_ > .2 else 1)) for v in colour) + (255,))
                for step, colour in ((.56, (124, 84, 22)), (.48, (176, 128, 32)), (.27, (206, 162, 52))):
                    d.ellipse((x1 - r0 * step, y1 - r0 * step * flat - r0 * .10, x1 + r0 * step, y1 + r0 * step * flat - r0 * .10), fill=colour + (255,))
    return im.resize((N, N), Image.LANCZOS)


def bundle(seed):
    """Stems tied at the top, hanging head down, and drier than they look."""
    q = np.random.default_rng(seed); K = 2; n = N * K
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(40):
        a = q.normal(0, .24); far = n * q.uniform(.55, .95); x1, y1 = n / 2 + math.sin(a) * far, n * .02 + math.cos(a) * far
        d.line([(n / 2 + q.normal(0, 9), 0), ((n / 2 + x1) / 2, y1 * .5), (x1, y1)], fill=tuple(int(v * q.uniform(.7, 1.1)) for v in (132, 114, 70)) + (255,), width=6)
    dry = [(132, 122, 74), (150, 132, 82), (112, 110, 66), (140, 108, 76)]
    for i in range(150):
        t = q.uniform(.22, 1) ** .8; a = q.normal(0, .25) * (.6 + .5 * t); leaf = leaves[q.integers(len(leaves))]; k = .20 * q.uniform(.6, 1.1) * n / leaf.height
        leaf = leaf.resize((max(4, int(leaf.width * k)), max(4, int(leaf.height * k))), Image.LANCZOS).rotate(180 + q.normal(0, 34), expand=True, resample=Image.BICUBIC)
        z = np.asarray(leaf, float); lum = (z[..., :3] @ LUMA)[..., None] / 92; z = np.dstack([np.clip(lum * np.array(dry[q.integers(4)]) * q.uniform(.6, 1.0), 0, 255), z[..., 3]])
        x, y = n / 2 + math.sin(a) * n * .92 * t, n * .03 + math.cos(a) * n * .88 * t; im.alpha_composite(Image.fromarray(z.astype(np.uint8), 'RGBA'), (int(max(0, min(n - leaf.width, x - leaf.width / 2))), int(max(0, min(n - leaf.height, y - leaf.height / 2)))))
    return im.resize((N, N), Image.LANCZOS)


sheet = Image.new('RGBA', (N * 4, N * 2))
GREEN = [(92, 104, 44), (104, 112, 50), (78, 94, 40), (120, 118, 54)]
cells = [twig(190, .20, .84, 3, GREEN), twig(120, .17, .86, 5, [(70, 88, 42), (84, 98, 48), (60, 76, 38), (108, 84, 44)], down=True), tuft(), weeds(), bundle(21), spray('lavender', 22), spray('chamomile', 23), spray('comfrey', 24)]
PLACE = [(0, 0), (1, 0), (0, 1), (1, 1), (2, 0), (3, 0), (2, 1), (3, 1)]      # column and row of each on the sheet
for i, im in enumerate(cells):
    # The colour of the leaves goes on beyond their edge, so that no dark line shows there.
    under = Image.new('RGBA', im.size, (78, 86, 40, 255))
    for k in (30, 12, 5, 2):
        b = np.asarray(im.convert('RGBa').filter(ImageFilter.GaussianBlur(k)).convert('RGBA'), float)
        q = np.clip(b[..., 3:] / 40, 0, 1)
        under = Image.fromarray(np.dstack([b[..., :3] * q + np.asarray(under, float)[..., :3] * (1 - q), np.full(im.size, 255)]).astype(np.uint8), 'RGBA')
    a = np.asarray(im, float); q = a[..., 3:] / 255
    a = np.dstack([a[..., :3] * q + np.asarray(under, float)[..., :3] * (1 - q), a[..., 3]])
    sheet.paste(Image.fromarray(a.astype(np.uint8), 'RGBA'), (PLACE[i][0] * N, PLACE[i][1] * N))
sheet.save(f'{OUT}/greens.colour.png')

# ---------------------------------------------------------------- six signs, painted long ago
W, H = 3072, 512
wood = np.asarray(Image.open(f'{OUT}/table.colour.png').convert('RGB').resize((1024, H)), float) / 255; wood = np.hstack([wood, wood[::-1], wood])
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
# Elsa: a sprig of comfrey, tied with a red thread.
g.rounded_rectangle((1024 + 26, 26, 1024 + 486, 486), 40, fill=255)
d.rounded_rectangle(((1024 + 44) * 2, 88, (1024 + 468) * 2, 936), 56, outline=IVORY, width=16)
d.line(at(1024, [(256, 440), (250, 330), (258, 200), (256, 96)]), fill=(92, 122, 60, 255), width=18, joint='curve')
for y, l, k in ((372, 150, 1), (372, 150, -1), (300, 138, 1), (300, 138, -1), (232, 112, 1), (232, 112, -1), (172, 78, 1), (172, 78, -1), (120, 46, 0)):
    t = np.linspace(0, 1, 14); way = np.array([k * .82, -.57]) if k else np.array([0, -1.0]); mid = np.array([254, y]) + np.outer(t * l, way) + np.outer(t ** 2 * l * .16, [0, 1.0 if k else 0]); side = np.array([-way[1], way[0]]) * (l * .24 * np.sin(np.clip(t * 1.05, 0, 1) * math.pi))[:, None]
    leaf = [tuple(p) for p in np.vstack([mid + side, (mid - side)[::-1]])]; d.polygon(at(1024, leaf), fill=(112, 148, 74, 255)); d.line(at(1024, leaf + leaf[:1]), fill=INK, width=8, joint='curve'); d.line(at(1024, [tuple(p) for p in mid]), fill=(168, 190, 120, 255), width=6)
for x, y in ((206, 116), (306, 112), (222, 92), (292, 88), (256, 74)):
    d.ellipse(((1024 + x - 13) * 2, (y - 11) * 2, (1024 + x + 13) * 2, (y + 17) * 2), fill=(170, 112, 160, 255), outline=INK, width=6)
d.line(at(1024, [(228, 404), (280, 396), (230, 388), (282, 380)]), fill=RED, width=16, joint='curve'); d.line(at(1024, [(280, 396), (322, 420), (330, 452)]), fill=RED, width=12, joint='curve')
# Marta: a duck, for reasons that the singer knows, and a tankard before it.
g.rounded_rectangle((1536 + 26, 26, 1536 + 486, 486), 40, fill=255)
d.rounded_rectangle(((1536 + 44) * 2, 88, (1536 + 468) * 2, 936), 56, outline=GOLD, width=16)
duck = [(96, 268), (120, 244), (152, 238), (158, 206), (150, 168), (166, 132), (204, 118), (240, 132), (252, 166), (240, 204), (246, 232), (300, 236), (356, 224), (420, 196), (424, 240), (396, 300), (344, 340), (270, 356), (196, 344), (150, 312), (128, 280)]
d.polygon(at(1536, duck), fill=(224, 208, 168, 255)); d.line(at(1536, duck + duck[:1]), fill=INK, width=14, joint='curve')
d.polygon(at(1536, [(156, 156), (104, 162), (92, 178), (112, 190), (152, 186)]), fill=GOLD); d.line(at(1536, [(156, 156), (104, 162), (92, 178), (112, 190), (152, 186)]), fill=INK, width=9, joint='curve')
d.ellipse(((1536 + 184) * 2, 148 * 2, (1536 + 200) * 2, 164 * 2), fill=INK); d.arc(((1536 + 236) * 2, 230 * 2, (1536 + 392) * 2, 330 * 2), 200, 350, fill=INK, width=10); d.arc(((1536 + 252) * 2, 256 * 2, (1536 + 372) * 2, 326 * 2), 200, 340, fill=(150, 126, 84, 255), width=8)
for x in (232, 292):
    d.line(at(1536, [(x, 354), (x + 4, 392), (x - 20, 398)]), fill=GOLD, width=13, joint='curve')
d.rounded_rectangle(((1536 + 338) * 2, 330 * 2, (1536 + 410) * 2, 430 * 2), 12, fill=(168, 160, 150, 255), outline=INK, width=11); d.arc(((1536 + 396) * 2, 346 * 2, (1536 + 446) * 2, 412 * 2), -90, 90, fill=INK, width=14)
for x in (344, 366, 388, 404):
    d.ellipse(((1536 + x - 16) * 2, 306 * 2, (1536 + x + 16) * 2, 340 * 2), fill=(238, 230, 208, 255), outline=INK, width=5)
# Tobias: the swan, of course, on dark water, with a star of light on his neck.
g.rounded_rectangle((2048 + 26, 26, 2048 + 486, 486), 40, fill=255)
d.rounded_rectangle(((2048 + 44) * 2, 88, (2048 + 468) * 2, 936), 56, outline=GOLD, width=16)
neck = [(168, 262), (140, 214), (150, 160), (192, 122), (232, 120), (250, 146), (236, 168), (212, 164), (190, 184), (190, 226), (216, 262)]
swan = [(96, 300), (120, 262), *neck, (260, 252), (322, 226), (380, 196), (420, 176), (404, 236), (410, 276), (376, 324), (312, 354), (214, 360), (140, 344)]
d.polygon(at(2048, swan), fill=(216, 232, 232, 255)); d.line(at(2048, swan + swan[:1]), fill=INK, width=13, joint='curve')
d.polygon(at(2048, [(248, 136), (286, 156), (282, 168), (240, 164)]), fill=(204, 112, 48, 255)); d.line(at(2048, [(248, 136), (286, 156), (282, 168), (240, 164)]), fill=INK, width=8, joint='curve'); d.ellipse(((2048 + 222) * 2, 134 * 2, (2048 + 234) * 2, 146 * 2), fill=INK)
for a, b, c_, e in ((214, 292, 330, 262), (236, 312, 356, 280), (262, 330, 372, 300)):
    d.line(at(2048, [(a, b), ((a + c_) / 2, b + 6), (c_, e)]), fill=(120, 164, 176, 255), width=10, joint='curve')
for y, x0_, x1_ in ((376, 92, 420), (402, 120, 392), (426, 160, 350)):
    d.line(at(2048, [(x0_ + i * (x1_ - x0_) / 16, y + 6 * math.sin(i * 1.4)) for i in range(17)]), fill=(96, 142, 156, 255), width=11, joint='curve')
for x, y, k in ((166, 178, 22), (404, 118, 24), (348, 150, 13)):
    d.polygon([((2048 + x + math.sin(i * math.pi / 4) * (k if i % 2 == 0 else k * .3)) * 2, (y - math.cos(i * math.pi / 4) * (k if i % 2 == 0 else k * .3)) * 2) for i in range(8)], fill=(246, 232, 180, 255))
# Rowan: her shears, open, and a thread that has gone through a needle.
g.rounded_rectangle((2560 + 26, 26, 2560 + 486, 486), 40, fill=255)
d.rounded_rectangle(((2560 + 44) * 2, 88, (2560 + 468) * 2, 936), 56, outline=IVORY, width=16)
for k in (-1, 1):
    blade = [(256 + k * 6, 318), (256 + k * 34, 300), (256 + k * 84, 150), (256 + k * 88, 100), (256 + k * 60, 140), (256 - k * 4, 286)]
    d.polygon(at(2560, blade), fill=(176, 176, 178, 255)); d.line(at(2560, blade + blade[:1]), fill=INK, width=9, joint='curve')
bow = [(256 + math.cos(a) * 62, 384 + math.sin(a) * 52) for a in np.linspace(-2.1, math.pi + 2.1 - math.pi * .0, 30)]
d.line(at(2560, bow), fill=INK, width=42, joint='curve'); d.line(at(2560, bow), fill=(150, 150, 154, 255), width=26, joint='curve')
d.line(at(2560, [(120, 420), (150, 330), (110, 250), (150, 180), (118, 116)]), fill=(88, 128, 176, 255), width=12, joint='curve')
d.line(at(2560, [(392, 420), (412, 116)]), fill=INK, width=17); d.line(at(2560, [(392, 420), (412, 116)]), fill=(206, 200, 186, 255), width=9); d.ellipse(((2560 + 405) * 2, 122 * 2, (2560 + 416) * 2, 152 * 2), fill=INK)
d.line(at(2560, [(410, 138), (440, 190), (424, 260), (444, 330), (430, 400)]), fill=RED, width=10, joint='curve')
paint = np.asarray(paint.resize((W, H), Image.LANCZOS), float) / 255
ground = np.asarray(ground.filter(ImageFilter.GaussianBlur(1)), float)[..., None] / 255
noise = np.asarray(Image.fromarray((r.random((H // 8, W // 8)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(3)), float) / 255
fine = np.asarray(Image.fromarray((r.random((H // 2, W // 2)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), float) / 255
grain = wood @ LUMA; grain = grain / grain.mean()
worn = np.clip((noise * .75 + fine * .35 + (grain - 1) * .7 - .66) * 6, 0, 1)[..., None]          # weather has taken the paint from the raised grain
back = np.array([[44, 62, 66], [92, 34, 26], [58, 40, 62], [40, 66, 48], [30, 52, 74], [84, 66, 30]])[np.arange(W) // 512][None] / 255 * (.75 + .3 * grain[..., None])
c = wood * .9 * (1 - ground) + back * ground
c = c * (1 - paint[..., 3:]) + paint[..., :3] * (.72 + .3 * grain[..., None]) * paint[..., 3:]
c = c * (1 - worn * .75) + wood * .85 * worn * .75
save('sign', 'colour', c)
