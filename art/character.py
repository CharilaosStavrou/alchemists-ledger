"""
Makes the alchemist. usage, inside Blender with MPFB installed: character.py -- <out folder>
Needs MAKEHUMAN (folder with the unpacked CC0 packs), ANIMATIONS (folder with the two Quaternius libraries), ORIGINALS, TEX.

Slots stay apart: every mesh is called slot/thing, and all of them share one skeleton.
"""
import glob, json, math, os, pickle, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bake_uv import pack
from kit import Piece, V, block, join, lathe, mnoise, noise3, sheet, tube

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
    for i, v in enumerate(getattr(piece, 'at', piece.v)):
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

# ---------------------------------------------------------------- helpers for sewing
def tree_of(*pieces):
    """What a ray or a stitch can touch."""
    p = join([q.copy() for q in pieces])
    return BVHTree.FromPolygons([tuple(v) for v in p.v], p.f), p


def outside(tree, start, way, far=1.0):
    """The outermost point of a surface, seen from far away along `way` back toward `start`."""
    start, way = Vector(start), Vector(way).normalized()
    hit = tree.ray_cast(start + way * far, -way, far)
    return hit[0] if hit[0] else None


def blurred(a, times, wrap=False):
    """Calms a grid of numbers, rows by columns."""
    for _ in range(times):
        q = np.pad(a, 1, mode='edge')
        if wrap:
            q[1:-1, 0], q[1:-1, -1] = a[:, -1], a[:, 0]
        a = (q[1:-1, 1:-1] * 4 + q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 8
    return a


def sewn_up(pieces):
    """One garment from many pieces. The inside of a cloth moves exactly like its outside, so it never shows through."""
    p = join(pieces)
    p.at = np.concatenate([getattr(q, 'at', q.v) for q in pieces])
    return p


def cloth_of(front, thick, border):
    """Gives a sheet its other side and an edge. border lists the points round it, in order."""
    back = front.copy().flip()
    back.v = back.v - front.normals() * thick
    n = len(front.v)
    faces = [(border[i], border[i - 1], border[i - 1] + n, border[i] + n) for i in range(len(border))]
    uv = np.concatenate([[front_uv[border[i]], front_uv[border[i - 1]], front_uv[border[i - 1]] + V([.004, .004]), front_uv[border[i]] + V([.004, .004])] for front_uv in (point_uv(front),) for i in range(len(border))])
    edge = Piece(np.vstack([front.v, back.v]), faces, uv, np.vstack([front.c, front.c]) * .8)
    back.at, edge.at = front.v.copy(), np.vstack([front.v, front.v])
    return [front, back.tint(.55), edge]


def point_uv(p):
    out, at = np.zeros((len(p.v), 2)), 0
    for f in p.f:
        for k, i in enumerate(f):
            out[i] = p.uv[at + k]
        at += len(f)
    return out


def thread(path, r, tint=(1.7, 1.45, 1.05), move=0.0):
    """A row of stitches: thread that dips into the leather and comes up again."""
    n = len(path) * 4
    p = tube([V(q) + move for q in path], r, 3, .02, n, cap=False)
    dash = np.repeat((np.arange(len(p.v) // 3) % 3 < 2), 3)
    mid = np.repeat(V([p.v[i * 3:(i + 1) * 3].mean(0) for i in range(len(p.v) // 3)]), 3, 0)
    p.v = mid + (p.v - mid) * np.where(dash, 1, .35)[:, None]
    return p.tint(np.where(dash[:, None], V(tint), V([.5, .4, .3])))


# ---------------------------------------------------------------- gloves
def bone_at(name, end='head'):
    b_ = rig.data.bones[name]
    q = rig.matrix_world @ (b_.head_local if end == 'head' else b_.tail_local)
    return V([q.x, q.z, -q.y])


g = Skin(got['gloves'])
g.p.v = g.p.v + g.p.normals() * .0024       # leather is thicker than skin
glove_whole = g.copy()
def past_wrist(v):
    """How far a point lies up the arm from its wrist."""
    out = np.empty(len(v))
    for side, x_ in (('l', 1), ('r', -1)):
        w_, e_ = bone_at(f'hand_{side}'), bone_at(f'lowerarm_{side}')
        mine = v[:, 0] * x_ > 0
        out[mine] = (v[mine] - w_) @ ((e_ - w_) / np.linalg.norm(e_ - w_))
    return out


g.only(past_wrist(g.p.v) < .035)
g.p.uv *= 2.4
g.p.rough(.0009, 60, 3, 2)
gloves = []
glove_tree, _ = tree_of(glove_whole.p)
for side, x_ in (('l', 1), ('r', -1)):
    wrist, elbow = bone_at(f'hand_{side}'), bone_at(f'lowerarm_{side}')
    knuckles = [bone_at(f'{f}_01_{side}') for f in ('index', 'middle', 'ring', 'pinky')]
    along = elbow - wrist; along /= np.linalg.norm(along)
    palm = np.cross(knuckles[0] - knuckles[3], along); palm /= np.linalg.norm(palm)
    if palm[1] < 0 and abs(palm[1]) > .2:
        palm = -palm
    dorsal = palm if (glove_tree.ray_cast(Vector((knuckles[1] + wrist) / 2 + palm * .1), Vector(-palm))[0] is not None) else -palm
    # Three raised seams on the back of the hand, as on every old glove.
    for a_, b_ in ((0, 1), (1, 2), (2, 3)):
        top_k = (knuckles[a_] + knuckles[b_]) / 2
        line = []
        for t_ in np.linspace(.0, .62, 9):
            q = top_k * (1 - t_) + (wrist + (top_k - wrist) * .25 + (top_k - knuckles[1]) * .1) * t_
            hit = glove_tree.ray_cast(Vector(q + dorsal * .08), Vector(-dorsal), .16)[0]
            if hit:
                line.append(V(hit) + dorsal * .0004)
        if len(line) > 4:
            gloves += [tube(line, .0019, 5, .05, 12).tint(.62), thread(line[::2] + [line[-1]], .0009, move=dorsal * .0014)]
    # Seams along both sides of every finger, where front and back are sewn together.
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        joints = [bone_at(f'{f}_0{k}_{side}') for k in (1, 2, 3)] + [bone_at(f'{f}_03_{side}', 'tail')]
        across = np.cross(joints[2] - joints[0], dorsal); across /= np.linalg.norm(across)
        for w_ in (-1, 1):
            line = []
            for t_ in np.linspace(.15, 2.7, 9):
                k = min(2, int(t_)); q = joints[k] * (1 - t_ + k) + joints[k + 1] * (t_ - k)
                hit = glove_tree.ray_cast(Vector(q + across * w_ * .03), Vector(-across * w_), .04)[0]
                if hit and np.linalg.norm(V(hit) - q) < .02:
                    line.append(V(hit) + across * w_ * .0003)
            if len(line) > 5:
                gloves.append(thread(line, .0010, (1.5, 1.25, .9)))
    # The cuff: stiff leather that opens toward the elbow, with a turned edge and two rows of stitches.
    u_ = np.cross(along, V([0, 0, 1.0])); u_ /= np.linalg.norm(u_); v_ = np.cross(along, u_)
    near = glove_whole.p.v[(glove_whole.p.v[:, 0] * x_ > 0)]
    d_ = (near - wrist) @ along
    ring = near[(d_ > .012) & (d_ < .034)]
    mid_ = ring.mean(0); mid_ = mid_ - along * ((mid_ - wrist) @ along)
    r0_ = float(np.percentile(np.linalg.norm((ring - mid_) - np.outer((ring - mid_) @ along, along), axis=1), 88)) + .0034

    def cuff(s, t, more=0.0):
        a = s * math.tau
        r = r0_ + .021 * t ** 1.3 + .0022 * math.sin(a * 3 + 1) * t + .0025 * mnoise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, t * 2 + x_))) * t + more
        return mid_ + along * (-.002 + .088 * t + .004 * math.cos(a) * t) + (u_ * math.cos(a) + v_ * math.sin(a) * .94) * r

    c_ = sheet(28, 7, cuff, lambda s, t: (s * 1.1, t * .4), closed_u=True)
    if c_.normals()[100].dot(c_.v[100] - mid_ - along * ((c_.v[100] - mid_) @ along)) < 0:
        c_.flip()
    inner_ = c_.copy().flip(); inner_.v = inner_.v - c_.normals() * .0026
    c_.tint(np.clip(1 + noise3(c_.v, 22, 3, 4) * .3, .7, 1.2))
    gloves += [c_, inner_.tint(.45)]
    for t_, r_, k_ in ((1.0, .0026, .8), (.0, .0022, .7)):
        gloves.append(tube([cuff(s_, t_, .0) for s_ in np.linspace(0, 1, 25)], r_, 5, .1, 32, cap=False).tint(k_))
    gloves += [thread([cuff(s_, t_, .0007) for s_ in np.linspace(0, 1, 33)], .0009) for t_ in (.9, .12)]
extra = follow(join(gloves), glove_whole, 5)
glove = Skin.__new__(Skin); glove.p = join([g.p.tint(np.clip(1 + noise3(g.p.v, 26, 3, 5) * .38, .62, 1.25)), extra.p]); glove.w = np.vstack([g.w, extra.w])
glove.p.tint(V([.46, .37, .31]))
ALL['gloves/leather'] = (glove, 'leather')

# ---------------------------------------------------------------- outfit
robe = Skin(got['robe'])
part = robe.parts()
size = {k: (part == k).sum() for k in set(part)}
box_ = {k: (robe.p.v[part == k].min(0), robe.p.v[part == k].max(0)) for k in size}
belt = [k for k in size if box_[k][0][1] > .85 and box_[k][1][1] < 1.1]
old_cape = [k for k in size if box_[k][0][1] > 1.2]
cord = robe.copy().only(np.isin(part, belt))
shoulders = robe.copy()                      # with its cape: its weights tell the new one how to move
robe.only(~np.isin(part, belt + old_cape))
# The sleeves are turned back a little, so that the cuffs of the gloves are seen.
for side, x_ in (('l', 1), ('r', -1)):
    wrist, elbow = bone_at(f'hand_{side}'), bone_at(f'lowerarm_{side}')
    along = elbow - wrist; reach_ = np.linalg.norm(along); along /= reach_
    v = robe.p.v
    mine = (v[:, 0] * x_ > .3) & (v[:, 1] > .95)
    d_ = (v[mine] - wrist) @ along
    new_ = np.where(d_ < .19, .074 + (d_ - d_.min()) * (.19 - .074) / (.19 - d_.min()), d_)
    v[mine] += np.outer(new_ - d_, along)
    mid = wrist + np.outer((v[mine] - wrist) @ along, along)
    off = v[mine] - mid
    r_ = np.linalg.norm(off, axis=1)
    room = .031 + np.clip((new_ - .085) / .14, 0, 1) * .05
    k = np.clip((.25 - new_) / .06, 0, 1)
    v[mine] = mid + off * (1 - k + k * np.minimum(1, room / np.maximum(r_, 1e-4)))[:, None]
    # Inside the cuff the sleeve belongs to the forearm alone, or it would come out when the hand bends.
    k = np.clip((.17 - new_) / .05, 0, 1)[:, None]
    only = np.zeros((mine.sum(), len(BONES))); only[:, BONES.index(f'lowerarm_{side}')] = 1
    robe.w[mine] = robe.w[mine] / np.maximum(robe.w[mine].sum(1, keepdims=True), 1e-9) * (1 - k) + only * k
HEM = .285
skirt = robe.p.v[:, 1] < HEM + .3
# Taken up, not cut, so the hem keeps its seam and its folds.
floor_ = float(robe.p.v[:, 1].min())
robe.p.v[skirt, 1] = HEM + (robe.p.v[skirt, 1] - floor_) * .3 / (HEM + .3 - floor_)
# Heavy wool falls in long folds from the belt down.
v = robe.p.v
ang = np.arctan2(v[:, 0], v[:, 2] - .03)
fall = np.clip((.98 - v[:, 1]) / .55, 0, 1) * (np.abs(v[:, 0]) < .3)
wave = np.sin(ang * 9 + 1.6 * np.sin(ang * 2 + .7) + 1.2 * noise3(v * V([1, .25, 1]), 2.2, 2, 6))
deep = fall ** .8 * (.013 * wave + .006 * noise3(v * V([1, .3, 1]), 7, 2, 8))
r_ = np.maximum(np.hypot(v[:, 0], v[:, 2] - .03), .05)
v[:, 0] *= 1 + deep / r_; v[:, 2] = .03 + (v[:, 2] - .03) * (1 + deep / r_)
# Darker where hands and floors touch it.
dirt = np.clip((robe.p.v[:, 1] - HEM) / .28, 0, 1)
robe.p.tint(.62 + .38 * dirt).tint(np.clip(1 + noise3(robe.p.v, 5, 3, 3) * .22, .7, 1.2)).tint(1 + np.minimum(0, wave) * fall * .22)
# One wide skirt, not two trouser legs: across the middle the cloth follows both thighs at once.
low_ = np.clip((.90 - robe.p.v[:, 1]) / .30, 0, 1) * (np.abs(robe.p.v[:, 0]) < .3)
to_left = np.clip(robe.p.v[:, 0] / .34 + .5, 0, 1); to_left = to_left * to_left * (3 - 2 * to_left)
swing = np.zeros_like(robe.w)
shin = (.20 + .34 * np.clip((.05 - robe.p.v[:, 2]) / .08, 0, 1)) * np.clip((.62 - robe.p.v[:, 1]) / .3, 0, 1)
for side, k in (('l', to_left), ('r', 1 - to_left)):
    swing[:, BONES.index(f'thigh_{side}')] = k * (.74 - shin); swing[:, BONES.index(f'calf_{side}')] = k * shin
swing[:, BONES.index('pelvis')] = .26
robe.w = robe.w / np.maximum(robe.w.sum(1, keepdims=True), 1e-9) * (1 - low_[:, None]) + swing * low_[:, None]
ALL['outfit/robe'] = (robe, 'robe')


def draped(start, others, frames=70, stiff=6.0, pinned=None):
    """Lets a sheet of cloth fall on the person, with Blender's own cloth simulation."""
    scn = bpy.context.scene
    keep_ = set(bpy.data.objects)

    def thing(p, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(np.stack([p.v[:, 0], -p.v[:, 2], p.v[:, 1]], 1).tolist(), [], p.f)
        o = bpy.data.objects.new(name, mesh); scn.collection.objects.link(o)
        return o
    for q in others:
        o = thing(q, 'stop'); m = o.modifiers.new('c', 'COLLISION')
        o.collision.thickness_outer = .006; o.collision.cloth_friction = 12; o.collision.damping = .8
    o = thing(start, 'cloth')
    if pinned is not None:
        o.vertex_groups.new(name='pin').add([int(i) for i in np.nonzero(pinned)[0]], 1.0, 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); k = m.settings
    k.quality = 8; k.mass = .5; k.tension_stiffness = k.compression_stiffness = 25; k.shear_stiffness = 12; k.bending_stiffness = stiff; k.air_damping = 3
    if pinned is not None:
        k.vertex_group_mass = 'pin'
    m.collision_settings.distance_min = .005; m.collision_settings.collision_quality = 4
    m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .004
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    scn.frame_start, scn.frame_end = 1, frames
    for f in range(1, frames + 1):
        scn.frame_set(f)
    mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    co = np.empty(len(mesh.vertices) * 3); mesh.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    out = start.copy(); out.v = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    for q in list(bpy.data.objects):
        if q not in keep_:
            bpy.data.objects.remove(q)
    scn.frame_set(1)
    return out


# The cape: a ring of wool laid over the shoulders, a little longer behind.
SIDES, RINGS = 96, 20


def ring_of_wool(s, t):
    a = s * math.tau - math.pi               # 0 is the front
    k = t ** .92
    rx, rz = .088 + .285 * k, .080 + (.195 + .035 * (1 - math.cos(a)) / 2) * k
    return (math.sin(a) * rx, 1.535 - .06 * k + .012 * math.sin(a * 7 + 1) * k, .012 - .012 * (1 - math.cos(a)) / 2 + math.cos(a) * rz)


flat_ = sheet(SIDES, RINGS, ring_of_wool, lambda s, t: (s * 3.0, .12 + t * .52), closed_u=True)
if flat_.normals()[SIDES * 8][1] < 0:
    flat_.flip()
neck_ = body.copy().only((head_w > .2) | ((body.p.v[:, 1] > 1.38) & (np.abs(body.p.v[:, 0]) < .2)))
cape = draped(flat_, [robe.p, neck_.p], 64, 5.0, np.arange(len(flat_.v)) < SIDES * 2)
grid = cape.v.reshape(RINGS + 1, SIDES, 3)
# Thick wool makes wide, round folds. Where that would press it into the robe, it rests on the robe.
grid = np.stack([blurred(grid[..., k], 16, True) for k in range(3)], -1)
under_, _ = tree_of(robe.p, neck_.p)
for j in range(6, RINGS + 1):
    for i in range(SIDES):
        q = grid[j, i]
        spot, way, _, far = under_.find_nearest(Vector(q))
        inside_ = (Vector(q) - spot).dot(way) < 0
        if inside_ or far < .010:
            grid[j, i] = V(spot) + V(way) * .010
grid = np.stack([blurred(grid[..., k], 1, True) for k in range(3)], -1)
cape.v = grid.reshape(-1, 3)
hem_ = np.arange(len(cape.v)) // SIDES
cape.tint(np.clip(1 + noise3(cape.v, 6, 3, 9) * .2, .75, 1.18)).tint(np.where(hem_ == RINGS - 1, .7, 1.0))
low_ = [RINGS * SIDES + i for i in range(SIDES)]
cape_parts = cloth_of(cape, .0045, low_[::-1])
cape_tree, _ = tree_of(cape, robe.p)


# The cowl: the hood, pushed back, lies round the neck in thick soft rolls and hangs down behind.
def cowl(s, t):
    a = s * math.tau - math.pi
    behind = (1 - math.cos(a)) / 2                                    # 0 in front, 1 at the nape
    hang = math.exp(-((abs(a) - math.pi) / .62) ** 2)                 # the part that hangs down the back
    cx_, cz_ = .0, .004 - .012 * behind
    rx, rz = .083 + .006 * behind, .078 + .004 * behind
    top_y = 1.488 + .062 * behind ** 1.3 - .012 * math.exp(-(a / .5) ** 2)
    noise_ = mnoise.fractal(Vector((math.sin(a) * 1.7, math.cos(a) * 1.7, t * 2.2)), 1, 2, 3)
    thick_ = .026 + .020 * behind + .012 * hang
    if t < .22:                                                       # inside, from the neck up to the rim
        u = t / .22
        out_ = -.004 - .010 * (1 - u) + .006 * u
        y = top_y - .055 * (1 - u) ** 1.2 + .004 * noise_
        r_out = out_
    elif t < .42:                                                     # over the rim
        u = (t - .22) / .20 * math.pi
        r_out = .002 + thick_ * (1 - math.cos(u)) / 2
        y = top_y + .016 * math.sin(u) + .004 * noise_
    else:                                                             # down the outside
        u = (t - .42) / .58
        low_y = 1.432 + .010 * behind - .122 * hang ** 1.4
        # Folds sag in the middle of the back, like a curtain between two hooks.
        swag = .055 * hang * (1 - ((abs(a) - math.pi) / .9) ** 2)
        phase = u * (2.1 + 1.6 * hang) + 1.5 * noise_ * .35 + swag * 4
        roll = math.sin(phase * math.tau) * (.0075 + .004 * hang) * math.sin(math.pi * min(1, u * 1.05 + .02)) ** .6
        y = top_y - .004 - (top_y - low_y) * u - swag * math.sin(math.pi * u) * .35
        hold = outside(cape_tree, (cx_ + math.sin(a) * .02, y, cz_ + math.cos(a) * .02), (math.sin(a), 0, math.cos(a)), .6)
        base_ = max(0.0, math.hypot(hold[0] - cx_, hold[2] - cz_) - math.hypot(math.sin(a) * rx, math.cos(a) * rz)) if hold else 0
        base_ = min(base_, .13)
        puff = thick_ * (1 - u ** 3) * (1 + .25 * hang * math.sin(math.pi * u))
        r_out = max(base_ + .001 - .010 * max(0, u - .93) / .07, 0) * min(1, u * 1.6 + .0) + puff * .92 + roll + .006 * noise_ * (1 - u)
        if u > .93:
            r_out -= .010 * (u - .93) / .07
    return (cx_ + math.sin(a) * (rx + r_out), y, cz_ + math.cos(a) * (rz + r_out))


hood = sheet(88, 42, cowl, lambda s, t: (s * 2, t * .95), closed_u=True)
grid = hood.v.reshape(43, 88, 3)
hood.v = np.stack([blurred(grid[..., k], 5, True) for k in range(3)], -1).reshape(-1, 3)
if hood.normals()[88 * 24 + 5].dot(hood.v[88 * 24 + 5] - V([0, 1.48, 0])) < 0:
    hood.flip()
curve = np.zeros(len(hood.v)); g3 = hood.v.reshape(43, 88, 3)
rad_ = np.hypot(g3[..., 0], g3[..., 2])
dip = blurred(rad_, 14, True) - rad_
hood.tint(np.clip(1 - np.clip(dip.ravel() / .006, -.4, 1) * .5, .45, 1.15)).tint(np.clip(1 + noise3(hood.v, 8, 3, 2) * .16, .8, 1.15))
sewn = sewn_up(cape_parts + [hood])
cape_skin = follow(sewn, shoulders, 10)
# Round the neck the cloth goes with the chest, not with the arms.
n_c = sum(len(q.v) for q in cape_parts)
collar = np.zeros(len(sewn.v)); collar[n_c:] = 1
chest = np.zeros(len(BONES)); chest[BONES.index('spine_03')] = .8; chest[BONES.index('neck_01')] = .2
# From the neck to the hem, and round the body, the change from chest to arms is gradual.
ring_w = cape_skin.w[:len(cape.v)].reshape(RINGS + 1, SIDES, len(BONES))
for _ in range(10):
    q = (np.roll(ring_w, 1, 1) + np.roll(ring_w, -1, 1) + 2 * ring_w) / 4
    ring_w = np.concatenate([q[:1], (q[:-2] + q[2:] + 2 * q[1:-1]) / 4, q[-1:]])
near_neck = np.clip(1.15 - 1.7 * np.arange(RINGS + 1) / RINGS, 0, 1)[:, None, None]
ring_w = (ring_w * (1 - near_neck) + chest * near_neck).reshape(-1, len(BONES))
cape_skin.w[:n_c] = np.vstack([ring_w] * (n_c // len(ring_w)))
cape_skin.w = cape_skin.w * (1 - collar[:, None]) + chest * collar[:, None]
ALL['outfit/hood'] = (cape_skin, 'cloak')

boots = Skin(got['boots'])
boots.p.uv *= 1.6
bv = boots.p.v
boots.p.rough(.0016, 30, 3, 4)
# Worn at the toe and heel, wet and dark at the sole.
boots.p.tint(.42 + .5 * np.clip((bv[:, 1] - .012) / .09, 0, 1)).tint(np.clip(1 + noise3(bv, 14, 3, 6) * .35, .6, 1.25)).tint(V([.62, .54, .49]))
trousers = Skin(got['trousers']).only(np.array([v[1] < .58 for v in Skin(got['trousers']).p.v]))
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
# Flat leather straps, wound crosswise round the ankles.
straps = []
for side in (-1, 1):
    leg = np.vstack([boots.p.v, trousers.p.v]); leg = leg[leg[:, 0] * side > 0]
    for y, lean in ((.128, .030), (.135, -.030), (.178, .022)):
        ring = leg[np.abs(leg[:, 1] - y) < .03]
        c_ = (ring.min(0) + ring.max(0)) / 2
        d_ = np.hypot(ring[:, 0] - c_[0], ring[:, 2] - c_[2])
        a_ = np.arctan2(ring[:, 0] - c_[0], ring[:, 2] - c_[2])
        far_ = []
        for a in np.linspace(0, math.tau, 33)[:-1]:
            da = np.abs(np.angle(np.exp(1j * (a_ - a))))
            far_.append(np.percentile(d_[da < .35], 94) if (da < .35).any() else np.median(d_))
        far_ = np.convolve(np.tile(far_, 3), np.ones(5) / 5, 'same')[32:64]

        def wound(s, t):
            a = s * math.tau; i = s * 32 % 32; k = far_[int(i)] * (1 - i % 1) + far_[(int(i) + 1) % 32] * (i % 1)
            q = (t - .5) * .017
            return (c_[0] + math.sin(a) * (k + .0032 - .0022 * abs(t - .5) * 2), y + lean * math.cos(a - .6) + q, c_[2] + math.cos(a) * (k + .0032 - .0022 * abs(t - .5) * 2))
        band = sheet(40, 4, wound, lambda s, t: (s * 1.4, t * .08), closed_u=True)
        if band.normals()[60].dot(band.v[60] - c_) < 0:
            band.flip()
        straps.append(band.tint(V([.5, .42, .36]) * (1.1 if lean > 0 else .9)))
ALL['outfit/straps'] = (follow(join(straps), boots), 'leather')
ALL['outfit/boots'] = (boots, 'leather')

# The apron is cut from the shape of the robe itself, seen from the front.
torso = robe.copy().only(np.isin(robe.parts(), [max(set(robe.parts()), key=lambda k: (robe.parts() == k).sum())]))
tv = torso.p.v
axis_z = .03
torso_tree, _ = tree_of(torso.p)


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


bottom, top_ = .47, 1.262
WIDE, TALL = 34, 56


def half_angle(y):
    """The bib is narrow, and widens in a curve under the arms."""
    if y > 1.02:
        t = np.clip((y - 1.02) / .20, 0, 1)
        return .98 - .40 * (t * t * (3 - 2 * t))
    return .98 + .10 * np.clip((1.02 - y) / .4, 0, 1)


s_, t_ = np.meshgrid(np.linspace(0, 1, WIDE + 1), np.linspace(0, 1, TALL + 1))
# Round corners, above and below.
corner_ = lambda d, r: np.where(d < r, r - np.sqrt(np.maximum(0, r * r - (r - np.minimum(d, r)) ** 2)), 0)
edge_x = np.minimum(s_, 1 - s_) * .42
ys = bottom + (top_ - bottom) * t_
ys = ys - corner_(edge_x, .035) * np.clip((t_ - .9) / .1, 0, 1) + corner_(edge_x, .05) * np.clip((.1 - t_) / .1, 0, 1)
angs = (s_ * 2 - 1) * np.vectorize(half_angle)(bottom + (top_ - bottom) * t_)
rads = np.array([[skirt_radius(a, y, .017) for a, y in zip(ra, ry)] for ra, ry in zip(angs, ys)])
rads = blurred(rads, 10)
# Below the belt the leather hangs by itself, in a few wide, slow folds.
free_ = np.clip((.93 - ys) / .4, 0, 1)
rads = rads + free_ * (.010 + .010 * np.sin(angs * 5.2 + .8) + .004 * np.sin(angs * 11 + 2))
grid = np.stack([np.sin(angs) * rads, ys, np.cos(angs) * rads + axis_z], -1)
index_ = np.arange((WIDE + 1) * (TALL + 1)).reshape(TALL + 1, WIDE + 1)
front = sheet(WIDE, TALL, lambda s, t: tuple(grid[round(t * TALL), round(s * WIDE)]), lambda s, t: (.02 + s * .96, .02 + t * .80))
round_ = list(index_[0]) + list(index_[1:, -1]) + list(index_[-1, -2::-1]) + list(index_[-2:0:-1, 0])
front.tint(.78 + .22 * np.clip((front.v[:, 1] - .45) / .35, 0, 1))
leather = cloth_of(front, .0034, [int(i) for i in round_])


# Two straps, sewn on with a square of stitches and a rivet, that go up and vanish under the cape.
def on_bib(s, t, out=0.0):
    i, j = min(TALL - 1e-6, t * TALL), min(WIDE - 1e-6, s * WIDE)
    a, b_, u, w = int(i), int(j), i % 1, j % 1
    q = (grid[a, b_] * (1 - w) + grid[a, b_ + 1] * w) * (1 - u) + (grid[a + 1, b_] * (1 - w) + grid[a + 1, b_ + 1] * w) * u
    n_ = V([math.sin(angs[a, b_]), 0, math.cos(angs[a, b_])])
    return q + n_ * out


chest_tree, _ = tree_of(robe.p)
for side in (-1, 1):
    s0 = .5 + side * .335
    path = [on_bib(s0, .945, .0042), on_bib(s0, .965, .0042), on_bib(s0, .985, .0042), on_bib(s0, .9999, .0046)]
    x0 = path[-1][0]
    for k, (y, x_) in enumerate(((1.285, 1.0), (1.31, .98), (1.34, .95), (1.375, .92), (1.41, .88), (1.44, .84))):
        q = outside(chest_tree, (x0 * x_, y, -.02), (0, .35 if y > 1.38 else .05, 1), .6)
        if q:
            path.append(V([x0 * x_, q[1], q[2] + .0052]))
    line = V(path)
    tang = np.gradient(line, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    outw = np.stack([line[:, 0] * .8, np.zeros(len(line)), np.full(len(line), .25)], 1); outw[:, 2] = np.maximum(outw[:, 2], .15)
    outw /= np.linalg.norm(outw, axis=1, keepdims=True)
    wide_ = np.cross(tang, outw); wide_ /= np.linalg.norm(wide_, axis=1, keepdims=True)
    outw = np.cross(wide_, tang)
    L_ = len(line) - 1

    def band_(s, t):
        f = t * L_; i = min(int(f), L_ - 1); u = f - i
        mix_ = lambda q: q[i] * (1 - u) + q[i + 1] * u
        b_ = (s - .5) * 2
        return mix_(line) + mix_(wide_) * b_ * .0135 + mix_(outw) * (.0016 * (1 - b_ ** 4))
    band = sheet(6, 30, band_, lambda s, t: (.03 + t * .9, .85 + s * .055))
    if band.normals()[60][2] < 0:
        band.flip()
    ring_ = [i for i in range(7)] + [7 * j + 6 for j in range(1, 31)] + [30 * 7 + i for i in range(5, -1, -1)] + [7 * j for j in range(29, 0, -1)]
    leather += cloth_of(band, .003, ring_)
    square = [band_(a, b_) + outw[0] * .0008 for a, b_ in ((.16, .015), (.84, .015), (.84, .24), (.16, .24), (.16, .015))]
    leather.append(thread([square[k] * (1 - u) + square[k + 1] * u for k in range(4) for u in (0, .33, .66)] + [square[-1]], .0007, (1.7, 1.45, 1.0)))
    leather[-1].uv = leather[-1].uv * 0 + V([.5, .97])
    rivet = lathe([(.0055, 0), (.0052, .0012), (.0035, .0024), (.0001, .0028)], 12, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move(tuple(band_(.5, .13) + outw[0] * .001))
    rivet.uv = rivet.uv * 0 + V([.96, .97])
    leather.append(rivet)
apron = follow(sewn_up(leather), torso, 9)
ALL['outfit/apron'] = (apron, 'apron')
plain = robe.copy()                          # what garments.py begins with
# The robe steps back under the apron, where nobody sees it, so a long step does not push it through.
q = robe.p.v
a_r = np.abs(np.arctan2(q[:, 0], q[:, 2] - axis_z))
under = np.clip((np.array([half_angle(y) for y in q[:, 1]]) - .1 - a_r) / .12, 0, 1) * np.clip((q[:, 1] - bottom + .05) / .05, 0, 1) * np.clip((top_ - .03 - q[:, 1]) / .05, 0, 1) * (q[:, 2] > .02)
q[:, [0, 2]] -= (q[:, [0, 2]] - [0, axis_z]) * (under * .024 / np.maximum(np.hypot(q[:, 0], q[:, 2] - axis_z), .05))[:, None]
# The cord goes round the apron, not under it.
c = cord.p.v
ang = np.arctan2(c[:, 0], c[:, 2] - axis_z)
push = np.clip((1.12 - np.abs(ang)) / .12, 0, 1)
r = np.hypot(c[:, 0], c[:, 2] - axis_z)
c[:, 0] *= 1 + push * .024 / r
c[:, 2] = axis_z + (c[:, 2] - axis_z) * (1 + push * .024 / r)
cord.p.uv = cord.p.uv * 6
ALL['outfit/cord'] = (cord, 'sackcloth')

# A pouch that hangs from the cord by two loops and rests against the robe.
PA = 1.36
belt_y = float(np.median(c[np.abs(np.abs(ang) - PA) < .2][:, 1]))
flat_n = V([math.sin(PA), 0, math.cos(PA)]); flat_s = V([math.cos(PA), 0, -math.sin(PA)])
rest_ = [skirt_radius(PA, y, 0) for y in (belt_y - .03, belt_y - .08, belt_y - .13)]
lean_ = math.atan2(rest_[2] - rest_[0], .10)


def soft_box(w, h, d, belly, seed):
    q = block((w, h, d), min(w, d) * .42, .011, .42, '', seed, .0016)
    v = q.v
    k = np.clip(.5 - v[:, 1] / h, 0, 1)
    v[:, 0] *= 1 + .10 * np.sin(k * math.pi * .8); v[:, 2] = np.where(v[:, 2] > 0, v[:, 2] * (1 + belly * np.sin(k * math.pi * .85)), v[:, 2])
    return q


bag = soft_box(.115, .118, .040, .55, 4).move((0, -.088, .020)).tint(V([.70, .60, .52]))


def flap(s, t):
    x = (s - .5) * .122 * (1 - .10 * t ** 3)
    run = t * .128
    if run < .024:
        y, z = -.027 + .004 * math.sin(run / .024 * math.pi), .002 + run
    else:
        u = (run - .024) / .104
        y = -.028 - (run - .024) * (1 - .15 * abs(s - .5) ** 2 * 4)
        z = .0265 + .0215 * math.sin(min(1, u * 1.35 + .12) * math.pi / 2) + .0015
    return (x, y, z)


lid = sheet(16, 18, flap, lambda s, t: (s * .3, t * .32))
if lid.normals()[17 * 12 + 8][2] < 0:
    lid.flip()
lid_ring = [i for i in range(17)] + [17 * j + 16 for j in range(1, 19)] + [18 * 17 + i for i in range(15, -1, -1)] + [17 * j for j in range(17, 0, -1)]
pouch = [bag] + [q.tint(V([.58, .48, .41])) for q in cloth_of(lid, .003, lid_ring)]
pouch.append(thread([flap(a, b_) + V([0, 0, .0009]) for a, b_ in [(.07, u) for u in np.linspace(.25, .93, 9)] + [(u, .93) for u in np.linspace(.2, .8, 6)] + [(.93, u) for u in np.linspace(.93, .25, 9)]], .0008))
pouch.append(lathe([(.007, 0), (.0066, .002), (.004, .0036), (.0001, .004)], 14, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move(tuple(V(flap(.5, .86)) + V([0, 0, .001]))).tint(V([1.5, 1.3, .8])))
for x_ in (-.036, .036):
    loop = [(x_, -.040, .006), (x_, -.012, .0035), (x_, .006, .0045), (x_, .0155, .012), (x_, .006, .0215), (x_, -.012, .0225), (x_, -.036, .024)]
    q = tube(loop, .0022, 8, .1, 30)
    q.v[:, 0] = x_ + (q.v[:, 0] - x_) * 4.2
    pouch.append(q.tint(V([.55, .46, .40])))
pouch = join(pouch)
B_ = np.stack([flat_s, V([0, 1.0, 0]), flat_n])
tilt_ = np.array(Matrix.Rotation(-lean_, 3, 'X'))
pouch.v = (pouch.v @ tilt_.T) @ B_ + flat_n * (skirt_radius(PA, belt_y, 0) - .001) + V([0, belt_y, axis_z])
near_ = follow(Piece([list(flat_n * skirt_radius(PA, belt_y - .05, 0) + V([0, belt_y - .05, axis_z]))], [], []), torso, 40)
pouch_skin = Skin.__new__(Skin); pouch_skin.p = pouch; pouch_skin.w = np.repeat(near_.w, len(pouch.v), 0)
ALL['outfit/pouch'] = (pouch_skin, 'leather')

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
hat.c = hat.c * V([.130, .021, .019]) / .4
ALL['hat/cap'] = (rigid(hat, 'head'), 'wool')

# ---------------------------------------------------------------- spectacles
known = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=f"{os.environ['ORIGINALS']}/round_spectacles/round_spectacles.gltf")
bpy.context.view_layer.update()
specs = next(o for o in bpy.data.objects if o not in known and o.type == 'MESH')
eye = ALL['body/eyes'][0].p.v
eye_y, eye_z = float(eye[:, 1].mean()), float(eye[:, 2].max())
SPEC0 = None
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

# Everything he can put on later is cut to the same body, see garments.py.
if 'DUMP' in os.environ:
    keep = lambda s: (s.p.v, s.p.f, s.p.uv, s.p.c, s.w)
    pickle.dump(dict(bones=BONES, body=keep(body), robe=keep(plain), shoulders=keep(shoulders), glove=keep(glove_whole), **{k: keep(s) for k, (s, _) in ALL.items()}, at={b: (bone_at(b), bone_at(b, 'tail')) for b in BONES}), open(os.environ['DUMP'], 'wb'))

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
    if name in ('outfit/pouch', 'outfit/apron', 'outfit/hood', 'gloves/leather'):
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


def aim(bone, way, twist=0.0):
    """How a bone lies in the room when it points along `way`."""
    d = Vector(way).normalized()
    turn = np.array(Matrix.Rotation(twist, 3, d)) @ between(T_HEAD[child(bone)] - T_HEAD[bone], d)
    return turn @ T_REST[bone]


def at_ease(f, whole):
    """
    A craftsman who waits for a pot: weight on one leg, feet under the hips, arms hanging, hands half open.
    Here the person looks along -y, and z is up. Only the breath and a slow sway move. Returns the step of the hips.
    """
    k = f / whole * math.tau
    breath, sway = math.sin(k * 2), math.sin(k)
    ease = {}
    hips = V([.012 + .004 * sway, .004, -.006 + .0008 * breath])
    look_ = {'pelvis': (0, 0, .025), 'spine_01': (.015, 0, -.01), 'spine_02': (.02 + .006 * breath, 0, -.02), 'spine_03': (.03 + .010 * breath, 0, -.01), 'neck_01': (.02, 0, .01 * sway), 'head': (-.045 - .008 * breath, .012 * sway, .02)}
    G = {}
    for n in ORDER:
        p = PARENT[n]
        base = (G[p] @ T_REST[p].T if p else np.eye(3)) @ T_REST[n]
        side = {'_l': 1, '_r': -1}.get(n[-2:], 0)
        stem = n[:-2] if side else n
        if n in look_:
            G[n] = np.array(Matrix.Rotation(look_[n][2], 3, 'Z') @ Matrix.Rotation(look_[n][1], 3, 'Y') @ Matrix.Rotation(look_[n][0], 3, 'X')) @ base
        elif stem == 'thigh':
            # Both feet stay where they are on the floor, whatever the hips do.
            hip = T_HEAD['pelvis'] + hips + G['pelvis'] @ T_REST['pelvis'].T @ (T_HEAD[n] - T_HEAD['pelvis'])
            foot = V([side * .098 + (0 if side > 0 else -.012), T_HEAD[f'foot_{n[-1]}'][1] + (.012 if side > 0 else -.050), T_HEAD[f'foot_{n[-1]}'][2]])
            a, b = np.linalg.norm(T_HEAD[f'calf_{n[-1]}'] - T_HEAD[n]), np.linalg.norm(T_HEAD[f'foot_{n[-1]}'] - T_HEAD[f'calf_{n[-1]}'])
            way = foot - hip
            far = min(np.linalg.norm(way), (a + b) * .9992)
            way = way / np.linalg.norm(way)
            q = (a * a + far * far - b * b) / (2 * far)
            fwd = V([side * .16, -1.0, 0]); fwd -= way * (fwd @ way); fwd /= np.linalg.norm(fwd)
            knee = hip + way * q + fwd * math.sqrt(max(0, a * a - q * q))
            G[n] = aim(n, knee - hip); ease['calf' + n[-2:]] = hip + way * far - knee
        elif stem == 'calf':
            G[n] = aim(n, ease[n])
        elif stem == 'foot':
            # The rest pose stands with the toes out already. A little less of that is calmer.
            G[n] = np.array(Matrix.Rotation(side * (.10 if side > 0 else .24), 3, 'Z')) @ T_REST[n]
        elif stem == 'clavicle':
            G[n] = np.array(Matrix.Rotation(side * (.05 - .008 * breath), 3, 'Y')) @ base
        elif stem == 'upperarm':
            G[n] = aim(n, (side * (.215 + .006 * breath), .09 if side > 0 else .05, -1), side * -.25)
        elif stem == 'lowerarm':
            G[n] = aim(n, (side * (.02 if side > 0 else .05), -.26 - (.0 if side > 0 else .05) - .008 * sway, -1), side * -.35)
        elif stem == 'hand':
            G[n] = np.array(Matrix.Rotation(side * .10, 3, 'Y') @ Matrix.Rotation(.08, 3, 'X')) @ base
        else:
            m = re.match('(index|middle|ring|pinky|thumb)_0([123])', n)
            if m:
                curl = {'index': .22, 'middle': .30, 'ring': .36, 'pinky': .40, 'thumb': .10}[m[1]] * {'1': .8, '2': 1.25, '3': .9}[m[2]]
                # Fingers bend toward the palm: round the line across the knuckles.
                axis = G[f'hand{n[-2:]}'] @ T_REST[f'hand{n[-2:]}'].T @ (T_HEAD[f'pinky_01{n[-2:]}'] - T_HEAD[f'index_01{n[-2:]}'])
                G[n] = np.array(Matrix.Rotation(curl * side * CURL, 3, Vector(axis).normalized())) @ base
            else:
                G[n] = base
        q_ = Matrix((base.T @ G[n]).tolist()).to_quaternion()
        if f and q_.dot(EASED[n]) < 0:
            q_.negate()
        EASED[n] = q_
        rig.pose.bones[n].rotation_quaternion = q_
        rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=f)
    return hips


EASED = {}
CURL = 1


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
        feet, last = [], {}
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
                step = at_ease(f - f0, f1 - f0)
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
