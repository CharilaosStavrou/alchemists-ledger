"""
Makes the alchemist. usage, inside Blender with MPFB installed: character.py -- <out folder>
Needs MAKEHUMAN (folder with the unpacked CC0 packs), ANIMATIONS (folder with the two Quaternius libraries), ORIGINALS, TEX.

Slots stay apart: every mesh is called slot/thing, and all of them share one skeleton.
"""
import glob, json, math, os, random, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bake_uv import charts, corners, pack
from kit import Piece, V, block, join, lathe, mnoise, noise3, sheet, smooth_profile, tube

OUT = sys.argv[sys.argv.index('--') + 1]
MH, UAL, TEX = os.environ['MAKEHUMAN'], os.environ['ANIMATIONS'], os.environ['TEX']
os.makedirs(OUT, exist_ok=True)
say = lambda *a: print('PERSON', *a, flush=True)
one = lambda pattern: glob.glob(f'{MH}/{pattern}')[0]

# ---------------------------------------------------------------- the person
macro = TargetService.get_default_macro_info_dict()
macro.update(gender=1.0, age=.57, muscle=.56, weight=.47, height=.52, proportions=.62)
macro['race'].update(caucasian=.85, african=.07, asian=.08)
human = HumanService.create_human(macro_detail_dict=macro, scale=.1, detailed_helpers=True, extra_vertex_groups=True)
rig = HumanService.add_builtin_rig(human, 'game_engine')


def wear(path, kind='Clothes'):
    before = set(bpy.data.objects)
    HumanService.add_mhclo_asset(one(path + '/*.mhclo'), human, asset_type=kind, subdiv_levels=0, material_type='GAMEENGINE')
    return next(o for o in bpy.data.objects if o not in before and o.type == 'MESH')


got = {
    'eyes': wear('makehuman_system_assets/eyes/high-poly', 'Eyes'),
    'brows': wear('makehuman_system_assets/eyebrows/eyebrow010', 'Eyebrows'),
    'lashes': wear('makehuman_system_assets/eyelashes/eyelashes01', 'Eyelashes'),
    'hair': wear('makehuman_system_assets/hair/short02', 'Hair'),
    'boots': wear('shoes01/clothes/toigo_ankle_boots_male'),
    'trousers': wear('pants01/clothes/toigo_wool_pants'),
    'robe': wear('suits02/clothes/donitz_monk_robe'),
    'hood': wear('suits02/clothes/donitz_monk_robe_hood_off'),
    'gloves': wear('gloves01/clothes/toigo_gloves_medium'),
}
bpy.context.view_layer.update()
BONES = [b.name for b in rig.data.bones]


class Skin:
    """A mesh in game space (the person faces +z here) with its weights."""

    def __init__(self, o, keep=None):
        for m in o.modifiers:
            if m.type == 'ARMATURE' or m.type == 'MASK' and m.name.startswith('Delete'):
                m.show_viewport = False
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = bpy.data.meshes.new_from_object(e)
        n = len(mesh.vertices)
        co = np.empty(n * 3); mesh.vertices.foreach_get('co', co)
        w = np.array(o.matrix_world)
        co = co.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3]
        self.v = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
        names = [g.name for g in o.vertex_groups]
        self.w = np.zeros((n, len(BONES)))
        for i, v in enumerate(mesh.vertices):
            for g in v.groups:
                if names[g.group] in BONES:
                    self.w[i, BONES.index(names[g.group])] += g.weight
        uv = np.empty(len(mesh.loops) * 2); mesh.uv_layers[0].data.foreach_get('uv', uv)
        self.p = Piece(self.v, [tuple(p.vertices) for p in mesh.polygons], uv.reshape(-1, 2))

    def only(self, vertex_ok, whole=True):
        p = self.p
        test = all if whole else any
        used_before = np.arange(len(p.v))
        which = [test(vertex_ok[i] for i in f) for f in p.f]
        used = sorted({i for f, ok in zip(p.f, which) if ok for i in f})
        p.keep(which)
        self.w = self.w[used]
        return self

    def group(self, pattern):
        return self.w[:, [i for i, b in enumerate(BONES) if re.fullmatch(pattern, b)]].sum(1)

    def parts(self):
        """A number for every vertex: which loose part it belongs to."""
        n = len(self.p.v)
        parent = list(range(n))

        def find(a):
            while parent[a] != a:
                parent[a] = parent[parent[a]]; a = parent[a]
            return a
        for f in self.p.f:
            for i in f[1:]:
                parent[find(i)] = find(f[0])
        return np.array([find(i) for i in range(n)])

    def copy(self):
        s = Skin.__new__(Skin); s.p = self.p.copy(); s.w = self.w.copy()
        return s


