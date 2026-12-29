"""
Marta's inn, seen from the square: the open door under the upper floor, the sign with the duck, barrels on their rack, a small table with honey and wax,
and two long tables outside, where somebody has just got up. Used by village.py. Positions come from src/world/square/plan.ts.
"""
import math, random
import numpy as np
from corner import S, V, candle, join, lathe, mix, mnoise, noise3, put, ramp, rope, rows, sheet, smooth_profile, stone, take, tube
from mathutils import Vector
from herbalist import alcove, hearth_glow
from room import Placed, bench, big, sack, small
import village as v

H, I = v.HOUSE['inn'], v.P['INN']
R = random.Random(52)
WARM = (1.18, 1.00, .72)


def front():
    h, J = H, I['jetty']; F1, top = 2.86, h['eaves']; W = v.half(h, 'n'); mid = (h['x0'] + h['x1']) / 2
    U = lambda x: mid - x                                 # seen from outside, east is on the left
    du = U(h['door']['x']); dw, dh = .70, 2.26
    with v.wall_of(h, 'n') as w:
        wins = [(U(7.55), 1.52, 1.10, .92, 1.0), (U(12.55), 1.52, 1.10, .92, 1.0), (U(14.35), 1.52, .74, .86, .8)]
        holes = [(du - dw - .1, du + dw + .1, 0, dh + .1)] + [(u - a / 2, u + a / 2, y - b / 2, y + b / 2) for u, y, a, b, _ in wins]
        v.skin('masonry', -W, W, 0, F1 + .16, tile=1.9, step=.24, rough=.035, seed=51, holes=holes, tint=(1.04, .98, .90))
        for a in (-1, 1):                                 # corners of dressed stone
            for i, (y0_, y1_) in enumerate(rows(0, F1, .30, .40)):
                k = .52 if i % 2 else .36; stone((k, y1_ - y0_ - .012, .26), (a * (W - k / 2 + .02), (y0_ + y1_) / 2, -.06), skip='b', step=.2).tint(.98)
        for i, (u, y, a, b, lit) in enumerate(wins):
            v.window(w, u, y, a, b, lit, hours=.93 - .05 * i, deep=.16, shutters=i < 2); stone((a + .34, .10, .28), (u, y - b / 2 - .08, .02), skip='b', step=.14); v.beam((a + .44, .19, .2), (u, y + b / 2 + .15, .0), jag=.01, step=.2, radius=.028)
        for a in (-1, 1):
            v.beam((.20, dh + .1, .30), (du + a * (dw + .09), (dh + .1) / 2, -.01), along='y', jag=.012, step=.22, radius=.032)
        v.beam((2 * dw + .6, .24, .32), (du, dh + .16, .0), jag=.014, step=.2, radius=.034, shade=1.05)
        stone((1.9, .14, .60), (du, -.012, .22), radius=.035, jag=.008, step=.10, skip='d').tint(.94); stone((1.4, .06, .5), (du + .1, -.012, .78), radius=.03, jag=.01, step=.12, skip='d').tint(.86)
        u = -W + .1
        while u < W:                                      # joists under the floor that stands out
            v.beam((.14, .18, J + .26), (u, F1 + .02, J / 2), along='z', jag=.008, step=.2, radius=.02, skip='b'); u += .60
        for a in (-W + .3, du - 1.25, du + 1.25, W - .3, U(12.55) - .98):
            v.beam((.13, .86, .13), (a, F1 - .34, J * .44), (.72, 0, 0), along='y', jag=.008, step=.2, radius=.02)
    up = dict(h, z0=h['z0'] - J)
    with v.wall_of(up, 'n') as w:
        v.rail(-W, W, F1 + .16, .24, .18, .02)
        xs = (-3.55, -1.78, 0, 1.78, 3.55); lits = (.8, .5, 1.0, .9, .4)
        v.skin('plaster', -W, W, F1 + .1, top + .2, tile=1.7, step=.26, tint=WARM, seed=53, foot=0, holes=[(u - .42, u + .42, F1 + .86, F1 + 1.80) for u in xs])
        for i, u in enumerate(xs):
            v.window(w, u, F1 + 1.33, .84, .94, lits[i], hours=(.7, .4, .85, .6, .3)[i])
        for u in (-W + .1, -2.66, -.89, .89, 2.66, W - .1):
            v.post(u, F1 + .26, top + .02)
        v.rail(-W, W, top, .20, .16, .05); v.rail(-W, W, F1 + .72, .12, .12, .035)
        for a, b in ((-W + .1, -3.98 + .02), (W - .1, 3.96), (-2.60, -2.24), (2.60, 2.24), (-.84, -.46), (.84, .46)):
            v.brace(a, F1 + .80, b, top - .14, .11)
        q = sheet(14, 1, lambda s, t: (mix(-W, W, s), F1 + .10, mix(.02, -J, t)), lambda s, t: (s * 7, t * .5)); q.flip() if q.normals()[4][1] > 0 else None; S.add('table', q.tint(.42))
        for i, u in enumerate((-1.78, 1.78)):             # boxes with flowers below two of the windows
            S.add('table', v.block((.92, .16, .18), .008, .3, .9, '', 540 + i, .004).move((u, F1 + .80, .20)).tint(.7))
            for k in range(6):
                v.tuft((u - .38 + k * .15, F1 + .84, .20), .24, .28, ('daisy', 'lavender', 'leaf')[k % 3], 2, R.uniform(.9, 1.1))
    x, z = h['door']['x'], h['z0']
    alcove(x, z + .12, 1, 2 * dw, dh, 2.1, (1.05, 1.46, 1.86), 950)
    hearth_glow(x - .70, .28, z + 1.85, 1, 34, 740); v.INSIDE.append(('lamps', (x + .30, 1.95, z + 1.0), 16, .06))
    bar = v.block((1.5, .08, .42), .012, .3, 1.0, '', 555, .004).move((x + .35, 1.02, z + 1.38)); S.add('table', bar.tint(1.05)); S.add('table', v.block((1.46, .98, .05), .008, .4, 1.0, '', 556, .004, along='y').move((x + .35, .50, z + 1.20)).tint(.7))
    for i in range(5):
        mug((x - .20 + i * .20, 1.06, z + 1.34 + .06 * (i % 2)), R.uniform(0, 6))
    for side in 'we':
        with v.wall_of(h, side) as w:
            D = v.half(h, side); v.skin('masonry', -D, D, 0, F1, tile=1.9, step=.5, rough=.035, seed=57)
            s_ = -1 if side == 'e' else 1                 # the sides reach as far out as the front does
            lo, hi = (-D - (J if side == 'e' else 0) * 0, D) if False else (-D - (J if side == 'w' else 0), D + (J if side == 'e' else 0))
            v.skin('plaster', lo, hi, F1, top + .1, tile=1.8, step=.5, tint=WARM, seed=58, foot=0)
            for u in np.linspace(lo + .1, hi - .1, 5):
                v.post(u, F1 + .1, top, .17, step=.8)
            v.rail(lo, hi, F1 + .1, .2, step=.8); v.rail(lo, hi, top - .02, .18, step=.8)
            if side == 'w':
                v.window(w, .6, 1.5, .8, .85, .7, near=False, hours=.8, deep=v.ON); v.window(w, -.9, F1 + 1.3, .78, .88, .6, near=False, hours=.5, deep=v.ON); v.window(w, 1.8, F1 + 1.3, .78, .88, .3, near=False, hours=.35, deep=v.ON)
    for side in 'we':
        v.gable_wall(up, side, top, tint=WARM, near=False, holes=((0, 7.2, .7, .8, .6),), seed=59, step=.6)
    v.roof(up['x0'], up['x1'], up['z0'], up['z1'], top, h['ridge'], 'x', 'tile', over=.46, gable=.34, seed=54)
    v.sign(3, (8.55, 2.42, h['z0'] - J - .62), v.EAST_, (8.55, 2.84, h['z0'] - J + .04), 'z')
    for k, hook in ((3, (8.42, 2.74, h['z0'] - J + .02)), (6, (10.72, 2.74, h['z0'] - J + .02))):
        v.lamp(v.P['LANTERNS'][k], hook)
    v.ivy([(14.9, y_, h['z0'] - .08) for y_ in np.linspace(.1, 2.7, 9)], .45, 50, 15)


