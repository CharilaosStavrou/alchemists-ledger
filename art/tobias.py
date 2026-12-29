"""
Makes Tobias, the glassblower. usage, inside Blender with MPFB installed: tobias.py -- <out folder>
Needs MAKEHUMAN, ANIMATIONS, TEX, like smith.py. tobias_textures.py paints his skin afterwards. QUICK=1 stops before the pictures, AGAIN=1 lets the cloth fall anew.

He is twenty-eight, tall and thin, with ears that stand off, hair that never lies flat and burns on his fingers.
He wears a shirt that was cut for somebody wider, a jerkin the colour of rust with holes from sparks, long hose, and shoes.
"""
import glob, json, math, os, pickle, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Vector
bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bake_uv import pack
from drape import Pose, calm, cut, even_ring, even_weights, fall, finer, fit, hem, linen, links, loops, off_skin, one_skirt, sewn, together
from kit import Piece, V, block, join, lathe, noise3, rot, sheet, tube
from people import M, Mover, Skin, begin, cloth_of, flowing, follow, godot, head_of_hair, hollow, into_blender, leave, one, rigid, rounded, scatter, sewn_up, skin_pictures, strands, thread, tree_of

OUT = sys.argv[sys.argv.index('--') + 1]
QUICK = 'QUICK' in os.environ
os.makedirs(OUT, exist_ok=True)
say = lambda *a: print('TOBIAS', *a, flush=True)
R = np.random.default_rng(28)
MPFB = os.path.dirname(sys.modules['bl_ext.user_default.mpfb'].__file__)

# ---------------------------------------------------------------- the person
macro = TargetService.get_default_macro_info_dict()
macro.update(gender=1.0, age=.53, muscle=.42, weight=.23, height=.575, proportions=.60)
macro['race'].update(caucasian=1, african=0, asian=0)
human = HumanService.create_human(macro_detail_dict=macro, scale=.1, detailed_helpers=True, extra_vertex_groups=True)


def target(path, weight, name=None):
    full = f'{MPFB}/data/targets/{path}.target.gz' if not path.startswith('faceunits') else one(f'faceunits01/targets/{path}.target')
    return TargetService.load_target(human, full, weight=weight, name=name or path.split('/')[1])


for name, k in {
    # A long, narrow head on a long neck, with a strong nose and a wide mouth that is seldom shut.
    'head/head-rectangular': .30, 'head/head-oval': .25, 'head/head-fat-decr': .45, 'head/head-scale-vert-incr': .22, 'head/head-scale-horiz-decr': .16, 'chin/chin-height-incr': .20, 'chin/chin-width-decr': .20, 'chin/chin-bones-incr': .15,
    'neck/neck-scale-horiz-decr': .35, 'neck/measure-neck-height-incr': .40, 'neck/neck-trans-forward': .20,
    'nose/nose-scale-vert-incr': .22, 'nose/nose-scale-depth-incr': .30, 'nose/nose-hump-incr': .25, 'nose/nose-width2-decr': .25, 'nose/nose-point-up': .18, 'nose/nose-point-width-incr': .12,
    'mouth/mouth-scale-horiz-incr': .38, 'mouth/mouth-angles-up': .45, 'mouth/mouth-upperlip-volume-decr': .15, 'mouth/mouth-laugh-lines-in': .12, 'eyebrows/eyebrows-trans-up': .40, 'eyebrows/eyebrows-angle-up': .15, 'forehead/forehead-scale-vert-incr': .12,
    # All length: arms that knock things over, and shoulders that nothing fits.
    'torso/torso-scale-horiz-decr': .34, 'torso/torso-scale-depth-decr': .25, 'torso/measure-shoulder-dist-decr': .12, 'torso/torso-vshape-decr': .25, 'torso/torso-scale-vert-incr': .10, 'stomach/stomach-tone-incr': .2, 'torso/torso-muscle-pectoral-decr': .45,
}.items():
    target(name, k)
for s in 'lr':
    for name, k in {'eyes/{}-eye-scale-incr': .28, 'eyes/{}-eye-height2-incr': .15, 'cheek/{}-cheek-bones-incr': .45, 'cheek/{}-cheek-volume-decr': .55, 'cheek/{}-cheek-inner-decr': .25, 'ears/{}-ear-scale-incr': .32, 'ears/{}-ear-wing-incr': .75,
                    'hands/{}-hand-fingers-length-incr': .45, 'hands/{}-hand-fingers-diameter-decr': .10, 'arms/{}-lowerarm-muscle-incr': .28, 'arms/{}-upperarm-fat-decr': .2}.items():
        target(name.format(s), k)
for name, k in {'asym/asym-brown-1-r': .35, 'asym/asym-mouth-1-l': .35, 'asym/asym-nose-1-r': .22, 'asym/asym-jaw-1-l': .15, 'asym/asym-ear-1-l': .4, 'asym/asym-eye-3-l': .15}.items():
    target(name, k)

UNITS = {
    'blink': {'eyeBlinkLeft': 1, 'eyeBlinkRight': 1},
    'smile': {'mouthSmileLeft': .95, 'mouthSmileRight': .80, 'cheekSquintLeft': .6, 'cheekSquintRight': .6, 'eyeSquintLeft': .35, 'eyeSquintRight': .35},
    'frown': {'browDownLeft': .8, 'browDownRight': .8, 'browInnerUp': .2, 'mouthPressLeft': .3, 'mouthPressRight': .3},
    'raise': {'browInnerUp': .9, 'browOuterUpLeft': .8, 'browOuterUpRight': .8, 'eyeWideLeft': .45, 'eyeWideRight': .45},
    'open': {'jawOpen': .66, 'mouthLowerDownLeft': .3, 'mouthLowerDownRight': .3, 'mouthUpperUpLeft': .15, 'mouthUpperUpRight': .15},
    'round': {'mouthFunnel': .50, 'mouthPucker': .65, 'jawOpen': .12},
}
for name in sorted({u for parts in UNITS.values() for u in parts}):
    target(f'faceunits/{name}', 0.0, name)
rig = HumanService.add_builtin_rig(human, 'game_engine')


def wear(path, kind='Clothes'):
    before = set(bpy.data.objects)
    HumanService.add_mhclo_asset(one(path + '/*.mhclo'), human, asset_type=kind, subdiv_levels=0, material_type='GAMEENGINE')
    return next(o for o in bpy.data.objects if o not in before and o.type == 'MESH')


got = {
    'eyes': wear('makehuman_system_assets/eyes/high-poly', 'Eyes'),
    'lashes': wear('makehuman_system_assets/eyelashes/eyelashes02', 'Eyelashes'),
    'hairline': wear('makehuman_system_assets/hair/short04', 'Hair'),
    'teeth': wear('makehuman_system_assets/teeth/teeth_base', 'Teeth'),
    'shoes': wear('shoes01/clothes/toigo_ankle_boots_male'),
}
bpy.context.view_layer.update()
begin(rig)
eyes = Skin(got['eyes'])
part = eyes.parts()
wide_ = {k: np.ptp(eyes.p.v[part == k], axis=0).max() for k in set(part)}
eyes.only(np.isin(part, [k for k in wide_ if wide_[k] <= np.median(list(wide_.values()))]))
EYES = {s: (lambda q: (q.min(0) + q.max(0)) / 2)(eyes.p.v[eyes.p.v[:, 0] * x > 0]) for s, x in (('l', 1), ('r', -1))}