def follow(piece, source, soft=6):
    """Weights for a new piece, taken from the nearest points of what it lies on."""
    s = Skin.__new__(Skin); s.p = piece
    s.w = np.zeros((len(piece.v), len(BONES)))
    for i, v in enumerate(piece.v):
        d = np.linalg.norm(source.p.v - v, axis=1)
        near = np.argpartition(d, soft)[:soft]
        k = 1 / (d[near] + .004)
        s.w[i] = (source.w[near] * k[:, None]).sum(0) / k.sum()
    return s


def rigid(piece, bone):
    s = Skin.__new__(Skin); s.p = piece
    s.w = np.zeros((len(piece.v), len(BONES))); s.w[:, BONES.index(bone)] = 1
    return s


body = Skin(human)
FINGERS = r'(hand|index|middle|ring|pinky|thumb).*'
head_w, hand_w = body.group('head|neck_01'), body.group(FINGERS)
skin_head = body.copy().only((head_w > .35) | ((body.p.v[:, 1] > 1.42) & (np.abs(body.p.v[:, 0]) < .13)))
skin_hands = body.copy().only((hand_w > .3) | (body.group('lowerarm.*') > .85) & (np.abs(body.p.v[:, 0]) > .43))
ALL = {'body/head': (skin_head, 'skin'), 'body/hands': (skin_hands, 'skin')}

eyes = Skin(got['eyes'])
part = eyes.parts()
sizes = {k: np.ptp(eyes.p.v[part == k], axis=0).max() for k in set(part)}
ball = [k for k in sizes if sizes[k] <= np.median(list(sizes.values()))]
ALL['body/eyes'] = (eyes.copy().only(np.isin(part, ball)), 'eye')
for k, cell in (('hair', (0, 0, .5, 1)), ('brows', (.5, .5, .5, .5)), ('lashes', (.5, 0, .5, .5))):
    s = Skin(got[k])
    s.p.uv = np.clip(s.p.uv, .004, .996) * [cell[2], cell[3]] + [cell[0], cell[1]]
    ALL[f'body/{k}'] = (s, 'hair')
ALL['body/hair'][0].p.tint(.62)

# ---------------------------------------------------------------- gloves
g = Skin(got['gloves'])
g.only(np.abs(g.p.v[:, 0]) > .455)
g.p.uv *= 2.4
g.p.rough(.0011, 70, 3, 2).tint(.55)
ALL['gloves/leather'] = (g, 'leather')

# ---------------------------------------------------------------- outfit
robe = Skin(got['robe'])
part = robe.parts()
size = {k: (part == k).sum() for k in set(part)}
order = sorted(size, key=size.get, reverse=True)
cord = robe.copy().only(np.isin(part, [k for k in order if robe.p.v[part == k][:, 1].min() > .85 and robe.p.v[part == k][:, 1].max() < 1.1]))
robe.only(~np.isin(part, [k for k in order if robe.p.v[part == k][:, 1].min() > .85 and robe.p.v[part == k][:, 1].max() < 1.1]))
HEM = .285
skirt = robe.p.v[:, 1] < HEM + .3
# Taken up, not cut, so the hem keeps its seam and its folds.
floor_ = float(robe.p.v[:, 1].min())
robe.p.v[skirt, 1] = HEM + (robe.p.v[skirt, 1] - floor_) * .3 / (HEM + .3 - floor_)
# Darker where hands and floors touch it.
dirt = np.clip((robe.p.v[:, 1] - HEM) / .28, 0, 1)
robe.p.tint(.62 + .38 * dirt).tint(np.clip(1 + noise3(robe.p.v, 5, 3, 3) * .22, .7, 1.2))
ALL['outfit/robe'] = (robe, 'robe')
hood = Skin(got['hood'])
hood.p.tint(.9)
ALL['outfit/hood'] = (hood, 'robe')
boots = Skin(got['boots'])
boots.p.uv *= 1.6
bv = boots.p.v
boots.p.rough(.0016, 30, 3, 4)
# Worn at the toe and heel, wet and dark at the sole.
boots.p.tint(.42 + .5 * np.clip((bv[:, 1] - .012) / .09, 0, 1)).tint(np.clip(1 + noise3(bv, 14, 3, 6) * .35, .6, 1.25))
trousers = Skin(got['trousers']).only(np.array([v[1] < .4 for v in Skin(got['trousers']).p.v]))
trousers.p.uv *= 5
for side in (-1, 1):
    # Under the robe the legs of the trousers draw in, so they never show through it.
    leg = trousers.p.v[:, 0] * side > 0
    mid = trousers.p.v[leg].mean(0)
    pull = .45 * np.clip((trousers.p.v[leg, 1] - .23) / .07, 0, 1)
    for k in (0, 2):
        trousers.p.v[leg, k] -= (trousers.p.v[leg, k] - mid[k]) * pull
