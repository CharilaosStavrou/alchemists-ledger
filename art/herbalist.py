"""
Elsa's house, seen from the square: her open door, a roof on two posts with herbs drying below it, the table with what she sells,
and the garden behind its hurdles. Used by village.py, which holds the tools for walls, roofs and beams. Positions come from src/world/square/plan.ts.
"""
import math, random
import numpy as np
from corner import S, V, join, lathe, mix, mnoise, noise3, put, ramp, rope, rows, sheet, smooth_profile, stone, take, tube
from mathutils import Vector
from room import Placed, bench, big, sack, small
import village as v

H, L = v.HOUSE['herbalist'], v.P['HERBS']
R = random.Random(41)
WARM = (1.02, 1.07, .90)


def alcove(x, z, way, wide, tall, deep, shelves, seed, floor='table'):
    """What one sees through an open door: a floor, three dark walls, shelves with jars, and something that glows. way: 1 when the house lies south of its door, -1 when north."""
    w = wide / 2 + .5; b = z + way * deep
    for a, b_, nu in (((x - w, z), (x - w, b), 4), ((x - w, b), (x + w, b), 6), ((x + w, b), (x + w, z), 4)):
        q = sheet(nu, 5, lambda s, t: (mix(a[0], b_[0], s), t * (tall + .35), mix(a[1], b_[1], s)), lambda s, t: (s * math.dist(a, b_) / 1.7, t * tall / 1.7))
        mid = V([x, 1.0, (z + b) / 2]); q.flip() if q.normals()[8].dot(mid - q.v[8]) < 0 else None
        S.add('plaster', q.tint(V([.84, .74, .60])).tint(1 - .4 * ramp(q.v[:, 1], tall * .7, tall + .3)))
    for k in range(6):
        p = v.block((2 * w / 6 - .008, .04, deep + .1), .006, .5, 1.0, 'd', seed + k, .003, along='z').move((x - w + (k + .5) * 2 * w / 6, .02, (z + b) / 2)); S.add(floor, p.tint(R.uniform(.62, .85)))
    q = sheet(2, 2, lambda s, t: (x + (s - .5) * 2 * w, tall + .34, mix(z, b, t)), lambda s, t: (s * 2, t * 2)); q.flip() if q.normals()[4][1] > 0 else None; S.add('table', q.tint(.30))
    for k in range(3):
        v.beam((2 * w, .14, .12), (x, tall + .22, mix(z, b, .22 + .3 * k)), jag=.008, step=.5, radius=.02, shade=.5)
    pots = [take('ceramic_vase_04', tris=500), take('ceramic_vase_02', tris=500)]
    for y in shelves:
        S.add('table', v.block((2 * w - .2, .035, .24), .006, .4, .9, '', seed + int(y * 9), .003).move((x, y, b - way * .13)).tint(.72))
        u = -w + .2
        while u < w - .16:
            k = R.uniform(.45, .85); put(pots[R.random() < .4], (x + u, y + .017, b - way * .13), (0, R.uniform(0, 6), 0), k, V([R.uniform(.7, 1.1), R.uniform(.62, .95), R.uniform(.5, .8)])); u += R.uniform(.15, .24)