# Two bones more: the eyes.
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
into = np.linalg.inv(np.array(rig.matrix_world))
for s, c in EYES.items():
    b = rig.data.edit_bones.new(f'eye_{s}')
    at = lambda q: (into @ np.array([q[0], -q[2], q[1], 1]))[:3]
    b.head, b.tail, b.parent, b.use_deform = at(c), at(c + V([0, 0, .03])), rig.data.edit_bones['head'], True
bpy.ops.object.mode_set(mode='OBJECT')
begin(rig)
eyes.w = np.zeros((len(eyes.p.v), len(M.bones)))
for s, x in (('l', 1), ('r', -1)):
    eyes.w[eyes.p.v[:, 0] * x > 0, M.bones.index(f'eye_{s}')] = 1


def bone_at(name, end='head'):
    b_ = rig.data.bones[name]
    q = rig.matrix_world @ (b_.head_local if end == 'head' else b_.tail_local)
    return V([q.x, q.z, -q.y])


# ---------------------------------------------------------------- movement
bpy.context.scene.render.fps = 30
move = Mover(say)
turn = lambda axis, deg: np.array(Matrix.Rotation(math.radians(deg), 3, axis))


def carriage(clip, bone, G, t):
    """He bends down to a world that was built for shorter people, and leans toward whoever he talks to."""
    side = {'_l': 1, '_r': -1}.get(bone[-2:], 0)
    if clip in ('stand', 'walk', 'talk'):
        if bone.startswith('spine'):
            return turn('X', {'spine_01': 1.0, 'spine_02': 3.0, 'spine_03': 6.0}[bone] * (1.35 if clip == 'talk' else 1)) @ G
        if bone == 'neck_01':
            return turn('X', 9.0) @ G
        if bone == 'head':
            return turn('X', 1.5) @ G
        if bone.startswith(('thigh', 'calf')) and clip != 'walk':
            return turn('Y', side * (8.0 if side > 0 else 6.5)) @ G
        if bone.startswith('foot'):
            return turn('Z', -side * (12 if side > 0 else 3)) @ G
    return G


LIB1 = glob.glob(f"{os.environ['ANIMATIONS']}/universal_animation_librarystandard/*/Godot/*.glb")[0]
move.bring(LIB1, {'Idle_Loop': ('stand', 3), 'Walk_Loop': ('walk', 5), 'Idle_Talking_Loop': ('talk', 3), 'Sitting_Idle_Loop': ('sit', 3)}, godot, carriage)

# ---------------------------------------------------------------- skin, and the shapes of the face
coarse = Skin(human)
fine = human.modifiers.new('fine', 'SUBSURF'); fine.levels = 1
body = Skin(human)


def moved(units):
    keys = human.data.shape_keys.key_blocks
    for u, k in units.items():
        keys[u].value = k
    bpy.context.view_layer.update()
    v = Skin(human).p.v
    for u in units:
        keys[u].value = 0
    return v - body.p.v


SHAPES = {name: moved(units) for name, units in UNITS.items()}
bpy.context.view_layer.update()
TALL = float(body.p.v[:, 1].max()); TOLD = TALL / 1.80      # next to Bram, for whom the heights in drape.py were measured
neck, hip = bone_at('neck_01'), bone_at('pelvis')
shoulder, elbow, wrist = bone_at('upperarm_l'), bone_at('lowerarm_l'), bone_at('hand_l')
arm_way = (wrist - elbow) / np.linalg.norm(wrist - elbow)
mirror = lambda v: v * np.stack([np.sign(v[:, 0]), np.ones(len(v)), np.ones(len(v))], 1)
FINGERS = '(hand|index|middle|ring|pinky|thumb).*'
v_, x_ = body.p.v, np.abs(body.p.v[:, 0])
say('tall', round(TALL, 3), 'neck', neck.round(3), 'hip', hip.round(3), 'elbow', elbow.round(3), 'eyes', EYES['l'].round(3))
# The ears: what lies round the points that stand out farthest beside the eyes.
beside_ = (x_ > .055) & (np.abs(v_[:, 1] - EYES['l'][1] + .015) < .045) & (body.group('head') > .5)
stands = beside_ & (x_ > x_[beside_].max() - .012)
ear_mid = np.array([0, *v_[stands][:, 1:].mean(0)])
EAR = beside_ & (((v_[:, 1] - ear_mid[1]) / .040) ** 2 + ((v_[:, 2] - ear_mid[2]) / .024) ** 2 < 1)
is_head = (body.group('head|eye_.') > .3) | ((v_[:, 1] > neck[1] - .190) & (x_ < shoulder[0] + .02) & (body.group('upperarm.*|lowerarm.*') < .5))


def pick(ok):
    """A part of the skin, with its shapes."""
    s = body.copy()
    used = np.array(sorted({i for f in s.p.f if all(ok[i] for i in f) for i in f}))
    s.only(ok)
    s.shapes = {k: d[used] for k, d in SHAPES.items()}
    s.ear = EAR[used]
    return s


head = pick(is_head)
CUFF = .10 * np.linalg.norm(wrist - elbow)               # the sleeves are pushed up to just below the elbow
c_ = coarse.p.v
down_c = np.where(np.abs(c_[:, 0]) > shoulder[0], (mirror(c_) - elbow) @ arm_way, -1)
arms = coarse.copy().only(((coarse.group(FINGERS) > .3) | (down_c > CUFF - .085)) & (np.abs(c_[:, 0]) > shoulder[0] + .03) & (coarse.group('thigh.*|calf.*|foot.*|ball.*') < .3))
for sx in (-1, 1):
    e_, w_ = elbow * [sx, 1, 1], arm_way * [sx, 1, 1]
    v, mine = arms.p.v, arms.p.v[:, 0] * sx > 0
    up_ = (v - e_) @ w_
    k = np.clip((CUFF - .020 - up_) / .045, 0, 1) * .70 * mine
    arms.p.v = v - (v - e_ - np.outer(up_, w_)) * k[:, None]
arms.shapes = {}
ALL = {'body/head': (head, 'skin'), 'body/arms': (arms, 'skin'), 'body/eyes': (eyes, 'eye')}


def ride(at):
    """The face carries what grows on it: every point takes the movement of the skin nearest to it."""
    near = np.array([np.argmin(((head.p.v - q) ** 2).sum(1)) for q in at])
    return {k: d[near] for k, d in head.shapes.items()}


lashes = Skin(got['lashes'])
lashes.p.uv = np.clip(lashes.p.uv, .004, .996) * [.5, .5] + [.5, 0]
lashes.shapes = ride(lashes.p.v); lashes.w = rigid(lashes.p, 'head').w
lashes.p.tint(V([1.0, .8, .6]))
ALL['body/lashes'] = (lashes, 'womanhair')
teeth = Skin(got['teeth'])
teeth.p.tint(V([.86, .79, .64]) * .85)
low = teeth.p.v[:, 1] < np.median(teeth.p.v[:, 1])
jaw = head.shapes['open'][np.argmin(((head.p.v - (teeth.p.v[low].mean(0) + V([0, -.03, .02]))) ** 2).sum(1))]
teeth.shapes = {k: np.where(low[:, None], jaw * {'open': 1, 'round': .25}.get(k, 0), 0) for k in SHAPES}
teeth.w = rigid(teeth.p, 'head').w
ALL['body/teeth'] = (teeth, 'clay')