trousers.p.rough(.004, 16, 3, 3)
trousers.p.c = trousers.p.c * V([.20, .145, .10]) / .5
trousers.p.tint(.6 + .4 * np.clip((trousers.p.v[:, 1] - .1) / .15, 0, 1))
ALL['outfit/trousers'] = (trousers, 'wool')
# Leather straps, wound round the ankles.
straps = []
for side in (-1, 1):
    leg = np.vstack([boots.p.v, trousers.p.v]); leg = leg[leg[:, 0] * side > 0]
    for y, r_ in ((.118, .0048), (.140, .0044), (.166, .0044)):
        ring = leg[np.abs(leg[:, 1] - y) < .022]
        c_ = (ring.min(0) + ring.max(0)) / 2
        pts = []
        for a in np.linspace(0, math.tau, 21):
            d_ = np.hypot(ring[:, 0] - c_[0], ring[:, 2] - c_[2])
            da = np.abs(np.angle(np.exp(1j * (np.arctan2(ring[:, 0] - c_[0], ring[:, 2] - c_[2]) - a))))
            k = np.percentile(d_[da < .35], 92) if (da < .35).any() else np.median(d_)
            pts.append((c_[0] + math.sin(a) * (k + .0008), y + .007 * math.sin(a + side), c_[2] + math.cos(a) * (k + .0008)))
        band = tube(pts, r_, 8, .12, 60, cap=False)
        straps.append(band.tint(.55))
ALL['outfit/straps'] = (follow(join(straps), boots), 'leather')
ALL['outfit/boots'] = (boots, 'leather')

# The apron is cut from the shape of the robe itself, seen from the front.
torso = robe.copy().only(np.isin(robe.parts(), [max(set(robe.parts()), key=lambda k: (robe.parts() == k).sum())]))
tv = torso.p.v
axis_z = .03


def skirt_radius(a, y, out=.013):
    """How far the robe stands from the middle of the body, in direction a, at height y."""
    dy = np.abs(tv[:, 1] - y)
    ang = np.arctan2(tv[:, 0], tv[:, 2] - axis_z)
    da = np.abs(np.angle(np.exp(1j * (ang - a))))
    k = np.exp(-(dy / .026) ** 2 - (da / .13) ** 2)
    r = np.hypot(tv[:, 0], tv[:, 2] - axis_z)
    # Cloth lies on the highest folds.
    k = k * np.exp(r * 90)
    return (r * k).sum() / max(k.sum(), 1e-12) + out


def half_angle(y):
    if y > 1.05:
        t = np.clip((y - 1.05) / .22, 0, 1)
        return .98 - .46 * t ** .7
    return .98 + .12 * np.clip((1.05 - y) / .4, 0, 1)


bottom, top_ = .47, 1.29


def on_apron(s, t, out=.013):
    y = bottom + (top_ - bottom) * t
    a = (s * 2 - 1) * half_angle(y)
    r = skirt_radius(a, y, out)
    y += .012 * mnoise.noise(Vector((a * 3, 0, 4))) * (1 - t) - .02 * abs(s - .5) * (t < .02)
    return (math.sin(a) * r, y, math.cos(a) * r + axis_z)


front = sheet(30, 40, on_apron, lambda s, t: ((s - .5) * 1.7, t * 1.75))
front.v = front.v + front.normals() * (noise3(front.v, 7, 2, 5) * .004)[:, None]
back = front.copy().flip(); back.v = back.v - front.normals() * .0032
rim = []
n = 31
loop_ = [i for i in range(n)] + [n * j + n - 1 for j in range(1, 41)] + [40 * n + i for i in range(n - 2, -1, -1)] + [n * j for j in range(39, 0, -1)]
edge = Piece(np.vstack([front.v, back.v]), [(loop_[i], loop_[i - 1], loop_[i - 1] + len(front.v), loop_[i] + len(front.v)) for i in range(len(loop_))], np.tile([[0, 0], [.02, 0], [.02, .01], [0, .01]], (len(loop_), 1)))
leather = [front, back, edge]
# Stitching: a darker line inside the hem.
s_, t_ = np.tile(np.linspace(0, 1, 31), 41), np.repeat(np.linspace(0, 1, 41), 31)
border = np.minimum(np.minimum(s_, 1 - s_) * 1.2, np.minimum(t_, 1 - t_))
front.tint(np.where(border < .02, .72, 1.0)).tint(np.clip(1 + noise3(front.v, 6, 3, 8) * .4, .55, 1.2)).tint(.7 + .3 * np.clip((front.v[:, 1] - .45) / .35, 0, 1))
back.tint(.5)
# Neck strap, over the shoulders and behind the neck, on top of the cape.
whole = robe.p.v


