"""
Rowan's shop, seen from the square: her cutting table stands in the opening, behind it are shelves with bolts of cloth, and beside it coats on their
stands and a rod full of ribbons. Round the corner are the dye vat, wool on poles, and the line across the East street. Used by village.py.
Positions come from src/world/square/plan.ts. The colours are the ones that woad, madder, weld and walnut really give.
"""
import math, random
import numpy as np
from corner import S, V, candle, join, lathe, mix, mnoise, noise3, put, ramp, rope, rows, sheet, smooth_profile, stone, take, tube
from mathutils import Vector
from room import Placed, bench, big, sack, small
import village as v

H, C = v.HOUSE['tailor'], v.P['CLOTH']
R = random.Random(88)
WARM = (.98, 1.0, .98)
OP, T = C['opening'], C['table']
MID = (H['z0'] + H['z1']) / 2
U = lambda z: z - MID
JET = .40
WOAD, PALE, MADDER, ROSE, WELD, WALNUT, GREEN, CREAM = (.050, .125, .30), (.20, .36, .52), (.46, .050, .030), (.62, .20, .15), (.78, .54, .075), (.17, .085, .042), (.050, .17, .095), (.84, .76, .60)
DYES = (WOAD, MADDER, WELD, WALNUT, GREEN, CREAM, PALE, ROSE)


def back_of(q, inner=.8, by=.003):
    """The other side of a cloth. It lies a little behind the first, or the two would fight for the same place."""
    p = q.copy(); p.v = p.v - q.normals() * by; return p.flip().tint(inner)


def both(material, q, inner=.8, by=.003):
    """Cloth has two sides."""
    S.add(material, q); return S.add(material, back_of(q, inner, by))


def bolt(at, long_, r_, tint, turn=0.0, seed=0, lift=1.0, fine=True):
    """Cloth on its roll: a flat spiral, with the last turn a little loose."""
    n, m, k_ = (26, 7, 5) if fine else (12, 2, 3)
    p = sheet(n, m, lambda s, t: ((t - .5) * long_, math.sin(s * math.tau) * r_ * .74 * lift * (1 + .03 * mnoise.noise(Vector((s * 5, t * 3, seed)))), math.cos(s * math.tau) * r_ * (1 + .04 * mnoise.noise(Vector((s * 6, t * 2, seed + 4))))), lambda s, t: (s * r_ * 9, t * long_ * 3), closed_u=True)
    p.flip() if p.normals()[n + 6].dot(p.v[n + 6] * V([0, 1, 1])) < 0 else None
    parts = [p.tint(V(tint)).tint(np.clip(1 + .22 * np.sin(np.arctan2(p.v[:, 1], p.v[:, 2])), .6, 1.2))]
    for e in (-1, 1):
        c = sheet(n, k_, lambda s, t: (e * long_ / 2, math.sin(s * math.tau) * r_ * .74 * lift * t, math.cos(s * math.tau) * r_ * t), lambda s, t: (s, t), closed_u=True); c.flip() if c.normals()[n * 2][0] * e < 0 else None
        ring = np.arange(len(c.v)) // n; parts.append(c.tint(V(tint)).tint(np.where(ring % 2, 1.05, .55)))
    if not fine:
        return S.add('bleached', join(parts).move(at, (0, turn, 0)))
    end = sheet(6, 4, lambda s, t: ((s - .5) * long_ * .98, r_ * .70 * lift - .02 * t - .06 * t * t, r_ * (.55 + .62 * t)), lambda s, t: (s * long_ * 3, t * .3)); end.flip() if end.normals()[16][1] < 0 else None; parts.append(end.tint(V(tint) * 1.08))
    return S.add('bleached', join(parts).move(at, (0, turn, 0)))