n_head = head.p.normals(); q = head.p.v
bend_ = np.linalg.norm(head.shapes['round'], axis=1)
mouth_y = float(np.median(q[bend_ > .6 * bend_.max(), 1])); eye_y = float(EYES['l'][1])
nose = q[np.argmax(q[:, 2] - 9 * (np.abs(q[:, 0]) > .012) - 9 * (q[:, 1] > eye_y) - 9 * (q[:, 1] < mouth_y))]
face_tree, _ = tree_of(head.p)
SKULL = V([0, eye_y + .030, EYES['l'][2] - .090])


def soft(k, times):
    a = np.array([(f[i], f[i - 1]) for f in head.p.f for i in range(len(f))])
    count = np.bincount(a.ravel(), minlength=len(k))
    for _ in range(times):
        k = .5 * k + .5 * (np.bincount(a[:, 0], k[a[:, 1]], len(k)) + np.bincount(a[:, 1], k[a[:, 0]], len(k))) / np.maximum(count, 1)
    return k


# ---------------------------------------------------------------- hair that never lies flat
hair_tree, _ = tree_of(Skin(got['hairline']).p)
scalp = soft(np.array([1.0 if hair_tree.ray_cast(Vector(v - n * .004), Vector(n), .05)[0] is not None else 0.0 for v, n in zip(q, n_head)]), 5) * (q[:, 1] > eye_y - .050)
scalp = np.where(head.ear, 0, scalp)
# In front of the ear it ends where the ear begins.
scalp = scalp * (1 - np.clip((eye_y + .012 - q[:, 1]) / .012, 0, 1) * (q[:, 2] > ear_mid[2] - .004))
HAIR = ((.40, .235, .105), (.86, .600, .320))            # straw that has seen some fire
WHORL = SKULL + V([-.018, .092, -.040])
high = np.clip((q[:, 1] - eye_y - .035) / .05, 0, 1)
cap = head_of_hair(head, scalp, .34, .0045 + .0085 * high, WHORL, SKULL, (V(HAIR[0]) * .55, V(HAIR[0]) * 1.05), R)
cap.shapes = {}
# Tufts: each has a mind of its own.
TUFTS = [(V(at), V(way), size) for at, way, size in (
    ((-.018, .100, -.050), (-.35, 1.0, -.35), .024), ((.030, .098, -.030), (.55, 1.0, .10), .020), ((.052, .070, .030), (.95, .55, .45), .022), ((-.056, .062, .020), (-1.0, .45, .25), .022),
    ((.012, .088, .058), (.35, .85, .75), .022), ((-.030, .080, .062), (-.55, .70, .80), .020), ((.066, .025, -.045), (1.0, .30, -.35), .022), ((-.066, .020, -.050), (-1.0, .15, -.45), .022), ((.010, .045, -.098), (.25, .35, -1.0), .024), ((-.035, .000, -.092), (-.55, -.25, -1.0), .022))]


def tangent(v, n):
    return v - n * (v * n).sum(1, keepdims=True)


def comb(at, nn, up, wild):
    """Away from the whorl, over the head; and wherever a tuft stands, with that."""
    way = tangent(at - WHORL, nn); way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-6)
    front = np.clip((at[:, 2] - SKULL[2] - .035) / .04, 0, 1) * np.clip((at[:, 1] - eye_y - .03) / .03, 0, 1)
    way = way + front[:, None] * V([.55, .1, .25])        # the fringe was combed to one side, this morning
    lean = np.stack([noise3(at, 34, 2, 2), noise3(at, 34, 2, 3), noise3(at, 34, 2, 4)], 1)
    way = way + nn * up + lean * wild
    stand = np.zeros(len(at))
    for c, w, size in TUFTS:
        k = np.exp(-((at - SKULL - c) ** 2).sum(1) / size ** 2)[:, None]
        way = way * (1 - .85 * k) + w / np.linalg.norm(w) * 1.0 * k; stand = np.maximum(stand, k[:, 0])
    return way, stand


ragged = lambda n: np.clip(R.gamma(9, 1 / 9, n), .5, 1.7)
STRANDS, SINGLE = (0, .505, 1, 1), (0, .004, .5, .495)
top_of = lambda at: np.clip((at[:, 1] - eye_y - .020) / .055, 0, 1)
grows = np.clip(scalp * 1.6 - .25, 0, 1); edge = np.clip(scalp * (1 - scalp) * 4, 0, 1) * (scalp > .08)


def coat(where, count, wide, long_, steps, up, wild, box=STRANDS, cells=6, tint=HAIR, **more):
    at, nn, tri, k = scatter(head.p, where + 1e-9, count, R)
    ok = (where[tri] * k).sum(1) > .10; at, nn = at[ok], nn[ok]; nn = nn / np.linalg.norm(nn, axis=1, keepdims=True)
    way, stand = comb(at, nn, up, wild)
    top = top_of(at); near_ear = np.exp(-((at - ear_mid * [0, 1, 1] - np.stack([np.sign(at[:, 0]) * .072, 0 * top, 0 * top], 1)) ** 2).sum(1) / .040 ** 2)
    length = (long_[0] + (long_[1] - long_[0]) * top) * ragged(len(at)) * (1 - .55 * near_ear) * (1 + .25 * stand)
    piece, who = strands(at, nn, way, length, R, wide, steps, tint=tint, box=box, cells=cells, **more)
    piece.soft = rounded(piece, who, at, nn, SKULL, .5)
    return piece


dark = tuple(tuple(c * .66 for c in t) for t in HAIR)
coats = [
    coat(grows, 800, (.010, .016), (.016, .034), 4, .20, .22, tint=dark, bend=.60, curl=.25, root=.65),
    coat(grows, 2400, (.0045, .0085), (.020, .050), 5, .34, .42, bend=.85, curl=.75, root=.6, thin=.5),
    coat(grows, 700, (.0030, .0055), (.022, .056), 5, .62, .70, bend=.80, curl=.95, root=.65, thin=.55),
    coat(edge, 800, (.0020, .0036), (.012, .026), 3, .22, .30, box=SINGLE, cells=10, bend=.3, curl=.2, root=.95, dip=.0004),
    coat(grows, 240, (.0020, .0034), (.026, .066), 7, .85, .85, box=SINGLE, cells=10, bend=.60, curl=1.1, root=.9),
]
# The brows: fair, and always a little surprised.
arch = lambda t: V([.0125 + .041 * t, eye_y + .0195 + .0070 * math.sin(min(1, t * 1.2) * math.pi * .62) - .0050 * max(0, t - .55) / .45])
at, nn, way = [], [], []
for side in (-1, 1):
    for _ in range(130):
        t = R.random() ** .85; ax, ay = arch(t)
        hit = face_tree.ray_cast(Vector((side * ax, ay + R.normal(0, .0018 * (1.15 - .6 * t)), .4)), Vector((0, 0, -1)))
        at.append(V(hit[0])); nn.append(V(hit[1])); way.append(V([side * (.50 + .75 * t), .60 - .85 * t, 0]) + V(hit[1]) * .20 + R.normal(0, .12, 3))