def hearth_glow(x, y, z, way, watts, seed, pot=None):
    """A small fire at the back of a room: a low hearth of field stones, a slab behind it, ash, and embers. pot: where the bottom of a cauldron is, that stands over it on three legs."""
    v.INSIDE.append(('forge', (x, y + .30, z - way * .25), watts, .14))
    q = random.Random(seed); top = y + .015; high = (top - .04) / 2; away = 'f' if way > 0 else 'b'   # the side nobody sees from the door
    for course in (0, 1):                                # two courses, their joints never above one another
        for zz in (-.125, .125):
            u = -.40
            while u < .39:
                k = min(q.uniform(.19, .31), .40 - u); k = .40 - u if .40 - (u + k) < .12 else k
                stone((k - .012, high - .008, .238), (x + u + k / 2, .04 + high * (course + .5), z + zz + q.uniform(-.008, .008)), (0, q.uniform(-.03, .03), 0), radius=.028, jag=.010, step=.09, seed=q.randrange(9999), skip=away).tint(.62 + .22 * course); u += k
    stone((.74, .46, .085), (x, top + .22, z + way * .235), (way * -.05, 0, 0), radius=.03, jag=.012, step=.10, seed=seed, skip=away).tint(.42)
    v.dome('ash', (x, top - .004, z), .27, .17, .030, seed, tint=(.8, .78, .75))
    if pot:
        px, py, pz = pot
        for k in range(3):
            a = 1.0 + k * 2.094; S.add('iron', tube([(px + math.cos(a) * .15, py + .07, pz + math.sin(a) * .15), (px + math.cos(a) * .185, (py + top) / 2, pz + math.sin(a) * .185), (px + math.cos(a) * .20, top, pz + math.sin(a) * .20)], .010, 6, .2, 6).tint(.5))
        S.add('iron', tube([(px + math.cos(i / 16 * math.tau) * .155, py + .055, pz + math.sin(i / 16 * math.tau) * .155) for i in range(17)], .009, 6, .2, 32).tint(.5))
    for i in range(16):
        a, t = R.uniform(0, 6.28), math.sqrt(R.random()); v.pebble(R.uniform(.05, .09), (x + math.cos(a) * .20 * t, y + .03 + .05 * (1 - t), z + math.sin(a) * .12 * t), seed + i, 'coal', (max(.05, 1 - t) * R.uniform(.6, 1), R.random(), .5))


