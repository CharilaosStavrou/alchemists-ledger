"""
Makes Elsa, the herbalist, Marta, the innkeeper, and Rowan, the tailor. usage, inside Blender with MPFB installed: woman.py -- <out folder> <elsa, marta or rowan>
Needs MAKEHUMAN, ANIMATIONS, TEX, like smith.py. woman_textures.py paints skin and hair afterwards.

What makes the one or the other stands in WHO. The rest is the same for all of them:
a shift of linen, a laced bodice, a long skirt that falls from the waist, an apron, a cloth round the hair, and shoes.
Rowan wears her hair pinned up instead, sleeves of wool that are pinned on, and a tape round her neck. Her spectacles are parts of their own.
The skirt hangs on bones of its own, COLUMNS round the waist and ROWS below each other. The game lets them swing, see src/world/character/skirt.ts.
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
from drape import Pose, Posed, calm, cut, even_ring, fall, finer, fit, hem, linen, links, loops, off_skin, sewn, together
from kit import Piece, V, block, join, lathe, mnoise, noise3, rot, sheet, tube
from people import M, Mover, Skin, begin, blurred, cloth_of, flowing, follow, godot, head_of_hair, hollow, one, outside, rigid, rounded, scatter, sewn_up, strands, thread, tree_of

OUT, NAME = sys.argv[sys.argv.index('--') + 1:][:2]
QUICK = 'QUICK' in os.environ                # no baking, to look at the shape
PAINTED = 'PAINTED' in os.environ            # her skin has not changed: its pictures stay
os.makedirs(OUT, exist_ok=True)
say = lambda *a: print(NAME.upper(), *a, flush=True)
MPFB = os.path.dirname(sys.modules['bl_ext.user_default.mpfb'].__file__)
COLUMNS, ROWS = 12, 4

WHO = {
    # Slim and quick, with a narrow face, high cheekbones and one eyebrow that never quite believes you.
    'elsa': dict(
        seed=21,
        macro=dict(gender=0.0, age=.585, muscle=.50, weight=.36, height=.56, proportions=.62, cupsize=.42, firmness=.55),
        targets={
            'head/head-oval': .55, 'head/head-fat-decr': .45, 'head/head-scale-vert-incr': .12, 'head/head-age-incr': .22, 'chin/chin-triangle': .40, 'chin/chin-width-decr': .35, 'chin/chin-prominent-incr': .15,
            'neck/neck-scale-horiz-decr': .30, 'neck/measure-neck-height-incr': .25,
            'nose/nose-scale-vert-incr': .16, 'nose/nose-width2-decr': .25, 'nose/nose-hump-incr': .30, 'nose/nose-point-up': .22, 'nose/nose-point-width-decr': .25, 'nose/nose-scale-depth-incr': .12,
            'mouth/mouth-scale-horiz-incr': .22, 'mouth/mouth-upperlip-height-decr': .25, 'mouth/mouth-laugh-lines-in': .28, 'mouth/mouth-angles-up': .34, 'forehead/forehead-scale-vert-incr': .10, 'eyebrows/eyebrows-angle-up': .20,
            'torso/measure-shoulder-dist-decr': .15, 'torso/torso-scale-depth-decr': .10,
        },
        both={'eyes/{}-eye-corner2-up': .30, 'eyes/{}-eye-bag-incr': .16, 'eyes/{}-eye-scale-incr': .08, 'cheek/{}-cheek-bones-incr': .60, 'cheek/{}-cheek-volume-decr': .45, 'cheek/{}-cheek-inner-decr': .25,
              'arms/{}-lowerarm-muscle-incr': .15, 'hands/{}-hand-fingers-length-incr': .25, 'hands/{}-hand-fingers-diameter-decr': .20},
        uneven={'asym/asym-brown-1-l': .45, 'asym/asym-mouth-1-r': .22, 'asym/asym-nose-1-l': .14, 'asym/asym-jaw-1-r': .12, 'asym/asym-eye-3-l': .15},
        skin='makehuman_system_assets/skins/middleage_caucasian_female/*diffuse.png', eye='green',
        clips=dict(stand=('Idle_Loop', 5), talk=('Idle_Talking_Loop', 4), walk=('Walk_Loop', 6), sit=('Sitting_Idle_Loop', 4)),
        more=dict(plant=('Farm_PlantSeed', 0), water=('Farm_Watering', 0)),
        cuff=.42, roll=False, sleeve=dict(wide=1.5, long=1.5, bend=1.4, cap=.05),
        neckline=(.052, .038), waist=(.036, .012), hem=.115, flare=.355, gores=13,
        apron=(1.02, .34), scarf=dict(front=.083, back=-.050, stand=.0085),
        wool=(.36, .45, .30), linen=(.80, .74, .62), apron_tint=(.62, .54, .42), scarf_tint=(.66, .36, .10), lace=(.62, .50, .34), shoe=(.55, .46, .38),
        hair=((.36, .125, .040), (.70, .300, .105)), brow=((.24, .12, .06), (.48, .27, .14)),
        thigh=.080, calf=.052,
    ),
    # Broad and warm: a round face, cheeks like apples, arms that carry four jugs at once.
    'marta': dict(
        seed=34,
        macro=dict(gender=0.0, age=.705, muscle=.70, weight=.80, height=.565, proportions=.48, cupsize=.62, firmness=.42),
        targets={
            'head/head-round': .62, 'head/head-fat-incr': .42, 'head/head-scale-horiz-incr': .14, 'head/head-age-incr': .26, 'chin/chin-width-incr': .30, 'chin/chin-height-decr': .15, 'chin/chin-jaw-drop-incr': .15,
            'neck/neck-double-incr': .60, 'neck/neck-scale-horiz-incr': .40, 'neck/measure-neck-height-decr': .35,
            'nose/nose-volume-incr': .28, 'nose/nose-point-width-incr': .38, 'nose/nose-scale-vert-decr': .22, 'nose/nose-point-up': .30, 'nose/nose-width3-incr': .30, 'nose/nose-curve-concave': .25,
            'mouth/mouth-scale-horiz-incr': .34, 'mouth/mouth-laugh-lines-in': .60, 'mouth/mouth-dimples-in': .60, 'mouth/mouth-angles-up': .75, 'mouth/mouth-upperlip-volume-incr': .35, 'mouth/mouth-lowerlip-volume-incr': .30, 'forehead/forehead-scale-vert-decr': .12, 'eyebrows/eyebrows-trans-up': .15,
            'torso/torso-scale-horiz-incr': .30, 'torso/torso-scale-depth-incr': .20, 'torso/measure-shoulder-dist-incr': .30, 'hip/hip-scale-horiz-incr': .20, 'stomach/stomach-pregnant-incr': .16,
        },
        both={'eyes/{}-eye-bag-incr': .42, 'eyes/{}-eye-eyefold-down': .12, 'eyes/{}-eye-corner2-up': .15, 'eyes/{}-eye-scale-incr': .30, 'cheek/{}-cheek-volume-incr': .60, 'cheek/{}-cheek-bones-incr': .30,
              'arms/{}-upperarm-fat-incr': .30, 'arms/{}-upperarm-muscle-incr': .45, 'arms/{}-lowerarm-muscle-incr': .65, 'arms/{}-lowerarm-fat-incr': .30, 'arms/{}-lowerarm-scale-depth-incr': .20, 'hands/{}-hand-fingers-diameter-incr': .45, 'hands/{}-hand-scale-incr': .15},
        uneven={'asym/asym-brown-2-r': .25, 'asym/asym-mouth-1-l': .22, 'asym/asym-nose-2-r': .16, 'asym/asym-cheek-1-l': .20, 'asym/asym-eye-3-r': .15},
        skin='makehuman_system_assets/skins/old_caucasian_female/*diffuse.png', eye='brown',
        clips=dict(stand=('Idle_Loop', 12), talk=('Idle_Talking_Loop', 10), walk=('Walk_Formal_Loop', 11)),
        more=dict(fold=('Idle_FoldArms_Loop', 5), carry=('Walk_Carry_Loop', 4)),
        cuff=-.02, roll=True, sleeve=dict(wide=1.7, long=1.7, bend=1.5, cap=.06),
        neckline=(.050, .040), waist=(.034, .020), hem=.105, flare=.400, gores=15,
        apron=(1.32, .27), scarf=dict(front=.070, back=-.080, stand=.0085),
        wool=(.46, .155, .105), linen=(.90, .86, .77), apron_tint=(.95, .93, .87), scarf_tint=(1.0, .985, .95), lace=(.32, .20, .13), shoe=(.40, .32, .27),
        hair=((.42, .37, .33), (.74, .70, .65)), brow=((.36, .29, .24), (.62, .55, .49)),
        thigh=.110, calf=.066,
    ),
    # Upright and exact: an oval face with a straight nose and a firm mouth, and eyes that are always a little narrowed.
    'rowan': dict(
        seed=47,
        macro=dict(gender=0.0, age=.545, muscle=.52, weight=.43, height=.53, proportions=.66, cupsize=.42, firmness=.58),
        targets={
            'head/head-oval': .45, 'head/head-square': .16, 'head/head-fat-decr': .20, 'head/head-scale-vert-incr': .08, 'chin/chin-width-incr': .10, 'chin/chin-prominent-incr': .22, 'chin/chin-bones-incr': .22, 'chin/chin-cleft-incr': .12,
            'neck/neck-scale-horiz-decr': .28, 'neck/measure-neck-height-incr': .42,
            'nose/nose-scale-vert-incr': .10, 'nose/nose-width2-decr': .30, 'nose/nose-greek-incr': .25, 'nose/nose-point-width-decr': .30, 'nose/nose-scale-depth-incr': .08, 'nose/nose-flaring-decr': .20,
            'mouth/mouth-scale-horiz-decr': .05, 'mouth/mouth-lowerlip-volume-incr': .22, 'mouth/mouth-upperlip-volume-incr': .08, 'mouth/mouth-cupidsbow-incr': .30, 'mouth/mouth-angles-up': .10, 'forehead/forehead-scale-vert-incr': .06, 'eyebrows/eyebrows-trans-down': .18, 'eyebrows/eyebrows-angle-up': .30,
            'torso/measure-shoulder-dist-decr': .08, 'torso/torso-scale-depth-decr': .06, 'torso/measure-waist-circ-decr': .10,
        },
        both={'eyes/{}-eye-corner2-up': .22, 'eyes/{}-eye-height2-decr': .16, 'eyes/{}-eye-scale-incr': .16, 'eyes/{}-eye-bag-incr': .10, 'cheek/{}-cheek-bones-incr': .48, 'cheek/{}-cheek-volume-decr': .18,
              'hands/{}-hand-fingers-length-incr': .38, 'hands/{}-hand-fingers-diameter-decr': .25},
        uneven={'asym/asym-brown-1-r': .28, 'asym/asym-mouth-1-l': .14, 'asym/asym-nose-1-r': .10, 'asym/asym-jaw-1-l': .10, 'asym/asym-eye-3-r': .12},
        skin='makehuman_system_assets/skins/young_caucasian_female/*diffuse.png', eye='brown',
        clips=dict(stand=('Idle_Loop', 5), talk=('Idle_Talking_Loop', 3), walk=('Walk_Formal_Loop', 4), sit=('Sitting_Idle_Loop', 3)),
        more={},
        cuff=-.42, shows=.90, roll=False, sleeve=dict(wide=1.2, long=2.4, bend=1.3, cap=.05),
        neckline=(.046, .034), waist=(.036, .012), hem=.105, flare=.370, gores=13, hem_points=160, smooth=30,
        apron=(.86, .40), scarf=None,
        wool=(.262, .128, .172), sleeves=(.200, .098, .130), linen=(.93, .90, .83), apron_tint=(.40, .455, .50), lace=(.78, .60, .28), shoe=(.34, .26, .22),
        hair=((.050, .030, .022), (.155, .090, .058)), brow=((.050, .032, .024), (.125, .080, .055)),
        thigh=.084, calf=.054,
    ),
}[NAME]
PINNED = WHO['scarf'] is None                # her hair is pinned up, with nothing round it
SLIM = NAME != 'marta'
R = np.random.default_rng(WHO['seed'])

# ---------------------------------------------------------------- the person
macro = TargetService.get_default_macro_info_dict()
macro.update(WHO['macro'])
macro['race'].update(caucasian=1, african=0, asian=0)
human = HumanService.create_human(macro_detail_dict=macro, scale=.1, detailed_helpers=True, extra_vertex_groups=True)


def target(path, weight, name=None):
    full = f'{MPFB}/data/targets/{path}.target.gz' if not path.startswith('faceunits') else one(f'faceunits01/targets/{path}.target')
    return TargetService.load_target(human, full, weight=weight, name=name or path.split('/')[1])


for name, k in {**WHO['targets'], **WHO['uneven'], **{n.format(s): k for n, k in WHO['both'].items() for s in 'lr'}}.items():
    target(name, k)

for s in 'lr':
    target(f'ears/{s}-ear-scale-incr', 0.0, f'ear_{s}')

UNITS = {
    'blink': {'eyeBlinkLeft': 1, 'eyeBlinkRight': 1},
    'smile': {'mouthSmileLeft': .80, 'mouthSmileRight': .70, 'cheekSquintLeft': .6, 'cheekSquintRight': .6, 'eyeSquintLeft': .4, 'eyeSquintRight': .4},
    'frown': {'browDownLeft': .8, 'browDownRight': .8, 'mouthPressLeft': .3, 'mouthPressRight': .3},
    'raise': {'browInnerUp': .45, 'browOuterUpLeft': 1.0, 'browOuterUpRight': .35, 'eyeWideLeft': .2, 'eyeWideRight': .1} if SLIM else {'browInnerUp': .7, 'browOuterUpLeft': .8, 'browOuterUpRight': .8, 'eyeWideLeft': .25, 'eyeWideRight': .25},
    'open': {'jawOpen': .55, 'mouthLowerDownLeft': .25, 'mouthLowerDownRight': .25} if SLIM else {'jawOpen': .70, 'mouthLowerDownLeft': .3, 'mouthLowerDownRight': .3, 'mouthUpperUpLeft': .2, 'mouthUpperUpRight': .2},
    'round': {'mouthFunnel': .5, 'mouthPucker': .5, 'jawOpen': .14},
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
    'shoes': wear('shoes01/clothes/toigo_ankle_boots_female'),
}
bpy.context.view_layer.update()
begin(rig)
eyes = Skin(got['eyes'])
part = eyes.parts()
wide_ = {k: np.ptp(eyes.p.v[part == k], axis=0).max() for k in set(part)}
eyes.only(np.isin(part, [k for k in wide_ if wide_[k] <= np.median(list(wide_.values()))]))
EYES = {s: (lambda q: (q.min(0) + q.max(0)) / 2)(eyes.p.v[eyes.p.v[:, 0] * x > 0]) for s, x in (('l', 1), ('r', -1))}


def bones(make):
    """New bones, given in game space. make(new) calls new(name, head, tail, parent)."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    into = np.linalg.inv(np.array(rig.matrix_world))
    at = lambda q: (into @ np.array([q[0], -q[2], q[1], 1]))[:3]

    def new(name, head, tail, parent):
        b = rig.data.edit_bones.get(name) or rig.data.edit_bones.new(name)
        b.head, b.tail, b.parent, b.use_deform, b.roll = at(head), at(tail), rig.data.edit_bones[parent], True, 0
    make(new)
    bpy.ops.object.mode_set(mode='OBJECT')
    begin(rig)


