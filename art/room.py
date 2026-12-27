"""
The whole workshop: walls, ceiling, furniture and every station, in the coordinates of the game.
corner.py makes the hearth and its wall of things, this file moves it into place and builds the rest.
Numbers that the game needs too (tables, vessels, zones) are in src/world/layout.ts. Keep both in step.
"""
import math, os, random
import numpy as np
from mathutils import Vector
import corner
from corner import (H, MAXX, MAXZ, MINX, MINZ, R, S, SMOKE, SOUTHWARD, WINDOW, beam, book, bottle, candle, herbs, jar,
                    lay_log, mix, moving, mortar, paper, put, ramp, rope, rows, stone, take)
from kit import Piece, Scene, V, block, lathe, mnoise, noise3, rot, sheet, smooth_profile, tube

NORTH, SOUTH = MINZ + SOUTHWARD, MAXZ + SOUTHWARD        # -3 and 3
BENCH, DESK = .90, .82
MORTAR = (-3.0, BENCH, -2.46)
STILL = (3.22, BENCH, -1.03)
FUNNEL = (3.13, BENCH, .78)
BOOK = (-3.04, DESK, 2.04)
WEST_WINDOW = (1.97, 1.86, 1.22, 1.06)                   # z, y, width, height
DOOR_X = -.55
LAMP_AT = (0, 2.42, .35)
LAMP_R = .46
# Tips of all wicks. The game draws the flames, stage.py puts a light at each.
CANDLES = {'bench': [(-1.69, 1.091, -2.72), (-3.40, BENCH + .292, -2.72)], 'mantel': [(1.02, 2.131, -1.78), (1.13, 2.031, -1.83)],
           'shelf': [(-3.24, 1.02 + .128, .098)], 'desk': [(-3.50, DESK + .272, 1.36)], 'cabinet': [(2.62, 2.142, 2.62)], 'bottles': [(3.52, BENCH + .20, 1.52)],
           'lamp': [(LAMP_AT[0] + math.cos(i * math.tau / 6 + .3) * LAMP_R, LAMP_AT[1] + .172, LAMP_AT[2] + math.sin(i * math.tau / 6 + .3) * LAMP_R) for i in range(6)]}


class Placed:
    """Whatever is added inside this block is turned and moved together."""

    def __init__(self, at=(0, 0, 0), turn=0.0, scenes=None):
        self.at, self.turn = V(at, float), turn
        self.scenes = scenes or [S]

    def __enter__(self):
        self.before = [{k: len(v) for k, v in s.parts.items()} for s in self.scenes]
        self.smoke, SMOKE[0] = SMOKE[0], False
        return self

    def __exit__(self, *_):
        SMOKE[0] = self.smoke
        turn = rot(0, self.turn, 0)
        for s, before in zip(self.scenes, self.before):
            for k, pieces in s.parts.items():
                for p in pieces[before.get(k, 0):]:
                    p.v = p.v @ turn.T + self.at


# On every wall: u runs to the right as you look at it, y is up, d comes out of the wall.
WALLS = {'n': (0.0, (0, 0, NORTH)), 's': (math.pi, (0, 0, SOUTH)), 'w': (math.pi / 2, (MINX, 0, 0)), 'e': (-math.pi / 2, (MAXX, 0, 0))}


def on_wall(side):
    turn, at = WALLS[side]
    return Placed(at, turn)