def front():
    h = H; F1, top = 2.62, h['eaves']; W = v.half(h, 's'); du = h['door']['x'] - (h['x0'] + h['x1']) / 2
    dw, dh = .62, 2.18
    with v.wall_of(h, 's') as w:
        for a, b in ((-W - .02, du - dw - .16), (du + dw + .16, W + .02)):
            for y0_, y1_ in rows(0, .66, .20, .28):
                u = a
                while u < b - .02:
                    k = min(R.uniform(.26, .54), b - u); k = b - u if b - (u + k) < .2 else k
                    s_ = stone((k - .014, y1_ - y0_ - .012, .28), (u + k / 2, (y0_ + y1_) / 2, -.09 + R.uniform(-.02, .02)), (0, R.uniform(-.03, .03), R.uniform(-.02, .02)), cull=.16, step=.15); s_.tint(.60 + .40 * ramp(s_.v[:, 1], 0, .4)); u += k
            v.skin('masonry', a, b, 0, .7, step=.45, d=-.03, tint=(.75, .72, .66))
        wins = ((-2.28, 1.50, .92, .84, .95), (1.36, 1.56, .98, .78, .85))
        v.skin('plaster', -W, W, .64, F1 + .02, tile=1.7, step=.25, tint=WARM, seed=21, holes=[(du - dw - .1, du + dw + .1, .4, dh + .1)] + [(u - a / 2, u + a / 2, y - b / 2, y + b / 2) for u, y, a, b, _ in wins])
        for i, (u, y, a, b, lit) in enumerate(wins):
            v.window(w, u, y, a, b, lit, hours=.62 + .1 * i, shutters=i == 0)
        v.rail(-W, du - dw - .16, .72, .15); v.rail(du + dw + .16, W, .72, .15); v.rail(-W, W, F1, .2, .16, .05)
        for u in (-W + .1, -1.62, du - dw - .10, du + dw + .10, .62, 2.12, W - .1):
            v.post(u, .72, F1 - .08)
        v.brace(-W + .2, .9, -2.92, 2.4); v.brace(W - .2, .9, 2.24, 2.4)
        wins = ((-2.05, 3.42, .78, .82, .75), (0, 3.42, .92, .82, .9), (2.05, 3.42, .78, .82, .4))
        v.skin('plaster', -W, W, F1, top + .2, tile=1.7, step=.26, tint=WARM, seed=22, foot=0, holes=[(u - a / 2, u + a / 2, y - b / 2, y + b / 2) for u, y, a, b, _ in wins])
        for i, (u, y, a, b, lit) in enumerate(wins):
            v.window(w, u, y, a, b, lit, hours=(.35, .8, .5)[i])
        for u in (-W + .1, -1.05, 1.05, W - .1):
            v.post(u, F1 + .1, top)
        v.rail(-W, W, top - .02, .18)
        for a, b in ((-W + .1, -2.62), (W - .1, 2.62), (-.98, -.60), (.98, .60)):
            v.brace(a, F1 + .16, b, top - .16, .12)
        # The door: its frame, a worn step, and the room behind it.
        for a in (-1, 1):
            v.beam((.17, dh + .1, .28), (du + a * (dw + .08), (dh + .1) / 2, -.01), along='y', jag=.012, step=.22, radius=.03)
        v.beam((2 * dw + .5, .20, .30), (du, dh + .14, .0), jag=.012, step=.2, radius=.03, shade=1.05)
        stone((1.5, .13, .54), (du, -.015, .20), radius=.035, jag=.008, step=.10, skip='d').tint(.92); stone((1.1, .06, .5), (du - .08, -.012, .70), radius=.03, jag=.01, step=.12, skip='d').tint(.85)
    x, z = h['door']['x'], h['z1']
    alcove(x, z - .10, -1, 2 * dw, dh, 1.75, (.92, 1.32, 1.72, 2.08), 900)
    hearth_glow(x + .62, .30, z - 1.55, -1, 16, 700, pot=(x + .62, .46, z - 1.50)); v.INSIDE.append(('lamps', (x - .25, 1.85, z - .95), 7, .05))
    S.add('iron', lathe(smooth_profile([(.001, .01), (.13, .0), (.19, .10), (.17, .22), (.19, .24), (.17, .24), (.15, .2), (.001, .06)], 16), 16, .3).move((x + .62, .46, z - 1.50)).tint(.5))
    for i, dx in enumerate((-.42, -.16, .12, .40)):       # bundles over the threshold, inside
        v.card((x + dx, 2.36, z - .55 - .2 * (i % 2)), .24, -.44, R.uniform(-.5, .5), 0, 'bundle', R.uniform(.7, 1.0))
    # The other sides are only seen past the corner.
    with v.wall_of(h, 'w') as w:
        D = v.half(h, 'w'); v.skin('masonry', -D, D, 0, .75, tile=1.8, step=.5, rough=.03, seed=23); v.skin('plaster', -D, D, .72, top + .1, tile=1.8, step=.5, tint=WARM, seed=24, foot=.2)
        for u in (-D + .1, -1.0, 1.0, D - .1):
            v.post(u, .72, top, .17, step=.8)
        v.rail(-D, D, .8, .15, step=.8); v.rail(-D, D, F1, .2, step=.8); v.rail(-D, D, top - .02, .18, step=.8); v.window(w, 0, 1.55, .72, .8, .7, near=False, hours=.55, deep=v.ON); v.window(w, 1.9, 3.4, .7, .8, .5, near=False, hours=.3, deep=v.ON)
        v.brace(-D + .2, F1 + .2, -1.1, top - .2, .13, step=.8); v.brace(D - .2, F1 + .2, 1.1, top - .2, .13, step=.8)
    with v.wall_of(h, 'e') as w:
        v.skin('plaster', -D, D, .0, top + .1, tile=1.8, step=1.0, tint=WARM, seed=25, foot=.3)
    for side in 'we':
        v.gable_wall(h, side, top, tint=WARM, near=False, holes=((0, 5.6, .6, .7, .6),), seed=26, step=.6)
    v.roof(h['x0'], h['x1'], h['z0'], h['z1'], top, h['ridge'], 'x', 'thatch', over=.50, gable=.38, seed=27)


