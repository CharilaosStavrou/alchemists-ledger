"""
Models the workshop cat from nothing but numbers: round forms along a skeleton, melted into one skin, bound to its
bones, painted as a ginger tabby. The game moves the bones (src/world/cat) and grows the fur (src/world/cat/fur.ts).
usage: python3 art/cat.py <folder>     writes cat.json and fur.colour.png, which art/cat_pack.mjs packs for the game
needs: numpy scipy scikit-image fast-simplification xatlas pillow
"""
import json, os, sys
import numpy as np
from scipy import sparse
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import fast_simplification
import xatlas
from PIL import Image

V = lambda *a: np.array(a, np.float64)
STEP = .0017
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------- The skeleton. Standing, looking along +z, y is up, metres. Each bone: where it begins, and its parent.
SIDES = {'l': 1, 'r': -1}
BONES = {'root': (V(0, .222, -.095), None), 'pelvis': (V(0, .222, -.095), 'root'), 'spine1': (V(0, .228, -.050), 'pelvis'), 'spine2': (V(0, .230, .005), 'spine1'), 'chest': (V(0, .226, .060), 'spine2'),
         'neck': (V(0, .246, .118), 'chest'), 'head': (V(0, .288, .160), 'neck'), 'jaw': (V(0, .283, .205), 'head')}
TAIL = [V(0, .238, -.158), V(0, .238, -.198), V(0, .229, -.238), V(0, .216, -.277), V(0, .204, -.316), V(0, .197, -.355), V(0, .195, -.394), V(0, .197, -.430)]
for i, p in enumerate(TAIL[:-1]):
    BONES[f'tail{i + 1}'] = (p, f'tail{i}' if i else 'pelvis')
for s, k in SIDES.items():
    BONES |= {f'ear_{s}': (V(.024 * k, .338, .196), 'head'),
              f'scapula_{s}': (V(.026 * k, .262, .082), 'chest'), f'upperarm_{s}': (V(.041 * k, .190, .118), f'scapula_{s}'), f'forearm_{s}': (V(.042 * k, .128, .080), f'upperarm_{s}'), f'hand_{s}': (V(.040 * k, .042, .096), f'forearm_{s}'), f'fingers_{s}': (V(.040 * k, .014, .112), f'hand_{s}'),
              f'thigh_{s}': (V(.034 * k, .205, -.122), 'pelvis'), f'shin_{s}': (V(.046 * k, .134, -.078), f'thigh_{s}'), f'foot_{s}': (V(.041 * k, .074, -.158), f'shin_{s}'), f'toes_{s}': (V(.041 * k, .015, -.136), f'foot_{s}')}
NAMES = list(BONES)

# ---------- Distance to round forms. Each belongs to a bone.
FORMS = []      # (bone, function, how softly it melts into the rest)
def ball(bone, c, r, k=.016):
    c, r = V(*c), np.broadcast_to(V(*np.atleast_1d(r)), 3)
    m = r.min()
    def f(p):
        q = (p - c) / r
        l = np.linalg.norm(q, axis=-1)
        return (l - 1) * np.clip(l * m, m * .4, None) / np.maximum(l, .3)
    FORMS.append((bone, f, k))
def limb(bone, a, b, ra, rb, k=.012, flat=(1, 1, 1)):
    a, b, flat = V(*a), V(*b), V(*flat)
    def f(p):
        q, u = (p - a) / flat, (b - a) / flat
        t = np.clip((q @ u) / (u @ u), 0, 1)
        return np.linalg.norm(q - t[..., None] * u, axis=-1) - (ra + (rb - ra) * t)
    FORMS.append((bone, f, k))
at = lambda n: BONES[n][0]