def lift(x, z, y0):
    """The top of the cloth at this spot."""
    d = np.hypot(whole[:, 0] - x, whole[:, 2] - z)
    near = d < .028
    return whole[near][:, 1].max() if near.any() else y0


strap = []
for side in (-1, 1):
    a = V(on_apron(.5 + side * .47, .985, .018))
    path = [a, a + V([side * .004, .07, .0])]
    for k, z in enumerate(np.linspace(a[2] - .06, -.05, 6)):
        x = side * (abs(a[0]) * (1 - .1 * k / 5))
        path.append(V([x, lift(x, z, 1.45) + .006, z]))
    strap.append((path, side))
    band = tube(path, .0045, 8, .12, 26)
    mid = np.repeat(V([band.v[i * 8:(i + 1) * 8].mean(0) for i in range(27)]), 8, 0)
    wide = band.v[:27 * 8] - mid
    band.v[:27 * 8] = mid + wide * V([3.0, 1, 1])
    leather.append(band.tint(.75))
apron = follow(join(leather), torso)
ALL['outfit/apron'] = (apron, 'leather')
# The robe steps back under the apron, where nobody sees it, so a long step does not push it through.
q = robe.p.v
a_r = np.abs(np.arctan2(q[:, 0], q[:, 2] - axis_z))
under = np.clip((np.array([half_angle(y) for y in q[:, 1]]) - .1 - a_r) / .12, 0, 1) * np.clip((q[:, 1] - bottom + .05) / .05, 0, 1) * np.clip((top_ - .03 - q[:, 1]) / .05, 0, 1) * (q[:, 2] > .02)
q[:, [0, 2]] -= (q[:, [0, 2]] - [0, axis_z]) * (under * .016 / np.maximum(np.hypot(q[:, 0], q[:, 2] - axis_z), .05))[:, None]
# The cord goes round the apron, not under it.
c = cord.p.v
ang = np.arctan2(c[:, 0], c[:, 2] - axis_z)
push = np.clip((1.12 - np.abs(ang)) / .12, 0, 1)
r = np.hypot(c[:, 0], c[:, 2] - axis_z)
c[:, 0] *= 1 + push * .024 / r
c[:, 2] = axis_z + (c[:, 2] - axis_z) * (1 + push * .024 / r)
cord.p.uv = cord.p.uv * 6
ALL['outfit/cord'] = (cord, 'sackcloth')
# A pouch and two small vials at the hip.
hip = lambda a, y, out: (lambda r: (math.sin(a) * r, y, math.cos(a) * r + axis_z))(skirt_radius(a, y, out))
at = hip(1.32, .93, .035)
pouch = join([block((.12, .115, .055), .02, .018, .42, '', 4, .003), block((.126, .062, .066), .016, .018, .42, '', 5, .003).move((0, .03, .002)).tint(.82), block((.018, .03, .012), .004, .01, .3, '', 6, .001).move((0, .002, .036)).tint(.5)]).move(at, (0, 1.32, 0))
ALL['outfit/pouch'] = (rigid(pouch, 'pelvis'), 'leather')

# ---------------------------------------------------------------- the cap
skull = np.vstack([ALL['body/head'][0].p.v, ALL['body/hair'][0].p.v])
skull = skull[skull[:, 1] > 1.55]
cx, cz = 0.0, float((skull[:, 2].max() + skull[:, 2].min()) / 2)


def head_radius(a, y):
    ang = np.arctan2(skull[:, 0] - cx, skull[:, 2] - cz)
    da = np.abs(np.angle(np.exp(1j * (ang - a))))
    near = (da < .3) & (np.abs(skull[:, 1] - y) < .022)
    r = np.hypot(skull[:, 0] - cx, skull[:, 2] - cz)
    return np.percentile(r[near], 97) if near.sum() > 3 else .09


top_of_head = float(skull[:, 1].max())
FORE, NAPE = 1.696, 1.636
R_ = [[head_radius(-math.pi + i * math.tau / 48, (FORE + NAPE) / 2 + (FORE - NAPE) / 2 * math.cos(-math.pi + i * math.tau / 48) + h) for i in range(48)] for h in (0, .035)]
R_ = [np.convolve(np.tile(r, 3), np.ones(7) / 7, 'same')[48:96] for r in R_]