def porch():
    p = L['porch']; z0, x0, x1 = H['z1'], p['x0'], p['x1']
    for x, z in p['posts']:
        v.beam((.15, p['low'] - .02, .15), (x, (p['low'] - .02) / 2, z), along='y', jag=.014, step=.24, radius=.026); stone((.30, .16, .30), (x, .03, z), skip='d', step=.14)
        for sx in (-1, 1):
            if x0 < x + sx * .4 < x1:
                a, b = V([x, p['low'] - .56, z]), V([x + sx * .46, p['low'] - .08, z]); m = (a + b) / 2; v.beam((.08, .66, .08), tuple(m), (0, 0, -sx * .76), along='y', jag=.006, step=.24, radius=.014)
    v.beam((x1 - x0 + .1, .16, .15), ((x0 + x1) / 2, p['low'] - .04, p['posts'][0][1]), jag=.012, step=.24, radius=.024)
    run = p['z1'] - z0; rise = p['high'] - p['low']; ang = math.atan2(rise, run - .1)
    x = x0 + .08
    while x < x1:
        v.beam((.08, .10, run / math.cos(ang) + .06), (x, (p['low'] + p['high']) / 2 + .02, z0 + run / 2), (ang, 0, 0), along='z', jag=.006, step=.4, radius=.014, shade=.8); x += .52
    a, b, c, d = (x0 - .12, p['low'] + .02, p['z1'] + .06), (x1 + .10, p['low'] + .02, p['z1'] + .06), (x1 + .10, p['high'] + .10, z0 + .02), (x0 - .12, p['high'] + .10, z0 + .02)
    v.slope('shingle', a, b, c, d, 10, 14, 1.7, .028, 31, sag=.05, wild=.010, thick=.03)
    q = sheet(10, 3, lambda s, t: tuple(mix(mix(V(a), V(b), s), mix(V(d), V(c), s), t) - V([0, .02 + .05 * math.sin(s * math.pi) * (.4 + .6 * t), 0])), lambda s, t: (s * 2.6, t * 1.7)); q.flip() if q.normals()[14][1] > 0 else None; S.add('table', q.tint(.50))
    # The herbs: a beam with hooks, and bundle beside bundle, each of another kind and as far down as it is long.
    k = L['rack']; v.beam((k['x1'] - k['x0'], .07, .07), ((k['x0'] + k['x1']) / 2, k['y'], k['z']), jag=.005, step=.4, radius=.012)
    for i in range(17):
        x = mix(k['x0'] + .08, k['x1'] - .08, i / 16); long_ = (.46, .36, .52, .40, .34, .48)[i % 6]; kind = ('bundle', 'lavender', 'bundle', 'daisy', 'bundle', 'broad')[i % 6]
        dry = {'bundle': V([1, 1, 1]), 'lavender': V([.82, .78, .74]), 'daisy': V([.86, .80, .62]), 'broad': V([.72, .66, .46])}[kind]
        for j in range(3):
            flip = kind != 'bundle'                       # what grows upward on the picture hangs head down here
            v.card((x + R.uniform(-.012, .012), k['y'] - .05, k['z'] + R.uniform(-.02, .02)), long_ * .74, -long_, R.uniform(0, .5) + j * 1.05, R.uniform(-.06, .06), kind, dry * R.uniform(.72, 1.05), turned=flip)
        S.add('sackcloth', tube([(x, k['y'] + .04, k['z']), (x + .004, k['y'] - .04, k['z']), (x, k['y'] - .09, k['z'])], .0045, 4, .05, 4, cap=False)); S.add('sackcloth', lathe([(.012, -.018), (.017, -.008), (.017, .008), (.012, .018)], 8, .05).move((x, k['y'] - .085, k['z'])).tint(V([.9, .5, .4]) if i % 4 == 0 else .9))
    for i, (x, z) in enumerate(((10.30, 4.75), (13.02, 4.6))):        # plaits of garlic and onions on the posts' side
        onion = take('yellow_onion', tris=300); rope([(x, 2.18, z), (x + .01, 1.8, z), (x, 1.42, z)], .009, turns=12, steps=10)
        for n in range(10):
            a_ = n * 2.3; put(onion, (x + math.cos(a_) * .03, 2.02 - n * .058, z + math.sin(a_) * .03), (a_, a_ * .7, .5), 1.0, V([.9, .82, .72]) if i else V([1.0, .98, .95]))
    v.lamp(v.P['LANTERNS'][5], (v.P['LANTERNS'][5][0], p['low'] - .10, p['posts'][0][1]))


