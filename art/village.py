"""
The square: the front of the alchemist's house, the smithy, the well, and what stands round them. bake_village.py lights and exports it.
Every position that the game needs too comes from src/world/square/plan.ts, through PLAN, a JSON file made of it:
  node -e "import('./src/world/square/plan.ts').then(m => console.log(JSON.stringify(m)))" > plan.json

What stands near is built stone by stone and beam by beam: this file, and herbalist.py, inn.py, glass.py and tailor.py for the houses that one can walk up to.
The others have fewer pieces and the same materials.
"""
import json, math, os, random
import numpy as np
from mathutils import Vector
import corner
import room
import sys
sys.modules.setdefault('village', sys.modules[__name__])
from corner import S, SMOKE, V, candle, cylinder_log, join, lathe, lay_log, mix, mnoise, noise3, put, ramp, rope, rows, sheet, smooth_profile, stone, take, tube
from kit import Piece, Scene, rot
from kit import block as kit_block
from room import Placed, bench, big, lying, sack, small

SMOKE[0] = False
_fine = room.block
room.block = lambda size, radius=.02, step=.06, *a, **k: _fine(size, radius, step * (2.6 if max(size) > .5 else 1.4), *a, **k)      # tables outdoors are seen from farther off than those in the workshop
P = json.load(open(os.environ['PLAN']))
R = random.Random(29)
HOUSE = {h['id']: h for h in P['HOUSES']}
SM, WELL = P['SMITHY'], P['WELL']
INSIDE = []                                               # what burns behind an open door: which light, where, how strong, how large
LIT = []                                                  # lit windows: middle, way out, size. They light the street.
SOUTH_, EAST_, NORTH_, WEST_ = 0.0, math.pi / 2, math.pi, -math.pi / 2
FACES = {'s': SOUTH_, 'e': EAST_, 'n': NORTH_, 'w': WEST_}


# ---------------------------------------------------------------- wood, with no more corners than one can see
def bar(size, step=.4, along='x', jag=.008, seed=0, radius=.016, tile=1.25, grain_up=True):
    """A beam or a board with its edges taken off: eight sides, and as many joints as its length needs to look hewn."""
    axis = 'xyz'.index(along); L = size[axis]; a, b = [size[i] for i in range(3) if i != axis]
    r_ = min(radius, a * .3, b * .3); n = max(1, round(L / step)); q = random.Random(seed); s0 = q.random() * 50; off = (q.random() * 7, q.random() * 7)
    ring = [(a / 2 - r_, b / 2), (a / 2, b / 2 - r_), (a / 2, -b / 2 + r_), (a / 2 - r_, -b / 2), (-a / 2 + r_, -b / 2), (-a / 2, -b / 2 + r_), (-a / 2, b / 2 - r_), (-a / 2 + r_, b / 2)]
    run = np.concatenate([[0], np.cumsum([math.dist(ring[i], ring[(i + 1) % 8]) for i in range(8)])])
    verts, faces, uvs = [], [], []
    def place(u, v, l):
        c = [0, 0, 0]; o = [i for i in range(3) if i != axis]; c[axis] = l; c[o[0]] = u; c[o[1]] = v; return c
    for k in range(n + 1):
        l = -L / 2 + L * k / n
        dx, dy, w = (mnoise.noise(Vector((l * 1.9 + s0, i * 7.0, s0))) for i in range(3))
        for i, (u, v) in enumerate(ring):
            e = 1 + w * jag * 4
            verts.append(place(u * e + dx * jag * 1.4 + jag * .5 * mnoise.noise(Vector((l * 6, i * 3.1, s0))), v * e + dy * jag * 1.4 + jag * .5 * mnoise.noise(Vector((l * 6, i * 5.3, s0 + 3))), l))
    uv = lambda i, k: ((run[i] / tile + off[0], L * k / n / tile + off[1]) if grain_up else (L * k / n / tile + off[1], run[i] / tile + off[0]))
    for k in range(n):
        for i in range(8):
            j = (i + 1) % 8
            faces.append([k * 8 + i, k * 8 + j, k * 8 + 8 + j, k * 8 + 8 + i]); uvs += [uv(i, k), uv(i + 1, k), uv(i + 1, k + 1), uv(i, k + 1)]
    for k, order in ((0, range(7, -1, -1)), (n, range(8))):
        faces.append([k * 8 + i for i in order]); uvs += [(ring[i][0] / tile + off[0], ring[i][1] / tile + off[1]) for i in order]
    p = Piece(verts, faces, uvs)
    f = p.f[0]; m = p.v[list(f)].mean(0); m[axis] = 0
    if np.cross(p.v[f[1]] - p.v[f[0]], p.v[f[3]] - p.v[f[0]]).dot(m) < 0:
        p.flip()
    return p


def beam(size, at, turn=(0, 0, 0), along='x', shade=1.0, jag=.012, step=.16, radius=.03, seed=None, tile=1.25, skip='', material='timber'):
    if step < .2:
        return corner.beam(size, at, turn, along, shade, jag, step, radius, seed, tile, skip, material)
    p = bar(size, step, along, jag, R.randrange(10 ** 6) if seed is None else seed, radius, tile, material != 'table').move(at, turn).tint(shade)
    p.tint(np.clip(1 + noise3(p.v, 1.7, 2, at[0] + at[1]) * .3, .7, 1.25))
    return S.add(material, p)


def block(size, radius=.02, step=.06, tile=1.0, skip='', seed=None, jag=0.0, along=None):
    """Small things as the workshop has them, long boards as bars."""
    if step < .2:
        return kit_block(size, radius, step, tile, skip, seed, jag, along or 'x')
    return bar(size, step, along or 'xyz'[int(np.argmax(size))], jag, seed or 0, radius, tile, False)


def pebble(size, at, seed, mat, tint, points=1):
    """A rough lump: coal, or a stone in a heap."""
    q = random.Random(seed); g = (1 + 5 ** .5) / 2
    v = V([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)], float); v /= np.linalg.norm(v[0])
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    if points > 1:                                       # every side once more divided
        v, mid, out = [tuple(p) for p in v], {}, []
        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                p = (V(v[a]) + V(v[b])) / 2; mid[k] = len(v); v.append(tuple(p / np.linalg.norm(p)))
            return mid[k]
        for a, b, c in f:
            x, y, z = m(a, b), m(b, c), m(c, a); out += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        v, f = V(v), out
    # Broken stone has flat sides: a ball, cut off here and there.
    for _ in range(7):
        d = V([q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, 1)]); d /= np.linalg.norm(d); k = q.uniform(.55, .82)
        over = np.maximum(v @ d - k, 0); v = v - np.outer(over, d)
    v = v * V([1, q.uniform(.6, .95), q.uniform(.7, 1.05)]) * size * .62
    p = Piece(v, f, [(v[i][0] * 1.6 + .5 + q.random() * 0, v[i][1] * 1.6 + v[i][2] * 1.1) for t in f for i in t])
    return S.add(mat, p.move(at, (q.uniform(0, 3), q.uniform(0, 3), q.uniform(0, 3))).tint(V(tint)))


# ---------------------------------------------------------------- walls
class Wall:
    """A wall seen from outside: u runs to the right from its middle, y up, d out of it."""

    def __init__(self, x, z, side):
        self.at, self.turn = V([x, 0, z], float), FACES[side]
        self.r = rot(0, self.turn, 0)

    def p(self, u, y, d=0.0):
        return self.r @ V([u, y, d]) + self.at

    def __enter__(self):
        self.placed = Placed(tuple(self.at), self.turn); return self.placed.__enter__() and self

    def __exit__(self, *a):
        self.placed.__exit__(*a)


def wall_of(h, side):
    x, z = (h['x0'] + h['x1']) / 2, (h['z0'] + h['z1']) / 2
    return {'s': Wall(x, h['z1'], 's'), 'n': Wall(x, h['z0'], 'n'), 'e': Wall(h['x1'], z, 'e'), 'w': Wall(h['x0'], z, 'w')}[side]


def half(h, side):
    return ((h['x1'] - h['x0']) if side in 'sn' else (h['z1'] - h['z0'])) / 2


def lines(a, b, step, edges):
    """Where a wall is divided: evenly, but always exactly at the edges of its openings, or one could look through beside a window."""
    edges = sorted({round(float(e), 4) for e in edges if a + .01 < e < b - .01})
    even = np.linspace(a, b, max(2, round((b - a) / step)) + 1)
    return np.array(sorted([even[0], even[-1], *edges, *(q for q in even[1:-1] if all(abs(q - e) > .35 * step for e in edges))]))


def skin(material, u0, u1, y0, y1, tile=1.6, step=.3, d=0.0, rough=.012, tint=(1, 1, 1), holes=(), top=None, seed=0.0, foot=.35):
    """A flat piece of wall in the place of the open Wall: hand-laid, never quite even. top(u) may cut it to a gable."""
    us = lines(u0, u1, step, [q for a, b, _, _ in holes for q in (a, b)])
    ys = lines(y0, y1, step, [q for _, _, c, e in holes for q in (c, e)])
    nx, ny = len(us) - 1, len(ys) - 1
    inside = lambda u, y: any(a - 1e-3 < u < b + 1e-3 and c - 1e-3 < y < e + 1e-3 for a, b, c, e in holes)

    def at(s, t):
        u, y = us[round(s * nx)], ys[round(t * ny)]
        if top:
            y = y0 + (min(y1, top(u)) - y0) * (y - y0) / (y1 - y0)
        return (u, y, d + rough * mnoise.fractal(Vector((u * 1.3 + seed, y * 1.3, seed)), 1, 2, 3))
    q = sheet(nx, ny, at, lambda s, t: (at(s, t)[0] / tile + seed * .37, at(s, t)[1] / tile), keep=(lambda s, t: not inside((us[int(s * nx)] + us[int(s * nx) + 1]) / 2, (ys[int(t * ny)] + ys[int(t * ny) + 1]) / 2)) if holes else None)
    wide = noise3(q.v + V([seed, 0, 0]), .7, 3, 5)
    q.tint(V(tint)).tint(1 + wide[:, None] * .16)
    if foot:                                             # splashed by rain and carts
        q.tint(1 - foot * ramp(q.v[:, 1] + wide * .25, .9, .05)[:, None] * V([.8, .9, 1.0]))
    if y1 - y0 > 1.6 and material == 'plaster':          # and streaked below the eaves
        q.tint(1 - .16 * ramp(noise3(q.v * V([3.2, .22, 3.2]), 1.6, 3, 8), .05, .5))
    return S.add(material, q)


def post(u, y0, y1, w=.19, d=.13, out=.045, shade=1.0, step=.34):
    beam((w, y1 - y0, d), (u, (y0 + y1) / 2, out), along='y', jag=.011, step=step, radius=.022, shade=shade, skip='b')


def rail(u0, u1, y, h=.18, d=.14, out=.05, shade=1.0, step=.34):
    beam((u1 - u0, h, d), ((u0 + u1) / 2, y, out), jag=.011, step=step, radius=.022, shade=shade, skip='b')


def brace(u0, y0, u1, y1, w=.14, d=.10, out=.045, shade=.95, step=.3):
    n = math.hypot(u1 - u0, y1 - y0)
    beam((w, n, d), ((u0 + u1) / 2, (y0 + y1) / 2, out), (0, 0, -math.atan2(u1 - u0, y1 - y0)), along='y', jag=.009, step=step, radius=.018, shade=shade, skip='b')


ON = -.016


def window(wall, u, y, w, h, lit=.5, shutters=True, deep=.10, near=True, hours=.5):
    """
    A window from outside: a frame, small panes in lead, and what burns behind them. On a wall without an opening, deep is ON.
    The game draws lead and light: the picture corner
    holds metres, the red of the colour how warm it is lit, the green when somebody goes to bed.
    """
    q = sheet(1, 1, lambda s, t: (u + (s - .5) * w, y + (t - .5) * h, -deep + .02), lambda s, t: ((s - .5) * w + 10, (t - .5) * h + 10))
    S.add('panes', q.tint(V([lit, hours, R.random()])))
    f = .07
    step = .3 if near else .8
    for a in (-1, 1):
        beam((f, h + 2 * f, deep + .06), (u + a * (w / 2 + f / 2), y, -deep / 2 + .03), along='y', jag=.004, step=step, radius=.010, shade=.9)
    beam((w + 2 * f + .1, f + .02, deep + .10), (u, y + h / 2 + f / 2, -deep / 2 + .04), jag=.004, step=step, radius=.010, shade=.95)
    beam((w + 2 * f + .16, .06, deep + .16), (u, y - h / 2 - .03, -deep / 2 + .07), jag=.004, step=step, radius=.012, shade=1.05)
    if w > .7:
        beam((.045, h, .05), (u, y, -deep + .035), along='y', jag=.002, step=.5, radius=.006, shade=.8)
    if shutters:
        for a in (-1, 1):
            for i in range(3):
                b = w * .5 / 3
                p = block((b - .008, h + .04, .028), .005, .3 if near else .9, .95, 'b', R.randrange(9999), .003, along='y')
                S.add('table', p.move((u + a * (w / 2 + f + .02 + b * (i + .5)), y, .035 + .006 * (i % 2)), (0, a * .05, 0)).tint(R.uniform(.5, .72) * V(P_SHUTTER)))
            for v in (-.3, .3):
                S.add('iron', block((w * .46, .032, .008), .002, .3, .3, 'b', 3, .001).move((u + a * (w / 2 + f + .02 + w * .25), y + v * h, .056)).tint(.6))
    if lit > 0:
        LIT.append((wall.p(u, y, .12), wall.r @ V([0, 0, 1]), w, h, lit))


P_SHUTTER = [.80, .88, .78]