def mug(at, turn=0.0, tint=(.55, .42, .32), k=1.0, froth=False):
    p = lathe(smooth_profile([(.001, .012), (.040, .0), (.046, .02), (.043, .115), (.046, .128), (.040, .128), (.037, .115), (.037, .03), (.001, .02)], 18), 14, .3); g = tube([(.043, .10, 0), (.076, .095, 0), (.080, .055, 0), (.045, .028, 0)], .008, 6, .2, 10)
    S.add('clay', join([p, g]).move((0, 0, 0), (0, turn, 0), (k,) * 3).move(at).tint(V(tint)))
    if froth:
        S.add('linen', lathe([(.001, .006), (.028, .005), (.040, -.004)], 12, .1, 3, .2).move((at[0], at[1] + .122 * k, at[2])).tint(V([1.0, .96, .84])))


def long_table(k):
    T, B = I['tables'][k], I['bench']; x, z = T['x'], T['z']
    with Placed((x, 0, z)):
        bench(2 * T['w'], 2 * T['d'], T['top'], 63 + k, boards=3, shade=1.08)
    for s in (-1, 1):
        with Placed((x, 0, z + s * T['benches'])):
            bench(2 * B['w'], 2 * B['d'], B['top'], 65 + k * 2 + s, boards=2, stretcher=False, shade=.95)