def table():
    T = L['table']; x, z, top = T['x'], T['z'], T['top']
    with Placed((x, 0, z)):
        bench(2 * T['w'], 2 * T['d'], top, 71, boards=3, shelf_y=.28, shade=1.0)
    cloth = sheet(22, 14, lambda s, t: (x + .02 + (s - .5) * 1.30, top + .008 - (.20 * max(0, abs(t - .5) * .86 - (T['d'] + .008)) / .09 if abs(t - .5) * .86 > T['d'] + .008 else 0) + .005 * mnoise.noise(Vector((s * 9, t * 9, 0))), z + (t - .5) * .86 * (1 if abs(t - .5) * .86 < T['d'] + .01 else 1.0) * .84), lambda s, t: (s * 2.4, t * 1.6)); cloth.flip() if cloth.normals()[60][1] < 0 else None
    S.add('linen', cloth.tint(V([.60, .66, .50])))
    y = top + .016
    basket = take('wicker_basket_02', 'wicker_basket_02_base', tris=1500)
    for (a, b, k, what) in ((-.72, .02, 1.25, 'root'), (-.36, .06, 1.15, 'daisy'), (.02, .04, 1.05, 'gall')):
        put(basket, (x + a, y, z + b), (0, R.uniform(0, 6), 0), k, V([.86, .80, .70])); r = float(np.ptp(basket.v[:, 0])) * .43 * k; rim = float(basket.v[:, 1].max()) * k
        if what == 'daisy':
            for i in range(9):
                a_ = R.uniform(0, 6.28); v.card((x + a + math.cos(a_) * r * .45, y + rim * .55, z + b + math.sin(a_) * r * .45), .20, .20, R.uniform(0, 3.1), R.uniform(-.5, .5), 'daisy', R.uniform(.85, 1.1))
        else:
            for i in range(26 if what == 'gall' else 17):
                a_, t = R.uniform(0, 6.28), math.sqrt(R.random()) * r * .82; at = (x + a + math.cos(a_) * t, y + rim * .90 + (.012 + .055 * (1 - t / r)) * R.uniform(.7, 1), z + b + math.sin(a_) * t)
                if what == 'gall':
                    v.pebble(R.uniform(.022, .034), at, 3000 + i, 'bark', V([1.25, .95, .70]) * R.uniform(.7, 1.1), 1)
                else:
                    b_ = V([R.gauss(0, 1), R.uniform(-.1, .4), R.gauss(0, 1)]); b_ = b_ / np.linalg.norm(b_) * .075
                    S.add('bark', tube([V(at) - b_, V(at) + b_ * .1 + V([0, .012, 0]), V(at) + b_], lambda t: .011 * (1.2 - .7 * t), 6, .1, 5).tint(V([.42, .34, .30]) * R.uniform(.7, 1.2)))
    clay = lambda at, r_, h_, tint, seed: S.add('clay', lathe(smooth_profile([(.001, .008), (r_ * .8, .0), (r_ * 1.02, h_ * .45), (r_ * .86, h_ * .86), (r_ * .94, h_), (r_ * .80, h_), (r_ * .72, h_ * .84), (.001, h_ * .5)], 16), 16, .3, seed, .02).move(at).tint(V(tint)))
    for i, (a, b, r_, h_, tint) in enumerate(((.34, -.10, .050, .14, (.62, .52, .40)), (.47, -.12, .042, .11, (.48, .56, .50)), (.60, -.08, .050, .16, (.66, .46, .32)), (.76, -.11, .040, .10, (.70, .66, .56)))):
        clay((x + a, y, z + b), r_, h_, tint, 80 + i); S.add('linen', lathe([(.001, .014), (r_ * .6, .012), (r_ * 1.05, .0), (r_ * 1.16, -.026)], 14, .2, i, .05).move((x + a, y + h_, z + b)).tint(V([.92, .86, .72]))); S.add('sackcloth', tube([(x + a + math.cos(q) * r_ * 1.0, y + h_ - .012, z + b + math.sin(q) * r_ * 1.0) for q in np.linspace(0, 6.283, 13)[:-1]], .003, 4, .05, 12, closed=True))
    for i, a in enumerate((.40, .56, .72)):               # small bundles, tied, in a row in front
        for j in range(2):
            v.card((x + a, y + .012, z + .20), .11, .20, 1.45 + .12 * i, 1.35, ('lavender', 'broad', 'bundle')[i], .95)
    bowl = take('wooden_bowl_02', tris=600); put(bowl, (x + .28, y, z + .13), (0, 1, 0), .8, .9); put(take('trowel_01', tris=400) if False else bowl, (x - .1, .29, z), (0, 2, 0), 1.3, .7)
    crate = small('wooden_crate_01', tris=700); put(crate, (x + .52, .295, z), (0, .1, 0), .58, .75, 'props2'); put(small('wicker_basket_01', tris=900), (x - .55, .295, z + .02), (0, .6, 0), .95, V([.85, .8, .7]), 'props2')
    sack((x + 1.24, 0, z + .02), .17, .46, 61, turn=.4); sack((x - 1.22, 0, z + .16), .15, .40, 62, turn=2)


