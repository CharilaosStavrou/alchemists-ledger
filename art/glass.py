"""
Tobias's workshop, seen from the square: a wide opening with a counter, racks of coloured glass in it, and behind them the furnace, the marver,
his pipes and shelves full of what he has made. Beside the door is the window with the swan. Used by village.py. Positions come from src/world/square/plan.ts.
"""
import json, math, os, random
import numpy as np
from corner import S, V, candle, join, lathe, mix, mnoise, noise3, put, ramp, rope, rows, sheet, smooth_profile, stone, take, tube
from mathutils import Vector
from room import Placed, bench, big, sack, small
import village as v

H, G = v.HOUSE['glassblower'], v.P['GLASS']
R = random.Random(77)
WARM = (1.05, .94, .80)
F, OP = G['furnace'], G['opening']
MID = (H['z0'] + H['z1']) / 2
U = lambda z: z - MID                                     # seen from the square, south is on the right

# Colours of real glass of the time: green of the forest, honey, blue from Saxony, the brown and purple of manganese, and a little costly red.
FOREST, HONEY, COBALT, PLUM, SEA, RUBY, CLEAR, OLIVE = (.30, .62, .26), (.86, .52, .08), (.06, .20, .80), (.42, .10, .46), (.16, .62, .62), (.78, .05, .07), (.78, .90, .88), (.52, .60, .14)

SHAPES = {
    'round': [(.0004, .006), (.034, .0), (.060, .012), (.078, .050), (.072, .092), (.042, .128), (.020, .146), (.0175, .206), (.025, .211), (.025, .220), (.0155, .220)],
    'tall': [(.0004, .006), (.034, .0), (.040, .012), (.040, .150), (.034, .180), (.015, .206), (.0135, .262), (.019, .266), (.019, .275), (.012, .275)],
    'cone': [(.0004, .006), (.050, .0), (.058, .010), (.050, .040), (.022, .118), (.0175, .150), (.0175, .176), (.025, .182), (.025, .190), (.0155, .190)],
    'beaker': [(.0004, .008), (.030, .0), (.033, .010), (.031, .030), (.036, .080), (.045, .124), (.0465, .128), (.043, .124), (.034, .080), (.029, .032), (.0004, .018)],
    'goblet': [(.0004, .004), (.040, .0), (.040, .006), (.012, .018), (.007, .040), (.010, .060), (.007, .074), (.030, .094), (.042, .128), (.044, .166), (.046, .170), (.041, .166), (.038, .128), (.026, .100), (.0004, .090)],
    'bowl': [(.0004, .010), (.032, .0), (.036, .010), (.070, .036), (.094, .072), (.097, .075), (.090, .072), (.066, .042), (.030, .020), (.0004, .018)],
    'jug': [(.0004, .008), (.044, .0), (.062, .020), (.070, .070), (.052, .130), (.030, .170), (.032, .215), (.040, .232), (.036, .232), (.027, .214), (.024, .172), (.046, .130), (.062, .070), (.0004, .020)],
    'vial': [(.0004, .005), (.015, .0), (.0185, .006), (.0185, .076), (.011, .090), (.010, .112), (.0145, .115), (.0145, .121), (.009, .121)],
}


SHOWN = []                                                # what stands on the racks: the game lets the sun throw its colour on the board below