bones(lambda new: [new(f'eye_{s}', c, c + V([0, 0, .03]), 'head') for s, c in EYES.items()])


def bone_at(name, end='head'):
    b_ = rig.data.bones[name]
    q = rig.matrix_world @ (b_.head_local if end == 'head' else b_.tail_local)
    return V([q.x, q.z, -q.y])


# ---------------------------------------------------------------- movement
bpy.context.scene.render.fps = 30
move = Mover(say)
turn = lambda axis, deg: np.array(Matrix.Rotation(math.radians(deg), 3, axis))


def carriage(clip, bone, G, t):
    """How she carries herself. The clips were recorded for a man of the build of nobody in particular."""
    side = {'_l': 1, '_r': -1}.get(bone[-2:], 0)
    if clip in ('stand', 'walk', 'talk', 'fold'):
        if NAME == 'elsa':
            # Straight as a stem, one foot a little out, her weight on the other hip.
            if bone.startswith('spine') and clip != 'walk':
                return turn('Y', {'spine_01': -2.2, 'spine_02': -1.0, 'spine_03': 2.4}[bone]) @ turn('X', 1.0) @ G
            if bone == 'pelvis' and clip != 'walk':
                return turn('Y', 3.4) @ G
            if bone.startswith(('thigh', 'calf')) and clip != 'walk':
                return turn('Y', -side * 3.0) @ G
            if bone.startswith('foot') and clip != 'walk':
                return turn('Z', -side * (4 if side > 0 else 16)) @ G
        elif NAME == 'rowan':
            # Everything about her is upright and close together. Only her head comes forward: she sees better from there.
            if bone.startswith('spine'):
                return turn('X', {'spine_01': -1.5, 'spine_02': -2.0, 'spine_03': .5}[bone]) @ G
            if bone in ('neck_01', 'head') and clip != 'walk':
                return turn('X', 4.0) @ G
            if bone.startswith(('thigh', 'calf')) and clip != 'walk':
                return turn('Y', side * 2.4) @ G
            if bone.startswith('foot'):
                return turn('Z', -side * 7) @ G
        else:
            # She leans back against what she carries in front, on two feet that stand apart.
            if bone.startswith('spine'):
                return turn('X', -1.8) @ G
            if bone.startswith(('thigh', 'calf')):
                return turn('Y', side * (4.5 if clip != 'walk' else 2.0)) @ G
            if bone.startswith('foot'):
                return turn('Z', -side * 9) @ G
    return G


LIB1 = glob.glob(f"{os.environ['ANIMATIONS']}/universal_animation_librarystandard/*/Godot/*.glb")[0]
LIB2 = glob.glob(f"{os.environ['ANIMATIONS']}/universal_animation_library_2standard/*/Unreal-Godot/*.glb")[0]
move.bring(LIB1, {clip: (new, arms) for new, (clip, arms) in WHO['clips'].items()}, godot, carriage)
if WHO['more']:
    move.bring(LIB2, {clip: (new, arms) for new, (clip, arms) in WHO['more'].items()}, change=carriage)

# The bones of the skirt come after the clips, which know nothing of them. Where they lie is found out when the skirt has fallen.
hip = bone_at('pelvis')
bones(lambda new: [new(f'skirt_{c:02d}_{k}', hip + V([0, -.02 * k, .02]), hip + V([0, -.02 * k - .02, .02]), f'skirt_{c:02d}_{k - 1}' if k else 'pelvis') for c in range(COLUMNS) for k in range(ROWS)])
eyes.w = np.zeros((len(eyes.p.v), len(M.bones)))
for s, x in (('l', 1), ('r', -1)):
    eyes.w[eyes.p.v[:, 0] * x > 0, M.bones.index(f'eye_{s}')] = 1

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
TALL = float(body.p.v[:, 1].max())
TOLD = TALL / 1.80                                       # next to Bram, for whom the heights in drape.py were measured
neck = bone_at('neck_01')
elbow, wrist = bone_at('lowerarm_l'), bone_at('hand_l')
shoulder = bone_at('upperarm_l')
arm_way = (wrist - elbow) / np.linalg.norm(wrist - elbow)
mirror = lambda v: v * np.stack([np.sign(v[:, 0]), np.ones(len(v)), np.ones(len(v))], 1)
FINGERS = '(hand|index|middle|ring|pinky|thumb).*'
v_, x_ = body.p.v, np.abs(body.p.v[:, 0])
say('tall', round(TALL, 3), 'neck', neck.round(3), 'hip', hip.round(3), 'elbow', elbow.round(3))
# The ears: what lies round the points that stand out farthest beside the eyes.
beside_ = (x_ > .055) & (np.abs(v_[:, 1] - EYES['l'][1] + .015) < .045) & (body.group('head') > .5)
stands = beside_ & (x_ > x_[beside_].max() - .012)
ear_mid = np.array([0, *v_[stands][:, 1:].mean(0)])
EAR = beside_ & (((v_[:, 1] - ear_mid[1]) / .036) ** 2 + ((v_[:, 2] - ear_mid[2]) / .021) ** 2 < 1)
say('ear', ear_mid.round(3), int(EAR.sum()))
is_head = (body.group('head|eye_.') > .3) | ((v_[:, 1] > neck[1] - .150) & (x_ < shoulder[0] + .02) & (body.group('upperarm.*|lowerarm.*') < .5))


def pick(ok):
    """A part of the skin, with its shapes."""
    s = body.copy()
    used = np.array(sorted({i for f in s.p.f if all(ok[i] for i in f) for i in f}))
    s.only(ok)
    s.shapes = {k: d[used] for k, d in SHAPES.items()}
    s.ear = EAR[used]
    return s


head = pick(is_head)
# How far the arm shows, seen from the elbow down: above that it is inside the sleeve, thinner, and follows the upper arm alone.
CUFF = WHO['cuff'] * np.linalg.norm(wrist - elbow)
SHOWS = WHO.get('shows', WHO['cuff']) * np.linalg.norm(wrist - elbow)            # sleeves of wool go farther down than those of the shift
c_ = coarse.p.v
down_c = np.where(np.abs(c_[:, 0]) > shoulder[0], (mirror(c_) - elbow) @ arm_way, -1)
arms = coarse.copy().only(((coarse.group(FINGERS) > .3) | (down_c > SHOWS - .15)) & (np.abs(c_[:, 0]) > shoulder[0] + .03) & (coarse.group('thigh.*|calf.*|foot.*|ball.*') < .3))      # her feet stand as far out as that
for sx in (-1, 1):
    e_, w_ = elbow * [sx, 1, 1], arm_way * [sx, 1, 1]
    v, mine = arms.p.v, arms.p.v[:, 0] * sx > 0
    up_ = (v - e_) @ w_
    k = np.clip((SHOWS - .030 - up_) / .06, 0, 1) * .55 * mine
    arms.p.v = v - (v - e_ - np.outer(up_, w_)) * k[:, None]
    if SHOWS < .02:
        alone = np.zeros_like(arms.w); alone[:, M.bones.index('upperarm_l' if sx > 0 else 'upperarm_r')] = 1
        k = (np.clip((-.02 - up_) / .04, 0, 1) * mine)[:, None]; arms.w = arms.w * (1 - k) + alone * k
arms.shapes = {}
ALL = {'body/head': (head, 'skin'), 'body/arms': (arms, 'skin'), 'body/eyes': (eyes, 'eye')}


def ride(at):
    """The face carries what grows on it: every point takes the movement of the skin nearest to it."""
    near = np.array([np.argmin(((head.p.v - q) ** 2).sum(1)) for q in at])
    return {k: d[near] for k, d in head.shapes.items()}


def solid(piece, bone):
    return rigid(piece, bone)


lashes = Skin(got['lashes'])
lashes.p.uv = np.clip(lashes.p.uv, .004, .996) * [.5, .5] + [.5, 0]
lashes.shapes = ride(lashes.p.v)
lashes.w = rigid(lashes.p, 'head').w
ALL['body/lashes'] = (lashes, 'womanhair')
teeth = Skin(got['teeth'])
teeth.p.tint(V([.86, .78, .62]) * .85)
low = teeth.p.v[:, 1] < np.median(teeth.p.v[:, 1])
jaw = head.shapes['open'][np.argmin(((head.p.v - (teeth.p.v[low].mean(0) + V([0, -.03, .02]))) ** 2).sum(1))]
teeth.shapes = {k: np.where(low[:, None], jaw * {'open': 1, 'round': .25}.get(k, 0), 0) for k in SHAPES}
teeth.w = rigid(teeth.p, 'head').w
ALL['body/teeth'] = (teeth, 'clay')

n_head = head.p.normals()
q = head.p.v
bend_ = np.linalg.norm(head.shapes['round'], axis=1)
mouth_y = float(np.median(q[bend_ > .6 * bend_.max(), 1]))
eye_y = float(EYES['l'][1])
nose = q[np.argmax(q[:, 2] - 9 * (np.abs(q[:, 0]) > .012) - 9 * (q[:, 1] > eye_y) - 9 * (q[:, 1] < mouth_y))]
face_tree, _ = tree_of(head.p)
SKULL = V([0, eye_y + .030, EYES['l'][2] - .085])


def soft(k, times):
    a = np.array([(f[i], f[i - 1]) for f in head.p.f for i in range(len(f))])
    count = np.bincount(a.ravel(), minlength=len(k))
    for _ in range(times):
        k = .5 * k + .5 * (np.bincount(a[:, 0], k[a[:, 1]], len(k)) + np.bincount(a[:, 1], k[a[:, 0]], len(k))) / np.maximum(count, 1)
    return k


hair_tree, _ = tree_of(Skin(got['hairline']).p)
scalp = soft(np.array([1.0 if hair_tree.ray_cast(Vector(v - n * .004), Vector(n), .05)[0] is not None else 0.0 for v, n in zip(q, n_head)]), 5) * (q[:, 1] > eye_y - .045)

# ---------------------------------------------------------------- the shift
WAIST = float(bone_at('spine_02')[1]) - .012
FRONT, BACK = WHO['neckline']                            # how far below the neck the shift ends, in front and behind
throat = V([0, neck[1] - FRONT, 0]); nape = V([0, neck[1] + BACK * .4, 0])
chest_z = float(q[np.abs(q[:, 1] - throat[1]) < .02][:, 2].max()); nape_z = float(q[np.abs(q[:, 1] - nape[1]) < .02][:, 2].min())
slant = V([0, chest_z - nape_z, 0]) + V([0, 0, nape[1] - throat[1]]); slant /= np.linalg.norm(slant)       # out of the neck, a little forward
shift = coarse.copy().only((coarse.group(FINGERS) < .5) & (c_[:, 1] > WAIST - .10) & (coarse.group('head|thigh.*') < .3) & (down_c < CUFF + .06))
cut(shift, V([0, throat[1], chest_z]), slant)
for sx in (-1, 1):
    e_, w_ = elbow * [sx, 1, 1], arm_way * [sx, 1, 1]
    # A plane across the forearm would also cut the skirt of the shift on that side, so each arm is cut alone.
    arm = shift.copy().only(shift.p.v[:, 0] * sx > shoulder[0] + .02, whole=False)
    rest = shift.copy().only(shift.p.v[:, 0] * sx <= shoulder[0] + .021)
    cut(arm, e_ + w_ * CUFF, w_)
    shift = together(rest, arm); shift.copy = lambda s=shift: Skin.copy(s)
    s_ = Skin.__new__(Skin); s_.p, s_.w = shift.p, shift.w; shift = s_
sewn(shift, .0006)
cut(shift, V([0, WAIST - .055, 0]), V([0, -1, 0]))
shift.p.uv = np.array([(shift.p.v[i][0] * 2.2 + shift.p.v[i][2] * 1.1, shift.p.v[i][1] * 2.2) for f in shift.p.f for i in f])
finer(shift)
trunk = coarse.copy().only((c_[:, 1] > WAIST - .30) & (c_[:, 1] < neck[1] + .12) & (coarse.group(FINGERS) < .5))
standing = Pose(rig, 'stand')
KEPT = f'{OUT}/cloth.pkl'
kept = pickle.load(open(KEPT, 'rb')) if os.path.exists(KEPT) and 'AGAIN' not in os.environ else {}


def dropped(name, make):
    """What takes most of the time is kept. AGAIN=1 lets it fall anew."""
    if name not in kept:
        s = make(); kept[name] = (s.p, s.w); pickle.dump(kept, open(KEPT, 'wb'))
    s = Skin.__new__(Skin); s.p, s.w = kept[name][0].copy(), kept[name][1].copy()
    return s