# ---------------------------------------------------------------- walls
def plaster_wall(u0, u1, spots, seed, hole=None, smoke=False, step=.07):
    """
    Calm plaster on rubble. spots are the few places where it fell off: (u, y, half width, half height).
    hole is the deep opening of a window: (u0, u1, y0, y1).
    """
    def bare(u, y):
        n = mnoise.fractal(Vector((u * 2.6 + seed, y * 2.6, 3.3)), 1, 2, 3) * .30
        best = max([1 - math.hypot((u - a) / c, (y - b) / d) for a, b, c, d in spots] + [-9])
        foot = .62 - (y - .26) / .12 * .62 if y < .6 else -1
        return max(best, foot) + n
    in_hole = lambda u, y: hole is not None and hole[0] < u < hole[1] and hole[2] < y < hole[3]
    nx, ny = max(4, round((u1 - u0) / step)), round(H / step)
    us, ys = np.linspace(u0, u1, nx + 1), np.linspace(0, H, ny + 1)
    if hole:
        for edge, arr in ((hole[0], us), (hole[1], us), (hole[2], ys), (hole[3], ys)):
            arr[np.argmin(np.abs(arr - edge))] = edge
    F = np.array([[bare(u, y) for u in us] for y in ys])
    hidden = lambda u: smoke and abs(u) < .85
    keep = np.array([[F[j:j + 2, i:i + 2].mean() < 0 and not in_hole((us[i] + us[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) and not hidden((us[i] + us[i + 1]) / 2) for i in range(nx)] for j in range(ny)])
    gy, gx = np.gradient(F, ys, us)
    used, free = np.zeros((ny + 1, nx + 1), bool), np.zeros((ny + 1, nx + 1), bool)
    for j in range(ny):
        for i in range(nx):
            (used if keep[j, i] else free)[j:j + 2, i:i + 2] = True
    verts, index = [], {}
    for j, y in enumerate(ys):
        for i, u in enumerate(us):
            pu, py = u, y
            at_hole = hole and hole[0] - .01 <= u <= hole[1] + .01 and hole[2] - .01 <= y <= hole[3] + .01
            if used[j, i] and free[j, i] and not at_hole:
                g = gx[j, i] ** 2 + gy[j, i] ** 2
                k = np.clip(-F[j, i] / max(g, 1e-3), -.05, .05)
                pu, py = u + np.clip(gx[j, i] * k, -.035, .035), y + np.clip(gy[j, i] * k, -.035, .035)
            # Laid by hand: it swells and sinks by a centimetre or two.
            d = .02 + .016 * mnoise.fractal(Vector((u * .9 + seed, y * .9, 7)), 1, 2, 2) + .004 * mnoise.noise(Vector((u * 4 + seed, y * 4, 1)))
            index[j, i] = len(verts); verts.append((pu, py, d))
    faces, uvs, borders = [], [], {}
    uv = lambda k: (verts[k][0] / 1.6 + seed * .37, verts[k][1] / 1.6 + seed * .19)
    for j in range(ny):
        for i in range(nx):
            if not keep[j, i]:
                continue
            q = [index[j, i], index[j, i + 1], index[j + 1, i + 1], index[j + 1, i]]
            faces.append(q); uvs += [uv(k) for k in q]
            for a, b in zip(q, q[1:] + q[:1]):
                if (b, a) in borders:
                    del borders[b, a]
                else:
                    borders[a, b] = 1
    back = {}
    for a, b in borders:                                 # where it broke, it shows its thickness
        for k in (a, b):
            if k not in back:
                back[k] = len(verts); verts.append((verts[k][0], verts[k][1], verts[k][2] - .045))
        faces.append((b, a, back[a], back[b])); p, q = uv(a), uv(b)
        uvs += [q, p, (p[0], p[1] + .03), (q[0], q[1] + .03)]
    p = Piece(verts, faces, uvs, V([1.0, .975, .93]))
    q = p.v
    wide, small = noise3(q + [seed * 3, 0, 0], .8, 3, 5), noise3(q + [seed * 3, 0, 0], 3.0, 2, 6)
    p.tint(1 + wide[:, None] * V([.10, .10, .09]) + small[:, None] * .035)                       # slow clouds of tone, nothing spotty
    p.tint(.70 + .30 * ramp(q[:, 1] + wide * .4, .15, 1.0))                                      # splashed and rubbed near the floor
    p.tint(1 - .30 * ramp(q[:, 1] + wide * .5, 2.5, 3.2))                                        # smoke of years under the ceiling
    if smoke:
        p.tint(1 - .42 * ramp(np.abs(q[:, 0]) + wide * .35, 2.0, 1.1) * ramp(q[:, 1] + wide * .4, 1.2, 2.2))
    S.add('plaster', p)
    # Rubble behind, only where it can be seen.
    for y0_, y1_ in rows(0, H, .13, .24):
        u = u0
        while u < u1:
            w = R.uniform(.16, .4)
            cu, cy = u + w / 2, (y0_ + y1_) / 2
            seen = max(bare(cu + a * w / 2, cy + b * (y1_ - y0_) / 2) for a in (-1, 0, 1) for b in (-1, 0, 1)) > -.12
            if seen and not hidden(cu) and not (hole and hole[0] - .1 < cu < hole[1] + .1 and hole[2] < cy < hole[3]) and u1 - u > .1:
                w = min(w, u1 - u)
                out = .05 if cy < .3 else -.012
                s_ = stone((w - .014, y1_ - y0_ - .014, .16), (u + w / 2, cy, out - .08 + R.uniform(-.012, .012)), (0, R.uniform(-.03, .03), R.uniform(-.04, .04)), cull=.07, step=.13)
                s_.tint(.62 + .38 * ramp(s_.v[:, 1], 0, .3))
            u += w
    boxes = [(u0, u1, 0, H)] if not hole else [(u0, hole[0] - .02, 0, H), (hole[1] + .02, u1, 0, H), (hole[0] - .02, hole[1] + .02, 0, hole[2] - .02), (hole[0] - .02, hole[1] + .02, hole[3] + .02, H)]
    for a, b, c, e in boxes:
        if b - a > .05 and e - c > .05:
            mortar((b - a, e - c, .04), ((a + b) / 2, (c + e) / 2, -.040), skip='budlr', step=.16, amount=.012)
    # Low stones stand out from the wall, and need mortar of their own.
    for a, b in ([(u0, u1)] if not smoke else [(u0, -1.45), (1.45, u1)]):
        mortar((b - a, .385, .06), ((a + b) / 2, .1925, .000), skip='bdlr', step=.08, amount=.014)


def decal(cell, u, y, size, turn=0.0, strength=1.0, d=.043):
    """A crack, or a stain, laid on the plaster. cell: 0 crack, 1 long crack, 2 damp, 3 drips."""
    u0, v0 = (cell % 2) * .5, .5 if cell < 2 else 0
    c, s = math.cos(turn), math.sin(turn)

    def at(a, b):
        x_, y_ = (a - .5) * size[0], (b - .5) * size[1]
        return (u + x_ * c - y_ * s, y + x_ * s + y_ * c, d)
    p = sheet(5, 5, at, lambda a, b: (u0 + .004 + a * .492, v0 + .004 + b * .492))
    S.add('stain', p.tint(strength))


def opening(wx, wy, ww, wh, cols, rows_, seed):
    """A deep window in wall coordinates: splayed sides, a worn sill, a frame, lead and small panes."""
    x0, x1, y0, y1 = wx - ww / 2 - .09, wx + ww / 2 + .09, wy - wh / 2 - .05, wy + wh / 2 + .07
    kept = corner.WINDOW, corner.MINZ
    corner.WINDOW, corner.MINZ = (wx, wy, ww, wh), 0.0
    corner.window(x0, x1, y0, y1, cols, rows_, seed)
    corner.WINDOW, corner.MINZ = kept
    return x0, x1, y0, y1


def walls():
    wx, wy, ww, wh = WINDOW
    hole = lambda x, y, w, h: (x - w / 2 - .09, x + w / 2 + .09, y - h / 2 - .05, y + h / 2 + .07)
    with on_wall('n'):
        SMOKE[0] = True
        plaster_wall(MINX, MAXX, ((-3.42, 1.05, .16, .22), (3.42, 2.05, .24, .17)), 1, hole(wx, wy, ww, wh), smoke=True)
        SMOKE[0] = False
        opening(wx, wy, ww, wh, 4, 5, 77)
        decal(1, -2.45, 2.52, (.9, .9), .5); decal(0, 3.2, 1.25, (.62, .8), .1); decal(3, wx, .95, (.6, .5), 0, .9)
    # West: the big window over the desk. Looking west, u = -z.
    z, y, w, h = WEST_WINDOW
    with on_wall('w'):
        plaster_wall(-SOUTH, -NORTH, ((-2.86, .92, .15, .20), (.98, 2.62, .30, .14)), 2, hole(-z, y, w, h))
        opening(-z, y, w, h, 7, 6, 78)
        decal(0, -.72, 2.35, (.8, 1.0), -.2); decal(1, 1.95, 1.75, (1.0, 1.0), .15); decal(3, -z, 1.02, (1.2, .52), 0, .8); decal(2, 2.4, .8, (.7, .7), .4, .8)
    with on_wall('e'):
        plaster_wall(NORTH, SOUTH, ((-2.35, 1.72, .22, .15), (2.52, 2.35, .30, .20)), 3)
        decal(1, .15, 2.45, (1.1, 1.1), .1); decal(0, -.42, 1.45, (.8, 1.1), 0); decal(2, 1.9, 1.5, (.9, .8), .2, .9)
    with on_wall('s'):
        plaster_wall(-MAXX, -MINX, ((-.62, 2.42, .30, .17), (2.42, .86, .22, .30)), 4)
        decal(0, 1.85, 2.2, (.9, 1.1), .25); decal(1, -1.65, 1.9, (.9, .9), 0); decal(2, 3.0, 2.2, (.9, .8), 1.2, .9)
    S.add('dark', sheet(1, 1, lambda s, t: (mix(MINX, MAXX, s), H + .05, mix(NORTH, SOUTH, t))).tint(.02))


def post(u, w=.2, d=.16, shade=1.0, out=.06):
    beam((w, H, d), (u, H / 2, out), along='y', jag=.014, step=.26, radius=.026, shade=shade)


def frame():
    """Oak between the plaster: posts, one rail, braces. Then the beams and boards of the ceiling."""
    rail = lambda a, b: beam((b - a, .16, .13), ((a + b) / 2, 2.72, .05), jag=.012, step=.18, radius=.022)
    brace = lambda u, d: beam((.13, .82, .1), (u, 2.86, .06), (0, 0, d * .72), along='y', jag=.01, step=.14, radius=.02, shade=.86)
    with on_wall('n'):
        post(-1.86); post(2.86); rail(-3.6, -1.96); rail(1.4, 2.76); rail(2.96, 3.6); brace(-2.2, -1); brace(2.52, -1)
    with on_wall('w'):
        post(-1.08); post(1.42); rail(-2.86, -1.18); rail(-.98, 1.32); rail(1.52, 2.86); brace(-.72, 1); brace(1.06, -1)
    with on_wall('e'):
        post(-.24); post(2.02); rail(-2.86, -.34); rail(-.14, 1.92); rail(2.12, 2.86); brace(.12, 1); brace(1.68, -1)
    with on_wall('s'):
        post(-.98); post(1.72); rail(-3.6, -1.08); rail(-.88, 1.62); rail(1.82, 3.6); brace(-1.34, -1); brace(2.08, 1)
    for x in (MINX + .05, MAXX - .05):
        for z in (NORTH + .05, SOUTH - .05):
            beam((.24, H, .24), (x, H / 2, z), along='y', jag=.014, step=.22, radius=.03)
    for z in (-1.42, .35, 2.02):
        beam((MAXX - MINX, .26, .22), (0, H - .30, z), jag=.02, step=.28, radius=.036, shade=.92)
    for x in (-2.45, 2.45):
        beam((.22, .18, SOUTH - NORTH), (x, H - .09, 0), along='z', jag=.016, step=.4, radius=.03, shade=.86)
    x = MINX
    while x < MAXX:
        w = min(R.uniform(.24, .36), MAXX - x)
        p = sheet(1, 14, lambda s, t: (x + .004 + s * (w - .008), H + .02 + .006 * mnoise.noise(Vector((x * 3 + s, t * 4, 0))), mix(NORTH, SOUTH, t)), lambda s, t: ((x + s * w) / 1.25 + x * 1.7, t * 4.8 + x * 3.1))
        S.add('timber', p.tint(R.uniform(.55, .88) * V([1, .97, .94])))
        x += w


# ---------------------------------------------------------------- things that many places need
def bench(w, d, top, seed, boards=3, stretcher=True, shelf_y=None, shade=1.0):
    """A heavy table of old planks, along x, standing at the origin."""
    r = random.Random(seed)
    cuts = [r.uniform(.85, 1.15) for _ in range(boards)]
    total = sum(cuts); k = -d / 2
    for i, c in enumerate(cuts):
        b = d * c / total
        p = block((w + r.uniform(-.02, .02), .058, b - .005), .010, .10, .95, 'd', seed * 7 + i, .0038)
        p.move((r.uniform(-.006, .006), top - .029 + r.uniform(-.0025, .002), k + b / 2)).tint(r.uniform(.86, 1.12) * shade)
        p.tint(np.clip(1 + noise3(p.v + seed, 2.4, 3, i) * .3, .72, 1.2))
        S.add('table', p); k += b
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = block((.096, top - .058, .096), .014, .1, .95, 'ud', seed * 11 + sx * 3 + sz, .005, along='y')
            p.move((sx * (w / 2 - .11), (top - .058) / 2, sz * (d / 2 - .10)), (sz * .03, 0, -sx * .025))
            S.add('table', p.tint((.70 + .22 * ramp(p.v[:, 1], 0, .3)) * shade))
    for sz in (-1, 1):
        S.add('table', block((w - .22, .12, .032), .006, .12, .95, '', seed + 50 + sz, .003).move((0, top - .12, sz * (d / 2 - .10))).tint(.72 * shade))
    for sx in (-1, 1):
        S.add('table', block((.032, .12, d - .2), .006, .12, .95, '', seed + 60 + sx, .003, along='z').move((sx * (w / 2 - .11), top - .12, 0)).tint(.70 * shade))
    if shelf_y:
        n = 3; b = (d - .16) / n
        for i in range(n):
            p = block((w - .12, .034, b - .012), .008, .1, .95, '', seed + 70 + i, .003).move((r.uniform(-.01, .01), shelf_y - .017, -d / 2 + .08 + b * (i + .5)))
            S.add('table', p.tint(r.uniform(.62, .82) * shade))
    elif stretcher:
        for sx in (-1, 1):
            S.add('table', block((.032, .075, d - .2), .006, .12, .95, '', seed + 80 + sx, .003, along='z').move((sx * (w / 2 - .11), .2, 0)).tint(.66 * shade))
        S.add('table', block((w - .22, .07, .034), .006, .12, .95, '', seed + 90, .003).move((0, .2, 0)).tint(.66 * shade))


def sack(at, r, h, seed, tint=(1, .94, .82), open_=None, turn=0.0):
    """Hessian, full of something heavy: it bulges at the foot and gathers under the string. open_ rolls the mouth back and shows what is in it."""
    q = random.Random(seed)
    lean = q.uniform(-.05, .05)

    def shape(s, t):
        a = -s * math.tau
        n = mnoise.fractal(Vector((math.cos(a) * 1.4 + seed, math.sin(a) * 1.4, t * 2.4)), 1, 2, 3)
        if open_ is None:
            if t < .78:
                u = t / .78
                k = r * (.80 + .24 * math.sin(min(1, u * 1.7) * math.pi / 2)) * (1 - .74 * max(0, (u - .52) / .48) ** 2.1)
                y = h * .82 * u
                k *= 1 + .08 * n + .10 * max(0, u - .55) * math.sin(a * 11 + seed)
            else:
                u = (t - .78) / .22
                k = r * (.24 + .28 * u ** .8) * (1 + .22 * math.sin(a * 9 + seed + n * 2) * u)
                y = h * (.82 + .18 * u) + .012 * math.sin(a * 3) * u
        else:
            u = min(1, t / .8)
            k = r * (.86 + .18 * math.sin(u * math.pi * .8)) * (1 + .06 * n)
            y = h * u
            if t > .8:
                v_ = (t - .8) / .2 * math.pi * 1.25
                k += .016 - .016 * math.cos(v_) ; y += .017 * math.sin(v_) + .004 * math.sin(a * 7 + seed)
        sag = .012 * n * (1 - t)
        return (math.cos(a) * k + lean * y, max(0, y + sag * (t > .02)), math.sin(a) * k)
    p = sheet(30, 24, shape, lambda s, t: (s * 3.2, t * h / .28), closed_u=True)
    if p.normals()[30 * 8][0] * (p.v[30 * 8][0]) < 0:
        p.flip()
    p.tint(np.clip(1 + noise3(p.v, 7, 3, seed) * .25, .7, 1.2)).tint(.66 + .34 * ramp(p.v[:, 1], 0, h * .3))
    p.tint(V(tint)).move(at, (0, turn, 0))
    S.add('sackcloth', p)
    if open_ is None:
        for k in range(2):
            y = at[1] + h * (.80 + .02 * k)
            rope([(at[0] + math.cos(a) * r * .285 + lean * h * .8, y, at[2] + math.sin(a) * r * .285) for a in np.linspace(0, math.tau, 13)], .0042, turns=14, steps=20)
    else:
        c, rough_, mat = open_
        fill = sheet(30, 8, lambda s, t: (math.cos(-s * math.tau) * r * .93 * t + lean * h, h * .93 + (1 - t ** 2) * r * .28 + rough_ * mnoise.fractal(Vector((math.cos(s * math.tau) * t * 5, math.sin(s * math.tau) * t * 5, seed)), 1, 2, 3), math.sin(-s * math.tau) * r * .93 * t), lambda s, t: (.5 + math.cos(s * math.tau) * t * .5, .5 + math.sin(s * math.tau) * t * .5), closed_u=True)
        if fill.normals()[40][1] < 0:
            fill.flip()
        S.add(mat, fill.tint(V(c)).move(at, (0, turn, 0)))


def flask(at, kind, k, fill, colour, seed, cork=True, label=None, turn=0.0, tint=(.78, .90, .84)):
    """A few shapes of old glass."""
    SHAPES = {
        'round': [(.0004, .008), (.035, .0), (.062, .012), (.082, .050), (.076, .096), (.044, .134), (.021, .152), (.0185, .215), (.026, .220), (.026, .230), (.0165, .230)],
        'tall': [(.0004, .008), (.034, .0), (.040, .012), (.040, .125), (.034, .152), (.015, .176), (.0135, .225), (.019, .229), (.019, .238), (.012, .238)],
        'cone': [(.0004, .008), (.052, .0), (.060, .010), (.052, .040), (.022, .118), (.0175, .150), (.0175, .176), (.025, .182), (.025, .190), (.0155, .190)],
        'squat': [(.0004, .008), (.046, .0), (.058, .012), (.060, .055), (.050, .080), (.020, .096), (.018, .122), (.026, .126), (.026, .134), (.016, .134)],
        'vial': [(.0004, .006), (.015, .0), (.0185, .006), (.0185, .072), (.011, .084), (.010, .104), (.0145, .107), (.0145, .113), (.009, .113)],
    }
    bottle([(r * k, y * k) for r, y in SHAPES[kind]], at, fill, colour, seed, cork, label, turn, tint)


HONEY, LEAF, WINE, SEA, PLUM, MILK, AMBER = (.46, .22, .03), (.09, .26, .07), (.34, .025, .03), (.05, .22, .24), (.17, .05, .20), (.46, .42, .32), (.55, .33, .05)


def lying(barrel, at, width):
    """A small keg on its side, on two blocks."""
    p = barrel.copy(); p.v = p.v @ rot(0, 0, math.pi / 2).T
    p.v -= (p.v.min(0) + p.v.max(0)) / 2
    S.add('furniture', p.move((at[0], at[1] + .172, at[2]), (0, 0, 0), (.50,) * 3).tint(V([.92, .88, .84])))
    for w in (-.13, .13):
        S.add('table', block((width, .05, .045), .008, .05, .95, '', 4, .003).move((at[0], at[1] + .024, at[2] + w)).tint(.7))


def big(model, *parts, tris=None):
    return take(model, *parts, tris=tris, sheet_name='furniture')


def small(model, *parts, tris=None):
    return take(model, *parts, tris=tris, sheet_name='props2')


def stick(x, y, z, tip):
    """A turned wooden candlestick. Its own wax comes off, ours has a wick that burns."""
    p = small('wooden_candlestick', tris=2400)
    low = p.v[:, 1] < .125
    p.keep([all(low[i] for i in f) for f in p.f])
    put(p, (x, y, z), (0, .4, 0), 1.05, V([.95, .84, .74]), 'props2')
    candle((x, tip, z), .125, .021, 31 + int(x * 10), dish=False)


def tag(text_cell, at, turn, size=(.10, .075), tilt=.03):
    """A paper label on a string, in front of what it names."""
    paper(text_cell, size, at, turn, tilt=tilt)


# ---------------------------------------------------------------- the stations
def mortar_bench():
    x, y, z = MORTAR
    # A bowl of speckled granite, thick and heavy, dark where a thousand pestles went round.
    out_ = smooth_profile([(.0004, .0), (.112, .0), (.122, .010), (.118, .028), (.096, .046), (.112, .066), (.152, .104), (.180, .158), (.187, .205), (.184, .214)], 36)
    in_ = smooth_profile([(.176, .216), (.163, .206), (.157, .170), (.136, .118), (.092, .080), (.0004, .068)], 24)
    p = lathe(out_ + in_, 72, .28, 3, .004)
    p.rough(.0012, 40, 2, 4)
    inside = (np.arange(len(p.v)) // 72) >= len(out_)
    p.tint(np.where(inside, .72, 1.0)).tint(V([1.12, 1.10, 1.08])).tint(np.clip(1 + noise3(p.v, 60, 2, 9) * .35, .7, 1.35))
    S.add('stone', p.move((x, y, z)))
    # A pouring lip.
    # Left of it: a sack of oak galls, a sieve, a stack of bowls. Right of it lies what corner.py put there.
    sack((-3.60, y, -2.46), .092, .17, 5, open_=((.55, .36, .22), .012, 'clay'))
    cx, cy, cz = CANDLES['bench'][1]
    stick(cx, y, cz, cy)
    p = lathe([(.118, 0), (.121, .002), (.121, .070), (.118, .072), (.115, .070), (.115, .002)], 60, .5).tint(V([1.25, 1.1, .85]))
    S.add('table', p.move((-3.38, y, -2.27)))
    S.add('linen', sheet(24, 3, lambda s, t: (-3.38 + math.cos(-s * math.tau) * .116 * t, y + .016 + .004 * t * t, -2.27 + math.sin(-s * math.tau) * .116 * t), lambda s, t: (.5 + math.cos(s * math.tau) * t * .9, .5 + math.sin(s * math.tau) * t * .9), closed_u=True).flip().tint(V([1, .94, .82]) * .9))
    spoon = take('wooden_spoon', tris=900)
    put(spoon, (-2.76, y + .004, -2.24), (0, 1.25, 0), .9, V([.8, .76, .7]))
    # Under the bench.
    with Placed((0, 0, 0)):
        sack((-3.38, .235, -2.62), .19, .40, 9, turn=.4)
        sack((-2.98, .235, -2.56), .17, .33, 12, (.92, .84, .72), turn=2.0)


def ingredient_shelf():
    """Against the west wall. At eye height stand the three things a brewer comes for, each with its name on it."""
    x0, x1, z0, z1, eye = -3.72, -3.16, -1.18, .78, 1.02
    cx, d = (x0 + x1) / 2, x1 - x0
    for z in (z0 + .025, z1 - .025):
        p = block((d, 2.12, .05), .010, .16, .95, 'd', 5 + int(z * 10), .005, along='y').move((cx, 1.06, z))
        S.add('table', p.tint(.74 + .2 * ramp(p.v[:, 1], 0, .4)))
    for i, y in enumerate((.14, .55, eye, 1.50, 2.13)):
        for k, (a, b) in enumerate(((x0, x0 + d * .52), (x0 + d * .52, x1))):
            p = block((b - a - .004, .042, z1 - z0 - .10 + (.16 if i == 4 else 0)), .009, .16, .95, '', 40 + i * 2 + k, .004, along='z').move(((a + b) / 2, y - .021, (z0 + z1) / 2))
            # Worn pale at the front edge, where hands slide things in and out.
            S.add('table', p.tint(R.uniform(.8, 1.0)).tint(1 + .28 * ramp(p.v[:, 0], x1 - .10, x1)))
    for i in range(6):
        w = (z1 - z0 - .1) / 6
        beam((.02, 2.08, w - .006), (x0 + .012, 1.05, z0 + .05 + w * (i + .5)), along='y', jag=.003, step=.25, radius=.004, shade=R.uniform(.5, .72))
    f = -3.40
    # Willow bark, in a basket.
    bz = .40
    basket = small('wicker_basket_01', tris=4200)
    put(basket, (f + .01, eye, bz), (0, math.pi / 2, 0), 1.24, V([.92, .82, .66]), 'props2')
    bark = small('bark_debris_01', tris=2600)
    size = float(np.ptp(bark.v[:, 0]))
    for i in range(3):
        q = bark.copy(); q.v[:, 1] *= 1.3
        S.add('props2', q.move((f + .02 * (i - 1), eye + .055 + .022 * i, bz + .02 * (1 - i)), (0, i * 2.2, 0), (.26 / size,) * 3).tint(V([1.35, 1.05, .78])))
    r = random.Random(3)
    for i in range(34):                                  # curled strips
        a, q = r.random() * 6.3, math.sqrt(r.random())
        L, w, bend = r.uniform(.11, .20), r.uniform(.016, .030), r.uniform(1.2, 2.8)
        strip = sheet(5, 6, lambda s, t: ((t - .5) * L, math.cos((s - .5) * bend) * w / bend * .9 + .012 * math.sin(t * 3 + i), math.sin((s - .5) * bend) * w / bend), lambda s, t: (s * .16 + i * .13, t * L / .3))
        inner = strip.copy().flip(); inner.v = inner.v - strip.normals() * .0022
        turn_ = (r.uniform(-.35, .35), r.random() * 6.3, r.uniform(-.35, .35))
        spot = (f + math.cos(a) * q * .115, eye + .125 + (1 - q) * .055 + r.uniform(0, .02), bz + math.sin(a) * q * .165)
        S.add('bark', strip.move(spot, turn_).tint(V([2.0, 1.45, 1.0]) * r.uniform(.75, 1.15))); S.add('bark', inner.move(spot, turn_).tint(V([3.4, 2.2, 1.25]) * r.uniform(.8, 1.1)))
    cx_, cy_, cz_ = CANDLES['shelf'][0]
    candle((cx_, cy_, cz_), .10, .020, 61)
    # Wood ash, in a wide crock, with a scoop.
    az = -.20
    p = lathe(smooth_profile([(.13, 0), (.145, .004), (.185, .055), (.196, .120), (.180, .176), (.176, .196), (.190, .206), (.190, .216), (.172, .216), (.168, .190), (.176, .150)], 40), 64, .5, 7, .016)
    p.tint(V([.58, .44, .36]) * 1.05).tint((.70 + .30 * ramp(p.v[:, 1] + noise3(p.v, 8, 2, 4) * .03, .06, .12)))
    S.add('clay', p.move((f, eye, az)))
    heap = sheet(48, 16, lambda s, t: (math.cos(-s * math.tau) * .172 * t, .178 + .062 * (1 - t ** 1.7) + .010 * mnoise.fractal(Vector((math.cos(s * math.tau) * t * 4, math.sin(s * math.tau) * t * 4, 2)), 1, 2, 4), math.sin(-s * math.tau) * .172 * t), lambda s, t: (.5 + math.cos(s * math.tau) * t * .4, .5 + math.sin(s * math.tau) * t * .4), closed_u=True)
    if heap.normals()[200][1] < 0:
        heap.flip()
    S.add('ash', heap.tint(V([1.75, 1.70, 1.62])).move((f, eye, az)))
    for i in range(9):
        a, q = i * 2.4, r.uniform(.03, .13)
        S.add('ash', block((r.uniform(.016, .034), r.uniform(.012, .02), r.uniform(.014, .024)), .005, .008, .2, '', i, .003).move((f + math.cos(a) * q, eye + .236 - q * .32, az + math.sin(a) * q), (r.random(), a, 0)).tint(.22))
    put(take('wooden_spoon', tris=900), (f + .045, eye + .245, az + .03), (.16, 2.5, .52), .82, V([.86, .80, .72]))
    # Vinegar, in two demijohns with straw round the belly.
    vz = -.80
    for s, k, level in ((-.165, 1.0, .62), (.150, .92, .50)):
        prof = [(.0004, .010), (.070, .0), (.108, .012), (.136, .060), (.139, .108), (.116, .168), (.062, .220), (.030, .246), (.026, .300), (.036, .306), (.036, .318), (.024, .318)]
        at = (f, eye, vz + s)
        bottle([(a * k, b * k) for a, b in prof], at, level, (.40, .13, .02), 60 + int(s * 100), True, None, 0, (.70, .84, .66))
        for j in range(4):
            y = at[1] + (.018 + .021 * j) * k
            rad = (.112 + .0275 * min(1, j / 2.2)) * k
            rope([(at[0] + math.cos(a) * rad, y, at[2] + math.sin(a) * rad) for a in np.linspace(0, math.tau, 25)], .0105, turns=22, steps=48)
    # Names, tied on where nobody can miss them.
    for cell, z, y, out in ((4, bz, eye + .070, .19), (1, az, eye + .105, .202), (3, vz - .165, eye + .150, .134)):
        tag(cell, (f + out, y, z), math.pi / 2, (.118, .086))
        S.add('sackcloth', tube([(f + out - .006, y + .036, z - .05), (f + out + .001, y + .046, z), (f + out - .006, y + .036, z + .05)], .0016, 5, .05))
    # Above: the rest of the store, no two alike.
    y = 1.50
    jar((f, y, .62), .082, .21, (.55, .42, .32), 81, label=6, turn=math.pi / 2)
    flask((f + .02, y, .43), 'tall', 1.15, .66, HONEY, 82, label=7, turn=math.pi / 2 - .1)
    jar((f - .02, y, .24), .070, .14, (.40, .46, .42), 83, label=0, turn=math.pi / 2 + .1)
    put(take('ceramic_vase_02', tris=2200), (f, y, .05), (0, 1.9, 0), .62)
    flask((f + .04, y, -.12), 'round', 1.0, .5, LEAF, 84)
    jar((f - .01, y, -.32), .088, .19, (.66, .60, .50), 85, label=2, turn=math.pi / 2)
    flask((f + .03, y, -.51), 'cone', 1.2, .45, WINE, 86)
    jar((f, y, -.69), .066, .23, (.36, .28, .24), 87, label=5, turn=math.pi / 2 - .12)
    flask((f + .05, y, -.85), 'vial', 1.5, .7, SEA, 88); flask((f + .0, y, -.90), 'vial', 1.35, .6, AMBER, 89)
    jar((f - .02, y, -1.04), .074, .15, (.58, .36, .26), 90, lid=False)
    # On top, nearly out of reach.
    y = 2.13
    put(small('ceramic_pot', tris=1500), (f - .02, y, .30), (0, .4, 0), .78, V([.86, .80, .72]), 'props2')
    put(take('wicker_basket_02', 'wicker_basket_02_base', tris=2200), (f, y, -.32), (0, 1.1, 0), 1.2, V([.72, .66, .6]))
    put(small('brass_vase_02', tris=1700), (f, y, -.82), (0, .3, 0), .62, V([.85, .74, .60]), 'props2')
    # Below: heavy things.
    y = .55
    keg = big('wine_barrel_01', tris=1500)
    lying(keg, (f, y, .52), .36)
    jar((f, y, .17), .115, .27, (.50, .40, .33), 91); jar((f + .03, y, -.10), .098, .20, (.62, .58, .50), 92)
    put(small('brass_pot_01', tris=2200), (f, y, -.42), (0, .7, 0), .92, V([.62, .46, .36]), 'props2')
    for i, (w, h_, t_) in enumerate(((.050, .27, (.50, .2, .14)), (.042, .25, (.3, .36, .30)), (.060, .29, (.42, .30, .16)), (.036, .24, (.28, .28, .36)))):
        with Placed((f, y, -.98 + i * .058), math.pi / 2):
            book((.19, w, h_), (0, 0, 0), (0, 0, 0), t_, 95 + i, stand=True)
    y = .14
    sack((f, y, .50), .165, .33, 21, turn=1.0); sack((f + .02, y, .12), .150, .30, 22, (.88, .82, .74), turn=3.0)
    sack((f, y, -.30), .17, .24, 24, open_=((.62, .54, .40), .010, 'clay'))
    put(small('wooden_crate_01', 'wooden_crate_01', tris=2200), (f, y, -.84), (0, math.pi / 2, 0), .66, V([.8, .76, .72]), 'props2')


def desk():
    x0, x1, z0, z1 = -3.72, -2.68, 1.03, 2.92
    cx, cz, w, d = (x0 + x1) / 2, (z0 + z1) / 2, z1 - z0, x1 - x0
    with Placed((cx, 0, cz), math.pi / 2):               # along the wall, its front to the room
        for i in range(4):
            b = d / 4
            p = block((w + .02 * (i % 2), .052, b - .004), .010, .09, .95, 'd', 200 + i, .003).move((0, DESK - .026, -d / 2 + b * (i + .5))).tint(R.uniform(.70, .86) * V([1.0, .93, .86]))
            S.add('table', p.tint(np.clip(1 + noise3(p.v, 2.1, 3, i) * .28, .74, 1.18)))
        for sx in (-1, 1):                               # two chests of drawers carry it
            bx = sx * (w / 2 - .26)
            S.add('table', block((.46, DESK - .115, d - .14), .010, .16, .95, 'ud', 210 + sx, .003).move((bx, .062 + (DESK - .115) / 2, 0)).tint(.62))
            for fx in (-.19, .19):
                for fz in (-1, 1):
                    S.add('table', block((.075, .07, .075), .012, .04, .95, 'u', 220, .003).move((bx + fx, .033, fz * (d / 2 - .12))).tint(.5))
            for j, (y, h) in enumerate(((.645, .15), (.445, .21), (.205, .23))):
                q = block((.395, h - .012, .022), .009, .12, .95, 'b', 230 + j + sx, .0025).move((bx, y, d / 2 - .064)).tint(R.uniform(.78, .95))
                S.add('table', q)
                S.add('table', block((.305, h - .085, .014), .006, .12, .95, 'b', 240 + j, .002).move((bx, y, d / 2 - .049)).tint(.70))
                S.add('iron', lathe([(.016, 0), (.014, .003), (.006, .006), (.0004, .007)], 14, .1).move((0, 0, 0), (math.pi / 2, 0, 0)).move((bx, y + .016, d / 2 - .042)))
                S.add('iron', tube([(bx + math.sin(a) * .021, y - .004 - math.cos(a) * .019 + .012, d / 2 - .034 + .004 * math.cos(a)) for a in np.linspace(0, math.tau, 13)], .0030, 6, .1, 24, cap=False))
        S.add('table', block((w - 1.0, .13, .03), .006, .1, .95, '', 250, .003).move((0, DESK - .12, d / 2 - .10)).tint(.68))
    y = DESK + .001
    # Light to write by, in a turned stick.
    cx_, cy_, cz_ = CANDLES['desk'][0]
    stick(cx_, y, cz_, cy_)
    # Ink, and a goose feather standing in it.
    ix, iz = -3.10, 1.40
    p = lathe(smooth_profile([(.0004, .004), (.034, 0), (.043, .008), (.044, .030), (.030, .044), (.017, .050), (.019, .060), (.012, .060), (.011, .046)], 26), 36, .3, 5, .02)
    S.add('clay', p.move((ix, y, iz)).tint(V([.24, .28, .34])))
    S.add('liquid', sheet(14, 1, lambda s, t: (ix + math.cos(-s * math.tau) * .0125 * t, y + .050, iz + math.sin(-s * math.tau) * .0125 * t), closed_u=True).flip().tint(.01))
    quill = [(ix + .004, y + .030, iz), (ix - .030, y + .10, iz - .012), (ix - .075, y + .19, iz - .030), (ix - .132, y + .265, iz - .058)]
    S.add('wax', tube(quill, lambda t: .0023 - .0014 * t, 6, .1, 20).tint(V([.95, .86, .68])))
    vane = tube(quill, .001, 4, .1, 30, cap=False); line = V([vane.v[i * 4:(i + 1) * 4].mean(0) for i in range(31)])
    for side in (-1, 1):
        def feather(s, t):
            k = .28 + .72 * t; i = min(29, int(k * 30)); u = k * 30 - i
            c = line[i] * (1 - u) + line[min(30, i + 1)] * u
            wide = .021 * math.sin(math.pi * min(1, t * .93 + .07)) ** .55 * (1 if side > 0 else .6) * (1 - .25 * (math.sin(t * 41 + side) > .86))
            return c + V([.42, .30, side * .85]) * wide * s * side * (1 if side > 0 else -1) * V([1, 1, side]) + V([0, -.006, 0]) * s * s
        q = sheet(4, 26, feather, lambda s, t: (.05 + s * .02, .52 + t * .02))
        S.add('paper', q.tint(V([1.25, 1.25, 1.3]) * .95)); S.add('paper', q.copy().flip().tint(.8))
    # A letter begun, a small pile of sheets, rolled maps, a seal and its wax.
    page = sheet(14, 16, lambda s, t: ((s - .5) * .21, .002 + .012 * max(0, s - .8) ** 1.6 * 8 + .010 * max(0, .2 - t) ** 1.4 * 8, (.5 - t) * .29), lambda s, t: (.03 + s * .45, .02 + t * .44))
    for i in range(3):
        S.add('paper', page.copy().move((-3.36 + .01 * i, y + .0022 * i, 1.74 + .012 * i), (0, math.pi / 2 + .32 - .2 * i, 0)).tint(.92 + .04 * i))
    for i, (dx, r_, a) in enumerate(((0, .021, .10), (.046, .024, .02), (.022, .018, -.06))):
        q = tube([(-.17, 0, 0), (0, .002, .003), (.17, 0, 0)], r_, 16, .3, 6)
        q.uv = np.mod(q.uv, 1) * V([.42, .42]) + V([.03, .04])
        S.add('paper', q.move((-3.60 + dx, y + r_ + (.036 if i == 2 else 0), 2.66 + .02 * i), (0, math.pi / 2 + a, 0)).tint(.9))
        S.add('sackcloth', tube([(-3.60 + dx + math.cos(b) * (r_ + .002), y + r_ + (.036 if i == 2 else 0) + math.sin(b) * (r_ + .002), 2.66 + .02 * i) for b in np.linspace(0, math.tau, 11)], .0022, 5, .05, 18, cap=False))
    S.add('wax', block((.024, .018, .105), .006, .012, .1, '', 3, .0012).move((-2.86, y + .009, 1.36), (0, .5, 0)).tint(V([.62, .05, .04])))
    S.add('table', lathe(smooth_profile([(.012, 0), (.013, .012), (.008, .022), (.012, .044), (.015, .060), (.009, .072), (.0004, .075)], 18), 20, .2).move((-2.84, y, 1.50)).tint(V([.8, .6, .5])))
    # What glowed beside the candle on the old title screen still does.
    flask((-3.60, y, 1.62), 'round', 1.1, .46, AMBER, 41); flask((-3.42, y, 1.20), 'tall', 1.05, .60, LEAF, 42, label=2, turn=1.2); flask((-3.28, y, 1.13), 'squat', 1.0, .55, WINE, 43)
    # Books at the far end, one open on its face.
    book((.22, .058, .30), (-3.50, y, 2.40), (0, .1, 0), (.48, .17, .12), 44); book((.20, .045, .27), (-3.49, y + .058, 2.39), (0, -.14, 0), (.44, .32, .14), 45); book((.17, .038, .235), (-3.50, y + .103, 2.41), (0, .22, 0), (.24, .34, .28), 46)
    put(small('brass_vase_04', tris=1500), (-3.60, y, 2.12), (0, 2.2, 0), .8, V([.8, .66, .52]), 'props2')
    lens = small('magnifying_glass_01', tris=1100)          # flat on the wood, its glass is ours
    lens.v = lens.v @ rot(math.pi / 2, 0, 0).T; lens.v -= V([0, lens.v[:, 1].min(), 0])
    end = float(lens.v[:, 2].max())                         # the ring is at the far end, the handle at zero
    ring_ = lens.v[lens.v[:, 2] > end * .62]
    far_ = float(np.ptp(ring_[:, 0])) / 2
    centre = (float(ring_[:, 0].mean()), float(ring_[:, 1].mean()), end - far_)
    with Placed((-3.12, y, 1.62), .9):
        S.add('props2', lens.tint(V([.95, .85, .7])))
        S.add('glass', lathe(smooth_profile([(.0004, -.0035), (far_ * .5, -.0026), (far_ * .88, 0), (far_ * .5, .0026), (.0004, .0035)], 12), 28, None).move(centre).tint(V([.9, .97, .95])))
    # A stool, pushed under.
    put(small('wooden_stool_02', tris=2600), (-2.98, 0, 1.98), (0, math.pi / 2 + .1, 0), 2.35, 1.0, 'props2')


def still():
    x, y, z = STILL
    with Placed((3.28, 0, -1.30), -math.pi / 2):
        bench(1.92, .90, BENCH, 11, shelf_y=.30)
    cz = z
    S.add('iron', tube([(x + math.cos(a) * .135, y + .270, cz + math.sin(a) * .135) for a in np.linspace(0, math.tau, 25)], .0085, 8, .2, 56, cap=False))
    for a in (.6, 2.7, 4.8):
        c, s = math.cos(a), math.sin(a)
        S.add('iron', tube([(x + c * .134, y + .272, cz + s * .134), (x + c * .16, y + .15, cz + s * .16), (x + c * .185, y + .02, cz + s * .185), (x + c * .215, y + .006, cz + s * .215)], .0085, 8, .2, 16))
    # A clay lamp with a wide wick.
    S.add('clay', lathe(smooth_profile([(.0004, .003), (.070, 0), (.086, .012), (.088, .036), (.066, .056), (.040, .062), (.036, .054), (.0004, .050)], 26), 40, .4, 6, .02).move((x, y, cz)).tint(V([.72, .46, .34])))
    S.add('sackcloth', tube([(x, y + .045, cz), (x, y + .078, cz)], .015, 10, .05, 4).tint(.45))
    # The boiler: glass, so that one sees what happens. Its copper helmet and long beak.
    boiler = smooth_profile([(.0004, .272), (.060, .275), (.120, .300), (.160, .352), (.166, .404), (.142, .462), (.094, .512), (.066, .540), (.060, .590), (.066, .600)], 40)
    S.add('glass', lathe(boiler, 56, None, 2, .006).move((x, y, cz)).tint(V([.80, .92, .88])))
    helmet = smooth_profile([(.064, .574), (.078, .578), (.082, .596), (.076, .612), (.096, .636), (.126, .680), (.130, .732), (.104, .790), (.058, .826), (.028, .842), (.024, .862), (.032, .878), (.022, .896), (.0004, .900)], 42)
    S.add('copper', lathe(helmet, 56, .22, 4, .010).move((x, y, cz)))
    for y_ in (.596, .646):
        S.add('copper', tube([(x + math.cos(a) * (.083 if y_ < .6 else .101), y + y_, cz + math.sin(a) * (.083 if y_ < .6 else .101)) for a in np.linspace(0, math.tau, 25)], .0055, 7, .2, 56, cap=False).tint(V([1.1, 1.12, .8])))
    tip = (x + .10, y + .400, cz - .56)
    S.add('copper', tube([(x + .01, y + .742, cz - .10), (x + .02, y + .770, cz - .20), (x + .04, y + .716, cz - .34), (x + .075, y + .566, cz - .48), tip], lambda t: .029 - .015 * t, 18, .22, 44, cap=False))
    for t in (.16, .5, .84):
        q = V([(x + .012, y + .752, cz - .13), (x + .052, y + .665, cz - .40), (x + .088, y + .49, cz - .528)][[.16, .5, .84].index(t)])
        S.add('copper', lathe([(.026 - .010 * t, -.006), (.031 - .012 * t, -.003), (.031 - .012 * t, .003), (.026 - .010 * t, .006)], 20, .1).move((0, 0, 0), (-1.35 + t * .9, 0, 0)).move(tuple(q)).tint(V([1.1, 1.12, .8])))
    # The flask that catches the drops, on a turned block, with a red thread at the line where a careful alchemist stops.
    rx, rz = tip[0], tip[2]
    S.add('table', lathe([(.0004, .030), (.098, .030), (.108, .026), (.110, .004), (.106, 0)][::-1], 44, .4).move((rx, y, rz)).tint(.95))
    S.add('glass', lathe(smooth_profile([(.0004, .034), (.082, .033), (.104, .046), (.106, .066), (.078, .128), (.040, .196), (.030, .226), (.029, .284), (.040, .294), (.040, .302)], 34), 48, None, 3, .006).move((rx, y, rz)).tint(V([.82, .93, .90])))
    S.add('sackcloth', tube([(rx + math.cos(a) * .0755, y + .137, rz + math.sin(a) * .0755) for a in np.linspace(0, math.tau, 25)], .0024, 6, .05, 48, cap=False).tint(V([.9, .08, .05])))
    # Round it: what a distiller needs.
    put(small('brass_pot_02', tris=1900), (3.46, y, -2.00), (0, .5, 0), .9, V([.86, .62, .48]), 'props2')
    jar((3.55, y, -.48), .070, .16, (.34, .42, .40), 101, label=3, turn=-math.pi / 2)
    flask((3.60, y, -.68), 'tall', 1.15, .58, (.40, .13, .02), 102, label=3, turn=-math.pi / 2 + .1)
    flask((3.06, y, -2.10), 'squat', 1.0, .5, SEA, 103)
    with Placed((3.10, y, -.50), .3):                    # a folded cloth, scorched once
        fold = sheet(20, 12, lambda s, t: ((s - .5) * .20, .018 + .003 * math.sin(s * 7 + t * 5) - .016 * (abs(s - .5) * 2) ** 8 - .016 * (abs(t - .5) * 2) ** 8, (.5 - t) * .15), lambda s, t: (s * .5, t * .4))
        S.add('linen', fold.tint(V([1, .93, .82]) * .8))
    # Below: jars, a basket of rags.
    for a, r_, h_, t_, s_ in ((-1.98, .13, .33, (.54, .40, .30), 111), (-1.66, .12, .27, (.36, .33, .30), 112), (-.62, .125, .30, (.60, .54, .44), 113)):
        jar((3.32, .30, a), r_, h_, t_, s_)
    put(take('wicker_basket_02', 'wicker_basket_02_base', tris=2200), (3.30, .30, -1.18), (0, 2.0, 0), 1.45, V([.74, .68, .6]))
    # On the wall: pans from a rail, and a shelf of vessels.
    with on_wall('e'):
        beam((1.30, .055, .045), (-1.62, 1.98, .085), jag=.004, step=.09, radius=.010, shade=1.2)
        for u in (-2.2, -1.04):
            beam((.05, .05, .09), (u, 1.98, .045), jag=.003, step=.05, radius=.008)
        pan = take('brass_pan_01', tris=1200)
        for u, k, t_ in ((-2.02, 1.18, (1.0, .72, .55)), (-1.62, .92, (.92, .64, .48)), (-1.30, .74, (1.0, .78, .6))):
            q = pan.copy(); q.v = q.v @ V([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
            q.move((0, 0, 0), (0, 0, math.pi), (k,) * 3)
            q.move((u, 1.945 - q.v[:, 1].max(), .095))
            S.add('props', q.tint(V(t_)))
            S.add('iron', tube([(u, 2.0, .11), (u, 1.955, .125), (u, 1.930, .112), (u, 1.94, .096)], .0034, 6, .1, 10))
        # A coil of copper pipe, the one for hot summers.
        for k in range(4):
            S.add('copper', tube([(-.80 + math.cos(a) * (.115 + .003 * k), 1.72 + math.sin(a) * (.115 + .003 * k), .050 + .021 * k + .021 * a / math.tau) for a in np.linspace(.0, math.tau, 21)], .0088, 10, .2, 44, cap=False))
        S.add('iron', tube([(-.80, 1.86, .02), (-.80, 1.865, .13), (-.80, 1.885, .145)], .006, 7, .1, 8))


def bottling():
    x, y, z = FUNNEL
    with Placed((3.25, 0, .80), -math.pi / 2):
        bench(1.84, .96, BENCH, 17, shelf_y=.30)
    # An iron stand that holds a copper funnel over the bottle.
    sx = x + .185
    S.add('iron', lathe(smooth_profile([(.0004, .014), (.030, .016), (.100, .010), (.120, .004), (.120, 0)][::-1], 20), 40, .3).move((sx, y, z)))
    S.add('iron', tube([(sx, y + .01, z), (sx, y + .30, z), (sx, y + .56, z)], .0085, 10, .2, 12))
    S.add('iron', lathe([(.0004, .012), (.012, .008), (.014, 0), (.008, -.006)][::-1], 14, .1).move((sx, y + .56, z)))
    S.add('iron', tube([(sx, y + .432, z), (x + .11, y + .432, z), (x + .066, y + .432, z)], .0062, 8, .2, 8))
    S.add('iron', block((.030, .030, .030), .006, .01, .2, '', 3, .001).move((sx, y + .432, z)))
    S.add('iron', tube([(x + math.cos(a) * .063, y + .432, z + math.sin(a) * .063) for a in np.linspace(0, math.tau, 21)], .0058, 8, .2, 44, cap=False))
    cone = smooth_profile([(.0125, .276), (.0135, .340), (.022, .376), (.064, .436), (.104, .492), (.109, .497), (.104, .499)], 30)
    inner = [(r - .0022, h + .001) for r, h in cone[::-1] if h < .496]
    S.add('copper', lathe(cone + inner, 52, .2, 3, .006).move((x, y, z)))
    # Corks, twine, wax: all it takes to close a bottle.
    bowl = take('wooden_bowl_02', tris=1800)
    put(bowl, (3.10, y, 1.24), (0, .4, 0), 1.15, V([.82, .78, .74]))
    r = random.Random(4)
    for i in range(15):
        a, q = r.random() * 6.3, math.sqrt(r.random()) * .040
        c = lathe([(.0004, 0), (.0105, 0), (.0118, .002), (.0128, .026), (.0115, .028), (.0004, .028)], 12, .1)
        S.add('table', c.move((3.10 + math.cos(a) * q, y + .040 + r.random() * .012 + (.04 - q) * .3, 1.24 + math.sin(a) * q), (r.random() * 3, r.random() * 3, 0)).tint(V([1.7, 1.45, 1.1]) * r.uniform(.8, 1.05)))
    S.add('sackcloth', lathe([(.0004, -.041)] + [(.041 * math.cos(q), .041 * math.sin(q)) for q in np.linspace(-1.4, 1.4, 9)] + [(.0004, .041)], 16, .05).move((3.38, y + .046, 1.44)).tint(.8))
    for k in range(16):                                  # twine, wound every way
        a, b = k * 1.1, k * .7
        S.add('sackcloth', tube([tuple(V([3.38, y + .046, 1.44]) + rot(a, b, a * .5) @ V([math.cos(t) * .043, math.sin(t) * .043, 0])) for t in np.linspace(0, math.tau, 13)], .0034, 5, .05, 26, cap=False).tint(R.uniform(.85, 1.1)))
    for i, a in enumerate((.35, .9)):
        S.add('wax', block((.022, .017, .10), .005, .012, .1, '', 5 + i, .001).move((2.98 + .05 * i, y + .009, 1.52 + .03 * i), (0, a, 0)).tint(V([.62, .05, .04]) if i == 0 else V([.10, .22, .14])))
    # Three clean bottles wait at the back, and a candle to melt the wax.
    for i, zz in enumerate((.30, .10, -.04)):
        flask((3.50 - .06 * (i % 2), y, zz), ('round', 'round', 'cone')[i], 1.12, .001, (0, 0, 0), 120 + i, cork=False)
    cx, cy, cz = CANDLES['bottles'][0]
    candle((cx, cy, cz), .17, .022, 37)
    # Under the table: a crate of empties in straw, a small keg, folded sacks.
    put(small('wooden_crate_01', 'wooden_crate_01', tris=2400), (3.28, .30, .38), (0, math.pi / 2, 0), .84, V([.84, .80, .76]), 'props2')
    lying(big('wine_barrel_01', tris=1500), (3.26, .30, 1.18), .40)
    # Two shelves of finished work: every bottle its own shape, height and colour.
    with on_wall('e'):
        for y_ in (1.56, 2.02):
            beam((1.72, .044, .25), (.86, y_ - .022, .145), jag=.004, step=.09, radius=.009, shade=1.2)
            for u in (.10, 1.62):
                beam((.05, .15, .20), (u, y_ - .115, .11), along='y', jag=.004, step=.07, radius=.012, shade=.9)
        q = random.Random(9)
        kinds, colours = ['round', 'tall', 'cone', 'squat', 'round', 'tall'], [HONEY, LEAF, WINE, SEA, PLUM, AMBER, MILK, HONEY, WINE]
        n = 0
        for y_, start in ((1.56, .14), (2.02, .20)):
            u = start
            while u < 1.58:
                kind, k = kinds[(n * 5 + (y_ > 1.8)) % 6], q.uniform(.78, 1.12)
                room = {'round': .085, 'tall': .045, 'cone': .062, 'squat': .062}[kind] * k
                u += room
                if u + room > 1.62:
                    break
                if n in (4, 9, 13):                      # a jar between them
                    jar((u + .02, y_, .15), .058, q.uniform(.11, .17), [(.55, .42, .32), (.40, .46, .42), (.64, .58, .48)][n % 3], 130 + n, label=[0, 6, 7][n % 3])
                    u += .05
                else:
                    flask((u, y_, .13 + q.uniform(-.03, .03)), kind, k, q.uniform(.30, .74), colours[(n * 4) % 9], 140 + n, cork=q.random() > .15, label=[None, 5, None, 1, None][n % 5] if kind == 'tall' else None)
                u += room + q.uniform(.022, .060); n += 1


def letter_box(lid):
    """A strongbox by the door. What is laid in it is on its way before morning."""
    x, z = 1.75, 2.58
    k, stand_ = 1.0, .33
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = block((.085, stand_ - .05, .085), .014, .08, .95, 'ud', 300 + sx * 2 + sz, .005, along='y').move((x + sx * .40, (stand_ - .05) / 2, z + sz * .19), (sz * .04, 0, -sx * .04))
            S.add('table', p.tint(.72))
    for i in range(3):
        S.add('table', block((1.0, .05, .185), .010, .07, .95, '', 310 + i, .004).move((x, stand_ - .025, z - .19 + i * .19)).tint(R.uniform(.78, .95)))
    chest = big('treasure_chest', 'treasure_chest_bottom', 'treasure_chest_handle', 'treasure_chest_lock', tris=5200)
    top = float(chest.v[:, 1].max())
    put(chest, (x, stand_, z), (0, math.pi, 0), k, 1.0, 'furniture')
    # Straw inside, to keep glass from glass.
    r = random.Random(6)
    for i in range(60):
        a = r.random() * 6.3
        q = V([x + r.uniform(-.36, .36), stand_ + .22 + r.uniform(0, .07), z + r.uniform(-.17, .17)])
        L = r.uniform(.06, .12)
        S.add('sackcloth', tube([q - V([math.cos(a), 0, math.sin(a)]) * L, q + V([0, .02, 0]), q + V([math.cos(a), r.uniform(-.2, .2), math.sin(a)]) * L], .0028, 3, .1, 4, cap=False).tint(V([1.5, 1.2, .7]) * r.uniform(.7, 1.1)))
    S.add('sackcloth', sheet(8, 4, lambda s, t: (x + (s - .5) * .80, stand_ + .205 + .012 * mnoise.noise(Vector((s * 9, t * 6, 1))), z + (.5 - t) * .40), lambda s, t: (s * 3, t * 1.6)).tint(V([.9, .7, .42]) * .7))
    # A letter nailed to the front says what it is for.
    paper_ = sheet(8, 6, lambda s, t: ((.5 - s) * .165, (t - .5) * .115, -.002 * math.sin(s * 3) - .004 * max(0, s - .8)), lambda s, t: (.05 + s * .38, .55 + t * .26))
    if paper_.normals()[10][2] > 0:
        paper_.flip()
    S.add('paper', paper_.move((x - .27, stand_ + .27, z - .268), (.02, 0, .05)))
    S.add('wax', lathe(smooth_profile([(.0004, .005), (.010, .0052), (.0165, .003), (.018, 0)][::-1], 12), 20, .1, 3, .12).move((0, 0, 0), (-math.pi / 2, 0, 0)).move((x - .27, stand_ + .262, z - .2705)).tint(V([.60, .05, .04])))
    # The lid turns at its back edge.
    p = big('treasure_chest', 'treasure_chest_lid', tris=3600)
    p.v = p.v @ rot(0, math.pi, 0).T
    p.v[:, 2] -= p.v[:, 2].max()
    lid.add('furniture', p)
    return stand_ + top


def south_and_corners():
    # The door: old oak, iron-bound, a step worn hollow.
    with on_wall('s'):
        u = -DOOR_X
        door = big('large_castle_door', tris=5200)
        size = np.ptp(door.v, axis=0)
        k = 2.36 / size[1]
        door.v = door.v * k
        S.add('furniture', door.move((u, .0, .135)).tint(V([1.05, 1.0, .95])))
        half = size[0] * k / 2
        beam((half * 2 + .34, .17, .15), (u, 2.47, .09), jag=.014, step=.14, radius=.026)
        stone((half * 2 + .16, .055, .36), (u, .020, .20), radius=.022, jag=.007, step=.07, skip='db', seed=91)
        # Pegs with a cloak and a satchel, a lantern on a hook, a small shelf.
        beam((.62, .10, .035), (-.60, 1.80, .045), jag=.004, step=.09, radius=.010, shade=1.15)
        for a in (-.80, -.60, -.40):
            S.add('table', tube([(a, 1.79, .06), (a, 1.80, .115), (a, 1.825, .135)], .0105, 8, .3, 8).tint(.9))
        cloak(-.60)
        lan = small('wooden_lantern_01', 'wooden_lantern_01', tris=2000)
        put(lan, (1.58, 1.36, .245), (0, .12, 0), .80, V([.86, .78, .70]), 'props2')
        S.add('iron', tube([(1.58, 1.98, .02), (1.58, 1.99, .22), (1.58, 1.965, .25), (1.58, 1.94, .24)], .0062, 8, .1, 14))
        S.add('iron', tube([(1.58, 1.95, .245), (1.58, 1.84, .245), (1.58, 1.70, .245)], .0028, 5, .1, 6))
        beam((.92, .042, .23), (2.62, 1.62, .13), jag=.004, step=.09, radius=.009, shade=1.15)
        for a in (2.30, 2.94):
            beam((.05, .15, .19), (a, 1.525, .105), along='y', jag=.004, step=.07, radius=.012, shade=.9)
        y = 1.641
        jar((2.27, y, .13), .068, .17, (.58, .40, .30), 151, label=1); flask((2.44, y, .13), 'cone', 1.1, .5, PLUM, 152)
        jar((2.60, y, .12), .058, .11, (.42, .46, .40), 153, lid=False)
        for i, (w, h_, t_) in enumerate(((.044, .22, (.5, .2, .14)), (.036, .20, (.3, .36, .30)), (.052, .235, (.42, .30, .16)))):
            book((.14, w, h_), (2.74 + i * .052, y, .13), (0, 0, 0), t_, 155 + i, stand=True)
        put(small('brass_vase_03', tris=1400), (2.97, y, .13), (0, .5, 0), .85, V([.8, .6, .48]), 'props2')
    # The cupboard, too heavy to have ever been moved.
    cab = big('GothicCabinet_01', tris=6000)
    size = np.ptp(cab.v, axis=0)
    k = 1.34 / size[0]
    cab.v = cab.v * V([k, k * .93, k * .86])
    top = float(cab.v[:, 1].max())
    S.add('furniture', cab.move((3.06, 0, SOUTH - .02 - np.ptp(cab.v[:, 2]) / 2), (0, math.pi, 0)))
    y = top - .02
    print('CABINET top', round(top, 3), 'size', (size * k).round(2))
    cx, cy, cz = CANDLES['cabinet'][0]
    candle((cx, y + .135, cz), .11, .023, 47)
    CANDLES['cabinet'][0] = (cx, y + .135, cz)
    put(take('wicker_basket_02', 'wicker_basket_02_base', tris=2200), (3.42, y, 2.70), (0, .4, 0), 1.35, V([.70, .64, .58]))
    jar((3.10, y, 2.72), .085, .20, (.50, .38, .30), 161)
    put(small('brass_vase_01', tris=1800), (3.62, y, 2.80), (0, 0, 0), .55, V([.86, .72, .52]), 'props2')
    put(small('ceramic_vase_01', tris=1700), (2.86, y, 2.74), (0, 0, 0), .52, V([.9, .86, .8]), 'props2')
    # North-east: split logs for a week, stacked against the wall.
    r = random.Random(14)
    for row, count in enumerate((8, 8, 7, 6, 4)):
        for i in range(count):
            rad = r.uniform(.055, .078)
            lay_log(S, r.uniform(.48, .56), rad, (2.68 + i * .133 + (row % 2) * .062 + r.uniform(-.012, .012), .072 + row * .116 + r.uniform(-.004, .010), -2.66 + r.uniform(-.04, .05)), (0, math.pi / 2 + r.uniform(-.06, .06), 0), r.randrange(9999), r.random() < .45)


def cloak(u):
    """A traveller's cloak on its peg, hanging in long folds."""
    def shape(s, t):
        fall = t * .98
        spread = .035 + .165 * min(1, (t / .55)) ** .85
        a = (s - .5) * 2
        fold = math.sin(a * 13 + 1.2 * math.sin(a * 3) + .6 * mnoise.noise(Vector((a * 2, t * 1.4, 3)))) * (.010 + .026 * min(1, t * 1.8))
        x_ = a * spread + .012 * math.sin(t * 5) * t
        drop = .10 * abs(a) ** 1.6 * min(1, (1 - t) * 3 + .35)
        return (u + x_, 1.835 - fall - drop * .6, .085 + .055 * (1 - a * a) * min(1, t * 4) + fold + .012 * mnoise.noise(Vector((a * 4, t * 6, 8))))
    p = sheet(48, 24, shape, lambda s, t: (s * 1.5, t * 2.4))
    if p.normals()[49 * 11 + 24][2] < 0:
        p.flip()
    p.tint(V([.62, .30, .26]) * 1.0)
    z_ = p.v[:, 2].reshape(25, 49); low = z_ - np.stack([np.convolve(np.pad(row, 4, mode='edge'), np.ones(9) / 9, 'valid') for row in z_])
    p.tint(np.clip(1 + low.ravel() * 22, .55, 1.12)).tint(np.clip(1 + noise3(p.v, 6, 3, 4) * .2, .75, 1.15))
    S.add('wool', p); S.add('wool', p.copy().flip().tint(.5))


def chandelier():
    """A cart wheel once: six candles on an iron-bound ring, on three chains."""
    x, y, z = LAMP_AT
    ring = lathe([(LAMP_R - .034, -.030), (LAMP_R + .030, -.032), (LAMP_R + .036, -.024), (LAMP_R + .036, .022), (LAMP_R + .030, .030), (LAMP_R - .034, .030), (LAMP_R - .040, .022), (LAMP_R - .040, -.024), (LAMP_R - .034, -.030)], 84, .9, 3, .008)
    ring.uv = ring.uv[:, ::-1].copy()
    S.add('timber', ring.move((x, y, z)).tint(V([1.35, 1.2, 1.02])).tint(np.clip(1 + noise3(ring.v, 6, 3, 2) * .3, .7, 1.2)))
    for y_ in (-.0265, .0265):
        S.add('iron', lathe([(LAMP_R + .0365, y_ - .006), (LAMP_R + .040, y_ - .006), (LAMP_R + .040, y_ + .006), (LAMP_R + .0365, y_ + .006)], 72, .3).move((x, y, z)))
    for a in (.3 + math.tau / 12, .3 + math.tau / 12 + math.pi / 2):
        beam((LAMP_R * 2 - .05, .042, .052), (x, y - .002, z), (0, a, 0), jag=.004, step=.1, radius=.010, shade=1.2)
    hub = lathe(smooth_profile([(.0004, -.05), (.045, -.046), (.060, -.02), (.060, .02), (.045, .046), (.0004, .05)], 18), 28, .4)
    S.add('timber', hub.move((x, y, z)).tint(1.3))
    for i, at in enumerate(CANDLES['lamp']):
        a = i * math.tau / 6 + .3
        S.add('iron', lathe(smooth_profile([(.0004, .004), (.040, .002), (.052, .010), (.056, .020), (.053, .021), (.046, .012), (.0004, .010)], 18), 26, .2).move((at[0], y + .030, at[2])))
        candle(at, (.118, .092, .125, .105, .080, .115)[i], .0205, 50 + i, dish=False)
        # The wick stays where the flame is: shorter candles stand on a taller cup.
        base = at[1] - .012 - (.118, .092, .125, .105, .080, .115)[i]
        S.add('iron', lathe([(.026, 0), (.027, .002), (.027, base - y - .030 + .012), (.024, base - y - .030 + .012)], 20, .1).move((at[0], y + .032, at[2])))
    # Chains: real links up to a ring, then one chain to the beam.
    def link(c, along, flip, k=1.0):
        along = along / np.linalg.norm(along); side = np.cross(along, V([.3, .1, .95])); side /= np.linalg.norm(side); other = np.cross(along, side)
        w_ = side if flip else other
        S.add('iron', tube([tuple(c + (along * math.sin(a) * .021 + w_ * math.cos(a) * .0105) * k) for a in np.linspace(0, math.tau, 9)], .0033 * k, 4, .1, 11, cap=False))
    top = V([x, y + .42, z])
    for i in range(3):
        a = .3 + math.tau / 12 + i * math.tau / 3
        foot = V([x + math.cos(a) * LAMP_R, y + .030, z + math.sin(a) * LAMP_R])
        d = top - foot; n = round(np.linalg.norm(d) / .034)
        for j in range(n):
            link(foot + d * (j + .5) / n, d, j % 2)
    S.add('iron', tube([(x + math.cos(a) * .030, top[1] + .020 + math.sin(a) * .030, z) for a in np.linspace(0, math.tau, 15)], .0048, 7, .1, 28, cap=False))
    d = V([0, H - .43 - top[1] - .05, 0]); n = max(1, round(d[1] / .036))
    for j in range(n):
        link(top + V([0, .055, 0]) + d * (j + .5) / n, d, j % 2, 1.1)
    S.add('iron', tube([(x, H - .43, z), (x + .022, H - .455, z), (x, H - .478, z), (x - .02, H - .458, z)], .0055, 7, .1, 14))


def hanging():
    """Bunches of herbs along the beams, higher than any head."""
    for i, (x, z, L, kind, n, t_) in enumerate(((-2.95, -1.42, .36, 'nettle_plant', 9, (.9, .8, .6)), (-2.45, -1.42, .34, 'nettle_plant', 7, (.95, .78, .52)), (-1.95, -1.42, .33, 'flower_heliophila', 6, (.8, .7, .75)),
                                                 (2.25, -1.42, .34, 'nettle_plant', 8, (.78, .72, .56)), (2.85, -1.42, .28, 'flower_heliophila', 6, (.75, .6, .62)),
                                                 (-2.85, .35, .33, 'nettle_plant', 7, (.92, .84, .58)), (-2.35, .35, .36, 'nettle_plant', 9, (.84, .8, .6)),
                                                 (2.55, .35, .32, 'flower_heliophila', 6, (.86, .74, .58)), (3.05, .35, .34, 'nettle_plant', 8, (.9, .76, .56)),
                                                 (1.55, 2.02, .32, 'flower_heliophila', 6, (.78, .66, .7)), (-1.75, 2.02, .34, 'nettle_plant', 8, (.82, .76, .58)))):
        y = H - .43 - .12
        herbs((x, y, z + .13), L, 200 + i, kind, n, .22, t_)
        S.add('iron', tube([(x, H - .36, z + .108), (x, H - .365, z + .150), (x, H - .385, z + .148)], .004, 6, .1, 8))
        S.add('sackcloth', tube([(x, H - .37, z + .142), (x + .002, H - .45, z + .134), (x, y + .02, z + .13)], .0032, 5, .05, 8, cap=False))
    # Onions on a string beside the desk window, and a ham of sorts nobody asks about.
    onion = take('yellow_onion', tris=600)
    ox, oz = -3.60, .90
    rope([(ox, 2.42, oz), (ox + .004, 2.1, oz + .004), (ox, 1.62, oz)], .0065, turns=14)
    for i in range(12):
        a = i * 2.3
        put(onion, (ox + .028 + abs(math.cos(a)) * .022, 2.18 - i * .047, oz + math.sin(a) * .034), (math.sin(a) * .8, a, .9), .92, V([.86, .78, .66]))


def carpet():
    """Heavy wool with a few soft ripples, laid a little crooked."""
    w, d = 2.30, 1.56
    turn, cx, cz = .055, 0.0, .74

    def at(s, t):
        a, b = (s - .5) * w, (.5 - t) * d
        lift = .011 + .0035 * math.sin(a * 5 + b * 2) * math.sin(b * 6 + 1) + .010 * math.exp(-((a - .72 + b * .3) / .05) ** 2) * ramp_(abs(b), .3, .75)
        lift += .014 * max(0, abs(s - .5) * 2 - .95) * 20 * max(0, .1 - abs(t - .06)) * 5
        c, s_ = math.cos(turn), math.sin(turn)
        k = 1 + .004 * math.sin(b * 11)
        return (cx + a * k * c + b * s_, lift, cz - a * s_ + b * c)
    ramp_ = lambda v, a, b: max(0.0, min(1.0, (v - a) / (b - a)))
    p = sheet(64, 44, at, lambda s, t: (s, t))
    if p.normals()[2000][1] < 0:
        p.flip()
    S.add('rug', p)
    edge = sheet(64, 1, lambda s, t: (lambda q: (q[0], q[1] * t, q[2]))(at(s, 0)), lambda s, t: (s, .01)); S.add('rug', edge.tint(.6) if edge.normals()[5][2] > 0 else edge.flip().tint(.6))
    r = random.Random(2)
    for side in (0, 1):                                  # the fringe
        for i in range(96):
            q = V(at(side, (i + .5) / 96)); o = 1 if side else -1
            e = r.uniform(.045, .075)
            tip = q + V([o * e * math.cos(turn), -q[1] + .003, -o * e * math.sin(turn) + r.uniform(-.010, .010)])
            S.add('sackcloth', tube([q, (q + tip) / 2 + V([0, .002, r.uniform(-.004, .004)]), tip], .0030, 3, .05, 2, cap=False).tint(V([1.15, 1.05, .88]) * r.uniform(.7, 1.05)))


# ---------------------------------------------------------------- what moves
def pestle():
    s = Scene()
    p = lathe(smooth_profile([(.0004, 0), (.026, .004), (.040, .026), (.041, .052), (.030, .092), (.0185, .140), (.0185, .260), (.024, .310), (.0245, .336), (.015, .352), (.0004, .355)], 44), 32, .25, 2, .008)
    s.add('stone', p.tint(V([1.12, 1.10, 1.08])).tint(np.clip(1 + noise3(p.v, 60, 2, 9) * .3, .75, 1.3)))
    return s


def letter():
    """One folded sheet with a red seal."""
    s = Scene()
    w, d = .235, .160
    body = sheet(14, 10, lambda a, b: ((a - .5) * w, .004 + .0022 * math.sin(a * 5 + b * 3) + .004 * max(0, a - .85) * 6 * max(0, b - .8) * 5, (.5 - b) * d), lambda a, b: (.03 + a * .40, .03 + b * .16))
    s.add('paper', body.tint(V([1.12, 1.06, .98]))); s.add('paper', body.copy().flip().move((0, -.0035, 0)).tint(.6))
    for side in (-1, 1):                                 # the two flaps meet under the seal
        flap_ = sheet(8, 8, lambda a, b: (side * (w / 2 - (w / 2 + .008) * a) , .0062 + .0012 * a, (b - .5) * d * (1 - a * .96)), lambda a, b: (.05 + a * .2, .06 + b * .12))
        if flap_.normals()[30][1] < 0:
            flap_.flip()
        s.add('paper', flap_.tint(V([1.04, .98, .90])))
    seal = lathe(smooth_profile([(.0004, .0062), (.011, .0058), (.0135, .0072), (.0205, .0056), (.0225, .001), (.0215, 0)][::-1], 18), 26, .1, 4, .13)
    s.add('wax', seal.move((0, .0072, 0)).tint(V([.62, .045, .04])))
    return s


def ledger_parts():
    """
    The book, spine along z, lying at the origin and closed: +x is where the pages open.
    Boards have round corners, the spine has raised bands, brass guards the corners.
    """
    W, T, L = .46, .10, .60
    out = {k: Scene() for k in ('board', 'under', 'spine', 'leaves')}
    n, m = 30, 40
    rc = .022

    def outline(a, b):
        """Rounds the two outer corners of a board. a runs from the spine."""
        x_, z_ = a * W, (b - .5) * L
        over = x_ - (W - rc); side = abs(z_) - (L / 2 - rc)
        if over > 0 and side > 0:
            q = math.hypot(over, side)
            if q > 0:
                k = min(1, rc * max(over, side) / rc / q)
                x_, z_ = W - rc + over * k, math.copysign(L / 2 - rc + side * k, z_)
        return x_, z_

    def board(up):
        th = .0125
        def top_(s, t):
            x_, z_ = outline(s, 1 - t)
            e = min(W - x_, L / 2 - abs(z_), x_ + .02) / .006
            soft = -.0035 * max(0, 1 - e) ** 2
            return (x_, th / 2 + soft + .0008 * mnoise.noise(Vector((x_ * 9, z_ * 9, 3))), z_)
        p = sheet(n, m, top_, lambda s, t: (outline(s, 1 - t)[0] / W, .5 - outline(s, 1 - t)[1] / L))
        if p.normals()[500][1] < 0:
            p.flip()
        q = p.copy().flip(); q.v[:, 1] = -q.v[:, 1]
        q.uv = q.v[[i for f in q.f for i in f]][:, [0, 2]] * 2.4                       # the inside: plain old leather
        rim = [i for i in range(n + 1)] + [(n + 1) * j + n for j in range(1, m + 1)] + [(n + 1) * m + i for i in range(n - 1, -1, -1)] + [(n + 1) * j for j in range(m - 1, 0, -1)]
        k = len(p.v)
        edge = Piece(np.vstack([p.v, q.v]), [(rim[i], rim[i - 1], rim[i - 1] + k, rim[i] + k) for i in range(len(rim))], np.tile([[.02, .02], [.03, .02], [.03, .03], [.02, .03]], (len(rim), 1)))
        c = edge.v[:k].mean(0); f = edge.f[len(rim) // 3]; a_, b_, c_ = (edge.v[f[i]] for i in (0, 1, 2))
        if np.cross(b_ - a_, c_ - a_) @ (a_ - c) < 0:
            edge.flip()
        out_ = [('ledger', p), ('leather', q.tint(V([.50, .56, .40]))), ('ledger', edge.tint(.85))]
        return out_ if up else [(name, piece.move((0, 0, 0), (math.pi, 0, 0))) for name, piece in out_]

    for name, p in board(True):
        out['board'].add(name, p)
    for name, p in board(False):
        out['under'].add(name, p)
    # Brass at the corners, cut like a leaf, with a stud. Two clasps on the edge.
    def corner_plate(sz):
        def at(s, t):
            r_, a = s * .062, t * math.pi / 2
            k = 1 - .16 * abs(math.sin(a * 2 * 2)) * (s > .8)
            x_, z_ = W + .0015 - r_ * math.cos(a) * k * 1.15, sz * (L / 2 + .0015 - r_ * math.sin(a) * k * 1.15)
            x_ = min(x_, W + .0015)
            over, side = x_ - (W - rc), abs(z_) - (L / 2 - rc)
            if over > 0 and side > 0 and math.hypot(over, side) > rc:
                f_ = rc / math.hypot(over, side); x_, z_ = W - rc + over * f_, sz * (L / 2 - rc + side * f_)
            return (x_, .0088 + .0012 * math.sin(math.pi * s) - .0022 * (s > .97) - .003 * (s < .05), z_)
        p = sheet(10, 14, at, lambda s, t: (s * .3, t * .4))
        if p.normals()[80][1] < 0:
            p.flip()
        out['board'].add('copper', p.tint(V([.86, .94, .62])))
        out['board'].add('copper', lathe(smooth_profile([(.0085, 0), (.0080, .003), (.0045, .0062), (.0004, .0070)], 12), 18, .1).move((W - .026, .0095, sz * (L / 2 - .026))).tint(V([1.0, 1.05, .7])))
    for sz in (-1, 1):
        corner_plate(sz)
        strap_ = block((.060, .0032, .034), .0014, .012, .2, '', 5, .0004).move((W - .024, .0085, sz * .145)); out['board'].add('copper', strap_.tint(V([.86, .94, .62])))
        for dx in (-.040, -.014):
            out['board'].add('copper', lathe([(.0042, 0), (.0038, .0018), (.0004, .0026)], 10, .1).move((W - .010 + dx, .0100, sz * .145)).tint(V([1.0, 1.05, .7])))
    # The spine: round, with five bands.
    def back(s, t):
        a = s * math.pi
        band_ = max(0, 1 - abs(((t * 6) % 1) - .5) / .10) if .04 < t < .96 else 0
        r_ = .030 + .0045 * min(1, band_ * 2) - .004 * (t < .02 or t > .98)
        return (.004 - math.sin(a) * r_, math.cos(a) * -(T / 2) * .98, (t - .5) * (L - .004))
    p = sheet(16, 90, back, lambda s, t: (.148 + s * .022, .03 + t * .94))     # a strip without gold, but for the bands at both ends
    if p.normals()[17 * 40 + 8][0] > 0:
        p.flip()
    out['spine'].add('ledger', p.tint(.85))
    out['spine'].add('ledger', p.copy().flip().tint(.4))
    # A thousand leaves, not quite even at the edge. One metre high: the game scales it to what is left on each side.
    lw, ll = W - .030, L - .036

    def leaves(s, t):
        """Once round the block: front edge and the two ends."""
        run = s * 3
        ragged = .0016 * mnoise.noise(Vector((s * 60, t * 40, 1))) + .0011 * mnoise.noise(Vector((3, t * 160, s * 4)))
        if run < 1:
            return (run * lw, t, -ll / 2 - ragged)
        if run < 2:
            return (lw + ragged + .004 * math.sin(math.pi * t), t, (run - 1.5) * ll)
        return ((3 - run) * lw, t, ll / 2 + ragged)
    p = sheet(48, 24, leaves, lambda s, t: (.02 + (s * 3 % 1) * .06, t * .9 + .05))
    if p.normals()[25 * 12 + 24][0] < 0:
        p.flip()
    stripes = .74 + .26 * np.array([.5 + .5 * mnoise.noise(Vector((v[0] * 3, v[1] * 90, v[2] * 3))) for v in p.v])
    out['leaves'].add('paper', p.tint(V([1.05, .96, .80])).tint(stripes))
    return out


def cat():
    """The shape of the cat, made by cat.py. The red of its colour says how long the fur is, the game grows it."""
    s = Scene()
    d = np.load(f"{os.environ['TEX']}/cat.npz")
    k = 1.42
    s.add('fur', Piece(d['v'] * k, [tuple(int(i) for i in f) for f in d['f']], d['uv'], np.stack([d['length'] / .016, np.ones(len(d['v'])), np.ones(len(d['v']))], 1)))
    return s


def loose():
    out = moving()
    out['cat'] = cat()
    lid = Scene()
    letter_box(lid)
    out['post_lid'] = lid
    out['pestle'] = pestle()
    out['letter'] = letter()
    for k, s in ledger_parts().items():
        out[f'ledger_{k}'] = s
    return out


def build():
    corner.hearth()
    for pieces in S.parts.values():
        for p in pieces:
            p.v[:, 2] += SOUTHWARD
    walls(); frame()
    # A carved plate stands on the mantel, against the chimney.
    plate = small('carved_wooden_plate', tris=1100)
    plate.v = plate.v @ rot(math.pi / 2 - .22, 0, 0).T
    plate.v -= V([0, plate.v[:, 1].min(), 0])
    put(plate, (.18, 1.921, -1.93), (0, 0, 0), 1.0, V([.95, .82, .70]), 'props2')
    mortar_bench(); ingredient_shelf(); desk(); still(); bottling()
    south_and_corners(); chandelier(); hanging(); carpet()
    parts = loose()
    return S.build(), {name: {k: o for k, o in scene.build().items()} for name, scene in parts.items()}