def guests():
    """Nobody sits there just now, but somebody did."""
    A, B = I['tables']; y = A['top'] + .001; x, z = A['x'], A['z']
    plate, bowl, spoon = small('carved_wooden_plate', tris=600), take('wooden_bowl_02', tris=600), take('wooden_spoon', tris=400)
    # At the table where one may sit: two places laid, a jug, a candle in a dish, bread.
    put(plate, (x - .42, y, z - .12), (0, .5, 0), .8, V([.9, .84, .74]), 'props2'); mug((x - .16, y, z - .16), 1.0, froth=True); mug((x + .48, y, z + .15), 3.6, (.48, .52, .46))
    put(bowl, (x + .62, y, z - .10), (0, 1, 0), .9, .95); put(spoon, (x + .80, y + .008, z - .06), (0, 1.2, 0), .8, .9)
    jug = take('ceramic_vase_04', tris=1200); put(jug, (x + .06, y, z + .06), (0, 2.2, 0), .92, V([.95, .86, .76]))
    loaf((x - .40, y + .012, z - .11), .5); candle((x + .28, y + .15, z - .02), .12, .02, 61)
    # At the other one: a cloak over the bench, a hat, dice, a tankard that fell over, and a stick with a bundle.
    x, z = B['x'], B['z']; y = B['top'] + .001
    mug((x - .5, y, z + .1), .4); mug((x + .18, y, z - .14), 2.2, (.62, .50, .36)); put(plate, (x + .42, y, z + .06), (0, 1.5, 0), .8, V([.86, .8, .7]), 'props2'); loaf((x + .42, y + .012, z + .05), 1.9, .7)
    for i, (a, b) in enumerate(((-.06, .06), (.0, .10))):
        S.add('clay', v.block((.016, .016, .016), .002, .02, .1, '', 9 + i).move((x + a, y + .008, z + b), (0, .4 + i, 0)).tint(V([1.3, 1.25, 1.1])))
    bz = z + B['benches']; top = I['bench']['top']
    cloak = sheet(20, 26, lambda s, t: (lambda u, d: (x - .30 + (s - .5) * .62 + .03 * math.sin(t * 6), max(.03, top + .014 - max(0, abs(d) - .15) * 1.0 + .006 * math.sin(s * 21 + t * 4)) if abs(d) > .15 else top + .014 + .008 * abs(math.sin(s * 13)), bz + math.copysign(min(abs(d), .165 + .03 * abs(math.sin(s * 9 + t * 2))), d)))(s, (t - .5) * .98), lambda s, t: (s * 1.4, t * 2.2))
    if cloak.normals()[21 * 13][1] < 0:
        cloak.flip()
    S.add('cloak', cloak.tint(V([1.5, 1.2, .95]))); S.add('cloak', cloak.copy().flip().tint(.5))
    # A hat for the fields: a braid of straw, coiled from the crown outward, worn thin at its rim, and a cord to tie it on with.
    hat = lathe(smooth_profile([(.086, .006), (.140, .002), (.176, -.002), (.186, .003), (.176, .010), (.140, .016), (.104, .024), (.097, .040), (.090, .060), (.074, .080), (.046, .092), (.001, .097)], 70), 44, .16, 4, .06)
    r_, a_ = np.hypot(hat.v[:, 0], hat.v[:, 2]), np.arctan2(hat.v[:, 2], hat.v[:, 0]); rim = ramp(r_, .10, .185); q_ = random.Random(77)
    worn = np.array([.5 * math.sin(3 * a + 1.0) + .3 * math.sin(7 * a + 2.2) + .2 * math.sin(17 * a) for a in a_])
    hat.v[:, 1] += rim * (.016 * np.sin(a_ * 2 + .6) + .008 * np.sin(a_ * 5 + 2)) - .030 * rim * np.clip(np.cos(a_ - .9), 0, 1) ** 3 + .0022 * np.sin((r_ + hat.v[:, 1] * 1.1) / .0115 * math.tau)
    hat.v[:, [0, 2]] *= (1 + rim * .055 * worn)[:, None]
    coil = .5 + .5 * np.sin((r_ + hat.v[:, 1] * 1.1) / .0115 * math.tau)
    S.add('sackcloth', hat.tint(V([1.30, .94, .46])).tint(.62 + .42 * coil).tint(1 - .25 * rim * (.5 + .5 * worn)).move((x + .36, top + .014, bz + .01), (.03, .5, .04)))
    for i in range(26):                                  # straws that have come loose
        a, far = q_.uniform(0, math.tau), q_.uniform(.172, .184); p0 = V([x + .36 + math.cos(a) * far, top + .018, bz + .01 + math.sin(a) * far]); b = a + q_.uniform(-.7, .7)
        S.add('sackcloth', tube([p0, p0 + V([math.cos(b), q_.uniform(-.2, .35), math.sin(b)]) * q_.uniform(.012, .030)], .0011, 4, .2, 2).tint(V([1.5, 1.1, .5])))
    cord = [(x + .36 + math.cos(i / 20 * math.tau + .4) * .107, top + .046, bz + .01 + math.sin(i / 20 * math.tau + .4) * .107) for i in range(21)]
    S.add('bark', tube(cord, .0040, 6, .2, 40).tint(.8))
    for k, long_ in ((0, .17), (1, .22)):                # its two ends, over the edge of the bench
        S.add('bark', tube([(x + .36 + .02 * k, top + .044, bz + .115), (x + .375 + .03 * k, top + .030, bz + .165), (x + .38 + .035 * k, top + .008, bz + .205), (x + .385 + .03 * k, top - long_ * .6, bz + .215), (x + .38 + .05 * k, top - long_, bz + .212)], .0036, 6, .2, 16).tint(.8))
    S.add('bark', tube([(x + 1.12, .0, z + .52), (x + 1.02, 1.42, z + .30)], .016, 7, .3, 8).tint(1.1)); sack((x + 1.20, 0, z + .36), .14, .34, 66, turn=1.0)
    for a, b, t in ((x - .75, z + .95, .3), (x - .60, z + 1.02, 1.0)):   # a pair of boots that needed air
        S.add('leather', lathe([(.001, 0), (.052, .0), (.055, .03), (.050, .10), (.056, .24), (.050, .24), (.001, .16)], 12, .2, 5, .06).move((a, 0, b)).tint(V([.6, .5, .42]))); S.add('leather', lathe([(.001, 0), (.048, .0), (.052, .025), (.040, .055), (.001, .07)], 12, .2, 6, .05).move((0, 0, 0), (0, 0, 0), (1, 1, 2.0)).move((a, 0, b - .09), (0, 0, 0)).tint(V([.6, .5, .42])))


