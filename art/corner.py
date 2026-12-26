"""
Builds the hearth corner. Run through build.sh, inside Blender.
Positions follow src/world/layout.ts: the hearth stands on the north wall, at z = -4.25.
"""
import math, os, random, sys
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Piece, Scene, V, block, join, lathe, mnoise, noise3, sheet, smooth_profile, tube
from mathutils import Vector
from props import SHEETS, cell_of

ORIGINALS = os.environ['ORIGINALS']
MINX, MAXX, MINZ, MAXZ, H = -5.5, 5.5, -4.25, 4.25, 3.5
POT = (0.0, -2.92, 0.98, 0.4)      # x, z, height of the rim, radius
SLAB = 0.16
WINDOW = (2.12, 1.74, 0.66, 0.92)  # x, y, width, height of the small north window
TABLE = (-2.24, -3.78, 1.28, 0.8, 0.86)
R = random.Random(11)
S = Scene()


def mix(a, b, t):
    return a + (b - a) * t


def ramp(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def soot(v):
    """How much light a stone keeps after years of smoke: 1 is clean."""
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    wave = noise3(v, 3.2, 3, 4)
    inside = ramp(np.abs(x), 1.06, .9) * ramp(z, -2.95, -3.35) * ramp(y, 1.95, 1.7)
    over = ramp(np.abs(x) + wave * .25, 1.0, .25) * ramp(y + wave * .2, 2.95, 1.75) * ramp(y, 1.55, 1.7)
    lip = ramp(np.abs(np.abs(x) - .98) + np.abs(wave) * .06, .2, .0) * ramp(y, .3, 1.2) * ramp(y, 1.75, 1.7)
    ground = ramp(np.hypot(x, (z + 2.95) * 1.1) + wave * .25, 1.15, .35) * ramp(y, .5, .2)
    k = 1 - .93 * inside
    return k * (1 - .62 * over) * (1 - .55 * lip) * (1 - .7 * ground)


STONES = [V([1.06, 1.0, .93]), V([.94, .93, .92]), V([1.12, 1.08, 1.0]), V([.8, .79, .8]), V([1.0, .92, .8]), V([.9, .95, .98])]


def stone(size, at, turn=(0, 0, 0), radius=None, jag=.014, step=.1, skip='b', seed=None, tile=1.1, cull=None):
    seed = R.randrange(10 ** 6) if seed is None else seed
    r = random.Random(seed)
    p = block(size, radius or min(size) * r.uniform(.12, .22), step, tile, skip, seed, jag)
    if cull:
        p.keep([max(p.v[i][2] for i in f) > size[2] / 2 - cull for f in p.f])
    p.move(at, turn)
    p.tint(STONES[r.randrange(len(STONES))] * r.uniform(.82, 1.12))
    p.tint(np.clip(.93 + noise3(p.v, 2.2, 2, seed % 50) * .35, .6, 1.2))
    p.tint(soot(p.v))
    return S.add('stone', p)


def course(x0, x1, y0, y1, front, depth, small=.2, big=.46, lean=.0, cull=.075, **more):
    """One row of a wall of stones, seen from the south."""
    x = x0
    while x < x1 - .01:
        w = min(R.uniform(small, big), x1 - x)
        if x1 - (x + w) < small * .7:
            w = x1 - x
        h = y1 - y0
        if h > .2 and w < .3 and R.random() < .3:
            k = R.uniform(.4, .6)
            for a, b in ((0, k), (k, 1)):
                stone((w - .014, h * (b - a) - .014, depth), (x + w / 2, y0 + h * (a + b) / 2, front - depth / 2 + R.uniform(-.018, .018)), (lean, 0, R.uniform(-.02, .02)), cull=cull, **more)
        else:
            stone((w - .014, h - .014, depth), (x + w / 2, (y0 + y1) / 2, front - depth / 2 + R.uniform(-.022, .022)), (lean, R.uniform(-.02, .02), R.uniform(-.015, .015)), cull=cull, **more)
        x += w


def rows(y0, y1, low=.16, high=.27):
    ys, y = [y0], y0
    while y < y1 - .01:
        h = R.uniform(low, high)
        if y1 - (y + h) < low * .8:
            h = y1 - y
        y += h
        ys.append(y)
    return list(zip(ys, ys[1:]))


def mortar(size, at, turn=(0, 0, 0), skip=''):
    p = block(size, .004, .12, .9, skip, 5).rough(.012, 7, 3, 2)
    p.move(at, turn).tint(V([.62, .57, .5])).tint(soot(p.v))
    S.add('mortar', p)


def fireplace():
    # The raised slab: big worn flagstones.
    for z0, z1, cuts in ((-2.45, -2.98, (-1.5, -.86, -.12, .58, 1.5)), (-2.98, -3.5, (-1.0, -.42, .3, 1.0)), (-3.5, -4.1, (-1.0, .05, 1.0))):
        for a, b in zip(cuts, cuts[1:]):
            stone((b - a - .012, SLAB + R.uniform(-.008, .006), z0 - z1 - .012), ((a + b) / 2, SLAB / 2, (z0 + z1) / 2), (R.uniform(-.004, .004), 0, R.uniform(-.005, .005)), radius=.026, jag=.007, step=.07, skip='d')
    mortar((2.94, .1, 1.7), (0, .07, -3.33), skip='d')
    # Two pillars, laid like quoins.
    for side in (-1, 1):
        flip = False
        for y0, y1 in rows(SLAB, 1.6, .2, .3):
            h, y = y1 - y0 - .012, (y0 + y1) / 2
            cut = -3.12 - (R.uniform(.34, .42) if flip else R.uniform(.52, .62))
            o = R.uniform(-.012, .012)
            if flip and R.random() < .7:
                k = R.uniform(.2, .32)
                stone((k - .012, h, -3.12 - cut - .012), (side * (.98 + k / 2), y, (-3.12 + cut) / 2 + o), skip='')
                stone((.52 - k - .012, h, -3.12 - cut - .012), (side * (.98 + k + (.52 - k) / 2), y, (-3.12 + cut) / 2 - o), skip='')
            else:
                stone((.52 - .01, h, -3.12 - cut - .012), (side * 1.24, y, (-3.12 + cut) / 2 + o), skip='')
            stone((.52 - .01, h, cut + 4.24), (side * 1.24, y, (cut - 4.24) / 2), skip='f')
            flip = not flip
        mortar((.47, 1.46, 1.08), (side * 1.24, SLAB + .72, -3.69), skip='bd')
    # The black back wall, and the throat of the chimney over it.
    for y0, y1 in rows(SLAB, 1.75, .17, .26):
        course(-1.0, 1.0, y0, y1, -4.0, .16, .18, .42, skip='b')
    mortar((2.0, 1.6, .1), (0, .95, -4.1), skip='b')
    for y0, y1, z in ((1.5, 1.76, -3.9), (1.62, 1.9, -3.72)):
        course(-1.0, 1.0, y0, y1, z, .3, .3, .6, lean=.5, skip='bu')
    # The hood: rows that step back and in as they climb.
    for y0, y1 in rows(1.9, H, .17, .27):
        k = (y0 - 1.9) / (H - 1.9)
        half, front = mix(1.34, .98, k ** .8), mix(-3.24, -3.56, k ** .8)
        course(-half, half, y0, y1, front, .26, .18, .46, lean=-.1, skip='')
        for side in (-1, 1):
            z = front - .26
            while z > MINZ + .02:
                d = min(R.uniform(.24, .4), z - MINZ)
                stone((.22, y1 - y0 - .012, d - .012), (side * (half - .11), (y0 + y1) / 2, z - d / 2), skip='b')
                z -= d
        mortar((half * 2 - .05, y1 - y0 + .02, -MINZ + front - .03), (0, (y0 + y1) / 2, (front + MINZ) / 2 - .02), skip='bud')


def beam(size, at, turn=(0, 0, 0), along='x', shade=1.0, jag=.012, step=.16, radius=.03, seed=None, tile=1.25, skip='', material='timber'):
    p = block(size, radius, step, tile, skip, R.randrange(10 ** 6) if seed is None else seed, jag, along)
    # In the picture the grain runs up and down.
    p.uv = p.uv[:, ::-1].copy()
    p.move(at, turn).tint(shade)
    p.tint(np.clip(1 + noise3(p.v, 1.7, 2, at[0] + at[1]) * .3, .7, 1.25))
    return S.add(material, p)


def mantel():
    p = beam((3.3, .27, .5), (0, 1.735, -3.2), jag=.02, step=.09, radius=.045, tile=1.1, shade=1.05)
    p.tint(1 - .62 * ramp(np.abs(p.v[:, 0]) + noise3(p.v, 3, 2) * .2, 1.15, .1) * ramp(p.v[:, 1], 1.95, 1.62))
    beam((3.42, .055, .42), (0, 1.892, -3.1), jag=.006, step=.12, radius=.014, shade=1.15)
    for x in (-1.3, 1.3):
        beam((.2, .2, .4), (x, 1.53, -3.16), along='z', jag=.012, step=.08, radius=.03)


def planks():
    """The floor. Every board is a piece of its own, a little cupped, a little proud, never quite straight."""
    seams = [.057, .159, .272, .385, .493, .611, .72, .83, .926]
    z = MINZ
    row = 0
    while z < MAXZ - .01:
        w = min(R.uniform(.19, .27), MAXZ - z)
        spans = [(MINX, -1.5), (1.5, MAXX)] if z + w / 2 < -2.47 else [(MINX, MAXX)]
        for a, b in spans:
            x = a - R.random() * 1.6
            while x < b:
                length = R.uniform(1.5, 3.1)
                x0, x1 = max(x, a), min(x + length, b)
                x += length
                if x1 - x0 < .06:
                    continue
                near = z < -.4 and x1 > -3.6 and x0 < 3.4
                n = max(2, round((x1 - x0) / (.22 if near else .5)))
                k = R.randrange(8)
                v0, v1, du = 1 - seams[k] - .022, 1 - seams[k + 1] + .022, R.random()
                lift, tilt, cup, bow = R.uniform(-.004, .003), R.uniform(-.006, .006), R.uniform(.0008, .0028), R.uniform(-.002, .002)
                gap = R.uniform(.0008, .0026)
                # Across the board: down into the gap, over a worn edge, across the cup, down again.
                cross = [(0, -.02), (.007, -.0022), (.022, 0), (.05, 0), (.5, -1), (.95, 0), (.978, 0), (.993, -.0022), (1, -.02)]

                def at(s, t, x0=x0, x1=x1, w=w, z=z, cross=cross):
                    f, drop = cross[round(t * 8)]
                    q = mix(x0 + .0015, x1 - .0015, s)
                    y = lift + tilt * (f - .5) + bow * math.sin(s * 3.1) + (-cup if drop == -1 else drop)
                    if s in (0, 1):
                        y -= .004
                    e = mnoise.noise(Vector((q * 2.3, z * 9 + f, 1.5))) * .003 * (f < .1 or f > .9)
                    return (q, y, z + gap + f * (w - 2 * gap) + e)

                p = sheet(n, 8, at, lambda s, t: (mix(x0, x1, s) / 1.7 + du, mix(v0, v1, cross[round(t * 8)][0])))
                p.flip()
                if R.random() < .5:
                    p.uv[:, 0] *= -1
                p.tint(V([1, .97, .93]) * R.uniform(.74, 1.16))
                q = p.v
                wave = noise3(q, 1.1, 3, 9)
                walls = ramp(np.minimum(np.minimum(q[:, 0] - MINX, MAXX - q[:, 0]), np.minimum(q[:, 2] - MINZ, MAXZ - q[:, 2])) + wave * .25, .0, .55)
                burnt = ramp(np.hypot(q[:, 0] * .72, q[:, 2] + 2.5) + wave * .4, .3, 1.05)
                p.tint((.55 + .45 * walls) * (.42 + .58 * burnt) * (1 + wave * .14))
                S.add('floor', p)
                # Two iron nails at each end.
                if near:
                    for nx in (x0 + .035, x1 - .035):
                        for f in (.22, .78):
                            S.add('iron', lathe([(.0072, -.002), (.0066, .0016), (.0001, .0024)], 7, .3).move((nx, lift + tilt * (f - .5), z + f * w)).tint(.55))
        z += w
        row += 1
    S.add('dark', sheet(1, 1, lambda s, t: (mix(MINX, MAXX, s), -.03, mix(MAXZ, MINZ, t))).tint(.02))


def bare(x, y):
    """Above zero where the plaster has fallen off and the stones show."""
    n = mnoise.fractal(Vector((x * 2.6, y * 2.6, 3.3)), 1, 2, 3) * .34
    spots = ((-2.42, 2.36, .34, .2), (2.72, 1.02, .2, .36), (-2.96, .82, .2, .3), (1.66, 2.62, .26, .16))
    best = max(1 - math.hypot((x - a) / c, (y - b) / d) for a, b, c, d in spots)
    foot = .62 - (y - .28) / .13 * .62 if y < .6 else -1
    return max(best, foot) + n


def wall():
    wx, wy, ww, wh = WINDOW
    x0, x1, y0, y1 = wx - ww / 2 - .09, wx + ww / 2 + .09, wy - wh / 2 - .05, wy + wh / 2 + .07

    def face(a, b, nx, ny):
        xs, ys = np.linspace(a, b, nx + 1), np.linspace(0, H, ny + 1)
        # Lines of the grid follow the window, so its edge stays straight.
        for edge, arr in ((x0, xs), (x1, xs), (y0, ys), (y1, ys)):
            if arr[0] < edge < arr[-1]:
                arr[np.argmin(np.abs(arr - edge))] = edge
        P = np.empty((ny + 1, nx + 1, 3))
        F = np.array([[bare(x, y) for x in xs] for y in ys])
        hole = lambda x, y: x0 < x < x1 and y0 < y < y1
        keep = np.array([[F[j:j + 2, i:i + 2].mean() < 0 and not hole((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) and not (abs(xs[i] + xs[i + 1]) / 2 < .85) for i in range(nx)] for j in range(ny)])
        gy, gx = np.gradient(F, ys, xs)
        used = np.zeros((ny + 1, nx + 1), bool); free = np.zeros_like(used)
        for j in range(ny):
            for i in range(nx):
                (used if keep[j, i] else free)[j:j + 2, i:i + 2] = True
        verts, index = [], {}
        depth = []
        for j, y in enumerate(ys):
            for i, x in enumerate(xs):
                px, py = x, y
                if used[j, i] and free[j, i] and not (x0 - .01 <= x <= x1 + .01 and y0 - .01 <= y <= y1 + .01):
                    g = gx[j, i] ** 2 + gy[j, i] ** 2
                    k = np.clip(-F[j, i] / max(g, 1e-3), -.05, .05)
                    px, py = x + np.clip(gx[j, i] * k, -.035, .035), y + np.clip(gy[j, i] * k, -.035, .035)
                z = MINZ + .02 + .014 * mnoise.fractal(Vector((x * 1.1, y * 1.1, 7)), 1, 2, 2)
                index[j, i] = len(verts); verts.append((px, py, z))
        faces, uvs, borders = [], [], {}
        for j in range(ny):
            for i in range(nx):
                if not keep[j, i]:
                    continue
                q = [index[j, i], index[j, i + 1], index[j + 1, i + 1], index[j + 1, i]]
                faces.append(q); uvs += [(verts[k][0] / 1.5, verts[k][1] / 1.5) for k in q]
                for a, b in zip(q, q[1:] + q[:1]):
                    if (b, a) in borders:
                        del borders[b, a]
                    else:
                        borders[a, b] = 1
        # Where it broke, the plaster shows its thickness.
        back = {}
        for a, b in borders:
            for k in (a, b):
                if k not in back:
                    back[k] = len(verts); verts.append((verts[k][0], verts[k][1], verts[k][2] - .045))
            faces.append((b, a, back[a], back[b])); u = verts[a][0] / 1.5, verts[a][1] / 1.5; w = verts[b][0] / 1.5, verts[b][1] / 1.5
            uvs += [w, u, (u[0], u[1] + .03), (w[0], w[1] + .03)]
        p = Piece(verts, faces, uvs, V([1.0, .97, .92]))
        q = p.v
        wave = noise3(q, 1.6, 3, 5)
        p.tint(.62 + .38 * ramp(q[:, 1] + wave * .35, .1, 1.1))
        p.tint(1 - .42 * ramp(q[:, 1] + wave * .5, 2.7, 3.5))
        smoke = ramp(np.abs(q[:, 0]) + wave * .3, 2.0, 1.1) * ramp(q[:, 1] + wave * .4, 1.2, 2.2)
        p.tint(1 - .45 * smoke).tint(1 + wave[:, None] * V([.12, .11, .1]))
        S.add('plaster', p)

    face(-3.2, 3.2, 106, 58)
    face(MINX, -3.2, 14, 20)
    face(3.2, MAXX, 14, 20)
    # Rubble behind: only where it can be seen.
    y = 0
    for y0_, y1_ in rows(0, H, .13, .24):
        x = MINX
        while x < MAXX:
            w = R.uniform(.16, .4)
            cx, cy = x + w / 2, (y0_ + y1_) / 2
            seen = max(bare(cx + a * w / 2, cy + b * (y1_ - y0_) / 2) for a in (-1, 0, 1) for b in (-1, 0, 1)) > -.12
            if seen and abs(cx) > 1.05 and not (x0 - .1 < cx < x1 + .1 and y0 < cy < y1):
                out = .05 if cy < .3 else -.012
                p = stone((w - .016, y1_ - y0_ - .016, .16), (cx, cy, MINZ + out - .08 + R.uniform(-.012, .012)), (0, R.uniform(-.03, .03), R.uniform(-.04, .04)), cull=.07)
                p.tint(.55 + .45 * ramp(p.v[:, 1], 0, .3))
            x += w
    for a, b, c, e in ((MINX, x0 - .02, 0, H), (x1 + .02, MAXX, 0, H), (x0 - .02, x1 + .02, 0, y0 - .02), (x0 - .02, x1 + .02, y1 + .02, H)):
        mortar((b - a, e - c, .04), ((a + b) / 2, (c + e) / 2, MINZ - .065), skip='budlr')
    window(x0, x1, y0, y1)


def window(x0, x1, y0, y1):
    wx, wy, ww, wh = WINDOW
    inner = (wx - ww / 2, wx + ww / 2, wy - wh / 2, wy + wh / 2)
    back = MINZ - .27
    # The deep, splayed opening.
    corners_a = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    corners_b = [(inner[0], inner[2]), (inner[1], inner[2]), (inner[1], inner[3]), (inner[0], inner[3])]
    for k in range(1, 4):
        a0, a1, b0, b1 = corners_a[k], corners_a[(k + 1) % 4], corners_b[k], corners_b[(k + 1) % 4]
        p = sheet(8, 5, lambda s, t: (mix(mix(a0[0], a1[0], s), mix(b0[0], b1[0], s), t), mix(mix(a0[1], a1[1], s), mix(b0[1], b1[1], s), t), mix(MINZ + .02, back, t)),
                  lambda s, t: (s * .55 + k * .3, t * .2 + k * .41))
        p.rough(.008, 7, 2, k).tint(V([1.02, .99, .95]) * .92)
        S.add('plaster', p)
    stone((x1 - x0 + .16, .085, .42), (wx, y0 - .038, MINZ - .1), radius=.022, jag=.007, skip='db', seed=77, step=.06)
    beam((x1 - x0 + .34, .15, .1), (wx, y1 + .072, MINZ + .018), jag=.01, step=.09, radius=.02, shade=.95)
    # Frame, lead and panes.
    f, z = .052, back + .03
    for x in (inner[0] + f / 2, inner[1] - f / 2):
        beam((f, wh, .06), (x, wy, z), along='y', jag=.003, radius=.008, step=.1, shade=.72)
    for y in (inner[2] + f / 2, inner[3] - f / 2):
        beam((ww - 2 * f, f, .06), (wx, y, z), jag=.003, radius=.008, step=.1, shade=.72)
    a0, a1, b0, b1 = inner[0] + f, inner[1] - f, inner[2] + f, inner[3] - f
    dx, dy = (a1 - a0) / 4, (b1 - b0) / 5

    def inside(poly):
        """Cuts a diamond to the frame."""
        for axis, limit, sign in ((0, a0, 1), (0, a1, -1), (1, b0, 1), (1, b1, -1)):
            out = []
            for p, q in zip(poly, poly[1:] + poly[:1]):
                dp, dq = sign * (p[axis] - limit), sign * (q[axis] - limit)
                if dp >= 0:
                    out.append(p)
                if dp * dq < 0:
                    out.append(tuple(np.array(p) + (np.array(q) - np.array(p)) * dp / (dp - dq)))
            poly = out
            if len(poly) < 3:
                return []
        return poly

    for j in range(-1, 12):
        for i in range(-1, 6):
            cx, cy = a0 + (i + (.5 if j % 2 else 0)) * dx, b0 + j * dy / 2
            poly = inside([(cx - dx / 2, cy), (cx, cy - dy / 2), (cx + dx / 2, cy), (cx, cy + dy / 2)])
            if len(poly) < 3:
                continue
            ox, oy = R.uniform(-.05, .05), R.uniform(-.035, .035)
            tx, ty = R.uniform(-.09, .09), R.uniform(-.09, .09)
            uv = [((p[0] - a0) / (a1 - a0) * .9 + .05 + ox, (p[1] - b0) / (b1 - b0) * .9 + .05 + oy) for p in poly]
            S.add('pane', Piece([(p[0], p[1], z + (p[0] - cx) * tx + (p[1] - cy) * ty) for p in poly], [tuple(range(len(poly)))], uv, V([1, 1, 1]) * R.uniform(.8, 1.08)))
            for p, q in ((poly[0], poly[1]), (poly[1], poly[2])):
                if abs(p[0] - q[0]) > .01 and abs(p[1] - q[1]) > .01:
                    S.add('iron', tube([(*p, z + .003), (*q, z + .003)], .0042, 6, .2, steps=1, cap=False).tint(.9))
    for y in (b0 + (b1 - b0) * .33, b0 + (b1 - b0) * .67):
        S.add('iron', tube([(a0 - .01, y, z + .014), (a1 + .01, y, z + .014)], .0055, 8, .2, steps=2).tint(.8))
    return


def frame():
    """Posts, rails and the ceiling."""
    for x in (-3.0, 2.86):
        beam((.2, H, .16), (x, H / 2, MINZ + .06), along='y', jag=.014, step=.14, radius=.026)
    beam((1.6, .17, .13), (-2.12, 2.64, MINZ + .05), jag=.012, step=.14, radius=.022)
    beam((1.5, .17, .13), (2.08, 2.64, MINZ + .05), jag=.012, step=.14, radius=.022)
    for x0, x1 in ((MINX, -3.1), (2.96, MAXX)):
        beam((x1 - x0, .17, .13), ((x0 + x1) / 2, 2.64, MINZ + .05), jag=.012, step=.3, radius=.022)
    for x, d in ((-2.62, 1), (2.5, -1)):
        beam((.13, 1.0, .1), (x, 3.08, MINZ + .06), (0, 0, d * .72), along='y', jag=.01, step=.12, radius=.02, shade=.86)
    for x in (MINX + .06, MAXX - .06):
        beam((.24, H, .24), (x, H / 2, MINZ + .06), along='y', jag=.014, step=.3, radius=.03)
    for z in (-2.35, -.8, .8, 2.4):
        beam((MAXX - MINX, .27, .23), (0, 3.18, z), jag=.02, step=.2 if z < -1 else .45, radius=.036, shade=.9)
    for x in (-2.75, 2.75):
        beam((.24, .2, MAXZ - MINZ), (x, H - .08, 0), along='z', jag=.016, step=.4, radius=.03, shade=.86)
    x = MINX
    while x < MAXX:
        w = min(R.uniform(.24, .36), MAXX - x)
        p = sheet(1, 14, lambda s, t: (x + .004 + s * (w - .008), H + .02 + .006 * mnoise.noise(Vector((x * 3 + s, t * 4, 0))), mix(MINZ, MAXZ, t)), lambda s, t: ((x + s * w) / 1.25 + x * 1.7, t * 6.8 + x * 3.1))
        p.tint(R.uniform(.5, .82) * V([1, .97, .94]))
        S.add('timber', p)
        x += w
    S.add('dark', sheet(1, 1, lambda s, t: (mix(MINX, MAXX, s), H + .05, mix(MINZ, MAXZ, t))).tint(.02))


def cylinder_log(length, r, seed, half=False):
    """A cut log along x, with bark and two sawn ends. half splits it down the middle."""
    q = random.Random(seed)
    sides, arc = (9, .5) if half else (13, 1.0)
    s0 = q.random() * 40

    def at(s, t):
        a = s * math.tau * arc
        k = r * (1 + .1 * mnoise.noise(Vector((math.cos(a) * 1.5 + s0, t * 3, math.sin(a) * 1.5))) + .035 * mnoise.noise(Vector((math.cos(a) * 6 + s0, t * 14, math.sin(a) * 6))))
        return ((t - .5) * length, math.sin(a) * k, math.cos(a) * k)

    m = max(4, round(length / .09))
    bark = sheet(sides, m, at, lambda s, t: (s * (1 if half else 2), t * length / .26), closed_u=not half)
    if bark.normals()[len(bark.v) // 2].dot(bark.v[len(bark.v) // 2] * V([0, 1, 1])) < 0:
        bark.flip()
    bark.tint(q.uniform(.8, 1.25))
    out = [('bark', bark)]
    for e, end in ((0, -1), (1, 1)):
        ring = [at(i / sides, e) for i in range(sides + (1 if half else 0))]
        verts = ring + [((e - .5) * length, 0, 0)]
        n = len(verts) - 1
        faces, uv = [], []
        for i in range(n if not half else n - 1):
            j = (i + 1) % n
            f = (n, i, j) if end > 0 else (n, j, i)
            for k in f:
                y, z = verts[k][1] / r, verts[k][2] / r
                uv.append((.5 + z * .42, .5 + y * .42))
            faces.append(f)
        cap = Piece(verts, faces, uv, V([1, .96, .9]) * q.uniform(.75, 1.1))
        nn = cap.normals()[-1]
        if nn[0] * end < 0:
            cap.flip()
        out.append(('sawn', cap))
    if half:
        flat = sheet(m, 2, lambda s, t: ((s - .5) * length, .004 * mnoise.noise(Vector((s * 8, t * 3, s0))), (t - .5) * 2 * r * .98), lambda s, t: (t * .16 + s0, s * length / 1.2))
        if flat.normals()[4][1] > 0:
            flat.flip()
        out.append(('table', flat.tint(V([1.25, 1.12, .95]))))
    return out


def lay_log(scene, length, r, at, turn, seed, half=False):
    for m, p in cylinder_log(length, r, seed, half):
        scene.add(m, p.move(at, turn))


def table():
    x, z, w, d, top = TABLE
    widths = [.29, .25, .275]
    k = z - d / 2
    for i, b in enumerate(widths):
        p = block((w + R.uniform(-.015, .015), .056, b - .005), .009, .06, .95, 'd', 30 + i, .0035)
        p.move((x + R.uniform(-.006, .006), top - .028 + R.uniform(-.002, .002), k + b / 2)).tint(R.uniform(.86, 1.12))
        p.tint(np.clip(1 + noise3(p.v, 2.4, 3, i) * .3, .72, 1.2))
        S.add('table', p)
        k += b
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = block((.092, top - .056, .092), .012, .1, .95, 'ud', 40 + sx * 3 + sz, .004, along='y')
            p.move((x + sx * (w / 2 - .1), (top - .056) / 2, z + sz * (d / 2 - .1)), (sz * .035, 0, -sx * .03))
            S.add('table', p.tint(.74 + .2 * ramp(p.v[:, 1], 0, .3)))
    for sz in (-1, 1):
        S.add('table', block((w - .2, .11, .03), .006, .12, .95, '', 50 + sz, .003).move((x, top - .115, z + sz * (d / 2 - .1))).tint(.72))
    for sx in (-1, 1):
        S.add('table', block((.03, .075, d - .2), .006, .12, .95, '', 60 + sx, .003, along='z').move((x + sx * (w / 2 - .1), .2, z)).tint(.66))
    S.add('table', block((w - .2, .07, .032), .006, .12, .95, '', 66, .003).move((x, .2, z)).tint(.66))
    # Firewood underneath, stacked by someone in a hurry.
    for row, count in enumerate((7, 6, 4)):
        for i in range(count):
            r = R.uniform(.052, .078)
            lay_log(S, R.uniform(.5, .6), r, (x - .47 + i * .148 + row * .07 + R.uniform(-.012, .012), .068 + row * .118 + R.uniform(-.004, .012), z + R.uniform(-.05, .06)), (0, math.pi / 2 + R.uniform(-.07, .07), 0), R.randrange(9999), R.random() < .3)


def take(model, *parts, tris=None, sheet_name='props'):
    """A Poly Haven prop as a piece: standing at the origin, its picture moved to its place in the shared sheet."""
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{ORIGINALS}/{model}/{model}.gltf')
    fresh = [o for o in bpy.data.objects if o not in known]
    cx, cy, side = cell_of(sheet_name, model)
    bpy.context.view_layer.update()
    out = []
    for o in fresh:
        if o.type != 'MESH' or (parts and not any(o.name.startswith(n) for n in parts)):
            continue
        mesh = o.data
        count = sum(len(p.vertices) - 2 for p in mesh.polygons)
        if tris and count > tris:
            m = o.modifiers.new('less', 'DECIMATE'); m.ratio = tris / count
            mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        n = len(mesh.vertices)
        co = np.empty(n * 3); mesh.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3) @ np.array(o.matrix_world)[:3, :3].T + np.array(o.matrix_world)[:3, 3]
        uv = np.empty(len(mesh.loops) * 2); mesh.uv_layers[0].data.foreach_get('uv', uv)
        uv = np.clip(uv.reshape(-1, 2), .003, .997)
        uv = (uv + V([cx, side - 1 - cy])) / side
        out.append(Piece(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), [tuple(p.vertices) for p in mesh.polygons], uv))
    for o in fresh:
        bpy.data.objects.remove(o)
    p = join(out)
    low, high = p.v.min(0), p.v.max(0)
    p.v -= V([(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2])
    return p


def put(p, at, turn=(0, 0, 0), scale=1.0, shade=1.0, material='props'):
    return S.add(material, p.copy().move(at, turn, (scale,) * 3).tint(shade))


def rope(points, r, material='sackcloth', turns=24, steps=None, scene=None):
    """Three strands, twisted."""
    p = tube(points, r * .62, 5, .1, steps or len(points) * 6, cap=False)
    for k in range(3):
        line = V([p.v[i * 5:(i + 1) * 5].mean(0) for i in range(len(p.v) // 5)])
        tang = np.gradient(line, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
        side = np.cross(tang, V([.31, .87, .39])); side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-6)
        up = np.cross(tang, side)
        a = np.linspace(0, turns * math.tau, len(line)) + k * math.tau / 3
        (scene or S).add(material, tube(line + (side * np.cos(a)[:, None] + up * np.sin(a)[:, None]) * r * .5, r * .56, 4, .06, len(line) - 1, cap=False).tint(V([.92, .86, .74])))


def candle(at, height, r=.021, seed=1, dish=True, scene=None):
    """Wax that has been running for hours. The wick ends at `at`."""
    x, y, z = at
    q = random.Random(seed)
    base = y - .012 - height
    runs = [(q.random() * math.tau, q.uniform(.25, 1), q.uniform(.004, .0085), q.uniform(.14, .26)) for _ in range(11)]
    profile = [(r * 1.35, 0), (r * 1.2, .006), (r * 1.06, .02)] + [(r * (1.03 - .06 * t), height * t) for t in np.linspace(.12, .96, 18)] + [(r * .93, height), (r * .8, height + .0015), (r * .5, height - .004), (.0004, height - .005)]
    p = lathe(profile, 44, .25)
    ang = np.arctan2(p.v[:, 2], p.v[:, 0]); h = p.v[:, 1] / height
    rad = np.hypot(p.v[:, 0], p.v[:, 2])
    extra = np.zeros(len(ang))
    for a, low, thick, wide in runs:
        near = np.exp(-(np.angle(np.exp(1j * (ang - a))) / wide) ** 2)
        tail = ramp(h, 1 - low - .04, 1 - low + .02)
        blob = np.exp(-((h - (1 - low)) / .035) ** 2) * .7
        extra += near * (tail + blob) * thick * (rad > r * .85)
    p.v[:, [0, 2]] *= (1 + extra / np.maximum(rad, 1e-4))[:, None]
    p.move((x, base, z)).tint(V([1, .93, .78]))
    S.add('wax', p)
    S.add('wax', tube([(x, y - .02, z), (x + .001, y - .006, z), (x + .003, y + .004, z + .001)], .0014, 5, .2).tint(.03))
    pool = lathe([(r * 2.3, 0), (r * 2.1, .003), (r * 1.2, .007), (.0004, .008)], 26, .3, seed, .5)
    S.add('wax', pool.move((x, base - .001, z)).tint(V([1, .93, .78])))
    if dish:
        S.add('copper', lathe(smooth_profile([(.02, 0), (.05, .001), (.066, .012), (.07, .021), (.067, .021), (.055, .008), (.0004, .006)], 18), 36, .2).move((x, base - .007, z)).tint(V([1.05, 1.1, .8])))
        S.add('copper', tube([(x + .068, base + .01, z), (x + .1, base + .016, z), (x + .106, base - .001, z), (x + .072, base - .0, z)], .0035, 7, .2).tint(V([1.05, 1.1, .8])))


def jar(at, r, h, tint, seed, lid=True, label=None, turn=0.0):
    """Stoneware, thrown by hand, tied with linen."""
    q = random.Random(seed)
    b, s = q.uniform(.68, .85), q.uniform(.5, .75)
    p = lathe(smooth_profile([(r * b * .96, 0), (r * b, .004), (r, h * (.35 + q.random() * .2)), (r * .97, h * .7), (r * s, h * .9), (r * s * 1.02, h * .955), (r * s * 1.1, h), (r * s * .9, h), (r * s * .85, h * .9)], 26), 40, .5, seed, .025)
    p.uv += q.random()
    glaze = ramp(p.v[:, 1] + noise3(p.v, 9, 2, seed) * .03, h * .3, h * .42)[:, None]
    S.add('clay', p.move((at[0], at[1], at[2]), (0, turn, 0)).tint(V(tint) * (.72 + .28 * glaze)))
    widest = float(np.hypot(p.v[:, 0] - at[0], p.v[:, 2] - at[2])[np.abs(p.v[:, 1] - at[1] - h * .42) < h * .22].max())
    if lid:
        cr = r * s * 1.16
        n = q.randrange(9, 14)

        def cloth(s_, t):
            a = -s_ * math.tau
            fold = math.sin(a * n + q.random() * .0 + seed) * .5 + mnoise.noise(Vector((math.cos(a) * 2 + seed, math.sin(a) * 2, t))) * .8
            if t < .4:
                k, y = t / .4 * cr, h + .006 - (t / .4) ** 4 * .004
            elif t < .62:
                k, y = cr * (1 + .02 * fold), h + .002 - (t - .4) / .22 * h * .07
            else:
                u = (t - .62) / .38
                k, y = cr * (.98 + u * (.3 + .16 * fold)), h * .93 - u * r * (.32 + .14 * fold)
            return (math.cos(a) * k, y, math.sin(a) * k)

        p = sheet(44, 13, cloth, lambda s_, t: (.5 + math.cos(s_ * math.tau) * t * cr * 2.4, .5 + math.sin(s_ * math.tau) * t * cr * 2.4), closed_u=True)
        S.add('linen', p.flip().move(at).tint(V([1, .94, .84]) * q.uniform(.7, 1.05)))
        for k in range(2):
            rope([(at[0] + math.cos(a) * cr * 1.05, at[1] + h * (.93 + .012 * k), at[2] + math.sin(a) * cr * 1.05) for a in np.linspace(0, math.tau, 13)], .0026, turns=16, steps=32)
    if label is not None:
        paper(label, (.062, .046), (at[0], at[1] + h * .42, at[2]), turn, widest + .0016)


def paper(cell, size, at, turn, around=None, tilt=.04, sag=0.0):
    """A label. cell picks its picture on the paper sheet, around bends it to a jar."""
    u0, v0 = .5 + (cell % 2) * .25, 1 - (cell // 2 + 1) * .25
    w, h = size

    def at_(s, t):
        a, y = (s - .5) * w, (t - .5) * h
        x_, y_ = a * math.cos(tilt) - y * math.sin(tilt), a * math.sin(tilt) + y * math.cos(tilt)
        curl = .003 * max(0, abs(s - .5) * 2 - .8) * 5 * (t > .7)
        if around:
            return (math.sin(x_ / around) * (around + curl), y_, math.cos(x_ / around) * (around + curl))
        return (x_, y_, curl)

    S.add('paper', sheet(10, 4, at_, lambda s, t: (u0 + .012 + s * .226, v0 + .02 + t * .21)).move(at, (0, turn, 0)))


GLASS = []


def bottle(profile, at, fill, colour, seed, cork=True, label=None, turn=0.0, tint=(.75, .9, .8)):
    """Thick, uneven glass. The liquid inside ends in a flat top that climbs a little at the wall."""
    outer = smooth_profile(profile, 34)
    p = lathe(outer, 40, None, seed, .018)
    S.add('glass', p.move(at).tint(V(tint)))
    pts = V(outer); wall_ = .0045
    top = fill * pts[-1][1]
    inner = [(max(r - wall_, .0005), max(y, .007)) for r, y in outer if y < top and r > wall_]
    r_top = inner[-1][0]
    inner += [(r_top, top + .002), (r_top * .93, top), (.0004, top - .0005)]
    S.add('liquid', lathe([(.0004, .006)] + inner, 32, None).move(at).tint(V(colour)))
    if cork:
        r, h = pts[-1][0] * .84, pts[-1][1]
        c = block((r * 1.85, .036, r * 1.85), r * .8, .008, .1, '', seed, .0012).move((at[0], at[1] + h + .004, at[2]), (.05, seed, .06))
        S.add('table', c.tint(V([1.5, 1.35, 1.05])))
    if label is not None:
        k = max(r for r, _ in profile)
        paper(label, (.05, .037), (at[0], at[1] + profile[len(profile) // 2 - 1][1], at[2]), turn, k * 1.03)


def book(size, at, turn, tint, seed, stand=False):
    """Leather over boards, raised bands on the spine, pages that are not quite even. Lies flat, spine to -x, or stands with its spine to the room."""
    w, h, d = size
    t = .005

    def lay(p):
        if stand:
            p.v = np.stack([-p.v[:, 1], p.v[:, 2] + d / 2, -p.v[:, 0]], 1)
        return p.move(at, turn)
    for y in (t / 2, h - t / 2):
        S.add('leather', lay(block((w, t, d), .002, .05, .4, '', seed + int(y * 1000), .0007).move((0, y, 0))).tint(V(tint)))
    spine = sheet(8, 14, lambda s, u: (-w / 2 - math.sin(s * math.pi) * h * (.22 + .07 * (abs((u * 5) % 1 - .5) < .1)), h * s, (u - .5) * d), lambda s, u: (s * .2, u * d / .4))
    S.add('leather', lay(spine).tint(V(tint) * .9))
    S.add('paper', lay(block((w - .012, h - 2 * t, d - .012), .001, .05, .9, 'ud' if not stand else 'd', seed).move((.003, h / 2, 0))).tint(V([1, .95, .84]) * .86))
    fix = S.parts['paper'][-1]
    fix.uv = np.mod(fix.uv * V([.02, 3]), 1) * V([.05, .04]) + V([.0, .955])


def herbs(at, length, seed, kind='nettle_plant', count=9, spread=.3, tint=(1, 1, 1), tie=True):
    """Stems tied at the top, hanging head down."""
    q = random.Random(seed)
    names = {'nettle_plant': ['nettle_plant_tall_a', 'nettle_plant_tall_b'], 'flower_heliophila': ['flower_heliophila_small'], 'celandine_01': ['celandine_01_a', 'celandine_01_b'], 'weed_plant_02': ['weed_plant_02_c']}[kind]
    if kind not in PLANTS:
        PLANTS[kind] = [take(kind, n, tris=900, sheet_name='herbs') for n in names]
    for i in range(count):
        p = PLANTS[kind][i % len(names)].copy()
        k = length / (p.v[:, 1].max() + 1e-6) * q.uniform(.75, 1.1)
        p.v[:, [0, 2]] *= .75
        p.move((0, 0, 0), (0, q.random() * 6.3, 0), (k,) * 3)
        p.v[:, 1] *= -1; p.flip()
        a, lean = i / count * math.tau + q.random(), q.uniform(.3, 1) * spread
        p.move((at[0] + math.cos(a) * .008, at[1] + .012, at[2] + math.sin(a) * .008), (math.sin(a) * -lean, 0, math.cos(a) * lean))
        S.add('herbs', p.tint(V(tint) * q.uniform(.6, 1.05)))
    for i in range(count * 2):
        a = i * 2.4
        S.add('timber', tube([(at[0] + math.cos(a) * .012, at[1] - .03, at[2] + math.sin(a) * .012), (at[0] + math.cos(a) * .007, at[1], at[2] + math.sin(a) * .007), (at[0] + math.cos(a) * .016, at[1] + q.uniform(.04, .09), at[2] + math.sin(a) * .016)], .0021, 4, .2, 4).tint(V([1.5, 1.5, 1.0])))
    if tie:
        for k in range(3):
            S.add('sackcloth', tube([(at[0] + math.cos(b) * .0135, at[1] - .006 + k * .005, at[2] + math.sin(b) * .0135) for b in np.linspace(0, math.tau, 9)], .003, 5, .05, 16, cap=False))


PLANTS = {}


def table_things():
    x, z, w, d, top = TABLE
    y = top + .001
    jug = take('ceramic_vase_04', tris=3200)
    put(jug, (-2.71, y, -4.0), (0, 2.3, 0), .95)
    jar((-2.46, y, -4.02), .072, .165, (.62, .46, .34), 5, label=4, turn=.12)
    jar((-2.28, y, -4.06), .052, .125, (.5, .55, .5), 9, label=5, turn=-.18)
    bottle([(.0004, .006), (.04, .0), (.046, .012), (.045, .11), (.038, .142), (.016, .172), (.0145, .222), (.019, .226), (.019, .238), (.0135, .238)], (-2.12, y, -3.99), .5, (.42, .035, .02), 3, label=6, turn=.1, tint=(.6, .78, .62))
    bottle([(.0004, .006), (.03, .0), (.05, .016), (.056, .046), (.044, .08), (.016, .102), (.0135, .138), (.018, .143), (.018, .15), (.0125, .15)], (-1.99, y, -3.9), .45, (.07, .2, .3), 8, tint=(.8, .92, .92))
    candle((-1.76, y + .19, -3.97), .16, .022, 4)
    # The board, with what was being cut.
    board = take('wooden_cutting_board', tris=1400)
    put(board, (-2.5, y, -3.64), (0, .16, 0), .84, V([.9, .86, .8]))
    put(take('fish_knife', tris=900), (-2.38, y + .034, -3.58), (math.pi / 2, .5, 0), 1.0)
    ginger = take('food_ginger_01', tris=1500)
    put(ginger, (-2.6, y + .046, -3.66), (math.pi / 2, .7, 0), .3, V([.95, .86, .7]))
    for i, (a, b, s) in enumerate(((-2.49, -3.7, .5), (-2.465, -3.665, .36), (-2.51, -3.64, .3))):
        S.add('clay', lathe([(.0004, 0), (.013 * s * 2, 0), (.0135 * s * 2, .003), (.0004, .0032)], 14, .2, i, .2).move((a, y + .036, b), (.05 * i, i, 0)).tint(V([1.05, .9, .6])))
    bowl = take('wooden_bowl_02', tris=2200)
    put(bowl, (-2.1, y, -3.66), (0, 1.2, 0), 1.25, V([.72, .7, .7]))
    for i in range(34):
        a, r = R.random() * 6.3, math.sqrt(R.random()) * .044
        p = block((.017, .015, .017), .0074, .006, .1, '', i, .0006).move((-2.1 + math.cos(a) * r, y + .046 + (.044 - r) * .22 + R.random() * .006, -3.66 + math.sin(a) * r), (R.random(), R.random(), 0))
        S.add('clay', p.tint(V([.42, .1, .1]) * R.uniform(.6, 1.3)))
    # A loose page under the bowl's edge, and a cork that rolled away.
    page = sheet(14, 16, lambda s, t: ((s - .5) * .17, .002 + .02 * max(0, s - .72) ** 1.6 * 4 + .012 * max(0, .25 - t) ** 1.4 * 6 + .0012 * math.sin(s * 9 + t * 4), (.5 - t) * .22), lambda s, t: (.03 + s * .45, .51 + t * .46))
    S.add('paper', page.move((-1.83, y, -3.735), (0, -.2, 0)))
    S.add('table', block((.03, .024, .024), .009, .008, .1, '', 9, .001).move((-1.98, y + .012, -3.5), (0, .7, 0)).tint(V([1.5, 1.35, 1.05])))
    book((.19, .046, .25), (-2.73, y, -3.63), (0, .22, 0), (.52, .2, .14), 3)
    book((.17, .035, .225), (-2.725, y + .046, -3.64), (0, -.12, 0), (.34, .42, .36), 8)
    drape()


def drape():
    """A linen cloth, dropped over the front edge of the table."""
    x, z, w, d, top = TABLE
    edge, flat, length = z - d / 2 + .815 + .007, .2, .47

    def at(s, t):
        run = t * length + .05 * (s - .5)
        fold = math.sin(s * 15.5 + 1.1 * mnoise.noise(Vector((s * 3, t * 2, 4)))) + .5 * mnoise.noise(Vector((s * 9, t * 4, 8)))
        side = -1.98 + s * .33 + .05 * (t - .3)
        if run < flat:
            rise = .0035 + .010 * max(0, mnoise.noise(Vector((s * 5, t * 9, 2)))) + .004 * max(0, fold) * (run / flat)
            return (side, top + .002 + rise, edge - (flat - run))
        down = run - flat
        bend = min(1, down / .02)
        k = min(1, down / .16)
        return (side + .008 * k * math.cos(s * 15.5), top + .0055 + .004 * max(0, fold) - down * (.25 + .75 * bend), edge + .008 * bend + k * (.014 + .015 * fold))

    cloth = sheet(46, 40, at, lambda s, t: (s * 1.3, t * 1.8))
    if cloth.normals()[100][1] < 0:
        cloth.flip()
    under = cloth.copy().flip()
    under.v = under.v - cloth.normals() * .0018
    hem = 1 - .25 * (np.abs(((np.arange(len(cloth.v)) % 47) / 46) - .5) > .47)
    S.add('linen', cloth.tint(V([1, .95, .86]) * .95).tint(hem)); S.add('linen', under.tint(V([1, .95, .86]) * .7))


def shelf():
    """Over the table: five jars, no two alike."""
    y, z = 1.62, -4.11
    beam((1.16, .042, .25), (-2.24, y, z), jag=.004, step=.09, radius=.008, shade=1.25)
    for x in (-2.68, -1.82):
        beam((.05, .16, .2), (x, y - .1, z - .015), along='y', jag=.004, step=.07, radius=.012, shade=.9)
    y += .022
    jar((-2.68, y, -4.1), .062, .19, (.42, .3, .22), 12, label=0, turn=.08)
    jar((-2.52, y, -4.13), .05, .115, (.68, .62, .5), 13, lid=False)
    bottle([(.0004, .006), (.036, .0), (.042, .01), (.041, .13), (.034, .155), (.013, .178), (.012, .21), (.016, .214), (.016, .224), (.011, .224)], (-2.39, y, -4.09), .72, (.5, .3, .05), 21, label=7, turn=-.05, tint=(.72, .82, .6))
    vase = take('ceramic_vase_02', tris=2600)
    put(vase, (-2.2, y, -4.11), (0, 1, 0), .62)
    book((.13, .04, .19), (-2.0, y, -4.12), (0, 0, 0), (.3, .34, .42), 31, stand=True)
    book((.12, .032, .175), (-1.925, y + .004, -4.12), (0, 0, .2), (.5, .34, .16), 32, stand=True)
    jar((-1.8, y, -4.12), .058, .13, (.36, .4, .36), 17, label=2, turn=-.12)


def mantel_things():
    y = 1.921
    book((.2, .05, .26), (-1.16, y, -3.06), (0, 1.35, 0), (.42, .16, .12), 41)
    jar((-1.42, y, -3.05), .066, .15, (.5, .4, .3), 43, label=1, turn=.15)
    goblet = take('brass_goblets', 'brass_goblet_01', tris=1800)
    put(goblet, (-.86, y, -3.05), (0, .4, 0), .62, V([.8, .72, .6]))
    put(take('yellow_onion', tris=700), (-.7, y, -3.0), (0, 0, 1.2), .9, V([.8, .75, .7]))
    jar((.62, y, -3.08), .054, .1, (.62, .56, .46), 47, lid=False)
    bottle([(.0004, .006), (.034, .0), (.04, .012), (.043, .06), (.03, .1), (.012, .125), (.011, .165), (.015, .168), (.015, .177), (.0105, .177)], (.78, y, -3.03), .55, (.12, .24, .06), 23, tint=(.8, .9, .8))
    candle((1.02, y + .21, -3.03), .185, .023, 14)
    candle((1.13, y + .11, -3.08), .09, .024, 15, dish=False)
    # Iron hooks along the beam, and what hangs from them.
    for x in (-1.44, -1.2, 1.12, 1.4):
        S.add('iron', tube([(x, 1.66, -2.94), (x, 1.635, -2.925), (x, 1.61, -2.91), (x, 1.605, -2.89), (x, 1.62, -2.878)], .0038, 7, .1))
    herbs((-1.44, 1.56, -2.89), .3, 3, 'nettle_plant', 9, .22, (.9, .8, .6))
    herbs((-1.2, 1.57, -2.89), .24, 5, 'flower_heliophila', 5, .26, (.8, .7, .75))
    x = 1.4
    S.add('copper', tube([(x, 1.61, -2.885), (x, 1.5, -2.89), (x, 1.32, -2.9), (x, 1.22, -2.885)], .0045, 7, .2))
    S.add('copper', lathe(smooth_profile([(.0004, 0), (.03, .008), (.047, .034), (.049, .044), (.046, .044), (.028, .012), (.0004, .005)], 16), 26, .2).move((x, 1.185, -2.862), (.25, 0, 0)))
    pan = take('brass_pan_01', tris=2200)
    p = put(pan, (0, 0, 0), (0, 0, 0), .9, V([1.0, .72, .55]))
    # Hung by the handle, its bowl toward the wall.
    p.v = p.v @ V([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
    p.move((0, 0, 0), (0, 0, math.pi))
    p.move((1.12, 1.6 - p.v[:, 1].max(), -2.925))


def side_things():
    """East of the hearth: a barrel with a bucket on it, a besom, a coil of rope."""
    barrel = take('wine_barrel_01', tris=5200)
    put(barrel, (2.02, 0, -3.74), (0, .5, 0), 1.0, V([.9, .86, .82]))
    bucket = take('wooden_bucket_01', tris=3400)
    put(bucket, (1.98, .872, -3.74), (0, .9, 0), .92, V([.86, .84, .84]))
    S.add('liquid', sheet(24, 3, lambda s, t: (1.98 + math.cos(-s * math.tau) * .135 * t, 1.09, -3.74 + math.sin(-s * math.tau) * .135 * t), closed_u=True).flip().tint(V([.05, .08, .09])))
    # The besom: twigs round a pole.
    bx, bz = 2.6, -4.0
    pole = [(bx + .02, .3, bz + .1), (bx + .035, .8, bz + .03), (bx + .05, 1.5, bz - .08)]
    S.add('timber', tube(pole, lambda t: .0135 - .002 * t, 9, 1.0, 10).tint(V([1.5, 1.35, 1.1])))
    for i in range(70):
        a, r = R.random() * 6.3, math.sqrt(R.random())
        e = (bx + math.cos(a) * .095 * r, .012 + R.random() * .05, bz + .13 + math.sin(a) * .06 * r)
        m = (bx + .012 + math.cos(a) * .05 * r, .24, bz + .11 + math.sin(a) * .035 * r)
        t = (bx + .02 + math.cos(a) * .026 * r, .47 + R.random() * .03, bz + .085 + math.sin(a) * .024 * r)
        S.add('timber', tube([t, m, e], lambda u: .0034 - .002 * u, 4, .3, 5, cap=False).tint(V([1.35, 1.15, .85]) * R.uniform(.6, 1.2)))
    for y in (.36, .39, .425):
        S.add('sackcloth', tube([(bx + .017 + math.cos(b) * .034, y, bz + .092 + math.sin(b) * .031) for b in np.linspace(0, math.tau, 11)], .0042, 5, .05, 20, cap=False))
    # Rope on a peg in the post.
    S.add('timber', tube([(2.86, 1.66, MINZ + .1), (2.86, 1.675, MINZ + .23)], .012, 8, .5).tint(1.2))
    for k in range(5):
        a0 = R.uniform(-.1, .1)
        rope([(2.86 + math.cos(b) * (.1 + .006 * k) + a0 * .1, 1.53 + math.sin(b) * (.155 + .008 * k) - .01 * k, MINZ + .165 + .013 * math.sin(k * 2.3) + .006 * k) for b in np.linspace(math.pi / 2, math.pi / 2 + math.tau, 17)], .0085, turns=16, steps=64)
    # On the sill.
    wx, wy, ww, wh = WINDOW
    sill = wy - wh / 2 - .05 + .006
    bottle([(.0004, .006), (.028, .0), (.046, .02), (.05, .05), (.036, .084), (.014, .104), (.012, .15), (.016, .154), (.016, .163), (.011, .163)], (wx + .2, sill, MINZ - .08), .4, (.05, .16, .13), 33, tint=(.62, .85, .8))
    jar((wx - .21, sill, MINZ - .07), .048, .085, (.6, .4, .28), 51, lid=False)
    celandine = take('celandine_01', 'celandine_01_a', tris=700, sheet_name='herbs')
    put(celandine, (wx - .21, sill + .07, MINZ - .07), (0, 1, 0), .8, 1.0, 'herbs')


def garlic():
    """A plait of garlic on the post by the table."""
    gx, gz = -3.0, MINZ + .19
    S.add('timber', tube([(gx, 2.2, gz - .07), (gx, 2.215, gz + .03)], .01, 8, .5))
    rope([(gx, 2.2, gz), (gx + .006, 1.9, gz + .004), (gx - .004, 1.62, gz)], .008, turns=16)
    for i in range(11):
        a = i * 2.2
        y = 2.1 - i * .045
        k = R.uniform(.85, 1.15)
        p = lathe(smooth_profile([(.0004, 0), (.018, .002), (.03, .016), (.027, .032), (.012, .046), (.006, .062), (.005, .075)], 16), 24, .3)
        ang = np.arctan2(p.v[:, 2], p.v[:, 0])
        p.v[:, [0, 2]] *= (1 + .07 * np.cos(ang * 7))[:, None]
        p.move((gx + math.cos(a) * .026, y, gz + .016 + abs(math.sin(a)) * .022), (math.sin(a) * .9 + math.pi * .86, 0, math.cos(a) * -.7), (k,) * 3)
        S.add('linen', p.tint(V([1.25, 1.17, 1.05]) * R.uniform(.8, 1.0)))


def hearth_things():
    x, z, rim, r = POT
    # The pot: cast and hammered, thick at the lip, blackened below.
    shape = smooth_profile([(.0004, .553), (.14, .56), (.27, .6), (.37, .68), (.424, .79), (.416, .88), (.39, .925), (.386, .938), (.41, .962), (.428, .974), (.43, .984), (.42, .99)], 46)
    inner = smooth_profile([(.42, .99), (.398, .984), (.372, .955), (.366, .93), (.392, .87), (.398, .79), (.346, .69), (.25, .622), (.13, .59), (.0004, .584)], 34)
    p = lathe(shape + inner[1:], 88, .42, 2, .006).move((x, 0, z))
    p.tint(.42 + .58 * ramp(p.v[:, 1] + noise3(p.v, 5, 3, 1) * .06, .62, .86))
    S.add('iron', p)
    for s in (-1, 1):
        S.add('iron', block((.05, .05, .075), .012, .012, .3, '', 5 + s, .002).move((x + s * .432, .905, z)))
        S.add('iron', tube([(x + s * (.45 + math.sin(a) * .02), .9 - math.cos(a) * .001 - (1 - math.cos(a)) * .042, z + math.sin(a) * .052) for a in np.linspace(0, math.tau, 13)], .0085, 9, .2, 34, cap=False))
    # The bail lies back against the rim.
    S.add('iron', tube([(x + math.cos(a) * .462, .915 + math.sin(a) * .03, z - math.sin(a) * .44) for a in np.linspace(0, math.pi, 17)], .009, 9, .2, 60))
    # Trivet.
    S.add('iron', tube([(x + math.cos(a) * .335, .585, z + math.sin(a) * .335) for a in np.linspace(0, math.tau, 25)], .015, 9, .3, 60, cap=False).tint(.7))
    for a in (.5, 2.6, 4.7):
        c, s = math.cos(a), math.sin(a)
        S.add('iron', tube([(x + c * .33, .6, z + s * .33), (x + c * .39, .48, z + s * .39), (x + c * .42, .3, z + s * .42), (x + c * .47, SLAB + .012, z + s * .47), (x + c * .53, SLAB + .006, z + s * .53)], lambda t: .0145 + .006 * (t > .9), 9, .3, 18).tint(.6))
    # Ash, deep in the middle, with charred ends in it.
    ash = sheet(48, 16, lambda s, t: ((lambda a, q: (x + math.cos(a) * q * .66, SLAB - .006 + .012 * mnoise.noise(Vector((math.cos(a) * q * 9, math.sin(a) * q * 9, 1))) + .08 * max(0, 1 - q) ** .9 * (1 - math.exp(-q * 4) * .3) + .013 * mnoise.fractal(Vector((math.cos(a) * q * 5, math.sin(a) * q * 5, 2)), 1, 2, 4), z + math.sin(a) * q * .56))(-s * math.tau, t * (1 + .16 * mnoise.noise(Vector((math.cos(s * math.tau) * 2, math.sin(s * math.tau) * 2, 5)))))),
                lambda s, t: (.5 + math.cos(s * math.tau) * t * .9, .5 + math.sin(s * math.tau) * t * .9), closed_u=True)
    ash.flip() if ash.normals()[60][1] < 0 else None
    q = np.hypot((ash.v[:, 0] - x) / .66, (ash.v[:, 2] - z) / .56)
    S.add('ash', ash.tint(V([1.15, 1.1, 1.06]) * .58).tint(.35 + .75 * ramp(q, .25, .6)).tint(1 - .78 * ramp(q, .72, 1.0)))
    for i in range(16):
        a, q = R.random() * 6.3, R.uniform(.34, .62)
        p = block((R.uniform(.03, .1), R.uniform(.02, .035), R.uniform(.02, .04)), .008, .02, .3, '', i, .006).move((x + math.cos(a) * q, SLAB + .03, z + math.sin(a) * q * .84), (0, R.random() * 6, R.uniform(-.2, .2)))
        S.add('ash', p.tint(.16))
    # Kindling in a basket, an axe, tongs and a poker on the slab.
    basket = take('wicker_basket_02', 'wicker_basket_02_base', tris=8000)
    put(basket, (-1.2, SLAB + .004, -2.76), (0, .4, 0), 1.35, V([.8, .74, .68]))
    twigs = take('dry_branches_medium_01', 'dry_branches_medium_01_c', tris=700)
    for i in range(8):
        a = i * 2.4
        p = twigs.copy(); p.v = p.v - p.v.mean(0)
        p.v = p.v @ V([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
        S.add('props', p.move((-1.2 + math.cos(a) * .055, SLAB + .27, -2.76 + math.sin(a) * .055), (math.sin(a) * .25, i, -math.cos(a) * .25), (.55, .55, .55)).tint(R.uniform(.7, 1.1)))
    for i, (tx, bend) in enumerate(((1.12, .0), (1.24, .01))):
        S.add('iron', tube([(tx, SLAB + .01, -2.86 + .05 * i), (tx + .01, .6, -2.96 + .03 * i), (tx + .015, 1.06, -3.06)], .0075, 7, .3, 8).tint(.9))
        S.add('iron', tube([(tx + .015 + math.cos(a) * .026, 1.09 + math.sin(a) * .03, -3.065) for a in np.linspace(-1.57, 4.71, 11)], .006, 7, .3, 22, cap=False).tint(.9))
    axe = take('wooden_axe_03', tris=1600)
    put(axe, (-1.62, .02, -3.24), (.2, 1.7, .0), 1.0, V([.9, .88, .86]))


def webs():
    def web(at, a, b, size):
        at, a, b = V(at), V(a, float), V(b, float)
        sag = np.cross(a, b)
        S.add('web', sheet(6, 6, lambda s, t: at + a * s * size + b * t * size + sag * (.05 * math.sin(s * 3.1) * math.sin(t * 3.1)), lambda s, t: (s, 1 - t)))
    web((-2.9, H - .02, MINZ + .06), (1, 0, .25), (0, -1, .12), .5)
    wx, wy, ww, wh = WINDOW
    web((wx - ww / 2 - .04, wy + wh / 2 + .02, MINZ - .06), (1, 0, -.1), (0, -1, 0), .3)
    web((1.42, 2.5, -3.45), (.8, 0, -.6), (0, -1, 0), .34)


def bellows():
    """The outline of the bellows, and a board cut to it."""
    # The bellows: two boards, a leather bag between them, a brass nose.
    out = [(0, -.17), (.09, -.15), (.148, -.06), (.152, .04), (.118, .15), (.055, .25), (.03, .3)]
    side = V(smooth_profile([(a, b) for a, b in out], 26))
    ring = np.vstack([side, (side * V([-1, 1]))[::-1][1:-1]])
    n = len(ring)

    def board(y, th, seed):
        lay = [(ring * .97, y), (ring, y + .003), (ring, y + th - .003), (ring * .97, y + th)]
        verts = [(a, h, -b) for shape, h in lay for a, b in shape] + [(0, y, -.05), (0, y + th, -.05)]
        faces, uv = [], []
        for k in range(3):
            for i in range(n):
                j = (i + 1) % n
                f = (k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i)
                faces.append(f); uv += [(verts[q][0] / .95 + seed, verts[q][2] / .95 + verts[q][1]) for q in f]
        for i in range(n):
            j = (i + 1) % n
            for f in ((4 * n, j, i), (4 * n + 1, 3 * n + i, 3 * n + j)):
                faces.append(f); uv += [(verts[q][0] / .95 + seed, verts[q][2] / .95) for q in f]
        p = Piece(verts, faces, uv).tint(V([1.05, .98, .9]))
        return p
    return board, ring


def moving():
    """Logs and bellows, each round its own origin: the game moves them."""
    log = Scene()
    lay_log(log, .52, .053, (0, 0, 0), (0, 0, 0), 5)
    for name, pieces in log.parts.items():
        for p in pieces:
            p.tint(V([.5, .45, .42]) if name == 'bark' else V([.6, .5, .42]))
    board, ring = bellows()
    base, lid, bag = Scene(), Scene(), Scene()
    b = board(0, .016, .1); base.add('table', b.flip() if b.normals()[-1][1] < 0 else b)
    base.add('table', block((.04, .016, .15), .007, .02, .5, '', 3, .001, along='z').move((0, .008, .235)))
    base.add('copper', tube([(0, .02, -.28), (0, .02, -.38), (0, .016, -.47)], lambda t: .02 - .011 * t, 14, .2, 6).tint(V([1.05, 1.1, .8])))
    b = board(0, .016, .4); lid.add('table', b.flip() if b.normals()[-1][1] < 0 else b)
    lid.add('table', block((.04, .016, .15), .007, .02, .5, '', 4, .001, along='z').move((0, .008, .235)))
    for a, c in ((.0, .06), (.05, .02), (-.05, .02)):
        lid.add('iron', lathe([(.006, 0), (.005, .003), (.0004, .004)], 9, .1).move((a, .016, c)))
    n = len(ring)
    pleats = sheet(n, 8, lambda s, t: ((lambda q, k: (q[0] * k, t, -q[1] * k))(ring[round(s * n) % n], .965 - .085 * abs(math.sin(t * math.pi * 2)))), lambda s, t: (s * 4, t * .35), closed_u=True)
    bag.add('leather', pleats.tint(V([.9, .75, .65])))
    if pleats.normals()[n * 4 + 8].dot(pleats.v[n * 4 + 8] * V([1, 0, 1])) < 0:
        pleats.flip()
    return {'log': log, 'bellows_base': base, 'bellows_lid': lid, 'bellows_bag': bag}


def build():
    fireplace(); mantel(); planks(); wall(); frame(); table(); table_things(); shelf()
    mantel_things(); side_things(); garlic(); hearth_things(); webs()
    return S.build(), {name: {k: o for k, o in scene.build().items()} for name, scene in moving().items()}
