"""
What Rowan sells, and what comes with a new rank: hats, robes, aprons, gloves and a cloak for rain, all cut to the alchemist's own body.
usage, inside Blender: garments.py -- <folder of character.py, built with DUMP=<it>/person.pkl> <out folder> [<name> ...]
QUICK=1 only saves the scene, to look at it with garments_look.py. AGAIN=1 lets the cloth fall anew.

Every garment is a file of its own, <out>/<name>.raw.glb, on the same skeleton. Cloth is grey or white here: which dye it has stands in COLOURS, and
ends up in wear.json together with two things that the game needs to put one garment over another without cloth going through cloth:
 - for every robe how far it stands from the middle of the body, by angle and height (`reach`). Aprons are cut over the first robe. The game
   lets them follow the robe that is really worn, see src/world/character/fit.ts;
 - for every apron how far round it goes at which height (`covers`). There the robe steps back a little.
"""
import json, math, os, pickle, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Vector
from drape import Pose, calm, cut, even_ring, even_weights, fall, finer, fit, hem, linen, links, loops, off_skin, sewn, together
from kit import Piece, V, block, join, lathe, mnoise, noise3, rot, sheet, tube
import people
from people import M, Skin, begin, blurred, cloth_of, follow, hollow, into_blender, outside, rigid, sewn_up, thread, tree_of

FROM, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
QUICK, AGAIN = 'QUICK' in os.environ, 'AGAIN' in os.environ
os.makedirs(OUT, exist_ok=True)
say = lambda *a: print('WEAR', *a, flush=True)
bpy.ops.wm.open_mainfile(filepath=f'{FROM}/person.blend')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
D = pickle.load(open(f'{FROM}/person.pkl', 'rb'))
begin(rig)
assert M.bones == D['bones'], 'another skeleton'
R = np.random.default_rng(15)

# ---------------------------------------------------------------- dyes. What one could really buy around 1450, as light, not as numbers of a screen
WOAD, MADDER, WELD, WALNUT, GREEN, DEEP = (.040, .105, .255), (.360, .040, .026), (.600, .385, .050), (.135, .070, .036), (.060, .135, .070), (.030, .085, .060)
CREAM, WHITE, LAMB, HIDE, DARK, BRASS, KID = (.62, .53, .38), (.78, .74, .66), (.66, .57, .43), (.20, .105, .055), (.070, .042, .028), (.62, .40, .14), (.52, .38, .24)
MEAN = {'feather': (1, 1, 1), 'wool': (.317, .317, .316), 'linen': (.497, .417, .290), 'leather': (.164, .078, .038), 'sackcloth': (.330, .223, .115), 'iron': (.124, .101, .086), 'clay': (.40, .36, .30)}
#             picture, colour. A picture has a colour of its own, which is taken out again.
MATERIAL = {}


def dyed(name, picture, colour):
    """A material with its own name. The game multiplies the picture with `color`."""
    MATERIAL[name] = {'picture': picture, 'color': [round(float(c / m), 3) for c, m in zip(colour, MEAN[picture])]}
    return name


def skin_of(name):
    s = Skin.__new__(Skin); v, f, uv, c, w = D[name]
    s.p, s.w = Piece(v.copy(), f, uv.copy(), c.copy()), w.copy()
    return s


def loose(s):
    k = Skin.__new__(Skin); k.p, k.w = s.p, s.w
    return k


body, robe_a = skin_of('body'), skin_of('robe')
at = {b: V(h) for b, (h, _) in D['at'].items()}; tails = {b: V(t) for b, (_, t) in D['at'].items()}
bone_at = lambda b, end='head': (at if end == 'head' else tails)[b]
neck, shoulder, elbow, wrist = at['neck_01'], at['upperarm_l'], at['lowerarm_l'], at['hand_l']
FORE = float(np.linalg.norm(wrist - elbow)); arm_way = (wrist - elbow) / FORE
mirror = lambda v: v * np.stack([np.sign(v[:, 0]), np.ones(len(v)), np.ones(len(v))], 1)
FINGERS = '(hand|index|middle|ring|pinky|thumb).*'
WAIST, AXIS = 1.015, .03                                  # where the cord lies, and the middle of his body
c_ = body.p.v
down_c = np.where(np.abs(c_[:, 0]) > shoulder[0], (mirror(c_) - elbow) @ arm_way, -1)
standing = Pose(rig, 'idle')
body.at = c_
trunk = body.copy().only((c_[:, 1] > WAIST - .30) & (c_[:, 1] < neck[1] + .10) & (body.group(FINGERS) < .5))
legs = together(body.copy().only((c_[:, 1] < WAIST + .12) & (body.group(FINGERS + '|lowerarm.*|upperarm.*') < .2)), skin_of('outfit/boots'))
KEPT = f'{OUT}/cloth.pkl'
kept = pickle.load(open(KEPT, 'rb')) if os.path.exists(KEPT) and not AGAIN else {}


def dropped(name, make):
    """What takes most of the time is kept."""
    if name not in kept:
        s = make(); kept[name] = (s.p, s.w); pickle.dump(kept, open(KEPT, 'wb'))
    s = Skin.__new__(Skin); s.p, s.w = kept[name][0].copy(), kept[name][1].copy()
    return s


FILES, REACH, COVERS = {}, {}, {}


def put(file, part, s, material, shade=1.0):
    FILES.setdefault(file, {})[part] = (loose(s), material)


def folds(p, much, times=6):
    deep = ((calm(p.v, p.f, times, .6) - p.v) * p.normals()).sum(1)
    return 1 - np.clip(deep * much, -.35, .60)


def shaded(p, others=(), much=60, far=.06):
    return p.tint(np.clip((.42 + .58 * hollow(p, list(others), far)) * folds(p, much), .05, 1.25)).tint(np.clip(1 + noise3(p.v, 5, 3, 3) * .13, .8, 1.15))


# ---------------------------------------------------------------- how cloth below the waist moves: like the first robe, so that everything moves together
def swinging(s, top=.90, tall=.30):
    v = s.p.v
    low = np.clip((top - v[:, 1]) / tall, 0, 1)
    left = np.clip(v[:, 0] / .34 + .5, 0, 1); left = left * left * (3 - 2 * left)
    shin = (.20 + .48 * np.clip((.05 - v[:, 2]) / .08, 0, 1)) * np.clip((.62 - v[:, 1]) / .3, 0, 1)
    swing = np.zeros_like(s.w)
    for side, k in (('l', left), ('r', 1 - left)):
        swing[:, M.bones.index(f'thigh_{side}')] = k * (.74 - shin); swing[:, M.bones.index(f'calf_{side}')] = k * shin
    swing[:, M.bones.index('pelvis')] = .26
    s.w = s.w / np.maximum(s.w.sum(1, keepdims=True), 1e-9) * (1 - low[:, None]) + swing * low[:, None]
    return s


# ---------------------------------------------------------------- the upper part of a robe, with its sleeves
def upper(name, front, back, cuff, ease, wide, long_, bend=1.6, cap=.05, roll=False):
    """front, back: how far below and above the neck it ends. cuff: how far down the forearm, 0 to 1. ease: how loose it is."""
    throat, nape = V([0, neck[1] - front, 0]), V([0, neck[1] + back, 0])
    zf, zb = float(c_[(np.abs(c_[:, 1] - throat[1]) < .02) & (np.abs(c_[:, 0]) < .1)][:, 2].max()), float(c_[(np.abs(c_[:, 1] - nape[1]) < .02) & (np.abs(c_[:, 0]) < .1)][:, 2].min())
    slant = V([0, zf - zb, 0]) + V([0, 0, nape[1] - throat[1]]); slant /= np.linalg.norm(slant)
    CUFF = cuff * FORE

    def make():
        s = body.copy().only((body.group(FINGERS) < .6) & (c_[:, 1] > WAIST - .12) & (body.group('head|thigh.*') < .3) & (down_c < CUFF + .06))
        cut(s, V([0, throat[1], zf]), slant)
        parts = []
        for sx in (-1, 1):
            e_, w_ = elbow * [sx, 1, 1], arm_way * [sx, 1, 1]
            arm = s.copy().only(s.p.v[:, 0] * sx > shoulder[0] + .02, whole=False)
            cut(arm, e_ + w_ * CUFF, w_); parts.append(arm)
        rest = s.copy().only(np.abs(s.p.v[:, 0]) <= shoulder[0] + .021)
        s = loose(together(rest, *parts)); sewn(s, .0006); cut(s, V([0, WAIST - .060, 0]), V([0, -1, 0]))
        s.p.uv = np.zeros((sum(len(f) for f in s.p.f), 2)); finer(s)
        return linen(s, trunk, standing, bone_at, WAIST, say, wide=wide, long=long_, bend=bend, cap=cap, roll=roll)
    s = dropped(name, make)
    # Heavy cloth does not lie in every hollow of a chest. There it is stretched from one side to the other.
    v = s.p.v; chest = np.clip((v[:, 2] - .03) / .04, 0, 1) * np.clip((v[:, 1] - 1.10) / .06, 0, 1) * np.clip((1.42 - v[:, 1]) / .05, 0, 1) * np.clip((.215 - np.abs(v[:, 0])) / .04, 0, 1)
    was = v[:, 2].copy(); s.p.v = calm(v, s.p.f, 60, .6, held=1 - chest); s.p.v[:, 2] = np.maximum(s.p.v[:, 2], was - .010)
    s.p.v = calm(s.p.v, s.p.f, 6, .5, held=1 - chest)
    # Thick cloth stands off the body a little farther than a shirt.
    s.p.v = s.p.v + s.p.normals() * ease
    return s


def no_arms(s):
    """The same without its sleeves, for whoever wants to know how far the body stands out."""
    return s.copy().only(s.group('upperarm.*|lowerarm.*|hand.*') < .35)