def loaf(at, turn, k=1.0):
    p = sheet(16, 9, lambda s, t: (math.cos(s * math.tau) * .10 * math.sin(t * 1.571 + .001), .060 * math.cos(t * 1.571) * (1 + .10 * abs(math.sin(s * 9))), math.sin(s * math.tau) * .075 * math.sin(t * 1.571 + .001)), lambda s, t: (s * .5, t * .2), closed_u=True)
    p.flip() if p.normals()[40][1] < 0 else None
    p.tint(np.clip(1.25 - 5 * np.abs(np.sin(p.v[:, 0] * 44)) ** 14 * -.10, .8, 1.4)); S.add('clay', p.move((0, 0, 0), (0, turn, 0), (k,) * 3).move(at).tint(V([1.05, .70, .38])))


def wares():
    """Honey in jars, and wax in yellow cakes."""
    T = I['wares']; x, z, top = T['x'], T['z'], T['top']
    with Placed((x, 0, z)):
        bench(2 * T['w'], 2 * T['d'], top, 72, boards=2, shelf_y=.3, shade=1.0)
    y = top + .012
    cloth = sheet(14, 10, lambda s, t: (x + (s - .5) * .92, top + .006 + .003 * mnoise.noise(Vector((s * 9, t * 9, 0))) - (.16 if t < .02 else 0), z + (.5 - t) * -.52 * 1.0), lambda s, t: (s * 1.6, t)); cloth.flip() if cloth.normals()[70][1] < 0 else None; S.add('linen', cloth.tint(V([.95, .90, .78])))
    for i in range(7):
        a, b = -.40 + (i % 4) * .115 + .05 * (i // 4), -.09 + .12 * (i // 4); r_, h_ = .042, .095 + .015 * (i % 3)
        S.add('clay', lathe(smooth_profile([(.001, .006), (r_ * .85, .0), (r_, h_ * .3), (r_ * .97, h_ * .84), (r_ * 1.05, h_), (r_ * .9, h_), (.001, h_ * .9)], 14), 14, .3, i, .02).move((x + a, y, z + b)).tint(V([.95, .56, .16]) * R.uniform(.8, 1.1)))
        S.add('linen', lathe([(.001, .012), (r_ * .7, .010), (r_ * 1.12, .0), (r_ * 1.25, -.022)], 12, .2, i, .05).move((x + a, y + h_, z + b)).tint(V([.94, .90, .80])))
    for i in range(9):
        a, b, c = .16 + .105 * (i % 3), -.06 + .10 * (i // 3 % 2), .034 * (i // 6); S.add('clay', lathe([(.001, 0), (.044, .0), (.047, .008), (.045, .028), (.040, .032), (.001, .032)], 16, .3, i, .02).move((x + a, y + c, z + b)).tint(V([1.15, .88, .34]) * R.uniform(.85, 1.1)))
    skep = lathe([(.17 * math.cos(t) + .004 * (k % 2), .24 * math.sin(t)) for k, t in enumerate(np.linspace(0, 1.55, 17))], 20, .3, 3, .02); S.add('thatch', skep.move((x + .02, .30, z)).tint(1.05))


def barrels():
    B = I['barrels']; x, z = B['x'], B['z']; cask = big('wine_barrel_01', tris=1500); tall = np.ptp(cask.v[:, 1]); k = .74 / tall
    for s in (-1, 1):
        v.beam((2 * B['w'] + .1, .12, .10), (x, .20, z + s * .22), jag=.008, step=.3, radius=.016)
        for sx in (-1, 1):
            v.beam((.11, .20, .11), (x + sx * (B['w'] - .12), .10, z + s * .22), along='y', jag=.006, step=.2, radius=.014)
    for i, dx in enumerate((-.40, .40)):
        p = cask.copy(); p.v[:, 1] -= tall / 2; p.move((0, 0, 0), (math.pi / 2, 0, 0), (k * .95, k, k * .95)); p.move((x + dx, .26 + .30, z), (0, .04 * (i * 2 - 1), 0)); S.add('furniture', p.tint(.92))
        S.add('table', tube([(x + dx, .36, z - .36), (x + dx, .36, z - .47)], .018, 8, .2, 3).tint(1.1)); S.add('table', tube([(x + dx, .42, z - .44), (x + dx, .33, z - .455)], .010, 6, .2, 3).tint(1.0))
        S.add('table', v.block((.17, .12, .17), .01, .1, .8, '', i).move((x + dx, .06, z - .48)).tint(.6))
    p = cask.copy(); p.v[:, 1] -= tall / 2; p.move((0, 0, 0), (math.pi / 2, 0, 0), (k * .95, k, k * .95)); S.add('furniture', p.move((x, .26 + .30 + .56, z), (0, -.03, 0)).tint(.84))
    small_ = .58 / tall; S.add('furniture', cask.copy().move((6.55, 0, 21.95), (0, .7, 0), (small_ * 1.05, small_, small_ * 1.05)).tint(.8)); put(take('wooden_bucket_01', tris=900), (8.28, 0, 21.72), (0, .5, 0), .95, .85)
    S.add('table', tube([(12.62, .04, 21.98), (12.70, 1.42, 22.08)], .014, 7, .4, 6)); S.add('thatch', lathe([(.02, 0), (.10, .02), (.075, .24), (.03, .36)], 12, .2).move((12.62, .0, 21.96), (.06, 0, -.05)).tint(.8))       # her second broom
    crate = small('wooden_crate_01', tris=700); put(crate, (13.6, 0, 21.85), (0, .2, 0), .9, .8, 'props2'); put(crate, (13.72, .42, 21.88), (0, -.3, 0), .7, .7, 'props2')
    for i in range(7):
        S.add('greens', v.card((13.6 + R.uniform(-.14, .14), .36, 21.80 + R.uniform(-.1, .1)), .34, .30, R.uniform(0, 3), R.uniform(-.4, .4), 'broad', .95) and None) if False else v.card((13.6 + R.uniform(-.14, .14), .34, 21.80 + R.uniform(-.1, .1)), .30, .26, R.uniform(0, 3), R.uniform(-.4, .4), 'broad', .95)


def leaf():
    """The door of the inn. It is only shut at night. The hinge is at 0, and it opens inward."""
    planks = [v.block((.226, 2.20, .044), .006, .5, 1.0, '', 480 + i, .003, along='y').move((.115 + i * .23, 1.12, 0)).tint(R.uniform(.60, .82) * V([1.0, .84, .68])) for i in range(6)]
    planks += [v.block((1.30, .13, .04), .006, .5, .9, '', 490, .003).move((.68, y, .040)).tint(.55) for y in (.42, 1.82)]
    iron = [v.block((.74, .06, .012), .002, .3, .3, '', 1, .001).move((.39, y, -.030)).tint(.5) for y in (.42, 1.82)] + [tube([(1.24, 1.06, -.03), (1.24, 1.06, -.09), (1.24, .93, -.09), (1.24, .93, -.03)], .009, 6, .2, 10).tint(.6)]
    return {'table': planks, 'iron': iron}


def build():
    front(); wares(); barrels()
    for k in (0, 1):
        long_table(k)
    guests()