def rim_r(a, k):
    f = (a + math.pi) / math.tau * 48 % 48
    i = int(f)
    return R_[k][i] * (1 - f + i) + R_[k][(i + 1) % 48] * (f - i)


def cap(s, t):
    a = s * math.tau - math.pi
    base = (FORE + NAPE) / 2 + (FORE - NAPE) / 2 * math.cos(a)
    pleat = math.sin(a * 15 + 2.2 * math.sin(a * 2 + 1)) * .5 + mnoise.noise(Vector((math.cos(a) * 3, math.sin(a) * 3, 2)))
    slump = (.5 + .5 * math.cos(a - 2.2)) ** 1.4      # it falls back and to one side
    r0 = max(rim_r(a, 0), rim_r(a, 1)) + .002
    if t < .2:                                         # the rolled band
        u = t / .2 * math.pi * 1.2 - .4
        k = r0 + .009 * max(0, math.sin(u)) + .002
        return (cx + math.sin(a) * k, base + .016 - .016 * math.cos(u), cz + math.cos(a) * k)
    u = (t - .2) / .8
    full = .014 + .040 * slump
    fold = pleat * math.sin(math.pi * min(1, u * 1.15)) ** .7
    out = (r0 + .004 + full * math.sin(min(u / .3, 1) * math.pi / 2) + .0035 * fold) * math.cos(max(0, (u - .2) / .8) ** 1.25 * math.pi / 2)
    low, high = base + .030, top_of_head + .012
    y = low + (high - low) * math.sin(min(1, u * 1.12) * math.pi / 2) ** .9
    y += .004 * fold - slump * .030 * math.sin(math.pi * min(1, u * 1.1)) + .006 * mnoise.fractal(Vector((math.sin(a) * out * 16, u * 3, math.cos(a) * out * 16)), 1, 2, 3) * u
    return (cx + math.sin(a) * out + math.sin(2.2) * .016 * u, y, cz + math.cos(a) * out + math.cos(2.2) * .016 * u)


hat = sheet(84, 34, cap, lambda s, t: (s * 2.2, t * 1.1), closed_u=True)
if hat.normals()[84 * 12][2] * hat.v[84 * 12][2] < 0 and hat.normals()[84 * 12][0] * hat.v[84 * 12][0] <= 0:
    hat.flip()
q = hat.v
hat.tint(np.clip(1 + noise3(q, 12, 3, 5) * .28, .7, 1.2)).tint(np.where(np.arange(len(q)) // 84 < 8, .82, 1.0))
hat.c = hat.c * V([.15, .034, .030]) / .4
ALL['hat/cap'] = (rigid(hat, 'head'), 'wool')

# ---------------------------------------------------------------- spectacles
known = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=f"{os.environ['ORIGINALS']}/round_spectacles/round_spectacles.gltf")
bpy.context.view_layer.update()
specs = next(o for o in bpy.data.objects if o not in known and o.type == 'MESH')
eye = ALL['body/eyes'][0].p.v
eye_y, eye_z = float(eye[:, 1].mean()), float(eye[:, 2].max())
for want, name, ratio in ((0, 'hat/spectacles', .24), (1, 'hat/lenses', 1)):
    mesh = specs.data.copy()
    o = bpy.data.objects.new('t', mesh); bpy.context.scene.collection.objects.link(o); o.matrix_world = specs.matrix_world
    import bmesh
    bm = bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != want], context='FACES'); bm.to_mesh(mesh); bm.free()
    if ratio < 1:
        m = o.modifiers.new('less', 'DECIMATE'); m.ratio = ratio
    bpy.context.view_layer.update()
    s = Skin(o)
    s.p.v = s.p.v - V(SPEC0 if want else [0, 0, 0]) if want else s.p.v
    if not want:
        lo, hi = s.p.v.min(0), s.p.v.max(0)
        SPEC0 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]]
        s.p.v = s.p.v - V(SPEC0)
        k = .148 / (hi[0] - lo[0])
    s.p.move((0, eye_y - .006, eye_z + .019), (0, 0, 0), (k, k, k * .92))
    s.p.tint(V([.95, .82, .52]) if not want else V([1, 1, 1]))
    s.w = np.zeros((len(s.p.v), len(BONES))); s.w[:, BONES.index('head')] = 1
    ALL['body/' + name.split('/')[1]] = (s, 'copper' if not want else 'glass')

# ---------------------------------------------------------------- one skin picture, only what can be seen
both = join([skin_head.p, skin_hands.p])
pack([(skin_head.p, 1.0), (skin_hands.p, .42)], 1024)