def cloth_uv(s, scale=2.2):
    """The weave runs round body and arms alike."""
    on_arm = s.group('upperarm.*|lowerarm.*|hand.*') > .5
    way = (wrist - shoulder) / np.linalg.norm(wrist - shoulder)
    x = np.cross(way, V([0, 0, 1])); x /= np.linalg.norm(x); z = np.cross(way, x)
    off = mirror(s.p.v) - shoulder; far = off @ way; a = np.arctan2(off @ x, off @ z); b = np.arctan2(s.p.v[:, 0], s.p.v[:, 2] - AXIS)
    uv = []
    for f in s.p.f:
        if all(on_arm[i] for i in f):
            most = max(a[i] for i in f); uv += [((a[i] + (math.tau if most - a[i] > math.pi else 0)) * .058 * scale, far[i] * scale) for i in f]
        else:
            most = max(b[i] for i in f); uv += [((b[i] + (math.tau if most - b[i] > math.pi else 0)) * .17 * scale, s.p.v[i][1] * scale) for i in f]
    s.p.uv = np.array(uv)
    return s


def sleeves(s, radius, drop=0.0, own=.50):
    """Gives the sleeves below the elbow another width. radius: from how far down the forearm (0..1) to how wide. drop: how much more they hang below than above."""
    m = mirror(s.p.v) - elbow; d = m @ arm_way; t = d / FORE
    mine = (np.abs(s.p.v[:, 0]) > shoulder[0] + .05) & (t > -.25)
    mid = np.outer(d, arm_way); off = m - mid; r = np.linalg.norm(off, axis=1); way = off / np.maximum(r, 1e-6)[:, None]
    want = np.array([radius(q) for q in t]) * (.90 + .10 * np.sin(np.arctan2(way[:, 0], way[:, 1]) * 3 + t * 9))
    want = want * (1 + drop * np.clip(t, 0, 1) * np.clip(-way[:, 1] * .9 - way[:, 2] * .35, -.35, 1))
    k = np.clip((t + .25) / .45, 0, 1) * mine
    new = elbow + mid + way * (r + (want - r) * k)[:, None]
    new[:, 0] *= np.sign(s.p.v[:, 0]); s.p.v = np.where(mine[:, None], new, s.p.v)
    # Far down the sleeve belongs to the forearm alone, or it would come out when the hand bends.
    k = (np.clip((t - own) / .25, 0, 1) * mine)[:, None]
    for sx, side in ((1, 'l'), (-1, 'r')):
        only = np.zeros_like(s.w); only[:, M.bones.index(f'lowerarm_{side}')] = 1; here = (k * (s.p.v[:, 0:1] * sx > 0)); s.w = s.w * (1 - here) + only * here
    return s


NARROW = lambda t: np.interp(t, [-.25, 0, .35, .70, 1], [.066, .062, .050, .0325, .0315])      # as narrow as those of his first robe: the cuff of a glove goes over them