# Trunk: a deep chest, a broad back, a round rump, and the loose skin that every grown cat has under its belly.
# A kitten is a large head on a thin body. So the head stays as it is, and everything behind it is strong.
ball('chest', (0, .212, .066), (.0555, .0660, .066), .03)
ball('chest', (0, .206, .102), (.0440, .0510, .043), .03)
ball('spine2', (0, .214, .010), (.0560, .0600, .064), .03)
ball('spine1', (0, .216, -.045), (.0540, .0560, .060), .03)
ball('pelvis', (0, .218, -.104), (.0530, .0550, .056), .03)
ball('pelvis', (0, .225, -.146), (.0370, .0390, .033), .02)
ball('spine1', (0, .168, -.040), (.0310, .0210, .062), .03)
limb('neck', (0, .236, .104), (0, .287, .168), .0450, .0360, .026)
# Head.
ball('head', (0, .3040, .1960), (.0440, .0390, .0430), .014)
for k in SIDES.values():
    ball('head', (.0220 * k, .2910, .2130), (.0225, .0200, .0215), .012)
    ball('head', (.0165 * k, .3190, .2210), (.0130, .0110, .0110), .010)
    ball('head', (.0084 * k, .2850, .2430), (.0108, .0092, .0110), .006)
limb('head', (0, .3140, .2210), (0, .2985, .2465), .0125, .0072, .010)
ball('jaw', (0, .2755, .2320), (.0125, .0082, .0135), .006)
limb('jaw', (0, .2780, .2050), (0, .2760, .2300), .0160, .0090, .010)
def ear(bone, k):
    base, tip = V(.0265 * k, .3290, .1930), V(.0405 * k, .3760, .1930)
    up = (tip - base) / np.linalg.norm(tip - base); face = V(.30 * k, .10, 1.0); face -= up * (face @ up); face /= np.linalg.norm(face); side = np.cross(up, face); high = np.linalg.norm(tip - base)
    def f(p):
        q = p - base; y, x, z = q @ up, q @ side, q @ face
        t = np.clip(y / high, 0, 1)
        wide = .0218 * (1 - t ** 1.6) + .0012
        shell = np.sqrt((x / np.maximum(wide, 1e-4)) ** 2 + ((z + .0055 * (1 - (x / np.maximum(wide, 1e-4)) ** 2) * (1 - t * .6)) / .0042) ** 2)
        d = np.maximum((shell - 1) * .0030, np.maximum(y - high, -.012 - y))
        # Far away it has to know that it is far, or it would claim points of the neck.
        return np.maximum(d, np.linalg.norm(q - np.clip(y, 0, high)[..., None] * up, axis=-1) - .024)
    FORMS.append((bone, f, .006))
for s, k in SIDES.items():
    ear(f'ear_{s}', k)
    x = lambda n: at(f'{n}_{s}')
    # Foreleg.
    ball(f'scapula_{s}', (.0385 * k, .220, .092), (.0200, .0470, .0330), .018)
    limb(f'upperarm_{s}', x('upperarm') + V(-.004 * k, .008, 0), x('forearm'), .0265, .0180, .014)
    limb(f'forearm_{s}', x('forearm'), x('hand'), .0176, .0116, .010)
    limb(f'hand_{s}', x('hand'), x('fingers') + V(0, .001, -.004), .0106, .0112, .008)
    ball(f'fingers_{s}', x('fingers') + V(0, -.001, .006), (.0148, .0105, .0165), .006)
    for j, (dx, dz) in enumerate(((-.0092, .0150), (-.0034, .0195), (.0034, .0195), (.0092, .0150))):
        ball(f'fingers_{s}', x('fingers') + V(dx, -.0040, dz), (.0050, .0062, .0078), .0025)
    # Hind leg: a big thigh, a thin hock.
    ball(f'thigh_{s}', (.0385 * k, .183, -.106), (.0250, .0500, .0440), .018)
    limb(f'thigh_{s}', x('thigh'), x('shin'), .0335, .0225, .016)
    limb(f'shin_{s}', x('shin'), x('foot'), .0208, .0114, .012)
    limb(f'foot_{s}', x('foot'), x('toes') + V(0, .002, -.004), .0104, .0108, .008)
    ball(f'toes_{s}', x('toes') + V(0, -.002, .006), (.0142, .0100, .0170), .006)
    for j, (dx, dz) in enumerate(((-.0088, .0150), (-.0032, .0190), (.0032, .0190), (.0088, .0150))):
        ball(f'toes_{s}', x('toes') + V(dx, -.0048, dz), (.0048, .0058, .0074), .0025)
for i in range(7):
    limb(f'tail{i + 1}', TAIL[i], TAIL[i + 1], .0148 - i * .00060, .0148 - (i + 1) * .00060, .010 if i else .02)