at, nn, way = V(at), V(nn), V(way)
brow, who_b = strands(at, nn, way, R.uniform(.0050, .0092, len(at)) * ragged(len(at)), R, (.0016, .0032), 2, bend=.05, tint=((.34, .20, .09), (.66, .44, .22)), box=SINGLE, cells=10, dip=.0006, curl=.12)
brow.soft = rounded(brow, who_b, at, nn, V([0, eye_y, EYES['l'][2] - .06]), .2)


def as_hair(list_, carried=0):
    """carried: how many points at the end belong to the face and move with it."""
    p = join(list_); p.soft = np.vstack([c.soft for c in list_])
    # Nothing hangs into his eyes, and nothing goes through his skin.
    for i, v in enumerate(p.v[:len(p.v) - carried]):
        a, n, _, _ = face_tree.find_nearest(Vector(v)); far = (v - V(a)).dot(V(n))
        if far < .0012:
            p.v[i] = v + V(n) * (.0012 - far)
    s = rigid(p, 'head'); s.shapes = {}
    near = ride(p.v[-carried:]); s.shapes = {k: np.vstack([np.zeros((len(p.v) - carried, 3)), d]) for k, d in near.items()}
    return s


ALL['body/cap'] = (cap, 'womanhair')
ALL['body/hair'] = (as_hair(coats + [brow], len(brow.v)), 'womanhair')
dice, R = R, np.random.default_rng(77)
low_coats = [coat(grows, 560, (.013, .021), (.022, .050), 3, .36, .40, bend=.85, curl=.6, root=.7, thin=.45), coat(grows, 260, (.008, .013), (.026, .058), 3, .70, .70, bend=.7, curl=.8, root=.7, thin=.5)]
R = dice
ALL['low/body/hair'] = (as_hair(low_coats + [brow], len(brow.v)), 'womanhair')
say('hair', sum(len(c.f) for c in coats), 'quads, on Low', sum(len(c.f) for c in low_coats))

# ---------------------------------------------------------------- the shirt, which was cut for somebody wider
WAIST = float(bone_at('spine_02')[1]) - .015
throat = V([0, neck[1] - .052, 0]); nape = V([0, neck[1] + .012, 0])
chest_z = float(q[np.abs(q[:, 1] - throat[1]) < .02][:, 2].max()); nape_z = float(q[np.abs(q[:, 1] - nape[1]) < .02][:, 2].min())
slant = V([0, chest_z - nape_z, 0]) + V([0, 0, nape[1] - throat[1]]); slant /= np.linalg.norm(slant)


def loose(s):
    k = Skin.__new__(Skin); k.p, k.w = s.p, s.w
    return k


shirt = coarse.copy().only((coarse.group(FINGERS) < .5) & (c_[:, 1] > WAIST - .12) & (coarse.group('head|thigh.*') < .3) & (down_c < CUFF + .06))
cut(shirt, V([0, throat[1], chest_z]), slant)
for sx in (-1, 1):
    e_, w_ = elbow * [sx, 1, 1], arm_way * [sx, 1, 1]
    arm = shirt.copy().only(shirt.p.v[:, 0] * sx > shoulder[0] + .02, whole=False)
    rest = shirt.copy().only(shirt.p.v[:, 0] * sx <= shoulder[0] + .021)
    cut(arm, e_ + w_ * CUFF, w_)
    shirt = loose(together(rest, arm))
sewn(shirt, .0006)
cut(shirt, V([0, WAIST - .060, 0]), V([0, -1, 0]))
shirt.p.uv = np.array([(shirt.p.v[i][0] * 2.2 + shirt.p.v[i][2] * 1.1, shirt.p.v[i][1] * 2.2) for f in shirt.p.f for i in f])
finer(shirt)
trunk = coarse.copy().only((c_[:, 1] > WAIST - .30) & (c_[:, 1] < neck[1] + .12) & (coarse.group(FINGERS) < .5))
standing = Pose(rig, 'stand')
KEPT = f'{OUT}/cloth.pkl'
kept = pickle.load(open(KEPT, 'rb')) if os.path.exists(KEPT) and 'AGAIN' not in os.environ else {}


def dropped(name, make):
    """What takes most of the time is kept."""
    if name not in kept:
        s = make(); kept[name] = (s.p, s.w); pickle.dump(kept, open(KEPT, 'wb'))
    s = Skin.__new__(Skin); s.p, s.w = kept[name][0].copy(), kept[name][1].copy()
    return s


shirt = dropped('shirt', lambda: linen(shirt, trunk, standing, bone_at, WAIST, say, wide=2.1, long=2.6, bend=1.3, cap=.07, tall=TOLD, roll=True))
# The weave runs round the arm. Laid on from the front alone, it would shrink to a line at the sides.
on_arm = shirt.group('upperarm.*|lowerarm.*|hand.*') > .5
arm_line = (wrist - shoulder) / np.linalg.norm(wrist - shoulder)
sleeve_x = np.cross(arm_line, V([0, 0, 1])); sleeve_x /= np.linalg.norm(sleeve_x); sleeve_z = np.cross(arm_line, sleeve_x)
off_ = mirror(shirt.p.v) - shoulder; far_down = off_ @ arm_line
turn_a = np.arctan2(off_ @ sleeve_x, off_ @ sleeve_z); round_u = turn_a * .058 * 2.2; whole_turn = math.tau * .058 * 2.2
uv_, at_uv = shirt.p.uv.copy(), 0
for f in shirt.p.f:
    if all(on_arm[i] for i in f):
        most = max(turn_a[i] for i in f)
        uv_[at_uv:at_uv + len(f)] = [(round_u[i] + (whole_turn if most - turn_a[i] > math.pi else 0), far_down[i] * 2.2) for i in f]
    at_uv += len(f)
shirt.p.uv = uv_

# ---------------------------------------------------------------- the jerkin: wool, without sleeves, open in front down to the belt
STRAP = shoulder[0] - .002


def darned(s):
    """Where three seams meet, a pinhole can stay open. It is drawn together."""
    for ring in loops(s.p, 2):
        if np.linalg.norm(np.diff(s.p.v[ring + ring[:1]], axis=0), axis=1).sum() < .12:
            s.p.v[ring] = s.p.v[ring].mean(0)
    return sewn(s, .0008)