# ---------------------------------------------------------------- the lower part, hung from the waist
def skirt(name, up, hem_, flare, gores, deep, seed, slit=0.0, frames=46, bend=3.0, around=120, down=30):
    tree, _ = tree_of(no_arms(up).p); TOPY = WAIST - .010

    def r_at(a):
        hit = tree.ray_cast(Vector((math.sin(a) * .6, TOPY, AXIS + math.cos(a) * .6)), Vector((-math.sin(a), 0, -math.cos(a))), .56)
        return .6 - hit[3] if hit[0] is not None else np.nan
    band = np.array([r_at(i / around * math.tau) for i in range(around)]); bad = np.isnan(band)
    band[bad] = np.interp(np.nonzero(bad)[0], np.nonzero(~bad)[0], band[~bad], period=around)
    for _ in range(6):
        band = (np.roll(band, 1) + band * 2 + np.roll(band, -1)) / 4

    def make():
        def at_(s, t):
            a = slit + s * (math.tau - 2 * slit); r0 = np.interp(a / math.tau * around, np.arange(around + 1), np.append(band, band[0]))
            pleat = math.sin(a * gores + 1.2 * math.sin(a * 2 + seed)) * (.003 + deep * t ** .8) + math.sin(a * (gores * 2 + 1) + 2) * .005 * (1 - t)
            r = r0 + .004 + (flare - r0) * t ** .75 + pleat
            return (math.sin(a) * r, TOPY - (TOPY - hem_) * t, AXIS + math.cos(a) * r * .93)
        p = sheet(around, down, at_, lambda s, t: (s * 3.0, t * (TOPY - hem_) * 2.2), closed_u=slit == 0)
        if p.normals()[around * 9].dot(p.v[around * 9] - V([0, p.v[around * 9][1], AXIS])) < 0:
            p.flip()
        # It is hung on him the way it will move, so that in the pose in which it falls it lies exactly as it fell.
        s = swinging(rigid(p, 'pelvis')); s.p.v = standing.put(s.p.v, s.w); n = around if slit == 0 else around + 1
        held = np.clip(1 - (np.arange(len(p.v)) // n) / 1.5, 0, 1)
        fall(s, legs, standing, np.zeros(len(p.v)), held, frames=frames, bend=bend, heavy=.55, rub=6, thick=.008, apart=False, say=say)
        s.p.v = standing.back(calm(s.p.v, s.p.f, 2, .35, held), s.w)
        return s
    s = dropped(name, make); s.columns = around if slit == 0 else around + 1; s.rows = down
    k = np.clip(1 - (TOPY - s.p.v[:, 1]) / .07, 0, 1)[:, None]; s.w = s.w * (1 - k) + follow(s.p, up, 8).w * k
    return s


def lower_edge(s):
    n, d = s.columns, s.rows
    return s.p.v[d * n:(d + 1) * n]


def band_round(r_of, y_of, tall, thick, tile=2.4, n=96):
    """A belt. r_of and y_of: how far out and how high it lies at an angle."""
    prof = [(-.5, 0), (-.46, 1), (0, 1.08), (.46, 1), (.5, 0)]
    p = sheet(n, len(prof) - 1, lambda s, t: (lambda a, q: (math.sin(a) * (r_of(a) + q[1] * thick), y_of(a) + q[0] * tall, AXIS + math.cos(a) * (r_of(a) + q[1] * thick)))(s * math.tau, prof[round(t * (len(prof) - 1))]), lambda s, t: (s * tile, t * tall * 3), closed_u=True)
    return p if p.normals()[n * 2][2] > 0 else p.flip()


# ---------------------------------------------------------------- how far a robe stands out
ANGLES, HEIGHTS, Y0, Y1 = 48, 28, .30, 1.38


def reach_of(pieces):
    """Along ANGLES round him and HEIGHTS from Y0 to Y1: the outermost of what lies there, evened out."""
    v = np.vstack([p.v for p in pieces]); v = v[(np.abs(v[:, 0]) < .30) | (v[:, 1] < .95)]
    ang, r = np.arctan2(v[:, 0], v[:, 2] - AXIS), np.hypot(v[:, 0], v[:, 2] - AXIS)
    out = np.zeros((HEIGHTS, ANGLES))
    for j in range(HEIGHTS):
        y = Y0 + (Y1 - Y0) * j / (HEIGHTS - 1); dy = np.abs(v[:, 1] - y)
        for i in range(ANGLES):
            a = i / ANGLES * math.tau; da = np.abs(np.angle(np.exp(1j * (ang - a))))
            k = np.exp(-(dy / .026) ** 2 - (da / .13) ** 2)
            if k.max() < 1e-2:
                out[j, i] = np.nan; continue
            k = k * np.exp(r * 90); out[j, i] = (r * k).sum() / k.sum()
    for i in range(ANGLES):                                                  # below the hem it goes on as the hem ends
        ok = ~np.isnan(out[:, i]); out[:, i] = np.interp(np.arange(HEIGHTS), np.nonzero(ok)[0], out[ok, i])
    return out


def reach_at(table, a, y):
    i, j = (np.asarray(a) % math.tau) / math.tau * ANGLES, np.clip((np.asarray(y) - Y0) / (Y1 - Y0) * (HEIGHTS - 1), 0, HEIGHTS - 1.001)
    i0, j0 = np.floor(i).astype(int) % ANGLES, np.floor(j).astype(int); u, w = i % 1, j % 1; i1 = (i0 + 1) % ANGLES
    return (table[j0, i0] * (1 - u) + table[j0, i1] * u) * (1 - w) + (table[j0 + 1, i0] * (1 - u) + table[j0 + 1, i1] * u) * w


parts_a = robe_a.parts(); torso_a = robe_a.copy().only(parts_a == max(set(parts_a), key=lambda k: (parts_a == k).sum()))
REACH['robe'] = reach_of([torso_a.p])
BASE = REACH['robe']

want = lambda name: not ONLY or name in ONLY
ROBES = {}


def whole(name, up, low, extra=()):
    """Upper and lower part, and what is sewn on, as one garment."""
    s = Skin.__new__(Skin); s.p = join([up.p, low.p, *(e.p for e in extra)]); s.w = np.vstack([up.w, low.w, *(e.w for e in extra)])
    ROBES[name] = s; REACH[name] = reach_of([no_arms(up).p, low.p])
    return s


def neckline(s):
    """The ring round the neck of a garment."""
    return max((r for r in loops(s.p) if s.p.v[r][:, 1].mean() > neck[1] - .12), key=len)


def edge_rolls(s, r=.0040):
    return [follow(hem(s.p.v[ring], r), s, 5) for ring in loops(s.p) if s.p.v[ring][:, 1].mean() > WAIST + .02]


def belt_set(name, file, r_out, colour, buckle=True, y0=WAIST, tall=.038, material='leather'):
    """A leather belt with a long end, cut over the robe `name`. The game pushes it out when an apron lies below."""
    table = REACH[name]; r_of = lambda a: float(reach_at(table, a, y0)) + r_out; y_of = lambda a: y0 + .010 * math.cos(a) - .012 * math.exp(-((math.atan2(math.sin(a), math.cos(a)) - 1.2) / .6) ** 2)
    pieces = [band_round(r_of, y_of, tall, .0042)]
    if buckle:
        p0 = V([0, y_of(0), AXIS + r_of(0) + .0060])
        end = [V([math.sin(a) * (r_of(a) + o), y_of(a) + dy, AXIS + math.cos(a) * (r_of(a) + o)]) for a, dy, o in ((.10, 0, .008), (.22, .002, .013), (.30, -.040, .015), (.33, -.12, .014), (.335, -.20, .013))]
        q = tube(end, .0060, 6, .08, 14); q.v[:, 0] = np.where(True, q.v[:, 0], q.v[:, 0]); pieces.append(q)
        ring = tube([p0 + V([x * .019, y * .024, 0]) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], .0030, 7, .1, 28, closed=True); pin = tube([p0 + V([-.018, 0, .002]), p0 + V([.021, 0, .003])], .0022, 6, .1, 6)
        metal = join([ring, pin])
    near = ROBES[name]
    b = follow(join(pieces), near, 14); b.p.tint(.6 + .4 * hollow(b.p, [], .03)); put(file, 'belt', b, dyed(f'{file}/belt', material, colour))
    if buckle:
        m = follow(metal, near, 40); m.w[:] = m.w.mean(0); put(file, 'buckle', m, dyed(f'{file}/buckle', 'iron', BRASS))


# ================================================================ robes
ROBES_UP = {}
if True:
    # The blue one: a long gown for a man who has arrived. A high collar, sleeves like funnels lined with cream, and folds like the pipes of an organ.
    up = upper('blue', .046, .020, .86, .0050, 1.0, 1.1)
    sleeves(up, lambda t: np.interp(t, [-.25, 0, .45, 1], [.068, .068, .088, .118]), drop=.42, own=.35); cloth_uv(up); ROBES_UP['blue'] = up
    low = skirt('blue skirt', up, .200, .375, 14, .034, 4)
    ring = up.p.v[neckline(up)]; ring = even_ring(ring, 72, 3); mid = ring.mean(0)

    def collar(s, t):
        q = ring[round(s * 72) % 72]; d = (q - mid) * [1, 0, 1]; r = np.linalg.norm(d); d = d / r; front = math.exp(-(math.atan2(d[0], d[2]) / .30) ** 2)
        high = .046 * (1 - .85 * front); out = .0030 + .0065 * t - .006 * math.sin(t * math.pi)
        return q + d * (out - .004) + V([0, -.004 + high * t, 0])
    c1 = sheet(72, 8, collar, lambda s, t: (s * 1.2, t * .12), closed_u=True); c1 = c1 if c1.normals()[72 * 4].dot(c1.v[72 * 4] - mid) > 0 else c1.flip(); c2 = c1.copy().flip(); c2.v = c2.v - c1.normals() * .0045
    rim = hem(c1.v[-72:], .0032, 72)
    col = follow(join([c1, c2.tint(.7), rim]), up, 8)
    whole('blue', up, low, [col, *edge_rolls(up)[1:], follow(hem(lower_edge(low), .0042, 144), low, 4)])
    shaded(ROBES['blue'].p); put('blue', 'robe', ROBES['blue'], dyed('blue/robe', 'wool', WOAD))
    # The lining of the sleeves. It has only one side, so nobody sees it from outside, however the sleeve folds.
    m = mirror(up.p.v) - elbow; t_ = (m @ arm_way) / FORE; cuffs = np.vstack([up.p.v[r] for r in loops(up.p) if abs(up.p.v[r][:, 0].mean()) > shoulder[0] + .05]); inside = np.array([np.linalg.norm(cuffs - q, axis=1).min() for q in up.p.v]) > .016; lin = up.copy().only((np.abs(up.p.v[:, 0]) > shoulder[0] + .05) & (t_ > .30) & inside); n_ = lin.p.normals(); lin.p.v = lin.p.v - n_ * .0050; lin.p.flip(); lin.p.tint(.55 + .45 * np.clip(((mirror(lin.p.v) - elbow) @ arm_way / FORE - .3) / .55, 0, 1))
    put('blue', 'lining', lin, dyed('blue/lining', 'wool', CREAM)); belt_set('blue', 'blue', .0045, DARK)

    # The red one: a coat for the road. To the knee, buttoned in front, edged with lamb.
    up = upper('red', .040, .018, .80, .0065, .9, 1.0, bend=2.4, cap=.03)
    sleeves(up, NARROW); cloth_uv(up); ROBES_UP['red'] = up
    low = skirt('red skirt', up, .560, .262, 9, .016, 2, slit=.035, bend=4.5)
    tree, _ = tree_of(up.p); low_tree, _ = tree_of(low.p)

    def front_of(x, y, out=0.0):
        for tr in (tree, low_tree):
            hit = tr.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)), .56)
            if hit[0] is not None and hit[0][2] > AXIS:
                return V(hit[0]) + V([0, 0, out])
    edge = [q for q in (front_of(.012, y, .0008) for y in np.linspace(neck[1] - .055, WAIST - .02, 26)) if q is not None]
    placket = follow(tube(edge, .0030, 5, .05, 40), up, 6)
    whole('red', up, low, [placket, *edge_rolls(up)[1:]])
    shaded(ROBES['red'].p, much=45); put('red', 'robe', ROBES['red'], dyed('red/robe', 'wool', MADDER))
    fluff = lambda p, a=.0035: p.rough(a, 55, 3, 2).rough(a * .6, 130, 2, 5)
    ring = even_ring(up.p.v[neckline(up)], 72, 2)
    fur = [follow(fluff(tube([q + (q - ring.mean(0)) * [.08, 0, .08] + V([0, .002, 0]) for q in ring], .0135, 9, .1, 144, closed=True)), up, 8)]
    n = low.columns; g3 = low.p.v.reshape(low.rows + 1, n, 3); line = [*g3[2:, 0], *g3[-1, 1:-1], *g3[2:, -1][::-1]]
    fur.append(follow(fluff(tube([tuple(q) for q in line[::2]], .0115, 8, .1, 300)), low, 4))
    fur = loose(together(*fur)); fur.p.tint(np.clip(1 + noise3(fur.p.v, 60, 3, 4) * .5, .6, 1.2)); put('red', 'fur', fur, dyed('red/fur', 'feather', LAMB))
    knobs = [lathe([(.0001, .0066), (.0044, .0054), (.0062, .0026), (.0056, 0), (.0018, -.0015)], 10, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move(tuple(q)) for y in np.linspace(neck[1] - .075, WAIST + .045, 10) for q in [front_of(-.004, y, .0012)] if q is not None]
    put('red', 'buttons', follow(join(knobs), up, 6), dyed('red/buttons', 'iron', BRASS)); belt_set('red', 'red', .0050, HIDE, tall=.030)

    # The yellow one: a smock to work in. Short, wide, no frills, with the sleeves turned up over the shirt.
    up = upper('yellow', .072, .004, .40, .0060, 1.2, 1.4, roll=True)
    cloth_uv(up); ROBES_UP['yellow'] = up
    low = skirt('yellow skirt', up, .470, .275, 8, .022, 7)
    whole('yellow', up, low, [edge_rolls(up)[0], follow(hem(lower_edge(low), .0045, 144), low, 4)])
    shaded(ROBES['yellow'].p, much=70); put('yellow', 'robe', ROBES['yellow'], dyed('yellow/robe', 'wool', WELD))
    # His shirt below it: the collar, and the sleeves from the rolls to the wrists.
    sh = upper('shirt', .048, .012, .82, .0, 1.0, 2.2, bend=1.2); sleeves(sh, lambda t: np.interp(t, [-.25, .35, .75, 1], [.058, .050, .0325, .0315])); cloth_uv(sh)
    m = mirror(sh.p.v) - elbow; t_ = (m @ arm_way) / FORE; is_arm = np.abs(sh.p.v[:, 0]) > shoulder[0] + .05
    sh.p.v = np.where(is_arm[:, None], sh.p.v, sh.p.v - sh.p.normals() * .003)
    ends = sh.copy().only(is_arm & (t_ > .22)); top = sh.copy().only(~is_arm & (sh.p.v[:, 1] > neck[1] - .13) & (np.abs(sh.p.v[:, 0]) < .16))
    s = loose(together(ends, top, *edge_rolls(sh, .0030))); s.p.tint(np.clip(folds(s.p, 90), .5, 1.15)); put('yellow', 'shirt', s, dyed('yellow/shirt', 'linen', WHITE)); belt_set('yellow', 'yellow', .0045, HIDE, buckle=False, tall=.024)

    # The brown one: long, plain and warm, open in front over a tunic of cream wool. The kind of gown in which people read.
    up = upper('brown', .044, .016, .84, .0065, .9, 1.0, bend=2.0)
    sleeves(up, lambda t: np.interp(t, [-.25, 0, .5, 1], [.070, .070, .072, .078]), drop=.12, own=.4); cloth_uv(up); ROBES_UP['brown'] = up
    low = skirt('brown skirt', up, .235, .330, 11, .026, 9)
    whole('brown', up, low, [*edge_rolls(up)[1:], follow(hem(lower_edge(low), .0042, 144), low, 4)])
    shaded(ROBES['brown'].p); put('brown', 'robe', ROBES['brown'], dyed('brown/robe', 'wool', WALNUT))
    utree, _ = tree_of(up.p); ltree, _ = tree_of(low.p)

    def lapel(sx, x0, x1, y0, y1, out, n=30):
        """A strip that lies on the front of a robe, from the neck to the hem."""
        def f(s, t):
            y = y0 + (y1 - y0) * t; x = sx * (x0(t) + (x1(t) - x0(t)) * s)
            hit = utree.ray_cast(Vector((x, y, .7)), Vector((0, 0, -1)), .7); hit = hit if hit[0] is not None and hit[0][2] > .0 else ltree.ray_cast(Vector((x, y, .7)), Vector((0, 0, -1)), .7)
            z = hit[0][2] if hit[0] is not None else .16
            return (x, y, z + out * (1 - (2 * s - 1) ** 6))
        p = sheet(6, n, f, lambda s, t: (s * .16, t * 1.8)); p.v[:, 2] = blurred(p.v[:, 2].reshape(n + 1, 7), 3).ravel()
        return p if p.normals()[7 * (n // 2) + 3][2] > 0 else p.flip()
    top_y = float(up.p.v[neckline(up)][:, 1].min()); hem_y = float(lower_edge(low)[:, 1].mean()) + .012
    # Down the front a panel of the tunic shows, wider at the top and below, and closed at the belt.
    gap = lambda t: .012 + .040 * max(0, 1 - t * 2.1) ** 1.2 + .050 * max(0, t - .45) ** 1.1
    pan = [lapel(1, lambda t: -gap(t), gap, top_y - .004, hem_y, .0040, 60)]
    pan = follow(join(pan), ROBES['brown'], 6); pan.p.tint(np.clip(folds(pan.p, 40), .7, 1.1)); put('brown', 'tunic', pan, dyed('brown/tunic', 'wool', CREAM))
    edges = [follow(tube([V([sx * gap(t), 0, 0]) + V(lapel_pt) * [0, 1, 1] for t, lapel_pt in [(t, lapel(sx, lambda _: gap(t), lambda _: gap(t) + .001, top_y - (top_y - hem_y) * t, top_y - (top_y - hem_y) * t - .001, .0045, 1).v[3]) for t in np.linspace(0, 1, 34)]], .0050, 6, .1, 68), ROBES['brown'], 6) for sx in (-1, 1)]
    e_ = loose(together(*edges)); put('brown', 'edge', e_, dyed('brown/edge', 'wool', (.075, .040, .022))); belt_set('brown', 'brown', .0055, DARK, buckle=False, tall=.026)

    # The green one is not for sale. A master's robe: deep green, to the ankle, a broad collar of lamb, sleeves lined with it, and a border that Rowan has stitched.
    up = upper('master', .050, .020, .85, .0080, .9, 1.0, bend=2.4)
    sleeves(up, lambda t: np.interp(t, [-.25, 0, .45, 1], [.072, .072, .092, .108]), drop=.30, own=.35); cloth_uv(up); ROBES_UP['master'] = up
    low = skirt('master skirt', up, .185, .385, 12, .032, 12)
    whole('master', up, low, [follow(hem(lower_edge(low), .0045, 144), low, 4)])
    shaded(ROBES['master'].p); put('master', 'robe', ROBES['master'], dyed('master/robe', 'wool', DEEP))
    utree, _ = tree_of(up.p); ltree, _ = tree_of(low.p)
    # The collar lies on his shoulders and runs down to the belt like a shawl.
    ring = even_ring(up.p.v[neckline(up)], 96, 3); mid = ring.mean(0); ra = np.arctan2(ring[:, 0] - mid[0], ring[:, 2] - mid[2]); turn_ = np.argsort(ra)
    at_angle = lambda a: V([np.interp((a + math.pi) % math.tau - math.pi, ra[turn_], ring[turn_, k], period=math.tau) for k in range(3)])

    def shawl(s, t):
        a = (s * 2 - 1) * math.pi; behind = (1 - math.cos(a)) / 2; q = at_angle(a)
        d = (q - mid) * [1, 0, 1]; d /= np.linalg.norm(d); left = (.066 + .012 * behind) * t; p = q.copy()
        # It is as wide on his shoulders as on his back: measured along the cloth, not as seen from above.
        while left > 1e-4:
            far = min(.004, left); n = p + d * far; hit = utree.ray_cast(Vector((n[0], n[1] + .05, n[2])), Vector((0, -1, 0)), .16); n[1] = min(hit[0][1], q[1] + .02) if hit[0] is not None else n[1]
            step_ = np.linalg.norm(n - p); k = min(1, left / step_); p = p + (n - p) * k; left -= step_
        return (p[0], p[1] + .0165 * math.sin(math.pi * min(1, .12 + t * .92)) ** .7 + .002, p[2])
    sh_ = sheet(96, 9, shawl, lambda s, t: (s * 1.6, t * .2)); g3 = sh_.v.reshape(10, 97, 3); g3 = np.stack([blurred(np.hstack([g3[:, :96, k]] * 3), 3)[:, 96:193] for k in range(3)], -1); sh_.v = g3.reshape(-1, 3)
    # Behind his neck it closes, and nowhere does it sink into his shoulders.
    for i, p in enumerate(sh_.v):
        hit = utree.ray_cast(Vector((p[0], p[1] + .10, p[2])), Vector((0, -1, 0)), .20); edge_ = i // 97 / 9
        if hit[0] is not None and hit[0][1] < p[1] + .05:
            sh_.v[i, 1] = max(p[1], hit[0][1] + .0045 + .006 * math.sin(math.pi * edge_))
    sh_ = sh_ if sh_.normals()[97 * 5 + 20][1] > 0 else sh_.flip()
    top_y = float(ring[:, 1].min()); strips = [lapel(sx, lambda t: .004 + .030 * (1 - t) ** 1.5, lambda t: .050 + .042 * (1 - t) ** 1.3, top_y + .004, WAIST - .02, .0150, 22) for sx in (-1, 1)]
    fur = [follow(fluff(p, .0028), up, 8) for p in (sh_, *strips)]
    n = up.p.v; m = mirror(n) - elbow; t_ = (m @ arm_way) / FORE
    for sx in (-1, 1):                                                       # and round the openings of the sleeves
        r_ = next(q for q in loops(up.p) if up.p.v[q][:, 0].mean() * sx > .3); fur.append(follow(fluff(tube([tuple(q) for q in even_ring(up.p.v[r_], 40, 2)], .0125, 9, .1, 90, closed=True)), up, 6))
    fur = loose(together(*fur)); fur.p.tint(np.clip(1 + noise3(fur.p.v, 60, 3, 4) * .5, .6, 1.2)); put('master', 'fur', fur, dyed('master/fur', 'feather', LAMB))
    # The border: two lines, and between them the sign of an alembic, over and over.
    g3 = low.p.v.reshape(low.rows + 1, low.columns, 3); nn = low.p.normals().reshape(g3.shape); sew = []

    def on_low(s, t, out=.0016):
        i, j = (s % 1) * low.columns, t * low.rows; i0, j0 = int(i), min(int(j), low.rows - 1); u, w = i - i0, j - j0; i1 = (i0 + 1) % low.columns; i0 %= low.columns
        mix = lambda g: (g[j0, i0] * (1 - u) + g[j0, i1] * u) * (1 - w) + (g[j0 + 1, i0] * (1 - u) + g[j0 + 1, i1] * u) * w
        return mix(g3) + mix(nn) * out
    for t in (.875, .955):
        sew.append(tube([on_low(s, t) for s in np.linspace(0, 1, 241)[:-1]], .0019, 4, .05, 300, closed=True))
    for k in range(34):
        s0 = k / 34; y0 = .918; w = .0072
        sew.append(tube([on_low(s0 + w * math.sin(a) * (1 if math.cos(a) < .2 else .55), y0 - .017 * math.cos(a), .0018) for a in np.linspace(0, math.tau, 13)[:-1]], .0014, 4, .05, 20, closed=True))
        sew.append(tube([on_low(s0, y0 - .017, .0018), on_low(s0 + w * .9, y0 - .026, .0018), on_low(s0 + w * 1.7, y0 - .004, .0018)], .0013, 4, .05, 8))
    put('master', 'border', follow(join(sew), low, 4), dyed('master/border', 'sackcloth', WELD)); belt_set('master', 'master', .0055, DARK, tall=.040)

    # Under a short coat he wears long hose. The trousers of the first robe end below the knee.
    hose = body.copy().only((c_[:, 1] < WAIST - .10) & (c_[:, 1] > .10) & (body.group('calf.*|foot.*|thigh.*|pelvis|spine_01') > .5)); finer(sewn(hose))
    y = hose.p.v[:, 1]; bags = .0070 * np.exp(-((y - at['calf_l'][1]) / .06) ** 2) + .0080 * np.exp(-((y - .22) / .05) ** 2) + .002
    boot_top = .177; hose.p.v += hose.p.normals() * ((.0055 + noise3(hose.p.v * V([1, 5, 1]), 9, 2, 4) * bags) * np.clip((y - boot_top + .02) / .03, .15, 1))[:, None]
    hose.p.uv = np.array([(math.atan2(hose.p.v[i][2] - .02, abs(hose.p.v[i][0]) - .15) * .3, hose.p.v[i][1] * 3) for f in hose.p.f for i in f]); hose.p.tint(np.clip(folds(hose.p, 70), .6, 1.15))
    hose.only(hose.p.v[:, 1] < .80, whole=False)
    put('red', 'hose', hose.copy(), dyed('red/hose', 'wool', (.085, .055, .038))); put('yellow', 'hose', hose.copy(), dyed('yellow/hose', 'wool', WALNUT))

# ================================================================ straps for every apron with a bib: over the shoulders, crossed behind
new_up = together(*ROBES_UP.values()); every, _ = tree_of(new_up.p, *(ROBES[n].p for n in ROBES))
CORNER, TOP = .335, 1.262
corner_a = (CORNER * 2) * (.98 - .40)                    # the angle at which the bib ends above
r_top = float(reach_at(BASE, corner_a, TOP)) + .017
straps = []
for sx in (-1, 1):
    start = V([sx * math.sin(corner_a) * r_top, TOP - .012, AXIS + math.cos(corner_a) * r_top]); path, outs = [], []
    aims = [(V([start[0], y, .05]), V([0, 0, -1])) for y in np.linspace(TOP + .01, shoulder[1] - .01, 7)]
    aims += [(V([start[0] * (1 + .03 * k), shoulder[1] - .045, .012]), V([0, -math.sin(a), -math.cos(a)])) for k, a in enumerate(np.linspace(.35, math.pi - .35, 9))]
    aims += [(V([start[0] * (1.24 - 2.0 * t), shoulder[1] - .05 - (shoulder[1] - .05 - WAIST - .035) * t, .0]), V([0, 0, 1])) for t in np.linspace(.04, 1, 12)]
    for o, w in aims:
        hit = every.ray_cast(Vector(o - w * .40), Vector(w), .46)
        if hit[0] is not None:
            path.append(V(hit[0]) - w * .0045); outs.append(-w)
    path, outs = V([start, *path]), V([[0, 0, 1], *outs])
    for _ in range(3):
        path[1:-1] = (path[:-2] + path[1:-1] * 2 + path[2:]) / 4; outs[1:-1] = (outs[:-2] + outs[1:-1] * 2 + outs[2:]) / 4
    tang = np.gradient(path, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True); outs = outs - tang * (outs * tang).sum(1, keepdims=True); outs /= np.linalg.norm(outs, axis=1, keepdims=True); across = np.cross(tang, outs); L = len(path) - 1

    def strap(s, t):
        f = t * L; i = min(int(f), L - 1); u = f - i; mix = lambda g: g[i] * (1 - u) + g[i + 1] * u
        return mix(path) + mix(across) * (s - .5) * .026 + mix(outs) * (.0016 * (1 - (s * 2 - 1) ** 4))
    b = sheet(4, 70, strap, lambda s, t: (s * .08, t * 2.2)); b = b if b.normals()[5 * 30 + 2].dot(outs[30 * L // 70]) > 0 else b.flip()
    ring_ = list(range(5)) + [5 * j + 4 for j in range(1, 71)] + [70 * 5 + i for i in range(3, -1, -1)] + [5 * j for j in range(69, 0, -1)]
    straps += cloth_of(b, .0030, ring_)
STRAPS = follow(sewn_up(straps), new_up, 12)


say('robes done')
# ================================================================ aprons, cut over the first robe
def apron(bottom, top, half, thick=.0034, drop=.017, wide=34, tall=52, seed=.8, deep=.010, corner=.035, tile=1.5):
    """half: how far round it goes at a height, as an angle. Returns the front as a grid, and a function that finds a place on it."""
    s_, t_ = np.meshgrid(np.linspace(0, 1, wide + 1), np.linspace(0, 1, tall + 1))
    corner_ = lambda d, r: np.where(d < r, r - np.sqrt(np.maximum(0, r * r - (r - np.minimum(d, r)) ** 2)), 0)
    ex = np.minimum(s_, 1 - s_) * .42; ys = bottom + (top - bottom) * t_
    ys = ys - corner_(ex, corner) * np.clip((t_ - .9) / .1, 0, 1) + corner_(ex, .05) * np.clip((.1 - t_) / .1, 0, 1)
    angs = (s_ * 2 - 1) * np.vectorize(half)(bottom + (top - bottom) * t_)
    rads = blurred(reach_at(BASE, angs, ys) + drop, 10)
    free = np.clip((.93 - ys) / .4, 0, 1); rads = rads + free * (deep + deep * np.sin(angs * 5.2 + seed) + deep * .4 * np.sin(angs * 11 + 2 + seed))
    grid = np.stack([np.sin(angs) * rads, ys, np.cos(angs) * rads + AXIS], -1); index = np.arange((wide + 1) * (tall + 1)).reshape(tall + 1, wide + 1)
    front = sheet(wide, tall, lambda s, t: tuple(grid[round(t * tall), round(s * wide)]), lambda s, t: (s * .55 * tile, t * (top - bottom) * tile))
    ring = [int(i) for i in list(index[0]) + list(index[1:, -1]) + list(index[-1, -2::-1]) + list(index[-2:0:-1, 0])]

    def on(s, t, out=0.0):
        i, j = min(tall - 1e-6, max(0, t) * tall), min(wide - 1e-6, max(0, s) * wide); a, b, u, w = int(i), int(j), i % 1, j % 1
        q = (grid[a, b] * (1 - w) + grid[a, b + 1] * w) * (1 - u) + (grid[a + 1, b] * (1 - w) + grid[a + 1, b + 1] * w) * u
        return q + V([math.sin(angs[a, b]), 0, math.cos(angs[a, b])]) * out
    return front, cloth_of(front, thick, ring), on, ring


def covers(name, bottom, top, half, back):
    COVERS[name] = {'bottom': bottom, 'top': top, 'half': [round(float(half(bottom + (top - bottom) * i / 11)), 3) for i in range(12)], 'back': back}


BIB = lambda y: .98 - .40 * (lambda t: t * t * (3 - 2 * t))(np.clip((y - 1.02) / .20, 0, 1)) if y > 1.02 else .98 + .10 * np.clip((1.02 - y) / .4, 0, 1)
covers('leather', .47, TOP, BIB, .024)
# His old apron has straps that end below the hood of his robe. Over any other robe it gets these.
long_ = loose(STRAPS); long_.p = STRAPS.p.copy(); put('leather', 'straps', long_, dyed('leather/straps', 'leather', HIDE))


def pocket(on, s0, s1, t0, t1, out=.004, belly=.010, tile=1.5):
    p = sheet(10, 8, lambda s, t: on(s0 + (s1 - s0) * s, t0 + (t1 - t0) * t, out + belly * math.sin(math.pi * s) ** .6 * (.45 + .55 * t)), lambda s, t: (s * .14 * tile, t * .14 * tile))
    p = p if p.normals()[50][2] > 0 else p.flip(); lip = tube([on(s0 + (s1 - s0) * s, t1, out + belly * math.sin(math.pi * s) ** .6) for s in np.linspace(0, 1, 9)], .0028, 5, .05, 18)
    seam = thread([on(s0 + (s1 - s0) * a, t0 + (t1 - t0) * b, out + .0012 + (belly * math.sin(math.pi * a) ** .6 * (.45 + .55 * b))) for a, b in [(.05, u) for u in np.linspace(1, .06, 8)] + [(u, .06) for u in np.linspace(.12, .88, 8)] + [(.95, u) for u in np.linspace(.06, 1, 8)]], .0009)
    return [p, lip.tint(.8), seam]


def bib(file, bottom, half, picture, colour, thick, extra=lambda on: [], strap_colour=None, **more):
    front, pieces, on, ring = apron(bottom, TOP, half, thick, **more)
    pieces += extra(on)
    s = follow(sewn_up(pieces), torso_a, 9); swinging(s); s.p.tint(np.clip(.55 + .45 * hollow(s.p, [], .05), 0, 1)).tint(np.clip(1 + noise3(s.p.v, 6, 3, 8) * .16, .8, 1.15))
    put(file, 'apron', s, dyed(f'{file}/apron', picture, colour)); st = loose(STRAPS); st.p = STRAPS.p.copy(); put(file, 'straps', st, dyed(f'{file}/straps', 'leather' if strap_colour else picture, strap_colour or colour))
    covers(file, bottom, TOP, half, .022)
    return on


# White linen, tied round the waist: for clean work, and it shows every drop.
half_l = lambda y: 1.18 + .16 * np.clip((WAIST - y) / .4, 0, 1)
front, pieces, on, ring = apron(.44, WAIST + .030, half_l, .0024, drop=.024, wide=44, tall=34, seed=2.2, deep=.013, corner=.001, tile=2.0)
gather = np.clip((front.v[:, 1] - WAIST + .10) / .10, 0, 1); a_ = np.arctan2(front.v[:, 0], front.v[:, 2] - AXIS)
s = follow(sewn_up(pieces), torso_a, 9); swinging(s); s.p.tint(np.clip(.6 + .4 * hollow(s.p, [], .05), 0, 1)); put('linen', 'apron', s, dyed('linen/apron', 'linen', WHITE))
r_of = lambda a: float(reach_at(BASE, a, WAIST + .035)) + .021
tie = [band_round(r_of, lambda a: WAIST + .036 + .003 * math.sin(a * 4), .034, .0036)]
back_ = V([0, WAIST + .036, AXIS - r_of(math.pi) - .004])
for sx in (-1, 1):
    tie.append(tube([back_, back_ + V([sx * .030, .018, -.014]), back_ + V([sx * .064, .004, -.012]), back_ + V([sx * .056, -.024, -.008]), back_ + V([sx * .022, -.012, -.012]), back_], .0062, 6, .05, 26)); tie.append(tube([back_, back_ + V([sx * .014, -.06, -.012]), back_ + V([sx * .026, -.17, -.020])], lambda t: .0066 - .002 * t, 6, .05, 12))
tie.append(tube([back_ + V([-.012, 0, -.010]), back_ + V([.012, .001, -.011])], .012, 8, .1, 4)); s = follow(join(tie), torso_a, 12); swinging(s); put('linen', 'tie', s, dyed('linen/tie', 'linen', WHITE)); covers('linen', .44, WAIST + .030, half_l, .022)
# Blue canvas with two pockets, faded where it is washed most.
bib('canvas', .50, lambda y: BIB(y) * .97, 'sackcloth', (.070, .130, .215), .0028, lambda on: pocket(on, .13, .42, .34, .50) + pocket(on, .58, .87, .34, .50) + pocket(on, .36, .64, .80, .91, belly=.005), deep=.009, seed=1.4, tile=2.4)
# Waxed hide that goes far round and down to the shins. Nothing gets through it.
half_w = lambda y: (1.24 - .66 * (lambda t: t * t * (3 - 2 * t))(np.clip((y - 1.02) / .20, 0, 1)) if y > 1.02 else 1.24 + .06 * np.clip((1.02 - y) / .5, 0, 1))
bib('waxed', .34, half_w, 'leather', (.052, .036, .027), .0046, lambda on: [thread([on(a, b, .0012) for a, b in [(.03, u) for u in np.linspace(.97, .04, 40)] + [(u, .03) for u in np.linspace(.06, .94, 24)] + [(.97, u) for u in np.linspace(.04, .97, 40)]], .0010, (2.6, 2.2, 1.6))], strap_colour=(.060, .042, .030), deep=.007, seed=.2)


# For an Adept: chestnut hide, its edge tooled, brass at the corners, and a row of small loops for spoons and a knife.
def tools(on):
    out = pocket(on, .16, .44, .30, .47, belly=.012) + pocket(on, .56, .84, .30, .47, belly=.012)
    for inset, r_ in ((.030, .0016), (.062, .0012)):
        out.append(tube([on(a, b, .0010) for a, b in [(inset, u) for u in np.linspace(.965, .04, 34)] + [(u, .035 + inset * .3) for u in np.linspace(inset + .03, .97 - inset, 20)] + [(1 - inset, u) for u in np.linspace(.04, .965, 34)] + [(u, .975 - inset * .3) for u in np.linspace(.97 - inset, inset + .03, 10)]], r_, 4, .05, 200, closed=True).tint(.55))
    for k in range(24):                                                      # a leaf stamped between the two lines, again and again
        for s0 in (.046, .954):
            t = .08 + k * .036; out.append(tube([on(s0, t, .0008), on(s0 + .006, t + .010, .0012), on(s0, t + .021, .0008)], lambda u: .0004 + .0013 * math.sin(u * math.pi), 4, .05, 6).tint(.6))
    q = [on(.30 + .40 * k / 5, .72, .002) for k in range(6)]
    out.append(tube([p + V([0, 0, .004 if i % 2 else 0]) for i, p in enumerate([on(.29 + .42 * k / 10, .72, .002) for k in range(11)])], .0052, 5, .05, 40).tint(.7))
    return out


on = bib('adept', .455, lambda y: BIB(y) * 1.04, 'leather', (.235, .110, .046), .0040, tools, strap_colour=(.150, .072, .034), deep=.009, seed=.5)
studs = [lathe([(.0066, 0), (.0062, .0014), (.0040, .0028), (.0001, .0034)], 12, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move(tuple(on(a, b, .0012))) for a, b in ((.10, .955), (.90, .955), (.17, .47), (.43, .47), (.57, .47), (.83, .47), (.05, .045), (.95, .045))]
spoon = [tube([on(.36, .80, .010), on(.36, .74, .012), on(.36, .66, .010)], lambda t: .0022 if t > .25 else .0050 - .008 * t, 6, .1, 12), tube([on(.50, .79, .010), on(.50, .66, .010)], lambda t: .0026, 6, .1, 8)]
s = follow(join(studs + spoon), torso_a, 9); swinging(s); put('adept', 'studs', s, dyed('adept/studs', 'iron', BRASS))

# ================================================================ gloves
glove, side_of = skin_of('glove'), {'l': 1, 'r': -1}
up_arm = np.empty(len(glove.p.v))
for side, x in side_of.items():
    w_, e_ = at[f'hand_{side}'], at[f'lowerarm_{side}']; mine = glove.p.v[:, 0] * x > 0; up_arm[mine] = (glove.p.v[mine] - w_) @ ((e_ - w_) / np.linalg.norm(e_ - w_))


def cuffs(length, r0, r1, wave=0.0, thick=.0026, start=-.002, uv=(1.1, .4)):
    """A cuff on each hand, from the wrist up the arm. Returns the pieces, and a function that finds a place on them."""
    out, on = [], {}
    for side, x in side_of.items():
        w_, e_ = at[f'hand_{side}'], at[f'lowerarm_{side}']; along = (e_ - w_) / np.linalg.norm(e_ - w_); u = np.cross(along, V([0, 0, 1.0])); u /= np.linalg.norm(u); v_ = np.cross(along, u)
        near = glove.p.v[glove.p.v[:, 0] * x > 0]; d = (near - w_) @ along; ring = near[(d > .012) & (d < .034)]; mid = ring.mean(0); mid = mid - along * ((mid - w_) @ along)
        base = float(np.percentile(np.linalg.norm((ring - mid) - np.outer((ring - mid) @ along, along), axis=1), 88))

        def cuff(s, t, more=0.0, mid=mid, along=along, u=u, v_=v_, base=base, x=x):
            a = s * math.tau; r = base + r0 + (r1 - r0) * t ** 1.3 + wave * math.sin(a * 3 + 1) * t + more
            return mid + along * (start + length * t) + (u * math.cos(a) + v_ * math.sin(a) * .94) * r
        c = sheet(30, 8, cuff, lambda s, t: (s * uv[0], t * uv[1]), closed_u=True); c = c if c.normals()[100].dot(c.v[100] - mid - along * ((c.v[100] - mid) @ along)) > 0 else c.flip()
        inner = c.copy().flip(); inner.v = inner.v - c.normals() * thick; out += [c, inner.tint(.5)]; on[side] = cuff
        for t, r_ in ((1.0, thick * .8), (.0, thick * .7)):
            out.append(tube([cuff(s_, t) for s_ in np.linspace(0, 1, 31)[:-1]], r_, 5, .1, 40, closed=True).tint(.85))
    return out, on


def pair(file, thick, uv, cuff_args, picture, colour, end=.035, tips=None, change=None, trims=None):
    g = glove.copy(); g.p.v = g.p.v + g.p.normals() * thick; ok = up_arm < end
    if tips is not None:
        ok &= tips
    if change:
        change(g)
    g.only(ok); g.p.uv = g.p.uv * uv
    pieces, on = cuffs(*cuff_args[0], **cuff_args[1]); c = follow(join(pieces), glove, 5)
    s = loose(together(g, c)); s.p.tint(np.clip(1 + noise3(s.p.v, 26, 3, 5) * .22, .75, 1.15)); put(file, 'gloves', s, dyed(f'{file}/gloves', picture, colour))
    if trims:
        name, p, m, col = trims(on); put(file, name, follow(p, glove, 5), dyed(f'{file}/{name}', m, col))


def quilted(g):
    """Two layers with wool between them, sewn in squares."""
    v = g.p.v; far = up_arm; a = noise3(v, 3, 1, 1) * 0; k = np.abs(np.sin(far * 150)) ** .5 * np.abs(np.sin((v[:, 0] * .6 + v[:, 2]) * 120)) ** .5
    g.p.v = v + g.p.normals() * (.0036 * k)[:, None]; g.p.tint(.62 + .38 * k)


pair('thick', .0032, 2.4, ((.118, .0072, .0330), dict(wave=.0024, thick=.0044)), 'leather', (.105, .056, .033), change=quilted, trims=lambda on: ('wool', join([tube([on[s](q, 1.0, .0010) for q in np.linspace(0, 1, 31)[:-1]], .0090, 8, .1, 60, closed=True).rough(.0030, 60, 3, 2) for s in 'lr']), 'wool', LAMB))
pair('fine', .0000, 2.4, ((.094, .0018, .0072), dict(thick=.0016)), 'leather', KID, trims=lambda on: ('stitching', join([thread([on[s](q, t, .0007) for q in np.linspace(0, 1, 33)], .0008, (1, 1, 1)) for s in 'lr' for t in (.88, .80)]), 'sackcloth', MADDER))
knuckle = np.zeros(len(glove.p.v), bool)
far_out = np.zeros(len(glove.p.v))
for side, x in side_of.items():
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        a, b = at[f'{f}_02_{side}'], at[f'{f}_03_{side}']; w = (b - a) / np.linalg.norm(b - a); g_ = glove.group(f'{f}_0[123]_{side}') > .5
        far_out = np.where(g_, (glove.p.v - a) @ w / np.linalg.norm(b - a), far_out)
pair('mitts', .0020, 5.0, ((.092, .0030, .0068), dict(thick=.0030, uv=(4.0, 1.4))), 'wool', MADDER, tips=far_out < .42, trims=lambda on: ('rib', join([tube([on[s](q, t, .0004) for t in np.linspace(.06, .95, 7)], .0022, 4, .05, 10, cap=False) for s in 'lr' for q in np.linspace(0, 1, 27)[:-1]]), 'wool', (.30, .034, .022)))
pair('adepts', .0010, 2.4, ((.104, .0044, .0285), dict(wave=.0010, thick=.0030)), 'leather', (.030, .062, .036), trims=lambda on: ('sewn', join([tube([on[s](q, t, .0009) for q in np.linspace(0, 1, 49)[:-1]], .0013, 4, .05, 60, closed=True) for s in 'lr' for t in (.93, .46)] + [tube([on[s](k / 9 + .020 * math.sin(a) * (1 if math.cos(a) < .2 else .5), .70 - .13 * math.cos(a), .0010) for a in np.linspace(0, math.tau, 11)[:-1]], .0011, 4, .05, 16, closed=True) for s in 'lr' for k in range(9)]), 'sackcloth', WELD))

say('gloves done')
# ================================================================ hats
skull = np.vstack([D['body/head'][0], D['body/hair'][0]]); skull = skull[skull[:, 1] > 1.53]; HC = V([0, 0, float((skull[skull[:, 1] > 1.66][:, 2].max() + skull[skull[:, 1] > 1.66][:, 2].min()) / 2)])
CROWN = float(skull[:, 1].max()); hang, hrad = np.arctan2(skull[:, 0], skull[:, 2] - HC[2]), np.hypot(skull[:, 0], skull[:, 2] - HC[2])


def head_r(a, y):
    """How far head and hair stand out in a direction, at a height: the outermost there."""
    da = np.abs(np.angle(np.exp(1j * (hang - a)))); k = (da < .34) & (np.abs(skull[:, 1] - y) < .014)
    return float(hrad[k].max()) if k.any() else 0.0


HEAD_A, HEAD_Y = 40, np.linspace(1.55, CROWN + .004, 26)
hull = np.array([[head_r(i / HEAD_A * math.tau, y) for i in range(HEAD_A)] for y in HEAD_Y])
for j in range(1, len(HEAD_Y)):
    hull[j] = np.where(hull[j] < .012, hull[j - 1] * .55, hull[j])
hull = blurred(np.hstack([hull] * 3), 3)[:, HEAD_A:2 * HEAD_A]
r_head = lambda a, y: float((lambda i, j: (hull[int(j), int(i) % HEAD_A] * (1 - i % 1) + hull[int(j), (int(i) + 1) % HEAD_A] * (i % 1)) * (1 - j % 1) + (hull[int(j) + 1, int(i) % HEAD_A] * (1 - i % 1) + hull[int(j) + 1, (int(i) + 1) % HEAD_A] * (i % 1)) * (j % 1))((a % math.tau) / math.tau * HEAD_A, np.clip((y - HEAD_Y[0]) / (HEAD_Y[-1] - HEAD_Y[0]) * 25, 0, 24.999)))
BROW = 1.700                                             # how high a hat sits in front, over the brows and clear of the spectacles
on_head = lambda a, r, y: V([math.sin(a) * r, y, HC[2] + math.cos(a) * r])


def hat(file, part, pieces, material):
    p = join(pieces) if isinstance(pieces, list) else pieces
    put(file, part, rigid(p, 'head'), material)


def turned(f, nu=72, nv=24, uv=(3, 1.2)):
    p = sheet(nu, nv, f, lambda s, t: (s * uv[0], t * uv[1]), closed_u=True)
    k = nu * (nv // 3) + 5
    return p if p.normals()[k].dot(p.v[k] - V([0, 1.70, HC[2]])) > 0 else p.flip()


# A coif: white linen that lies close, over the ears, with two ties below the chin that nobody ties.
rim_c = lambda a: 1.700 - .100 * np.clip((abs(math.atan2(math.sin(a), math.cos(a))) - .75) / .55, 0, 1) + .014 * np.clip((abs(math.atan2(math.sin(a), math.cos(a))) - 2.2) / .6, 0, 1)


HEAD, _ = tree_of(skin_of('body/head').p, skin_of('body/hair').p); MID = V([0, 1.662, HC[2]])


def dome(a, up):
    """How far head and hair reach from the middle of the head, in a direction: round him, and up."""
    best = 0
    for da, du in ((0, 0), (.12, 0), (-.12, 0), (0, .10), (0, -.10)):
        d = Vector((math.sin(a + da) * math.cos(up + du), math.sin(up + du), math.cos(a + da) * math.cos(up + du))); hit = HEAD.ray_cast(Vector(MID) + d * .35, -d, .34)
        best = max(best, .35 - hit[3] if hit[0] is not None else 0)
    return best


DOME = blurred(np.hstack([np.array([[dome(i / 48 * math.tau, -.7 + j / 24 * (math.pi / 2 + .7)) for i in range(48)] for j in range(25)])] * 3), 5)[:, 48:96]
dome_at = lambda a, up: float((lambda i, j: (DOME[int(j), int(i) % 48] * (1 - i % 1) + DOME[int(j), (int(i) + 1) % 48] * (i % 1)) * (1 - j % 1) + (DOME[min(24, int(j) + 1), int(i) % 48] * (1 - i % 1) + DOME[min(24, int(j) + 1), (int(i) + 1) % 48] * (i % 1)) * (j % 1))((a % math.tau) / math.tau * 48, np.clip((up + .7) / (math.pi / 2 + .7) * 24, 0, 23.999)))


def off_the_hair(v, gap):
    """No point of a hat may lie nearer to his head than his hair does."""
    d = v - MID; far = np.linalg.norm(d, axis=1); least = np.array([dome_at(math.atan2(x, z), max(-.7, math.atan2(y, math.hypot(x, z)))) + gap for x, y, z in d])
    return MID + d * (np.maximum(far, least) / np.maximum(far, 1e-6))[:, None]


def coif(s, t):
    a = s * math.tau; y0 = rim_c(a); u0 = math.atan2(y0 - MID[1], .10); up = u0 + (math.pi / 2 - u0) * t; r = dome_at(a, up) + .0068
    d = V([math.sin(a) * math.cos(up), math.sin(up), math.cos(a) * math.cos(up)]); return MID + d * (r + .0014 * math.exp(-(math.sin(a) / .05) ** 2) + .0012 * mnoise.noise(Vector((math.cos(a) * 3, math.sin(a) * 3, t * 5))))


c = turned(coif, 72, 26, (3.4, .8)); c.v = calm(c.v, c.f, 2, .5); edge = [coif(s, 0) for s in np.linspace(0, 1, 73)[:-1]]; ties = []
for sx in (-1, 1):
    e = V(coif(.25 if sx > 0 else .75, 0)); ties.append(tube([e + V([0, .004, .004]), e + V([sx * .004, -.030, .010]), e + V([sx * .000, -.062, .018]), e + V([-sx * .010, -.083, .026])], .0026, 5, .05, 14))
inner = c.copy().flip(); inner.v = inner.v - c.normals() * .0022
hat('coif', 'hat', [c, inner.tint(.55), tube(edge, .0030, 6, .05, 120, closed=True), *ties], dyed('coif/hat', 'linen', WHITE))


# Straw, for the sun: a low crown, a wide brim that has been rained on, and a ribbon.
def straw(s, t):
    a = s * math.tau; ridge = .0011 * math.sin(t * 26 * math.pi)
    if t < .42:                                          # the brim, from its rim inward
        u = t / .42; base = r_head(a, BROW) + .0085; out = .125 * (1 - u); wave = .012 * math.sin(a * 2 + .6) + .006 * math.sin(a * 5 + 1)
        return on_head(a, base + out, BROW + .012 - (.014 + wave * .8) * (1 - u) ** 1.5 + ridge)
    u = (t - .42) / .58
    if u < .62:                                          # up the crown, which gets a little narrower
        w = u / .62; y = BROW + .006 + w * .078; return on_head(a, max(r_head(a, min(y, CROWN - .012)), r_head(a, 1.735) * (1 - .05 * w)) + .0085 + ridge, y)
    w = (u - .62) / .38; base = max(r_head(a, CROWN - .012), r_head(a, 1.735) * .95) + .0085
    return on_head(a, max(base * max(0, 1 - w) ** .8, .0004), BROW + .084 + .014 * math.sin(w * math.pi / 2) + ridge)
c = turned(straw, 80, 78, (5, 5)); inner = c.copy().flip(); inner.v = inner.v - c.normals() * .0030
hat('straw', 'hat', [c.tint(np.clip(1 + noise3(c.v, 30, 2, 3) * .22, .7, 1.2)), inner.tint(.62), tube([straw(s, 0) for s in np.linspace(0, 1, 81)[:-1]], .0032, 6, .05, 120, closed=True)], dyed('straw/hat', 'sackcloth', (.62, .44, .17)))
rib = lambda a, k: on_head(a, max(r_head(a, 1.735), r_head(a, BROW + .02)) + .0110 + .0012 * math.sin(k * math.pi), BROW + .010 + .022 * k)
band = turned(lambda s, t: rib(s * math.tau, t), 72, 4, (3, .1)); side_ = rib(1.9, .5); tails_ = [tube([side_, side_ + V([.018, .004, -.016]), side_ + V([.050, -.012, -.040]), side_ + V([.072, -.030, -.050 - .01 * k])], lambda t: .0045 + .002 * t, 5, .05, 14) for k in (0, 2)]
hat('straw', 'ribbon', [band, tube([side_ + V([0, -.010, 0]), side_ + V([.004, .0, 0]), side_ + V([0, .010, 0])], .007, 8, .1, 6), *tails_], dyed('straw/ribbon', 'wool', MADDER))


# A chaperon: a hood that somebody once put on the wrong way, and everybody followed. A thick roll, and its cloth falls over on one side.
def roll_(a, b):
    r0 = r_head(a, BROW + .012) + .0235; thick = .0235 * (1 + .10 * math.sin(a * 11 + b) + .05 * math.sin(a * 5 + 2)); return on_head(a, r0 + math.cos(b) * thick, BROW + .020 + .008 * math.sin(a + .8) + math.sin(b) * thick)
c = turned(lambda s, t: roll_(s * math.tau, -t * math.tau), 110, 14, (6, .5))


def comb_(s, t):
    """The loose end: gathered inside the roll, it rises a little, and falls over his right ear in folds."""
    a = s * math.tau; r0 = r_head(a, BROW + .03) + .014; up = math.sin(min(1, t * 1.25) * math.pi * .62); fan = 1 + .16 * math.sin(a * 9 + t * 3) * t
    q = on_head(a, r0 * (1 - .55 * t ** 1.2) * fan, BROW + .040 + .078 * up - .010 * t)
    lean = np.clip(t * 1.25 - .12, 0, 1) ** 1.35; q = q + V([-.118 * lean, -.068 * lean ** 2.2 + .012 * math.sin(a * 5) * lean, -.012 * lean])
    return q if t < .999 else q * 1.0
d = turned(comb_, 72, 22, (4, 1)); ends_ = d.v[-72:].mean(0); d.v[-72:] = ends_ + (d.v[-72:] - ends_) * .25; d.v = off_the_hair(d.v, .009); hat('chaperon', 'hat', [c, d.tint(np.clip(folds(d, 40), .5, 1.2))], dyed('chaperon/hat', 'wool', MADDER))
lir = [roll_(a, 1.2) + V([0, .004, 0]) for a in np.linspace(.5, 3.2, 12)]
hat('chaperon', 'tail', tube(lir, lambda t: .0100 - .003 * t, 8, .1, 40), dyed('chaperon/tail', 'wool', WALNUT))


# Felt as high as an acorn, blue, with a brim of lamb that is turned up all round.
def acorn(s, t):
    a = s * math.tau; b = t * math.pi / 2; high = .162; y = BROW + .004 + high * math.sin(b) ** .9
    r = max(r_head(a, BROW + .02) * max(0, math.cos(b)) ** .60, r_head(a, min(y, CROWN - .004)) * (1 if y < CROWN - .006 else .0)) + .0085; r = r if t < .80 else r * max(0, math.cos((t - .80) / .20 * math.pi / 2)) ** .6
    dent = .010 * math.exp(-((a - .5) / .5) ** 2 - ((t - .62) / .16) ** 2) + .008 * math.exp(-((a - 5.4) / .4) ** 2 - ((t - .60) / .16) ** 2)
    return on_head(a, max(r - dent, .0004), y) + V([.0, 0, -.020 * t ** 2])
c = turned(acorn, 72, 30, (3, 1)); c.v = calm(c.v, c.f, 2, .4); hat('acorn', 'hat', c.tint(np.clip(folds(c, 30), .6, 1.15)), dyed('acorn/hat', 'wool', WOAD))
brim = turned(lambda s, t: (lambda a, b: on_head(a, r_head(a, BROW + .012) + .0195 + math.cos(b) * .0125, BROW + .022 + math.sin(b) * (.0290 + .004 * math.sin(a * 2 + 1))))(s * math.tau, -t * math.tau), 110, 14, (5, .4)); brim.rough(.0040, 55, 3, 2).rough(.0022, 130, 2, 5)
hat('acorn', 'fur', brim.tint(np.clip(1 + noise3(brim.v, 60, 3, 4) * .5, .6, 1.2)), dyed('acorn/fur', 'feather', LAMB))

say('hats done')
# ================================================================ the cloak for rain: thick wool that has kept its fat, thrown back over the shoulders so that his hands are free
SIDES, RINGS = 90, 34
hull_all, _ = tree_of(robe_a.p, new_up.p, STRAPS.p, FILES['master']['fur'][0].p, body.copy().only((c_[:, 1] > 1.38) & (np.abs(c_[:, 0]) < .2)).p)
OPEN = .62                                               # half of what is open in front, as an angle


def cloak_():
    def flat(s, t):
        a = OPEN * (1 - .25 * t) + s * (math.tau - 2 * OPEN * (1 - .25 * t)); behind = (1 - math.cos(a)) / 2
        k = min(1, t / .30); y = 1.545 - .075 * k - max(0, t - .30) * (1.62 if behind > .1 else 1.2) * .85
        rx, rz = .095 + .235 * k + .02 * t, .085 + (.165 + .055 * behind) * k + .06 * t * behind
        return (math.sin(a) * rx, y, .010 + math.cos(a) * rz)
    p = sheet(SIDES, RINGS, flat, lambda s, t: (s * 3.2, t * 2.6)); p = p if p.normals()[91 * 20 + 45].dot(p.v[91 * 20 + 45] * [1, 0, 1]) > 0 else p.flip()
    s = rigid(p, 'spine_03'); held = (np.arange(len(p.v)) < 91 * 2).astype(float)
    wall = together(robe_a.copy().only(robe_a.p.v[:, 1] > .45), body.copy().only((c_[:, 1] > 1.36) & (np.abs(c_[:, 0]) < .22)))      # his first robe is the widest at the shoulders
    # He stands with his arms down while it falls.
    s.p.v = standing.put(s.p.v, s.w)
    fall(s, wall, standing, np.zeros(len(p.v)), held, frames=50, bend=5.0, heavy=.6, rub=10, thick=.010, apart=False, say=say)
    s.p.v = standing.back(calm(s.p.v, s.p.f, 3, .4, held), s.w)
    return s


cloak = dropped('cloak', cloak_); say('cloak fell')
g3 = cloak.p.v.reshape(RINGS + 1, SIDES + 1, 3).copy()
# Below the shoulder it stays behind his arms: nowhere wider than his back, so that no elbow goes through it.
wide_ = np.interp(g3[..., 1], [.30, .95, 1.22, 1.36, 1.60], [.300, .235, .215, .330, .40]); front_most = np.interp(g3[..., 1], [.30, 1.05, 1.24, 1.36, 1.60], [-.02, -.055, -.040, .20, .3])
g3[..., 0] = np.sign(g3[..., 0]) * np.minimum(np.abs(g3[..., 0]), wide_); g3[..., 2] = np.minimum(g3[..., 2], front_most)
for j in range(3, RINGS + 1):
    for i in range(SIDES + 1):
        q = g3[j, i]; spot, way, _, far = hull_all.find_nearest(Vector(q)); inside = (Vector(q) - spot).dot(way) < 0
        if inside or far < .012:
            g3[j, i] = V(spot) + V(way) * .012
g3 = np.stack([blurred(g3[..., k], 4) for k in range(3)], -1)
for j in range(3, RINGS + 1):
    for i in range(SIDES + 1):
        q = g3[j, i]; spot, way, _, far = hull_all.find_nearest(Vector(q)); inside = (Vector(q) - spot).dot(way) < 0
        if inside or far < .008:
            g3[j, i] = V(spot) + V(way) * .009
cloak.p.v = g3.reshape(-1, 3); idx = np.arange(len(cloak.p.v)).reshape(RINGS + 1, SIDES + 1)
ring = [int(i) for i in list(idx[0]) + list(idx[1:, -1]) + list(idx[-1, -2::-1]) + list(idx[-2:0:-1, 0])]
sheet_ = cloak.p.copy(); pieces = cloth_of(sheet_, .0050, ring); pieces[1].c *= .9
# The shoulders move it, and below them his back. The hem follows his legs a little.
sw = follow(cloak.p, skin_of('shoulders'), 10).w; y = cloak.p.v[:, 1]; chest = np.zeros(len(M.bones)); chest[M.bones.index('spine_03')] = 1
near = np.clip((1.36 - y) / .10, 0, 1)[:, None]; at_neck = np.clip((y - 1.47) / .04, 0, 1)[:, None]; k = np.maximum(near, at_neck); wq = sw * (1 - k) + chest * k
hipw = np.zeros((len(y), len(M.bones))); hipw[:, M.bones.index('pelvis')] = 1; k = np.clip((1.18 - y) / .30, 0, 1)[:, None]; wq = wq * (1 - k) + hipw * k
tmp = Skin.__new__(Skin); tmp.p, tmp.w = cloak.p, wq; swinging(tmp); g4 = tmp.w.reshape(RINGS + 1, SIDES + 1, -1)
for _ in range(6):
    g4 = np.concatenate([g4[:1], (g4[:-2] + g4[2:] + 2 * g4[1:-1]) / 4, g4[-1:]]); g4[:, 1:-1] = (g4[:, :-2] + g4[:, 2:] + 2 * g4[:, 1:-1]) / 4
wq = g4.reshape(-1, len(M.bones)); C = Skin.__new__(Skin); C.p = join(pieces); C.w = np.vstack([wq, wq, np.vstack([wq, wq])])
shaded(C.p, much=30, far=.05); C.p.c = .42 + .58 * C.p.c      # it is dark enough without black folds
# The hood, pushed back: it lies round the neck in thick rolls and hangs down between the shoulders. Its shape is that of the hood he has always worn, a little larger.
hood = skin_of('outfit/hood'); part_ = hood.parts(); size = {k: hood.p.v[part_ == k][:, 1].max() for k in set(part_)}
cowl = [k for k in size if hood.p.v[part_ == k][:, 1].max() > 1.545]
H = hood.copy().only(np.isin(part_, cowl)); H.p.v = V([0, 1.48, 0]) + (H.p.v - V([0, 1.48, 0])) * [1.05, 1.0, 1.06] + H.p.normals() * .004; H.p.c = np.ones_like(H.p.c) * H.p.c.mean(1, keepdims=True) / max(H.p.c.mean(), 1e-6)
say('cowl', len(H.p.v), H.p.v.min(0).round(3), H.p.v.max(0).round(3))
put('cloak', 'cloak', loose(together(C, H)), dyed('cloak/cloak', 'wool', (.092, .066, .046)))
# A clasp at the throat: two round plates and a chain.
z = float(H.p.v[(np.abs(H.p.v[:, 0]) < .05) & (np.abs(H.p.v[:, 1] - 1.462) < .02)][:, 2].max()); clasp = [lathe([(.0165, 0), (.0160, .0024), (.0105, .0042), (.0060, .0040), (.0001, .0062)], 18, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move((sx * .047, 1.448, z - .002)) for sx in (-1, 1)]
clasp += [tube([(-.040, 1.446, z), (0, 1.432, z + .004), (.040, 1.446, z)], .0022, 5, .1, 16)]
s = follow(join(clasp), H, 30); s.w[:] = s.w.mean(0); put('cloak', 'clasp', s, dyed('cloak/clasp', 'iron', BRASS))

# ================================================================ out
json.dump({'angles': ANGLES, 'heights': HEIGHTS, 'from': Y0, 'to': Y1, 'axis': AXIS, 'reach': {k: [int(round(x * 1000)) for x in np.nan_to_num(t).ravel()] for k, t in REACH.items()}, 'covers': COVERS, 'paint': MATERIAL}, open(f'{OUT}/wear.json', 'w'))
everything = {f'{file}/{part}': v for file, parts in FILES.items() for part, v in parts.items()}
say({k: sum(len(f) - 2 for f in s.p.f) for k, (s, _) in everything.items()})
made = into_blender({k: v for k, v in everything.items()}, rig, lambda m: False)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/wear.blend')
if QUICK:
    sys.exit()
for t in list(rig.animation_data.nla_tracks):
    rig.animation_data.nla_tracks.remove(t)
for file in FILES:
    if ONLY and file not in ONLY:
        continue
    bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True)
    for n, o in made.items():
        if n.startswith(f'{file}/'):
            o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{file}.raw.glb', use_selection=True, export_yup=True, export_animations=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_attributes=False, export_skins=True, export_morph=False, export_def_bones=False)
say('exported', sorted(FILES))