EYES = {s: V(.0180 * k, .3080, .2248) for s, k in SIDES.items()}
EYE = .0112
# Which way each eye looks: a little outward and up, its outer corner higher. The game builds the eyeball the same way.
TURN = (-.10, .30, .17)
def eye_frame(k):
    a, b, c = TURN[0], TURN[1] * k, TURN[2] * k
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]); ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]]); rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return ry @ rx @ rz
def lids(p, s):
    """How far outside the opening of the lids a point lies, looking straight at the eye. Below 0 is inside."""
    q = (p - EYES[s]) @ eye_frame(SIDES[s])
    u, v_ = q[..., 0] / .0101, q[..., 1]
    bow = np.clip(1 - u * u, 0, 1) ** .72
    return np.where(np.abs(u) < 1, np.maximum(v_ - .0060 * bow, -v_ - .0070 * bow), np.hypot((np.abs(u) - 1) * .0101, v_)), q[..., 2]

def field(p):
    """Everything melted together, one after another. Keeps how near each form is, for the bones."""
    d = None
    near = np.empty((len(FORMS), *p.shape[:-1]), np.float32)
    for i, (_, f, k) in enumerate(FORMS):
        e = near[i] = f(p)
        if d is None:
            d = e; continue
        h = np.clip(.5 + .5 * (d - e) / k, 0, 1)
        d = d * (1 - h) + e * h - k * h * (1 - h)
    # Lids bulge over the eyeballs, and open in an almond.
    for s, c in EYES.items():
        r = np.linalg.norm(p - c, axis=-1)
        e = r - (EYE + .0014)
        h = np.clip(.5 + .5 * (d - e) / .005, 0, 1); d = d * (1 - h) + e * h - .005 * h * (1 - h)
        gap, front = lids(p, s)
        d = np.maximum(d, -np.maximum(np.maximum(gap, -front), r - EYE * 1.5))
    return d, near

low, high = V(-.075, -.006, -.46), V(.075, .40, .275)
n = np.ceil((high - low) / STEP).astype(int)
axes = [low[i] + np.arange(n[i]) * STEP for i in range(3)]
# First roughly, then finely, and only where the skin can be.
grid = np.empty(tuple(n), np.float32)
CELL = 8
for i in range(0, n[0], CELL):
    for j in range(0, n[1], CELL):
        for k in range(0, n[2], CELL):
            box = [axes[a][q:q + CELL] for a, q in enumerate((i, j, k))]
            middle = field(V(*(b.mean() for b in box))[None])[0][0]
            if abs(middle) > .022:
                grid[i:i + CELL, j:j + CELL, k:k + CELL] = middle
            else:
                grid[i:i + CELL, j:j + CELL, k:k + CELL] = field(np.stack(np.meshgrid(*box, indexing='ij'), -1))[0]
v, f, _, _ = marching_cubes(grid, 0)
v = v * STEP + low
print('CAT', len(v), 'points before thinning')

# Fewer points where it is plain, many on the face and the paws: those are blown up before thinning, and shrunk again after.
FACE = V(0, .303, .225)
def swell(p, back=False):
    """Everything near the nose grows, softly fading out, so slowly that no two places swap. Turned round by trying."""
    r = np.linalg.norm(p - FACE, axis=1)
    grow = lambda r: r * (1 + 1.1 * (1 - smooth(r, .03, .45)))
    if back:
        table = np.linspace(0, .8, 8001); r0 = np.interp(r, grow(table), table)
        return FACE + (p - FACE) * (r0 / np.maximum(r, 1e-9))[:, None]
    return FACE + (p - FACE) * (grow(r) / np.maximum(r, 1e-9))[:, None]
fine, fine_f = v, f
v, f = fast_simplification.simplify(swell(fine).astype(np.float32), fine_f.astype(np.int32), 1 - .058)
v = swell(v.astype(np.float64), True)
# Pull every point exactly onto the skin again, and take the normal from the same field.
def slope(p, e=.0006):
    g = np.stack([field(p + V(*(e if j == i else 0 for j in range(3))))[0] - field(p - V(*(e if j == i else 0 for j in range(3))))[0] for i in range(3)], -1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)
for _ in range(2):
    v -= slope(v) * field(v)[0][:, None]
