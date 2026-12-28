"""
Makes Bram, the blacksmith. usage, inside Blender with MPFB installed: smith.py -- <out folder>
Needs MAKEHUMAN, ANIMATIONS, TEX, like character.py. smith_textures.py paints his skin afterwards.

He is about fifty, broad, bald, with a short grey beard. Every mesh is called slot/thing and hangs on one skeleton.
His face has shapes: blink, smile, frown, raise, open, round. His eyes are bones, so that he can look at someone.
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
from drape import Pose, calm, finer, linen, loops, one_skirt, sewn, together, woollen
from kit import Piece, V, block, join, lathe, mnoise, noise3, sheet, tube
import people
from people import M, Mover, Skin, begin, blurred, cloth_of, follow, godot, hollow, one, outside, rigid, rounded, scatter, sewn_up, strands, thread, tree_of

OUT = sys.argv[sys.argv.index('--') + 1]
QUICK = 'QUICK' in os.environ                # no baking and no clips, to look at the shape
os.makedirs(OUT, exist_ok=True)
say = lambda *a: print('SMITH', *a, flush=True)
R = np.random.default_rng(12)
MPFB = os.path.dirname(sys.modules['bl_ext.user_default.mpfb'].__file__)

# ---------------------------------------------------------------- the person
macro = TargetService.get_default_macro_info_dict()
macro.update(gender=1.0, age=.76, muscle=.96, weight=.84, height=.50, proportions=.52)
macro['race'].update(caucasian=1, african=0, asian=0)
human = HumanService.create_human(macro_detail_dict=macro, scale=.1, detailed_helpers=True, extra_vertex_groups=True)


def target(path, weight, name=None):
    full = f'{MPFB}/data/targets/{path}.target.gz' if not path.startswith('faceunits') else one(f'faceunits01/targets/{path}.target')
    return TargetService.load_target(human, full, weight=weight, name=name or path.split('/')[1])


for name, k in {
    # A square, heavy head on a bull's neck.
    'head/head-square': .32, 'head/head-fat-incr': .22, 'head/head-age-incr': .6, 'head/head-scale-horiz-incr': .10, 'head/head-scale-vert-decr': .12, 'chin/chin-width-incr': .5, 'chin/chin-bones-incr': .3,
    'neck/neck-scale-horiz-incr': .9, 'neck/neck-scale-depth-incr': .6, 'neck/neck-double-incr': .25, 'neck/measure-neck-height-decr': .4,
    # A nose that met a hammer once, and tired, kind eyes.
    'nose/nose-volume-incr': .55, 'nose/nose-width2-incr': .5, 'nose/nose-width3-incr': .45, 'nose/nose-hump-incr': .6, 'nose/nose-point-width-incr': .4, 'nose/nose-scale-depth-incr': .2,
    'mouth/mouth-laugh-lines-in': .8, 'mouth/mouth-scale-horiz-incr': .25, 'forehead/forehead-trans-forward': .35, 'eyebrows/eyebrows-trans-forward': .5, 'eyebrows/eyebrows-angle-down': .25,
    # Shoulders, chest and arms of a man who swings iron, and the belly of one who likes the inn.
    'torso/torso-scale-horiz-incr': .55, 'torso/torso-scale-depth-incr': .5, 'torso/measure-shoulder-dist-incr': .55, 'torso/torso-muscle-dorsi-incr': .5, 'stomach/stomach-pregnant-incr': .22,
}.items():
    target(name, k)
for s in 'lr':
    for name, k in {'eyes/{}-eye-bag-incr': .55, 'eyes/{}-eye-bag-out': .3, 'eyes/{}-eye-eyefold-down': .4, 'eyes/{}-eye-corner2-down': .35, 'eyes/{}-eye-scale-decr': .15, 'cheek/{}-cheek-bones-incr': .35, 'cheek/{}-cheek-volume-incr': .2, 'ears/{}-ear-scale-incr': .35, 'ears/{}-ear-lobe-incr': .5,
                    'arms/{}-upperarm-muscle-incr': .5, 'arms/{}-upperarm-shoulder-muscle-incr': .5, 'arms/{}-lowerarm-muscle-incr': .8, 'arms/{}-lowerarm-scale-horiz-incr': .3, 'arms/{}-lowerarm-scale-depth-incr': .3}.items():
        target(name.format(s), k)
# A face is never the same on both sides.
target('eyebrows/eyebrows-trans-up', .0)
target('nose/nose-trans-out', .06); target('eyes/l-eye-height2-decr', .22); target('mouth/mouth-trans-in', .05)

UNITS = {
    'blink': {'eyeBlinkLeft': 1, 'eyeBlinkRight': 1},
    'smile': {'mouthSmileLeft': .75, 'mouthSmileRight': .85, 'cheekSquintLeft': .7, 'cheekSquintRight': .7, 'eyeSquintLeft': .45, 'eyeSquintRight': .45},
    'frown': {'browDownLeft': .9, 'browDownRight': .9, 'mouthPressLeft': .3, 'mouthPressRight': .3},
    'raise': {'browInnerUp': .5, 'browOuterUpLeft': .9, 'browOuterUpRight': .5, 'eyeWideLeft': .25, 'eyeWideRight': .2},
    'open': {'jawOpen': .62, 'mouthLowerDownLeft': .25, 'mouthLowerDownRight': .25},
    'round': {'mouthFunnel': .55, 'mouthPucker': .5, 'jawOpen': .16},
}
for name in sorted({u for parts in UNITS.values() for u in parts}):
    target(f'faceunits/{name}', 0.0, name)
rig = HumanService.add_builtin_rig(human, 'game_engine')


def wear(path, kind='Clothes'):
    before = set(bpy.data.objects)
    HumanService.add_mhclo_asset(one(path + '/*.mhclo'), human, asset_type=kind, subdiv_levels=0, material_type='GAMEENGINE')
    return next(o for o in bpy.data.objects if o not in before and o.type == 'MESH')


VIKING = 'suits02/clothes/rehmanpolanski_viking_'
got = {
    'eyes': wear('makehuman_system_assets/eyes/high-poly', 'Eyes'),
    'lashes': wear('makehuman_system_assets/eyelashes/eyelashes01', 'Eyelashes'),
    'hairline': wear('makehuman_system_assets/hair/short04', 'Hair'),
    'teeth': wear('makehuman_system_assets/teeth/teeth_base', 'Teeth'),
    'beard': wear('bodyparts05/clothes/grinsegold_beard_sigmund_wip'),
    'tunic': wear(VIKING + 'tunic'), 'trousers': wear(VIKING + 'pants'), 'boots': wear(VIKING + 'boots'),
}
bpy.context.view_layer.update()
begin(rig)
eyes = Skin(got['eyes'])
part = eyes.parts()
wide_ = {k: np.ptp(eyes.p.v[part == k], axis=0).max() for k in set(part)}
ball = [k for k in wide_ if wide_[k] <= np.median(list(wide_.values()))]
eyes.only(np.isin(part, ball))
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


def heavier(clip, bone, G, t):
    """He carries more in front and on his shoulders than the man these clips were recorded for."""
    turn = lambda axis, deg: np.array(Matrix.Rotation(math.radians(deg), 3, axis))
    side = {'_l': 1, '_r': -1}.get(bone[-2:], 0)
    if clip in ('stand', 'walk', 'talk'):
        if bone.startswith('spine'):
            return turn('X', -1.5) @ G
        if bone.startswith('thigh') or bone.startswith('calf'):
            return turn('Y', side * (5.5 if clip != 'walk' else 2.5)) @ G
        if bone.startswith('foot'):
            return turn('Z', -side * 6) @ G
    return G


LIB1 = glob.glob(f"{os.environ['ANIMATIONS']}/universal_animation_librarystandard/*/Godot/*.glb")[0]
move.bring(LIB1, {'Idle_Loop': ('stand', 11), 'Walk_Formal_Loop': ('walk', 10), 'Idle_Talking_Loop': ('talk', 9), 'Sitting_Idle_Loop': ('sit', 8)}, godot, heavier)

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
head_w = body.group('head|neck_01|eye_.')
y, x = body.p.v[:, 1], np.abs(body.p.v[:, 0])
neck = bone_at('neck_01')
elbow, wrist = bone_at('lowerarm_l'), bone_at('hand_l')
arm_way = (wrist - elbow) / np.linalg.norm(wrist - elbow)
down_arm = np.where(x > .2, (body.p.v * [1, 1, 1] * np.stack([np.sign(body.p.v[:, 0]), np.ones(len(x)), np.ones(len(x))], 1) - elbow) @ arm_way, -1)
is_head = (head_w > .3) | ((y > neck[1] - .075) & (x < .15))
is_arm = (body.group('(hand|index|middle|ring|pinky|thumb).*') > .3) | (down_arm > .045)


def pick(ok):
    """A part of the skin, with its shapes."""
    s = body.copy()
    used = np.array(sorted({i for f in s.p.f if all(ok[i] for i in f) for i in f}))
    s.only(ok)
    s.shapes = {k: d[used] for k, d in SHAPES.items()}
    return s


head = pick(is_head)
# The skull is seen from close by, the arms are not: they keep the points of the original mesh.
arm_c, y_c, x_c = coarse.p.v, coarse.p.v[:, 1], np.abs(coarse.p.v[:, 0])
down_c = np.where(x_c > .2, (arm_c * np.stack([np.sign(arm_c[:, 0]), np.ones(len(x_c)), np.ones(len(x_c))], 1) - elbow) @ arm_way, -1)
arms = coarse.copy().only(((coarse.group('(hand|index|middle|ring|pinky|thumb).*') > .3) | (down_c > -.15)) & (x_c > .2))   # far up into the sleeve, which slides when he sits
# There it gets thinner, so that it never comes through the linen, however he lifts the arm.
for sx in (-1, 1):
    e_ = elbow * [sx, 1, 1]; w_ = arm_way * [sx, 1, 1]; v = arms.p.v; mine = v[:, 0] * sx > 0
    up_ = (v - e_) @ w_; k = np.clip((-.040 - up_) / .06, 0, 1) * .70 * mine
    arms.p.v = v - (v - e_ - np.outer(up_, w_)) * k[:, None]
    # And there it follows the upper arm alone. What also hangs on the chest stays behind when he reaches up, and pierces the shirt below the armpit.
    alone = np.zeros_like(arms.w); alone[:, M.bones.index('upperarm_l' if sx > 0 else 'upperarm_r')] = 1
    k = (np.clip((-.02 - up_) / .04, 0, 1) * mine)[:, None]; arms.w = arms.w * (1 - k) + alone * k
arms.shapes = {}
ALL = {'body/head': (head, 'skin'), 'body/arms': (arms, 'skin'), 'body/eyes': (eyes, 'eye')}


def ride(at, extra=None):
    """The face carries what grows on it: every point takes the movement of the skin nearest to it."""
    near = np.empty(len(at), int)
    for i, q in enumerate(at):
        near[i] = np.argmin(((head.p.v - q) ** 2).sum(1))
    return {k: d[near] for k, d in head.shapes.items()}


lashes = Skin(got['lashes'])
lashes.p.uv = np.clip(lashes.p.uv, .004, .996) * [.5, .5] + [.5, 0]
lashes.shapes = ride(lashes.p.v)
lashes.w[:] = 0; lashes.w[:, M.bones.index('head')] = 1
ALL['body/lashes'] = (lashes, 'smithhair')

teeth = Skin(got['teeth'])
teeth.p.tint(V([.78, .68, .50]) * .8)
low = teeth.p.v[:, 1] < np.median(teeth.p.v[:, 1])
jaw = head.shapes['open'][np.argmin(((head.p.v - (teeth.p.v[low].mean(0) + V([0, -.03, .02]))) ** 2).sum(1))]
teeth.shapes = {k: np.where(low[:, None], jaw * {'open': 1, 'round': .25}.get(k, 0), 0) for k in SHAPES}
teeth.w = np.zeros((len(teeth.p.v), len(M.bones))); teeth.w[:, M.bones.index('head')] = 1
ALL['body/teeth'] = (teeth, 'clay')

# ---------------------------------------------------------------- beard, moustache and brows
beard = Skin(got['beard'])
hairline = Skin(got['hairline'])
n_head = head.p.normals()


def under(tree, far, back=.004):
    """1 where something of the tree lies over the skin."""
    return np.array([1.0 if tree.ray_cast(Vector(v - n * back), Vector(n), far)[0] is not None else 0.0 for v, n in zip(head.p.v, n_head)])


def soft(k, times):
    """Spreads a number over the skin, so that nothing ends in a line."""
    a = np.array([(f[i], f[i - 1]) for f in head.p.f for i in range(len(f))])
    count = np.bincount(a.ravel(), minlength=len(k))
    for _ in range(times):
        s = np.bincount(a[:, 0], k[a[:, 1]], len(k)) + np.bincount(a[:, 1], k[a[:, 0]], len(k))
        k = .5 * k + .5 * s / np.maximum(count, 1)
    return k


beard_hard = under(tree_of(beard.p)[0], .035)
beard_on = soft(beard_hard, 9)                           # wide and soft: a beard has no border, it gets thinner
scalp_on = soft(under(tree_of(hairline.p)[0], .05), 6) * (head.p.v[:, 1] > EYES['l'][1] - .03)
mouth_y = float(np.median(head.p.v[np.linalg.norm(head.shapes['round'], axis=1) > .6 * np.linalg.norm(head.shapes['round'], axis=1).max(), 1]))
eye_y, front = float(EYES['l'][1]), float(head.p.v[:, 2].max())
ear_z = float(EYES['l'][2]) - .03
say('mouth', round(mouth_y, 3), 'eyes', round(eye_y, 3), 'skin', len(head.p.v), len(arms.p.v))

q = head.p.v
lip = np.linalg.norm(head.shapes['round'], axis=1); lip = np.clip(lip / lip.max() * 1.6 - .5, 0, 1) * (np.abs(q[:, 1] - mouth_y) < .013) * (np.abs(q[:, 0]) < .027)
patchy = .5 + .5 * noise3(q, 42, 2, 5)
full = np.clip(soft(beard_hard, 4) * 1.5 - .35, 0, 1) * (1 - lip)                        # where it is dense
rim_on = np.clip(beard_on * 2.2 - .10, 0, 1) * (1 - np.clip(full * 1.4 - .25, 0, 1)) * (1 - lip)      # and where it thins out
side_of = np.clip((q[:, 1] - (mouth_y + .030)) / .05, 0, 1) * (np.abs(q[:, 0]) > .040)   # the sideburns
full = full * (1 - .80 * side_of) * (.75 + .5 * patchy)
jaw_mid = V([0, mouth_y + .012, EYES['l'][2] - .055])


def growth(at, nn, up=.5):
    """Which way a hair grows here: down, outward from the middle, and forward along the jaw. Hairs near each other lean the same way."""
    side = np.sign(at[:, 0])
    back = np.clip((EYES['l'][2] - .02 - at[:, 2]) / .06, 0, 1)
    lean = np.stack([noise3(at, 55, 2, 2), noise3(at, 55, 2, 3) * .4, noise3(at, 55, 2, 4)], 1)
    way = np.stack([side * .08 - side * .10 * back, np.full(len(at), -1.0), .04 + .30 * back], 1) + lean * .55
    over = (at[:, 1] > mouth_y + .002) & (np.abs(at[:, 0]) < .038) & (at[:, 2] > EYES['l'][2] - .014)
    way[over] = (np.stack([side * np.clip(np.abs(at[:, 0]) / .012, .15, 1.0), np.full(len(at), -.80), np.full(len(at), .1)], 1) + lean * .25)[over]
    return way + nn * up, over


def grow(where, count, wide, how_long, steps, least=.02, **more):
    """One coat of hair. how_long: from places, over the lip or not, and the density there."""
    at, nn, tri, k = scatter(head.p, where + 1e-7, count, R)
    here = (where[tri] * k).sum(1); ok = here > least
    at, nn, here = at[ok], nn[ok], here[ok]
    nn = nn / np.linalg.norm(nn, axis=1, keepdims=True)
    way, over = growth(at, nn, more.pop('up', .5))
    piece, who = strands(at, nn, way, how_long(at, over, here), R, wide, steps, **more)
    white = np.clip((mouth_y + .004 - at[:, 1]) / .03, 0, 1) * np.clip(1 - np.abs(at[:, 0]) / .06, 0, 1) * .8 + over * .1       # white comes first at the chin
    white = np.clip(white + noise3(at, 30, 2, 9) * .35, 0, 1)[who][:, None]
    piece.c = piece.c * (1 - white * .55) + V([1.0, .97, .92]) * piece.c.mean(1, keepdims=True) * 1.28 * white * .55
    piece.soft = rounded(piece, who, at, nn, jaw_mid)
    return piece


ragged = lambda n: np.clip(R.gamma(9, 1 / 9, n), .5, 1.7)                                # a few are much longer than the rest
chin_at = lambda at: np.clip((mouth_y - .008 - at[:, 1]) / .03, 0, 1) * np.clip(1 - np.abs(at[:, 0]) / .058, 0, 1)
low_at = lambda at: np.clip((mouth_y + .030 - at[:, 1]) / .06, 0, 1)
STRANDS, SINGLE = (0, .505, 1, 1), (0, .004, .5, .495)
GREY = ((.33, .29, .26), (.62, .575, .52))
under_coat = grow(full, 1500, (.0050, .0085), lambda at, over, k: np.where(over, .013, .011 + .010 * low_at(at) + .012 * chin_at(at)) * ragged(len(at)), 3, bend=.6, tint=((.25, .215, .19), (.42, .38, .34)), box=STRANDS, cells=6, curl=.18)
main_coat = grow(full, 2500, (.0038, .0068), lambda at, over, k: np.where(over, .019, .013 + .014 * low_at(at) + .020 * chin_at(at)) * ragged(len(at)) * (.40 + .60 * np.clip(k * 1.6, 0, 1)), 4, least=.10, bend=.7, tint=GREY, box=STRANDS, cells=6, curl=.30, up=.62)
# Toward the cheek and the throat the bunches end, and single short hairs lie on the skin.
edge_coat = grow(rim_on, 2100, (.0022, .0048), lambda at, over, k: (.0035 + .0075 * k) * ragged(len(at)), 2, bend=.35, tint=((.32, .275, .24), (.58, .53, .475)), box=SINGLE, cells=10, curl=.10, up=.16, dip=.0006)
stray = grow(full, 260, (.0020, .0040), lambda at, over, k: np.where(over, .018, .020 + .022 * low_at(at)) * ragged(len(at)), 4, least=.2, bend=.4, tint=GREY, box=SINGLE, cells=10, curl=.55, up=.95)
# Drawn from below upward and from the skin outward, so that each lock lies over the ones it covers.
coats = []
for order, coat in enumerate((under_coat, edge_coat, main_coat, stray)):
    p_, n_f = coat, len(coat.f)
    high = np.array([p_.v[list(f)][:, 1].mean() for f in p_.f]); turn_ = np.argsort(np.round(high / .006), kind='stable')
    corner_uv = p_.uv.reshape(n_f, 4, 2)[turn_]
    p_.f, p_.uv = [p_.f[i] for i in turn_], corner_uv.reshape(-1, 2); coats.append(p_)
hair = join(coats); hair_soft = np.vstack([p_.soft for p_ in coats])

# The brows are planted along the bone, thick near the nose and thinner outward.
face_tree, _ = tree_of(head.p)
arch = lambda t: V([.0125 + .040 * t, eye_y + .0142 + .0050 * math.sin(min(1, t * 1.25) * math.pi * .62) - .0062 * max(0, t - .55) / .45])
at, nn, way = [], [], []
for side in (-1, 1):
    for _ in range(150):
        t = R.random() ** .85
        x_, y_ = arch(t)
        hit = face_tree.ray_cast(Vector((side * x_, y_ + R.normal(0, .0021 * (1.15 - .6 * t)), .4)), Vector((0, 0, -1)))
        at.append(V(hit[0])); nn.append(V(hit[1]))
        way.append(V([side * (.45 + .75 * t), .60 - .95 * t, 0]) + V(hit[1]) * .20 + R.normal(0, .10, 3))
at, nn, way = V(at), V(nn), V(way)
brow, who_b = strands(at, nn, way, R.uniform(.0055, .0100, len(at)) * ragged(len(at)), R, (.0018, .0036), 2, bend=.06, tint=((.26, .215, .18), (.60, .53, .47)), box=SINGLE, cells=10, dip=.0006, curl=.12)
brow_soft = rounded(brow, who_b, at, nn, V([0, eye_y, EYES['l'][2] - .06]), .2)
grown = Skin.__new__(Skin); grown.p = join([hair, brow]); grown.p.soft = np.vstack([hair_soft, brow_soft])
grown.w = np.zeros((len(grown.p.v), len(M.bones))); grown.w[:, M.bones.index('head')] = 1
roots = np.concatenate([hair.v, brow.v])
grown.shapes = ride(roots)
ALL['body/beard'] = (grown, 'smithhair')
# The Low setting has a beard of its own: less than a third of the locks, each twice as wide. A part of the fine ones would not do.
# There would be gaps between them, and in the gaps the dark coat beneath. So here the lower coat is as grey as the upper one, and
# the roots are not dark. Its dice are its own, so that nothing else on him changes.
dice, R = R, np.random.default_rng(77)
low_coats = [
    grow(full, 560, (.0105, .0165), lambda at, over, k: np.where(over, .014, .012 + .011 * low_at(at) + .013 * chin_at(at)) * ragged(len(at)), 2, bend=.6, tint=((.36, .32, .285), (.56, .515, .465)), box=STRANDS, cells=6, curl=.15, root=.78),
    grow(rim_on, 620, (.0045, .0085), lambda at, over, k: (.005 + .0085 * k) * ragged(len(at)), 1, bend=.35, tint=((.32, .275, .24), (.58, .53, .475)), box=SINGLE, cells=10, up=.16, dip=.0006, root=.8),
    grow(full, 760, (.0080, .0130), lambda at, over, k: np.where(over, .020, .014 + .015 * low_at(at) + .021 * chin_at(at)) * ragged(len(at)) * (.45 + .55 * np.clip(k * 1.6, 0, 1)), 3, least=.10, bend=.7, tint=GREY, box=STRANDS, cells=6, curl=.26, up=.62, root=.74),
]
R = dice
low_beard = Skin.__new__(Skin); low_beard.p = join([*low_coats, brow]); low_beard.p.soft = np.vstack([*(p_.soft for p_ in low_coats), brow_soft])
low_beard.w = np.zeros((len(low_beard.p.v), len(M.bones))); low_beard.w[:, M.bones.index('head')] = 1
low_beard.shapes = ride(low_beard.p.v)
ALL['low/body/beard'] = (low_beard, 'smithhair')
say('strands', len(hair.f), len(brow.f))
# Where the skin is painted: stubble, cropped scalp, brows; the red of a face that looks into fire all day; soot.
def spot(p, at, r):
    return np.exp(-((p - V(at)) ** 2).sum(1) / r ** 2)


h_ = head.p.v
nose = h_[np.argmax(h_[:, 2] - 9 * (np.abs(h_[:, 0]) > .012) - 9 * (h_[:, 1] > eye_y) - 9 * (h_[:, 1] < mouth_y))]
flush = spot(h_, nose, .021) + sum(.75 * spot(h_, (s_ * .043, nose[1] + .006, nose[2] - .030), .024) + .8 * np.clip((np.abs(h_[:, 0]) - .078) / .008, 0, 1) * (np.abs(h_[:, 1] - nose[1] - .01) < .05) for s_ in (-1, 1))
grime = np.clip(noise3(h_, 13, 4, 7) * 1.3 - .05, 0, 1) * (.35 + .65 * np.clip((h_[:, 1] - eye_y - .03) / .04, 0, 1)) + .9 * spot(h_, (.046, nose[1] - .004, nose[2] - .03), .012) + .5 * np.clip((neck[1] + .02 - h_[:, 1]) / .05, 0, 1)
a_v = arms.p.v
to_hand = np.clip((np.abs(a_v[:, 0]) - .36) / .16, 0, 1)
ARM_FLUSH, ARM_GRIME = .35 * to_hand, np.clip(to_hand * .75 + noise3(a_v, 12, 4, 3) * .8, 0, 1)
MASKS = {'body/head': {'stubble': beard_on, 'scalp': scalp_on, 'brow': np.clip(np.exp(-np.min([((np.abs(h_[:, 0]) - arch(t)[0]) ** 2 + (h_[:, 1] - arch(t)[1]) ** 2) / .0042 ** 2 for t in np.linspace(0, 1, 24)], axis=0)) * (h_[:, 2] > ear_z), 0, 1), 'flush': np.clip(flush, 0, 1), 'grime': np.clip(grime, 0, 1), 'lip': np.clip(lip, 0, 1)},
         'body/arms': {'stubble': 0 * to_hand, 'scalp': 0 * to_hand, 'brow': 0 * to_hand, 'flush': ARM_FLUSH, 'grime': ARM_GRIME, 'lip': 0 * to_hand}}

# ---------------------------------------------------------------- shirt
WAIST = 1.005
shirt = Skin(got['tunic'])
part = shirt.parts()
size = {k: (part == k).sum() for k in set(part)}
torso_part = max(size, key=size.get)
belt_part = sorted(size, key=size.get)[-2]
belt = shirt.copy().only(part == belt_part)
shirt.only(part == torso_part)
CUFF = -.012                                             # where the sleeve is rolled up to, measured from the elbow down
for side_, sx in (('l', 1), ('r', -1)):
    e_, w_ = bone_at(f'lowerarm_{side_}'), bone_at(f'hand_{side_}')
    a_ = (w_ - e_) / np.linalg.norm(w_ - e_)
    mine = (shirt.p.v[:, 0] * sx > .2) & (shirt.p.v[:, 1] > .9)
    d_ = np.where(mine, (shirt.p.v - e_) @ a_, -1)
    shirt.only(d_ < CUFF + .02)
shirt.p.uv = shirt.p.uv * 7
before_ = len(loops(shirt.p)); finer(sewn(shirt)); say('open edges of the shirt', before_, '->', len(loops(shirt.p)))
trousers = Skin(got['trousers'])
trousers.p.uv *= 5
finer(sewn(trousers))
legs = coarse.copy().only((coarse.p.v[:, 1] < 1.14) & (coarse.group('hand.*|index.*|middle.*|ring.*|pinky.*|thumb.*|lowerarm.*|upperarm.*') < .2))
trunk = coarse.copy().only((coarse.p.v[:, 1] > .45) & (coarse.p.v[:, 1] < 1.52) & (coarse.group('hand.*|index.*|middle.*|ring.*|pinky.*|thumb.*') < .5))
standing = Pose(rig, 'stand')
if 'DUMP' in os.environ:
    pickle.dump(dict(bones=M.bones, shirt=(shirt.p.v, shirt.p.f, shirt.p.uv, shirt.w), trunk=(trunk.p.v, trunk.p.f, trunk.p.uv, trunk.w), legs=(legs.p.v, legs.p.f, legs.p.uv, legs.w), trousers=(trousers.p.v, trousers.p.f, trousers.p.uv, trousers.w), body=(body.p.v, body.p.f, body.p.uv, body.w), poses={k: Pose(rig, k, t).m for k, t in (('stand', 0), ('sit', 0), ('talk', .3), ('walk', .3))}, at={n: bone_at(n) for n in M.bones}), open(os.environ['DUMP'], 'wb')); sys.exit()
KEPT = f'{OUT}/cloth.pkl'                                # the fall takes most of the time. AGAIN=1 lets it fall anew.
BOOT = .385
if os.path.exists(KEPT) and 'AGAIN' not in os.environ:
    (shirt.p, shirt.w), (trousers.p, trousers.w) = pickle.load(open(KEPT, 'rb'))
else:
    woollen(trousers, legs, standing, WAIST, BOOT, say)
    linen(shirt, together(trunk, trousers.copy().only(trousers.p.v[:, 1] < WAIST - .05)), standing, bone_at, WAIST, say, wide=2.2, long=1.7, bend=1.6, cap=.07)
    pickle.dump(((shirt.p, shirt.w), (trousers.p, trousers.w)), open(KEPT, 'wb'))
shirt_all = shirt

# ---------------------------------------------------------------- boots
boots = Skin(got['boots'])
boots.p.uv *= 1.8
boots.p.rough(.0022, 26, 3, 4)

# ---------------------------------------------------------------- the apron: thick hide, burnt by years of sparks
tv = shirt_all.p.v
axis_z = .03
BOTTOM, TOP = .46, 1.335
WIDE, TALL = 38, 60


def out_of(a, y, out=.0):
    """How far the shirt stands from the middle of the body, in direction a, at height y."""
    v = tv
    dy = np.abs(v[:, 1] - max(y, .74))
    ang = np.arctan2(v[:, 0], v[:, 2] - axis_z)
    da = np.abs(np.angle(np.exp(1j * (ang - a))))
    k = np.exp(-(dy / .030) ** 2 - (da / .14) ** 2) * (np.abs(v[:, 0]) < .27)
    r = np.hypot(v[:, 0], v[:, 2] - axis_z)
    k = k * np.exp(r * 80)
    return (r * k).sum() / max(k.sum(), 1e-12) + out


def half_angle(y):
    """A narrow bib that widens in a curve under the arms, and a skirt that goes far round."""
    t = np.clip((y - 1.06) / .19, 0, 1)
    return 1.22 - .70 * (t * t * (3 - 2 * t)) + .06 * np.clip((1.0 - y) / .4, 0, 1)


s_, t_ = np.meshgrid(np.linspace(0, 1, WIDE + 1), np.linspace(0, 1, TALL + 1))
ys = BOTTOM + (TOP - BOTTOM) * t_
# The hem is worn, scorched and nowhere straight.
rag = np.array([mnoise.fractal(Vector((s * 5, 1.7, 0)), 1, 2, 4) for s in np.linspace(0, 1, WIDE + 1)])
ys = ys + rag[None] * .035 * np.clip(1 - t_ / .12, 0, 1)
corner_ = lambda d, r: np.where(d < r, r - np.sqrt(np.maximum(0, r * r - (r - np.minimum(d, r)) ** 2)), 0)
edge_x = np.minimum(s_, 1 - s_) * .42
ys = ys - corner_(edge_x, .035) * np.clip((t_ - .9) / .1, 0, 1) + corner_(edge_x, .06) * np.clip((.1 - t_) / .1, 0, 1)
angs = (s_ * 2 - 1) * np.vectorize(half_angle)(BOTTOM + (TOP - BOTTOM) * t_)
rads = blurred(np.array([[out_of(a, y, .016) for a, y in zip(ra, ry)] for ra, ry in zip(angs, ys)]), 12)
free_ = np.clip((.95 - ys) / .45, 0, 1)
rads = rads + free_ * (.004 + .011 * np.sin(angs * 4.6 + .5) + .005 * np.sin(angs * 10 + 2))
# Hide is heavy: at the sides it falls straight from the hip and does not stand out.
rads = np.where(np.abs(angs) > .8, np.minimum(rads, .235 + .01 * np.sin(angs * 9)), rads)
grid = np.stack([np.sin(angs) * rads, ys, np.cos(angs) * rads + axis_z], -1)
number = np.arange((WIDE + 1) * (TALL + 1)).reshape(TALL + 1, WIDE + 1)
# The picture is .92 m wide and lies on the hide as long as it is, so nothing is stretched.
row = np.linalg.norm(np.diff(grid, axis=1), axis=2); arc = np.hstack([np.zeros((TALL + 1, 1)), np.cumsum(row, 1)]); arc -= arc[:, WIDE // 2][:, None]
SHEET = .92
cut = sheet(WIDE, TALL, lambda s, t: tuple(grid[round(t * TALL), round(s * WIDE)]), lambda s, t: (.5 + arc[round(t * TALL), round(s * WIDE)] / SHEET, .012 + (BOTTOM + (TOP - BOTTOM) * t - BOTTOM) / SHEET))
rim = list(number[0]) + list(number[1:, -1]) + list(number[-1, -2::-1]) + list(number[-2:0:-1, 0])
hide = V([1.0, 1.0, 1.0])                                # its colour, its burns and its scars are in the picture, see smith_textures.py
leather = cloth_of(cut, .0062, [int(i) for i in rim])


def on_bib(s, t, out=0.0):
    i, j = min(TALL - 1e-6, t * TALL), min(WIDE - 1e-6, s * WIDE)
    a, b_, u, w = int(i), int(j), i % 1, j % 1
    q = (grid[a, b_] * (1 - w) + grid[a, b_ + 1] * w) * (1 - u) + (grid[a + 1, b_] * (1 - w) + grid[a + 1, b_ + 1] * w) * u
    return q + V([math.sin(angs[a, b_]), 0, math.cos(angs[a, b_])]) * out


def strap(points, outs, width, thick=.0032, n=34):
    """A flat band along points, its face turned to outs. Its picture runs along a strip of the hide that nothing else uses."""
    line, outw = V(points, float), V(outs, float)
    tang = np.gradient(line, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    outw = outw - tang * (outw * tang).sum(1, keepdims=True); outw /= np.linalg.norm(outw, axis=1, keepdims=True)
    across = np.cross(tang, outw)
    L = len(line) - 1

    def at(s, t):
        f = t * L; i = min(int(f), L - 1); u = f - i
        m_ = lambda g: g[i] * (1 - u) + g[i + 1] * u
        b = (s - .5) * 2
        return m_(line) + m_(across) * b * width / 2 + m_(outw) * (.0018 * (1 - b ** 4))
    long_ = np.linalg.norm(np.diff(line, axis=0), axis=1).sum()
    band = sheet(6, n, at, lambda s, t: (.90 + s * width / SHEET, .01 + t * min(.98, long_ / SHEET)))
    mid = band.normals()[7 * (n // 2) + 3]
    if mid.dot(outw[L // 2]) < 0:
        band.flip()
    ring_ = list(range(7)) + [7 * j + 6 for j in range(1, n + 1)] + [n * 7 + i for i in range(5, -1, -1)] + [7 * j for j in range(n - 1, 0, -1)]
    return cloth_of(band.tint(hide * .92), thick, ring_), at


# One strap round the neck, riveted to both corners of the bib.
shell_, _ = tree_of(shirt_all.p, body.copy().only((body.p.v[:, 1] > 1.25) & (np.abs(body.p.v[:, 0]) < .2)).p)
path, outs = [], []
for t in np.linspace(0, 1, 23):
    a = (t * 2 - 1) * math.pi                            # from the left corner, round the back of the neck, to the right one
    if abs(a) > 2.75:
        sgn = 1 if a > 0 else -1
        s0 = .5 + sgn * .30
        q = on_bib(s0, .955 + .045 * (math.pi - abs(a)) / .4, .0045)
        path.append(q); outs.append(V([q[0] * .6, 0, .3]))
        continue
    b = math.pi - a if a > 0 else -math.pi - a           # angle seen from above: 0 in front
    h = neck[1] - .006 + .010 * math.cos(b) * -1 - .040 * max(0, math.cos(b)) ** 1.5
    dirn = V([math.sin(b), 0, math.cos(b)])
    hit = outside(shell_, (0, h, neck[2]), dirn + V([0, .55 if abs(math.cos(b)) < .85 else .15, 0]), .4)
    if hit:
        path.append(V(hit) + V([dirn[0] * .006, .005, dirn[2] * .006])); outs.append(dirn * .5 + V([0, 1.0 - .7 * abs(math.cos(b)), 0]))
path, outs = V(path), V(outs)
for _ in range(3):
    path[1:-1] = (path[:-2] + path[1:-1] * 2 + path[2:]) / 4
pieces_, _ = strap(path, outs, .026, .003, 60)
leather += pieces_
# Leather presses linen down: under the strap the shirt lies lower, so that it does not come through when his chest moves.
q, n_ = shirt_all.p.v, shirt_all.p.normals()
lane = np.vstack([(a + (b - a) * t)[None] for a, b in zip(path, path[1:]) for t in (0, .33, .67)])
gap = np.min(np.linalg.norm(q[:, None] - lane[None], axis=2), axis=1)
q -= n_ * (.011 * np.clip(1 - (gap - .018) / .030, 0, 1))[:, None]
for sgn in (-1, 1):
    r_ = lathe([(.0078, 0), (.0074, .0016), (.0050, .0034), (.0001, .004)], 14, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move(tuple(on_bib(.5 + sgn * .30, .962, .0085)))
    r_.uv = r_.uv * 0 + V([.03, .5])
    leather.append(r_)
stitch = thread([on_bib(s, .985, .0012) for s in np.linspace(.1, .9, 22)], .0009, (2.6, 2.1, 1.6)); stitch.uv = stitch.uv * 0 + V([.03, .5])
leather.append(stitch)
apron = follow(sewn_up(leather), shirt_all, 9)
one_skirt(apron, .94, .26, .90, .6)
# Under the hide the shirt steps back, so that no step pushes it through.
q = shirt_all.p.v
a_r = np.abs(np.arctan2(q[:, 0], q[:, 2] - axis_z))
behind = np.clip((np.array([half_angle(y) for y in q[:, 1]]) - .1 - a_r) / .12, 0, 1) * np.clip((q[:, 1] - .5) / .05, 0, 1) * np.clip((TOP - .03 - q[:, 1]) / .05, 0, 1) * (q[:, 2] > .02) * (np.abs(q[:, 0]) < .26)
q[:, [0, 2]] -= (q[:, [0, 2]] - [0, axis_z]) * (behind * .022 / np.maximum(np.hypot(q[:, 0], q[:, 2] - axis_z), .05))[:, None]
q = trousers.p.v
k = np.clip((q[:, 1] - .44) / .08, 0, 1) * np.clip((.98 - q[:, 1]) / .05, 0, 1) * np.clip((q[:, 2] - .0) / .05, 0, 1)
q[:, 2] -= k * .034
# A belt over it all, with a buckle.
ring = [(a, float(max(out_of(a, WAIST, .006), np.hypot(*(on_bib(np.clip(.5 + a / 2 / half_angle(WAIST), 0, 1), (WAIST - BOTTOM) / (TOP - BOTTOM))[[0, 2]] - [0, axis_z])) + .007 if abs(a) < half_angle(WAIST) else 0))) for a in np.linspace(-math.pi, math.pi, 49)]
rr = np.array([r for _, r in ring]); rr[-1] = rr[0]
rr = np.convolve(np.concatenate([rr[-7:-1], rr, rr[1:7]]), np.ones(5) / 5, 'same')[6:-6]
pts = [V([math.sin(a) * r, WAIST + .008 * math.cos(a), axis_z + math.cos(a) * r]) for (a, _), r in zip(ring, rr)]
band, _ = strap(pts, [V([math.sin(a), 0, math.cos(a)]) for a, _ in ring], .044, .0035, 96)
belt_all = [b.tint(V([.78, .76, .74])) for b in band]
belt_skin = follow(sewn_up(belt_all), shirt_all, 9)
mid_w = belt_skin.w.mean(0)
belt_skin.w = belt_skin.w * .6 + mid_w * .4
front_r = rr[24]
buckle = tube([(x_ * .021, y_ * .026 + WAIST + .008, axis_z + front_r + .006) for x_, y_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))], .0032, 8, .1, 24, closed=True)
buckle = join([buckle, tube([(-.02, WAIST + .008, axis_z + front_r + .008), (.022, WAIST + .008, axis_z + front_r + .010)], .0025, 6, .1, 6)])

# A strip of leather round the right wrist, where the hammer pulls.
e_, w_ = bone_at('lowerarm_r'), bone_at('hand_r')
a_ = (w_ - e_) / np.linalg.norm(w_ - e_)
skin_ = coarse.p.v[(coarse.p.v[:, 0] < -.2) & (np.linalg.norm(coarse.p.v - w_, axis=1) < .13)]
d_ = (skin_ - w_) @ a_


def wrist_band(s, t):
    at_ = -.062 + .044 * t
    ringp = skin_[np.abs(d_ - at_) < .012]
    c_ = ringp.mean(0); c_ = c_ + a_ * (at_ - (c_ - w_) @ a_)
    u_ = np.cross(a_, V([0, 0, 1.0])); u_ /= np.linalg.norm(u_); v_ = np.cross(a_, u_)
    way_ = u_ * math.cos(s * math.tau) + v_ * math.sin(s * math.tau)
    off = ringp - c_; off = off - np.outer(off @ a_, a_)
    r = np.percentile((off @ way_), 98)
    return c_ + way_ * (r + .0035 - .003 * abs(t * 2 - 1) ** 6)


cuffband = sheet(28, 5, wrist_band, lambda s, t: (.90 + t * .048, .1 + s * .24), closed_u=True)
if cuffband.normals()[70].dot(cuffband.v[70] - cuffband.v[56:84].mean(0)) < 0:
    cuffband.flip()
threads = [thread([wrist_band(s, t) + 0 for s in np.linspace(0, 1, 25)], .0010, (2.4, 2.0, 1.5)) for t in (.14, .86)]
for q_ in threads:
    q_.uv = q_.uv * 0 + V([.03, .5])
wristlet = follow(join([cuffband.tint(V([.8, .8, .8]))] + threads), body, 5)

# ---------------------------------------------------------------- shade and dirt
say('shade')
cover = [shirt_all.p, apron.p, trousers.p]
low_dirt = lambda v, a, b: .55 + .45 * np.clip((v[:, 1] - a) / b, 0, 1)
shade = hollow(shirt_all.p, [apron.p], .05)
# Folds: the light of the game is soft, so the valleys carry some of their shade with them.
deep_ = ((calm(shirt_all.p.v, shirt_all.p.f, 6, .6) - shirt_all.p.v) * shirt_all.p.normals()).sum(1)
shade = np.clip(shade * (1 - np.clip(deep_ * 95, -.35, .62)), 0, 1.2)
sooty = np.clip(noise3(shirt_all.p.v, 6, 4, 5) * 1.2 + .15, 0, 1)
shirt_all.p.tint(V([.80, .70, .55])).tint(.34 + .66 * shade).tint(1 - sooty[:, None] * V([.30, .33, .36]))
trousers.p.c = np.ones_like(trousers.p.c) * V([.62, .37, .22])
trousers.p.tint(.4 + .6 * hollow(trousers.p, [apron.p, shirt_all.p, boots.p], .10)).tint(np.clip(1 + noise3(trousers.p.v, 5, 2, 3) * .22, .7, 1.2))
boots.p.tint(V([.50, .42, .36])).tint(.45 + .55 * hollow(boots.p, [trousers.p], .06)).tint(low_dirt(boots.p.v, .0, .12)).tint(np.clip(1 + noise3(boots.p.v, 14, 3, 6) * .35, .6, 1.25))
apron.p.tint(.5 + .5 * hollow(apron.p, [], .08))
ALL['outfit/shirt'] = (shirt_all, 'linen')
ALL['outfit/trousers'] = (trousers, 'wool')
ALL['outfit/boots'] = (boots, 'leather')
ALL['outfit/apron'] = (apron, 'smithhide')
belts = Skin.__new__(Skin); belts.p = join([belt_skin.p, wristlet.p]); belts.w = np.vstack([belt_skin.w, wristlet.w])
ALL['outfit/belt'] = (belts, 'smithhide')
buckle_skin = Skin.__new__(Skin); buckle_skin.p = buckle.tint(V([.8, .75, .7])); buckle_skin.w = np.repeat(mid_w[None], len(buckle.v), 0)
ALL['outfit/buckle'] = (buckle_skin, 'iron')

# ---------------------------------------------------------------- one skin picture, only what can be seen
pack([(head.p, 1.0), (arms.p, .52)], 2048)

# ---------------------------------------------------------------- back into Blender
for o in list(bpy.data.objects):
    if o is not rig:
        bpy.data.objects.remove(o)
made = {}
for name, (s, material) in ALL.items():
    p = s.p
    if material.startswith('smith') and (p.uv.min() < -.001 or p.uv.max() > 1.001):
        raise SystemExit(f'{name}: its picture does not repeat, but it reaches from {p.uv.min():.2f} to {p.uv.max():.2f}')
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.stack([p.v[:, 0], -p.v[:, 2], p.v[:, 1]], 1).tolist(), [], p.f)
    mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', (p.new_uv if hasattr(p, 'new_uv') else p.uv).ravel())
    if hasattr(p, 'new_uv'):
        mesh.uv_layers.new(name='Old').data.foreach_set('uv', p.uv.ravel())
    col = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.hstack([np.clip(p.c, 0, 1), np.ones((len(p.c), 1))]).ravel())
    o = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(o)
    w = s.w.copy()
    cut_ = np.sort(w, axis=1)[:, -4][:, None]            # four bones for each point is what the graphics card takes
    w[w < cut_] = 0
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    for b, bone in enumerate(M.bones):
        idx = np.nonzero(w[:, b] > .004)[0]
        if len(idx):
            g_ = o.vertex_groups.new(name=bone)
            for i in idx:
                g_.add([int(i)], float(w[i, b]), 'REPLACE')
    if getattr(s, 'shapes', None):
        o.shape_key_add(name='Basis', from_mix=False)
        for key, d in s.shapes.items():
            k = o.shape_key_add(name=key, from_mix=False); k.value = 0      # a new shape starts at full strength
            v = p.v + d
            k.data.foreach_set('co', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).ravel())
    mesh.shade_smooth()
    if hasattr(p, 'soft'):
        mesh.normals_split_custom_set_from_vertices(np.stack([p.soft[:, 0], -p.soft[:, 2], p.soft[:, 1]], 1).tolist())
    if name in ('outfit/apron', 'outfit/belt', 'outfit/buckle'):
        mesh.set_sharp_from_angle(angle=math.radians(55))
    o.parent = rig
    o.modifiers.new('rig', 'ARMATURE').object = rig
    m = bpy.data.materials.get(material + '!') or bpy.data.materials.new(material + '!')
    mesh.materials.append(m)
    made[name] = o
say({n: sum(len(f.vertices) - 2 for f in o.data.polygons) for n, o in made.items()})
for n, masks in MASKS.items():
    for k, value in masks.items():
        made[n].data.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', value)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/smith.blend')
if QUICK:
    sys.exit()

# ---------------------------------------------------------------- pictures to paint from: the old skin, where hair grows, and shade
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
SKIN_PICTURE = one('skins02/skins/jartur69_old*/*lsdif.png')


def bake(what, samples):
    im = bpy.data.images.new(what, 2048, 2048, alpha=False, float_buffer=False)
    if what != 'skin':
        im.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new(what); m.use_nodes = True
    t = m.node_tree; t.nodes.clear()
    out_, tgt = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeTexImage')
    tgt.image = im; t.nodes.active = tgt
    if what == 'ao':
        t.links.new(t.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], out_.inputs[0])
    else:
        em = t.nodes.new('ShaderNodeEmission'); t.links.new(em.outputs[0], out_.inputs[0])
        if what == 'skin':
            uvn, old = t.nodes.new('ShaderNodeUVMap'), t.nodes.new('ShaderNodeTexImage')
            uvn.uv_map = 'Old'; old.image = bpy.data.images.load(SKIN_PICTURE)
            t.links.new(uvn.outputs[0], old.inputs[0]); t.links.new(old.outputs[0], em.inputs[0])
        else:
            mix_ = t.nodes.new('ShaderNodeCombineColor')
            for i, k in enumerate({'masks': ('stubble', 'scalp', 'brow'), 'marks': ('flush', 'grime', 'lip')}[what]):
                a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = k; t.links.new(a.outputs['Fac'], mix_.inputs[i])
            t.links.new(mix_.outputs[0], em.inputs[0])
    bpy.ops.object.select_all(action='DESELECT')
    for n in ('body/head', 'body/arms'):
        o = made[n]; o.data.materials[0] = m; o.select_set(True); bpy.context.view_layer.objects.active = o
        o.data.uv_layers.active = o.data.uv_layers['UVMap']
    scene.cycles.samples = samples; scene.render.bake.margin = 14
    if what == 'ao':
        w_ = scene.world or bpy.data.worlds.new('w'); scene.world = w_; w_.light_settings.distance = .09
    bpy.ops.object.bake(type='AO' if what == 'ao' else 'EMIT')
    im.filepath_raw = f'{OUT}/{what}.png'; im.file_format = 'PNG'; im.save()


for n in ('body/beard', 'low/body/beard', 'body/lashes'):
    made[n].hide_render = True
bake('skin', 4); bake('masks', 4); bake('marks', 4); bake('ao', 64)
made['body/beard'].hide_render = made['body/lashes'].hide_render = False
for n in ('body/head', 'body/arms'):
    made[n].data.materials[0] = bpy.data.materials['skin!']
    made[n].data.uv_layers.remove(made[n].data.uv_layers['Old'])
for n, masks in MASKS.items():
    for k in masks:
        made[n].data.attributes.remove(made[n].data.attributes[k])
say('painted')

# ---------------------------------------------------------------- done
json.dump({'speed': move.speeds, 'eyes': {k: [round(float(c), 4) for c in v] for k, v in EYES.items()}, 'tall': round(float(head.p.v[:, 1].max()), 3)}, open(f'{OUT}/smith.json', 'w'))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/smith.blend')
bpy.ops.export_scene.gltf(filepath=f'{OUT}/smith.raw.glb', export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_attributes=False, export_skins=True, export_morph=True, export_morph_normal=False, export_def_bones=False)
say('exported', os.path.getsize(f'{OUT}/smith.raw.glb') // 1000, 'kB')