def patched(s, most=.14):
    """Closes every small hole with a patch."""
    n = s.p.normals(); faces, uv = list(s.p.f), [s.p.uv]
    for ring in loops(s.p, 2):
        if np.linalg.norm(np.diff(s.p.v[ring + ring[:1]], axis=0), axis=1).sum() > most:
            continue
        a, b, c = s.p.v[ring[0]], s.p.v[ring[len(ring) // 3]], s.p.v[ring[2 * len(ring) // 3]]
        if np.cross(b - a, c - a).dot(n[ring].mean(0)) < 0:
            ring = ring[::-1]
        for k in range(1, len(ring) - 1):
            f = (ring[0], ring[k], ring[k + 1]); faces.append(f); uv.append(np.stack([s.p.v[list(f), 0] * 2.2, s.p.v[list(f), 1] * 2.2], 1))
    s.p.f, s.p.uv = faces, np.concatenate(uv)
    return s


def jerkin_():
    b = coarse.copy().only((c_[:, 1] > WAIST - .12) & (c_[:, 1] < neck[1] + .06) & (np.abs(c_[:, 0]) < shoulder[0] + .09) & (coarse.group('head|neck.*|lowerarm.*|thigh.*') < .6))
    for sx in (-1, 1):
        cut(b, V([sx * STRAP, shoulder[1] + .03, shoulder[2]]), V([sx * 1.0, .22, 0]))
    cut(b, V([0, WAIST - .035, 0]), V([0, -1, 0]))
    cut(b, V([0, throat[1] - .012, chest_z]), slant)
    sewn(b, .0008); darned(b); finer(b)
    fit(b, trunk, standing, np.full(len(b.p.v), .0135), 12)
    edge_ = [i for ring in loops(b.p) for i in ring]
    b.p.v = calm(b.p.v, b.p.f, 12, .5, edge=edge_)
    tree = tree_of(Piece(standing.put(trunk.p.v, trunk.w), trunk.p.f, trunk.p.uv))[0]
    for _ in range(8):
        at, out, far = off_skin(tree, b.p.v)
        b.p.v = b.p.v + out * np.maximum(.0125 - far, 0)[:, None]
        b.p.v = calm(b.p.v, b.p.f, 1, .35, edge=edge_)
    y = b.p.v[:, 1]
    b.p.v += b.p.normals() * (.0050 * np.exp(-((y - WAIST - .05) / .07) ** 2) * noise3(b.p.v * V([1, 4.0, 1]), 8, 2, 3) + .0030 * noise3(b.p.v * V([1, 1.6, 1]), 7, 2, 5))[:, None]
    b.p.v = standing.back(b.p.v, b.w)
    return b


jerkin = dropped('jerkin', jerkin_)
OPENS = lambda y: .010 + max(0, y - WAIST) * .150        # half of the opening, at a height
halves = []
for sx in (-1, 1):
    h_ = jerkin.copy(); normal = V([-sx * 1.0, .150, 0]); normal /= np.linalg.norm(normal)
    cut(h_, V([sx * .010, WAIST, 0]), normal)
    front_half = h_.copy().only(h_.p.v[:, 2] > .0, whole=False)
    b_ = jerkin.copy(); cut(b_, V([0, 0, 0]), V([-sx, 0, 0])); back_half = b_.copy().only(b_.p.v[:, 2] <= .012, whole=False)
    cut(front_half, V([0, 0, .004]), V([0, 0, -1])); cut(back_half, V([0, 0, .004]), V([0, 0, 1]))
    halves += [front_half, back_half]
jerkin = loose(together(*halves))
sewn(jerkin, .0008); darned(jerkin)
jerkin.p.uv = np.array([(math.atan2(jerkin.p.v[i][0], jerkin.p.v[i][2]) * .38, jerkin.p.v[i][1] * 2.1) for f in jerkin.p.f for i in f])
body_tree, _ = tree_of(jerkin.p)
holes_ = [ring for ring in loops(jerkin.p) if abs(jerkin.p.v[ring][:, 0].mean()) > .1]        # round the arms it stands off a little: the sleeves come out below it
for ring in holes_:
    near = np.min(np.linalg.norm(jerkin.p.v[:, None] - jerkin.p.v[ring][None], axis=2), axis=1)
    jerkin.p.v = jerkin.p.v + jerkin.p.normals() * (.0085 * np.exp(-(near / .018) ** 2))[:, None]
body_tree, _ = tree_of(jerkin.p)
trims = [hem(jerkin.p.v[ring], .0038) for ring in loops(jerkin.p)]
# The linen below it is pressed flat, and puffs out again beyond its edges.
at, out, far = off_skin(body_tree, shirt.p.v)
rim_far = np.min([np.min(np.linalg.norm(shirt.p.v[:, None] - even_ring(jerkin.p.v[r], 360)[None], axis=2), axis=1) for r in loops(jerkin.p)], axis=0)
outside_ = np.linalg.norm(shirt.p.v - at - out * far[:, None], axis=1) > .010
sleeve = shirt.group('upperarm.*|lowerarm.*') > .55
below = np.where(sleeve, (far < .022) & (rim_far < .046), far < .055)
press = np.where(outside_, np.clip(1.15 - rim_far / .030, 0, 1), 1.0) * below
hidden = ~outside_ & ~sleeve & (rim_far > .034) & (far < .055) | (shirt.p.v[:, 1] < WAIST - .028)
down_ = np.minimum(np.where(sleeve, -.0080, -.0050) - far, 0) * press
i_, j_, n_ = links(shirt.p.f, len(shirt.p.v))
for _ in range(8):
    down_ = np.minimum(down_, .92 * np.bincount(i_, down_[j_], len(down_)) / n_)
shirt.p.v = shirt.p.v + out * np.where(far < .07, down_, 0)[:, None]
near_wool = np.where(outside_ | sleeve, np.clip(1 - rim_far / .055, 0, 1), 1.0) * (far < np.where(sleeve, .040, .050))
for _ in range(6):
    near_wool = np.maximum(near_wool, .5 * near_wool + .5 * np.bincount(i_, near_wool[j_], len(near_wool)) / n_)
shirt.w = shirt.w * (1 - near_wool[:, None]) + follow(shirt.p, jerkin, 4).w * near_wool[:, None]
patched(shirt).only(~hidden, whole=False)
say('jerkin', len(jerkin.p.v), 'edges', [len(r) for r in loops(jerkin.p)])


def front_at(x, y, out=0.0):
    hit = body_tree.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)), .6 - shoulder[2] - .02)
    return V(hit[0]) + V([0, 0, out]) if hit[0] is not None else None


# Two pairs of points hold it together above the belt. A third has torn off.
cords = []
for y in (WAIST + .075, WAIST + .150):
    a, b_ = (front_at(sx * (OPENS(y) + .012), y, .004) for sx in (-1, 1))
    if a is None or b_ is None:
        continue
    m = (a + b_) / 2 + V([0, 0, .004])
    cords.append(tube([a, m, b_], .0021, 5, .05, 10))
    for sx, p in ((-1, a), (1, b_)):
        cords.append(tube([m, m + V([sx * .012, -.020, .004]), m + V([sx * .010, -.060, .000])], .0019, 5, .05, 8))
lacing = follow(join([c.tint(V([.80, .66, .46])) for c in cords]), jerkin, 6)

# Its skirt, a hand's breadth over the thighs, slit in front.
TOPY, HEM_, AROUND, DOWN = WAIST - .012, WAIST - .235, 96, 14
axis = V([0, 0, float(jerkin.p.v[np.abs(jerkin.p.v[:, 1] - TOPY) < .012][:, 2].mean())])


def ring_at(y, n):
    r = []
    for i in range(n):
        a = i / n * math.tau
        hit = body_tree.ray_cast(Vector((math.sin(a) * .6, y, axis[2] + math.cos(a) * .6)), Vector((-math.sin(a), 0, -math.cos(a))), .56)
        r.append(.6 - hit[3] if hit[0] is not None else np.nan)
    r = np.array(r); bad = np.isnan(r) | np.array([min(i, n - i) < 5 for i in range(n)])
    r[bad] = np.interp(np.nonzero(bad)[0], np.nonzero(~bad)[0], r[~bad], period=n)
    for _ in range(5):
        r = (np.roll(r, 1) + r * 2 + np.roll(r, -1)) / 4
    return r