atlas = xatlas.Atlas(); atlas.add_mesh(v.astype(np.float32), f.astype(np.uint32), slope(v).astype(np.float32))
charts = xatlas.ChartOptions(); charts.max_cost = 14; charts.normal_deviation_weight = 1.0; charts.roundness_weight = .01; charts.max_iterations = 3
pack = xatlas.PackOptions(); pack.resolution = 1024; pack.padding = 4; pack.bilinear = True
atlas.generate(charts, pack)
corner, f, uv = atlas[0]
v = v[corner]

# ---------- Bones: every point starts with the form it lies nearest to, then the weights run into each other over the skin.
near = field(fine)[1]
order = [NAMES.index(b) for b, _, _ in FORMS]
w = np.zeros((len(fine), len(NAMES)))
soft = np.exp(-(near - near.min(0)) / .0035)
for i, b in enumerate(order):
    w[:, b] += soft[i]
w /= w.sum(1, keepdims=True)
e = np.concatenate([fine_f[:, [0, 1]], fine_f[:, [1, 2]], fine_f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
length = np.linalg.norm(fine[e[:, 0]] - fine[e[:, 1]], axis=1)
A = sparse.csr_matrix((1 / np.maximum(length, 1e-4), (e[:, 0], e[:, 1])), shape=(len(fine),) * 2)
A = sparse.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
head = np.isin(np.array(NAMES), ['head', 'jaw', 'ear_l', 'ear_r'])
stiff = smooth(w[:, head].sum(1), .35, .8)[:, None]
for i in range(150):
    w = w * (.5 + .5 * stiff) + (A @ w) * (.5 - .5 * stiff)
# The jaw and the ears stay sharp: they were left alone above, and melt only a little.
for i in range(12):
    w = w * .5 + (A @ w) * .5

known = cKDTree(fine)
def bones_of(p):
    far, i = known.query(p, k=4)
    k = 1 / (far + 1e-5)
    return (w_fine[i] * (k / k.sum(1, keepdims=True))[..., None]).sum(1)
w_fine = w

# ---------- The coat.
rng = np.random.default_rng(3)
lattice = rng.random((24, 24, 24))
def noise(p, size):
    q = p / size + 50; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); out = 0
    for c in np.ndindex(2, 2, 2):
        out = out + lattice[tuple(((i + c) % 24).T)] * np.prod(np.where(np.array(c), t, 1 - t), -1)
    return out * 2 - 1
def coat(p, n3, w):
    """Colour, length and direction of the fur at any point of the skin."""
    x, y, z = p.T
    ax = np.abs(x)
    bone = lambda *names: w[:, [NAMES.index(q) for q in names]].sum(1)
    both = lambda q: (f'{q}_l', f'{q}_r')
    tail = bone(*(f'tail{i}' for i in range(1, 8))); face = bone('head', 'jaw', *both('ear')); fore = bone(*both('upperarm'), *both('forearm'), *both('hand'), *both('fingers')); hind = bone(*both('thigh'), *both('shin'), *both('foot'), *both('toes')); paws = bone(*both('fingers'), *both('toes'))
    warp = noise(p, .035) * .6 + noise(p, .015) * .4
    ginger, brown, cream = V(.56, .235, .068), V(.215, .075, .022), V(.84, .71, .53)
    c = ginger * (1 + .14 * noise(p, .011))[:, None] * (.88 + .8 * np.clip(y - .10, 0, .2))[:, None]
    trunk = np.clip(1 - tail - face - fore - hind * .5, 0, 1)
    # Bands down the flanks from a dark line along the spine, rings round legs and tail, an M on the brow.
    band = smooth(np.sin((z + .30 * (y - .22) * np.sign(z + .02)) * 128 + warp * 2.4), .05, .75) * smooth(y, .165, .205)
    line = smooth(1 - ax / (.010 + .004 * warp), 0, .8) * smooth(n3[:, 1], .4, .9)
    rings = smooth(np.sin(z * 118 + warp * 1.2), .0, .7)
    legs = smooth(np.sin(y * 150 + warp * 1.6 + z * 20), .25, .85) * smooth(y, .045, .075)
    high_ = smooth(y, .318, .330)
    M = smooth(np.sin(ax * 520 + warp * .8 - .6), .1, .8) * high_ * smooth(z, .165, .19) * (1 - smooth(ax, .018, .026))
    cheek = smooth(np.sin((y - (ax - .02) * .55) * 420 + warp * 1.4), .35, .9) * smooth(ax, .026, .036) * smooth(z, .165, .19) * (1 - smooth(y, .312, .322))
    nape = smooth(np.sin(ax * 430 + .4), .2, .8) * smooth(-z, -.19, -.165) * high_
    dark = np.clip(np.maximum.reduce([band * trunk * .85, line * trunk, rings * tail, legs * np.clip(fore + hind, 0, 1) * .75, np.maximum.reduce([M, cheek * .9, nape * .7]) * face]), 0, 1)
    dark = np.maximum(dark, smooth(-z, .405, .425) * tail)
    c = c * (1 - dark[:, None] * .86) + brown * dark[:, None] * .86
    # Cream: chin and muzzle, chest, belly, four socks.
    muzzle = np.exp(-(ax / .0165) ** 4) * smooth(z, .224, .236) * (1 - smooth(y, .2935, .2995)) * face
    chin = smooth(.2830 - y, 0, .006) * smooth(z, .185, .205) * face
    bib = smooth(n3[:, 2], .25, .75) * smooth(z, .10, .125) * (1 - smooth(y, .262, .285)) * (1 - smooth(ax, .018, .036)) * (1 - face) * (1 - fore * .7)
    belly = smooth(-n3[:, 1], .45, .9) * trunk * smooth(y, .10, .14)
    socks = np.maximum(paws, smooth(.036 - y, 0, .012))
    open_ = [lids(p, s) for s in SIDES]
    rims = np.min([np.where(f_ > 0, np.abs(g), 1) for g, f_ in open_], 0); inside = np.min([np.where(f_ > 0, g, 1) for g, f_ in open_], 0)
    pale = np.clip(np.maximum.reduce([muzzle, chin, bib, belly * .8, socks, .45 * smooth(.0062 - rims, 0, .0035) * face]) + warp * .10, 0, 1)
    c = c * (1 - pale[:, None]) + cream * pale[:, None]
    ear_ = bone(*both('ear')); inner = ear_ * smooth(n3[:, 2], .15, .6) * smooth(z, .186, .192)
    c = c * (1 - .75 * inner[:, None]) + V(.66, .36, .29) * .75 * inner[:, None]
    edge = ear_ * smooth(y, .365, .375); c = c * (1 - .5 * edge[:, None])
    # Nose, the lines from it to the mouth, and the dark rim of the eyes.
    nose = np.exp(-(np.maximum(ax - .0022, 0) / .0030) ** 2 - ((y - .2950) / .0034) ** 2) * smooth(z, .245, .2495)
    c = c * (1 - nose[:, None]) + V(.55, .235, .190) * nose[:, None]
    mouth = np.exp(-(ax / .0011) ** 2) * smooth(.2915 - y, 0, .002) * smooth(y - .2795, 0, .002) * smooth(z, .238, .246)
    lip = np.exp(-((y - (.2800 - ax * .20 + (ax * 14) ** 2 * .02)) / .0011) ** 2) * smooth(z, .222, .234) * (1 - smooth(ax, .014, .018)) * face
    rim = np.maximum(smooth(.0017 - rims, 0, .0010), smooth(-inside, -.0004, .0004)) * face
    deep = np.clip(np.maximum.reduce([mouth * .75, lip * .7, rim * .92]), 0, 1)
    c = c * (1 - deep[:, None]) + V(.055, .028, .018) * deep[:, None]
    # Skin folds are darker: does the skin rise again a little way off?
    reach = p + n3 * .007
    hollow = np.clip(1 - field(reach)[0] / .007, 0, 1)
    c *= (1 - .75 * hollow)[:, None]

    # ---------- Fur: how long, and which way it lies. Back along the body, down the legs, out over the cheeks.
    long_ = .0135 - .0070 * face - .0062 * np.clip(fore + hind * .55, 0, 1) - .0040 * paws + .0050 * bib + .0035 * belly + .0025 * tail
    long_ += .0055 * face * smooth(ax, .030, .040) * smooth(.312 - y, 0, .02) * smooth(.225 - z, 0, .03)
    long_ *= (1 - .97 * np.clip(nose + rim * 1.2 + inner * .55 + ear_ * .35, 0, 1)) * (1 - .62 * smooth(z, .222, .240) * face) * (1 - .5 * smooth(.030 - y, 0, .015))
    long_ = np.clip(long_, .0006, .022)
    way = np.zeros_like(p)
    way += (trunk + tail)[:, None] * V(0, -.18, -1)
    way += np.clip(fore + hind, 0, 1)[:, None] * V(0, -1, -.25)
    centre = V(0, .292, .245)
    out = p - centre; out /= np.linalg.norm(out, axis=1, keepdims=True)
    way += face[:, None] * (out + V(0, -.10, -.25))
    way -= n3 * (way * n3).sum(1, keepdims=True)
    way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-6)
    return np.clip(c, 0, 1), long_, way