shift = dropped('shift', lambda: linen(shift, trunk, standing, bone_at, WAIST, say, tall=TOLD, roll=WHO['roll'], **WHO['sleeve']))
# The weave runs round the arm. Laid on from the front alone, it would shrink to a line at the sides.
on_arm = shift.group('upperarm.*|lowerarm.*|hand.*') > .5
arm_line = (wrist - shoulder) / np.linalg.norm(wrist - shoulder)
sleeve_x = np.cross(arm_line, V([0, 0, 1])); sleeve_x /= np.linalg.norm(sleeve_x); sleeve_z = np.cross(arm_line, sleeve_x)
off_ = mirror(shift.p.v) - shoulder; far_down = off_ @ arm_line
turn_a = np.arctan2(off_ @ sleeve_x, off_ @ sleeve_z); round_u = turn_a * .058 * 2.2; whole_turn = math.tau * .058 * 2.2
uv_, at_uv = shift.p.uv.copy(), 0
for f in shift.p.f:
    if all(on_arm[i] for i in f):
        most = max(turn_a[i] for i in f)
        uv_[at_uv:at_uv + len(f)] = [(round_u[i] + (whole_turn if most - turn_a[i] > math.pi else 0), far_down[i] * 2.2) for i in f]
    at_uv += len(f)
shift.p.uv = uv_

# ---------------------------------------------------------------- the bodice: wool, cut to the body and laced in front
OPEN, YOKE, DROP = .020, {'elsa': .074, 'marta': .086, 'rowan': .066}[NAME], {'elsa': .036, 'marta': .030, 'rowan': .024}[NAME]
STRAP = shoulder[0] - {'elsa': .012, 'marta': .006, 'rowan': .004}[NAME]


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


def bodice_():
    b = coarse.copy().only((c_[:, 1] > WAIST - .12) & (c_[:, 1] < neck[1] + .06) & (np.abs(c_[:, 0]) < shoulder[0] + .07) & (coarse.group('head|neck.*|lowerarm.*|thigh.*') < .6))
    for sx in (-1, 1):
        cut(b, V([sx * STRAP, shoulder[1] + .03, shoulder[2]]), V([sx * 1.0, .16, 0]))    # the armhole
    cut(b, V([0, WAIST - .035, 0]), V([0, -1, 0]))
    # A square neckline: between the straps everything above a slanting line goes, in front lower than behind.
    parts = []
    for sx in (-1, 1):
        k = b.copy(); cut(k, V([sx * YOKE, 0, 0]), V([-sx, 0, 0])); cut(k, V([0, throat[1] - DROP, chest_z]), slant, off=False); cut(k, V([0, 0, shoulder[2] - .010]), V([0, 0, -1]), off=False); cut(k, V([0, nape[1] - .016, nape_z]), V([0, 1, -.35]) / math.hypot(1, .35), off=False); parts.append(k)
    k = b.copy(); cut(k, V([YOKE, 0, 0]), V([1, 0, 0])); cut(k, V([-YOKE, 0, 0]), V([-1, 0, 0]))
    ridge = V([0, 0, shoulder[2] - .010])
    f_ = k.copy(); cut(f_, ridge, V([0, 0, -1])); cut(f_, V([0, throat[1] - DROP, chest_z]), slant); parts.append(f_)
    k = k.copy(); cut(k, ridge, V([0, 0, 1])); cut(k, V([0, nape[1] - .016, nape_z]), V([0, 1, -.35]) / math.hypot(1, .35)); parts.append(k)
    t = together(*parts); b = Skin.__new__(Skin); b.p, b.w = t.p, t.w
    sewn(b, .0008)
    darned(b); finer(b)
    # It lies close, and between the breasts it is stretched from one side to the other.
    fit(b, trunk, standing, np.full(len(b.p.v), .0095), 12)
    edge = [i for ring in loops(b.p) for i in ring]
    b.p.v = calm(b.p.v, b.p.f, WHO.get('smooth', 10), .5, edge=edge)
    tree = tree_of(Piece(standing.put(trunk.p.v, trunk.w), trunk.p.f, trunk.p.uv))[0]
    for _ in range(8):
        at, out, far = off_skin(tree, b.p.v)
        b.p.v = b.p.v + out * np.maximum(.0085 - far, 0)[:, None]
        b.p.v = calm(b.p.v, b.p.f, 1, .35, edge=edge)
    at, out, far = off_skin(tree, b.p.v); b.p.v = b.p.v + out * np.maximum(.0070 - far, 0)[:, None]
    # Where she bends, wool lies in creases.
    y = b.p.v[:, 1]
    b.p.v += b.p.normals() * (.0032 * np.exp(-((y - WAIST - .03) / .05) ** 2) * noise3(b.p.v * V([1, 4.5, 1]), 9, 2, 3))[:, None]
    b.p.v = standing.back(b.p.v, b.w)
    return b


bodice = dropped('bodice', bodice_)
# The opening in front: a long narrow V, wider at the top, with the linen behind it.
slit = bodice.copy()
halves = []
for sx in (-1, 1):
    h_ = bodice.copy()
    top_y = float(h_.p.v[:, 1].max())
    way = V([OPEN * .55, -(top_y - WAIST) * 0 - .22, 0]); normal = V([-sx * .22, sx * 0 + .0, 0]) + V([0, OPEN * .55, 0]) * 1.0
    normal = V([-sx * 1.0, .085, 0]); normal /= np.linalg.norm(normal)
    cut(h_, V([sx * .0055, WAIST + .0, 0]), normal)
    # The same plane also runs through the back: there both halves meet in the middle.
    front_half = h_.copy().only(h_.p.v[:, 2] > .0, whole=False)
    b_ = bodice.copy(); cut(b_, V([0, 0, 0]), V([-sx, 0, 0]))
    back_half = b_.copy().only(b_.p.v[:, 2] <= .012, whole=False)
    cut(front_half, V([0, 0, .004]), V([0, 0, -1])); cut(back_half, V([0, 0, .004]), V([0, 0, 1]))
    halves += [front_half, back_half]
bodice = together(*halves)
s_ = Skin.__new__(Skin); s_.p, s_.w = bodice.p, bodice.w; bodice = s_
sewn(bodice, .0008); darned(bodice)
bodice.p.uv = np.array([(math.atan2(bodice.p.v[i][0], bodice.p.v[i][2]) * .34, bodice.p.v[i][1] * 2.1) for f in bodice.p.f for i in f])
body_tree, _ = tree_of(bodice.p)
trims = [hem(bodice.p.v[ring], .0032) for ring in loops(bodice.p)]
# The linen below it is pressed flat, and puffs out again beyond its edges.
at, out, far = off_skin(tree_of(bodice.p)[0], shift.p.v)
rim_far = np.min([np.min(np.linalg.norm(shift.p.v[:, None] - even_ring(bodice.p.v[r], 360)[None], axis=2), axis=1) for r in loops(bodice.p)], axis=0)
outside_ = np.linalg.norm(shift.p.v - at - out * far[:, None], axis=1) > .010                            # beyond an edge: nothing lies over it
sleeve = shift.group('upperarm.*|lowerarm.*') > .55
# A sleeve that hangs beside the wool is not below it, however close it is: only at the armhole itself.
below = np.where(sleeve, (far < .008) & (rim_far < .030), far < .045)
press = np.where(outside_, np.clip(1.15 - rim_far / .030, 0, 1), 1.0) * below
hidden = ~outside_ & (rim_far > .016) & np.where(sleeve, (far < -.004) & (rim_far < .05), far < .045) | (shift.p.v[:, 1] < WAIST - .026)        # nor what is under the skirt
down_ = np.minimum(-.0048 - far, 0) * press
i_, j_, n_ = links(shift.p.f, len(shift.p.v))
for _ in range(8):                                       # its neighbours give way as well, or there would be a step
    down_ = np.minimum(down_, .92 * np.bincount(i_, down_[j_], len(down_)) / n_)
shift.p.v = shift.p.v + out * np.where(far < .06, down_, 0)[:, None]
# At the armhole it moves with the wool, or it would slide out over the edge when she lets her arms hang.
near_wool = np.where(outside_ | sleeve, np.clip(1 - rim_far / .045, 0, 1), 1.0) * (far < np.where(sleeve, .030, .045))
for _ in range(6):
    near_wool = np.maximum(near_wool, .5 * near_wool + .5 * np.bincount(i_, near_wool[j_], len(near_wool)) / n_)
shift.w = shift.w * (1 - near_wool[:, None]) + follow(shift.p, bodice, 4).w * near_wool[:, None]
patched(shift).only(~hidden, whole=False)                # and what nobody sees is not there
say('bodice', len(bodice.p.v), 'edges', [len(r) for r in loops(bodice.p)])


def front_at(x, y, out=0.0):
    hit = body_tree.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)), .6 - shoulder[2] - .02)                # only the front: through the neckline a ray would find the back
    return V(hit[0]) + V([0, 0, out]) if hit[0] is not None else None


# Cord through eyelets, crossing from side to side.
top_front = max(y for y in np.linspace(WAIST, neck[1], 60) if front_at(.045, y) is not None)
rows_ = np.linspace(WAIST + .012, top_front - .012, {'elsa': 8, 'marta': 7, 'rowan': 10}[NAME])
half_open = lambda y: .0055 + max(0, y - WAIST) * .085 + .011
holes = {(j, sx): front_at(sx * half_open(y), y, .004) for j, y in enumerate(rows_) for sx in (-1, 1)}
cords = []
for j in range(len(rows_) - 1):
    for sx in (-1, 1):
        a, b_ = holes[j, sx], holes[j + 1, -sx]
        if a is None or b_ is None:
            continue
        m = (a + b_) / 2 + V([0, 0, .0045 + .0015 * sx])
        cords.append(tube([a, (a + m) / 2 + V([0, 0, .001]), m, (b_ + m) / 2 + V([0, 0, .001]), b_], .0021, 5, .05, 10))