band_r = ring_at(TOPY, AROUND)
legs = coarse.copy().only((c_[:, 1] < WAIST + .12) & (coarse.group(FINGERS + '|lowerarm.*|upperarm.*') < .2))
GAP = .030                                               # half of the slit in front, as an angle


def peplum_():
    def at(s, t):
        a = GAP + s * (math.tau - 2 * GAP); i = a / math.tau * AROUND
        r0 = np.interp(i, np.arange(AROUND + 1), np.append(band_r, band_r[0]))
        pleat = math.sin(a * 11 + 1.1 * math.sin(a * 2 + 1)) * (.003 + .017 * t) + math.sin(a * 23) * .003 * (1 - t)
        return axis + V([math.sin(a) * (r0 + .008 + .060 * t ** .8 + pleat), TOPY - (TOPY - HEM_) * t, math.cos(a) * (r0 + .008 + .055 * t ** .8 + pleat)])
    p = sheet(AROUND, DOWN, at, lambda s, t: (s * 2.4, t * .5))
    if p.normals()[AROUND * 7].dot(p.v[AROUND * 7] - axis - V([0, p.v[AROUND * 7][1], 0])) < 0:
        p.flip()
    s = rigid(p, 'pelvis')
    s.p.v = standing.put(s.p.v, s.w)
    held = np.clip(1 - (np.arange(len(p.v)) // (AROUND + 1)) / 1.5, 0, 1)
    fall(s, together(legs), standing, np.zeros(len(p.v)), held, frames=44, bend=2.6, heavy=.5, rub=10, thick=.007, apart=False, say=say)
    s.p.v = standing.back(calm(s.p.v, s.p.f, 1, .3, held), s.w)
    return s


peplum = dropped('peplum', peplum_)
rim_p = list(range(AROUND + 1)) + [(AROUND + 1) * j + AROUND for j in range(1, DOWN + 1)] + [(AROUND + 1) * DOWN + i for i in range(AROUND - 1, -1, -1)] + [(AROUND + 1) * j for j in range(DOWN - 1, 0, -1)]
one_skirt(peplum, TOPY - .02, .20, .80, .0)
k = np.clip(1 - (TOPY - peplum.p.v[:, 1]) / .06, 0, 1)[:, None]
peplum.w = peplum.w * (1 - k) + follow(peplum.p, jerkin, 8).w * k

# ---------------------------------------------------------------- hose of brown wool, one knee mended, and shoes
hose = coarse.copy().only((c_[:, 1] < WAIST - .02) & (c_[:, 1] > .045) & (coarse.group('calf.*|foot.*|thigh.*|pelvis|spine_01|ball.*') > .5))
finer(sewn(hose))
n = hose.p.normals(); y = hose.p.v[:, 1]
knee, ankle = bone_at('calf_l'), bone_at('foot_l')
crease = noise3(hose.p.v * V([1, 5.0, 1]), 9, 2, 4)
bags = .0085 * np.exp(-((y - knee[1]) / .055) ** 2) + .0095 * np.exp(-((y - ankle[1] - .115) / .045) ** 2) + .0022
hose.p.v = hose.p.v + n * (.0052 + .0075 * np.exp(-((y - ankle[1] - .11) / .04) ** 2) + crease * bags)[:, None]
hose.p.uv = np.array([(math.atan2(hose.p.v[i][2] - knee[2], abs(hose.p.v[i][0]) - knee[0]) * .30, hose.p.v[i][1] * 3) for f in hose.p.f for i in f])
seam_fix = 0
uv_, at_uv = hose.p.uv, 0
for f in hose.p.f:                                       # behind the leg the picture meets itself
    u = uv_[at_uv:at_uv + len(f), 0]
    if u.max() - u.min() > .9:
        u[u < 0] += math.tau * .30
    at_uv += len(f)
shoes = Skin(got['shoes']); shoes.p.uv *= 2.0
shoes.p.v = shoes.p.v + shoes.p.normals() * (.0045 * np.clip((shoes.p.v[:, 1] - .05) / .05, 0, 1))[:, None]
# Where the shoe begins the hose lies flat on the leg, and farther down it is not there.
shoe_top = float(shoes.p.v[:, 1].max()); inside_ = np.clip((shoe_top + .012 - hose.p.v[:, 1]) / .020, 0, 1)
at, out, far = off_skin(tree_of(coarse.p)[0], hose.p.v)
hose.p.v = hose.p.v - out * (np.maximum(far - .0010, 0) * inside_)[:, None]
hose.only(hose.p.v[:, 1] > shoe_top - .045, whole=False)
hose_tree, _ = tree_of(hose.p)


def patch_on(tree, mid, way, wide, tall, lean, out, tile=6.0, nu=9, nv=11):
    """A piece of cloth sewn on something: it takes the shape of what it lies on."""
    way = V(way, float); way /= np.linalg.norm(way); x = np.cross(V([0, 1, 0]), way); x /= np.linalg.norm(x); up = np.cross(way, x)
    x, up = x * math.cos(lean) + up * math.sin(lean), up * math.cos(lean) - x * math.sin(lean)

    def at(s, t):
        a, b = (s - .5) * wide * (1 + .06 * math.sin(t * 5)), (t - .5) * tall * (1 + .05 * math.sin(s * 6))
        o = V(mid) + x * a + up * b
        hit = tree.ray_cast(Vector(o + way * .12), Vector(-way), .3)
        rim = min(s, 1 - s, t, 1 - t)
        return (V(hit[0]) if hit[0] is not None else o) + way * (out * min(1, rim * 8) + .0006)
    p = sheet(nu, nv, at, lambda s, t: (s * wide * tile, t * tall * tile))
    if p.normals()[len(p.v) // 2] @ way < 0:
        p.flip()
    inset = lambda t: at(.5 + .44 * (np.interp(t, [0, .25, .5, .75, 1], [-1, 1, 1, -1, -1])), .5 + .44 * (np.interp(t, [0, .25, .5, .75, 1], [-1, -1, 1, 1, -1]))) + way * .0012
    return p, thread([inset(t) for t in np.linspace(0, 1, 28)], .0009, (1.6, 1.4, 1.1))


knee_r = knee * [-1, 1, 1]
patch1, seam1 = patch_on(hose_tree, knee_r + V([-.004, .010, 0]), (-.10, 0, 1), .085, .100, .12, .0034)
patch1 = follow(patch1, hose, 5); seam1 = follow(seam1, hose, 5)

# ---------------------------------------------------------------- the belt, and what hangs from it
leather_ = V([.60, .44, .30])
BAND = [(-.016, .0080), (-.014, .0104), (.000, .0112), (.014, .0104), (.016, .0080)]
rings_ = [ring_at(TOPY + h_, 96) + o_ for h_, o_ in BAND]


def band_(s, t):
    j, i = round(t * (len(BAND) - 1)), round(s * 96) % 96; a = i / 96 * math.tau
    return axis + V([math.sin(a) * rings_[j][i], TOPY + BAND[j][0] + .006 * math.cos(a) - .010 * math.exp(-((math.atan2(math.sin(a), math.cos(a)) - .9) / .5) ** 2), math.cos(a) * rings_[j][i]])


q_ = peplum.p.v; a_ = np.arctan2(q_[:, 0] - axis[0], q_[:, 2] - axis[2]) % math.tau
room = np.interp(a_, np.arange(97) / 96 * math.tau, np.append(rings_[0], rings_[0][0])) - .0035 + np.maximum(0, TOPY - .014 - q_[:, 1]) * 1.5
r_ = np.hypot(q_[:, 0] - axis[0], q_[:, 2] - axis[2])
q_[:, [0, 2]] -= (q_[:, [0, 2]] - axis[[0, 2]]) * (np.maximum(0, r_ - room) * (q_[:, 1] > TOPY - .05) / np.maximum(r_, .05))[:, None]
belt = sheet(96, len(BAND) - 1, band_, lambda s, t: (s * 2.4, t * .10), closed_u=True)
if belt.normals()[96 * 2][2] < 0:
    belt.flip()
belt.tint(leather_)
front_z = rings_[2][0]
hang_at = lambda a, dy=0.0, out=.004: axis + V([math.sin(a) * (np.interp(a % math.tau, np.arange(97) / 96 * math.tau, np.append(rings_[2], rings_[2][0])) + out), TOPY + dy, math.cos(a) * (np.interp(a % math.tau, np.arange(97) / 96 * math.tau, np.append(rings_[2], rings_[2][0])) + out)])
tongue = tube([hang_at(.10, .006), hang_at(.22, .002, .010), hang_at(.30, -.035, .014), hang_at(.33, -.085, .013)], .0052, 6, .08, 12)      # the long end, tucked through and hanging
tongue.tint(leather_ * .95)
buckle = tube([(x * .013, y * .017 + TOPY + .006, axis[2] + front_z + .005) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], .0028, 7, .1, 24, closed=True)
irons, softs = [buckle, tube([(-.014, TOPY + .006, axis[2] + front_z + .007), (.018, TOPY + .006, axis[2] + front_z + .009)], .0021, 6, .1, 6)], []
# The jacks: spring tongs of iron, with which a neck of glass is drawn in. And the rag that is always wet.
o = hang_at(-1.02, -.020, .014); f2 = rot(0, -1.02, 0)
for sx in (-1, 1):
    irons.append(tube([o + f2 @ V([0, .012, 0]), o + f2 @ V([sx * .013, -.004, .002]), o + f2 @ V([sx * .016, -.050, .006]), o + f2 @ V([sx * .010, -.120, .010]), o + f2 @ V([sx * .012, -.225, .012])], lambda t: .0052 - .0026 * t, 6, .1, 16))
softs.append(tube([hang_at(-1.02, .012, .008), o + f2 @ V([0, .010, .010]), o + f2 @ V([0, -.008, .002])], .0036, 6, .05, 8).tint(leather_ * .8))
o = hang_at(.86, .010, .006); face = rot(0, .86, 0)
rag = sheet(10, 14, lambda s, t: o + face @ V([(s - .5) * (.040 + .070 * t) + .008 * math.sin(t * 6), .004 - t * .20 - .045 * s * t, .008 + .012 * math.sin(s * 10 + t * 3) * (.4 + t) + .040 * t]), lambda s, t: (s * .6, t * 1.2))
ring_ = list(range(11)) + [11 * j + 10 for j in range(1, 15)] + [14 * 11 + i for i in range(9, -1, -1)] + [11 * j for j in range(13, 0, -1)]
rag = sewn_up(cloth_of(rag if rag.normals()[80].dot(face @ V([0, 0, 1])) > 0 else rag.flip(), .0025, ring_))

# A burnt finger in a strip of linen, and one more on the other hand.
coarse_v = coarse.p.v


def wrapped(bone, a, b, turns=5):
    """Linen round a finger, between two places along its bone."""
    p0, p1 = bone_at(bone), bone_at(bone, 'tail'); w = (p1 - p0) / np.linalg.norm(p1 - p0); L = np.linalg.norm(p1 - p0)
    base = bone.rsplit('_', 2)[0] + '_.*' + bone[-2:]
    mine = coarse_v[(coarse.group(base) > .5) & (np.abs((coarse_v - p0) @ w - L * (a + b) / 2) < L * .8)]
    x = np.cross(w, V([0, 0, 1.0])); x /= np.linalg.norm(x); z = np.cross(w, x)
    mid = mine.mean(0); mid = mid - w * ((mid - p0) @ w); r = np.percentile(np.linalg.norm(np.stack([(mine - mid) @ x, (mine - mid) @ z], 1), axis=1), 72)
    p = sheet(14, 12, lambda s, t: mid + w * L * (a + (b - a) * t) + (x * math.cos(s * math.tau) + z * math.sin(s * math.tau)) * (r + .0012 + .0011 * abs(math.sin((t * turns + s) * math.pi)) - .0020 * abs(t * 2 - 1) ** 8), lambda s, t: (s * .2, t * .15), closed_u=True)
    return p if p.normals()[14 * 6] @ (p.v[14 * 6] - p.v[14 * 6:14 * 7].mean(0)) > 0 else p.flip()


bandage = follow(join([wrapped('index_02_l', -.25, 1.05), wrapped('middle_02_r', .0, .95, 4)]), coarse, 4)

# ---------------------------------------------------------------- where the skin is painted
def spot(p, at, r):
    return np.exp(-((p - V(at)) ** 2).sum(1) / r ** 2)


lip = np.clip(bend_ / bend_.max() * 1.6 - .5, 0, 1) * (np.abs(q[:, 1] - mouth_y) < .012) * (np.abs(q[:, 0]) < .028)
brow_on = np.clip(np.exp(-np.min([((np.abs(q[:, 0]) - arch(t)[0]) ** 2 + (q[:, 1] - arch(t)[1]) ** 2) / .0038 ** 2 for t in np.linspace(0, 1, 24)], axis=0)) * (q[:, 2] > EYES['l'][2] - .03), 0, 1)
cheeks = sum(spot(q, (s_ * .040, nose[1] + .010, nose[2] - .032), .024) for s_ in (-1, 1))
ears = np.clip((np.abs(q[:, 0]) - .078) / .010, 0, 1) * head.ear
chin = np.clip((mouth_y + .012 - q[:, 1]) / .02, 0, 1) * np.clip((q[:, 1] - mouth_y + .075) / .03, 0, 1) * (q[:, 2] > SKULL[2] - .01) + .8 * spot(q, (0, mouth_y + .016, nose[2] - .02), .018)
stubble = np.clip(soft(np.clip(chin, 0, 1), 6) * (1 - lip), 0, 1)
soot = spot(q, (-.050, nose[1] + .004, nose[2] - .036), .011) + .8 * spot(q, (.020, eye_y + .055, nose[2] - .030), .010) + .35 * np.clip(noise3(q, 13, 4, 7), 0, 1)
flush = .55 * cheeks + .50 * spot(q, nose, .017) + .42 * ears
av = mirror(arms.p.v)
to_hand = np.clip(((av - elbow) @ arm_way) / np.linalg.norm(wrist - elbow), 0, 1.8)
fingers_ = np.clip(arms.group('(index|middle|ring|pinky|thumb)_0[123]_.'), 0, 1)
MASKS = {'body/head': {'scalp': np.clip(scalp, 0, 1), 'brow': brow_on, 'lip': np.clip(lip, 0, 1), 'flush': np.clip(flush, 0, 1), 'stubble': stubble, 'soot': np.clip(soot, 0, 1), 'burn': 0 * lip},
         'body/arms': {'scalp': 0 * to_hand, 'brow': 0 * to_hand, 'lip': 0 * to_hand, 'flush': np.clip((to_hand - .92) * 1.6, 0, 1) * .55, 'stubble': 0 * to_hand, 'soot': np.clip((to_hand - .6) * .9 + noise3(arms.p.v, 14, 4, 3) * .7, 0, 1) * .75, 'burn': np.clip(fingers_ + .35 * np.clip((to_hand - .75) * 3, 0, 1), 0, 1)}}

# What lies under linen and wool is not there: when he lifts his arms, it would come through.
in_linen = tree_of(shirt.p)[0]
gone = np.array([v[1] < neck[1] + .01 and any(t.ray_cast(Vector(v - n * .004), Vector(n), .045)[0] is not None for t in (in_linen, body_tree)) for v, n in zip(q, n_head)])
i_, j_, n_ = links(head.p.f, len(q))
for _ in range(4):
    gone &= np.bincount(i_, gone[j_], len(q)) >= n_ - .5
used = np.array(sorted({i for f in head.p.f if not all(gone[i] for i in f) for i in f}))
shapes_, ear_ = head.shapes, head.ear
head.only(~gone, whole=False)
head.shapes = {k: d[used] for k, d in shapes_.items()}; head.ear = ear_[used]
MASKS['body/head'] = {k: m[used] for k, m in MASKS['body/head'].items()}

# ---------------------------------------------------------------- shade, dye and dirt
say('shade')


def folds(p, much, times=6):
    """The light of the game is soft, so the valleys of a cloth carry some of their shade with them."""
    deep = ((calm(p.v, p.f, times, .6) - p.v) * p.normals()).sum(1)
    return 1 - np.clip(deep * much, -.35, .60)


def garment(name, s, material):
    ALL[name] = (loose(s), material)


sooty = np.clip(noise3(shirt.p.v, 6, 4, 5) * 1.1 + .05, 0, 1)
shirt.p.tint(V([.93, .87, .75])).tint(np.clip(.36 + .64 * hollow(shirt.p, [jerkin.p], .05) * folds(shirt.p, 95), 0, 1.2)).tint(1 - sooty[:, None] * V([.16, .19, .22]))
RUST = V([.66, .285, .115])
sheet_ = peplum.p.copy(); pieces_ = cloth_of(sheet_, .0045, rim_p)
wool = Skin.__new__(Skin); wool.p = join([jerkin.p, *trims, *pieces_]); wool.w = np.vstack([jerkin.w, *(follow(t, jerkin, 5).w for t in trims), peplum.w, peplum.w, np.vstack([peplum.w, peplum.w])])
wool.p.tint(RUST * 1.35).tint(np.clip((.45 + .55 * hollow(wool.p, [belt], .06)) * folds(wool.p, 60), 0, 1.25))
wool.p.c[len(jerkin.p.v):len(jerkin.p.v) + sum(len(t.v) for t in trims)] *= .74
# Sparks have been here: small dark rings on chest and skirt.
v = wool.p.v; burnt = np.zeros(len(v))
for _ in range(38):
    c0 = v[R.integers(len(v))]
    if c0[2] > .02:
        burnt = np.maximum(burnt, spot(v, c0, R.uniform(.004, .009)))
wool.p.tint(1 - .72 * burnt)
hose.p.tint(V([.50, .36, .25]) * 1.35).tint(np.clip((.45 + .55 * hollow(hose.p, [wool.p, shoes.p], .08)) * folds(hose.p, 70), 0, 1.2)).tint(np.clip(1 + noise3(hose.p.v, 5, 2, 3) * .16, .75, 1.2))
patch1.p.tint(V([.40, .46, .55]) * 1.2)                  # blue: Rowan had a piece left over. It is not a good blue.
hose_all = Skin.__new__(Skin); hose_all.p = join([hose.p, patch1.p, seam1.p]); hose_all.w = np.vstack([hose.w, patch1.w, seam1.w])
shoes.p.tint(V([.62, .45, .31]) * 1.35).tint(.5 + .5 * hollow(shoes.p, [hose.p], .05)).tint(np.clip(.6 + .4 * shoes.p.v[:, 1] / .08, .55, 1))
rag.tint(V([.66, .60, .50])).tint(.5 + .5 * hollow(rag, [], .05))
bandage.p.tint(V([.92, .87, .76])).tint(.62 + .38 * hollow(bandage.p, [], .01))
garment('outfit/shirt', shirt, 'bleached'); garment('outfit/jerkin', wool, 'wool'); garment('outfit/hose', hose_all, 'wool'); garment('outfit/shoes', shoes, 'leather')
belt_all = Skin.__new__(Skin); hung = follow(join([tongue, *softs]), jerkin, 60); hung.w[:] = hung.w.mean(0)
belt_all.p = join([belt, hung.p]); belt_all.w = np.vstack([follow(belt, jerkin, 8).w, hung.w])
garment('outfit/belt', belt_all, 'leather')
rag_ = follow(rag, jerkin, 40); rag_.w[:] = rag_.w.mean(0); garment('outfit/rag', together(rag_, bandage), 'bleached')
garment('outfit/lacing', lacing, 'sackcloth')
iron = follow(join(irons), jerkin, 60); iron.w[:] = iron.w.mean(0); garment('outfit/iron', iron, 'iron')

# ---------------------------------------------------------------- one skin picture, only what can be seen; then back into Blender
pack([(head.p, 1.0), (arms.p, .58)], 2048)
made = into_blender(ALL, rig, lambda m: m in ('skin', 'eye', 'womanhair'), MASKS)
n_tri = {n: sum(len(f.vertices) - 2 for f in o.data.polygons) for n, o in made.items()}
say(sum(v for k, v in n_tri.items() if not k.startswith('low/')), n_tri)
json.dump({'speed': move.speeds, 'eyes': {k: [round(float(c), 4) for c in v] for k, v in EYES.items()}, 'tall': round(TALL, 3), 'lips': [0.0, round(mouth_y, 4), round(float(q[(np.abs(q[:, 1] - mouth_y) < .006) & (np.abs(q[:, 0]) < .012)][:, 2].max()), 4)]}, open(f'{OUT}/tobias.json', 'w'))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/tobias.blend')
if QUICK:
    sys.exit()
skin_pictures(made, OUT, one('makehuman_system_assets/skins/young_caucasian_male/*diffuse.png'), {'masks': ('scalp', 'brow', 'lip'), 'marks': ('flush', 'stubble', 'soot'), 'burns': ('burn', 'burn', 'burn')}, lambda n: n not in ('body/head', 'body/arms', 'outfit/shirt'))
say('painted')
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/tobias.blend')
leave(rig, f'{OUT}/tobias.raw.glb')
say('exported', os.path.getsize(f'{OUT}/tobias.raw.glb') // 1000, 'kB')