n3 = slope(v)
w = bones_of(v)
_, long_, way = coat(v, n3, w)

# The coat is painted on a picture: for every pixel, the place on the skin that it covers.
SIZE = 1024
px = np.zeros((SIZE, SIZE, 3)); done = np.zeros((SIZE, SIZE), bool)
where, places = [], []
for tri in f:
    t = uv[tri] * SIZE - .5
    lo, hi = np.floor(t.min(0)).astype(int) - 1, np.ceil(t.max(0)).astype(int) + 2
    X, Y = np.meshgrid(np.arange(max(lo[0], 0), min(hi[0], SIZE)), np.arange(max(lo[1], 0), min(hi[1], SIZE)))
    d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
    if abs(d) < 1e-9: continue
    a_ = ((t[1, 1] - t[2, 1]) * (X - t[2, 0]) + (t[2, 0] - t[1, 0]) * (Y - t[2, 1])) / d
    b_ = ((t[2, 1] - t[0, 1]) * (X - t[2, 0]) + (t[0, 0] - t[2, 0]) * (Y - t[2, 1])) / d
    k = np.stack([a_, b_, 1 - a_ - b_], -1)
    ok = (k > -.02 / 1).all(-1)
    where.append(np.stack([Y[ok], X[ok]], 1)); places.append(k[ok] @ v[tri])