last = [holes[len(rows_) - 1, sx] for sx in (-1, 1)]
if all(p is not None for p in last):                     # and a bow at the top
    m = sum(last) / 2 + V([0, .002, .008])
    for sx in (-1, 1):
        cords.append(tube([last[(sx + 1) // 2], m, m + V([sx * .022, .012, .004]), m + V([sx * .034, -.004, .003]), m + V([sx * .016, -.010, .003]), m], .0021, 5, .05, 18))
        cords.append(tube([m, m + V([sx * .010, -.022, .004]), m + V([sx * .016, -.052, .001])], .0019, 5, .05, 8))
# Behind the lacing lies a strip of linen, so that nobody sees more than linen.
def behind_lacing(s, t):
    y = WAIST - .034 + (top_front + .006 - WAIST + .034) * t; x = (s - .5) * 2 * (half_open(y) + .022)
    # The nearest wool on either side, however far one has to look for it.
    seek = lambda way: next((q_[2] for k in range(12) for q_ in [front_at(way * (half_open(y) + .010 + .006 * k), min(y, top_front - .004))] if q_ is not None), None)
    a, b_ = seek(-1), seek(1); a = b_ if a is None else a; b_ = a if b_ is None else b_
    m_ = np.clip(x / (half_open(y) + .012), -1, 1); z = a * (.5 - .5 * m_) + b_ * (.5 + .5 * m_)
    return (x, y, z - .0075 - .010 * abs(s * 2 - 1) ** 3 + .0012 * math.sin(y * 210 + x * 90) + .0010 * math.sin(x * 420))


panel = sheet(14, 34, behind_lacing, lambda s, t: (s * .16, t * .62))
if panel.normals()[200][2] < 0:
    panel.flip()
panel = follow(panel, bodice, 6)
lacing = follow(join([c.tint(V(WHO['lace']) * 1.5) for c in cords]), bodice, 6)

# ---------------------------------------------------------------- the skirt
ring0 = max(loops(bodice.p), key=lambda r: -abs(bodice.p.v[r][:, 1].mean() - (WAIST - .035)))
TOPY = WAIST - .012
axis = V([0, 0, float(bodice.p.v[np.abs(bodice.p.v[:, 1] - TOPY) < .012][:, 2].mean())])
AROUND, DOWN = 132, 46
HEM = WHO['hem']


def waist_r(a):
    hit = body_tree.ray_cast(Vector((math.sin(a) * .6, TOPY, axis[2] + math.cos(a) * .6)), Vector((-math.sin(a), 0, -math.cos(a))), .56)
    return .6 - hit[3] if hit[0] is not None else np.nan


band_r = np.array([waist_r(i / AROUND * math.tau) for i in range(AROUND)])
gap_ = np.isnan(band_r) | np.array([min(i, AROUND - i) < 5 for i in range(AROUND)])                       # in front the bodice is open: there the ray finds only its back
band_r[gap_] = np.interp(np.nonzero(gap_)[0], np.nonzero(~gap_)[0], band_r[~gap_], period=AROUND)
for _ in range(6):
    band_r = (np.roll(band_r, 1) + band_r * 2 + np.roll(band_r, -1)) / 4
legs = coarse.copy().only((c_[:, 1] < WAIST + .12) & (coarse.group(FINGERS + '|lowerarm.*|upperarm.*') < .2))


def skirt_():
    g = WHO['gores']

    def at(s, t):
        a, i = s * math.tau, round(s * AROUND) % AROUND
        # Gathered into the band: small pleats at the top that grow into wide folds.
        pleat = math.sin(a * g + 1.3 * math.sin(a * 2 + WHO['seed'])) * (.004 + .040 * t ** .8) + math.sin(a * (g * 2 + 1) + 2) * .006 * (1 - t)
        r = band_r[i] + .006 + (WHO['flare'] - band_r[i]) * t ** .72 + pleat
        y = TOPY - (TOPY - HEM) * t * 1.012
        return axis + V([math.sin(a) * r, y, math.cos(a) * r * .93])
    p = sheet(AROUND, DOWN, at, lambda s, t: (s * 3.6, t * 1.55), closed_u=True)
    if p.normals()[AROUND * 20].dot(p.v[AROUND * 20] - axis - V([0, p.v[AROUND * 20][1], 0])) < 0:
        p.flip()
    s = rigid(p, 'pelvis')
    s.p.v = standing.put(s.p.v, s.w)
    row = np.arange(len(p.v)) // AROUND
    held = np.clip(1 - row / 1.5, 0, 1)
    # Under it, a petticoat: what keeps the wool off her legs.
    w = together(legs)
    fall(s, w, standing, np.zeros(len(p.v)), held, frames=70, bend=3.4, heavy=.55, rub=4, thick=.006, apart=False, say=say)
    s.p.v = calm(s.p.v, s.p.f, 1, .3, held)
    s.p.v = standing.back(s.p.v, s.w)
    return s


skirt = dropped('skirt', skirt_)
grid = skirt.p.v.reshape(DOWN + 1, AROUND, 3)
say('hem from', round(float(grid[-1, :, 1].min()), 3), 'to', round(float(grid[-1, :, 1].max()), 3), 'wide', round(float(np.ptp(grid[-1, :, 0])), 2))
# The bones lie in the middle of the folds: twelve lines from the band to the hem.
mid = grid.copy()
for _ in range(60):
    mid = (np.roll(mid, 1, 1) + mid * 2 + np.roll(mid, -1, 1)) / 4
joints = np.array([[mid[round(k / ROWS * DOWN), round(c / COLUMNS * AROUND) % AROUND] for k in range(ROWS + 1)] for c in range(COLUMNS)])
bones(lambda new: [new(f'skirt_{c:02d}_{k}', joints[c, k], joints[c, k + 1], f'skirt_{c:02d}_{k - 1}' if k else 'pelvis') for c in range(COLUMNS) for k in range(ROWS)])


def hang(places):
    """Weights for what hangs from the waist: which column, which row. places: how far round (0..1) and how far down (0..1)."""
    w = np.zeros((len(places), len(M.bones)))
    pelvis = M.bones.index('pelvis')
    for i, (s, t) in enumerate(places):
        c = s * COLUMNS; c0, fc = int(c) % COLUMNS, c - int(c)
        k = np.clip(t * ROWS - .5, -1, ROWS - 1); k0 = math.floor(k); fk = k - k0
        for cc, wc in ((c0, 1 - fc), ((c0 + 1) % COLUMNS, fc)):
            for kk, wk in ((k0, 1 - fk), (min(k0 + 1, ROWS - 1), fk)):
                w[i, pelvis if kk < 0 else M.bones.index(f'skirt_{cc:02d}_{kk}')] += wc * wk
    return w


def gathered(s):
    """At the band it goes with the bodice."""
    k = np.clip(1 - (TOPY - s.p.v[:, 1]) / .07, 0, 1)[:, None]
    s.w = s.w * (1 - k) + follow(s.p, bodice, 8).w * k


skirt.w = hang([(i / AROUND, j / DOWN) for j in range(DOWN + 1) for i in range(AROUND)])
gathered(skirt)
hemline = follow(hem(grid[-1], .0036, WHO.get('hem_points', 64)), skirt, 4)

# ---------------------------------------------------------------- the apron, tied over it
WIDE, LOW = WHO['apron']
AW, AH = 44, 40


def round_at(a, y):
    """The skirt at an angle and a height: the outermost of what lies near, so that the apron spans from fold to fold."""
    i = (a / math.tau * AROUND) % AROUND
    j = int(np.clip(round((TOPY - y) / (TOPY - HEM) * DOWN), 0, DOWN))
    k = [int(i + d) % AROUND for d in range(-5, 6)]
    r = np.hypot(grid[j, k, 0] - axis[0], grid[j, k, 2] - axis[2])
    return float(np.sort(r)[-3:].mean())


def apron_():
    def at(s, t):
        half_ = WIDE * (.72 + .28 * min(1, t * 2.2)) + .05 * t
        a = (s * 2 - 1) * half_
        y = TOPY + .004 - (TOPY - LOW) * t
        r = round_at(a, y) + .010 + .012 * t * (1 + .7 * math.sin(a * 9 + 1))
        return axis + V([math.sin(a) * r, y, math.cos(a) * r])
    p = sheet(AW, AH, at, lambda s, t: ((s - .5) * 1.7 * WIDE, t * 1.5))
    s = rigid(p, 'pelvis')
    if p.normals()[len(p.v) // 2][2] < 0:
        p.flip()
    s.p.v = standing.put(s.p.v, s.w)
    held = (np.arange(len(p.v)) // (AW + 1) < 1).astype(float)
    wall = Skin.__new__(Skin); wall.p, wall.w = skirt.p, rigid(skirt.p, 'pelvis').w
    fall(s, together(wall), standing, np.full(len(p.v), .03), held, frames=40, bend=1.6, heavy=.35, rub=14, thick=.005, apart=False, say=say)
    s.p.v = standing.back(calm(s.p.v, s.p.f, 1, .3, held), s.w)
    return s


apron = dropped('apron', apron_)
# It moves exactly as the wool below it does. Going by its own angle and height, it would sink into the folds as soon as she walks.
apron.w = follow(apron.p, skirt, 10).w
gathered(apron)
n_a = (AW + 1) * (AH + 1)
number = np.arange(n_a).reshape(AH + 1, AW + 1)
rim_a = [int(i) for i in list(number[0]) + list(number[1:, -1]) + list(number[-1, -2::-1]) + list(number[-2:0:-1, 0])]
edging = [hem(apron.p.v[[int(i) for i in list(number[1:, 0]) + list(number[-1, 1:]) + list(number[-2:0:-1, -1])]], .0030)] if False else []
# Under it the wool steps back, so that no fold comes through.
q_ = skirt.p.v
a_ = np.abs(np.arctan2(q_[:, 0] - axis[0], q_[:, 2] - axis[2]))
behind = np.clip((WIDE * .985 - a_) / .055, 0, 1) * np.clip((q_[:, 1] - LOW - .005) / .03, 0, 1)
q_[:, [0, 2]] -= (q_[:, [0, 2]] - axis[[0, 2]]) * (behind * .016 / np.maximum(np.hypot(q_[:, 0] - axis[0], q_[:, 2] - axis[2]), .05))[:, None]


def ribbon(points, outs, width, thick=.0022, n=30, tile=4.0):
    """A flat band of cloth along points, its face turned to outs."""
    line, outw = V(points, float), V(outs, float)
    tang = np.gradient(line, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    outw = outw - tang * (outw * tang).sum(1, keepdims=True); outw /= np.linalg.norm(outw, axis=1, keepdims=True)
    across = np.cross(tang, outw); L = len(line) - 1

    def at(s, t):
        f = t * L; i = min(int(f), L - 1); u = f - i
        m_ = lambda g: g[i] * (1 - u) + g[i + 1] * u
        return m_(line) + m_(across) * (s - .5) * width + m_(outw) * (.0016 * (1 - (s * 2 - 1) ** 4))
    long_ = np.linalg.norm(np.diff(line, axis=0), axis=1).sum()
    band = sheet(4, n, at, lambda s, t: (s * width * tile, t * long_ * tile))
    if band.normals()[5 * (n // 2) + 2].dot(outw[L // 2]) < 0:
        band.flip()
    ring_ = list(range(5)) + [5 * j + 4 for j in range(1, n + 1)] + [n * 5 + i for i in range(3, -1, -1)] + [5 * j for j in range(n - 1, 0, -1)]
    return cloth_of(band, thick, ring_)


def ring_at(y):
    r = []
    for i in range(96):
        a = i / 96 * math.tau
        hit = body_tree.ray_cast(Vector((math.sin(a) * .6, y, axis[2] + math.cos(a) * .6)), Vector((-math.sin(a), 0, -math.cos(a))), .56)
        r.append(.6 - hit[3] if hit[0] is not None else np.nan)
    r = np.array(r); r[[0, 1, 2, 3, 93, 94, 95]] = np.nan; bad = np.isnan(r)
    r[bad] = np.interp(np.nonzero(bad)[0], np.nonzero(~bad)[0], r[~bad], period=96)
    for _ in range(4):
        r = (np.roll(r, 1) + r * 2 + np.roll(r, -1)) / 4
    return r


BAND = [(-.012, .0072), (-.008, .0092), (.000, .0098), (.010, .0100), (.020, .0098), (.026, .0088), (.030, .0066)]     # its height over the edge of the skirt, and how far it stands off
rings_ = [ring_at(TOPY + h_) + o_ for h_, o_ in BAND]


def band_(s, t):
    j, i = round(t * (len(BAND) - 1)), round(s * 96) % 96; a = i / 96 * math.tau
    return axis + V([math.sin(a) * rings_[j][i], TOPY + BAND[j][0] + .0012 * math.sin(a * 5), math.cos(a) * rings_[j][i]])


# The gathers begin below the band, and nowhere stand out over it.
q_ = skirt.p.v
a_ = np.arctan2(q_[:, 0] - axis[0], q_[:, 2] - axis[2]) % math.tau
room = np.interp(a_, np.arange(97) / 96 * math.tau, np.append(rings_[0], rings_[0][0])) - .0035 + np.maximum(0, TOPY - .010 - q_[:, 1]) * 1.5
r_ = np.hypot(q_[:, 0] - axis[0], q_[:, 2] - axis[2])
q_[:, [0, 2]] -= (q_[:, [0, 2]] - axis[[0, 2]]) * (np.maximum(0, r_ - room) * (q_[:, 1] > TOPY - .05) / np.maximum(r_, .05))[:, None]
band = sheet(96, len(BAND) - 1, band_, lambda s, t: (s * 3.4, t * .16), closed_u=True)
if band.normals()[96 * 3][2] < 0:
    band.flip()
back_ = axis + V([0, TOPY + .008, -rings_[3][48]])
bow = []
for sx in (-1, 1):                                       # tied behind, with two loops and two ends
    o = back_ + V([0, 0, -.006])
    loop = [o, o + V([sx * .030, .016, -.016]), o + V([sx * .066, .004, -.014]), o + V([sx * .060, -.022, -.010]), o + V([sx * .026, -.012, -.014]), o]
    fine_ = [V([np.interp(t, np.linspace(0, 1, 6), [p[k] for p in loop]) for k in range(3)]) for t in np.linspace(0, 1, 16)]
    bow += ribbon(fine_, [V([sx * .1, .25, -1])] * 16, .026, .002, 22)
    end = [o, o + V([sx * .012, -.05, -.012]), o + V([sx * .024, -.13, -.022]), o + V([sx * .030, -.21, -.026])]
    bow += ribbon(end, [V([sx * .2, .1, -1])] * 4, .026, .002, 12)
knot = tube([back_ + V([-.012, 0, -.010]), back_ + V([.012, .001, -.012])], .013, 8, .1, 4)
bow = sewn_up(bow + [knot])
band_all = Skin.__new__(Skin); band_all.p = join([band, bow]); band_all.w = np.vstack([follow(band, bodice, 6).w, follow(bow, bodice, 30).w])

# ---------------------------------------------------------------- the cloth round her hair, and the hair: drawn back under it, a few strands that escaped, and the coil below
STRANDS, SINGLE = (0, .505, 1, 1), (0, .004, .5, .495)
HAIR = WHO['hair']
ear_z = float(ear_mid[2])
if not PINNED:
    F_, B_, STAND = WHO['scarf']['front'], WHO['scarf']['back'], WHO['scarf']['stand']
    brow_z, back_z = float(q[(np.abs(q[:, 1] - eye_y - F_) < .012)][:, 2].max()), float(q[np.abs(q[:, 1] - eye_y) < .02][:, 2].min())
    lean_ = V([0, brow_z - back_z, -(F_ - B_)]); lean_ /= np.linalg.norm(lean_)                                   # up, and back
    bun = V([0, eye_y + (.012 if NAME == 'elsa' else -.010), back_z + .004])
    KNOT = V([0, eye_y + B_ + .012, back_z - .012]) if NAME == 'elsa' else V([-.030, eye_y + B_ + .010, back_z - .006])


    def scarf_():
        s = body.copy().only((body.group('head') > .5) & (v_[:, 1] > eye_y + B_ - .05))
        cut(s, V([0, eye_y + F_, brow_z]), -lean_)
        # Ears and nose are not wrapped one by one: the cloth is a smooth hull over all of it.
        p = s.p
        d = p.v - SKULL; r = np.linalg.norm(d, axis=1, keepdims=True); d /= r
        edge = [i for ring in loops(p) for i in ring]
        p.v = calm(p.v, p.f, 26, .6, edge=edge)
        pad = np.exp(-((p.v - bun) ** 2).sum(1) / (.055 ** 2)) * (.030 if NAME == 'elsa' else .036)               # her hair lies in a coil below it
        crown = np.clip((p.v[:, 1] - eye_y - .03) / .05, 0, 1) * (.003 if NAME == 'elsa' else .004)
        for _ in range(4):
            n = p.normals(); at, out, far = off_skin(face_tree, p.v)
            p.v = p.v + out * np.maximum(STAND - far, 0)[:, None]
            p.v = calm(p.v, p.f, 2, .5, edge=edge)
        n = p.normals(); at, out, far = off_skin(face_tree, p.v)
        p.v = p.v + out * np.maximum(STAND - far, 0)[:, None] + n * (pad + crown)[:, None]
        # It is drawn together at the knot. From there folds run up over the head.
        way = p.v - KNOT; far = np.linalg.norm(way, axis=1); way /= np.maximum(far, 1e-6)[:, None]
        a = np.arctan2(way[:, 0], way[:, 1])
        fold = np.sin(a * 9 + 2.6 * np.sin(a * 2 + 1) + far * 7) * .6 + np.sin(a * 21 + far * 14) * .28
        # Above the forehead it is pulled tight from temple to temple, in long shallow pleats.
        high_ = (p.v - V([0, eye_y + F_, brow_z])) @ lean_
        side_ = np.arctan2(p.v[:, 0], p.v[:, 2] - SKULL[2])
        pleat = np.sin(high_ / .0068 + 1.7 * np.sin(side_ * 1.6 + .7) + 1.1 * np.sin(side_ * 3.7)) * np.clip(high_ / .008, 0, 1) * np.exp(-np.maximum(high_ - .02, 0) / .050) * np.clip(1.25 - np.abs(side_) / 2.3, 0, 1)
        p.v = p.v + p.normals() * (fold * (.0030 + .0062 * np.exp(-far / .080)) + pleat * .0030 + .0028 * noise3(p.v, 18, 2, 4))[:, None]
        s.w = rigid(p, 'head').w
        return s


    scarf = scarf_()
    finer(scarf)
    turn_ = np.arctan2(scarf.p.v[:, 0], scarf.p.v[:, 2] - SKULL[2])
    scarf.p.uv = np.array([(turn_[i] * .10 * 4.5 + (2.827 if turn_[i] < 0 and max(turn_[k] for k in f) - turn_[i] > 3 else 0), scarf.p.v[i][1] * 4.5) for f in scarf.p.f for i in f])
    hull_tree, _ = tree_of(scarf.p)


    def on_scarf(d, out=0.0):
        """The cloth in a direction from the middle of her head."""
        d = V(d) / np.linalg.norm(d); hit = hull_tree.ray_cast(Vector(SKULL + d * .4), Vector(-d), .38)
        return V(hit[0]) + d * out if hit[0] is not None else None


    rim = max(loops(scarf.p), key=len)
    pieces = [scarf.p]
    if NAME == 'elsa':
        pieces.append(hem(scarf.p.v[rim], .0034))
    else:                                                    # folded over twice in front, a hand's breadth wide
        ring = even_ring(scarf.p.v[rim], 96, 3)
        # Its cross-section: in from below, over two flat folds, and in again above.
        line = [(-.002, -.002), (-.0035, .001), (-.002, .0034), (.007, .0044), (.0125, .0040), (.0145, .0024), (.0165, .0044), (.024, .0050), (.030, .0042), (.0335, .0022), (.0345, .0002)]

        def fold_(s, t):
            i = round(s * 96) % 96; up, out = line[round(t * (len(line) - 1))]
            o = ring[i]; d = o - SKULL; r = np.linalg.norm(d); d = d / r
            w = up * (1 + .16 * math.sin(s * math.tau * 3 + 1)) + .0012 * math.sin(s * 41)
            q0 = d + lean_ * (w / r); hit = on_scarf(q0)
            base = hit if hit is not None and up > .001 else o + lean_ * w
            n_ = V([d[0], d[1] * .4, d[2]]); n_ /= np.linalg.norm(n_)
            return base + n_ * (out * (1 + .14 * math.sin(s * 53 + t * 3)))
        b_ = sheet(96, len(line) - 1, fold_, lambda s, t: (s * 2.8, t * .30), closed_u=True)
        if b_.normals()[96 * 5].dot(b_.v[96 * 5] - SKULL) < 0:
            b_.flip()
        b_.v = calm(b_.v, b_.f, 1, .3); pieces.append(b_)
    # The knot, and the ends that hang from it.
    kx = V([1, 0, 0])
    pieces.append(tube([KNOT + V([-.017, .003, -.004]), KNOT + V([0, .008, -.017]), KNOT + V([.017, .002, -.004])], lambda t: .0085 + .0045 * math.sin(t * math.pi), 9, .1, 9))
    pieces.append(tube([KNOT + V([.003, .017, -.006]), KNOT + V([.001, .002, -.021]), KNOT + V([-.003, -.017, -.008])], lambda t: .0075 + .003 * math.sin(t * math.pi), 9, .1, 9))
    ends = ((-.30, .165, .050), (.34, .135, .046)) if NAME == 'elsa' else ((-.16, .150, .078), (.42, .120, .070))
    for lean_x, long_, w0 in ends:
        def tail(s, t, lean_x=lean_x, long_=long_, w0=w0):
            w = w0 * (.34 + .66 * min(1, t * 1.9)) * (1 - .25 * t * (s > .5))
            b = (s - .5) * w
            ripple = .0075 * math.sin(s * 9 + t * 3 + lean_x * 7) * min(1, t * 2.5)
            return KNOT + V([lean_x * long_ * t + b * math.cos(lean_x), -.010 - long_ * t * (.96 - .08 * s) + b * math.sin(lean_x) * .5, -.012 - .020 * math.sin(min(1, t * 1.4) * 1.57) + ripple - .010 * t])
        c = sheet(8, 12, tail, lambda s, t: (s * w0 * 6, t * long_ * 6))
        ring_ = list(range(9)) + [9 * j + 8 for j in range(1, 13)] + [12 * 9 + i for i in range(7, -1, -1)] + [9 * j for j in range(11, 0, -1)]
        pieces += cloth_of(c if c.normals()[60][2] < 0 else c.flip(), .0022, ring_)
    scarf_all = rigid(sewn_up(pieces), 'head')
    low_end = np.clip((KNOT[1] - .03 - scarf_all.p.v[:, 1]) / .12, 0, 1) * (scarf_all.p.v[:, 2] < KNOT[2] + .02) * .55
    scarf_all.w[:, M.bones.index('head')] = 1 - low_end; scarf_all.w[:, M.bones.index('neck_01')] = low_end
    scarf_tree, _ = tree_of(scarf_all.p)
    stands_off = (np.abs(q[:, 0]) > .050) & (q[:, 2] < ear_z + .045) | (q[:, 2] < ear_z)                      # beside the ear and at the nape one sees under the cloth
    covered = np.array([1.0 if scarf_tree.ray_cast(Vector(v + n * .0005), Vector(n), .011 if o else .06)[0] is not None else 0.0 for v, n, o in zip(q, n_head, stands_off)])
    low_ = eye_y - .016 - .060 * np.clip((ear_z + .004 - q[:, 2]) / .02, 0, 1)                                # behind the ear it grows farther down
    bare = np.clip(scalp * 1.6 - .15, 0, 1)
    near_rim = np.array([np.min(np.linalg.norm(scarf.p.v[rim] - v, axis=1)) for v in q])
    # Only where skin shows: from there each hair runs up into the cloth. What grows below it nobody sees.
    grows = bare * (near_rim < .056) * (covered < .5) * (q[:, 1] > low_) * ~head.ear
    begins = np.clip(bare * (1 - bare) * 4, 0, 1) * (near_rim < .066) * (covered < .5) * (q[:, 1] > low_ - .010) * ~head.ear
    ragged = lambda n: np.clip(R.gamma(9, 1 / 9, n), .5, 1.6)


    RIM_ = even_ring(scarf.p.v[rim], 240, 2)


    def back_way(at, nn, wild=.25):
        """Along the skin, back and under the cloth, where the comb went. There every hair ends unseen. Also says how far that is."""
        side = np.clip((np.abs(at[:, 0]) - .030) / .025, 0, 1)
        # Straight up from the forehead. Beside it, to where the cloth lies over the ear. At the nape, up again.
        side = side * np.clip((at[:, 2] - ear_z + .030) / .03, .25, 1)
        goal = np.array([RIM_[np.argmin(np.linalg.norm(RIM_ - v, axis=1) - .62 * k * (v[2] - RIM_[:, 2]))] for v, k in zip(at, side)])
        way = goal - at; far = np.linalg.norm(way, axis=1)
        way /= np.maximum(far, 1e-4)[:, None]
        way -= nn * (way * nn).sum(1, keepdims=True); way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-6)
        lean = np.stack([noise3(at, 48, 2, 2), noise3(at, 48, 2, 3), noise3(at, 48, 2, 4)], 1)
        return way + lean * wild, np.clip(far + .016, .026, .085)


    def coat(where, count, wide, long_, steps, up, bend, box, cells, tint, **more):
        if where.max() <= 0:
            return None
        at, nn, tri, k = scatter(head.p, where + 1e-9, count, R)
        ok = (where[tri] * k).sum(1) > .10; at, nn = at[ok], nn[ok]
        nn = nn / np.linalg.norm(nn, axis=1, keepdims=True)
        way, far = back_way(at, nn, more.pop('wild', .25))
        piece, who = strands(at, nn, way + nn * up, (far if long_ is None else long_) * (ragged(len(at)) if long_ else R.uniform(.95, 1.2, len(at))), R, wide, steps, bend=bend, tint=tint, box=box, cells=cells, **more)
        piece.soft = rounded(piece, who, at, nn, SKULL, .4)
        return piece


    dark = tuple(tuple(c * .62 for c in t) for t in HAIR)
    coats = [
        coat(grows, 820, (.011, .017), None, 4, .03, .0, STRANDS, 6, dark, curl=.05, root=.9, wild=.12, thin=.2),
        coat(grows, 1250, (.007, .011), None, 5, .08, .0, STRANDS, 6, HAIR, curl=.08, root=.85, wild=.16, thin=.25),
        coat(grows, 360, (.0020, .0034), None, 5, .13, .03, SINGLE, 10, HAIR, curl=.25, root=.9, wild=.30),
        # Where it begins it is thin: fine single hairs, so that there is no edge.
        coat(begins, 760, (.0016, .0028), .026, 3, .05, .0, SINGLE, 10, HAIR, curl=.12, root=1.0, wild=.22, dip=.0004),
    ]
    # A few hairs are never caught by any cloth: they fall over temple and forehead.
    loose = []
    for sx in (-1, 1):
        for _ in range(26 if NAME == 'elsa' else 14):
            x0 = sx * R.uniform(.022, .064)
            for y0 in np.linspace(eye_y + F_ + .03, eye_y, 40):
                hit = face_tree.ray_cast(Vector((x0 * 1.02, y0, .5)), Vector((0, 0, -1)))
                if hit[0] is not None and scarf_tree.ray_cast(Vector((x0 * 1.02, y0, .5)), Vector((0, 0, -1)))[0] is None:
                    loose.append((V(hit[0]) + V([0, .004, 0]), V(hit[1]), V([sx * R.uniform(.35, .9), -1.0, .10 + R.uniform(0, .3)])))
                    break
    if loose:
        at, nn, way = (V([q_[k] for q_ in loose]) for k in range(3))
        wisps, who_w = strands(at, nn, way, R.uniform(.045, .115 if NAME == 'elsa' else .070, len(at)), R, (.0018, .0034), 7, bend=.55, tint=HAIR, box=SINGLE, cells=10, curl=.50, loose=.05, root=.9)
        wisps.soft = rounded(wisps, who_w, at, nn, SKULL, .4)
        coats.append(wisps)
    if NAME == 'elsa':                                       # the plait, coiled at the nape below the knot
        c0 = V([0, eye_y - .062, back_z + .010]); turns = []
        for strand in range(3):
            def at_(t, strand=strand):
                a = t * math.tau * 1.72; r = .030 - .013 * t
                w = t * 46 + strand * math.tau / 3
                return c0 + V([math.sin(a) * (r + .0052 * math.cos(w)), math.cos(a) * (r + .0052 * math.cos(w)) * .86, -.012 - .012 * t - .0048 * math.sin(w)])
            p = tube([at_(t) for t in np.linspace(0, 1, 96)], .0074, 6, .02, 96)
            p.c = np.ones((len(p.v), 3)) * (V(HAIR[0]) * .55 + V(HAIR[1]) * .45) * (.80 + .35 * R.random((len(p.v), 1)))
            ring_n = 6; k = np.arange(len(p.v)) % ring_n
            p.c *= (.78 + .34 * np.cos(k / ring_n * math.tau * 2)[:, None] ** 2)
            along_ = np.arange(len(p.uv)) * 0
            p.uv = np.stack([(p.uv[:, 0] % 1) * .06 + .03, .60 + (p.uv[:, 1] % .3)], 1)
            n = p.normals(); p.soft = n
            turns.append(p)
        coil = join(turns); coil.soft = np.vstack([p.soft for p in turns])
    coats = [c for c in coats if c is not None]
else:
    # Combed back from the face, wound into a knot at the back of the head, and held by two long pins. Not one hair is where it should not be.
    back_z = float(q[np.abs(q[:, 1] - eye_y) < .02][:, 2].min())
    out_ = V([0, .30, -1.0]); out_ /= np.linalg.norm(out_)
    BUN = V(face_tree.ray_cast(Vector(SKULL + out_ * .4), Vector(-out_), .38)[0]) + out_ * .004
    # In front of the ear it ends where the ear begins, and the ear stays free.
    scalp = np.where(head.ear, 0, scalp) * (1 - np.clip((eye_y + .010 - q[:, 1]) / .012, 0, 1) * (q[:, 2] > ear_z - .006))
    bare = np.clip(scalp * 1.6 - .22, 0, 1) * (q[:, 1] > eye_y - .060)
    ragged = lambda n: np.clip(R.gamma(30, 1 / 30, n), .7, 1.3)
    cap = head_of_hair(head, scalp, .62, .0040 + .0030 * np.clip((q[:, 1] - eye_y - .04) / .05, 0, 1), BUN, SKULL, (V(HAIR[0]) * .75, V(HAIR[0]) * 1.25), R, smooth=9)
    cap.shapes = {}
    hull = Skin(human).copy().only((body.group('head') > .5) & (v_[:, 1] > eye_y - .15) & ~EAR); hull.p.v = calm(hull.p.v, hull.p.f, 10, .5)
    hull_tree, _ = tree_of(cap.p, hull.p)

    def coat(where, count, wide, steps, lift, tint, much=(.80, 1.0), box=STRANDS, cells=6, **more):
        at, nn, tri, k = scatter(head.p, where + 1e-9, count, R)
        ok = (where[tri] * k).sum(1) > .10; at = at[ok]
        piece, who = flowing(at, BUN + R.normal(0, .014, (len(at), 3)), R.uniform(*much, len(at)), hull_tree, SKULL, R, wide, steps, lift, tint=tint, box=box, cells=cells, **more)
        piece.soft = rounded(piece, who, at, nn[ok], SKULL, .75)
        return piece
    begins = np.clip(scalp * (1 - scalp) * 4, 0, 1) * (scalp > .10) * (q[:, 1] > eye_y - .062)
    coats = [
        coat(bare, 620, (.010, .016), 6, (.0004, .0020), tuple(tuple(c * .8 for c in t) for t in HAIR), wander=.05, root=.95),
        coat(bare, 900, (.006, .011), 7, (.0014, .0036), HAIR, wander=.07, root=.9),
        coat(bare, 300, (.0020, .0034), 7, (.0026, .0052), HAIR, box=SINGLE, cells=10, wander=.10, root=.95),
        coat(begins, 2200, (.0016, .0030), 4, (.0002, .0014), HAIR, much=(.10, .30), box=SINGLE, cells=10, wander=.05, root=1.0),
    ]
    # Well: two. One on each side in front of the ear, too short to be caught.
    loose = []
    for sx in (-1, 1):
        for _ in range(9):
            x0 = sx * R.uniform(.066, .074)
            hit = face_tree.ray_cast(Vector((sx * .3, eye_y + R.uniform(.014, .028), ear_z + R.uniform(.016, .028))), Vector((-sx, 0, 0)))
            loose.append((V(hit[0]), V(hit[1]), V([sx * R.uniform(.10, .30), -1.0, R.uniform(-.05, .20)])))
    at, nn, way = (V([q_[k] for q_ in loose]) for k in range(3))
    wisps, who_w = strands(at, nn, way, R.uniform(.030, .062, len(at)), R, (.0018, .0032), 6, bend=.35, tint=HAIR, box=SINGLE, cells=10, curl=.40, loose=.04, root=.95)
    wisps.soft = rounded(wisps, who_w, at, nn, SKULL, .4); coats.append(wisps)
    # The knot: a plait of three, laid round twice.
    turns = []
    x1 = V([1.0, 0, 0]); y1 = np.cross(out_, x1)
    for strand in range(3):
        def at_(t, strand=strand):
            a = t * math.tau * 2.15 + .6; r = .036 - .022 * t; w = t * 58 + strand * math.tau / 3
            r = r + .0058 * math.cos(w)
            return BUN + x1 * math.sin(a) * r + y1 * math.cos(a) * r + out_ * (.010 + .018 * t + .0054 * math.sin(w))
        p = tube([at_(t) for t in np.linspace(0, 1, 120)], .0086, 7, .02, 120)
        p.c = np.ones((len(p.v), 3)) * (V(HAIR[0]) * .55 + V(HAIR[1]) * .45) * (.80 + .35 * R.random((len(p.v), 1)))
        p.c *= (.78 + .34 * np.cos((np.arange(len(p.v)) % 7) / 7 * math.tau * 2)[:, None] ** 2)
        p.uv = np.stack([(p.uv[:, 0] % 1) * .06 + .03, .60 + (p.uv[:, 1] % .3)], 1); p.soft = p.normals(); turns.append(p)
    core = lathe([(.001, .030), (.018, .026), (.030, .014), (.034, .000), (.030, -.012)], 20, .1)
    core.v = core.v @ np.stack([x1, out_, y1], 0) + BUN; core.uv = np.clip(core.uv % 1, 0, 1) * .05 + V([.03, .62]); core.c = np.ones((len(core.v), 3)) * V(HAIR[0]) * .8; core.soft = core.normals(); turns.append(core)
    knot_ = join(turns); knot_.soft = np.vstack([p.soft for p in turns])
    coil = join([cap.p, knot_]); coil.soft = np.vstack([cap.p.soft, knot_.soft])
    # Two pins of bone, with round heads.
    pins_ = []
    for a, dy in ((.62, .004), (-.52, -.006)):
        w = x1 * math.cos(a) + y1 * math.sin(a); o = BUN + out_ * .026 + y1 * dy
        pins_.append(tube([o - w * .058, o, o + w * .062], lambda t: .0014 + .0010 * t, 6, .1, 8)); ball_ = lathe([(.0002, -.0048), (.0040, -.0032), (.0050, 0), (.0040, .0032), (.0002, .0048)], 10, .1); pins_.append(ball_.move(tuple(o + w * .064)))
    hairpins = rigid(join(pins_).tint(V([.92, .84, .66])), 'head')


def as_hair(list_):
    p = join(list_); p.soft = np.vstack([c.soft for c in list_])
    # Nothing comes through the cloth: where that covers the head, a hair lies below it.
    for i, v in enumerate(p.v if not PINNED else ()):
        d = v - SKULL; r = np.linalg.norm(d); hit = hull_tree.ray_cast(Vector(SKULL + d / r * .4), Vector(-d / r), .38)          # no farther, or it finds the other side of the head
        if hit[0] is not None and (.4 - hit[3]) - .0045 < r:
            p.v[i] = SKULL + d / r * ((.4 - hit[3]) - .0045)
        elif hit[0] is None:
            at, n, _, _ = face_tree.find_nearest(Vector(v)); far = (v - V(at)).dot(V(n))
            if far > .0050 and not getattr(p, 'free', False):
                p.v[i] = v - V(n) * (far - .0050) * .85
    # And none of it lies over an ear.
    near = np.array([head.ear[np.argmin(((q - v) ** 2).sum(1))] for v in p.v[::2]])
    off = np.array([all(near[k // 2] for k in f) for f in p.f]); soft_ = p.soft
    used = sorted({i for f, o in zip(p.f, off) if not o for i in f}); p.keep(list(~off)); p.soft = soft_[used]
    s = rigid(p, 'head'); s.shapes = ride(p.v) if len(p.v) < 60000 else {}
    return s


# The brows.
high = WHO['brow']
arch = lambda t: V([.0120 + .039 * t, eye_y + {'elsa': .0165, 'marta': .0170, 'rowan': .0158}[NAME] + (.0050 if NAME == 'marta' else .0060) * math.sin(min(1, t * 1.25) * math.pi * .62) - .0060 * max(0, t - .55) / .45])
at, nn, way = [], [], []
for side in (-1, 1):
    for _ in range(120):
        t = R.random() ** .85; ax, ay = arch(t)
        hit = face_tree.ray_cast(Vector((side * ax, ay + R.normal(0, (.0013 if SLIM else .0017) * (1.15 - .6 * t)), .4)), Vector((0, 0, -1)))
        at.append(V(hit[0])); nn.append(V(hit[1])); way.append(V([side * (.55 + .75 * t), .50 - .95 * t, 0]) + V(hit[1]) * .16 + R.normal(0, .08, 3))
at, nn, way = V(at), V(nn), V(way)
brow, who_b = strands(at, nn, way, R.uniform(.0045, .0080, len(at)) * ragged(len(at)), R, (.0014, .0028), 2, bend=.05, tint=high, box=SINGLE, cells=10, dip=.0006, curl=.08)
brow.soft = rounded(brow, who_b, at, nn, V([0, eye_y, EYES['l'][2] - .06]), .2)
ALL['body/hair'] = (as_hair(coats + [brow]), 'womanhair')
dice, R = R, np.random.default_rng(77)
low_coats = [coat(bare, 330, (.015, .022), 4, (.0010, .0032), HAIR, wander=.05, root=.95)] if PINNED else [c for c in (
    coat(grows, 460, (.014, .020), None, 3, .04, .0, STRANDS, 6, HAIR, curl=.05, root=.9, wild=.12, thin=.2),
    coat(grows, 320, (.010, .015), None, 3, .10, .0, STRANDS, 6, HAIR, curl=.08, root=.88, wild=.16, thin=.25)) if c is not None]
R = dice
ALL['low/body/hair'] = (as_hair(low_coats + ([wisps] if loose else []) + [brow]), 'womanhair')
if SLIM:
    ALL['body/cap' if PINNED else 'body/coil'] = (solid(coil, 'head'), 'womanhair')
if PINNED:
    ALL['outfit/pins'] = (hairpins, 'clay')
say('hair', sum(len(c.f) for c in coats), 'quads')

# ---------------------------------------------------------------- where the skin is painted
def spot(p, at, r):
    return np.exp(-((p - V(at)) ** 2).sum(1) / r ** 2)


lip = np.clip(bend_ / bend_.max() * 1.6 - .5, 0, 1) * (np.abs(q[:, 1] - mouth_y) < .012) * (np.abs(q[:, 0]) < .026)
brow_on = np.clip(np.exp(-np.min([((np.abs(q[:, 0]) - arch(t)[0]) ** 2 + (q[:, 1] - arch(t)[1]) ** 2) / .0036 ** 2 for t in np.linspace(0, 1, 24)], axis=0)) * (q[:, 2] > EYES['l'][2] - .03), 0, 1)
cheeks = sum(spot(q, (s_ * .040, nose[1] + .010, nose[2] - .030), .022) for s_ in (-1, 1))
flush = {'elsa': .55, 'marta': 1.0, 'rowan': .42}[NAME] * cheeks + (.35 if SLIM else .75) * spot(q, nose, .015)
# Freckles lie where the sun comes from: over the nose, on the cheeks, a few on the forehead, some on throat and arms.
freckle = np.clip(cheeks * 1.1 + spot(q, nose + V([0, .012, -.008]), .024) * 1.1 + .35 * spot(q, (0, eye_y + .045, nose[2] - .02), .04) + .30 * np.clip((neck[1] + .02 - q[:, 1]) / .05, 0, 1), 0, 1) if NAME == 'elsa' else 0 * lip
av = mirror(arms.p.v)
to_hand = np.clip(((av - elbow) @ arm_way) / np.linalg.norm(wrist - elbow), 0, 1.6)
# Elsa's hands know the earth, Rowan's the vat: the tips of her fingers stay blue.
grime_a = np.clip((to_hand - .95) * 2.0, 0, 1) * (.75 if NAME == 'elsa' else .0) + (arms.group('(index|middle|ring|pinky|thumb)_0[23]_.') > .5) * (.8 if NAME == 'rowan' else .0)
MASKS = {'body/head': {'scalp': np.clip(scalp, 0, 1), 'brow': brow_on, 'lip': np.clip(lip, 0, 1), 'flush': np.clip(flush, 0, 1), 'freckle': freckle, 'grime': spot(q, (.043, nose[1] - .010, nose[2] - .034), .010) * (.8 if NAME == 'elsa' else 0)},
         'body/arms': {'scalp': 0 * to_hand, 'brow': 0 * to_hand, 'lip': 0 * to_hand, 'flush': np.clip((to_hand - .95) * (1.2 if SLIM else 2.2), 0, 1) * (.45 if SLIM else .8), 'freckle': np.clip(1 - to_hand, 0, 1) * .55 * (NAME == 'elsa') + .2 * (NAME == 'elsa'), 'grime': grime_a}}

# What lies under linen and wool is not there: when she folds her arms, it would come through.
in_linen, in_wool = tree_of(shift.p)[0], tree_of(bodice.p)[0]
hidden = np.array([v[1] < neck[1] + .01 and any(t.ray_cast(Vector(v - n * .004), Vector(n), .045)[0] is not None for t in (in_linen, in_wool)) for v, n in zip(q, n_head)])
i_, j_, n_ = links(head.p.f, len(q))
for _ in range(4):                                       # but a finger's breadth below the edge it is
    hidden &= np.bincount(i_, hidden[j_], len(q)) >= n_ - .5
used = np.array(sorted({i for f in head.p.f if not all(hidden[i] for i in f) for i in f}))
say('under the shift', int(hidden.sum()), 'points left out')
shapes_, ear_ = head.shapes, head.ear
head.only(~hidden, whole=False)
head.shapes = {k: d[used] for k, d in shapes_.items()}; head.ear = ear_[used]
MASKS['body/head'] = {k: (m[used] if np.ndim(m) else m) for k, m in MASKS['body/head'].items()}

# ---------------------------------------------------------------- shoes and stockings
shoes = Skin(got['shoes']); shoes.p.uv *= 2.0
stockings = coarse.copy().only((c_[:, 1] < .50) & (c_[:, 1] > .045) & (coarse.group('calf.*|foot.*|thigh.*') > .5))
stockings.p.v += stockings.p.normals() * .0025
stockings.p.uv = np.array([(math.atan2(stockings.p.v[i][2], abs(stockings.p.v[i][0]) - .1) * .3, stockings.p.v[i][1] * 3) for f in stockings.p.f for i in f])

# ---------------------------------------------------------------- what hangs from her belt
things, irons = [], []
if NAME == 'elsa':                                       # a pouch for seeds, and small shears on a cord
    a = -.98; r = float(np.interp(a % math.tau, np.arange(AROUND) / AROUND * math.tau, band_r, period=math.tau)) + .020
    o = axis + V([math.sin(a) * r, TOPY - .008, math.cos(a) * r]); face = rot(0, a, 0)
    bag = lathe([(.001, -.112), (.022, -.110), (.040, -.092), (.046, -.066), (.040, -.036), (.026, -.018), (.029, -.006), (.024, .002)], 18, .16)
    bag.v = bag.v * V([1, 1, .55]); bag.v = bag.v @ face.T + o + face @ V([0, 0, .012]); things.append(bag.rough(.0016, 40, 2, 3).tint(V([.80, .66, .50])))
    cord = tube([o + face @ V([.030 * math.cos(t), -.018 + .002 * math.sin(t * 3), .012 + .018 * math.sin(t)]) for t in np.linspace(0, math.tau, 16)[:-1]], .0022, 5, .05, 15, closed=True); things.append(cord.tint(V([1.5, 1.2, .8])))
    b0 = axis + V([math.sin(.80) * (r + .004), TOPY - .010, math.cos(.80) * (r + .004)]); f2 = rot(0, .80, 0)
    for sx in (-1, 1):
        irons.append(tube([b0 + f2 @ V([sx * .010, -.105, .012]), b0 + f2 @ V([sx * .012, -.140, .013]), b0 + f2 @ V([sx * .002, -.190, .014])], lambda t: .0042 - .0026 * t, 5, .1, 8))
        irons.append(tube([b0 + f2 @ (V([sx * (.011 + .009 * math.cos(t)), -.088 + .015 * math.sin(t), .012])) for t in np.linspace(0, math.tau, 12)[:-1]], .0021, 5, .1, 11, closed=True))
    things.append(tube([b0, b0 + f2 @ V([.004, -.04, .010]), b0 + f2 @ V([.0, -.075, .012])], .0019, 5, .05, 6).tint(V([1.5, 1.2, .8])))
elif NAME == 'rowan':                                    # a cushion for pins, and shears on a ribbon
    a = -1.02; r = float(np.interp(a % math.tau, np.arange(AROUND) / AROUND * math.tau, band_r, period=math.tau)) + .020
    o = axis + V([math.sin(a) * r, TOPY - .012, math.cos(a) * r]); face = rot(0, a, 0)
    cushion = lathe([(.001, -.026), (.014, -.024), (.023, -.014), (.025, 0), (.022, .012), (.012, .021), (.001, .023)], 18, .1); cushion.v = cushion.v @ face.T + o + face @ V([0, -.078, .020]); things.append(cushion.tint(V([.80, .20, .13]) * 1.4))
    things.append(tube([o, o + face @ V([.002, -.028, .012]), o + face @ V([0, -.056, .019])], .0021, 5, .05, 6).tint(V([.8, .6, .3])))
    for _ in range(11):
        w_ = R.normal(size=3); w_[2] = abs(w_[2]) + .4; w_[1] = w_[1] * .7 + .35; w_ /= np.linalg.norm(w_); c0 = o + face @ (V([0, -.078, .020]) + w_ * .021); c1 = c0 + face @ w_ * .013
        irons.append(tube([c0, c1], .0006, 4, .1, 2).tint(V([1.0, .82, .45]))); irons.append(lathe([(.0002, -.0018), (.0018, 0), (.0002, .0018)], 6, .1).move(tuple(c1)).tint(V([1.0, .80, .40])))
    b0 = axis + V([math.sin(.86) * (r + .004), TOPY - .010, math.cos(.86) * (r + .004)]); f2 = rot(0, .86, 0)
    for sx in (-1, 1):
        irons.append(tube([b0 + f2 @ V([sx * .009, -.165, .014]), b0 + f2 @ V([sx * .010, -.205, .015]), b0 + f2 @ V([sx * .002, -.275, .016])], lambda t: .0052 - .0034 * t, 5, .1, 8))
        irons.append(tube([b0 + f2 @ (V([sx * (.012 + .010 * math.cos(t)), -.146 + .017 * math.sin(t), .014])) for t in np.linspace(0, math.tau, 12)[:-1]], .0023, 5, .1, 11, closed=True))
    things.append(tube([b0, b0 + f2 @ V([.004, -.06, .011]), b0 + f2 @ V([.0, -.132, .014])], .0022, 5, .05, 8).tint(V([.9, .66, .3])))
else:                                                    # the keys of the house, and a cloth to wipe with
    a = 1.46; r = float(np.interp(a % math.tau, np.arange(AROUND) / AROUND * math.tau, band_r, period=math.tau)) + .030
    o = axis + V([math.sin(a) * r, TOPY - .020, math.cos(a) * r]); face = rot(0, a, 0)
    irons.append(tube([o + face @ V([.021 * math.cos(t), -.030 + .021 * math.sin(t), .006]) for t in np.linspace(0, math.tau, 18)[:-1]], .0021, 5, .1, 17, closed=True))
    for k, (lean_k, long_) in enumerate(((-.30, .085), (.02, .100), (.32, .078))):
        f3 = face @ rot(0, 0, lean_k); p0 = o + face @ V([.012 * (k - 1), -.050, .008 + .003 * k])
        irons.append(tube([p0, p0 + f3 @ V([0, -long_, 0])], .0030, 6, .1, 4)); irons.append(tube([p0 + f3 @ V([.008 * math.cos(t), -.004 + .009 * math.sin(t), 0]) for t in np.linspace(0, math.tau, 10)[:-1]], .0020, 5, .1, 9, closed=True))
        irons.append(block((.014, .016, .003), .001, .02, .2).move((0, 0, 0)).move(tuple(p0 + f3 @ V([.008, -long_ + .010, 0])), (0, a, lean_k)))
    a = -1.12; r = float(np.interp(a % math.tau, np.arange(AROUND) / AROUND * math.tau, band_r, period=math.tau)) + .022
    o = axis + V([math.sin(a) * r, TOPY + .024, math.cos(a) * r]); face = rot(0, a, 0)
    cloth_ = sheet(10, 14, lambda s, t: o + face @ V([(s - .5) * (.060 + .075 * t) + .006 * math.sin(t * 7), -.012 - t * .30 - .02 * s * t, .010 + .012 * math.sin(s * 8 + t * 2) * (.3 + t) + .020 * math.sin(min(1, t * 2) * 1.57)]), lambda s, t: (s * .6, t * 1.2))
    ring_ = list(range(11)) + [11 * j + 10 for j in range(1, 15)] + [14 * 11 + i for i in range(9, -1, -1)] + [11 * j for j in range(13, 0, -1)]
    towel = sewn_up(cloth_of(cloth_ if cloth_.normals()[80].dot(face @ V([0, 0, 1])) > 0 else cloth_.flip(), .0025, ring_))
hung = follow(join(irons), bodice, 60); hung.w[:] = hung.w.mean(0)

# ---------------------------------------------------------------- Rowan alone: sleeves that are pinned on, the tape round her neck, and her spectacles
if NAME == 'rowan':
    c_n = np.linalg.norm(wrist - elbow)
    FROM_, TO_ = CUFF - .030, .965 * c_n                 # from a hand above the elbow, where the shift puffs out, to the wrist
    sleeves = coarse.copy().only((down_c > FROM_ - .05) & (down_c < TO_ + .06) & (np.abs(c_[:, 0]) > shoulder[0] + .03) & (coarse.group('thigh.*|calf.*|foot.*|ball.*') < .3))
    parts = []
    for sx in (-1, 1):
        e_, w_ = elbow * [sx, 1, 1], arm_way * [sx, 1, 1]
        k = sleeves.copy().only(sleeves.p.v[:, 0] * sx > 0); cut(k, e_ + w_ * FROM_, -w_); cut(k, e_ + w_ * TO_, w_); parts.append(k)
    t = together(*parts); sleeves = Skin.__new__(Skin); sleeves.p, sleeves.w = t.p, t.w
    finer(sewn(sleeves, .0006))
    sleeves.p.v = calm(sleeves.p.v, sleeves.p.f, 5, .5, edge=[i for r_ in loops(sleeves.p) for i in r_])
    along = (mirror(sleeves.p.v) - elbow) @ arm_way
    crease = noise3(sleeves.p.v * V([1.5, 1.5, 1.5]), 24, 2, 7) * np.exp(-(along / .045) ** 2) * .0042 + noise3(sleeves.p.v, 30, 2, 9) * .0012
    wide_ = .0072 + .0040 * np.clip(-along / .10, 0, 1) - .0018 * np.clip((along - .10) / .10, 0, 1)
    sleeves.p.v = sleeves.p.v + sleeves.p.normals() * (wide_ + crease)[:, None]
    off_ = mirror(sleeves.p.v) - shoulder; turn_a = np.arctan2(off_ @ sleeve_x, off_ @ sleeve_z); far_down = off_ @ arm_line
    sleeves.p.uv = np.array([((turn_a[i] + (math.tau if max(turn_a[k] for k in f) - turn_a[i] > math.pi else 0)) * .10, far_down[i] * 2.2) for f in sleeves.p.f for i in f])
    sleeve_tree, _ = tree_of(sleeves.p)
    edges_ = [hem(sleeves.p.v[r_], .0030) for r_ in loops(sleeves.p)]
    # The shift ends inside it: its last fingers are drawn in under the wool, so that the linen puffs out above.
    up_way = (elbow - shoulder) / np.linalg.norm(elbow - shoulder)
    m_ = mirror(shift.p.v) - elbow; d_ = m_ @ up_way; line_ = np.outer(d_, up_way); off_ = m_ - line_; r_ = np.linalg.norm(off_, axis=1)
    top_ = float(((mirror(sleeves.p.v) - elbow) @ up_way).min())
    for i in np.nonzero((np.abs(shift.p.v[:, 0]) > shoulder[0] + .03) & (d_ > top_ - .060))[0]:
        w_ = off_[i] / max(r_[i], 1e-6); at_y = max(d_[i], top_ + .012); s_x = np.sign(shift.p.v[i, 0]) * V([1, 0, 0]) + V([0, 1, 1])
        hit = sleeve_tree.ray_cast(Vector((elbow + up_way * at_y + w_ * .13) * s_x), Vector(-w_ * s_x), .13)
        most = (.13 - hit[3] if hit[0] is not None else .040) - .0065
        above = np.clip((top_ - d_[i]) / .060, 0, 1); most = most * (1 + 1.15 * above)
        shift.p.v[i] = (elbow + line_[i] + w_ * min(r_[i], most)) * s_x
    with_wool = (np.clip((d_ - top_ + .045) / .040, 0, 1) * (np.abs(shift.p.v[:, 0]) > shoulder[0] + .03))[:, None]
    shift.w = shift.w * (1 - with_wool) + follow(shift.p, sleeves, 5).w * with_wool
    # Pins: six hold the left sleeve to the shift, and five more wait on the forearm.
    brass, w_l = [], arm_way
    side_l = np.cross(w_l, V([0, 0, 1.0])); side_l /= np.linalg.norm(side_l); side_l = side_l * np.sign(side_l[1]); fore = np.cross(side_l, w_l); fore = fore * np.sign(fore[2])
    where_ = [(FROM_ + .010, a, .30) for a in (-.9, -.35, .2, .75, 1.3)] + [(.30 * c_n + .013 * k_, .25 + .05 * k_, 1.25) for k_ in range(6)]
    for d_, a, lean_p in where_:
        w_ = side_l * math.cos(a) + fore * math.sin(a); hit = sleeve_tree.ray_cast(Vector(elbow + w_l * d_ + w_ * .12), Vector(-w_), .12)
        if hit[0] is None:
            continue
        p0 = V(hit[0]) + w_ * .0022; t_ = np.cross(w_, w_l); dir_ = w_l * math.cos(lean_p) + t_ * math.sin(lean_p)
        brass += [tube([p0 - dir_ * .012, p0 + w_ * .0014, p0 + dir_ * .013], .0008, 4, .1, 4), lathe([(.0002, -.0024), (.0018, -.0016), (.0024, 0), (.0018, .0016), (.0002, .0024)], 7, .1).move(tuple(p0 + dir_ * .014 + w_ * .0008))]
    brass = follow(join(brass).tint(V([1.0, .78, .38]) * 1.2), sleeves, 5)
    # The tape: linen, a mark for every thumb's breadth. It lies on her shoulders whether she measures or not.
    over_all, _ = tree_of(shift.p, bodice.p, head.p, *trims)
    path, outs = [], []

    def lay(start, way, off=.0032):
        way = V(way, float); way /= np.linalg.norm(way); hit = over_all.ray_cast(Vector(V(start) - way * .30), Vector(way), .34)
        if hit[0] is not None:
            path.append(V(hit[0]) - way * off); outs.append(-way)
    ys_l = np.linspace(WAIST + .070, neck[1] - .075, 13); ys_r = np.linspace(neck[1] - .075, WAIST + .155, 10); side_x = lambda y: .070 - .012 * np.clip((y - WAIST) / .3, 0, 1)
    for y in ys_l:
        lay((side_x(y), y, .05), (0, 0, -1), .0042)
    mid_ = V([0, neck[1] - .058, neck[2] - .004])
    for t in np.linspace(.16, 1, 9):                     # up over the shoulder, and round behind the neck
        a = t * math.pi / 2; way = V([-.28 * math.sin(a), -math.sin(a) * .95 - .05, -math.cos(a)]); lay(mid_ + V([.060 - .006 * t, 0, 0]), way)
    for a in np.linspace(.25, 1, 5):
        lay(mid_ + V([.056 * (1 - a), .034 * a, 0]), (-.35 * (1 - a), -.62 + .30 * a, .75 * a + .10))
    n_half = len(path)
    right, right_o = [p * V([-1, 1, 1]) for p in path[len(ys_l):n_half - 1]][::-1], [o * V([-1, 1, 1]) for o in outs[len(ys_l):n_half - 1]][::-1]
    path += right; outs += right_o
    for y in ys_r:
        lay((-side_x(y), y, .05), (0, 0, -1), .0042)
    # Below the breast it hangs straight down, and does not follow her in to the waist.
    for order in (range(len(ys_l) - 2, -1, -1), range(len(path) - len(ys_r) + 1, len(path))):
        for i in order:
            j = i + 1 if i < len(ys_l) else i - 1; path[i] = V([path[i][0], path[i][1], max(path[i][2], path[j][2] - .10 * abs(path[j][1] - path[i][1]))])
    path, outs = V(path), V(outs)
    for _ in range(3):
        path[1:-1] = (path[:-2] + path[1:-1] * 2 + path[2:]) / 4; outs[1:-1] = (outs[:-2] + outs[1:-1] * 2 + outs[2:]) / 4
    # Many short steps, each brought out to the cloth again: it must lie on top everywhere.
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); steps_ = np.linspace(0, run[-1], 130)
    path, outs = (np.stack([np.interp(steps_, run, a[:, j]) for j in range(3)], 1) for a in (path, outs))
    outs /= np.linalg.norm(outs, axis=1, keepdims=True)
    for p, o_ in zip(path, outs):
        hit = over_all.ray_cast(Vector(p + o_ * .06), Vector(-o_), .075)
        if hit[0] is not None:
            p += o_ * max(0, .0046 - (.06 - hit[3]))
    for _ in range(4):
        path[1:-1] = (path[:-2] + path[1:-1] * 2 + path[2:]) / 4
    tape = ribbon(path, outs, .017, .0012, 190, 5.0)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); marks = []
    for k_, d_ in enumerate(np.arange(.012, run[-1] - .006, .0255)):
        c0 = V([np.interp(d_, run, path[:, j]) for j in range(3)]); o_ = V([np.interp(d_, run, outs[:, j]) for j in range(3)]); t_ = V([np.interp(d_ + .004, run, path[:, j]) for j in range(3)]) - c0
        x_t = np.cross(t_, o_); x_t /= np.linalg.norm(x_t); o_ /= np.linalg.norm(o_); half = .0070 if k_ % 4 == 0 else .0040
        marks.append(tube([c0 + o_ * .0017 - x_t * .0070, c0 + o_ * .0019 + x_t * (half * 2 - .0070)], .0008, 3, .1, 2, cap=False).tint(V([.16, .10, .07])))
    chest = [M.bones.index('spine_03')]
    tape = follow(join([sewn_up(tape).tint(V([1.0, .87, .52])), *marks]), together(shift, bodice), 40)
    # The spectacles: two rounds of glass in horn, riveted over the nose. And a ribbon, blue at last, that ties them on.
    HORN = V([.30, .150, .060]); GLASS_R = .0185
    front_z = max(float(EYES['l'][2]) + .0215, 0); middle = {s: V([x * (abs(EYES[s][0]) + .0015), eye_y - .0030, front_z - .002]) for s, x in (('l', 1), ('r', -1))}
    frame, lenses, tie = [], [], []
    rivet = V([0, eye_y + .0135, front_z + .0065])
    for s, x in (('l', 1), ('r', -1)):
        ring_p = [middle[s] + V([math.cos(t) * GLASS_R, math.sin(t) * GLASS_R, -.0035 * x * math.cos(t) * 1.0]) for t in np.linspace(0, math.tau, 26)[:-1]]
        frame.append(tube(ring_p, .0017, 7, .1, 40, closed=True)); inner = middle[s] + V([-x * GLASS_R * .80, GLASS_R * .62, .0028])
        frame.append(tube([inner, (inner + rivet) / 2 + V([-x * .0015, .0022, .0015]), rivet], lambda t: .0024 - .0002 * t, 6, .1, 8))
        lens = lathe([(.0001, .0016), (.008, .0013), (GLASS_R * .97, 0)], 24, .1); lens.v = np.stack([lens.v[:, 0], lens.v[:, 2], lens.v[:, 1]], 1) + middle[s]; lens.v[:, 2] -= .0035 * x * (lens.v[:, 0] - middle[s][0]) / GLASS_R
        lenses.append(lens if lens.normals()[0][2] > 0 else lens.flip())
        # The ribbon: from the outer rim, over the ear, to below the knot.
        head_tree, _ = tree_of(coil, head.p)
        line, outw = [middle[s] + V([x * GLASS_R, .0010, -.0035])], [V([x * .8, 0, .6])]
        for t in np.linspace(.18, 1, 13):
            a = math.pi / 2 - t * math.pi; d = V([x * math.cos(a), 0, math.sin(a)]); y = eye_y + .002 + .016 * math.sin(min(1, t * 1.6) * math.pi / 2) - .012 * max(0, t - .5) * 2
            hit = head_tree.ray_cast(Vector(V([0, y, SKULL[2]]) + d * .3), Vector(-d), .28)
            if hit[0] is not None:
                line.append(V(hit[0]) + d * .0072); outw.append(d)
        line, outw = V(line), V(outw)
        for _ in range(2):
            line[1:-1] = (line[:-2] + line[1:-1] * 2 + line[2:]) / 4
        tie += ribbon(line, outw, .0085, .0010, 40, 3.0)
        o = line[-1]
        for bend_r, long_r in ((.030, .085), (.012, .062)):
            tie += ribbon([o, o + V([x * bend_r * .4, -.012, -.010]), o + V([x * bend_r, -long_r * .6, -.012]), o + V([x * bend_r * 1.2, -long_r, -.006])], [V([0, .1, -1])] * 4, .0085, .0010, 10, 3.0)
    frame.append(lathe([(.0002, .0024), (.0024, .0018), (.0030, 0), (.0024, -.0018), (.0002, -.0024)], 10, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move(tuple(rivet)))
    ALL['outfit/spectacles'] = (rigid(join(frame).tint(HORN * 1.5), 'head'), 'clay')
    ALL['outfit/lenses'] = (rigid(join(lenses), 'head'), 'lens')
    ALL['outfit/ribbon'] = (rigid(sewn_up(tie).tint(V([.055, .145, .42]) * 1.6), 'head'), 'bleached')

# ---------------------------------------------------------------- shade, dye and dirt
say('shade')


def folds(p, much, times=6):
    """The light of the game is soft, so the valleys of a cloth carry some of their shade with them."""
    deep = ((calm(p.v, p.f, times, .6) - p.v) * p.normals()).sum(1)
    return 1 - np.clip(deep * much, -.35, .60)


shift = (lambda t: (lambda k: (setattr(k, 'p', t.p), setattr(k, 'w', t.w), k)[2])(Skin.__new__(Skin)))(together(shift, panel))
shift.p.tint(V(WHO['linen'])).tint(np.clip(.36 + .64 * hollow(shift.p, [bodice.p], .05) * folds(shift.p, 95), 0, 1.2))
wool = Skin.__new__(Skin); wool.p = join([bodice.p, *trims]); wool.w = np.vstack([bodice.w, *(follow(t, bodice, 5).w for t in trims)])
wool.p.tint(V(WHO['wool']) * 1.55).tint(np.clip((.45 + .55 * hollow(wool.p, [apron.p], .05)) * folds(wool.p, 70), 0, 1.25))
n_b = len(bodice.p.v); wool.p.c[n_b:] *= .82
skirt_all = Skin.__new__(Skin); skirt_all.p = join([skirt.p, hemline.p]); skirt_all.w = np.vstack([skirt.w, hemline.w])
height = skirt_all.p.v[:, 1]
dust = np.clip((HEM + .17 - height) / .17 + noise3(skirt_all.p.v, 7, 3, 2) * .5, 0, 1) * (height < HEM + .28)
skirt_all.p.tint(V(WHO['wool']) * 1.55).tint(np.clip((.42 + .58 * hollow(skirt_all.p, [apron.p], .10)) * folds(skirt_all.p, 30, 10), 0, 1.25))
mud = V([.40, .33, .25])
skirt_all.p.c = skirt_all.p.c * (1 - .42 * dust[:, None]) + mud * .42 * dust[:, None]
apron.p.tint(V(WHO['apron_tint'])).tint(np.clip((.50 + .50 * hollow(apron.p, [], .08)) * folds(apron.p, 42, 8), 0, 1.2))
front_, back2 = apron.p, None
if NAME == 'elsa':                                       # earth: where she wipes her hands, and where she kneels
    v = apron.p.v
    smear = sum(np.exp(-((v[:, 0] - x0) / rx) ** 2 - ((v[:, 1] - y0) / ry) ** 2) for x0, y0, rx, ry in ((.10, TOPY - .15, .050, .085), (-.115, TOPY - .17, .055, .09), (.09, .47, .085, .075), (-.08, .46, .08, .075)))
    earth = np.clip(smear * (.62 + 1.0 * noise3(v, 22, 4, 5)) + np.clip((LOW + .10 - v[:, 1]) / .10, 0, 1) * .5 * (.6 + noise3(v, 14, 3, 8)), 0, 1)
    apron.p.c = apron.p.c * (1 - .62 * earth[:, None]) + V([.27, .19, .12]) * .62 * earth[:, None]
elif NAME == 'rowan':                                    # chalk, and nothing else
    v = apron.p.v
    chalk = np.clip((spot(v, (.11, TOPY - .12, axis[2] + .16), .055) + spot(v, (-.10, TOPY - .16, axis[2] + .16), .045)) * (.5 + 1.3 * noise3(v, 30, 3, 5)), 0, 1)
    apron.p.c = apron.p.c * (1 - .30 * chalk[:, None]) + V([.82, .82, .80]) * .30 * chalk[:, None]
else:                                                    # a splash of wine, and flour
    v = apron.p.v
    wine = np.clip(np.exp(-((v[:, 0] - .09) / .030) ** 2 - ((v[:, 1] - TOPY + .24) / .045) ** 2) * (.7 + 1.2 * noise3(v, 34, 3, 5)) * 1.2, 0, 1)
    apron.p.c = apron.p.c * (1 - .34 * wine[:, None] * V([.5, 1.0, .9]))
sheet_ = apron.p.copy(); pieces_a = cloth_of(sheet_, .0026, rim_a)
apron_all = Skin.__new__(Skin); apron_all.p = join(pieces_a); w1 = apron.w; apron_all.w = np.vstack([w1, w1, np.vstack([w1, w1])])
band_all.p.tint(V(WHO['apron_tint'])).tint(.55 + .45 * hollow(band_all.p, [], .03))
if NAME == 'marta':
    towel.tint(V([.80, .74, .62])).tint(.5 + .5 * hollow(towel, [], .05))
    t_ = follow(towel, bodice, 40); t_.w[:] = t_.w.mean(0)
    band_all = together(band_all, t_)
if not PINNED:
    scarf_all.p.tint(V(WHO['scarf_tint'])).tint(np.clip((.55 + .45 * hollow(scarf_all.p, [], .025)) * (1 - np.clip(((calm(scarf_all.p.v, scarf_all.p.f, 5, .6) - scarf_all.p.v) * scarf_all.p.normals()).sum(1) * 120, -.3, .45)), 0, 1.2))
shoes.p.tint(V(WHO['shoe']) * 1.5).tint(.5 + .5 * hollow(shoes.p, [], .05)).tint(np.clip(.6 + .4 * shoes.p.v[:, 1] / .08, .55, 1))
stockings.p.tint(V([.40, .36, .31]))


def garment(name, s, material):
    k = Skin.__new__(Skin); k.p, k.w = s.p, s.w; ALL[name] = (k, material)


garment('outfit/shift', shift, 'bleached'); garment('outfit/bodice', wool, 'wool'); garment('outfit/skirt', skirt_all, 'wool')
garment('outfit/apron', apron_all, 'bleached'); garment('outfit/band', band_all, 'bleached')
if not PINNED:
    garment('outfit/scarf', scarf_all, 'bleached')
garment('outfit/lacing', lacing, 'sackcloth'); garment('outfit/shoes', shoes, 'leather'); garment('outfit/stockings', stockings, 'wool'); garment('outfit/iron', hung, 'iron')
if NAME == 'rowan':
    n_s = len(sleeves.p.v); w_s = np.vstack([sleeves.w, *(follow(e, sleeves, 4).w for e in edges_)]); sleeves.p = join([sleeves.p, *edges_]); sleeves.w = w_s
    sleeves.p.tint(V(WHO['sleeves']) * 1.55).tint(np.clip(folds(sleeves.p, 80), .5, 1.2))
    garment('outfit/sleeves', sleeves, 'wool'); garment('outfit/tape', tape, 'bleached'); garment('outfit/brass', brass, 'iron')
if things:
    t_ = follow(join(things), bodice, 60); t_.w[:] = t_.w.mean(0); garment('outfit/pouch', t_, 'leather')

# ---------------------------------------------------------------- one skin picture, only what can be seen
pack([(head.p, 1.0), (arms.p, .55)], 2048)

# ---------------------------------------------------------------- back into Blender
for o in list(bpy.data.objects):
    if o is not rig:
        bpy.data.objects.remove(o)
made = {}
for name, (s, material) in ALL.items():
    p = s.p
    if material in ('skin', 'eye', 'womanhair') and not hasattr(p, 'new_uv') and (p.uv.min() < -.001 or p.uv.max() > 1.001):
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
    cut_ = np.sort(w, axis=1)[:, -4][:, None]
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
            k = o.shape_key_add(name=key, from_mix=False); k.value = 0
            v = p.v + d
            k.data.foreach_set('co', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).ravel())
    mesh.shade_smooth()
    if hasattr(p, 'soft'):
        mesh.normals_split_custom_set_from_vertices(np.stack([p.soft[:, 0], -p.soft[:, 2], p.soft[:, 1]], 1).tolist())
    o.parent = rig
    o.modifiers.new('rig', 'ARMATURE').object = rig
    mesh.materials.append(bpy.data.materials.get(material + '!') or bpy.data.materials.new(material + '!'))
    made[name] = o
n_tri = {n: sum(len(f.vertices) - 2 for f in o.data.polygons) for n, o in made.items()}
say(sum(v for k, v in n_tri.items() if not k.startswith('low/')), n_tri)
for n, masks in MASKS.items():
    for k, value in masks.items():
        made[n].data.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', value)
# What the game needs to know of her: her pace, her eyes, and how the skirt hangs and what is under it.
json.dump({'speed': move.speeds, 'eyes': {k: [round(float(c), 4) for c in v] for k, v in EYES.items()}, 'tall': round(TALL, 3),
           'skirt': {'columns': COLUMNS, 'rows': ROWS, 'thigh': WHO['thigh'], 'calf': WHO['calf'], 'joints': joints.round(4).tolist()}}, open(f'{OUT}/{NAME}.json', 'w'))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{NAME}.blend')
if QUICK:
    sys.exit()

# ---------------------------------------------------------------- pictures to paint from: the old skin, masks, and shade
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
SKIN_PICTURE = one(WHO['skin'])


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
            for i, k in enumerate({'masks': ('scalp', 'brow', 'lip'), 'marks': ('flush', 'freckle', 'grime')}[what]):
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


for n, o in made.items():
    if n not in ('body/head', 'body/arms', 'outfit/shift', 'outfit/scarf', 'body/cap'):
        o.hide_render = True
if not PAINTED:
    bake('skin', 4); bake('masks', 4); bake('marks', 4); bake('ao', 48)
for n, o in made.items():
    o.hide_render = False
for n in ('body/head', 'body/arms'):
    made[n].data.materials.clear(); made[n].data.materials.append(bpy.data.materials.get('skin!') or bpy.data.materials.new('skin!'))
    made[n].data.uv_layers.remove(made[n].data.uv_layers['Old'])
for n, masks in MASKS.items():
    for k in masks:
        made[n].data.attributes.remove(made[n].data.attributes[k])
say('painted')
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{NAME}.blend')
bpy.ops.export_scene.gltf(filepath=f'{OUT}/{NAME}.raw.glb', export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_attributes=False, export_skins=True, export_morph=True, export_morph_normal=False, export_def_bones=False)
say('exported', os.path.getsize(f'{OUT}/{NAME}.raw.glb') // 1000, 'kB')