def coat(at, turn, tint, long_=1.05, belt=None, trim=None, sleeves='wide', seed=0, open_=.0):
    """A coat on its stand. Shoulders, folds that fall from a belt, and two sleeves that hang empty."""
    n = 78; top = 1.44; waves = 13

    def body(s, t):
        a = s * math.tau; y = top - t * long_; down = min(1, t * 6.5); shoulder = math.sin(down * math.pi / 2) ** .8
        wide, deep = .055 + .135 * shoulder, .050 + .062 * shoulder
        # The cloth lies over the arms of the stand: it falls a little from the neck to the shoulder.
        y -= .040 * abs(math.cos(a)) ** 1.5 * shoulder * (1 - .6 * min(1, t * 2.2))
        waist = 1 - .17 * math.exp(-((t - .40) / .11) ** 2) if belt else 1 - .05 * math.exp(-((t - .40) / .16) ** 2)
        flare = 1 + (.95 if belt else .60) * max(0, t - .38) ** 1.05
        deepens = min(1, max(0, t - (.41 if belt else .30)) * 2.2)
        fold = 1 + .085 * deepens * math.sin(a * waves + seed + .8 * math.sin(a * 2 + seed)) * (.7 + .3 * math.sin(a * 3 + seed * 2)) + .02 * mnoise.noise(Vector((math.cos(a) * 2, t * 3, seed)))
        return (math.cos(a) * wide * waist * flare * fold, y + (.010 * math.sin(a * 5 + seed) if t > .97 else 0), math.sin(a) * deep * waist * flare * fold)
    b = sheet(n, 26, body, lambda s, t: (s * 4, t * long_ * 3), closed_u=True); b.flip() if b.normals()[n * 12].dot(b.v[n * 12] * V([1, 0, 1])) < 0 else None
    ang = np.arctan2(b.v[:, 2] / .11, b.v[:, 0] / .19); b.tint(V(tint)).tint(np.clip(1 + .20 * np.sin(ang * waves + seed + .8 * np.sin(ang * 2 + seed)) * np.clip((top - b.v[:, 1]) / long_ - .40, 0, .5) * 2, .72, 1.2))
    parts = [('bleached', b), ('bleached', back_of(b, .45, .006))]
    for e in (-1, 1):
        r0, r1 = (.062, .098) if sleeves == 'wide' else (.056, .040)
        q = tube([(e * .120, top - .062, 0), (e * .182, top - .105, .004), (e * .222, top - .25, .012), (e * .236, top - .45, .022), (e * .232, top - (.68 if sleeves == 'wide' else .63), .036)], lambda t: (r0 * .82 + (r0 * .18) * min(1, t * 5) if t < .2 else mix(r0, r1, (t - .2) / .8)) * (1 + .035 * math.sin(t * 23 + seed)), 16, .2, 22, cap=False)
        q.v[:, 2] *= .82
        parts += [('bleached', q.tint(V(tint) * .97)), ('bleached', back_of(q, .4, .005))]
    if trim:                                             # an edge of lambskin down the front, round the neck and the hem
        for t0 in (0.985,):
            parts.append(('sackcloth', tube([body(i / 78, t0) for i in range(78)], .019, 6, .1, 156, closed=True).tint(V(trim))))
        parts.append(('sackcloth', tube([V(body(.25, t)) + V([0, 0, .006]) for t in np.linspace(.05, .97, 14)], .019, 7, .1, 40).tint(V(trim))))
        parts.append(('sackcloth', tube([V(body(i / 20, .035)) for i in range(20)], .021, 7, .1, 40, closed=True).tint(V(trim))))
    else:                                                # buttons, close together, as they wore them
        for i in range(11):
            p = V(body(.25, .07 + i * .034 * (1.0 / long_))); parts.append(('copper', lathe([(.0004, .008), (.008, .005), (.0095, .0), (.006, -.003)], 9).move((0, 0, 0), (math.pi / 2, 0, 0)).move(tuple(p + V([0, 0, .004]))).tint(1.0)))
    if belt:
        parts.append(('leather', tube([V(body(i / 30, .40)) * V([1.03, 1, 1.05]) for i in range(30)], .014, 6, .2, 60, closed=True).tint(V(belt))))
    parts.append(('table', tube([(0, .05, 0), (0, top + .16, 0)], .019, 9, .4, 4).tint(.9))); parts.append(('table', lathe(smooth_profile([(.0004, top + .30), (.035, top + .29), (.052, top + .23), (.040, top + .17), (.022, top + .13)], 10), 14, .2).tint(1.0)))
    for a in range(3):
        g = a * 2.094 + .5; parts.append(('table', tube([(0, .20, 0), (math.cos(g) * .15, .07, math.sin(g) * .15), (math.cos(g) * .25, .012, math.sin(g) * .25)], .017, 7, .4, 6).tint(.8)))
    for m, p in parts:
        S.add(m, p.move(at, (0, turn, 0)))


def hat(at, tint, kind, seed=0, turn=0.0):
    """Felt, in three shapes of the time."""
    if kind == 'round':
        pts = [(.128, .012), (.146, .030), (.140, .052), (.118, .050), (.112, .075), (.106, .125), (.080, .158), (.035, .170), (.0004, .171)]
    elif kind == 'brim':
        pts = [(.205, .016), (.212, .008), (.180, .010), (.112, .020), (.104, .040), (.098, .100), (.075, .138), (.034, .150), (.0004, .151)]
    else:
        pts = [(.112, .0), (.126, .020), (.118, .045), (.122, .090), (.150, .130), (.146, .160), (.095, .176), (.0004, .172)]
    p = lathe(smooth_profile(pts, 22), 26, .2, seed, .10); p.flip() if p.normals()[26 * 8].dot(p.v[26 * 8] * V([1, .3, 1])) < 0 else None
    S.add('wool', p.tint(V(tint)).move(at, (.06, turn, .05)))


