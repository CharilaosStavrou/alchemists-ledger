"""
Modelling helpers for the workshop, run inside Blender.

Everything is written in the game's own space: +x east, +y up, +z south, one unit is one metre.
Pieces are collected per material and turned into one mesh each, so a material costs one draw call.
"""
import math, random
import bpy
import numpy as np
from mathutils import noise as mnoise, Vector

V = np.array


def noise3(p, scale=1.0, octaves=3, seed=0.0):
    """Fractal noise, about -1..1, for an (n, 3) array."""
    out = np.empty(len(p))
    for i, (x, y, z) in enumerate(np.asarray(p) * scale + seed * 17.31):
        out[i] = mnoise.fractal(Vector((x, y, z)), 1.0, 2.0, octaves, noise_basis='PERLIN_ORIGINAL')
    return out


def rot(rx=0.0, ry=0.0, rz=0.0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    X = V([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = V([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = V([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z


class Piece:
    """Vertices, faces, one uv per face corner and one colour per vertex."""

    def __init__(self, verts, faces, uvs, colour=None):
        self.v = np.asarray(verts, float).reshape(-1, 3)
        self.f = [tuple(f) for f in faces]
        self.uv = np.asarray(uvs, float).reshape(-1, 2)
        self.c = np.ones((len(self.v), 3)) if colour is None else np.broadcast_to(np.asarray(colour, float), (len(self.v), 3)).copy()

    def move(self, at=(0, 0, 0), turn=(0, 0, 0), scale=(1, 1, 1)):
        self.v = (self.v * V(scale, float)) @ rot(*turn).T + V(at, float)
        if np.prod(scale) < 0:
            self.flip()
        return self

    def flip(self):
        at, uv, faces = 0, [], []
        for f in self.f:
            uv.append(self.uv[at:at + len(f)][::-1])
            faces.append(f[::-1])
            at += len(f)
        self.f, self.uv = faces, np.concatenate(uv)
        return self

    def tint(self, k):
        k = np.asarray(k, float)
        self.c = self.c * (k[:, None] if k.ndim == 1 and len(k) == len(self.v) and len(k) != 3 else k)
        return self

    def rough(self, amount, scale=6.0, octaves=3, seed=0.0):
        """Pushes the surface in and out along its own normals."""
        self.v = self.v + self.normals() * (noise3(self.v, scale, octaves, seed) * amount)[:, None]
        return self

    def normals(self):
        n = np.zeros_like(self.v)
        for f in self.f:
            a, b, c = self.v[f[0]], self.v[f[1]], self.v[f[2]]
            k = np.cross(b - a, c - a)
            for i in f:
                n[i] += k
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def keep(self, which):
        """Drops faces, and the vertices only they used."""
        at, uv, faces = 0, [], []
        for f, ok in zip(self.f, which):
            if ok:
                faces.append(f); uv.append(self.uv[at:at + len(f)])
            at += len(f)
        used = sorted({i for f in faces for i in f})
        new = {i: n for n, i in enumerate(used)}
        self.v, self.c, self.f, self.uv = self.v[used], self.c[used], [tuple(new[i] for i in f) for f in faces], np.concatenate(uv)
        return self

    def shift_uv(self, du, dv):
        self.uv = self.uv + V([du, dv])
        return self

    def copy(self):
        return Piece(self.v.copy(), self.f, self.uv.copy(), self.c.copy())


def join(pieces):
    v, f, uv, c, n = [], [], [], [], 0
    for p in pieces:
        v.append(p.v); uv.append(p.uv); c.append(p.c)
        f += [tuple(i + n for i in face) for face in p.f]
        n += len(p.v)
    return Piece(np.concatenate(v), f, np.concatenate(uv), np.concatenate(c))


def sheet(nu, nv, at, uv=lambda s, t: (s, t), closed_u=False, keep=None):
    """A grid of quads. at(s, t) gives the place, s and t run 0..1."""
    cols = nu if closed_u else nu + 1
    verts = [at(i / nu, j / nv) for j in range(nv + 1) for i in range(cols)]
    faces, uvs = [], []
    for j in range(nv):
        for i in range(nu):
            if keep and not keep((i + .5) / nu, (j + .5) / nv):
                continue
            a, b = j * cols + i, j * cols + (i + 1) % cols
            faces.append((a, b, b + cols, a + cols))
            uvs += [uv(i / nu, j / nv), uv((i + 1) / nu, j / nv), uv((i + 1) / nu, (j + 1) / nv), uv(i / nu, (j + 1) / nv)]
    return Piece(verts, faces, uvs)


def block(size, radius=0.02, step=0.06, tile=1.0, skip='', seed=None, jag=0.0, along='x', round_noise=0.0):
    """
    A box with soft, uneven edges. skip leaves faces out: any of 'l r d u b f' (left right down up back front).
    The texture is laid on every side in real metres. along picks the axis the grain follows.
    """
    r = random.Random(seed)
    w, h, d = size
    radius = min(radius, w * .45, h * .45, d * .45)
    offset = (r.random() * 7, r.random() * 7)
    half = V([w, h, d]) / 2
    index, verts, faces, uvs = {}, [], [], []

    def cuts(length):
        n = max(1, round((length - 2 * radius) / step))
        inner = [-length / 2 + radius + (length - 2 * radius) * i / n for i in range(n + 1)]
        return [-length / 2, -length / 2 + radius * .35] + inner + [length / 2 - radius * .35, length / 2]

    def vert(p):
        inside = np.clip(p, -(half - radius), half - radius)
        out = p - inside
        far = np.linalg.norm(out)
        q = inside + out / far * radius if far > radius else p
        key = tuple(np.round(q, 5))
        if key not in index:
            index[key] = len(verts)
            verts.append(q)
        return index[key]

    # name, fixed axis, sign, and the two axes that run over the face, in an order that looks outward.
    sides = {'r': (0, 1, 2, 1, -1), 'l': (0, -1, 2, 1, 1), 'u': (1, 1, 0, 2, -1), 'd': (1, -1, 0, 2, 1), 'f': (2, 1, 0, 1, 1), 'b': (2, -1, 0, 1, -1)}
    for name, (axis, sign, a, b, turn) in sides.items():
        if name in skip:
            continue
        ca, cb = cuts(size[a]), cuts(size[b])
        for j in range(len(cb) - 1):
            for i in range(len(ca) - 1):
                quad = []
                for (ii, jj) in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                    p = np.zeros(3)
                    p[axis], p[a], p[b] = sign * half[axis], ca[ii], cb[jj]
                    grain = {'x': 0, 'y': 1, 'z': 2}[along]
                    s, t = (ca[ii], cb[jj]) if a == grain or b != grain else (cb[jj], ca[ii])
                    quad.append((vert(p), (s / tile + offset[0] + axis * .37, t / tile + offset[1] + axis * .21)))
                if turn < 0:
                    quad.reverse()
                ids = [q[0] for q in quad]
                if len(set(ids)) < 3:
                    continue
                if len(set(ids)) == 3:
                    seen, slim = set(), []
                    for q in quad:
                        if q[0] not in seen:
                            seen.add(q[0]); slim.append(q)
                    quad = slim
                faces.append([q[0] for q in quad])
                uvs += [q[1] for q in quad]
    piece = Piece(verts, faces, uvs)
    if jag:
        s = r.random() * 50
        piece.rough(jag, 9.0, 3, s)
        piece.v += np.stack([noise3(piece.v, 2.6, 2, s + k) for k in (1, 2, 3)], 1) * jag * .9
    return piece


def lathe(profile, sides=48, tile=None, seed=0, wobble=0.0, close=False, arc=1.0):
    """Turned on a wheel. profile is [(radius, height)] from bottom to top. tile=None stretches one texture round it."""
    pts = V(profile, float)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    n = len(pts) - 1
    girth = 2 * math.pi * max(p[0] for p in profile)

    def at(s, t):
        r, y = pts[round(t * n)]
        a = -s * math.tau * arc
        k = 1 + (wobble * mnoise.noise(Vector((math.cos(a) * 1.3 + seed, y * 6, math.sin(a) * 1.3))) if wobble else 0)
        return (math.cos(a) * r * k, y, math.sin(a) * r * k)

    def uv(s, t):
        j = round(t * n)
        return (s * (max(1, round(girth / tile)) if tile else 1), run[j] / tile if tile else run[j] / run[-1])

    return sheet(sides, n, at, uv, closed_u=arc == 1.0)


def smooth_profile(points, n=40):
    """A soft curve through a few points of a profile."""
    p = V(points, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out, spans = [], len(p) - 1
    lengths = np.linalg.norm(np.diff(p, axis=0), axis=1)
    for k in range(spans):
        m = max(2, round(n * lengths[k] / lengths.sum()))
        for i in range(m):
            t = i / m
            a, b, c, d = q[k], q[k + 1], q[k + 2], q[k + 3]
            v = .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            out.append((max(0.0, v[0]), v[1]))
    out.append(tuple(p[-1]))
    return out


def tube(points, radius, sides=10, tile=0.2, steps=None, closed=False, twist=0.0, cap=True):
    """A round bar bent through points. radius may be a function of 0..1."""
    p = V(points, float)
    m = steps or max(8, len(p) * 6)
    q = np.vstack([p[-1], p, p[0], p[1]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    spans = len(p) if closed else len(p) - 1

    def on(t):
        f = min(t * spans, spans - 1e-6)
        k, u = int(f), f - int(f)
        a, b, c, d = q[k], q[k + 1], q[k + 2], q[k + 3]
        return .5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)

    line = V([on(i / m) for i in range(m + 1)])
    tang = np.gradient(line, axis=0)
    tang /= np.maximum(np.linalg.norm(tang, axis=1, keepdims=True), 1e-9)
    up = V([0, 1, 0]) if abs(tang[0][1]) < .9 else V([1, 0, 0])
    frames = []
    side = np.cross(tang[0], up); side /= np.linalg.norm(side)
    for k in range(m + 1):
        side = side - tang[k] * side.dot(tang[k]); side /= max(np.linalg.norm(side), 1e-9)
        frames.append((side, np.cross(tang[k], side)))
    rad = radius if callable(radius) else (lambda t: radius)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])

    def at(s, t):
        k = round(t * m)
        a = s * math.tau
        x, y = frames[k]
        return line[k] + (x * math.cos(a) + y * math.sin(a)) * rad(t)

    piece = sheet(sides, m, at, lambda s, t: (s + twist * run[round(t * m)], run[round(t * m)] / tile), closed_u=True)
    if cap and not closed:
        n = len(piece.v)
        piece.v = np.vstack([piece.v, line[0], line[-1]]); piece.c = np.ones((len(piece.v), 3))
        extra = []
        for i in range(sides):
            j = (i + 1) % sides
            piece.f.append((n, j, i)); extra += [(.5, .5), (.6, .5), (.5, .6)]
            piece.f.append((n + 1, m * sides + i, m * sides + j)); extra += [(.5, .5), (.6, .5), (.5, .6)]
        piece.uv = np.vstack([piece.uv, extra])
    return piece


class Scene:
    """Everything that will be exported, sorted by material."""

    def __init__(self):
        self.parts = {}

    def add(self, material, piece):
        self.parts.setdefault(material, []).append(piece)
        return piece

    # Soft or woven things have no hard edges, and scanned ones keep theirs in their relief.
    ANGLES = {'props': 100, 'props2': 100, 'furniture': 62, 'herbs': 180, 'sackcloth': 180, 'linen': 180, 'fur': 180, 'web': 180}

    def build(self, angle=48):
        out = {}
        for name, pieces in self.parts.items():
            for q in pieces:           # pictures repeat, so whole turns can go: small numbers are stored small
                q.uv = q.uv - np.floor(q.uv.min(0) + 1e-6)
            p = join(pieces)
            mesh = bpy.data.meshes.new(name)
            v = np.stack([p.v[:, 0], -p.v[:, 2], p.v[:, 1]], 1)
            mesh.from_pydata(v.tolist(), [], p.f)
            mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', p.uv.ravel())
            col = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
            col.data.foreach_set('color', np.hstack([np.clip(p.c, 0, 1), np.ones((len(p.c), 1))]).ravel())
            mesh.validate()
            obj = bpy.data.objects.new(name, mesh)
            bpy.context.scene.collection.objects.link(obj)
            mesh.shade_smooth()
            mesh.set_sharp_from_angle(angle=math.radians(self.ANGLES.get(name, angle)))
            out[name] = obj
        return out


def triangles(objs):
    return {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in objs}