def vessel(kind, at, tint, k=1.0, seed=0, sides=20, material='glass', prunts=0, handle=False, turn=0.0, lean=0.0, rings=22):
    """Something blown. The colour of the points is the colour of the glass, and it is deeper where the wall is thick."""
    p = lathe(smooth_profile([(r * k, y * k) for r, y in SHAPES[kind]], rings) if rings > 12 else [(r * k, y * k) for r, y in SHAPES[kind]], sides, None, seed, .035)
    top = p.v[:, 1].max(); deep = 1 - .28 * ramp(p.v[:, 1], top * .16, 0) - .12 * ramp(p.v[:, 1], top * .86, top)
    p.tint(V(tint)).tint(deep)
    parts = [p]
    for i in range(prunts):                              # drops of glass that were set on it, so that a greasy hand does not slip
        a = i * math.tau / max(1, prunts // 2) + (i % 2) * .5; y = (.052 if i % 2 else .078) * k; r_ = float(np.interp(y, [.03 * k, .08 * k, .124 * k], [.032 * k, .036 * k, .045 * k]))
        b = lathe([(.0004, .0), (.0075 * k, .002 * k), (.0055 * k, .006 * k), (.0004, .0075 * k)], 7); b.move((0, 0, 0), (math.pi / 2, 0, 0)).move((0, y, r_)); b.v = b.v @ v.rot(0, a, 0).T; parts.append(b.tint(V(tint) * .8))
    if handle:
        parts.append(tube([(.032 * k, .205 * k, 0), (.080 * k, .200 * k, 0), (.092 * k, .140 * k, 0), (.064 * k, .086 * k, 0)], lambda t: .0072 * k * (1.1 - .3 * t), 7, .2, 14).tint(V(tint) * .85))
    q = join(parts).move(at, (lean, turn, 0))
    return S.add(material, q) if material else q


def swan(k=1.0, bird='swan', tint=(.80, .92, .94)):
    """
    One piece of glass, drawn out while it was soft. He swims, so he has no feet. bird='almost' is the one that Tobias made before him. It looks along -x, and its
    middle lies at 0. A body like a drop that was pulled out behind, two wings that are lifted a little, and the neck, which is all that matters.
    """
    n = 26

    def body(s, t):
        a = s * math.tau; l = mix(-.118, .150, t)
        r_ = .070 * math.sin(min(1, t * 1.10 + .02) * math.pi) ** .62 * (1 - .42 * t) + .002
        up = .020 * t ** 2.2 * 2.6                       # the tail is drawn up
        return (l, .052 + up + math.sin(a) * r_ * (.86 if math.sin(a) > 0 else .70), math.cos(a) * r_ * .92)
    b = sheet(n, 20, body, lambda s, t: (s, t), closed_u=True); b.flip() if b.normals()[n * 10 + 6].dot(b.v[n * 10 + 6] - V([0, .05, 0])) < 0 else None
    parts = [b.tint(V(tint) * .92)]
    for side in (-1, 1):                                  # each wing a leaf of glass with three grooves
        def wing(s, t):
            l = mix(-.062, .168, t); wide = .066 * math.sin(min(1, t * 1.02 + .06) * math.pi) ** .7
            up = .058 + .030 * t + (s - .15) * wide * 1.35 + .004 * math.cos(s * 3 * math.tau) * (1 - t)
            return (l + .012 * s, up, side * (.060 + .020 * math.sin(s * math.pi) - .030 * t ** 2 + .012 * s))
        w = sheet(9, 14, wing, lambda s, t: (s, t)); back = w.copy(); back.v = back.v - w.normals() * .005; back.flip(); parts += [w.tint(V(tint)), back.tint(V(tint) * .9)]
    if bird == 'swan':
        line = [(-.098, .066, 0), (-.142, .108, 0), (-.150, .162, 0), (-.112, .214, 0), (-.088, .262, 0), (-.110, .306, 0), (-.150, .312, 0), (-.176, .288, 0)]
        thick = lambda t: .0245 - .0140 * min(1, t * 1.5) + .0062 * math.exp(-((t - .93) / .055) ** 2)
        beak = [(-.176, .290, 0), (-.196, .272, 0), (-.212, .262, 0)]
    else:
        # The one before: nearly a swan. The neck was too cold for a moment, and has a corner in it.
        line = [(-.094, .068, 0), (-.136, .100, .004), (-.146, .142, .006), (-.112, .176, .002), (-.092, .206, -.006), (-.112, .236, -.004), (-.146, .238, .004), (-.170, .220, .006)]
        thick = lambda t: .027 - .010 * min(1, t * 1.4) + .0085 * math.exp(-((t - .90) / .09) ** 2)
        beak = [(-.176, .220, .006), (-.198, .206, .006), (-.216, .204, .006)]
    parts.append(tube(line, thick, 12, .2, 44).tint(V(tint)))
    parts.append(tube(beak, lambda t: .0085 * (1 - .62 * t), 8, .2, 8).tint(V([.92, .46, .10])))
    p = join(parts); p.v = p.v * k
    return p


def front():
    h = H; top = h['eaves']; W = v.half(h, 'w'); door = U(h['door']['z']); dw, dh = .50, 2.08
    a, b = U(OP['z0']), U(OP['z1']); s_ = G['swan']; sw, sl, sh = U(s_['z']), s_['w'], (s_['y0'], s_['y1'])
    with v.wall_of(h, 'w') as w:
        holes = [(door - dw - .1, door + dw + .1, 0, dh + .1), (a, b, 0, OP['top']), (sw - sl, sw + sl, *sh)]
        v.skin('masonry', -W, W, 0, top + .25, tile=1.9, step=.22, rough=.035, seed=71, holes=holes, tint=(1.05, .97, .88))
        for e in (-1, 1):                                 # corners of dressed stone
            for i, (y0_, y1_) in enumerate(rows(0, top - .1, .28, .38)):
                k = .50 if i % 2 else .34; stone((k, y1_ - y0_ - .012, .26), (e * (W - k / 2 + .02), (y0_ + y1_) / 2, -.06), skip='b', step=.2).tint(.97)
        # The door: frame, step.
        for e in (-1, 1):
            v.beam((.16, dh + .1, .28), (door + e * (dw + .08), (dh + .1) / 2, -.01), along='y', jag=.012, step=.22, radius=.03)
        v.beam((2 * dw + .46, .20, .30), (door, dh + .14, .0), jag=.012, step=.2, radius=.03, shade=1.05)
        stone((1.36, .13, .50), (door, -.015, .20), radius=.035, jag=.008, step=.10, skip='d').tint(.92)
        # The opening: two posts, a lintel out of one oak, and planks below the counter.
        for u in (a - .06, b + .06):
            v.beam((.20, OP['top'] + .02, .30), (u, OP['top'] / 2, -.02), along='y', jag=.014, step=.22, radius=.034)
            v.beam((.10, .62, .10), (u + (.24 if u < 0 else -.24) * (1 if u < b else 1), OP['top'] - .22, -.02), (0, 0, (-.80 if u < (a + b) / 2 else .80)), along='y', jag=.008, step=.2, radius=.02)
        v.beam((b - a + .72, .30, .34), ((a + b) / 2, OP['top'] + .15, .0), jag=.018, step=.2, radius=.045, shade=1.02)
        u = a + .04
        while u < b - .05:
            k = min(R.uniform(.17, .25), b - u); S.add('table', v.block((k - .008, OP['sill'] - .10, .04), .006, .24, 1.0, 'b', R.randrange(9999), .004, along='y').move((u + k / 2, (OP['sill'] - .10) / 2 + .03, .02)).tint(R.uniform(.60, .86) * V([.98, .94, .86]))); u += k
        v.beam((b - a, .09, .07), ((a + b) / 2, .20, .06), jag=.006, step=.26, radius=.014, shade=.8)
        # The window of the swan: a stone sill, deep as a shelf, a frame, and two leaves with small panes that stand open.
        stone((2 * sl + .34, .11, .44), (sw, sh[0] - .055, -.02), skip='', step=.12, radius=.03).tint(1.0)
        for e in (-1, 1):
            v.beam((.10, sh[1] - sh[0] + .14, .26), (sw + e * (sl + .04), (sh[0] + sh[1]) / 2, -.03), along='y', jag=.006, step=.2, radius=.016)
        v.beam((2 * sl + .34, .15, .28), (sw, sh[1] + .08, -.02), jag=.008, step=.2, radius=.022)
        for e in (-1, 1):
            ang = e * 1.95; hinge = V([sw + e * (sl + .08), 0, .12]); way = V([math.cos(ang) if e < 0 else -math.cos(ang), 0, abs(math.sin(ang))]) if False else V([e * .36, 0, .93]); way = way / np.linalg.norm(way); wide = sl * .92; mid = hinge + way * wide / 2
            turn = math.atan2(-way[2], way[0]); y = (sh[0] + sh[1]) / 2; tall = sh[1] - sh[0] - .04
            for face in (-1, 1):
                q = sheet(1, 1, lambda s, t: ((s - .5) * (wide - .08), (t - .5) * (tall - .08), .004 * face), lambda s, t: ((s - .5) * wide + 10, (t - .5) * tall + 10)); q.flip() if q.normals()[0][2] * face < 0 else None
                S.add('panes', q.move((mid[0], y, mid[2]), (0, turn, 0)).tint(V([0, .5, R.random()])))
            for size, off in (((wide, .045, .035), (0, tall / 2 - .02, 0)), ((wide, .045, .035), (0, -tall / 2 + .02, 0)), ((.045, tall, .035), (-wide / 2 + .02, 0, 0)), ((.045, tall, .035), (wide / 2 - .02, 0, 0))):
                S.add('table', v.block(size, .006, .3, .9, '', R.randrange(999), .002).move(off).move((mid[0], y, mid[2]), (0, turn, 0)).tint(.66))
        for u in np.linspace(-W + .5, W - .5, 6):         # rafters that show below the eaves
            v.beam((.12, .15, .56), (u, top - .42, .22), (.87, 0, 0), along='z', jag=.008, step=.3, radius=.02, shade=.85)
        v.rail(-W, W, top + .02, .20, .22, .02)


def inside():
    """One room from wall to wall, as far as one can look into it."""
    x0, x1, z0, z1, top = H['x0'] + .30, 19.0, H['z0'] + .30, H['z1'] - .30, 3.35
    for i, ((ax, az), (bx, bz)) in enumerate((((x1, z0), (x1, z1)), ((x0, z0), (x1, z0)), ((x1, z1), (x0, z1)))):
        L = math.hypot(bx - ax, bz - az); n = round(L / .45)
        q = sheet(n, 7, lambda s, t: (mix(ax, bx, s) + .03 * mnoise.noise(Vector((s * 5, t * 4, i))), t * (top + .1), mix(az, bz, s) + .03 * mnoise.noise(Vector((s * 5 + 9, t * 4, i)))), lambda s, t: (s * L / 1.8, t * top / 1.8))
        mid = V([(x0 + x1) / 2, 1.5, (z0 + z1) / 2]); q.flip() if q.normals()[n + 4].dot(mid - q.v[n + 4]) < 0 else None
        S.add('masonry', q.tint(V([.98, .88, .76])).tint(1 - .5 * ramp(q.v[:, 1], 1.8, 3.2)))
    # The back of the front wall, seen past the furnace in the glow.
    floor = sheet(14, 14, lambda s, t: (mix(x0 - .3, x1, s), .015 + .012 * mnoise.noise(Vector((s * 9, t * 9, 2))), mix(z0, z1, t)), lambda s, t: (s * 2.6, t * 2.6)); floor.flip() if floor.normals()[40][1] < 0 else None
    S.add('mud', floor.tint(V([.80, .72, .64])))
    for i in range(9):                                    # slabs where he stands
        a, b = i % 3, i // 3; stone((.52, .08, .46), (14.55 + a * .56 + R.uniform(-.02, .02), .0, 8.55 + b * .50 + R.uniform(-.02, .02)), (0, R.uniform(-.05, .05), 0), skip='d', step=.16, radius=.03).tint(R.uniform(.62, .82))
    ceil = sheet(8, 8, lambda s, t: (mix(x0 - .3, x1, s), top, mix(z0, z1, t)), lambda s, t: (s * 4, t * 4)); ceil.flip() if ceil.normals()[20][1] > 0 else None; S.add('table', ceil.tint(.20))
    for z in np.linspace(z0 + .5, z1 - .5, 4):
        v.beam((x1 - x0 + .3, .20, .17), ((x0 + x1) / 2 - .1, top - .12, z), jag=.014, step=.4, radius=.03, shade=.42)
    furnace(); bench_things(); shelves()


def furnace():
    """A beehive of clay and field stone, three mouths, and a fire that never goes out. What glows is drawn like the coals of the smithy."""
    x, z, r, high, m = F['x'], F['z'], F['r'], F['high'], F['mouth']
    q = random.Random(5)
    # The base of stones, and the dome over it, smeared with clay by hand, cracked and black round its mouths.
    n = 15
    for c in range(3):
        for i in range(n):
            a = (i + .5 * (c % 2)) / n * math.tau
            if math.cos(a) > .55:                         # nobody sees it from behind
                continue
            stone((.40, .235, .26), (x + math.cos(a) * (r + .02), .12 + c * .235, z + math.sin(a) * (r + .02)), (0, math.pi / 2 - a, 0), step=.13, radius=.04, jag=.014, skip='').tint(.62 + .12 * c)
    mouths = [(math.atan2(m['z'] - z, m['x'] - x), m['y'], m['r']), (math.atan2(m['z'] - z, m['x'] - x) + 1.15, 1.10, .11), (math.atan2(m['z'] - z, m['x'] - x) - 1.05, 1.10, .11)]

    def dome(s, t):
        a = s * math.tau; up = t * math.pi / 2; y = .70 + (high - .70) * math.sin(up) ** .92; r_ = r * math.cos(up) ** .62 * 1.02
        k = 1 + .030 * mnoise.fractal(Vector((math.cos(a) * 2.2, y * 2.2, math.sin(a) * 2.2)), 1, 2, 3)
        return (x + math.cos(a) * r_ * k, y, z + math.sin(a) * r_ * k)
    d = sheet(60, 22, dome, lambda s, t: (s * 5, t * 1.6), closed_u=True); d.flip() if d.normals()[300].dot(d.v[300] - V([x, 1, z])) < 0 else None
    middle = V([V([x + math.cos(a) * r, y, z + math.sin(a) * r]) for a, y, _ in mouths]); far = np.min(np.linalg.norm(d.v[:, None] - middle[None], axis=2) - V([k for _, _, k in mouths])[None], axis=1)
    keep = [min(far[i] for i in f) > -.015 for f in d.f]
    soot = ramp(far + .05 * noise3(d.v, 5, 3, 3), .34, .0); d.tint(V([.92, .70, .52])).tint(1 - .74 * soot).tint(np.clip(1 + noise3(d.v, 3, 3, 1) * .35, .6, 1.25)); d.keep(keep); S.add('plaster', d)
    for a, y, k in mouths:                                # a collar round each mouth, and what one sees in it
        at = V([x + math.cos(a) * r * .93, y, z + math.sin(a) * r * .93]); out = V([math.cos(a), 0, math.sin(a)]); side = V([-out[2], 0, out[0]])
        S.add('plaster', tube([at + out * .05 + side * math.cos(b) * (k + .035) + V([0, math.sin(b) * (k + .035), 0]) for b in np.linspace(0, math.tau, 15)[:-1]], .048, 8, .5, 40, closed=True).tint(V([.55, .36, .25])))
        hole = sheet(18, 5, lambda s, t: tuple(at + side * math.cos(s * math.tau) * k * 1.12 * (1 - .15 * t) + V([0, math.sin(s * math.tau) * k * 1.12 * (1 - .15 * t), 0]) - out * t * .34 + out * .05), lambda s, t: (s, t), closed_u=True)
        hole.flip() if hole.normals()[40].dot(at - out * .1 - hole.v[40]) < 0 else None
        S.add('coal', hole.tint(np.stack([np.clip(.35 + .65 * (np.arange(len(hole.v)) // 18) / 3, 0, 1), np.full(len(hole.v), .3), np.full(len(hole.v), .5)], 1)))
        back = sheet(12, 2, lambda s, t: tuple(at - out * .29 + side * math.cos(s * math.tau) * k * t * 1.02 + V([0, math.sin(s * math.tau) * k * t * 1.02, 0])), lambda s, t: (s, t), closed_u=True); back.flip() if back.normals()[16].dot(out) < 0 else None
        S.add('coal', back.tint(V([1.0, .3, .5])))
    # The fire hole below, on his side, with embers that have fallen out.
    a = mouths[0][0] + .06; at = V([x + math.cos(a) * (r + .03), .30, z + math.sin(a) * (r + .03)]); out = V([math.cos(a), 0, math.sin(a)]); side = V([-out[2], 0, out[0]])
    q_ = sheet(8, 4, lambda s, t: tuple(at + side * (s - .5) * .42 + V([0, (t - .5) * .40 - .02, 0]) + out * .13), lambda s, t: (s, t)); q_.flip() if q_.normals()[12].dot(out) < 0 else None; S.add('coal', q_.tint(V([.62, .2, .5])))
    stone((.62, .14, .22), tuple(at + out * .12 + V([0, .26, 0])), (0, math.pi / 2 - a, 0), step=.12, skip='').tint(.5)
    for e in (-1, 1):
        stone((.15, .42, .22), tuple(at + out * .12 + side * e * .285 + V([0, -.04, 0])), (0, math.pi / 2 - a, 0), step=.12, skip='').tint(.5)
    for i in range(26):
        t = q.random(); p = at + out * (.16 + .30 * t) + side * q.uniform(-.2, .2); v.pebble(q.uniform(.03, .065), (p[0], .035, p[2]), 900 + i, 'coal', (max(.03, .75 - t) * q.uniform(.5, 1), q.random(), .5))
    v.dome('ash', tuple(at + out * .30 + V([0, -.29, 0])), .36, .34, .05, 6, tint=(.8, .78, .75))
    # A hood of boards draws the smoke up.
    q_ = sheet(28, 9, lambda s, t: (lambda a, k: (mix(x, 17.6, t) + math.cos(a) * mix(.62, .36, t ** .6) * k, mix(1.72, 3.5, t), mix(z, 8.35, t) + math.sin(a) * mix(.62, .36, t ** .6) * k))(s * math.tau, 1 + .03 * mnoise.noise(Vector((math.cos(s * math.tau) * 2, t * 4, 3)))), lambda s, t: (s * 3, t * 1.4), closed_u=True)
    q_.flip() if q_.normals()[100].dot(q_.v[100] - V([x, q_.v[100][1], z])) < 0 else None
    S.add('plaster', q_.tint(V([.80, .62, .48])).tint(1 - .55 * ramp(q_.v[:, 1], 2.1, 3.3)))
    # Its light. The mouth is the lamp of the room.
    v.INSIDE.append(('forge', (m['x'] - .14, m['y'] + .02, m['z']), 110, .12)); v.INSIDE.append(('forge', (m['x'] - .22, .34, m['z'] + .02), 26, .10))
    for a, y, k in mouths[1:]:
        v.INSIDE.append(('forge', (x + math.cos(a) * (r + .14), y, z + math.sin(a) * (r + .14)), 26, .08))


def bench_things():
    M, L, P_ = G['marver'], G['lehr'], G['pipes']
    # The marver: a slab of iron, polished by ten thousand turns, on a block of oak.
    S.add('iron', v.block((2 * M['w'], .05, 2 * M['d']), .008, .06, .6, '', 5, .0008).move((M['x'], M['top'] - .025, M['z'])).tint(1.0)); S.add('bark', lathe([(.25, 0), (.24, .1), (.235, .4), (.25, M['top'] - .05)], 20, .5, 3, .05).move((M['x'], 0, M['z'])).tint(.8))
    # The lehr: a box of bricks where finished things cool for a night. Its lid is off.
    x, z, w, d, top = L['x'], L['z'], L['w'], L['d'], L['top']
    for y0_, y1_ in rows(0, top, .13, .17):
        for (ax, az, bx, bz) in ((x - w, z - d, x + w, z - d), (x - w, z - d, x - w, z + d)):
            n = math.hypot(bx - ax, bz - az); u = 0
            while u < n - .02:
                k = min(R.uniform(.18, .26), n - u); t = (u + k / 2) / n; stone((k - .008, y1_ - y0_ - .008, .12), (mix(ax, bx, t), (y0_ + y1_) / 2, mix(az, bz, t)), (0, math.pi if az == bz else -math.pi / 2, 0), step=.2, radius=.012, jag=.005, skip='').tint(V([.86, .52, .38]) * R.uniform(.8, 1.1)); u += k
    S.add('ash', v.block((2 * w - .1, .04, 2 * d - .1), .01, .1, .5, '', 3, .01).move((x, top - .12, z)).tint(.8))
    for i, (a, b, kind, tint) in enumerate(((-.28, -.06, 'round', HONEY), (-.06, .08, 'beaker', FOREST), (.12, -.08, 'jug', SEA), (.32, .04, 'bowl', COBALT))):
        vessel(kind, (x + a, top - .10, z + b), tint, 1.0, i, 14)
    # Pipes and rods lean in a rack by the wall. The one he works with is a part that moves.
    v.beam((1.3, .07, .08), (P_['x'], 1.26, P_['z'] - .02 - .3), jag=.006, step=.2, radius=.012, shade=.8)
    for i in range(6):
        a = P_['x'] - .5 + i * .2; S.add('iron', tube([(a, .02, P_['z'] + .05 - .3), (a + .02, 1.52, P_['z'] - .12 - .3)], .0105 if i % 2 else .008, 7, .3, 3).tint(.85)); S.add('table', tube([(a + .013, 1.0, P_['z'] - .06 - .3), (a + .018, 1.36, P_['z'] - .10 - .3)], .0155, 7, .3, 2).tint(.8))
    # Against that wall a low partition, or one would look from his door straight into the furnace.
    for i in range(5):
        S.add('table', v.block((.02 + .28, 1.9, .04), .006, .4, 1.0, '', 620 + i, .004, along='y').move((P_['x'] - .58 + i * .29, .96, P_['z'] - .42)).tint(R.uniform(.40, .56)))
    # On the block beside the marver: jacks, shears, a wooden paddle, a wet newspaper of its day: a wad of wool. Below it a tub of water.
    b_ = take('wooden_bucket_01', tris=700); put(b_, (15.72, 0, 10.42), (0, .4, 0), 1.15, .8); S.add('water', lathe([(.001, 0), (.13, 0)], 16, .4).move((15.72, .22, 10.42)))
    S.add('iron', tube([(14.92, .885, 10.24), (15.05, .905, 10.30), (15.18, .885, 10.26), (15.05, .900, 10.22), (14.92, .885, 10.18)], .007, 6, .2, 18).tint(.7)); S.add('table', v.block((.20, .02, .06), .005, .05, .5, '', 8, .001).move((15.30, .872, 10.50), (0, .5, 0)).tint(.9))
    # Raw glass in a basket, broken pieces of every colour, ash and sand in sacks.
    basket = take('wicker_basket_02', 'wicker_basket_02_base', tris=700)
    for k_, (bx, bz, tints) in enumerate(((14.35, 10.42, (FOREST, SEA, OLIVE)), (18.2, 10.3, (COBALT, PLUM, RUBY, HONEY)))):
        put(basket, (bx, 0, bz), (0, k_ * 2.0, 0), 2.0, V([.84, .78, .68])); rim = float(basket.v[:, 1].max()) * 2.0
        for i in range(30):
            a, t = R.uniform(0, 6.28), math.sqrt(R.random()) * .17; g = v.pebble(R.uniform(.05, .09), (bx + math.cos(a) * t, rim - .02 + .05 * (1 - t / .17), bz + math.sin(a) * t), 1500 + i + 40 * k_, 'glass', tints[i % len(tints)], 1)
    sack((18.4, 0, 6.2), .24, .62, 81, turn=.4); sack((17.9, 0, 5.9), .22, .56, 82, turn=2, open_=((.86, .84, .80), .02, 'ash'))
    # Split wood, ready for the night.
    for row, count in enumerate((8, 7, 6, 5)):
        for i in range(count):
            v.lay_log(S, R.uniform(.42, .50), R.uniform(.045, .065), (15.0 + i * .125 + (row % 2) * .06, .07 + row * .11, 5.86), (0, math.pi / 2 + R.uniform(-.06, .06), 0), R.randrange(9999), R.random() < .6)


def shelves():
    """Boards along the back and the north wall. Everything there is lit by the furnace alone, and glows."""
    q = random.Random(15); kinds = ('round', 'tall', 'beaker', 'jug', 'goblet', 'bowl', 'cone'); tints = (FOREST, HONEY, SEA, COBALT, PLUM, OLIVE, RUBY, CLEAR)
    for (ax, az, bx, bz, face, ys) in ((18.80, 7.15, 18.80, 5.65, 'x', (1.10, 1.50, 1.90, 2.30)), (18.80, 10.35, 18.80, 9.95, 'x', (1.5, 1.9, 2.3)), (14.3, 5.72, 17.3, 5.72, 'z', (1.42, 1.84, 2.24))):
        L = math.hypot(bx - ax, bz - az)
        for y in ys:
            m = ((ax + bx) / 2, y, (az + bz) / 2); S.add('table', v.block((.26, .035, L) if face == 'x' else (L, .035, .26), .006, .4, .9, '', int(y * 100), .003).move(m).tint(.62)); u = .12
            while u < L - .06:
                t = u / L; kind = q.choice(kinds); k = q.uniform(.85, 1.15); vessel(kind, (mix(ax, bx, t) + q.uniform(-.03, .03), y + .018, mix(az, bz, t) + q.uniform(-.03, .03)), q.choice(tints), k, q.randrange(99), 10, handle=kind == 'jug', turn=q.uniform(0, 6), rings=8); u += {'bowl': .24, 'jug': .20, 'round': .19}.get(kind, .14) * k + q.uniform(.0, .05)


def counter():
    """The board where one buys, and on both its ends a rack of glass that the evening sun shines through."""
    C = G['counter']; y = C['top']; x = C['x']; mid, long_ = (OP['z0'] + OP['z1']) / 2, OP['z1'] - OP['z0']
    for i, d in enumerate((-.20, .0, .20)):
        S.add('table', v.block((.196, .058, long_ - .02), .012, .16, 1.0, '', 640 + i, .004, along='z').move((x + d, y - .029, mid)).tint(R.uniform(.96, 1.14)))
    ys = G['rack']['shelves']; rx = G['rack']['x'] + .04
    q = random.Random(8)
    show = [  # shelf by shelf, from the bottom to the top. The largest stand low.
        [('jug', FOREST), ('round', HONEY), ('bowl', COBALT), ('tall', SEA)], [('goblet', RUBY), ('beaker', FOREST), ('cone', PLUM), ('beaker', HONEY)],
        [('round', SEA), ('goblet', COBALT), ('vial', RUBY), ('tall', OLIVE)], [('beaker', CLEAR), ('cone', HONEY), ('vial', COBALT), ('beaker', PLUM)]]
    for r_, K in enumerate(G['racks']):
        a, b = K['z0'], K['z1']; high = OP['top'] - .06
        for z in (a + .02, b - .02):
            v.beam((.05, high - y, .045), (rx + .09, (high + y) / 2, z), along='y', jag=.004, step=.2, radius=.008, shade=.85); v.beam((.045, high - y, .04), (rx - .10, (high + y) / 2, z), along='y', jag=.004, step=.2, radius=.008, shade=.85)
        for s_, yy in enumerate([y, *ys]):
            if s_:
                S.add('table', v.block((.24, .022, b - a), .004, .2, .8, '', 660 + s_ + 9 * r_, .002, along='z').move((rx, yy, (a + b) / 2)).tint(.85))
            row = show[(s_ + r_ * 2) % 4]; n = 4 if s_ else 3; room_ = (b - a - .06) / n
            for i in range(n):
                kind, tint = row[(i + r_) % 4]; k = {'jug': 1.12, 'bowl': .78, 'round': .92}.get(kind, 1.05) * (1.0 if s_ < 3 else .95); at = (rx + (.035 if i % 2 else -.035), yy + (.012 if s_ else .001), a + .03 + room_ * (i + .5)); SHOWN.append([round(c, 3) for c in (*at, max(r for r, _ in SHAPES[kind]) * k, max(y for _, y in SHAPES[kind]) * k, *tint)]); vessel(kind, at, tint, k, q.randrange(99), 22, handle=kind == 'jug', prunts=8 if kind == 'beaker' else 0, turn=q.uniform(0, 6))
    # What lies between: bottles in a crate with straw, one glass that he drinks from, a cloth, a pair of shears.
    z = 9.28; crate = small('wooden_crate_01', tris=700); put(crate, (x + .02, y, z + .42), (0, .12, 0), .52, .8, 'props2'); q2 = random.Random(3)
    for i in range(5):
        vessel('vial' if i % 2 else 'tall', (x - .10 + .06 * i, y + .05, z + .36 + .10 * (i % 2)), (CLEAR, FOREST, SEA, CLEAR, HONEY)[i], .95, i, 12)
    rag = sheet(10, 10, lambda s, t: (x + (s - .5) * .24, y + .006 + .010 * math.sin(s * 9 + t * 4) * math.sin(t * 7), 9.02 + (t - .5) * .20), lambda s, t: (s * .5, t * .4)); rag.flip() if rag.normals()[60][1] < 0 else None; S.add('linen', rag.tint(V([.80, .82, .78])))
    vessel('beaker', (x + .10, y, 9.04), CLEAR, 1.0, 4, 20, prunts=6)


def sides():
    """What one sees past the corners: the wall with the vine in the East street, the wall beside the wood, both gables and the roof."""
    h = H; top = h['eaves']
    for side, seed in (('s', 73), ('n', 74)):
        W = v.half(h, side)
        with v.wall_of(h, side) as w:
            u0 = -2.6 if side == 's' else None
            wins = [(-1.7, 1.55, .72, .80, .8), (.9, 1.55, .72, .80, .5)] if side == 's' else []
            v.skin('masonry', -W, W, 0, top + .1, tile=1.9, step=.34, rough=.035, seed=seed, tint=(1.03, .95, .86))
            for u, y, a, b, lit in wins:
                v.window(w, u, y, a, b, lit, near=True, hours=.8, deep=v.ON)
        v.gable_wall(h, side, top, tint=v.TONES['glassblower'], near=False, holes=((0, top + 1.15, .62, .72, .6 if side == 's' else .3),), seed=seed, step=.5)
    v.roof(h['x0'], h['x1'], h['z0'], h['z1'], top, h['ridge'], 'z', 'tile', over=.55, gable=.34, seed=75)
    # The vine, on hooks, and what grapes there are.
    v.ivy([(15.0 + .25 * i, .1 + i * .28, h['z1'] + .09) for i in range(10)], .55, 74, 21); v.ivy([(17.4, .1 + i * .3, h['z1'] + .09) for i in range(9)], .45, 40, 22)
    q = random.Random(2)
    for i in range(9):
        gx, gy = q.uniform(14.6, 17.2), q.uniform(1.5, 2.7)
        for k in range(13):
            t = k / 13; a = k * 2.4; S.add('clay', lathe([(.0004, -.011), (.009, -.006), (.011, 0), (.009, .006), (.0004, .011)], 6).move((gx + math.cos(a) * .024 * (1 - t), gy - t * .11, h['z1'] + .15 + math.sin(a) * .02 * (1 - t))).tint(V([.42, .24, .46])))


def outside():
    # The bed below the window: a rim of stones, earth, and flowers that have been told not to grow past the sill.
    b = G['bed']; q = random.Random(31)
    z = b['z0']
    while z < b['z1'] - .05:
        k = min(q.uniform(.16, .26), b['z1'] - z); stone((.12, .20, k - .012), (b['x0'] + .06, .06, z + k / 2), (0, q.uniform(-.06, .06), 0), skip='d', step=.1, radius=.03).tint(.8); z += k
    for zz in (b['z0'] + .05, b['z1'] - .05):
        stone((b['x1'] - b['x0'] - .1, .19, .12), ((b['x0'] + b['x1']) / 2 + .05, .06, zz), skip='d', step=.1, radius=.03).tint(.78)
    earth = sheet(6, 10, lambda s, t: (mix(b['x0'] + .08, b['x1'] + .1, s), .12 + .02 * mnoise.noise(Vector((s * 5, t * 9, 1))), mix(b['z0'] + .06, b['z1'] - .06, t)), lambda s, t: (s * .6, t * 1.2)); earth.flip() if earth.normals()[30][1] < 0 else None; S.add('ash', earth.tint(V([.52, .40, .30])))
    for i in range(12):
        zz = mix(b['z0'] + .16, b['z1'] - .16, i / 11); kind = ('daisy', 'lavender', 'daisy', 'broad')[i % 4]; k = q.uniform(.85, 1.1)
        v.tuft((b['x0'] + .24 + .18 * (i % 2), .10, zz), .30 * k, (.40 if kind != 'broad' else .26) * k, kind, 3, q.uniform(.9, 1.1))
    # Wood for a week, between two posts, up to Elsa's wall: nobody passes there.
    w = G['wood']; r = random.Random(14)
    for x_ in (w['x'], w['x'] + .52):
        row = 0; y = .07
        while y < w['high']:
            z = w['z0'] + .04 + (row % 2) * .06
            while z < w['z1'] - .05:
                rad = r.uniform(.050, .076); v.lay_log(S, r.uniform(.46, .52), rad, (x_ + r.uniform(-.02, .02), y + rad * .2, z + rad), (0, r.uniform(-.05, .05), 0), r.randrange(9999), r.random() < .5); z += rad * 2 + .006
                if x_ > w['x'] and y < w['high'] - .3:   # behind it only the top is seen
                    z += .5
            y += .118; row += 1
    for z in (w['z0'] + .0, w['z1'] + .02):
        v.beam((.08, w['high'] + .25, .08), (w['x'] - .02, (w['high'] + .25) / 2, z), along='y', jag=.007, step=.3, radius=.014)
    v.lamp(v.P['LANTERNS'][7], (13.55, 2.62, v.P['LANTERNS'][7][2])); v.sign(4, (12.86, 2.42, 6.62), 0, (13.56, 2.86, 6.62), 'x')
    # A barrow with sand from the river, two crates with straw, a pipe that went wrong.
    crate = small('wooden_crate_01', tris=900); put(crate, (13.24, 0, 11.10 - .26), (0, .2, 0), .74, .8, 'props2')
    for i in range(4):
        vessel(('tall', 'round', 'cone', 'tall')[i], (13.10 + .09 * i, .10, 10.76 + .06 * (i % 2)), (FOREST, SEA, CLEAR, OLIVE)[i], 1.05, i, 12)
    v.straw(13.1, 10.7, .5, 40, 31)


def parts():
    """What moves: the two shutters of the opening, his pipe, and the bird in the window. The glass on the pipe is drawn by the game, because it grows."""
    pipe = [tube([(0, 0, -.62), (0, 0, .2), (0, 0, .78)], lambda t: .0090 if t < .96 else .0125, 8, .3, 16).tint(.85)]
    wood = [tube([(0, 0, -.44), (0, 0, -.05)], .0150, 8, .3, 4).tint(.85)]
    return {**v.shutters('glass', OP, (.98, .92, .82), 700), 'pipe': {'iron': pipe, 'table': wood}, 'swan': {'glass': [swan(1.32)]}, 'almost': {'glass': [swan(1.25, 'almost', (.52, .78, .46))]}}


def build():
    front(); inside(); counter(); sides(); outside()
    json.dump(SHOWN, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/world/square/glass.json'), 'w'))