def front():
    h = H; top = h['eaves']; F1 = 2.7; W = v.half(h, 'w'); door = U(h['door']['z']); dw, dh = .52, 2.06; a, b = U(OP['z0']), U(OP['z1'])
    with v.wall_of(h, 'w') as w:
        for x0, x1 in ((-W - .02, a - .12), (b + .12, door - dw - .16), (door + dw + .16, W + .02)):
            for y0_, y1_ in rows(0, .58, .18, .26):
                u = x0
                while u < x1 - .02:
                    k = min(R.uniform(.26, .5), x1 - u); k = x1 - u if x1 - (u + k) < .2 else k
                    s_ = stone((k - .014, y1_ - y0_ - .012, .28), (u + k / 2, (y0_ + y1_) / 2, -.09 + R.uniform(-.02, .02)), (0, R.uniform(-.03, .03), 0), cull=.16, step=.15); s_.tint(.60 + .40 * ramp(s_.v[:, 1], 0, .4)); u += k
            v.skin('masonry', x0, x1, 0, .62, step=.45, d=-.03, tint=(.72, .70, .66))
        v.skin('plaster', -W, W, .56, F1 + .16, tile=1.7, step=.24, tint=WARM, seed=81, holes=[(a, b, .4, OP['top']), (door - dw - .1, door + dw + .1, .4, dh + .1)])
        for x0, x1 in ((-W, a - .1), (b + .1, door - dw - .16), (door + dw + .16, W)):
            v.rail(x0, x1, .64, .15)
        for u in (-W + .1, door - dw - .10, door + dw + .10, W - .1):
            v.post(u, .64, F1 - .05)
        for u in (a - .08, b + .08):
            v.beam((.19, F1, .24), (u, F1 / 2, -.01), along='y', jag=.014, step=.22, radius=.03)
        v.beam((b - a + .5, .22, .26), ((a + b) / 2, OP['top'] + .11, .0), jag=.014, step=.2, radius=.034, shade=1.02)
        v.brace(W - .2, .9, door + dw + .26, 2.3)
        u = a + .02
        while u < b - .03:                               # linenfold: boards with a fold carved into each, as on a chest
            k = min(.232, b - u); S.add('table', v.block((k - .008, OP['sill'] - .06, .035), .006, .24, 1.0, 'b', R.randrange(9999), .003, along='y').move((u + k / 2, (OP['sill'] - .06) / 2 + .02, .0)).tint(R.uniform(.82, 1.0) * V([.84, .92, 1.0])))
            S.add('table', v.block((k * .34, OP['sill'] - .24, .02), .008, .24, 1.0, 'b', R.randrange(9999), .002, along='y').move((u + k / 2, OP['sill'] / 2 - .02, .026)).tint(.92 * V([.84, .92, 1.0]))); u += k
        for e in (-1, 1):
            v.beam((.16, dh + .1, .28), (door + e * (dw + .08), (dh + .1) / 2, -.01), along='y', jag=.012, step=.22, radius=.03)
        v.beam((2 * dw + .46, .19, .30), (door, dh + .13, .0), jag=.012, step=.2, radius=.03, shade=1.05)
        stone((1.36, .13, .50), (door, -.015, .20), radius=.035, jag=.008, step=.10, skip='d').tint(.92)
        u = -W + .1
        while u < W:                                      # joists under the floor that stands out
            v.beam((.12, .16, JET + .24), (u, F1 + .0, JET / 2), along='z', jag=.008, step=.2, radius=.02, skip='b'); u += .58
        q = sheet(10, 1, lambda s, t: (mix(-W, W, s), F1 + .08, mix(.02, -JET, t)), lambda s, t: (s * 6, t * .4)); q.flip() if q.normals()[4][1] > 0 else None; S.add('table', q.tint(.40).move((0, 0, JET)))
        for u in (-W + .1, a - .08, b + .08, W - .1):
            v.beam((.12, .60, .12), (u, F1 - .26, JET * .42), (.70, 0, 0), along='y', jag=.008, step=.2, radius=.02)
    up = dict(h, x0=h['x0'] - JET)
    with v.wall_of(up, 'w') as w:
        v.rail(-W, W, F1 + .15, .24, .18, .02); xs = (-1.95, 0, 1.95); lits = (.85, 1.0, .5)
        v.skin('plaster', -W, W, F1 + .08, top + .2, tile=1.7, step=.26, tint=WARM, seed=83, foot=0, holes=[(u - .42, u + .42, F1 + .78, F1 + 1.70) for u in xs])
        for i, u in enumerate(xs):
            v.window(w, u, F1 + 1.24, .84, .92, lits[i], hours=(.75, .9, .4)[i])
        for u in (-W + .1, -.98, .98, W - .1):
            v.post(u, F1 + .26, top + .02)
        v.rail(-W, W, top, .20, .16, .05); v.rail(-W, W, F1 + .64, .12, .12, .035)
        for x0, x1 in ((-W + .12, -2.46), (W - .12, 2.46), (-.92, -.52), (.92, .52), (-1.04, -1.44), (1.04, 1.44)):
            v.brace(x0, F1 + .72, x1, top - .14, .11)
    v.gable_wall(up, 'w', top, tint=WARM, near=True, holes=((0, top + 1.35, .72, .84, .8),), seed=84, step=.4)
    v.roof(up['x0'], up['x1'], up['z0'], up['z1'], top, h['ridge'], 'x', 'shingle', over=.50, gable=.42, seed=85)
    for side, seed in (('n', 86), ('s', 87)):            # along the street, and beside the vat
        W = v.half(up, side); near = side == 'n'
        with v.wall_of(up, side) as w:
            st = .4 if near else .9
            v.skin('masonry', -W, W, 0, .72, tile=1.8, step=st, rough=.03, seed=seed); v.skin('plaster', -W, W, .68, top + .05, tile=1.8, step=st, tint=WARM, seed=seed + 1, foot=.2)
            for u in np.linspace(-W + .1, W - .1, 5):
                v.post(u, .72, top - .16, .17, step=.7)
            v.rail(-W, W, .78, .15, step=.7); v.rail(-W, W, F1 + .06, .2, step=.7); v.rail(-W, W, top - .18, .18, step=.7)
            for i, u in enumerate((-1.7, .15, 1.75)):
                if near:
                    v.window(w, u, 1.6, .70, .82, (.8, .6, .4)[i], near=False, hours=.6, deep=v.ON)
                v.window(w, u, F1 + 1.2, .74, .86, (.5, .8, .3)[i], near=False, hours=(.3, .6, .8)[i], deep=v.ON)
            for e in (-1, 1):
                v.brace(e * (W - .2), F1 + .2, e * (W - 1.1), top - .3, .12, step=.7)
    v.gable_wall(h, 'e', top, tint=WARM, near=False, seed=89, step=1.0)