# ---------------------------------------------------------------- back into Blender
for o in list(bpy.data.objects):
    if o is not rig:
        bpy.data.objects.remove(o)
SKIN_PICTURE = one('skins02/skins/jartur69_middleage*/*lighter.png')
made = {}
for name, (s, material) in ALL.items():
    p = s.p
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.stack([p.v[:, 0], -p.v[:, 2], p.v[:, 1]], 1).tolist(), [], p.f)
    mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', (p.new_uv if hasattr(p, 'new_uv') else p.uv).ravel())
    if hasattr(p, 'new_uv'):
        mesh.uv_layers.new(name='Old').data.foreach_set('uv', p.uv.ravel())
    col = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.hstack([np.clip(p.c, 0, 1), np.ones((len(p.c), 1))]).ravel())
    o = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(o)
    w = s.w.copy()
    # Four bones for each point is what the graphics card takes.
    cut = np.sort(w, axis=1)[:, -4][:, None]
    w[w < cut] = 0
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    for b, bone in enumerate(BONES):
        idx = np.nonzero(w[:, b] > .004)[0]
        if len(idx):
            g_ = o.vertex_groups.new(name=bone)
            for i in idx:
                g_.add([int(i)], float(w[i, b]), 'REPLACE')
    mesh.shade_smooth()
    if name in ('outfit/pouch', 'outfit/apron'):
        mesh.set_sharp_from_angle(angle=math.radians(60))
    o.parent = rig
    o.modifiers.new('rig', 'ARMATURE').object = rig
    m = bpy.data.materials.get(material + '!') or bpy.data.materials.new(material + '!')
    mesh.materials.append(m)
    made[name] = o
say({n: sum(len(f.vertices) - 2 for f in o.data.polygons) for n, o in made.items()})