def garden():
    q = random.Random(12)
    for n, b in enumerate(L['beds']):
        x0, x1, z0, z1 = b['x0'], b['x1'], b['z0'], b['z1']
        for (ax, az), (bx, bz) in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):        # low hurdles
            L_ = math.hypot(bx - ax, bz - az); m = max(3, round(L_ / .34)); nx, nz = -(bz - az) / L_, (bx - ax) / L_
            for i in range(m + 1):
                t = i / m; S.add('bark', tube([(ax + (bx - ax) * t, -.05, az + (bz - az) * t), (ax + (bx - ax) * t + q.uniform(-.01, .01), .30 + q.uniform(-.03, .04), az + (bz - az) * t)], .016, 5, .3, 2).tint(.9))
            for r_ in range(4):
                y = .05 + r_ * .062; s_ = (-1) ** r_
                S.add('bark', tube([(ax + (bx - ax) * t + nx * s_ * .024 * math.cos(t * m * math.pi), y + .008 * math.sin(t * 7 + r_), az + (bz - az) * t + nz * s_ * .024 * math.cos(t * m * math.pi)) for t in np.linspace(0, 1, m * 3 + 1)], .015, 5, .3, m * 3).tint(q.uniform(.85, 1.15)))
        earth = sheet(12, 8, lambda s, t: (mix(x0 + .02, x1 - .02, s), .17 + .030 * math.sin(t * (z1 - z0) / .33 * math.tau) + .02 * mnoise.noise(Vector((s * 9, t * 7, n))), mix(z0 + .02, z1 - .02, t)), lambda s, t: (s * 1.6, t * 1.0)); earth.flip() if earth.normals()[40][1] < 0 else None
        S.add('ash', earth.tint(V([.52, .40, .30])))
        rows_ = 3
        for r_ in range(rows_):
            z = mix(z0 + .18, z1 - .18, r_ / (rows_ - 1)); kind = (('broad', 'daisy', 'lavender'), ('lavender', 'leaf', 'daisy'))[n][r_]
            x = x0 + .16
            while x < x1 - .08:
                w = {'broad': .34, 'daisy': .30, 'lavender': .34, 'leaf': .26}[kind] * q.uniform(.85, 1.2); h_ = {'broad': .30, 'daisy': .34, 'lavender': .42, 'leaf': .24}[kind] * q.uniform(.85, 1.15)
                v.tuft((x + q.uniform(-.02, .02), .15, z + q.uniform(-.03, .03)), w, h_, kind, 3, q.uniform(.85, 1.1)); x += w * .74
        S.add('table', v.block((.10, .07, .012), .003, .1, .5, '', 5 + n, .002).move((x1 - .10, .44, z0 + .10), (-.15, .3, 0)).tint(1.3)); S.add('bark', tube([(x1 - .10, .1, z0 + .09), (x1 - .10, .46, z0 + .10)], .008, 5, .3, 2))
    # What is planted in pots stands along the wall and beside the step.
    clay = lambda at, r_, h_, tint, seed: S.add('clay', lathe(smooth_profile([(.001, .012), (r_ * .72, .0), (r_ * .98, h_ * .9), (r_ * 1.10, h_ * .92), (r_ * 1.10, h_), (r_ * .95, h_), (r_ * .86, h_ * .82), (.001, h_ * .80)], 14), 18, .3, seed, .02).move(at).tint(V(tint)))
    for x, z, r_, h_, kind in ((7.02, 3.72, .17, .26, 'lavender'), (7.22, 4.02, .11, .17, 'daisy'), (10.24, 3.60, .13, .20, 'leaf'), (10.52, 3.58, .10, .16, 'lavender'), (6.62, 5.88, .13, .20, 'daisy'), (13.02, 5.92, .15, .22, 'broad')):
        clay((x, 0, z), r_, h_, (.62, .40, .28), int(x * 10)); v.tuft((x, h_ * .8, z), r_ * 2.5, r_ * 3.0, kind, 3)
    s = L['seat']
    with Placed((s['x'], 0, s['z'])):
        bench(2 * s['w'], .32, s['top'], 78, boards=2, stretcher=False, shade=1.0)
    b = L['butt']; cask = big('wine_barrel_01', tris=1200); k = .90 / np.ptp(cask.v[:, 1]); S.add('furniture', cask.move((b['x'], 0, b['z']), (0, .9, 0), (k * .92, k, k * .92)).tint(.85)); S.add('water', lathe([(.001, 0), (.245, 0)], 18, .5).move((b['x'], .84, b['z'])).tint(1))
    bucket = take('wooden_bucket_01', tris=900); put(bucket, (8.62, 0, 7.02), (0, 1, 0), .95, .9); put(take('ceramic_vase_04', tris=900), (8.60, 0, 6.62), (0, 2, 0), 1.1, V([.9, .8, .7]))
    S.add('table', tube([(8.95, 0, 3.66), (8.93, 1.32, 3.46)], .015, 7, .4, 6)); S.add('iron', v.block((.18, .24, .012), .004, .08, .3, '', 5, .004).move((8.95, .12, 3.68), (-.15, 0, 0)).tint(.6))
    v.ivy([(7.55, y_, H['z1'] + .06) for y_ in np.linspace(.1, 4.0, 12)], .42, 70, 13); v.ivy([(13.2, y_, H['z1'] + .06) for y_ in np.linspace(3.0, 4.3, 5)], .35, 24, 14)
    v.sign(2, (10.42, 2.72, H['z1'] + .74), v.EAST_, (10.42, 3.14, H['z1'] + .06), 'z')


def leaf():
    """Her door. It stands open from morning to evening. The hinge is at 0, and it opens inward."""
    planks = [v.block((.196, 2.12, .034), .005, .5, 1.0, '', 460 + i, .003, along='y').move((.10 + i * .20, 1.08, 0)).tint(R.uniform(.62, .85) * V([.86, .98, .84])) for i in range(6)]
    planks += [v.block((1.14, .11, .034), .006, .5, .9, '', 470, .003).move((.60, y, -.032)).tint(.6) for y in (.40, 1.75)]
    iron = [v.block((.62, .05, .010), .002, .3, .3, '', 1, .001).move((.33, y, .024)).tint(.5) for y in (.40, 1.75)] + [tube([(1.08, 1.02, .02), (1.08, 1.02, .07), (1.08, .90, .07), (1.08, .90, .02)], .008, 6, .2, 10).tint(.6)]
    return {'table': planks, 'iron': iron}


def build():
    front(); porch(); table(); garden()