# ---------------------------------------------------------------- roofs
def slope(material, a, b, c, d, rows_, cols, tile, lift, seed, sag=.0, wild=.0, thick=.0):
    """
    One side of a roof between four corners: a, b along the eaves from left to right, d, c along the ridge above them.
    lift is how far each row stands off the one below it.
    """
    a, b, c, d = (V(q, float) for q in (a, b, c, d))
    n = np.cross(b - a, d - a); n /= np.linalg.norm(n)
    wide, tall = np.linalg.norm(b - a), np.linalg.norm(d - a)
    n_ = rows_ * 2 if lift else rows_

    def at(s, t):
        j = round(t * n_)
        if lift:
            row = j // 2; t = min(1, (row + (.96 if j % 2 else 0)) / rows_); off = lift * (.15 if j % 2 else 1)
        else:
            off = 0
        q = mix(mix(a, b, s), mix(d, c, s), t)
        hang = -sag * math.sin(s * math.pi) * (.4 + .6 * t)
        # Along its edges it lies where the edges do.
        w = wild * mnoise.fractal(Vector((s * wide * .9 + seed, t * tall * .9, seed)), 1, 2, 3) * min(1, s * wide / .5, (1 - s) * wide / .5, .15 + t * tall / .5)
        jag = lift * .8 * mnoise.noise(Vector((s * wide * 5 + seed, round(t * rows_) * 3.7, 1))) if lift else 0
        return q + n * (off + w + jag + thick) + V([0, hang, 0])
    q = sheet(cols, n_, at, lambda s, t: (s * wide / tile + seed, (round(t * n_) // 2 + (round(t * n_) % 2) * .96) / rows_ * tall / tile if lift else t * tall / tile))
    if q.normals()[len(q.v) // 2].dot(n) < 0:
        q.flip()
    k = noise3(q.v, .9, 3, seed)
    q.tint(np.clip(1 + k * .30, .7, 1.25))
    if lift:                                             # each row lies in the shadow of the butts above it
        q.tint(np.where((np.arange(len(q.v)) // (cols + 1)) % 2 == 1, .55, 1.0))
    return S.add(material, q)


def roof(x0, x1, z0, z1, eaves, ridge, along, kind, over=.45, gable=.35, near=True, seed=1.0, hip=0.0):
    """A gable roof over a rectangle. over is how far it reaches past the long walls, gable past the short ones."""
    if along == 'x':
        L0, L1, W0, W1 = x0 - gable, x1 + gable, z0, z1
        at = lambda l, w, y: (l, y, w)
    else:
        L0, L1, W0, W1 = z0 - gable, z1 + gable, x0, x1
        at = lambda l, w, y: (w, y, l)
    mid = (W0 + W1) / 2
    pitch = (ridge - eaves) / (mid - W0)
    low = eaves - over * pitch
    tall = math.hypot(mid - W0 + over, ridge - low)
    wide = L1 - L0
    thatch = kind == 'thatch'
    row = {'thatch': .5, 'shingle': .20, 'tile': .30}[kind] * (1 if near else 1.7)
    cols = round(wide / (.28 if near else .7))
    n = max(4, round(tall / row))
    for sgn, W in ((1, W1 + over), (-1, W0 - over)):
        e0, e1, r1, r0 = at(L0, W, low), at(L1, W, low), at(L1, mid, ridge), at(L0, mid, ridge)
        # Seen from outside, the eaves run from left to right.
        flip = (sgn > 0) != (along == 'x')
        pts = (e1, e0, r0, r1) if flip else (e0, e1, r1, r0)
        slope(kind, *pts, n, cols, {'thatch': 2.0, 'shingle': 1.7, 'tile': 1.5}[kind], 0 if thatch else (.030 if kind == 'shingle' else .036), seed + sgn, sag=.10 if near else .05, wild=.055 if thatch else .012, thick=.30 if thatch else .05)
        # The underside, and the thick edge.
        under = [V(q) for q in (pts[0], pts[1], pts[2], pts[3])]
        nrm = np.cross(under[1] - under[0], under[3] - under[0]); nrm /= np.linalg.norm(nrm)
        q = sheet(max(4, cols // 4), 4, lambda s, t: mix(mix(under[0], under[1], s), mix(under[3], under[2], s), t) + V([0, -(.10 if near else .05) * math.sin(s * math.pi) * (.4 + .6 * t), 0]), lambda s, t: (s * wide / 1.3, t * tall / 1.3))
        if q.normals()[2].dot(nrm) > 0:
            q.flip()
        S.add('table' if not thatch else 'thatch', q.tint(.42))
        t_ = .30 if thatch else .05
        fringe = max(8, round(wide / (.10 if thatch and near else .4)))

        def lip(s, t):
            p = mix(under[0], under[1], s) + V([0, -(.10 if near else .05) * math.sin(s * math.pi) * .4, 0])
            r_ = mnoise.fractal(Vector((s * wide * 3.2 + seed, 2, 0)), 1, 2, 3) * (.05 if thatch else .006)
            corner = min(1, s * wide / .4, (1 - s) * wide / .4)
            return p + nrm * t_ * t * (1.0 if not thatch else 1.02) + corner * (V([0, -1, 0]) * r_ + (under[0] - under[3]) / tall * (.05 if thatch else 0) * math.sin(t * math.pi)) * (1 if t < .9 else .2)
        q = sheet(fringe, 3, lip, lambda s, t: (s * wide / 2.0, t * .16))
        out = under[0] - under[3]
        if q.normals()[fringe + 2].dot(out) < 0:
            q.flip()
        S.add(kind if thatch else 'timber', q.tint(.72 if thatch else .8))
    # Both gable ends of the roof: the edge of the thatch, or a board along the slope.
    for L, way in ((L0, -1), (L1, 1)):
        for W in (W0 - over, W1 + over):
            a, b = V(at(L, W, low)), V(at(L, mid, ridge))
            if thatch:
                def edge(s, t):
                    d_ = (b - a); nn = np.cross(V(at(way, 0, 0)), d_); nn = nn / np.linalg.norm(nn)
                    if nn[1] < 0:
                        nn = -nn
                    return mix(a, b, s) + nn * .306 * t + min(1, s * tall / .4) * V(at(way, 0, 0)) * (.05 * math.sin(t * math.pi) + .03 * mnoise.noise(Vector((s * 9, t * 3, way))))
                q = sheet(max(6, round(tall / .3)), 3, edge, lambda s, t: (t * .16, s * tall / 2.0))
                if q.normals()[8].dot(V(at(way, 0, 0))) < 0:
                    q.flip()
                S.add('thatch', q.tint(.70))
            else:
                n_ = np.linalg.norm(b - a); m_ = (a + b) / 2 + V([0, .02, 0])
                ang = math.atan2(b[1] - a[1], (mid - W))
                turn = (0, 0, 0)
                if along == 'x':
                    beam((.05, .22, n_), tuple(m_), (-ang if mid > W else math.pi - ang, 0, 0), along='z', jag=.006, step=.6, radius=.012, shade=.85)
                else:
                    beam((n_, .22, .05), tuple(m_), (0, 0, ang if mid > W else ang - math.pi), jag=.006, step=.6, radius=.012, shade=.85)
    # The ridge.
    if thatch:
        def cap(s, t):
            a_ = (t - .5) * 2
            l = mix(L0 - .06, L1 + .06, s)
            drop = abs(a_) ** 1.35 * .62
            w_ = a_ * .62 / math.hypot(1, pitch) * 1.0
            y = ridge + .42 - drop * pitch / math.hypot(1, pitch) * 1.0 - (.10 if near else .05) * math.sin(s * math.pi) + .03 * mnoise.noise(Vector((l * 1.7, a_ * 2, seed)))
            return V(at(l, mid + w_ * 1.0, y))
        q = sheet(max(8, round(wide / .3)), 10, cap, lambda s, t: (s * wide / 2.0, t * .62))
        if q.normals()[len(q.v) // 2][1] < 0:
            q.flip()
        S.add('thatch', q.tint(.86))
        if near:                                         # hazel rods, crossed and pegged, hold the ridge down
            for sgn in (-1, 1):
                on = lambda l, a_: V(cap((l - L0 + .06) / (wide + .12), .5 + sgn * a_ / 2)) + V([0, .02, 0])
                for a_ in (.42, .86):
                    S.add('bark', tube([on(l, a_) for l in np.linspace(L0 + .1, L1 - .1, 12)], .014, 5, .3, 30).tint(1.2))
                k = 0; l = L0 + .2
                while l < L1 - .6:
                    S.add('bark', tube([on(l, .42), on(l + .42, .86)], .011, 5, .3, 4).tint(1.2)); S.add('bark', tube([on(l, .86), on(l + .42, .42)], .011, 5, .3, 4).tint(1.1)); l += .46
    else:
        q = sheet(max(6, round(wide / .35)), 4, lambda s, t: V(at(mix(L0 - .03, L1 + .03, s), mid + (t - .5) * .34, ridge + .12 - abs(t - .5) * .34 * pitch - .05 * math.sin(s * math.pi))), lambda s, t: (s * wide / 1.2, t * .28))
        if q.normals()[len(q.v) // 2][1] < 0:
            q.flip()
        S.add(kind, q.tint(.85))


def gable_wall(h, side, y0, material='plaster', tint=(1, 1, 1), frame=True, near=True, holes=(), seed=0.0, step=.35):
    """The triangle under the ends of a roof."""
    w = half(h, side)
    top = lambda u: y0 + (h['ridge'] - .02 - y0) * max(0, 1 - abs(u) / w)
    with wall_of(h, side) as wall:
        skin(material, -w, w, y0, h['ridge'], step=step, tint=tint, top=top, seed=seed, foot=0, holes=())
        if frame:
            st = .4 if near else .9
            rail(-w, w, y0 + .05, step=st)
            for u in (-w * .5, 0, w * .5):
                if not holes or abs(u) > .1:
                    post(u, y0 + .1, top(u) - .1, .16, step=st)
            for a in (-1, 1):
                brace(a * w * .97, y0, a * .02, h['ridge'] - .06, .2, .16, .07, .9, st)
            rail(-w * .5, w * .5, y0 + (h['ridge'] - y0) * .48, .15, step=st)
        for u, y, ww, hh, lit in holes:
            window(wall, u, y, ww, hh, lit, shutters=near, near=near, deep=ON)
    return top


def stack(x, z, y0, y1, w=.8, d=.7, near=True, seed=0.0):
    """A chimney of field stones, with slabs on top that keep the rain out."""
    def at(s, t):
        a = s * 4 % 4; i = int(a); f = a - i
        c = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
        p, q = c[i], c[(i + 1) % 4]
        k = 1.12 if t > .93 else 1 - .04 * t
        r_ = 1 + .03 * mnoise.noise(Vector((s * 9 + seed, t * 7, seed)))
        return (x + mix(p[0], q[0], f) * w / 2 * k * r_, mix(y0, y1, t), z + mix(p[1], q[1], f) * d / 2 * k * r_)
    n = 24 if near else 8
    q = sheet(n, max(6, round((y1 - y0) / (.2 if near else .6))), at, lambda s, t: (s * 2 * (w + d) / 1.5, t * (y1 - y0) / 1.5 + seed), closed_u=True)
    if q.normals()[n * 2 + 2].dot(V([0, 0, 1])) < 0:
        q.flip()
    S.add('masonry', q.tint(1 - .55 * ramp(q.v[:, 1], y1 - .9, y1)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            stone((.14, .20, .14), (x + sx * (w / 2 - .06), y1 + .09, z + sz * (d / 2 - .06)), skip='', step=.2)
    stone((w + .16, .07, d + .16), (x, y1 + .22, z), skip='', step=.3, radius=.02).tint(.7)
    S.add('dark', block((w - .16, .02, d - .16), .003, 1, 1, '', 1).move((x, y1 + .01, z)).tint(.02))


# ---------------------------------------------------------------- the alchemist's own house
def home():
    h = HOUSE['home']
    x0, x1, z0, z1 = h['x0'], h['x1'], h['z0'], h['z1']
    F1 = 2.95                                            # where the upper floor begins
    JET = .38                                            # how far it stands out over the street
    door = h['door']['x']
    warm = (1.12, 1.03, .86)
    with wall_of(h, 's') as w:
        W = half(h, 's')
        du = door
        # A plinth of field stones, laid by hand, on both sides of the door.
        for a, b in ((-W - .03, du - .80), (du + .80, W + .03)):
            for y0_, y1_ in rows(0, .78, .22, .30):
                u = a
                while u < b - .02:
                    k = min(R.uniform(.26, .56), b - u)
                    if b - (u + k) < .2:
                        k = b - u
                    s_ = stone((k - .014, y1_ - y0_ - .012, .30), (u + k / 2, (y0_ + y1_) / 2, -.10 + R.uniform(-.02, .02)), (0, R.uniform(-.03, .03), R.uniform(-.02, .02)), cull=.16, step=.13)
                    s_.tint(.60 + .40 * ramp(s_.v[:, 1], 0, .45)); u += k
            skin('masonry', a, b, 0, .8, step=.4, d=-.03, tint=(.75, .72, .66))
        skin('plaster', -W, W, .74, F1, tile=1.7, step=.22, tint=warm, seed=3, holes=((du - .82, du + .82, .5, 2.62),))
        rail(-W, du - .80, .84, .16); rail(du + .80, W, .84, .16)
        for u in (-W + .1, -2.55, du - .92, du + .92, 1.75, 3.0, W - .1):
            post(u, .80, F1 - .06)
        rail(-W, W, F1 - .12, .22, .16, .06)
        brace(-W + .2, 1.0, -2.65, 2.6); brace(3.1, 2.6, W - .2, 1.0); brace(1.85, 1.1, 2.9, 2.5)
        # The door he comes out of is the one seen from inside. Its leaf is a part that turns, see leaf().
        beam((.20, 2.56, .30), (du - .90, 1.28, .0), along='y', jag=.012, step=.2, radius=.03); beam((.20, 2.56, .30), (du + .90, 1.28, .0), along='y', jag=.012, step=.2, radius=.03)
        beam((2.24, .24, .34), (du, 2.62, .02), jag=.014, step=.18, radius=.034, shade=1.05)
        stone((1.76, .13, .58), (du, -.02, .20), radius=.035, jag=.008, step=.09, skip='d').tint(.92)
        stone((1.35, .07, .62), (du + .06, -.012, .78), radius=.03, jag=.01, step=.10, skip='d').tint(.85)
        S.add('dark', sheet(1, 1, lambda s, t: (du + (s - .5) * 1.7, t * 2.6, -.34), lambda s, t: (s, t)).tint(.02))
        # A small roof keeps the rain off whoever looks for his key.
        for a in (-1, 1):
            brace(du + a * .98, 2.18, du + a * .98, 2.74, .10, .10, .10)
            beam((.09, .09, .98), (du + a * .98, 2.58, .46), (-.60, 0, 0), along='z', jag=.006, step=.2, radius=.014)
            beam((.09, .10, 1.0), (du + a * .98, 2.80, .46), (.24, 0, 0), along='z', jag=.006, step=.2, radius=.014)
        slope('shingle', (du - 1.24, 2.70, 1.06), (du + 1.24, 2.70, 1.06), (du + 1.24, 3.02, .02), (du - 1.24, 3.02, .02), 5, 12, 1.7, .026, 4, wild=.008, thick=.03)
        q = sheet(6, 2, lambda s, t: (du + (s - .5) * 2.46, mix(2.68, 3.0, t), mix(1.05, .02, t)), lambda s, t: (s * 2, t)); q.flip() if q.normals()[4][1] > 0 else None
        S.add('table', q.tint(.5))
        # Behind the joists the wall goes up to the boards of the floor above.
        q = sheet(12, 1, lambda s, t: (mix(-W, W, s), mix(F1 - .22, F1 + .14, t), .012), lambda s, t: (s * 6, t * .3)); q.flip() if q.normals()[4][2] < 0 else None
        S.add('table', q.tint(.35))
        # Joists that carry the upper floor.
        u = -W + .12
        while u < W:
            beam((.13, .17, JET + .24), (u, F1 + .02, JET / 2), along='z', jag=.008, step=.16, radius=.02, skip='b'); u += .56
    up = dict(h, z1=z1 + JET)
    with wall_of(up, 's') as w:
        rail(-W, W, F1 + .16, .22, .18, .02)
        top = h['eaves'] - .1
        wins = [(-2.95, 3.98, .82, .92, .95, .60), (.0, 3.98, 1.02, .92, 1.0, .85), (2.95, 3.98, .82, .92, .55, .35)]
        skin('plaster', -W, W, F1 + .1, top + .3, tile=1.7, step=.24, tint=warm, seed=9, foot=0, holes=[(u - a / 2, u + a / 2, y - b / 2, y + b / 2) for u, y, a, b, *_ in wins])
        for u, y, a, b, lit, hours in wins:
            window(w, u, y, a, b, lit, hours=hours)
        for u in (-W + .1, -3.95 + .5, -2.42, -1.55, -.62, .62, 1.55, 2.42, 3.45, W - .1):
            post(u, F1 + .26, top + .12)
        rail(-W, W, top + .12, .2, .16, .05)
        for a, b in ((-W + .1, -3.45), (W - .1, 3.45)):
            brace(a, F1 + .3, b, F1 + 1.5)
        brace(-2.32, F1 + .3, -1.65, F1 + 1.5); brace(2.32, F1 + .3, 1.65, F1 + 1.5); brace(-1.45, F1 + 1.5, -.72, F1 + .3); brace(1.45, F1 + 1.5, .72, F1 + .3)
        # The boards under the floor that stands out.
        q = sheet(12, 1, lambda s, t: (mix(-W, W, s), F1 + .09, mix(.02, -JET, t)), lambda s, t: (s * 6, t * .3)); q.flip() if q.normals()[4][1] > 0 else None
        S.add('table', q.tint(.45))
    # West: rubble below, plaster above, and the big window over his desk.
    with wall_of(h, 'w') as w:
        D = half(h, 'w')
        u, y, a, b = 1.97, 1.86, 1.10, .94              # looking east, south is on the right
        skin('masonry', -D, D, 0, F1, tile=1.9, step=.24, rough=.03, seed=2, holes=((u - a / 2, u + a / 2, y - b / 2, y + b / 2),))
        window(w, u, y, a, b, 1.0, shutters=True, deep=.18, hours=.95)
        stone((a + .36, .10, .30), (u, y - b / 2 - .08, .02), skip='b', step=.12); beam((a + .5, .2, .22), (u, y + b / 2 + .15, .0), jag=.01, step=.16, radius=.03)
        skin('plaster', -D, D + JET, F1, h['eaves'] + .1, tile=1.7, step=.3, tint=warm, seed=4, foot=0)
        rail(-D, D + JET, F1 + .1, .22); post(-D + .1, F1, h['eaves']); post(D + JET - .1, F1, h['eaves']); post(0, F1, h['eaves']); post(-1.7, F1, h['eaves']); post(1.9, F1, h['eaves'])
        brace(-D + .2, F1 + .2, -1.8, h['eaves'] - .1); brace(D + JET - .2, F1 + .2, 2.0, h['eaves'] - .1)
    with wall_of(h, 'e') as w:
        skin('masonry', -D, D, 0, F1, tile=1.9, step=.4, rough=.03, seed=5)
        skin('plaster', -D - JET, D, F1, h['eaves'] + .1, tile=1.7, step=.4, tint=warm, seed=6, foot=0)
        rail(-D - JET, D, F1 + .1, .22, step=.6)
        for u in (-D - JET + .1, -1.7, 0, 1.7, D - .1):
            post(u, F1, h['eaves'], step=.6)
        window(w, -.85, 3.95, .8, .85, .5, near=False, hours=.4, deep=ON)
    with wall_of(h, 'n') as w:
        skin('masonry', -W, W, 0, h['eaves'], tile=1.9, step=.6, rough=.03, seed=7)
    tall = dict(up, ridge=h['ridge'])
    for side in 'we':
        gable_wall(tall, side, h['eaves'], tint=warm, holes=((0, 6.1, .6, .7, .5),), seed=8)
    roof(x0, x1, z0, z1 + JET, h['eaves'], h['ridge'], 'x', 'thatch', over=.55, gable=.42, seed=2)
    stack(0, -2.4, 5.5, 10.5, 1.15, .95, seed=1)


def leaves():
    """The door itself: the model that hangs inside, seen from outside. Each leaf hangs at x = 0, so that the game can turn it."""
    k, out = 2.36 / 2.965, []
    for side, x in (('left', -.75), ('right', .75)):
        d = big('large_castle_door', f'large_castle_door_{side}', tris=1700); w = np.ptp(d.v[:, 0]) * k
        d.v = d.v * V([k, k, k * .8]); d.v[:, 0] += (w / 2 + .012) * (1 if side == 'left' else -1)
        out.append(d.tint(V([1.05, 1.0, .95])))
    return out


def front_things():
    """What stands against the front of the house."""
    h = HOUSE['home']; z = h['z1']
    # Firewood for a month, under the floor that stands out.
    r = random.Random(4)
    for row, count in enumerate((11, 11, 10, 10, 9, 7)):
        for i in range(count):
            rad = r.uniform(.055, .082)
            lay_log(S, r.uniform(.44, .52), rad, (-3.98 + i * .148 + (row % 2) * .07 + r.uniform(-.012, .012), .085 + row * .126, z + .34 + r.uniform(-.03, .04)), (0, math.pi / 2 + r.uniform(-.05, .05), 0), r.randrange(9999), r.random() < .5)
    for x in (-4.12, -2.28):
        beam((.07, 1.15, .07), (x, .56, z + .36), along='y', jag=.005, step=.3, radius=.012)
    # A bench, pots of herbs, a barrel for rain, a besom.
    with Placed((2.75, 0, z + .42)):
        bench(1.5, .34, .45, 41, boards=2, stretcher=False, shade=.95)
    clay = lambda at, r_, h_, tint, seed: S.add('clay', lathe(smooth_profile([(.001, .012), (r_ * .72, .0), (r_ * .98, h_ * .9), (r_ * 1.10, h_ * .92), (r_ * 1.10, h_), (r_ * .95, h_), (r_ * .86, h_ * .82), (.001, h_ * .80)], 14), 18, .3, seed, .02).move(at).tint(V(tint)))
    for x, y, zz, r_, h_, kind in ((1.62, 0, .40, .17, .26, 'leaf'), (1.30, 0, .62, .12, .19, 'weed'), (3.25, .45, .40, .10, .16, 'weed'), (2.45, .45, .38, .085, .13, 'leaf'), (3.86, 0, .92, .16, .22, 'grass')):
        clay((x, y, z + zz), r_, h_, (.62, .40, .28), int(x * 10)); tuft((x, y + h_ * .8, z + zz), r_ * 2.6, r_ * 3.4, kind, 4)
    cask = big('wine_barrel_01', tris=1500); k = .92 / np.ptp(cask.v[:, 1])
    S.add('furniture', cask.move((3.92, 0, z + .44), (0, .4, 0), (k * .92, k, k * .92)).tint(.9))
    S.add('water', lathe([(.001, 0), (.25, 0)], 20, .5).move((3.92, .86, z + .44)).tint(1))
    # A gutter of split wood that feeds it.
    S.add('timber', tube([(4.36, 4.40, z + .92), (4.20, 4.0, z + .70), (4.02, 2.6, z + .52), (3.95, 1.05, z + .46)], .045, 8, .6, 18).tint(.8))
    b = take('wooden_bucket_01', tris=900); put(b, (3.40, 0, z + .62), (0, 1, 0), .95, .9)
    S.add('table', tube([(.62, .12, z + .16), (.70, 1.30, z + .07)], .014, 7, .4, 6)); S.add('thatch', lathe([(.02, 0), (.10, .02), (.075, .22), (.03, .34)], 12, .2).move((.605, .0, z + .18), (0, 0, -.07)).tint(.8))
    # His sign: a flask, on an iron arm.
    sign(0, (1.62, 2.52, z + .92), EAST_, (1.62, 2.94, z + .1), 'z')
    for u, y, k in ((-3.95, 0, 1.0), (-3.75, .2, .9)):
        pass
    ivy([(-4.12, y_, z + .10 + (.38 if y_ > 2.9 else 0)) for y_ in np.linspace(.1, 4.6, 14)], .52, 92, 3)
    ivy([(4.05, y_, z + .08) for y_ in np.linspace(.9, 2.7, 7)], .30, 30, 5)


def sign(cell, at, turn, hook, axis):
    """A painted board on chains, hung from a forged arm. cell 0: the flask, 1: horseshoe and hammer, 2: comfrey, 3: the duck, 4: the swan, 5: the shears."""
    w = .62
    for s in (-1, 1):
        q = sheet(3, 3, lambda a, b: ((a - .5) * w, (b - .5) * w, .021 * s), lambda a, b: ((cell + (a if s > 0 else 1 - a)) / 6, b))
        q.flip() if q.normals()[5][2] * s < 0 else None
        S.add('sign', q.move(at, (0, turn, 0)))
    r_ = rot(0, turn, 0)
    for size, off in (((w + .05, .05, .06), (0, w / 2, 0)), ((w + .05, .05, .06), (0, -w / 2, 0)), ((.05, w, .06), (-w / 2, 0, 0)), ((.05, w, .06), (w / 2, 0, 0))):
        p = block(size, .01, .16, .9, '', R.randrange(999), .003, along='x' if size[0] > .1 else 'y').move(off).move(at, (0, turn, 0)); S.add('table', p.tint(.62))
    top = at[1] + w / 2 + .03
    for s in (-1, 1):
        e = r_ @ V([s * .22, 0, 0]) + V([at[0], 0, at[2]])
        chain((e[0], top, e[2]), (e[0], hook[1] - .01, e[2]))
    far = r_ @ V([.42, 0, 0])
    a0, a1 = V([at[0], hook[1], at[2]]) - far, V([at[0], hook[1], at[2]]) + far
    if np.linalg.norm((a0 - V(hook))[[0, 2]]) > np.linalg.norm((a1 - V(hook))[[0, 2]]):
        a0, a1 = a1, a0
    base = V([hook[0], hook[1], hook[2]])
    S.add('iron', tube([base, (base + a1) / 2, a1], .012, 7, .2, 10).tint(.7))
    S.add('iron', tube([base + V([0, -.34, 0]), (base * .6 + a1 * .4) + V([0, -.10, 0]), base * .35 + a1 * .65], .009, 6, .2, 12).tint(.7))
    S.add('iron', tube([a1, a1 + V([0, .06, 0]) + (a1 - base) * .04, a1 + V([0, .09, 0]) - (a1 - base) * .02, a1 + V([0, .05, 0]) - (a1 - base) * .04], .008, 6, .2, 10).tint(.7))


def chain(a, b, link=.036, wire=.0036):
    a, b = V(a), V(b); n = max(2, round(np.linalg.norm(b - a) / (link * .74)))
    for i in range(n):
        m = mix(a, b, (i + .5) / n); t = (i % 2) * math.pi / 2
        ring = [(math.cos(q) * link * .32, math.sin(q) * link * .55, 0) for q in np.linspace(0, math.tau, 9)[:-1]]
        S.add('iron', tube(ring, wire, 4, .1, 10, closed=True).move(tuple(m), (0, t, 0)).tint(.6))


# ---------------------------------------------------------------- green things
CELL = {'leaf': (0, 1), 'ivy': (1, 1), 'grass': (0, 0), 'weed': (1, 0), 'bundle': (2, 1), 'lavender': (3, 1), 'daisy': (2, 0), 'broad': (3, 0)}      # column and row on the sheet, four by two


def picture_of(at, w, h, turn, lean, kind, tint=1.0, foot=True, turned=False):
    """One picture of a plant. With a negative height it hangs from `at`. turned: the picture stands on its head as well."""
    cx, cy = CELL[kind]; hangs = h < 0 and not turned
    q = sheet(1, 2, lambda s, t: ((s - .5) * w, (t if foot else t - .5) * h, .10 * w * (1 - (2 * s - 1) ** 2) * t), lambda s, t: ((cx + .01 + s * .98) / 4, (cy + .01 + (1 - t if hangs else t) * .98) / 2))
    return q.move(at, (lean, turn, 0)).tint(tint)


def card(*what, **how):
    return S.add('greens', picture_of(*what, **how))


def tuft(at, w, h, kind, n=3, shade=1.0):
    a = R.random() * 3
    for i in range(n):
        card(at, w * R.uniform(.85, 1.15), h * R.uniform(.8, 1.15), a + i * math.pi / n, R.uniform(-.14, .14), kind, shade * R.uniform(.75, 1.1))


def ivy(line, spread, n, seed):
    """A creeper: its stem, and leaves that lie against the wall."""
    q = random.Random(seed); line = [V(p) for p in line]
    S.add('bark', tube([p + V([q.uniform(-.05, .05), 0, -.02]) for p in line], lambda t: .022 * (1 - .75 * t), 6, .3, 30).tint(.8))
    for i in range(n):
        t = q.random() ** .8; f = t * (len(line) - 1); k = min(int(f), len(line) - 2)
        p = mix(line[k], line[k + 1], f - k)
        s = q.uniform(.30, .52)
        cx, cy = CELL['ivy']
        d = q.uniform(-1, 1) * spread * (1 - .4 * t)
        c = sheet(1, 1, lambda a, b: ((a - .5) * s, (b - .72) * s, .05 * math.sin(b * 2)), lambda a, b: ((cx + .01 + a * .98) / 4, (cy + .01 + b * .98) / 2))
        S.add('greens', c.move((p[0] + d, p[1] + q.uniform(-.1, .1), p[2] + q.uniform(.0, .07)), (q.uniform(-.35, .1), q.uniform(-.5, .5), q.uniform(-.7, .7))).tint(q.uniform(.6, 1.1)))


def tree(x, z, r, height, seed, cards=300, near=True):
    """A linden: a trunk that parts, and at the end of every limb a cloud of leaves of its own. Between the clouds one sees the sky."""
    q = random.Random(seed)
    crown = V([x, height * .62, z]); trunk = height * .30
    lean = V([q.uniform(-.12, .12), 0, q.uniform(-.12, .12)]) * r
    fork = V([x, trunk, z]) + lean * .5
    S.add('bark', tube([(x, -.1, z), tuple(V([x, trunk * .5, z]) + lean * .2), tuple(fork), tuple(crown + lean + V([0, r * .25, 0]))], lambda t: (.30 * r / 2.6) * (1.35 - .3 * min(1, t * 5) - .85 * t), 10 if near else 6, .7, 14).tint(.85))
    n = 15 if near else 9 if cards > 120 else 7
    clouds = []
    for i in range(n):                                   # spread evenly round the crown, more above than below
        up = 1 - 1.45 * (i + .5) / n
        a = i * 2.39996 + q.uniform(-.35, .35); flat = math.sqrt(max(0, 1 - up * up))
        far = r * q.uniform(.50, .72)
        at = crown + lean + V([math.cos(a) * flat * far, up * far * .95 + r * .06, math.sin(a) * flat * far])
        clouds.append((at, r * q.uniform(.34, .50) * (1.05 - .15 * abs(up)), q.uniform(.84, 1.14), V([q.uniform(.94, 1.08), 1, q.uniform(.86, 1.06)])))
        if i % (2 if near else 3) == 0 or near:
            S.add('bark', tube([tuple(fork), tuple(mix(fork, at, .55) + V([0, r * .05, 0])), tuple(at)], lambda t: .10 * r / 2.6 * (1 - .75 * t), 6 if near else 4, .5, 7).tint(.8))
    # And in the middle one more, wide and dark, or a small tree would be a ring with a hole in it.
    clouds.append((crown + lean + V([0, r * .08, 0]), r * .60, .74, V([1, 1, .94])))
    cx, cy = CELL['leaf']
    order = [*range(n)] * 3 + [n] * max(3, round(n * .55))   # the middle one gets twice as many leaves as each of the others
    for i in range(round(cards * (1 + .55 / 3))):
        which = order[i % len(order)]
        at, big_, light, hue = clouds[which]
        d = V([q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, 1)]); d /= np.linalg.norm(d)
        away = at - crown - lean; away /= max(np.linalg.norm(away), 1e-6)
        if which < n and d.dot(away) < -.35:             # what faces the inside of the tree is not seen
            d = -d
        far = q.uniform(.45, 1.0) ** .5
        p = at + d * V([1.12, .86, 1.12]) * big_ * far
        s = q.uniform(.75, 1.2) * r * (.29 if cards > 300 else .37 if cards > 120 else .50)
        c = sheet(1, 1, lambda a, b: ((a - .5) * s, (b - .5) * s, .12 * s * math.sin(a * math.pi)), lambda a, b: ((cx + .01 + a * .98) / 4, (cy + .01 + b * .98) / 2))
        yaw, pitch = math.atan2(d[0], d[2]) + q.uniform(-.7, .7), -math.asin(max(-1, min(1, d[1]))) * .7 + q.uniform(-.5, .5)
        high = (d[1] * .5 + .5) * .7 + ((p[1] - crown[1]) / (2 * r) + .5) * .3          # each cloud is bright above and dark below
        S.add('greens', c.move(tuple(p), (pitch, yaw, q.uniform(-3, 3))).tint((.36 + .84 * high) * (.62 + .38 * far) * light * q.uniform(.88, 1.12) * hue))


# ---------------------------------------------------------------- the smithy
def smithy():
    h = HOUSE['smithy']; x0, x1, z0, z1 = h['x0'], h['x1'], h['z0'], h['z1']
    top = h['eaves']
    # Closed at the back and to the south: rough stone. Open to the square and to the road.
    with wall_of(h, 'w') as w:
        D = half(h, 'w'); skin('masonry', -D, D, 0, top + .1, tile=1.8, step=.45, rough=.05, seed=1)
    with wall_of(h, 's') as w:
        W = half(h, 's'); skin('masonry', -W, W, 0, top + .1, tile=1.8, step=.3, rough=.05, seed=2)
    inner = dict(h, x0=x0 + .38, z1=z1 - .32)
    for side, x, z, wide, seed in (('e', x0 + .38, (z0 + z1) / 2, 3.6, 3), ('n', (x0 + x1) / 2, z1 - .32, 3.6, 4)):
        with Wall(x, z, side):
            q = skin('masonry', -wide, wide, 0, top + .5, tile=1.8, step=.28, rough=.05, seed=seed, tint=(1.12, 1.06, .98))
            q.tint(1 - .35 * ramp(q.v[:, 1], 1.9, 3.4))   # smoke
    with Wall((x0 - 7.1) / 2, z0, 'n') as w:              # the stone part of the north side, where the bench stands
        W2 = (-7.1 - x0) / 2; skin('masonry', -W2, W2, 0, top, tile=1.8, step=.24, rough=.045, seed=5)
        for y in rows(0, top, .3, .42):
            stone((.36, y[1] - y[0] - .012, .30), (-W2 + .14, (y[0] + y[1]) / 2, -.08), skip='b', step=.2)
    with Wall((x0 - 7.1) / 2, z0 + .32, 's') as w:
        skin('masonry', -W2, W2, 0, top + .4, tile=1.8, step=.4, rough=.04, seed=6, tint=(.75, .72, .68))
    # Posts, and the beams they carry.
    for x, z in SM['posts']:
        beam((.24, top - .1, .24), (x, (top - .1) / 2, z), along='y', jag=.018, step=.22, radius=.04, shade=.95)
        stone((.44, .20, .44), (x, .06, z), skip='d', step=.14)
        for dx, dz in ((0, 1), (0, -1)) if x == -3.65 else ((1, 0), (-1, 0)):
            if (x == -3.65 and (z0 + .4 < z + dz * .7 < z1)) or (x != -3.65 and dx > 0):
                a, b = V([x, top - .95, z]), V([x + dx * .72, top - .20, z + dz * .72]); m = (a + b) / 2; n = np.linalg.norm(b - a)
                beam((.11, n, .12), tuple(m), (dz * .78, 0, -dx * .78), along='y', jag=.01, step=.2, radius=.02)
    beam((.26, .28, z1 - z0 + .3), (-3.65, top - .10, (z0 + z1) / 2), along='z', jag=.018, step=.26, radius=.04)
    beam((3.7, .28, .26), (-5.35, top - .10, 9.2), jag=.018, step=.26, radius=.04)
    for z in (11.35, 13.6, 15.7):
        beam((x1 - x0, .24, .22), ((x0 + x1) / 2, top - .02, z), jag=.016, step=.34, radius=.034, shade=.8)
    z = z0 + .3
    while z < z1:                                         # rafters, black with smoke
        for a in (-1, 1):
            n = math.hypot(3.6, h['ridge'] - top)
            beam((n, .13, .10), (-7.0 + a * 1.8, (top + h['ridge']) / 2 - .12, z), (0, 0, -a * math.atan2(h['ridge'] - top, 3.6)), jag=.01, step=.5, radius=.02, shade=.45)
        z += .92
    # The gable over the road: boards, and the window of the room where he sleeps.
    slim = dict(h)
    with wall_of(h, 'n') as w:
        W = half(h, 'n'); high = lambda u: top + (h['ridge'] - .02 - top) * max(0, 1 - abs(u) / W)
        u = -W
        while u < W:
            b = R.uniform(.17, .27); y1 = high(u + b / 2)
            if y1 - top > .12 and not (abs(u + b / 2 + .0) < .42):
                p = block((b - .01, y1 - top + .16, .03), .005, .5, 1.05, 'b', R.randrange(9999), .004, along='y'); S.add('table', p.move((u + b / 2, (top + y1) / 2 - .06, .02 + R.uniform(-.006, .006)), (0, R.uniform(-.02, .02), 0)).tint(R.uniform(.62, .95) * V([1, .98, .94])))
            elif abs(u + b / 2) < .42:
                for a, b_ in ((top - .1, 3.72), (4.62, y1)):
                    p = block((b - .01, b_ - a, .03), .005, .5, 1.05, 'b', R.randrange(9999), .004, along='y'); S.add('table', p.move((u + b / 2, (a + b_) / 2, .02)).tint(R.uniform(.62, .9)))
            u += b
        window(w, 0, 4.17, .66, .72, .95, hours=.78)
        rail(-W, W, top + .02, .22, .16, .07); brace(-W * 1.02, top, 0, h['ridge'], .2, .14, .08); brace(W * 1.02, top, 0, h['ridge'], .2, .14, .08)
    with wall_of(h, 's') as w:
        skin('table', -W, W, top, h['ridge'], tile=1.0, step=.5, top=high, tint=(.7, .66, .6), foot=0)
    for z, side in ((z1 - .06, 'n'), (z0 + .08, 's')):    # and the same boards from inside, black with smoke
        with Wall((x0 + x1) / 2, z, side):
            skin('table', -W, W, top - .15, h['ridge'], tile=1.0, step=.5, top=high, tint=(.34, .31, .28), foot=0)
    roof(x0, x1, z0, z1, top, h['ridge'], 'z', 'shingle', over=.75, gable=.5, seed=5)
    c = P['CHIMNEYS'][1]
    stack(c['x'], c['z'], 3.6, 7.2, 1.0, 1.0, seed=3)
    # The box of planks round his stair, with a door to the shop.
    sx, sz = SM['stair']['x'], SM['stair']['z']
    for z_, y0_, y1_ in [(9.43, 0, 2.7), (10.17, 0, 2.7)]:
        beam((.12, 2.7, .12), (sx, 1.35, z_), along='y', jag=.008, step=.3, radius=.016)
    beam((.14, .14, 1.1), (sx, 2.12, sz), along='z', jag=.008, step=.3, radius=.016)
    for i in range(5):
        p = block((.03, .56, .20), .005, .4, 1.0, '', 60 + i, .003, along='y').move((sx, 2.46, 9.37 + .1 + i * .19)); S.add('table', p.tint(R.uniform(.5, .75)))
    for i in range(5):
        p = block((.20, 2.74, .03), .005, .5, 1.0, '', 70 + i, .003, along='y').move((sx - .12 - i * .2, 1.37, 10.2)); S.add('table', p.tint(R.uniform(.5, .8)))
    S.add('dark', block((.02, 2.2, .74), .003, 1, 1, '', 1).move((sx - .30, 1.05, sz)).tint(.02))
    forge(); anvil(); trough(); tools(); goods(); grindstone()
    with Placed((SM['seat']['x'], 0, SM['seat']['z'])):
        bench(1.7, .36, SM['seat']['top'], 77, boards=2, stretcher=False, shade=1.0)
    # A wheel that waits for its tyre, iron bars, a barrel.
    wheel((-7.6, .60, 9.00 - .17), .60, (-.17, 0, 0))
    for i in range(6):
        S.add('iron', block((.022, 2.2 + i * .06, .022), .003, .5, .3, '', i, .002).move((-3.95 - i * .05, 1.08, 15.98 - .06 * (i % 2)), (-.10, 0, .05 + i * .012)).tint(.55 + .1 * (i % 3)))
    cask = big('wine_barrel_01', tris=1500); k = .86 / np.ptp(cask.v[:, 1])
    S.add('furniture', cask.copy().move((-3.15, 0, 16.45), (0, 1.1, 0), (k, k, k)).tint(.85))
    S.add('furniture', cask.move((-2.65, 0, 15.95), (0, 2.6, 0), (k * .8, k * .8, k * .8)).tint(.75))
    lamp(P['LANTERNS'][4], (-6.9, 2.9, 15.0)); sign(1, (-3.10, 2.30, 13.55), EAST_ + math.pi / 2, (-3.62, 2.78, 13.55), 'x')
    lamp(P['LANTERNS'][1], (-3.62, 2.62, 9.12)); coal_heap((-9.55, 0, 15.2)); lay_shovel()
    ivy([(-10.45, y_, 16.35) for y_ in np.linspace(.1, 3.2, 8)], .4, 40, 9)


def lay_shovel():
    S.add('table', tube([(-9.0, .1, 14.95 + .5), (-8.75, 1.25, 15.82)], .016, 7, .4, 6)); S.add('iron', block((.22, .30, .012), .003, .08, .3, '', 5, .004).move((-9.04, .12, 15.40), (.35, .2, 0)).tint(.5))


def lamp(at, hook):
    p = small('wooden_lantern_01', 'wooden_lantern_01', tris=1500)
    put(p, (at[0], at[1] - .17, at[2]), (0, .3, 0), .86, V([.86, .78, .70]), 'props2')
    S.add('iron', tube([hook, ((hook[0] + at[0]) / 2, hook[1] + .05, (hook[2] + at[2]) / 2), (at[0], hook[1] + .02, at[2]), (at[0], at[1] + .28, at[2])], .009, 6, .2, 14).tint(.6))


def coal_heap(at, r=.72, h=.52):
    q = random.Random(6)
    f = lambda s, t: (at[0] + math.cos(s * math.tau) * r * t, at[1] + h * (1 - t ** 1.4) + .05 * mnoise.noise(Vector((math.cos(s * math.tau) * t * 4, math.sin(s * math.tau) * t * 4, 2))) * (1 - t ** 4), at[2] + math.sin(s * math.tau) * r * t)
    p = sheet(26, 9, f, lambda s, t: (.5 + math.cos(s * math.tau) * t * .5, .5 + math.sin(s * math.tau) * t * .5), closed_u=True)
    p.flip() if p.normals()[40][1] < 0 else None
    S.add('ash', p.tint(.16))
    for i in range(70):
        a, t = q.uniform(0, 6.28), math.sqrt(q.random()) * 1.06
        y = h * max(0, 1 - t ** 1.4)
        pebble(q.uniform(.05, .10), (at[0] + math.cos(a) * r * t, at[1] + y + .015, at[2] + math.sin(a) * r * t), i, 'ash', (.13, .13, .14))


def forge():
    F = SM['forge']; x, z, w, d, top = F['x'], F['z'], F['w'], F['d'], F['top']
    # The hearth: a block of stone as high as a table, open in front, black above.
    for (cx, cz, wide, side) in ((x + w, z, d, 'e'), (x, z - d, w, 'n'), (x, z + d, w, 's')):
        with Wall(cx, cz, side):
            for y0_, y1_ in rows(0, top - .11, .2, .28):
                u = -wide
                while u < wide - .02:
                    k = min(R.uniform(.24, .5), wide - u); k = wide - u if wide - (u + k) < .16 else k
                    s_ = stone((k - .012, y1_ - y0_ - .012, .28), (u + k / 2, (y0_ + y1_) / 2, -.12 + R.uniform(-.015, .015)), (0, R.uniform(-.03, .03), 0), cull=.15, step=.15)
                    s_.tint((.5 + .5 * ramp(s_.v[:, 1], 0, .3)) * .85); u += k
            skin('masonry', -wide, wide, 0, top - .1, step=.5, d=-.03, tint=(.45, .42, .4))
    # The rim, and the pit for the fire.
    for a, b, c, e in ((x + w - .14, z, .30, 2 * d + .08), (x - .1, z - d + .15, 2 * w - .3, .32), (x - .1, z + d - .15, 2 * w - .3, .32)):
        n = max(1, round(max(c, e) / .55))
        for i in range(n):
            f = (i + .5) / n - .5
            p = stone((c / (n if c > e else 1) - .01, .13, e / (n if e >= c else 1) - .01), (a + (f * c if c > e else 0), top - .05, b + (f * e if e >= c else 0)), skip='d', step=.12, radius=.03); p.tint(.62)
    pit = sheet(14, 14, lambda s, t: (x - w + .2 + s * (2 * w - .5), top - .07 + .05 * mnoise.fractal(Vector((s * 5, t * 5, 0)), 1, 2, 3) + .05 * math.exp(-((s - .62) ** 2 + (t - .5) ** 2) * 9), z - d + .28 + t * (2 * d - .56)), lambda s, t: (s * 1.6, t * 2))
    pit.flip() if pit.normals()[40][1] < 0 else None
    S.add('ash', pit.tint(.30))
    # Coals. How hot each one is lies in the red of its colour: the middle is nearly white.
    c = SM['coals']; q = random.Random(3)
    for i in range(170):
        a, t = q.uniform(0, 6.283), math.sqrt(q.random())
        far = t * .43
        heat = max(.02, 1 - t ** 1.6) * q.uniform(.6, 1.0)
        pebble(q.uniform(.055, .10), (c['x'] + math.cos(a) * far * .95, c['y'] - .035 + .075 * (1 - t * t) + q.uniform(-.01, .02), c['z'] + math.sin(a) * far * 1.15), 200 + i, 'coal', (heat, q.random(), .5))
    # A hood of lime over a frame of oak, that draws the smoke into the chimney.
    def hood(s, t):
        a = s * 4 % 4; i = int(a); f = a - i
        low = [(x + w + .02, z + d + .06), (x + w + .02, z - d - .06), (x - w - .55, z - d - .06), (x - w - .55, z + d + .06)]
        up = [(-8.78, 12.92), (-8.78, 11.88), (-9.82, 11.88), (-9.82, 12.92)]
        k = t ** .75
        lo, hi = mix(V(low[i]), V(low[(i + 1) % 4]), f), mix(V(up[i]), V(up[(i + 1) % 4]), f)
        b = mix(lo, hi, k)
        return (b[0], mix(1.86, 3.9, t) + .0, b[1])
    q_ = sheet(32, 12, hood, lambda s, t: (s * 5, t * 1.5), closed_u=True)
    q_.flip() if q_.normals()[34][0] < 0 else None
    b_ = q_.copy().flip(); b_.v -= q_.normals() * .06
    S.add('plaster', q_.tint(V([.80, .74, .66])).tint(1 - .72 * ramp(q_.v[:, 1] + noise3(q_.v, 2, 3, 1) * .5, 2.7, 1.9))); S.add('plaster', b_.tint(.10))
    y = 1.84
    for a, b, size in (((x + w, y, z), 'z', (.17, .20, 2 * d + .3)), ((x - .2, y, z - d - .03), 'x', (2 * w + .6, .20, .15)), ((x - .2, y, z + d + .03), 'x', (2 * w + .6, .20, .15))):
        beam(size, a, along=b, jag=.012, step=.2, radius=.024, shade=.45)
    for s in (-1, 1):
        beam((.15, 1.12, .15), (x + w - .06, top + .52, z + s * (d - .03)), along='y', jag=.01, step=.2, radius=.02, shade=.5)
    # The bellows: two boards and an ox hide, blowing into the side of the hearth. The upper half is a part that moves.
    B = SM['bellows']
    for s in (-1, 1):
        beam((.11, .74, .11), (B['x'] + s * .40, .37, B['z'] + .1), along='y', jag=.008, step=.24, radius=.014); beam((.10, 2.3, .10), (B['x'] + s * .44, 1.15, B['z'] + .62), along='y', jag=.008, step=.3, radius=.014)
    beam((1.0, .11, .11), (B['x'], .72, B['z'] + .1), jag=.008, step=.2, radius=.014); beam((1.06, .11, .11), (B['x'], 2.24, B['z'] + .62), jag=.008, step=.2, radius=.014)
    S.add('iron', tube([(B['x'], .86, 13.62), (B['x'], .84, 13.3), (B['x'], .82, 12.98)], lambda t: .055 - .02 * t, 10, .2, 8).tint(.5))
    lower = bellows_board(.0); S.add('table', lower.move((B['x'], .80, B['z'] + .1)).tint(.7))


def bellows_board(up):
    """Shaped like a pear, the thin end toward the fire."""
    n = 28
    def out(a):
        t = (1 - math.cos(a)) / 2                         # 0 at the nozzle, 1 at the broad end
        return .05 + .37 * math.sin(min(1, t * 1.06) * math.pi * .56) ** 1.1
    pts = [(math.sin(a) * out(a), -.76 + 1.32 * (1 - math.cos(a)) / 2) for a in np.linspace(0, math.tau, n + 1)[:-1]]
    p = sheet(n, 6, lambda s, t: ((lambda q, k, y: (q[0] * k, y, (q[1] + .1) * k - .1))(pts[round(s * n) % n], [0.001, 1, 1.0, 1.0, 1.0, 1, .001][round(t * 6)], [.04, .04, .035, .0, -.0, -.0, .0][round(t * 6)] + up)), lambda s, t: (s * 2.2, t * .5), closed_u=True)
    p.flip() if p.normals()[2][1] < 0 else None
    return p


def moving_bellows():
    """The top board and the leather, from the lower board up. Its height is 1 when full: the game presses it flat."""
    n, folds = 28, 5
    edge = [bellows_board(0).v[n * 3 + i] for i in range(n)]
    def hide(s, t):
        e = edge[round(s * n) % n]; k = round(t * folds * 2)
        near = np.clip((e[2] + .76) / 1.3, 0, 1)
        inn = 1 - (.12 if k % 2 else .0)
        return ((e[0]) * inn, .04 + t * (.05 + .52 * near), (e[2] + .1) * inn - .1)
    p = sheet(n, folds * 2, hide, lambda s, t: (s * 3, t * 1.1), closed_u=True)
    p.flip() if p.normals()[n * 2 + 6].dot(V([p.v[n * 2 + 6][0], 0, 0])) < 0 else None
    p.tint(V([.55, .40, .30])).tint(np.where((np.arange(len(p.v)) // n) % 2, .55, 1.0))
    board = bellows_board(0)
    near = np.clip((board.v[:, 2] + .76) / 1.3, 0, 1); board.v[:, 1] += .09 + .52 * near
    return {'leather': [p], 'table': [board.tint(.8)], 'iron': [tube([(0, .62, .45), (0, .72, .47), (0, .80, .46)], .012, 6, .2, 6)]}


def anvil():
    A = SM['anvil']; x, z, top = A['x'], A['z'], A['top']
    h = .50
    stump = lathe([(.31, 0), (.30, .05), (.275, .25), (.27, h - .02), (.262, h)], 26, .45, 4, .10); S.add('bark', stump.move((x, 0, z)).tint(.8))
    S.add('sawn', sheet(26, 3, lambda s, t: (x + math.cos(-s * math.tau) * .264 * t, h, z + math.sin(-s * math.tau) * .264 * t), lambda s, t: (.5 + math.cos(s * math.tau) * t * .48, .5 + math.sin(s * math.tau) * t * .48), closed_u=True).tint(.7))
    for y in (.12, .40):
        S.add('iron', lathe([(.287, y - .022), (.293, y - .02), (.293, y + .02), (.285, y + .022)], 26, .3, 4, .08).move((x, 0, z)).tint(.6))
    iron = lambda p, k=1.0: S.add('iron', p.tint(k))
    # Foot, waist, body, face and horn. It lies across, so that he strikes with the square before him.
    iron(block((.21, .07, .36), .014, .07, .3, 'd', 2, .003).move((x, h + .035, z)), .7)
    iron(block((.13, .12, .22), .02, .05, .3, 'du', 3, .003).move((x, h + .12, z)), .65)
    iron(block((.135, .115, .40), .016, .06, .3, 'd', 4, .002).move((x, top - .075, z - .03)), .8)
    iron(block((.13, .02, .39), .006, .06, .3, 'd', 5, .001).move((x, top - .010, z - .03)), 1.9)        # the face is polished by use
    iron(lathe([(.064, 0), (.060, .06), (.045, .14), (.024, .20), (.006, .235)], 16, .3).move((0, 0, 0), (math.pi / 2, 0, 0)).move((x, top - .066, z + .165)), 1.2)
    S.add('dark', block((.022, .004, .022), .001, 1, 1, '', 1).move((x, top + .001, z - .18)).tint(.05))


def tongs(at, turn, size=1.0, seed=0, tilt=0.0):
    a = [(-.012, .0, 0), (-.022, -.25, 0), (-.012, -.50, .0), (.010, -.56, 0), (.022, -.62, 0), (.006, -.68, 0)]
    for s in (-1, 1):
        S.add('iron', tube([(p[0] * s * size, p[1] * size, .008 * s) for p in a], .0072 * size, 5, .2, 12).move(at, (0, turn, tilt)).tint(.6))


def hammer_head(at, turn, long_, w, grip, shade=.7, lean=0.0):
    r_ = rot(0, turn, lean)
    head = join([block((long_, w, w), w * .2, .04, .3, '', 3, .001), block((long_ * .3, w * 1.12, w * 1.12), w * .2, .05, .3, '', 4, .001).move((long_ * .36, 0, 0))])
    head.v = head.v @ r_.T + V(at); S.add('iron', head.tint(shade * 1.2))
    p = tube([(0, w * .6, 0), (0, -grip * .5, 0), (0, -grip, 0)], lambda t: .013 + .003 * t, 8, .3, 6); p.v = p.v @ r_.T + V(at); S.add('table', p.tint(1.1))


def tools():
    T = SM['tools']; x, z = T['x'], T['z']
    with Placed((x, 0, z)):
        bench(2 * T['w'], 2 * T['d'], T['top'], 52, boards=3, shelf_y=.3, shade=.72)
    y = T['top']
    S.add('iron', block((.16, .10, .10), .01, .05, .3, 'd', 7, .002).move((x - .95, y + .05, z - .06)).tint(.55)); S.add('iron', block((.05, .16, .16), .01, .05, .3, 'd', 8, .002).move((x - .84, y + .10, z - .06)).tint(.6))
    crate = small('wooden_crate_01', tris=700); put(crate, (x + .1, .30, z + .02), (0, .12, 0), .62, .7, 'props2'); put(crate, (x + .85, .30, z), (0, -.2, 0), .55, .62, 'props2')
    horseshoe((x - .3, y + .012, z - .12), (math.pi / 2, 0, .4)); horseshoe((x - .22, y + .026, z - .06), (math.pi / 2 - .1, 0, 1.4)); horseshoe((x + .02, y + .012, z - .16), (math.pi / 2, 0, 2.2))
    for i in range(4):
        S.add('iron', block((.40 - i * .04, .018, .018), .003, .2, .3, '', i, .001).move((x + .55 + i * .03, y + .010, z - .16 + i * .07), (0, .2 - i * .12, 0)).tint(.6))
    hammer_head((x + 1.0, y + .035, z - .05), .5, .13, .046, .34, lean=math.pi / 2)
    # On the wall behind it, everything has its nail.
    wz = HOUSE['smithy']['z1'] - .32 - .06
    beam((2.9, .11, .05), (x, 1.92, wz), jag=.005, step=.3, radius=.01, shade=.6); beam((2.9, .11, .05), (x, 1.42, wz), jag=.005, step=.3, radius=.01, shade=.55)
    for i, u in enumerate(np.linspace(-1.3, .1, 7)):
        tongs((x + u, 1.96, wz - .05), 0, R.uniform(.85, 1.1), i, R.uniform(-.05, .05))
    for i, (u, l, w, g) in enumerate(((.38, .15, .055, .36), (.62, .19, .07, .42), (.86, .12, .042, .32), (1.08, .22, .08, .62), (1.30, .10, .035, .28))):
        hammer_head((x + u, 1.96 + w / 2, wz - .07), .08, l, w, g)
    for i in range(5):
        S.add('iron', tube([(x - 1.2 + i * .17, 1.44, wz - .05), (x - 1.2 + i * .17, 1.12 + .03 * (i % 3), wz - .05)], .008, 5, .2, 3).tint(.65))


def horseshoe(at, turn, k=1.0, shade=.8):
    pts = [(math.cos(a) * .058 * k, math.sin(a) * .066 * k, 0) for a in np.linspace(-.62, math.pi + .62, 17)]
    p = tube(pts, .0115 * k, 6, .2, 22)
    p.v[:, 2] *= .45
    S.add('iron', p.move(at, turn).tint(shade))


def goods():
    G = SM['goods']; x, z, top = G['x'], G['z'], G['top']
    with Placed((x, 0, z), math.pi / 2):
        bench(2 * G['d'], 2 * G['w'], top, 63, boards=3, shade=.95)
    cloth = sheet(20, 14, lambda s, t: (x + (s - .5) * .80, top + .008 - (.16 * max(0, abs(s - .5) * .80 - .355) / .045 if abs(s - .5) > .443 else 0) + .004 * mnoise.noise(Vector((s * 9, t * 9, 0))), z - .55 + (t - .5) * .80), lambda s, t: (s * 2, t * 2))
    cloth.flip() if cloth.normals()[40][1] < 0 else None
    S.add('linen', cloth.tint(V([.50, .30, .22])))
    y = top + .018
    for i, (a, b, c) in enumerate(((-.2, -.80, .3), (-.05, -.78, 1.0), (.12, -.82, -.4), (-.16, -.60, 2.0), (.02, -.58, .2), (.2, -.62, 1.2))):
        horseshoe((x + a, y, z + b), (math.pi / 2, 0, c), 1.0, .95)
    # Hinges, a row of hooks, candlesticks, pots, a grid for the fire, a box of nails.
    for i in range(3):
        S.add('iron', block((.26, .008, .045), .003, .06, .3, 'd', i, .001).move((x - .02, top + .012, z - .05 + i * .085), (0, .06 * i, 0)).tint(.8)); S.add('iron', tube([(x - .15, top + .014, z - .075 + i * .085), (x - .15, top + .014, z - .025 + i * .085)], .010, 6, .2, 3).tint(.8))
    for a, b, h_ in ((.14, .35, .24), (.02, .42, .30), (.20, .50, .20)):
        S.add('iron', lathe(smooth_profile([(.001, .0), (.055, .0), (.05, .012), (.012, .03), (.010, h_ - .05), (.026, h_ - .03), (.028, h_), (.012, h_), (.011, h_ - .02), (.001, h_ - .02)], 20), 14, .3).move((x + a, top, z + b)).tint(.75))
    pot = lambda at, r_, h_: S.add('iron', lathe(smooth_profile([(.001, .01), (r_ * .7, .0), (r_ * 1.05, h_ * .4), (r_ * .9, h_ * .85), (r_ * 1.02, h_), (r_ * .94, h_), (r_ * .82, h_ * .84), (r_ * .92, h_ * .4), (.001, h_ * .08)], 26), 20, .3).move(at).tint(.62))
    pot((x - .14, top, z + .62), .13, .18); pot((x + .12, top, z + .80), .10, .13)
    box_ = small('wooden_crate_01', tris=700); put(box_, (x + .02, .0, z - .55), (0, 1.7, 0), .8, .8, 'props2'); put(take('wicker_basket_02', 'wicker_basket_02_base', tris=1500), (x + .02, 0, z + .35), (0, .4, 0), 1.7, V([.8, .74, .66]))
    for i in range(46):
        q = random.Random(i); S.add('iron', tube([(x - .20 + q.uniform(-.09, .09), top + .015 + q.uniform(0, .025), z + .20 + q.uniform(-.09, .09)), (x - .20 + q.uniform(-.1, .1), top + .015 + q.uniform(0, .025), z + .20 + q.uniform(-.1, .1))], .0032, 3, .2, 1, cap=False).tint(.7))
    # Under the beam: horseshoes on a cord, a chain, a pan, a kettle.
    yb = HOUSE['smithy']['eaves'] - .26
    for i, zz in enumerate((13.95, 14.18, 14.36, 14.60, 14.92, 15.18, 15.44, 15.70)):
        if i % 4 == 3:
            pan = take('brass_pan_01', tris=900); put(pan, (-3.52, yb - .62, zz), (math.pi / 2, 0, 0), .9, V([.55, .5, .5]))
            continue
        d_ = .16 + .10 * (i % 3)
        S.add('iron', tube([(-3.52, yb, zz), (-3.52, yb - d_, zz)], .003, 4, .2, 2).tint(.5))
        if i % 3 == 1:
            chain((-3.52, yb - .05, zz), (-3.52, yb - .75, zz), .06, .006)
        else:
            horseshoe((-3.52, yb - d_ - .05, zz), (0, math.pi / 2, 0), 1.05, .85)


def trough():
    T = SM['trough']; x, z, w, d, h = T['x'], T['z'], T['w'], T['d'], T['top']
    for a, b, size in ((0, d, (2 * w, h - .12, .07)), (0, -d, (2 * w, h - .12, .07)), (w, 0, (.07, h - .12, 2 * d)), (-w, 0, (.07, h - .12, 2 * d))):
        p = block(size, .014, .14, 1.0, '', int(a * 9 + b * 70) + 50, .005, along='x' if size[0] > size[2] else 'z').move((x + a, .12 + (h - .12) / 2, z + b)); S.add('table', p.tint(.52))
    for s in (-1, 1):
        beam((.12, .14, 2 * d + .2), (x + s * w * .6, .07, z), along='z', jag=.006, step=.2, radius=.014, shade=.6)
        S.add('iron', block((.045, h - .10, .006), .002, .2, .3, '', 1, .001).move((x + s * w * .62, .12 + (h - .12) / 2, z - d - .038)).tint(.5)); S.add('iron', block((.045, h - .10, .006), .002, .2, .3, '', 1, .001).move((x + s * w * .62, .12 + (h - .12) / 2, z + d + .038)).tint(.5))
    S.add('water', sheet(8, 4, lambda s, t: (x + (s - .5) * 2 * w, h - .10, z + (.5 - t) * 2 * d), lambda s, t: (s, t)).tint(.8))
    tongs((x + .42, h + .30, z + .16), .4, 1.0, 1, .35)


def grindstone():
    G = SM['grindstone']; x, z = G['x'], G['z']
    q = lathe([(.001, -.05), (.33, -.05), (.345, -.04), (.345, .04), (.33, .05), (.001, .05)], 34, .6, 2, .02).move((0, 0, 0), (math.pi / 2, 0, 0)).move((x, .72, z)); S.add('stone', q.tint(V([.95, .88, .78])))
    for s in (-1, 1):
        for e in (-1, 1):
            beam((.07, .80, .07), (x + e * .24, .36, z + s * .16), (0, 0, e * .34), along='y', jag=.005, step=.24, radius=.01)
        beam((.80, .07, .07), (x, .56, z + s * .16), jag=.005, step=.24, radius=.01)
    S.add('iron', tube([(x, .72, z - .24), (x, .72, z + .26), (x + .02, .72, z + .30), (x + .17, .66, z + .31), (x + .18, .66, z + .43)], .011, 7, .2, 16).tint(.7))
    S.add('table', block((.66, .20, .18), .02, .1, .9, 'u', 3, .004).move((x, .36, z)).tint(.6))


def wheel(at, r_, turn, broken=False, tyre=True):
    """A cart wheel: hub, spokes, rim, and the iron round it."""
    parts = []
    hub = lathe([(.03, -.13), (.06, -.13), (.075, -.05), (.085, 0), (.075, .05), (.06, .13), (.03, .13)], 14, .3).move((0, 0, 0), (math.pi / 2, 0, 0)); parts.append(('timber', hub.tint(.8)))
    n = 10
    for i in range(n):
        if broken and i in (2, 3):
            continue
        a = i * math.tau / n
        p = block((.045, r_ - .10, .034), .010, .2, .8, '', i, .003, along='y'); p.uv = p.uv[:, ::-1].copy(); parts.append(('timber', p.move((0, (r_ + .02) / 2, 0)).move((0, 0, 0), (0, 0, a)).tint(1.0)))
    arc_ = np.linspace(0, math.tau, 41)[:-1]
    if broken:
        arc_ = np.linspace(math.radians(110), math.radians(405), 32)
    ring = tube([(math.cos(a) * (r_ - .035), math.sin(a) * (r_ - .035), 0) for a in arc_], .036, 7, .5, len(arc_), closed=not broken)
    parts.append(('timber', ring.tint(.9)))
    if tyre:
        t_ = tube([(math.cos(a) * r_, math.sin(a) * r_, 0) for a in arc_], .014, 6, .3, len(arc_), closed=not broken); t_.v[:, 2] *= 2.1; parts.append(('iron', t_.tint(.6)))
    for m, p in parts:
        S.add(m, p.move(at, turn))


# ---------------------------------------------------------------- the well
def well():
    x, z, r_ = WELL['x'], WELL['z'], WELL['r']
    q = random.Random(5)
    for row, (y0_, y1_) in enumerate(((0, .27), (.27, .52), (.52, .74))):
        n = 13
        for i in range(n):
            a = (i + (row % 2) * .5) / n * math.tau; w = math.tau * (r_ - .13) / n * 1.13
            s_ = stone((w - .02, y1_ - y0_ - .012, .28), (x + math.sin(a) * (r_ - .14), (y0_ + y1_) / 2, z + math.cos(a) * (r_ - .14)), (0, a + q.uniform(-.03, .03), 0), skip='', step=.13, radius=.035)
            s_.tint((.55 + .45 * ramp(s_.v[:, 1], 0, .4)))
    n = 11
    for i in range(n):                                    # the rim: broad slabs, worn smooth by ropes and elbows
        a = i / n * math.tau; w = math.tau * (r_ - .10) / n * 1.09
        stone((w - .012, .11, .40), (x + math.sin(a) * (r_ - .15), .795, z + math.cos(a) * (r_ - .15)), (0, a, 0), skip='', step=.09, radius=.035, jag=.007).tint(1.08)
    S.add('masonry', lathe([(r_ - .29, -2.2), (r_ - .29, .78)], 26, 1.6).flip().move((x, 0, z)).tint(.40))
    S.add('water', lathe([(.001, 0), (r_ - .28, 0)], 26, 1).move((x, -1.35, z)).tint(.25))
    # Flags round it, sunk into the cobbles.
    for ring, (rad, n, w) in enumerate(((r_ + .30, 13, .52), (r_ + .80, 17, .50))):
        for i in range(n):
            a = (i + ring * .5) / n * math.tau
            if ring and q.random() < .22:
                continue
            s_ = stone((math.tau * rad / n - .03, .14, w - .03), (x + math.sin(a) * rad, -.050 + q.uniform(-.006, .008), z + math.cos(a) * rad), (q.uniform(-.012, .012), a, q.uniform(-.012, .012)), skip='d', step=.15, radius=.03, jag=.008); s_.tint(.84)
    # Two posts, a winch, and a little roof.
    for s in (-1, 1):
        beam((.17, 2.45, .17), (x + s * (r_ + .02), 1.18, z), along='y', jag=.012, step=.2, radius=.028)
        for e in (-1, 1):
            beam((.08, .74, .08), (x + s * (r_ + .02), 2.18, z + e * .24), (e * .72, 0, 0), along='y', jag=.006, step=.2, radius=.014)
    beam((2 * r_ + .5, .15, .15), (x, 2.42, z), jag=.01, step=.2, radius=.022)
    h = dict(x0=x - r_ - .2, x1=x + r_ + .2, z0=z - .72, z1=z + .72)
    roof(h['x0'], h['x1'], h['z0'], h['z1'], 2.44, 3.22, 'x', 'shingle', over=.22, gable=.16, seed=8)
    for sx, side in ((h['x0'], 'w'), (h['x1'], 'e')):
        with Wall(sx, z, side):
            skin('table', -.72, .72, 2.42, 3.2, tile=1.0, step=.3, top=lambda u: 2.42 + .76 * max(0, 1 - abs(u) / .72), tint=(.8, .76, .7), foot=0)
    p = lathe([(.03, -.92), (.085, -.90), (.09, 0), (.085, .90), (.03, .92)], 14, .5).move((0, 0, 0), (0, 0, math.pi / 2)); S.add('timber', p.move((x, 1.52, z)).tint(.9))
    S.add('iron', tube([(x + r_ - .1, 1.52, z), (x + r_ + .20, 1.52, z), (x + r_ + .22, 1.50, z + .02), (x + r_ + .23, 1.25, z + .16), (x + r_ + .25, 1.23, z + .17), (x + r_ + .43, 1.23, z + .17)], .013, 7, .2, 22).tint(.6))
    for i in range(9):
        S.add('sackcloth', tube([(x - .22 + i * .048 + .02 * math.cos(a), 1.52 + math.sin(a) * .103, z + math.cos(a) * .103) for a in np.linspace(0, math.tau, 13)], .0125, 5, .06, 14, cap=False).tint(V([.86, .76, .6])))
    rope([(x + .22, 1.45, z + .10), (x + .20, 1.2, z + .11), (x + .20, .99, z + .12)], .012, turns=14, steps=12)
    b = take('wooden_bucket_01', tris=1200)
    put(b, (x + .20, .66, z + .12), (0, .5, 0), .95, .85); put(b, (x - .62, .85, z + .60), (0, 2.2, 0), .95, .95)
    put(take('wooden_bucket_01', tris=700), (x + 1.55, -.0, z + .75), (0, .9, 0), 1.0, .8)
    lamp(P['LANTERNS'][2], (x, 2.40, z - .10))
    for a in (.4, 1.9, 2.7, 3.6, 5.2):
        tuft((x + math.sin(a) * (r_ + .06), 0, z + math.cos(a) * (r_ + .06)), .34, .26, 'grass' if a != 2.7 else 'weed', 2, .8)


# ---------------------------------------------------------------- the ground
WET = [(-1.9, 6.3, 1.1, .5), (1.7, 9.4, .9, .6), (-3.0, 11.2, .55, .85), (3.0, 14.6, .8, .55), (-6.6, 7.3, 1.4, .42), (-1.0, 14.4, .8, .5), (5.9, 10.4, .55, .5), (.8, 5.6, .5, .35), (-2.4, 8.6, .8, .5), (6.0, 6.2, .9, .5), (5.8, 14.9, .5, .45), (9.7, 9.0, 1.0, .5), (10.9, 12.6, .8, .5), (9.4, 14.6, .6, .55), (4.4, 18.0, .9, .5), (9.9, 17.6, .5, .4), (8.9, 21.0, .5, .35), (12.4, 11.9, .7, .5), (14.5, 12.9, .5, .45), (12.6, 20.7, .5, .4), (11.9, 7.6, .5, .4)]


def soft(d, a, b):
    return ramp(d, a, b)


def on_line(x, z, line):
    best = np.full(np.shape(x), 99.0)
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        t = np.clip(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)))
    return best


def fall(x, z):
    """How deep the land lies: level in the square, down to the valley in the west, gently down everywhere else far out."""
    west = np.clip(-9.6 - 1.6 * ramp(z, 8.4, 9.3) - x, 0, None)
    road = np.exp(-(on_line(x, z, P['STREETS'][0]['line']) / 3.4) ** 2)
    out = np.clip(np.hypot(np.clip(np.abs(x - 5) - 17, 0, None), np.clip(np.abs(z - 13) - 19, 0, None)) - 2, 0, None)
    return -(west * (.62 - .30 * road) + west ** 2 * .012 * (1 - road * .6)) - out * .20


GUTTER = [(3.2, 11.3), (1.2, 9.4), (-2.2, 7.7), (-6.0, 6.9), (-9.0, 6.5)]


def ground():
    """
    One surface for everything underfoot. Its colour says what lies there: red mud, green turf, blue sand. What is left is cobbles.
    The fourth value is how deep a puddle can stand.
    """
    xs = np.concatenate([np.linspace(-34, -11, 20)[:-1], np.linspace(-11, 13.8, 90)[:-1], np.linspace(13.8, 17.3, 11)[:-1], np.linspace(17.3, 22, 7)[:-1], np.linspace(22, 46, 12)])
    zs = np.concatenate([np.linspace(-26, -3, 16)[:-1], np.linspace(-3, 3, 14)[:-1], np.linspace(3, 22.4, 71)[:-1], np.linspace(22.4, 31, 11)[:-1], np.linspace(31, 58, 12)])
    X, Z = np.meshgrid(xs, zs)
    n = noise3(np.stack([X.ravel(), 0 * X.ravel(), Z.ravel()], 1), .55, 4, 3).reshape(X.shape); fine = noise3(np.stack([X.ravel(), 0 * X.ravel(), Z.ravel()], 1), 1.7, 3, 9).reshape(X.shape)
    puddle = np.zeros(X.shape)
    for x, z, r_, k in WET:
        puddle = np.maximum(puddle, k * np.clip(1.25 - np.hypot(X - x, (Z - z) * 1.3) / r_ + n * .9, 0, 1))
    Y = fall(X, Z) + .012 * fine - .030 * puddle
    # Indoors the workshop has a floor of its own. Under the houses the ground does not matter, but it must not come up through a step.
    paved = soft(np.maximum(np.maximum(P['SQUARE']['x0'] - 1.0 - X, X - P['SQUARE']['x1'] - .2), np.maximum(3.0 - Z, Z - P['SQUARE']['z1'] - .3)) + n * .5, .5, -.3)
    for s in P['STREETS']:
        paved = np.maximum(paved, soft(on_line(X, Z, s['line']) + n * .55, s['wide'] / 2 + .3, s['wide'] / 2 - .4) * (.86 if s['name'] != 'Valley road' else np.clip((X + 13) / 5, .0, 1)))
    in_smithy = soft(np.maximum(np.maximum(-10.8 - X, X + 3.35), np.maximum(9.0 - Z, Z - 16.4)) + n * .25, .30, -.15)
    turf = np.clip((1 - paved) * 1.25 - in_smithy, 0, 1)
    walls = np.full(X.shape, 9.0)                         # along every wall lies dirt, and something grows in it
    for h in P['HOUSES']:
        walls = np.minimum(walls, np.hypot(np.clip(np.maximum(h['x0'] - X, X - h['x1']), 0, None), np.clip(np.maximum(h['z0'] - Z, Z - h['z1']), 0, None)))
    mud = np.clip(in_smithy + .85 * soft(walls + n * .4, .55, .10) + .75 * soft(on_line(X, Z, [(-3.2, 9.2), (-3.0, 13.2)]) + n * .7, 1.1, .1) + 1.0 * np.clip(n * 1.8 - .62, 0, 1), 0, 1)
    track = np.minimum(np.abs(on_line(X, Z, P['STREETS'][0]['line']) - .72), 9)
    mud = np.maximum(mud, soft(track + n * .25, .34, .08) * soft(X, -3.0, -7.0) * .95)
    mud = np.maximum(mud, np.clip(paved * (X < -9.2) * .8, 0, 1))
    mud = np.maximum(mud, soft(on_line(X, Z, GUTTER) + n * .12, .42, .22) * .8)   # what the water leaves behind on both sides of the gutter
    turf = np.where(mud > .5, turf * .35, turf)
    # Beyond the ropes the old stones are out, and sand is spread for the new ones.
    in_square = (X > -3.6) & (X < 13.55) & (Z > 3.6) & (Z < 23.2)
    sand = np.zeros(X.shape)
    for r_ in P['ROPES']:
        side = np.full(X.shape, 9.0); beyond = np.zeros(X.shape); line = r_['line']
        for (ax, az), (bx, bz) in zip(line, line[1:]):
            t = np.clip(((X - ax) * (bx - ax) + (Z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
            d = np.hypot(X - ax - t * (bx - ax), Z - az - t * (bz - az)); s_ = (bx - ax) * (Z - az) - (bz - az) * (X - ax)
            beyond = np.where(d < np.abs(side), np.where(s_ < 0, d, -d), beyond); side = np.where(d < np.abs(side), np.where(s_ < 0, d, -d), side)
        sand = np.maximum(sand, soft(beyond + n * .4, .05, .5) * soft(beyond + n * .9, 5.4, 4.4) * in_square)
    # And in the beds of Elsa lies earth.
    # The floor of Tobias is trodden earth as far as his door, and round the vat nothing has grown for years.
    k = P['CLOTH']['vat']; mud = np.maximum(mud, soft(np.hypot(X - k['x'] + .4, Z - k['z'] - .2) + n * .3, 1.5, .8) * .9)
    for b_ in P['HERBS']['beds']:
        inside_ = np.minimum(np.minimum(X - b_['x0'] + .25, b_['x1'] + .25 - X), np.minimum(Z - b_['z0'] + .25, b_['z1'] + .25 - Z)); mud = np.maximum(mud, soft(-inside_ + n * .15, .12, -.10) * .95)
    mud, turf = mud * (1 - sand), turf * (1 - sand)
    nx, nz = len(xs), len(zs)
    index = lambda i, j: j * nx + i
    faces, uvs = [], []
    under = lambda x, z: -3.6 < x < 3.6 and -3.0 < z < 3.0
    for j in range(nz - 1):
        for i in range(nx - 1):
            if under((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2):
                continue
            q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            faces.append([index(*k) for k in q]); uvs += [(xs[a] / 2.4, zs[b] / 2.4) for a, b in q]
    p = Piece(np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), faces, uvs)
    p.four = np.stack([mud.ravel(), turf.ravel(), sand.ravel(), puddle.ravel()], 1)
    GROUND.append(p)
    # A gutter of long stones carries the rain from the well to the valley.
    q = random.Random(3); path = [V([x, 0, z]) for x, z in GUTTER]
    k, t = 0, 0.0
    while k < len(path) - 1:
        a, b = path[k], path[k + 1]; L = np.linalg.norm(b - a); w = (b - a) / L; yaw = math.atan2(w[2], w[0]); s = 0.0
        while s < L - .1:
            l = min(q.uniform(.34, .62), L - s); m = a + w * (s + l / 2); off = V([-w[2], 0, w[0]])
            for e in (-1, 1):
                c = m + off * e * .150; st = stone((l - .012, .14, .29), (c[0], -.040 + q.uniform(-.004, .004), c[2]), (-e * .07, -yaw, 0), skip='d', step=.16, radius=.022, jag=.006); st.tint(q.uniform(.74, .9))
            s += l
        k += 1


GROUND = []


def straw(cx, cz, r_, n, seed, y=.012):
    q = random.Random(seed)
    for _ in range(n):
        a, d = q.uniform(0, 6.283), math.sqrt(q.random()) * r_
        l, w = q.uniform(.08, .22), q.uniform(.0035, .006); t = q.uniform(0, 3.14)
        p = sheet(2, 1, lambda s, u: ((s - .5) * l, y + .006 * math.sin(s * 3) + q.uniform(0, .004), (u - .5) * w), lambda s, u: (s * .03 + .3, u * .1 + .2)); p.flip() if p.normals()[0][1] < 0 else None
        S.add('thatch', p.move((cx + math.cos(a) * d, 0, cz + math.sin(a) * d), (0, t, 0)).tint(q.uniform(1.0, 1.5)))


# ---------------------------------------------------------------- why he cannot walk on
def dome(material, at, rx, rz, h, seed, tint=(1, 1, 1), rough=.10, tile=1.2, n=26):
    p = sheet(n, 10, lambda s, t: (at[0] + math.cos(s * math.tau) * rx * t * (1 + .14 * mnoise.noise(Vector((math.cos(s * math.tau) * 1.4, math.sin(s * math.tau) * 1.4, seed)))), at[1] + h * (1 - t ** 1.7) + rough * mnoise.fractal(Vector((math.cos(s * math.tau) * t * 3, math.sin(s * math.tau) * t * 3, seed)), 1, 2, 4) * (1 - t ** 5) - .02 * (t > .98), at[2] + math.sin(s * math.tau) * rz * t), lambda s, t: (math.cos(s * math.tau) * t * rx / tile, math.sin(s * math.tau) * t * rz / tile), closed_u=True)
    p.flip() if p.normals()[n * 4][1] < 0 else None
    return S.add(material, p.tint(V(tint)))


def trestle(x, z, turn, wide=1.5):
    """Two pairs of legs and a bar: what every paviour puts where nobody shall walk."""
    with Placed((x, 0, z), turn):
        beam((wide, .10, .09), (0, .82, 0), jag=.007, step=.24, radius=.014)
        for a in (-1, 1):
            for b in (-1, 1):
                beam((.06, .92, .06), (a * (wide / 2 - .14), .42, b * .17), (b * -.38, 0, a * .05), along='y', jag=.005, step=.3, radius=.01, shade=.85)
        for a in (-.45, .1, .5):
            q = sheet(3, 4, lambda s, t: (a + (s - .5) * .09 * (1 - .3 * t), .78 - t * .30, .055 + .02 * math.sin(t * 5 + a * 9)), lambda s, t: (s * .3, t)); S.add('linen', q.tint(V([.62, .10, .06]))); S.add('linen', q.copy().flip().tint(V([.5, .08, .05])))


def paving():
    for r_ in P['ROPES']:
        line = [V([a, 0, b]) for a, b in r_['line']]
        spots = [(a, math.atan2(-(b - a)[2], (b - a)[0])) for a, b in zip(line, line[1:])]
        spots.append((line[-1], spots[-1][1]))
        for p, turn in spots:
            trestle(p[0], p[2], turn, 1.45)
        for (a, ta), (b, tb) in zip(spots, spots[1:]):    # rope from one to the next, with a rag of red
            e0, e1 = a + V([math.cos(ta), 0, -math.sin(ta)]) * .66 + V([0, .83, 0]), b - V([math.cos(tb), 0, -math.sin(tb)]) * .66 + V([0, .83, 0])
            at = lambda t: mix(e0, e1, t) - V([0, .20 * math.sin(t * math.pi), 0])
            rope([at(t) for t in np.linspace(0, 1, 9)], .011, turns=26, steps=18)
            for t in (.35, .68):
                q = at(t); s_ = sheet(2, 3, lambda s, u: (q[0] + (s - .5) * .07, q[1] - u * .2, q[2] + .012 * math.sin(u * 6)), lambda s, u: (s * .3, u)); S.add('linen', s_.tint(V([.62, .10, .06]))); S.add('linen', s_.copy().flip().tint(V([.5, .08, .05])))
    q = random.Random(9)

    def heap(x, z, r_, h, n):
        for i in range(n):
            a, t = q.uniform(0, 6.283), math.sqrt(q.random()); k = q.uniform(.13, .21)
            pebble(k * 1.12, (x + math.cos(a) * r_ * t, h * (1 - t ** 1.5) + .05, z + math.sin(a) * r_ * t), q.randrange(9999), 'stone', q.uniform(.55, .85) * V([1, .97, .92]), 2)
    # Before the library: a heap of stone and one of sand, rows that are laid already, a barrow, planks.
    heap(3.0, 22.2, .85, .5, 60); dome('sandheap', (-1.2, 0, 20.4), 1.15, 1.0, .7, 5)
    for (x, z, turn, rows_, cols) in ((.6, 21.2, -.55, 4, 11),):
        for i in range(rows_):
            for j in range(cols):
                k = V([(j + .5 * (i % 2)) * .19, 0, i * .19]) @ rot(0, turn, 0).T
                p = kit_block((.175, .14, .172), .05, .3, .7, 'd', q.randrange(9999), .008).move((x + k[0], .015 + q.uniform(-.012, .012), z + k[2]), (q.uniform(-.05, .05), turn + q.uniform(-.06, .06), q.uniform(-.05, .05))); S.add('stone', p.tint(q.uniform(.62, .88) * V([1, .96, .9])))
    barrow(.2, 22.6, 2.3)
    beam((2.2, .045, .24), (4.6, .04, 22.6), (0, .35, 0), jag=.006, step=.4, radius=.01, shade=1.1, material='table')
    hammer_head((2.2, .40, 22.0), 1.0, .16, .07, .34)


def barrow(x, z, turn):
    with Placed((x, 0, z), turn):
        for s in (-1, 1):
            beam((1.75, .055, .055), (0, .42 + .0, s * .24), (0, 0, .10), jag=.004, step=.3, radius=.01); beam((.05, .40, .05), (-.35, .20, s * .24), along='y', jag=.004, step=.3, radius=.01)
        wheel((.74, .21, 0), .21, (0, 0, 0), tyre=True)
        for a, size, t in (((0, .50, .30), (.86, .28, .03), (.25, 0, 0)), ((0, .50, -.30), (.86, .28, .03), (-.25, 0, 0)), ((.44, .52, 0), (.03, .30, .56), (0, 0, -.25)), ((-.44, .50, 0), (.03, .26, .56), (0, 0, .15)), ((0, .40, 0), (.86, .03, .52), (0, 0, .05))):
            S.add('table', block(size, .006, .3, .9, '', int(a[0] * 10 + a[2] * 50) + 90, .003).move(a, t).tint(.8))
        dome('sandheap', (0, .50, 0), .38, .24, .16, 7, n=16)


def cart():
    """A hay cart that lost a wheel in the narrowest part of the lane."""
    c = P['CART']; x, z = c['x'], c['z']
    before = {k: len(v) for k, v in S.parts.items()}
    beam((2.9, .13, .12), (0, .72, .52)); beam((2.9, .13, .12), (0, .72, -.52)); beam((.14, .14, 1.55), (.2, .60, 0), along='z')
    for i in range(6):
        S.add('table', block((2.5, .035, .20), .006, .4, .95, '', 300 + i, .004).move((0, .80, -.53 + i * .212)).tint(R.uniform(.7, 1)))
    for s in (-1, 1):
        for i in range(6):
            beam((.05, .62, .05), (-1.1 + i * .45, 1.08, s * .60), (s * .18, 0, 0), along='y', jag=.004, step=.4, radius=.008)
        for y in (1.02, 1.34):                            # the rails lie on the outside of the stakes, which lean outward
            beam((2.55, .06, .045), (0, y, s * (.64 + (y - 1.08) * .18)), jag=.004, step=.4, radius=.008)
    for s in (-1, 1):
        beam((1.7, .09, .08), (2.05, .66, s * .40), (0, 0, -.05), jag=.006, step=.4, radius=.014)
    dome('thatch', (0, .82, 0), 1.18, .62, .86, 4, (1.25, 1.18, .95), .16, .9, 34)
    wheel((.2, .60, .84), .62, (0, 0, 0))
    turn = rot(-.30, math.pi / 2 + .22, 0)
    for k, pieces in S.parts.items():                     # it leans on the axle that has no wheel
        for p in pieces[before.get(k, 0):]:
            p.v = p.v @ rot(.0, 0, 0).T
            p.v = p.v @ np.array(rot(-.21, 0, 0)).T + V([0, .06, 0])
            p.v = p.v @ rot(0, math.pi / 2 + .20, 0).T + V([x, 0, z - .15])
    wheel((x - 1.10, .12, z + 1.35), .62, (math.pi / 2 - .16, .4, 0), broken=True)
    dome('thatch', (x + .9, 0, z + 1.15), .95, .75, .42, 8, (1.25, 1.18, .95), .12, .9); straw(x, z + 1.6, 1.7, 130, 5)


def gate():
    """The road to the valley, with a gate against the sheep, and the wall above the slope."""
    g, w = P['GATE'], P['PARAPET']
    for z in (g['z0'], g['z1']):
        for y0_, y1_ in rows(0, 1.32, .3, .4):
            stone((.52, y1_ - y0_ - .012, .50), (g['x'], (y0_ + y1_) / 2, z), (0, R.uniform(-.04, .04), 0), skip='', step=.17)
        stone((.62, .10, .60), (g['x'], 1.38, z), skip='', step=.16)
    mid = (g['z0'] + g['z1']) / 2
    for s in (-1, 1):
        z0_, z1_ = (g['z0'] + .27, mid - .02) if s < 0 else (mid + .02, g['z1'] - .27)
        m, l = (z0_ + z1_) / 2, z1_ - z0_
        for y in (.24, .50, .76, 1.04):
            beam((.045, .10, l), (g['x'], y, m), along='z', jag=.005, step=.3, radius=.010)
        for z in (z0_ + .05, z1_ - .05):
            beam((.075, 1.14, .09), (g['x'], .62, z), along='y', jag=.005, step=.3, radius=.012)
        n = math.hypot(l - .1, .8); beam((.04, .09, n), (g['x'] + .035, .64, m), (s * math.atan2(.8, l - .1), 0, 0), along='z', jag=.005, step=.3, radius=.010)
    for a, b in ((w['z0'], w['z1'] - .1), (g['z1'] + .2, 9.2)):
        n = max(1, round((b - a) / .34)); L = b - a
        for side, x in (('e', w['x'] + .20), ('w', w['x'] - .20)):
            with Wall(x, (a + b) / 2, side):
                skin('masonry', -L / 2, L / 2, -.4 if side == 'e' else -2.2, .74, tile=1.6, step=.22, rough=.04, seed=3, foot=.5)
        i = 0; z = a
        while z < b - .05:
            k = min(R.uniform(.3, .55), b - z); stone((.52, .14, k - .015), (w['x'], .80, z + k / 2), (0, 0, R.uniform(-.02, .02)), skip='d', step=.14, radius=.04); z += k
    f = P['FENCE']                                        # hurdles close the yard toward the garden
    x = f['x0'] + .3
    while x < f['x1']:
        beam((.07, 1.15, .07), (x, .5, f['z']), along='y', jag=.007, step=.3, radius=.014); x += .78
    for i in range(9):
        y = .12 + i * .10; s_ = (-1) ** i
        S.add('bark', tube([(f['x0'] + .1 + t * (f['x1'] - f['x0'] - .15), y + .02 * math.sin(t * 9 + i), f['z'] + s_ * .045 * math.cos(t * (f['x1'] - f['x0']) / .78 * math.pi)) for t in np.linspace(0, 1, 26)], .019, 5, .3, 40).tint(1.0))


# ---------------------------------------------------------------- the houses round about
TONES = {'herbalist': (1.02, 1.06, .92), 'glassblower': (1.05, .92, .74), 'tailor': (.98, .98, 1.0), 'inn': (1.16, .98, .70), 'library': (1.0, .96, .88)}


def neighbour(id_, seen, stone_floor=False, jetty=0.0, bays=4, seed=1, lit=.6, gables='', shut=()):
    """A house that is only looked at: walls with a timber frame, windows, a door, a roof. seen lists the sides one can see."""
    h = HOUSE[id_]; tone = TONES[id_]; top = h['eaves']; F1 = 2.7 if top > 4.2 else top
    door = h['door']
    q = random.Random(seed); ends = 'we' if h['along'] == 'x' else 'ns'
    for side in seen:
        W = half(h, side); front = side == h['front']
        with wall_of(h, side) as w:
            inv = np.linalg.inv(w.r); du = (inv @ (V([door['x'], 0, door['z']]) - w.at))[0]
            skin('masonry', -W, W, 0, .75 if not stone_floor else F1, tile=1.8, step=.6, rough=.03, seed=seed, holes=((du - .55, du + .55, 0, .75 if not stone_floor else 2.1),) if front else ())
            wins = [u for u in np.linspace(-W, W, bays + 1)[:-1] + W / bays if not front or abs(u - du) > .95]
            if not stone_floor:
                holes = [(u - .36, u + .36, 1.12, 1.94) for u in wins] + ([(du - .55, du + .55, .7, 2.1)] if front else [])
                skin('plaster', -W, W, .72, F1, tile=1.8, step=.6, tint=tone, seed=seed, holes=holes, foot=.2)
                for u in np.linspace(-W + .1, W - .1, bays + 1):
                    if not front or abs(u - du) > .75:
                        post(u, .72, F1, .17, step=.9)
                rail(-W, W, .80, .15, step=.9)
            for u in wins:
                window(w, u, 1.53, .72, .82, lit * q.uniform(.3, 1) * (q.random() < .8), shutters=q.random() < .7, near=False, hours=q.uniform(.1, .95), deep=ON if stone_floor else .10)
            if front:
                S.add('table', block((1.14, 2.1, .06), .008, .7, 1.1, 'b', 3, .004, along='y').move((du, 1.05, -.06)).tint(.62)); beam((1.44, .19, .2), (du, 2.18, .03), jag=.01, step=.7, radius=.02)
                for a in (-1, 1):
                    beam((.15, 2.1, .2), (du + a * .62, 1.05, .02), along='y', jag=.008, step=.7, radius=.02)
                for y in (.45, 1.65):
                    S.add('iron', block((.8, .06, .012), .003, .5, .3, 'b', 4, .001).move((du - .08, y, -.02)).tint(.5))
                stone((1.3, .13, .5), (du, .0, .22), skip='d', step=.25)
            if top > F1:
                j = jetty if front else 0
                if j:                                    # the boards below the floor that stands out, or the sky would shine through
                    q_ = sheet(8, 1, lambda s, t: (mix(-W, W, s), F1 - .01, mix(-.06, j, t)), lambda s, t: (s * W, t * .4)); q_.flip() if q_.normals()[3][1] > 0 else None; S.add('table', q_.tint(.42))
                with Placed((0, 0, j)):
                    holes = [(u - .38, u + .38, F1 + .62, F1 + 1.5) for u in np.linspace(-W, W, bays + 1)[:-1] + W / bays]
                    # The sides reach as far out as the front does.
                    way = 0 if front or not jetty else round(float((w.r.T @ (rot(0, FACES[h['front']], 0) @ V([0, 0, 1])))[0]))
                    skin('plaster', -W - jetty * (way < 0), W + jetty * (way > 0), F1, top + (.15 if side in ends else .03), tile=1.8, step=.6, tint=tone, seed=seed + 5, holes=holes, foot=0)
                    if way:
                        post(way * (W + jetty - .09), F1 + .1, top, .16, step=.9); rail(way * W, way * (W + jetty), F1 + .08, .2, step=.9) if way > 0 else rail(way * (W + jetty), way * W, F1 + .08, .2, step=.9)
                    for u in np.linspace(-W + .1, W - .1, bays + 1):
                        post(u, F1 + .1, top - (0 if side in ends else .2), .16, step=.9)
                    rail(-W, W, F1 + .08, .2, step=.9); rail(-W, W, top - (.02 if side in ends else .22), .18, step=.9)     # below the eaves it stays under the roof
                    for a in (-1, 1):
                        brace(a * (W - .15), F1 + .2, a * (W - 2 * W / bays * .92), F1 + .62 + .9, .12, step=.9)
                for u in np.linspace(-W, W, bays + 1)[:-1] + W / bays:
                    wall = Wall(*(w.p(0, 0, j)[[0, 2]]), side)
                    window_at(wall, w, u, F1 + 1.06, .76, .88, j, lit * q.uniform(.3, 1) * (q.random() < .75), q)
    box = dict(h)
    if jetty:
        k = {'n': ('z0', -jetty), 's': ('z1', jetty), 'e': ('x1', jetty), 'w': ('x0', -jetty)}[h['front']]; box[k[0]] += k[1]
    for side in ends:
        if side in seen or side in gables:
            gable_wall(box, side, top, tint=tone, near=False, holes=((0, top + (h['ridge'] - top) * .34, .6, .7, lit * .7 if q.random() < .7 else 0),), seed=seed + 7, step=.7)
    roof(box['x0'], box['x1'], box['z0'], box['z1'], top, h['ridge'], h['along'], h['roof'], over=.42, gable=.32, near=False, seed=seed)


def window_at(wall, frame, u, y, w, h, out, lit, q):
    with Placed((0, 0, out)):
        window(wall, u, y, w, h, lit, shutters=q.random() < .6, near=False, hours=q.uniform(.2, .9))


def church():
    h = HOUSE['church']; T = P['TOWER']
    grey = (.98, .98, .98)
    for side in 'nwe':
        W = half(h, side)
        with wall_of(h, side) as w:
            skin('masonry', -W, W, 0, h['eaves'] + .1, tile=2.2, step=.8, rough=.04, seed=3, tint=grey)
            if side != 'n':
                for u in np.linspace(-W + 1.6, W - 1.6, 4):
                    arched(w, u, 2.9, .8, 2.3, .5)
                    beam((.5, 4.2, .5), (u + 1.35, 2.1, .2), along='y', jag=.02, step=1.2, radius=.04, material='masonry', tile=2.0)
    roof(h['x0'], h['x1'], h['z0'], h['z1'], h['eaves'], h['ridge'], 'z', 'shingle', over=.35, gable=.05, near=False, seed=6)
    t = dict(x0=T['x0'], x1=T['x1'], z0=T['z0'], z1=T['z1'])
    for side in 'nwes':
        W = half(t, side)
        with wall_of(t, side) as w:
            skin('masonry', -W, W, 0 if side != 's' else 5, T['top'], tile=2.2, step=.6, rough=.05, seed=9, tint=grey)
            for a in (-1, 1):
                beam((.42, T['top'], .30), (a * (W - .12), T['top'] / 2, .06), along='y', jag=.02, step=1.1, radius=.03, material='masonry', tile=2.0)
            for y in (5.2, 9.4, T['top'] - .1):
                beam((2 * W + .3, .20, .28), (0, y, .06), jag=.01, step=1.0, radius=.03, material='stone', tile=1.4)
            for u in (-.55, .55):                          # where the bell hangs
                arched(w, u, 11.3, .62, 1.7, 0, dark=True)
            if side == 'n':
                arched(w, 0, 7.2, .7, 1.5, .4)
                S.add('table', block((1.5, 2.5, .08), .01, .8, 1.1, 'b', 3, .004, along='y').move((0, 1.25, .02)).tint(.5))
                for a in (-1, 1):
                    beam((.28, 2.6, .34), (a * .9, 1.3, .08), along='y', jag=.012, step=.7, radius=.03, material='stone')
                beam((2.2, .34, .36), (0, 2.76, .08), jag=.012, step=.6, radius=.04, material='stone'); window(w, 0, 3.6, .8, .7, .0, False, near=False, deep=ON)
    # The spire: eight sides, shingles, and a cross.
    cx, cz = (T['x0'] + T['x1']) / 2, (T['z0'] + T['z1']) / 2; R0 = (T['x1'] - T['x0']) / 2 + .35
    def cone(s, t_):
        a = round(s * 8) / 8 * math.tau + math.pi / 8; j = round(t_ * 26); t2 = (j // 2 + (.96 if j % 2 else 0)) / 13
        r_ = R0 * 1.08 * (1 - t2) ** 1.06 / math.cos(math.pi / 8) + (.035 if j % 2 == 0 else 0)
        if t2 < .1:
            r_ *= 1 + (.1 - t2) * 1.6
        return (cx + math.cos(a) * r_, mix(T['top'] - .05, T['spire'], min(1, t2)), cz + math.sin(a) * r_)
    q = sheet(8, 26, cone, lambda s, t_: (s * 8, t_ * 5)); q.flip() if q.normals()[30].dot(q.v[30] - V([cx, q.v[30][1], cz])) < 0 else None
    S.add('shingle', q.tint(.72))
    S.add('iron', tube([(cx, T['spire'] - .3, cz), (cx, T['spire'] + 1.3, cz)], .035, 6, .3, 3).tint(.4)); S.add('iron', tube([(cx - .32, T['spire'] + .85, cz), (cx + .32, T['spire'] + .85, cz)], .03, 6, .3, 3).tint(.4))
    # The churchyard: a low wall and a few old stones.
    for (a, b, c, d) in ((-1.0, 23.4, 1.6, 23.4), (3.4, 23.4, 5.9, 23.4)):
        with Wall((a + c) / 2, b, 'n'):
            skin('masonry', -(c - a) / 2, (c - a) / 2, 0, .85, tile=1.6, step=.5, rough=.04, seed=4)
        beam((c - a + .1, .13, .42), ((a + c) / 2, .90, b + .12), jag=.012, step=.6, radius=.03, material='stone')


def arched(wall, u, y, w, h, lit, dark=False):
    """A window with a round head."""
    def at(s, t):
        a = (s - .5) * w; top = y + h / 2 - w / 2 + math.sqrt(max(0, (w / 2) ** 2 - a * a)); return (u + a, mix(y - h / 2, top, t), .035)
    q = sheet(8, 2, at, lambda s, t: ((s - .5) * w + 10, (t - .5) * h + 10))
    S.add('dark' if dark else 'panes', q.tint(.03 if dark else V([lit, .3, R.random()])))
    pts = [(u - w / 2, y - h / 2, .05)] + [(u - math.cos(a) * w / 2, y + h / 2 - w / 2 + math.sin(a) * w / 2, .05) for a in np.linspace(0, math.pi, 9)] + [(u + w / 2, y - h / 2, .05)]
    p = tube(pts, .085, 5, .8, 26); S.add('stone', p.tint(.95)); beam((w + .3, .12, .2), (u, y - h / 2 - .05, .06), jag=.008, step=.6, radius=.02, material='stone')
    if lit > 0:
        LIT.append((wall.p(u, y, .12), wall.r @ V([0, 0, 1]), w, h, lit))


def round_about():
    neighbour('library', 'ne', stone_floor=True, bays=3, seed=15, lit=.6)
    church()
    for c in P['CHIMNEYS'][2:]:
        stack(c['x'], c['z'], c['y'] - 3.4, c['y'] - .3, .8, .7, near=c['of'] in ('herbalist', 'inn', 'glassblower'), seed=c['x'])
    # Farther out: roofs and trees that close every street.
    for x, z, w, d, e, r_, along, kind, seed in ((26, 22, 7, 6, 3.4, 7.4, 'x', 'thatch', 21), (31, 7.5, 6, 7, 3.4, 7.8, 'z', 'shingle', 22), (12, -17, 7, 6, 3.2, 7.2, 'x', 'thatch', 23), (-14, 33, 7, 6, 3.2, 7.4, 'x', 'thatch', 24), (-3.5, 45, 6, 6, 3.4, 7.6, 'z', 'shingle', 25), (18.5, 35.5, 7, 6, 3.4, 7.8, 'x', 'tile', 26), (20.5, -4.5, 7, 6, 3.6, 7.8, 'x', 'tile', 27), (-13.6, 23.2, 5, 5.4, 2.6, 5.8, 'z', 'thatch', 28)):
        y = float(fall(np.array([x + w / 2]), np.array([z + d / 2]))[0]) - .2
        HOUSE['far'] = dict(id='far', x0=x, x1=x + w, z0=z, z1=z + d, eaves=e, ridge=r_, along=along, roof=kind, front='s', door=dict(x=x + 1, z=z + d)); TONES['far'] = (1.02, .97, .86)
        with Placed((0, y, 0)):
            for side in 'nesw':
                W = half(HOUSE['far'], side)
                with wall_of(HOUSE['far'], side) as wl:
                    skin('plaster', -W, W, 0, e + .1, tile=1.9, step=1.2, tint=TONES['far'], seed=seed, foot=.3)
                    for u in np.linspace(-W + .1, W - .1, 4):
                        post(u, 0, e, .17, step=2)
                    rail(-W, W, 1.1, .15, step=2); rail(-W, W, e - .05, .18, step=2)
                    for u in (-W * .5, W * .5):
                        window(wl, u, 1.8, .7, .8, .6 * (R.random() < .6), False, near=False, hours=R.random(), deep=ON)
            for side in ('we' if along == 'x' else 'ns'):
                gable_wall(HOUSE['far'], side, e, tint=TONES['far'], near=False, seed=seed, step=1.0)
            roof(x, x + w, z, z + d, e, r_, along, kind, over=.4, gable=.3, near=False, seed=seed)


def trees():
    first = True
    for i, t in enumerate(P['TREES']):
        y = float(fall(np.array([t['x']]), np.array([t['z']]))[0])
        with Placed((0, y, 0)):
            tree(t['x'], t['z'], t['r'], t['r'] * 2.75, 3 + i, 660 if i == 0 else 270, near=i == 0)
    q = random.Random(17)
    for x, z in ((-16, -6), (-19, 1), (-17.5, 22), (-20, 28), (-11, 38), (4, 47), (12, 41), (24, 31), (29, 27), (34, 12), (28, -1), (24, -10), (6, -19), (-6, -15), (-12, -14), (16, -12), (-15.5, 16.5), (37, 21), (20, 41)):
        y = float(fall(np.array([x]), np.array([z]))[0]); r_ = q.uniform(2.0, 3.1)
        with Placed((0, y - .1, 0)):
            tree(x, z, r_, r_ * q.uniform(2.3, 2.9), int(x * 7 + z), 110, near=False)
    # Grass and weeds along the walls, the gate and the fence.
    spots = [(-9.0, -.6 + i * .42) for i in range(12)] + [(-4.4, -.4 + i * .5) for i in range(8)] + [(-8.7 + i * .6, -.7) for i in range(7)] + [(-9.0, 8.7), (-9.05, 4.8), (-9.0, 8.1), (-3.2, 16.9), (-3.45, 16.35), (4.35, 3.7), (4.3, 3.1), (-10.2, 8.8), (-7.3, 8.75), (-2.35, 3.9), (-4.35, 4.1), (-.1, 17.0), (-10.0, 8.7), (3.7, 23.2), (5.4, 23.2), (.4, 23.2), (-2.4, 20.4), (6.02, 22.6), (13.42, 7.95), (13.42, 10.95), (13.45, 13.9), (13.45, 18.85), (13.4, 3.3), (13.9, 11.12), (16.6, 11.14), (14.6, 13.88), (17.2, 13.9), (18.4, 11.2), (18.8, 13.8), (13.5, 20.1), (15.0, 22.0), (8.2, 17.2), (9.0, 17.7), (8.5, 17.8), (8.9, 17.0)]
    for x, z in spots:
        k = q.random(); y = float(fall(np.array([x]), np.array([z]))[0])
        tuft((x + q.uniform(-.12, .12), y, z + q.uniform(-.12, .12)), q.uniform(.3, .5), q.uniform(.2, .42), 'grass' if k < .72 else 'weed', 3, q.uniform(.75, 1.0))
    for _ in range(150):                                  # and on the slope beyond the wall
        x, z = q.uniform(-20, -9.7), q.uniform(-7, 24)
        if on_line(np.array([x]), np.array([z]), P['STREETS'][0]['line'])[0] < 2.1 or (x > -11.3 and 8.6 < z < 16.8):
            continue
        tuft((x, float(fall(np.array([x]), np.array([z]))[0]) - .03, z), q.uniform(.6, 1.1), q.uniform(.4, .8), 'grass', 2, q.uniform(.75, 1.05))


def shutters(name, opening, tone, seed):
    """A shop is closed with two boards as long as its opening. By day the upper one is propped up as a roof, and the lower one hangs down in front. The hinge is at 0. Shut, the upper one hangs from it, and the lower one stands on it."""
    wide, tall = opening['z1'] - opening['z0'] + .10, (opening['top'] - opening['sill']) / 2 - .01; out = {}
    for part_, way in (('up', -1), ('low', 1)):
        n = 4; boards = [block((.034, tall / n - .006, wide), .005, .5, 1.0, '', seed + i + 10 * way, .003, along='z').move((0, way * tall / n * (i + .5), 0)).tint(R.uniform(.64, .92) * V(tone)) for i in range(n)]
        boards += [block((.030, tall - .06, .10), .006, .4, .9, '', seed + 30, .003, along='y').move((-.032, way * tall / 2, a * wide * .36)).tint(.6) for a in (-1, 0, 1)]
        iron = [block((.010, tall * .7, .05), .002, .3, .3, '', 1, .001, along='y').move((.022, way * tall * .35, a * (wide / 2 - .25))).tint(.5) for a in (-1, 1)]
        out[f'shutter_{name}_{part_}'] = {'table': boards, 'iron': iron}
    return out


def narrow_leaf(wide, tall, tone):
    """A house door of boards. The hinge is at 0, and it opens inward."""
    n = 5; planks = [block((wide / n - .004, tall - .03, .034), .005, .5, 1.0, '', 900 + i, .003, along='y').move((wide / n * (i + .5), tall / 2, 0)).tint(R.uniform(.60, .82) * V(tone)) for i in range(n)]
    planks += [block((wide - .06, .11, .034), .006, .5, .9, '', 910, .003).move((wide / 2, y, -.032)).tint(.6) for y in (.40, tall - .36)]
    return {'table': planks, 'iron': [block((wide * .55, .05, .010), .002, .3, .3, '', 1, .001).move((wide * .28, y, .024)).tint(.5) for y in (.40, tall - .36)] + [tube([(wide - .10, 1.02, .02), (wide - .10, 1.02, .07), (wide - .10, .90, .07), (wide - .10, .90, .02)], .008, 6, .2, 10).tint(.6)]}


def loose():
    """What moves: the leaf of the door, the shutters, the upper half of the bellows, his hammer and the iron he works."""
    import glass, herbalist, inn, tailor
    parts = {}

    def part(name, pieces):
        s = Scene()
        for m, list_ in pieces.items():
            for p in list_:
                s.add(m, p)
        parts[name] = s
    left, right = leaves()
    # Seen from the street, what the maker called left hangs on the other side.
    part('leaf_left', {'furniture': [left]}); part('leaf_right', {'furniture': [right]})
    planks = [block((.03, 1.98, .195), .005, .5, 1.0, '', 440 + i, .003, along='y').move((0, .99, -.10 - i * .20)).tint(R.uniform(.5, .75)) for i in range(3)]
    planks += [block((.035, .11, .56), .006, .4, .9, '', 450, .003, along='z').move((.03, y, -.30)).tint(.55) for y in (.35, 1.6)]
    part('stair_door', {'table': planks, 'iron': [tube([(.03, 1.0, -.52), (.09, 1.0, -.53), (.09, .88, -.53), (.03, .88, -.52)], .008, 6, .2, 10).tint(.6)]})
    part('door_elsa', herbalist.leaf()); part('door_inn', inn.leaf())
    for name, pieces in {**glass.parts(), **tailor.parts()}.items():
        part(name, pieces)
    for name, wide, tall, tone in (('door_glass', 1.0, 2.08, (.96, .90, .82)), ('door_cloth', 1.04, 2.06, (.80, .92, 1.02))):
        part(name, narrow_leaf(wide, tall, tone))
    H = SM['shutters']; tall = H['y'] - H['low']
    for name, wide in (('shutter_east', (H['east']['z1'] - H['east']['z0']) / 2), ('shutter_north', (H['north']['x1'] - H['north']['x0']) / 2)):
        boards, n = [], round(wide / .24)
        for i in range(n):
            b = wide / n
            boards.append(block((b - .008, tall, .032), .005, .4, 1.0, '', 400 + i, .003, along='y').move((-wide / 2 + b * (i + .5), -tall / 2, 0)).tint(R.uniform(.7, 1.0) * V([.96, .95, .9])))
        for y in (-.35, -tall + .35):
            boards.append(block((wide - .06, .12, .035), .006, .5, .9, '', 420, .003).move((0, y, -.033)).tint(.6))
        iron = [block((.05, .5, .010), .002, .3, .3, '', 1, .001).move((a * (wide / 2 - .25), -.22, .022)).tint(.5) for a in (-1, 1)]
        part(name, {'timber': boards, 'iron': iron})
    part('bellows', moving_bellows())
    beam_ = block((.075, .075, 1.9), .014, .3, 1.0, '', 9, .004, along='z').tint(.75)
    part('lever', {'timber': [beam_], 'iron': [tube([(0, -.02, -.88), (0, -.35, -.90), (0, -.62, -.88)], .009, 6, .2, 6), tube([(-.07, -.62, -.88), (.07, -.62, -.88)], .013, 7, .2, 3)]})
    # His hammer: the grip is where his hand closes, the head lies ahead of it. It strikes along -y.
    head = join([block((.052, .125, .052), .010, .03, .3, '', 3, .0008), block((.058, .03, .058), .010, .03, .3, '', 5, .0005).move((0, -.055, 0))]).move((0, 0, .27))
    handle = tube([(0, 0, .30), (0, .002, .1), (0, 0, -.09)], lambda t: .0135 + .0035 * math.sin(t * 3), 9, .3, 10)
    part('hammer', {'iron': [head.tint(.85)], 'table': [handle.tint(1.1)]})
    bar = block((.030, .016, .30), .004, .02, .3, '', 6, .0008); part('iron', {'hot': [bar]})
    hold = []
    for s in (-1, 1):
        # Narrow where the hand closes round both, and wider behind the rivet.
        hold.append(tube([(s * .011, .0, -.42), (s * .0135, .0, -.30), (s * .018, .0, -.14), (s * .012, 0, -.02), (-s * .012, 0, .05), (-s * .017, 0, .10), (-s * .004, 0, .16)], .0074, 6, .2, 18).tint(.6))
    part('tongs', {'iron': hold})
    mug = [lathe(smooth_profile([(.001, .012), (.038, .0), (.043, .02), (.040, .10), (.043, .112), (.037, .112), (.034, .10), (.034, .02), (.001, .016)], 22), 18, .3).tint(V([.55, .42, .32])), tube([(.040, .09, 0), (.070, .085, 0), (.074, .05, 0), (.042, .025, 0)], .007, 6, .2, 12).tint(V([.55, .42, .32]))]
    part('mug', {'clay': mug})
    # What the women hold. Each lies in the hand at 0, with its handle along z.
    twigs = [tube([(math.cos(a) * .016, math.sin(a) * .016, .80), (math.cos(a) * r_ * .55, math.sin(a) * r_ * .45, 1.02), (math.cos(a + .2) * r_, math.sin(a + .2) * r_ * .7, 1.02 + l_)], lambda t: .0042 * (1 - .6 * t), 4, .2, 5, cap=False).tint(R.uniform(.5, .95) * V([.95, .80, .58])) for a, r_, l_ in ((R.uniform(0, 6.28), R.uniform(.02, .10), R.uniform(.20, .30)) for _ in range(74))]
    part('broom', {'table': [tube([(0, .002, -.16), (.003, 0, .3), (0, 0, .9)], lambda t: .0125 + .001 * math.sin(t * 19), 8, .3, 16).tint(V([1.0, .86, .68]))] + twigs, 'sackcloth': [tube([(math.cos(i * 1.05) * .023, math.sin(i * 1.05) * .023, .84 + i * .0045) for i in range(26)], .0032, 4, .05, 40).tint(.8)]})
    jug_ = [lathe(smooth_profile([(.001, .0), (.052, .0), (.074, .04), (.082, .10), (.066, .165), (.046, .20), (.050, .235), (.045, .236), (.040, .20), (.058, .165), (.070, .10), (.001, .012)], 30), 24, .3).tint(V([.78, .62, .46])), tube([(.046, .215, 0), (.098, .205, 0), (.112, .14, 0), (.078, .075, 0)], .0095, 8, .2, 16).tint(V([.72, .56, .42]))]
    part('jug', {'clay': [p.move((-.105, -.15, 0)) for p in jug_]})        # the handle lies in the hand, and runs upward
    rag = sheet(14, 14, lambda s, t: ((s - .5) * .26 * (1 - .22 * t), .010 + .012 * math.sin(s * 9 + t * 4) * math.sin(t * 7 + 1), (t - .5) * .22), lambda s, t: (s * .5, t * .4)); rag.flip() if rag.normals()[100][1] < 0 else None
    under = rag.copy().flip().move((0, -.004, 0)); part('rag', {'cloak': [rag.tint(V([.95, .90, .80])), under.tint(V([.7, .66, .58]))]})
    part('bundle', {'greens': [picture_of((0, .06, 0), .17, -.30, j * 1.05, R.uniform(-.05, .05), 'lavender', V([.9, .9, .86]), turned=True) for j in range(3)], 'sackcloth': [lathe([(.010, -.016), (.0145, -.008), (.0145, .008), (.010, .016)], 8, .05).tint(.9)]})
    return parts


def build():
    home(); front_things(); lamp(P['LANTERNS'][0], (.62, 2.62, 3.5))
    import glass, herbalist, inn, tailor                  # they use what stands above, so they come in only here
    smithy(); herbalist.build(); inn.build(); glass.build(); tailor.build(); well(); ground(); paving(); cart(); gate(); round_about(); trees()
    straw(-3.4, 11.2, 1.4, 120, 1); straw(-6.4, 9.3, 1.3, 70, 2); straw(-3.2, 4.3, .8, 60, 3); straw(-7.8, 11.3, 1.0, 50, 4)
    sack((-3.05, 0, 9.75), .19, .52, 21); sack((-2.85, 0, 10.1), .17, .44, 22, turn=1.0)
    parts = loose()
    fixed = S.build(40)
    # What one walks on is lit finely, the land around it more simply.
    near = lambda q: (-11.4 < q[0] < 13.9 and -1.4 < q[2] < 22.7) or (13.8 < q[0] < 17.2 and 10.9 < q[2] < 14.1)
    p = GROUND[0]; ok = [near(p.v[list(f)].mean(0)) for f in p.f]
    for name, which in (('ground', ok), ('groundfar', [not k for k in ok])):
        q = p.copy(); q.four = p.four; used = sorted({i for f, k in zip(q.f, which) if k for i in f}); q.keep(which); q.four = p.four[used]
        fixed[name] = ground_object(q, name)
    return fixed, {n: {k: o for k, o in s.build(40).items()} for n, s in parts.items()}


def ground_object(p, name):
    import bpy
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.stack([p.v[:, 0], -p.v[:, 2], p.v[:, 1]], 1).tolist(), [], p.f)
    mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', p.uv.ravel())
    col = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', np.clip(p.four, 0, 1).ravel())
    mesh.shade_smooth()
    o = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(o)
    return o