def inside():
    x0, x1, z0, z1, top = H['x0'] + .16, 17.0, H['z0'] + .22, 19.7, 2.66
    for i, ((ax, az), (bx, bz)) in enumerate((((x1, z0), (x1, z1)), ((x0, z0), (x1, z0)), ((x1, z1), (x0, z1)))):
        L = math.hypot(bx - ax, bz - az); n = round(L / .5)
        q = sheet(n, 5, lambda s, t: (mix(ax, bx, s), t * (top + .06), mix(az, bz, s)), lambda s, t: (s * L / 1.7, t * top / 1.7)); mid = V([(x0 + x1) / 2, 1.3, (z0 + z1) / 2]); q.flip() if q.normals()[n + 3].dot(mid - q.v[n + 3]) < 0 else None
        S.add('plaster', q.tint(V([1.0, .93, .82])).tint(1 - .3 * ramp(q.v[:, 1], 1.7, 2.7)))
    for k in range(12):
        zz = mix(z0, z1, (k + .5) / 12); S.add('table', v.block((x1 - x0 + .2, .04, (z1 - z0) / 12 - .008), .006, .5, 1.0, 'd', 800 + k, .003).move(((x0 + x1) / 2, .02, zz)).tint(R.uniform(.66, .9)))
    ceil = sheet(6, 8, lambda s, t: (mix(x0, x1, s), top, mix(z0, z1, t)), lambda s, t: (s * 3, t * 4)); ceil.flip() if ceil.normals()[20][1] > 0 else None; S.add('table', ceil.tint(.34))
    for z in np.linspace(z0 + .4, z1 - .4, 5):
        v.beam((x1 - x0, .17, .15), ((x0 + x1) / 2, top - .10, z), jag=.01, step=.4, radius=.02, shade=.55)
    # The shelves, from the floor to the beams, and on them all the colours she has.
    K = C['shelves']; x, a, b = K['x'], K['z0'], K['z1']; q = random.Random(9)
    for z in np.linspace(a, b, 4):
        v.beam((.36, 2.34, .045), (x, 1.17, z), along='y', jag=.004, step=.4, radius=.008, shade=.8)
    ys = (.16, .62, 1.06, 1.48, 1.88)
    for j, y in enumerate(ys):
        S.add('table', v.block((.40, .03, b - a), .005, .4, .9, '', 820 + j, .003, along='z').move((x, y, (a + b) / 2)).tint(.78))
        for c in range(3):
            z = mix(a, b, (c + .5) / 3); wide = (b - a) / 3 - .10; high = (ys[j + 1] - y if j < 4 else .46) - .06
            r_ = .083; tints = [DYES[(j * 3 + c * 5 + k) % len(DYES)] for k in range(5)]
            for k, (dz, dy) in enumerate(((-.27, 0), (-.09, 0), (.09, 0), (.27, 0), (-.18, 1), (.0, 1), (.18, 1))):
                if dy and high < .30 and q.random() < .3:
                    continue
                # They lie with their ends to the front, or along the shelf.
                bolt((x - .02 + q.uniform(-.03, .02), y + .016 + r_ * .74 + dy * r_ * 1.36, z + dz * wide / .74), .36, r_ * q.uniform(.9, 1.04), tints[k % 5], q.uniform(-.05, .05), q.randrange(99), fine=False)
    for z, t in ((15.0, WOAD), (15.62, WELD), (16.3, MADDER), (16.95, GREEN)):      # and a few on top, along the shelf
        bolt((x, 2.40, z), .56, .075, t, math.pi / 2, int(z * 10), fine=False)
    # A stand with the coat that somebody will fetch tomorrow, hats on pegs, a mirror of polished brass.
    coat((15.55, 0, 18.85), -2.2, WOAD, 1.12, belt=(.5, .36, .24), trim=(.92, .88, .8), seed=4)
    v.beam((.06, .10, 1.5), (x1 - .04, 1.78, 18.35), along='z', jag=.005, step=.3, radius=.012)
    for i, (z, t, k) in enumerate(((17.8, WALNUT, 'round'), (18.25, WELD, 'brim'), (18.7, MADDER, 'tall'))):
        hat((x1 - .20, 1.70, z), V(t) * 1.6, k, i); S.add('table', tube([(x1 - .04, 1.78, z), (x1 - .18, 1.80, z)], .010, 6, .2, 3))
    S.add('copper', lathe([(.0004, 0), (.19, .004), (.21, .012), (.22, .004)], 30, .3).move((0, 0, 0), (0, 0, math.pi / 2)).move((16.94, 1.45, 14.95), (0, .0, 0)).tint(1.15))
    v.INSIDE.append(('lamps', (15.0, 2.05, 16.2), 22, .06)); v.INSIDE.append(('lamps', (15.6, 1.9, 18.3), 10, .06))
    lamp_ = small('wooden_lantern_01', 'wooden_lantern_01', tris=900); put(lamp_, (15.0, 1.98, 16.2), (0, .3, 0), .8, .8, 'props2')
    stool = small('wooden_stool_02', tris=700); put(stool, (15.35, .04, 14.75), (0, .4, 0), .95, .9, 'props2')