# Paint the new skin picture from the old one.
scene = bpy.context.scene
scene.render.engine = 'CYCLES'; scene.cycles.samples = 4
paint = bpy.data.images.new('skin', 1024, 1024, alpha=False)
m = bpy.data.materials.new('paint'); m.use_nodes = True
t = m.node_tree; t.nodes.clear()
uvn, old, em, out_, tgt = (t.nodes.new(k) for k in ('ShaderNodeUVMap', 'ShaderNodeTexImage', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeTexImage'))
uvn.uv_map = 'Old'; old.image = bpy.data.images.load(SKIN_PICTURE); tgt.image = paint; t.nodes.active = tgt
t.links.new(uvn.outputs[0], old.inputs[0]); t.links.new(old.outputs[0], em.inputs[0]); t.links.new(em.outputs[0], out_.inputs[0])
bpy.ops.object.select_all(action='DESELECT')
for n in ('body/head', 'body/hands'):
    o = made[n]; o.data.materials[0] = m; o.select_set(True); bpy.context.view_layer.objects.active = o
    o.data.uv_layers.active = o.data.uv_layers['UVMap']
scene.render.bake.margin = 10
bpy.ops.object.bake(type='EMIT')
paint.filepath_raw = f'{OUT}/skin.png'; paint.file_format = 'PNG'; paint.save()
for n in ('body/head', 'body/hands'):
    made[n].data.materials[0] = bpy.data.materials['skin!']
    made[n].data.uv_layers.remove(made[n].data.uv_layers['Old'])

# ---------------------------------------------------------------- movement
SIDE = {'L': 'l', 'R': 'r'}


def godot(name):
    n = name.replace('DEF-', '')
    if n in ('hips', 'neck', 'head'):
        return {'hips': 'pelvis', 'neck': 'neck_01', 'head': 'head'}[n]
    if n.startswith('spine'):
        return f'spine_0{int(n[-1])}'
    m = re.fullmatch(r'(.+?)(?:\.0(\d))?\.([LR])', n)
    if not m:
        return None
    base = {'shoulder': 'clavicle', 'upper_arm': 'upperarm', 'forearm': 'lowerarm', 'shin': 'calf', 'toe': 'ball'}.get(m[1], m[1].replace('f_', ''))
    return f"{base}{'_0' + m[2] if m[2] else ''}_{SIDE[m[3]]}"


def rest_of(arm):
    w = np.array(arm.matrix_world.to_3x3()); w /= np.cbrt(np.linalg.det(w))
    return {b.name: w @ np.array(b.matrix_local.to_3x3()) for b in arm.data.bones}, {b.name: np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}


T_REST, T_HEAD = rest_of(rig)
ORDER = [b.name for b in rig.data.bones]
PARENT = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
NEXT = {'hand': 'middle_01', 'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot', 'clavicle': 'upperarm'}


def child(bone):
    base, side = bone.rsplit('_', 1) if bone[-2:] in ('_l', '_r') else (bone, '')
    if base in NEXT:
        return f'{NEXT[base]}_{side}'
    m = re.fullmatch(r'(index|middle|ring|pinky|thumb)_0([12])', base)
    return f'{m[1]}_0{int(m[2]) + 1}_{side}' if m else None


def between(a, b):
    a, b = Vector(a).normalized(), Vector(b).normalized()
    return np.array(a.rotation_difference(b).to_matrix())


def bring(path, wanted, rename=lambda n: n):
    known, acts = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    src = next(o for o in bpy.data.objects if o not in known and o.type == 'ARMATURE')
    names = {}
    for b in src.data.bones:
        n = rename(b.name)
        n = 'head' if n == 'Head' else n
        if n in T_REST:
            names[n] = b.name
    s_rest, s_head = rest_of(src)
    ref = {}
    for n in names:
        c_ = child(n)
        ref[n] = T_REST[n]
        if c_ and c_ in names:
            ref[n] = between(T_HEAD[c_] - T_HEAD[n], s_head[names[c_]] - s_head[names[n]]) @ T_REST[n]
    for f in list(names):
        m = re.fullmatch(r'(index|middle|ring|pinky|thumb)_03_([lr])', f)
        if m:       # The last joint of a finger follows the one before it.
            before = f'{m[1]}_02_{m[2]}'
            ref[f] = ref[before] @ T_REST[before].T @ T_REST[f]
    scale_ = T_HEAD['pelvis'][2] / s_head[names['pelvis']][2]
    actions = {a.name: a for a in bpy.data.actions if a not in acts}
    if not src.animation_data:
        src.animation_data_create()
    for t_ in list(src.animation_data.nla_tracks):
        src.animation_data.nla_tracks.remove(t_)
    for clip, (new, open_arms) in wanted.items():
        act = next(a for n, a in actions.items() if n == clip or n.startswith(clip + '_') or n.split('.')[0] == clip)
        src.animation_data.action = act
        if hasattr(src.animation_data, 'action_slot') and act.slots:
            src.animation_data.action_slot = act.slots[0]
        f0, f1 = (int(round(v)) for v in act.frame_range)
        done = bpy.data.actions.new(new)
        rig.animation_data_create(); rig.animation_data.action = done
        feet = []
        for f in range(f0, f1 + 1):
            scene.frame_set(f)
            w = np.array(src.matrix_world.to_3x3()); w /= np.cbrt(np.linalg.det(w))
            G = {}
            for n in ORDER:
                p = PARENT[n]
                base = (G[p] @ T_REST[p].T if p else np.eye(3)) @ T_REST[n]
                if n in names:
                    now = w @ np.array(src.pose.bones[names[n]].matrix.to_3x3())
                    now /= np.cbrt(np.linalg.det(now))
                    turn = now @ s_rest[names[n]].T
                    G[n] = turn @ ref[n]
                    side = {'_l': 1, '_r': -1}.get(n[-2:], 0)
                    if open_arms and n.startswith(('upperarm', 'lowerarm', 'hand')) or open_arms and re.match('index|middle|ring|pinky|thumb', n):
                        G[n] = np.array(Matrix.Rotation(-side * math.radians(open_arms), 3, 'Y')) @ G[n]
                else:
                    G[n] = base
                local = base.T @ G[n]
                pb = rig.pose.bones[n]
                pb.rotation_mode = 'QUATERNION'
                q_ = Matrix(local.tolist()).to_quaternion()
                if f > f0 and q_.dot(last[n]) < 0:
                    q_.negate()
                last = {**(last if f > f0 or n != ORDER[0] else {}), n: q_}
                pb.rotation_quaternion = q_
                pb.keyframe_insert('rotation_quaternion', frame=f - f0)
            at_ = np.array(src.matrix_world @ src.pose.bones[names['pelvis']].head)
            step = (at_ - s_head[names['pelvis']]) * scale_
            if new == 'idle':
                # The library stands ready to fight. An alchemist just stands: straighter legs, loose arms, open hands.
                step = step * [.5, .3, .3]
                for n in ORDER:
                    calm_ = .28 if n.startswith(('thigh', 'calf', 'foot', 'ball')) else .5 if n.startswith(('lowerarm', 'spine', 'pelvis')) else .35 if re.match('index|middle|ring|pinky|thumb', n) else None
                    if calm_:
                        q_ = Quaternion().slerp(rig.pose.bones[n].rotation_quaternion, calm_)
                        if n.startswith(('thigh', 'calf')):
                            q_ = Quaternion().slerp(rig.pose.bones[n].rotation_quaternion, calm_ + (.12 if n.endswith('_r') else 0))
                        rig.pose.bones[n].rotation_quaternion = q_
                        rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=f - f0)
            pb = rig.pose.bones['pelvis']
            pb.location = Vector(T_REST['pelvis'].T @ step)
            pb.keyframe_insert('location', frame=f - f0)
            feet.append([np.array(src.matrix_world @ src.pose.bones[names[f'foot_{s}']].head) * scale_ for s in 'lr'])
        feet = np.array(feet)
        # While a foot is on the ground it slides backward at the speed of the walk.
        fps = scene.render.fps
        v = np.diff(feet, axis=0) * fps
        down = feet[:-1, :, 2] < feet[:, :, 2].min() + .03
        speed = float(np.median(v[..., 1][down])) if down.any() else 0
        say(clip, '->', new, f'{(f1 - f0) / fps:.2f} s', f'natural speed {abs(speed):.2f} m/s')
        SPEEDS[new] = round(abs(speed), 2)
        track = rig.animation_data.nla_tracks.new(); track.name = new
        track.strips.new(new, 0, done)
        rig.animation_data.action = None
    for o in list(bpy.data.objects):
        if o not in known:
            bpy.data.objects.remove(o)


SPEEDS = {}
scene.render.fps = 30
bring(glob.glob(f'{UAL}/universal_animation_librarystandard/*/Godot/*.glb')[0], {'Idle_Loop': ('idle', 7), 'Walk_Loop': ('walk', 6), 'Jog_Fwd_Loop': ('jog', 6), 'PickUp_Table': ('pick', 0), 'Interact': ('use', 0)}, godot)
bring(glob.glob(f'{UAL}/universal_animation_library_2standard/*/Unreal-Godot/*.glb')[0], {'Walk_Carry_Loop': ('carry', 0)})


def poses(name, n):
    """n poses, evenly spread over one round of a clip."""
    act = bpy.data.actions[name]
    rig.animation_data.action = act
    if act.slots:
        rig.animation_data.action_slot = act.slots[0]
    end = act.frame_range[1]
    out = []
    for i in range(n):
        f = end * i / n
        scene.frame_set(int(f), subframe=f % 1)
        out.append(({b: rig.pose.bones[b].rotation_quaternion.copy() for b in ORDER}, rig.pose.bones['pelvis'].location.copy()))
    return out


# The game walks at 2.7 m/s: too fast for a stroll, too slow for a run. So a brisk walk, between the two.
for t_ in rig.animation_data.nla_tracks:
    t_.mute = True
N, SHARE = 35, .36
a_, b_ = poses('walk', N), poses('jog', N)
lead = lambda p: [q[0]['thigh_l'].rotation_difference(q[0]['thigh_r']).angle * (1 if (q[0]['thigh_l'].to_euler().x > q[0]['thigh_r'].to_euler().x) else -1) for q in p]
la, lb = np.array(lead(a_)), np.array(lead(b_))
shift = max(range(N), key=lambda k: float((la * np.roll(lb, -k)).sum()))
done = bpy.data.actions.new('stride')
rig.animation_data.action = done
for i in range(N + 1):
    (qa, pa), (qb, pb_) = a_[i % N], b_[(i + shift) % N]
    for b in ORDER:
        k = SHARE * (.45 if b.startswith(('spine', 'neck', 'head', 'clavicle', 'upperarm', 'lowerarm')) else 1)
        rig.pose.bones[b].rotation_quaternion = qa[b].slerp(qb[b], k)
        rig.pose.bones[b].keyframe_insert('rotation_quaternion', frame=i)
    rig.pose.bones['pelvis'].location = pa.lerp(pb_, SHARE)
    rig.pose.bones['pelvis'].keyframe_insert('location', frame=i)
SPEEDS['stride'] = round(SPEEDS['walk'] * (1 - SHARE) + SPEEDS['jog'] * SHARE, 2)
rig.animation_data.nla_tracks.remove(rig.animation_data.nla_tracks['jog'])
track = rig.animation_data.nla_tracks.new(); track.name = 'stride'; track.strips.new('stride', 0, done)
rig.animation_data.action = None
say('stride', SPEEDS['stride'], 'm/s, runs shifted by', shift)
json.dump({'speed': SPEEDS}, open(f'{OUT}/person.json', 'w'))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/person.blend')
for t_ in rig.animation_data.nla_tracks:
    t_.mute = False
bpy.ops.export_scene.gltf(filepath=f'{OUT}/person.raw.glb', export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_attributes=False, export_skins=True, export_morph=False, export_def_bones=False)
say('exported', os.path.getsize(f'{OUT}/person.raw.glb') // 1000, 'kB')