where, places = np.concatenate(where), np.concatenate(places)
for i in range(0, len(places), 60000):
    q = places[i:i + 60000].copy(); q -= slope(q) * field(q)[0][:, None]
    j = where[i:i + 60000]
    px[j[:, 0], j[:, 1]] = coat(q, slope(q), bones_of(q))[0]; done[j[:, 0], j[:, 1]] = True
# Run over the edges, so that no seam shows when the picture is made smaller.
for _ in range(10):
    grow = np.zeros_like(px); count = np.zeros(done.shape)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
        m = np.roll(done, (dy, dx), (0, 1)); grow += np.roll(px, (dy, dx), (0, 1)) * m[..., None]; count += m
    new = ~done & (count > 0); px[new] = grow[new] / count[new][:, None]; done |= new
os.makedirs(sys.argv[1], exist_ok=True)
srgb = np.where(px <= .0031308, px * 12.92, 1.055 * np.maximum(px, 1e-9) ** (1 / 2.4) - .055)
Image.fromarray((np.clip(srgb, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{sys.argv[1]}/fur.colour.png')

# Four bones for each point.
pick = np.argsort(-w, 1)[:, :4]
ww = np.take_along_axis(w, pick, 1); ww[ww < .004] = 0; ww /= ww.sum(1, keepdims=True)
json.dump({'bones': [{'name': b, 'at': at(b).tolist(), 'parent': BONES[b][1]} for b in NAMES], 'tailEnd': TAIL[-1].tolist(), 'eyes': {s: q.tolist() for s, q in EYES.items()}, 'eye': EYE, 'turn': TURN,
           'position': v.round(5).ravel().tolist(), 'normal': n3.round(4).ravel().tolist(), 'uv': uv.round(5).ravel().tolist(), 'fur': np.concatenate([way * (long_ / .022)[:, None]], 1).round(4).ravel().tolist(), 'long': (long_ / .022).round(4).tolist(),
           'joints': pick.ravel().tolist(), 'weights': ww.round(4).ravel().tolist(), 'index': f.astype(int).ravel().tolist()}, open(f'{sys.argv[1]}/cat.json', 'w'))
print('CAT', len(v), 'points', len(f), 'faces, fur up to', long_.max().round(4))