def table():
    """Where she cuts. The cloth for the next coat lies on it, marked with chalk."""
    x, z, w, d, top = T['x'], T['z'], T['w'], T['d'], T['top']
    with Placed((x, 0, z), math.pi / 2):
        bench(2 * d, 2 * w, top, 83, boards=4, shelf_y=.24, shade=1.06)
    # A length of woad blue over most of it: it hangs down in front, and lies in two folds at one end.
    def cloth(s, t):
        a = (s - .5) * 1.34; b = (t - .56) * 1.24; edge = w + .012; over = max(0, abs(b) - edge)
        fold = .016 * max(0, math.sin((s - .82) * 26)) * (s > .82)
        y = top + .006 + .003 * mnoise.noise(Vector((s * 9, t * 9, 0))) + fold - over * (1 if over else 0)
        return (x + max(-edge - .004 - .012 * abs(math.sin(s * 14)) * min(1, over * 8), b), y, z + .28 + a)
    q = sheet(34, 34, cloth, lambda s, t: (s * 4, t * 4)); q.flip() if q.normals()[34 * 20 + 9][1] < 0 else None; both('bleached', q.tint(V(WOAD)))
    chalk = lambda pts: S.add('bleached', tube([(x + px, top + .0105, z + .28 + pz) for px, pz in pts], .0022, 4, .1, len(pts) * 5, cap=False).tint(V([.95, .94, .88])))
    chalk([(-.36, -.42), (-.30, -.10), (-.34, .22), (-.05, .26), (.10, .20), (.14, -.05), (.06, -.38), (-.36, -.42)]); chalk([(.22, -.40), (.40, -.36), (.42, .10), (.26, .16), (.22, -.40)])
    # Weights of lead, chalk, a yardstick with notches, a pincushion, thread on spools, a pattern of paper.
    for a, b in ((-.40, -.30), (.30, .34), (-.38, .62)):
        S.add('iron', lathe([(.0004, .034), (.012, .034), (.014, .026), (.028, .022), (.031, .0)], 14).move((x + a, top + .008, z + .28 + b)).tint(.85))
    S.add('table', v.block((.026, .008, .92), .002, .2, .5, '', 7, .0005, along='z').move((x + .33, top + .011, z - .34), (0, .10, 0)).tint(1.35))
    cushion = lathe(smooth_profile([(.0004, .0), (.040, .002), (.046, .020), (.034, .042), (.0004, .048)], 12), 18, .1); S.add('bleached', cushion.tint(V(MADDER)).move((x - .16, top + .002, z - .72)))
    q2 = random.Random(6)
    for i in range(16):
        a, e = q2.uniform(0, 6.28), q2.uniform(.2, 1.25); way = V([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)]); o = V([x - .16, top + .024, z - .72]) + way * .026; S.add('iron', tube([o, o + way * .032], .0009, 4, .1, 1).tint(1.3)); S.add('clay', lathe([(.0004, -.003), (.003, 0), (.0004, .003)], 6).move(tuple(o + way * .033)).tint(V([1.2, 1.1, .8])))
    for i, t in enumerate((WOAD, WELD, MADDER, GREEN, CREAM, WALNUT, ROSE)):
        a = .02 + (i % 4) * .062; b = -.98 + (i // 4) * .075; S.add('table', lathe([(.0004, 0), (.022, 0), (.022, .006), (.008, .010), (.008, .046), (.022, .050), (.022, .056), (.0004, .056)], 12).move((x - .30 + a, top, z + b)).tint(1.1)); S.add('bleached', lathe([(.009, .009), (.019, .012), (.020, .028), (.019, .044), (.009, .047)], 14, .05).move((x - .30 + a, top, z + b)).tint(V(t)))
    p = sheet(8, 10, lambda s, t: (x + .12 + (s - .5) * .26 * (1 - .4 * t), top + .004 + .010 * math.sin(s * 5) * t, z - .84 + (t - .5) * .34), lambda s, t: (s, t)); p.flip() if p.normals()[30][1] < 0 else None; S.add('linen', p.tint(V([1.0, .95, .80])))
    bolt((x + .30, top + .062, z + .94), .74, .080, MADDER, .05, 41); bolt((x + .10, top + .058, z + 1.06), .66, .074, WELD, -.10, 42)
    basket = take('wicker_basket_02', 'wicker_basket_02_base', tris=900); put(basket, (x - .02, .27, z - .55), (0, 1, 0), 1.7, V([.86, .8, .7])); rim = .27 + float(basket.v[:, 1].max()) * 1.7
    for i in range(9):                                    # balls of wool
        a, t = q2.uniform(0, 6.28), math.sqrt(q2.random()) * .11; b_ = lathe(smooth_profile([(.0004, -.045), (.034, -.030), (.045, 0), (.034, .030), (.0004, .045)], 10), 12, .06, i, .1); S.add('sackcloth', b_.move((x - .02 + math.cos(a) * t, rim + .02 * (1 - t / .11), z - .55 + math.sin(a) * t), (i, i * 2, 0)).tint(V(DYES[i % len(DYES)]) * 1.9))
    for i in range(5):                                    # what waits below the table
        bolt((x, .27 + .062 + (.115 if i > 2 else 0), z + .02 + .20 * (i if i < 3 else i - 2.5)), .74, .080, DYES[(i * 3 + 1) % 8], 0, 60 + i, fine=False)
    # The rod with ribbons, across one end of the opening.
    S.add('table', tube([(13.70, 2.24, OP['z0'] + .03), (13.70, 2.24, OP['z0'] + .92)], .012, 7, .3, 3)); q3 = random.Random(4)
    for i in range(15):
        zz = OP['z0'] + .08 + i * .055; long_ = q3.uniform(.55, 1.0); t = DYES[(i * 3) % 8]; ph = q3.uniform(0, 6)
        for e in (-1, 1):
            r_ = sheet(1, 14, lambda s, u: (13.70 + e * .013 + .010 * math.sin(u * 7 + ph) * u, 2.252 - u * long_ * (1 if e < 0 else .82), zz + (s - .5) * .022 + .012 * math.sin(u * 5 + ph) * u), lambda s, u: (s * .1, u)); both('bleached', r_.tint(V(t) * 1.1), .9, .0008)


def sides():
    """The coats outside, her bench, the vat, and the wool."""
    A, B = C['stands']; coat((A['x'], 0, A['z']), -1.35, MADDER, 1.16, belt=(.42, .30, .2), trim=(.95, .92, .84), seed=1); coat((B['x'], 0, B['z']), -1.70, WELD, .80, belt=(.5, .36, .24), sleeves='narrow', seed=2)
    hat((A['x'], 1.655, A['z']), V(WALNUT) * 1.5, 'brim', 5, -1.3); hat((B['x'], 1.640, B['z']), V(GREEN) * 1.6, 'round', 6, -1.6)
    s = C['seat']
    with Placed((s['x'], 0, s['z']), math.pi / 2):
        bench(2 * s['w'] + .12, .32, s['top'], 84, boards=2, stretcher=False, shade=1.0)
    v.lamp(v.P['LANTERNS'][8], (13.30, 2.60, v.P['LANTERNS'][8][2])); v.sign(5, (12.70, 3.00, 17.55), 0, (13.18, 3.44, 17.55), 'x')
    # The vat: staves and three hoops, a fire hole below, and in it the blue that will not come.
    k = C['vat']; x, z, r_, top = k['x'], k['z'], k['r'], k['top']; n = 18
    for i in range(n):
        a = (i + .5) / n * math.tau; S.add('table', v.block((.158, top, .035), .006, .3, 1.0, '', 840 + i, .003, along='y').move((x + math.cos(a) * r_, top / 2 + R.uniform(-.008, .008), z + math.sin(a) * r_), (0, math.pi / 2 - a, 0)).tint(R.uniform(.55, .75) * V([.80, .92, 1.15])))
    for y in (.12, .46, .74):
        S.add('iron', tube([(x + math.cos(a) * (r_ + .022), y, z + math.sin(a) * (r_ + .022)) for a in np.linspace(0, math.tau, 25)[:-1]], .012, 5, .3, 48, closed=True).tint(.55))
    S.add('water', lathe([(.0004, 0), (r_ - .02, 0)], 26, .5).move((x, top - .10, z)).tint(V([.12, .40, 1.0]))); S.add('table', tube([(x - .16, top - .12, z + .1), (x + .30, top + .62, z - .24)], .016, 7, .4, 4).tint(V([.6, .8, 1.2])))
    S.add('table', v.block((.10, .30, .03), .01, .1, .6, '', 5, .002).move((x - .22, top - .22, z + .14), (0, .5, .5)).tint(.5))
    q = random.Random(12); tub = lathe(smooth_profile([(.0004, .03), (.20, .02), (.235, .26), (.25, .27), (.225, .25), (.19, .06), (.0004, .05)], 14), 20, .4, 3, .03); S.add('table', tub.move((13.62, 0, 21.36)).tint(.8)); S.add('water', lathe([(.0004, 0), (.215, 0)], 20, .4).move((13.62, .20, 21.36)).tint(V([.9, .35, .3])))
    basket = small('wicker_basket_01', tris=900); put(basket, (13.66, 0, 20.24), (0, .6, 0), 1.35, V([.85, .8, .7]), 'props2')
    for i in range(8):
        a = q.uniform(0, 6.28); v.card((13.66 + math.cos(a) * .08, .16, 20.24 + math.sin(a) * .08), .26, .30, q.uniform(0, 3), q.uniform(-.6, .6), 'broad', q.uniform(.8, 1.1))
    # Poles with wool that drips, each hank twice round the pole. Behind them a hurdle, so that no goat eats the blue.
    p = C['poles']; x, y = p['x'], p['y']
    for zz in (p['z0'] + .03, p['z1'] - .06):
        v.beam((.08, y + .16, .08), (x, (y + .16) / 2, zz), along='y', jag=.007, step=.3, radius=.014)
    S.add('table', tube([(x, y, p['z0']), (x, y + .01, (p['z0'] + p['z1']) / 2), (x, y, p['z1'])], .019, 8, .4, 8)); q = random.Random(7)
    for i, t in enumerate((WOAD, WOAD, PALE, MADDER, ROSE, WELD, WELD, GREEN, WALNUT, MADDER, WOAD)):
        zz = mix(p['z0'] + .16, p['z1'] - .18, i / 10); long_ = q.uniform(.42, .54)
        for j in range(5):                                # the strands of one hank
            o = (j - 2) * .0115; l = long_ + q.uniform(-.02, .02); S.add('sackcloth', tube([(x - .022 + o * .3, y + .012, zz + o), (x - .040, y - l * .4, zz + o * 1.4 + q.uniform(-.006, .006)), (x - .020, y - l, zz + o * 1.1), (x + .020, y - l, zz + o * 1.1), (x + .040, y - l * .4, zz + o * 1.4), (x + .022, y + .012, zz + o), (x, y + .030, zz + o)], .0092, 5, .05, 16, closed=True).tint(V(t) * q.uniform(1.6, 2.2)))
    xx = 14.92
    for i in range(12):
        yy = .10 + i * .10; e = (-1) ** i; S.add('bark', tube([(xx + e * .045 * math.cos(t * 2.3 / .5 * math.pi), yy + .015 * math.sin(t * 9 + i), 19.95 + t * 2.3) for t in np.linspace(0, 1, 20)], .019, 5, .3, 30).tint(1.0))
    for zz in np.linspace(20.0, 22.1, 5):
        v.beam((.06, 1.40, .06), (xx, .66, zz), along='y', jag=.007, step=.3, radius=.012)
    # Hooks and the rope of the line across the street. What hangs on it is a part that moves.
    L = C['line']; x, y = L['x'], L['y']
    for zz, e in ((L['z0'], 1), (L['z1'], -1)):
        S.add('iron', tube([(x, y + .10, zz - e * .06), (x, y + .11, zz + e * .07), (x, y + .06, zz + e * .10), (x, y + .02, zz + e * .07)], .009, 6, .2, 12).tint(.6))
    rope([(x, y + .04 - .06 * math.sin(t * math.pi), mix(L['z0'] + .08, L['z1'] - .08, t)) for t in np.linspace(0, 1, 11)], .008, turns=40, steps=30)
    put(small('wicker_basket_01', tris=900), (15.30, 0, 13.30), (0, .4, 0), 1.45, V([.86, .8, .7]), 'props2')
    for i in range(3):
        q_ = sheet(8, 8, lambda s, t: (15.30 + (s - .5) * .32, .22 + .05 * mnoise.noise(Vector((s * 4, t * 4, i))) + .03 * i, 13.30 + (t - .5) * .30), lambda s, t: (s, t)); q_.flip() if q_.normals()[40][1] < 0 else None; S.add('bleached', q_.tint(V((CREAM, WOAD, MADDER)[i])))


def hanging(wide, tall, tint, seed, thick=.012):
    """A cloth over a line: the front, the back, and the fold on top. 0 is the middle of the line. It hangs in soft waves, and the game moves it."""
    parts = []
    for e, l in ((-1, tall), (1, tall * .82)):
        q = sheet(30, 14, lambda s, t: (e * (thick * .6 + .022 * t) + (.034 * math.sin(s * 11 + seed + t * .9) + .012 * math.sin(s * 23 + seed * 2)) * min(1, .25 + t), .012 * (1 - t) - l * t - .035 * math.sin(s * math.pi) * (1 - t) ** 3 + .012 * math.sin(s * 11 + seed) * (t > .99), (s - .5) * wide * (1 - .06 * t)), lambda s, t: (s * 3, t * 5)); q.flip() if q.normals()[60][0] * e < 0 else None
        q.tint(V(tint)).tint(np.clip(1 + .13 * np.sin((q.v[:, 2] / wide + .5) * 11 + seed + 1.3), .8, 1.15)).tint(1 + .10 * ramp(q.v[:, 1], -l * .5, -l)); parts += [q, back_of(q, .86)]
    return join(parts)


def peg(at):
    return v.block((.030, .085, .014), .003, .05, .3, '', int(at[2] * 100) % 97, .0006, along='y').move(at).tint(1.35)


def parts():
    """What moves: the shutters, the cloth on the line, a wet cloth in her hands, her shears, her needle, and what she sews."""
    out = v.shutters('cloth', OP, (.80, .90, 1.0), 860)
    sag = lambda z: .04 - .06 * math.cos(z / 2.84 * math.pi)
    lay = [(-.98, .82, 1.50, WOAD, 1), (.94, .86, 1.34, WELD, 3)]
    out['drying'] = {'flutter': [hanging(w, t, c, s).move((0, sag(z), z)) for z, w, t, c, s in lay], 'table': [peg((0, sag(z) + .012, z + e * w * .40)) for z, w, t, c, s in lay for e in (-1, 1)]}
    out['drying_new'] = {'flutter': [hanging(.84, 1.46, MADDER, 2).move((0, sag(-.03), -.03))], 'table': [peg((0, sag(0) + .012, e * .34 - .03)) for e in (-1, 1)]}
    # The wet cloth, held by two corners: 0 is between her hands, it hangs down.
    wet = sheet(12, 14, lambda s, t: ((s - .5) * .62 * (1 - .10 * t), -.70 * t - .05 * math.sin(s * math.pi) * (1 - t), .035 * math.sin(s * 8) * (.3 + t)), lambda s, t: (s * 2, t * 2.4)); wet.flip() if wet.normals()[60][2] < 0 else None
    out['wet'] = {'bleached': [wet.tint(V(MADDER)), back_of(wet, .85)]}
    # Shears of one piece of steel. The hand closes round the bow at 0, the blades point along z. Two halves, that the game turns against each other.
    def blade(e):
        b_ = sheet(1, 12, lambda s, t: ((e * (.0050 + .012 * (1 - t) ** .5 * s)) , e * .0018, .055 + .155 * t), lambda s, t: (s * .1, t)); edge = join([b_, b_.copy().flip().move((0, e * .0018, 0))])
        arm = tube([(e * .010, 0, .06), (e * .020, 0, .01), (e * .024, 0, -.045), (e * .012, 0, -.078), (0, 0, -.086)], lambda t: .0046, 7, .2, 14); return [edge.tint(1.1), arm.tint(.9)]
    out['shears_a'] = {'iron': blade(-1)}; out['shears_b'] = {'iron': blade(1)}
    # What she sews: a sleeve in her lap and up before her eyes. 0 is where her left hand holds it.
    q = sheet(12, 12, lambda s, t: ((s - .5) * (.20 + .10 * t), -.02 - .30 * t + .030 * math.sin(s * 7 + t * 2), .05 * math.sin(t * 3) + .025 * math.cos(s * 9)), lambda s, t: (s, t)); q.flip() if q.normals()[60][2] < 0 else None
    out['seam'] = {'bleached': [q.tint(V(WOAD)), back_of(q, .8)]}
    out['needle'] = {'iron': [tube([(0, 0, -.028), (0, 0, .020)], lambda t: .0011 * (1.1 - t), 5, .1, 2).tint(1.4)], 'bleached': [tube([(0, 0, -.026), (.010, -.03, -.05), (.004, -.09, -.06)], .0008, 4, .05, 8, cap=False).tint(V(CREAM))]}
    # A bolt that she carries to the shelf.
    b_ = bolt((0, 0, 0), .62, .078, GREEN, 0, 91); S.parts['bleached'].pop(); out['bolt'] = {'bleached': [b_]}
    return out


def build():
    front(); inside(); table(); sides()
