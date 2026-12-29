"""
What every villager needs: reading a MakeHuman person into game space, sewing on them, strands of hair, and movement.
Used by smith.py, inside Blender with MPFB installed. character.py was written before it and carries its own copy of the first half.
Call begin(rig) first: from then on `M.bones` is the list of bones that weights refer to.
"""
import glob, math, os, re
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from kit import Piece, V, join, mnoise, noise3, sheet, tube

MH, UAL = os.environ['MAKEHUMAN'], os.environ['ANIMATIONS']
one = lambda pattern: sorted(glob.glob(f'{MH}/{pattern}'))[0]


class M:
    rig = None
    bones = []


def begin(rig):
    M.rig, M.bones = rig, [b.name for b in rig.data.bones]


class Skin:
    """A mesh in game space (the person faces +z here) with its weights."""

    def __init__(self, o, keep=None):
        for m in o.modifiers:
            if m.type == 'ARMATURE' or m.type == 'MASK' and m.name.startswith('Delete'):
                m.show_viewport = False
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = bpy.data.meshes.new_from_object(e)
        n = len(mesh.vertices)
        co = np.empty(n * 3); mesh.vertices.foreach_get('co', co)
        w = np.array(o.matrix_world)
        co = co.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3]
        self.v = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
        names = [g.name for g in o.vertex_groups]
        self.w = np.zeros((n, len(M.bones)))
        for i, v in enumerate(mesh.vertices):
            for g in v.groups:
                if names[g.group] in M.bones:
                    self.w[i, M.bones.index(names[g.group])] += g.weight
        uv = np.empty(len(mesh.loops) * 2); mesh.uv_layers[0].data.foreach_get('uv', uv)
        self.p = Piece(self.v, [tuple(p.vertices) for p in mesh.polygons], uv.reshape(-1, 2))

    def only(self, vertex_ok, whole=True):
        p = self.p
        test = all if whole else any
        which = [test(vertex_ok[i] for i in f) for f in p.f]
        used = sorted({i for f, ok in zip(p.f, which) if ok for i in f})
        p.keep(which)
        self.w = self.w[used]
        return self

    def group(self, pattern):
        return self.w[:, [i for i, b in enumerate(M.bones) if re.fullmatch(pattern, b)]].sum(1)

    def parts(self):
        """A number for every vertex: which loose part it belongs to."""
        n = len(self.p.v)
        parent = list(range(n))

        def find(a):
            while parent[a] != a:
                parent[a] = parent[parent[a]]; a = parent[a]
            return a
        for f in self.p.f:
            for i in f[1:]:
                parent[find(i)] = find(f[0])
        return np.array([find(i) for i in range(n)])

    def copy(self):
        s = Skin.__new__(Skin); s.p = self.p.copy(); s.w = self.w.copy()
        return s


def follow(piece, source, soft=6):
    """Weights for a new piece, taken from the nearest points of what it lies on."""
    s = Skin.__new__(Skin); s.p = piece
    s.w = np.zeros((len(piece.v), len(M.bones)))
    for i, v in enumerate(getattr(piece, 'at', piece.v)):
        d = np.linalg.norm(source.p.v - v, axis=1)
        near = np.argpartition(d, soft)[:soft]
        k = 1 / (d[near] + .004)
        s.w[i] = (source.w[near] * k[:, None]).sum(0) / k.sum()
    return s


def rigid(piece, bone):
    s = Skin.__new__(Skin); s.p = piece
    s.w = np.zeros((len(piece.v), len(M.bones))); s.w[:, M.bones.index(bone)] = 1
    return s


def tree_of(*pieces):
    """What a ray or a stitch can touch."""
    p = join([q.copy() for q in pieces])
    return BVHTree.FromPolygons([tuple(v) for v in p.v], p.f), p


def outside(tree, start, way, far=1.0):
    """The outermost point of a surface, seen from far away along `way` back toward `start`."""
    start, way = Vector(start), Vector(way).normalized()
    hit = tree.ray_cast(start + way * far, -way, far)
    return hit[0] if hit[0] else None


def blurred(a, times, wrap=False):
    """Calms a grid of numbers, rows by columns."""
    for _ in range(times):
        q = np.pad(a, 1, mode='edge')
        if wrap:
            q[1:-1, 0], q[1:-1, -1] = a[:, -1], a[:, 0]
        a = (q[1:-1, 1:-1] * 4 + q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 8
    return a


def sewn_up(pieces):
    """One garment from many pieces. The inside of a cloth moves exactly like its outside, so it never shows through."""
    p = join(pieces)
    p.at = np.concatenate([getattr(q, 'at', q.v) for q in pieces])
    return p


def cloth_of(front, thick, border):
    """Gives a sheet its other side and an edge. border lists the points round it, in order."""
    back = front.copy().flip()
    back.v = back.v - front.normals() * thick
    n = len(front.v)
    faces = [(border[i], border[i - 1], border[i - 1] + n, border[i] + n) for i in range(len(border))]
    uv = np.concatenate([[front_uv[border[i]], front_uv[border[i - 1]], front_uv[border[i - 1]] + V([.004, .004]), front_uv[border[i]] + V([.004, .004])] for front_uv in (point_uv(front),) for i in range(len(border))])
    edge = Piece(np.vstack([front.v, back.v]), faces, uv, np.vstack([front.c, front.c]) * .8)
    back.at, edge.at = front.v.copy(), np.vstack([front.v, front.v])
    return [front, back.tint(.55), edge]


def point_uv(p):
    out, at = np.zeros((len(p.v), 2)), 0
    for f in p.f:
        for k, i in enumerate(f):
            out[i] = p.uv[at + k]
        at += len(f)
    return out


def thread(path, r, tint=(1.7, 1.45, 1.05), move=0.0):
    """A row of stitches: thread that dips into the leather and comes up again."""
    n = len(path) * 4
    p = tube([V(q) + move for q in path], r, 3, .02, n, cap=False)
    dash = np.repeat((np.arange(len(p.v) // 3) % 3 < 2), 3)
    mid = np.repeat(V([p.v[i * 3:(i + 1) * 3].mean(0) for i in range(len(p.v) // 3)]), 3, 0)
    p.v = mid + (p.v - mid) * np.where(dash, 1, .35)[:, None]
    return p.tint(np.where(dash[:, None], V(tint), V([.5, .4, .3])))


# ---------------------------------------------------------------- hair
def strands(roots, normals, ways, lengths, r, wide=(.006, .010), steps=3, bend=.5, tint=(1, 1, 1), box=(0, 0, 1, 1), cells=4, dip=.0015, thin=.45, loose=.10, curl=0.0, root=.55):
    """
    Hair as thin cards, each with many painted strands on it. roots, normals and ways are arrays of points and directions.
    Every card leaves the skin along its way, and falls the farther it goes. box: where its picture lies, u v to u v, split into cells.
    root: how bright a hair is where it leaves the skin, next to its tip.
    Returns the piece, and which root each point belongs to. Give the result to rounded() before it goes to the game.
    """
    v, f, uv, c, who = [], [], [], [], []
    for k, (p, n, d, long_) in enumerate(zip(roots, normals, ways, lengths)):
        d = d / np.linalg.norm(d); n = n / np.linalg.norm(n)
        side = np.cross(d, n); side /= max(np.linalg.norm(side), 1e-6)
        roll = r.uniform(-.7, .7)
        side = side * math.cos(roll) + n * math.sin(roll)
        w = r.uniform(*wide) / 2
        cell, flip = r.integers(cells), r.random() < .5
        t0, t1 = (np.asarray(t, float) for t in (tint if np.ndim(tint) == 2 else (tint, tint)))
        shade = (t0 + (t1 - t0) * r.random()) * r.uniform(.9, 1.1)
        q = p - n * dip
        phase, swing = r.uniform(0, 6.28), curl * r.uniform(.4, 1.2)
        for i in range(steps + 1):
            t = i / steps
            half = w * (1 - thin * t)
            base = len(v)
            for s in (-1, 1):
                v.append(q + side * s * half); c.append(shade * (root + (1 - root) * min(1, t * 1.6))); who.append(k)
            if i:
                a = base - 2
                f.append((a, a + 1, base + 1, base))
                u0, v0, u1, v1 = box
                x0, x1 = u0 + (u1 - u0) * (cell + .02) / cells, u0 + (u1 - u0) * (cell + .98) / cells
                if flip:
                    x0, x1 = x1, x0
                y0, y1 = v1 + (v0 - v1) * (i - 1) / steps, v1 + (v0 - v1) * t
                uv += [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            way = d + V([0, -1, 0]) * bend * t + side * swing * math.sin(phase + t * 5) + r.normal(0, loose, 3)
            q = q + way / np.linalg.norm(way) * long_ / steps
    piece = Piece(v, f, uv, np.array(c))
    return piece, np.array(who)


def rounded(piece, who, roots, normals, middle, much=.55):
    """
    Which way hair faces for the light: not each card its own way, which glitters like metal, but all together like the
    head they grow on. The result goes to the game as normals (see `soft` in the export).
    """
    n = normals[who] * (1 - much)
    away = piece.v - middle; away /= np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-6)
    n = n + away * much
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def flowing(roots, goals, much, hull, middle, r, wide=(.006, .010), steps=6, lift=(.0008, .004), wander=.06, tint=(1, 1, 1), box=(0, 0, 1, 1), cells=6, thin=.25, root=.85):
    """
    Hair that was combed: cards that lie on the head and run over it from their roots toward a goal. much: how much of the way
    each of them goes. hull is what they lie on, middle the middle of the head. Returns the same as strands().
    """
    v, f, uv, c, who = [], [], [], [], []
    t0, t1 = (np.asarray(t, float) for t in (tint if np.ndim(tint) == 2 else (tint, tint)))
    unit = lambda q: q / max(np.linalg.norm(q), 1e-9)
    for k, (p, g, m) in enumerate(zip(roots, goals, much)):
        d0, d1 = unit(p - middle), unit(g - middle)
        side0 = unit(np.cross(d0, d1)); swing, phase = r.normal(0, wander), r.uniform(0, 6.28)
        full = math.acos(np.clip(d0 @ d1, -1, 1)); up = r.uniform(*lift); w = r.uniform(*wide) / 2
        line = []
        for i in range(steps + 1):
            t = i / steps * m
            d = unit(d0 * math.sin((1 - t) * full) + d1 * math.sin(t * full) + side0 * swing * math.sin(t * math.pi) * (1 + .3 * math.sin(phase + t * 6))) if full > 1e-3 else d0
            hit = hull.ray_cast(Vector(middle + d * .4), Vector(-d), .38)
            far = .4 - hit[3] if hit[0] is not None and hit[3] < .35 else (np.linalg.norm(line[-1] - middle) if line else np.linalg.norm(p - middle))
            line.append(middle + d * (far + up * min(1, i / 1.5) - (.0012 if i == 0 else 0)))
        line = V(line); way = np.gradient(line, axis=0)
        cell, flip = r.integers(cells), r.random() < .5
        shade = (t0 + (t1 - t0) * r.random()) * r.uniform(.88, 1.12)
        roll = r.uniform(-.35, .35)
        for i in range(steps + 1):
            t = i / steps; out = unit(line[i] - middle); side = unit(np.cross(way[i], out)); side = side * math.cos(roll) + out * math.sin(roll)
            half = w * (1 - thin * t) * (.30 if i == 0 else 1); base = len(v)      # thin where it leaves the skin, so that the hairline has no steps
            for s in (-1, 1):
                v.append(line[i] + side * s * half); c.append(shade * (root + (1 - root) * min(1, t * 2))); who.append(k)
            if i:
                a = base - 2; f.append((a, a + 1, base + 1, base))
                u0, v0, u1, v1 = box
                x0, x1 = u0 + (u1 - u0) * (cell + .02) / cells, u0 + (u1 - u0) * (cell + .98) / cells
                x0, x1 = (x1, x0) if flip else (x0, x1)
                y0, y1 = v1 + (v0 - v1) * (i - 1) / steps, v1 + (v0 - v1) * t
                uv += [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return Piece(v, f, uv, np.array(c)), np.array(who)


def head_of_hair(head, scalp, least, lift, whorl, middle, tint, r, smooth=5):
    """
    What lies below the single locks: one closed cap, so that no skin shows between them. lift: how far it stands off the skin, one
    number for each point. It is painted with hair that runs away from the whorl, or toward the knot, which looks the same.
    """
    s = head.copy(); ok = scalp > least
    used = np.array(sorted({i for f in s.p.f if all(ok[i] for i in f) for i in f}))
    n = s.p.normals()[used]; s.only(ok)
    p = s.p; k = np.clip((scalp[used] - least) / .35, 0, 1)
    p.v = p.v + n * (lift[used] * k + .0004)[:, None]
    seen = {}
    for f in p.f:
        for i in range(len(f)):
            e = (min(f[i], f[i - 1]), max(f[i], f[i - 1])); seen[e] = seen.get(e, 0) + 1
    rim = np.zeros(len(p.v), bool); rim[[i for e, m in seen.items() if m == 1 for i in e]] = True
    a = np.array(list(seen)); a = np.vstack([a, a[:, ::-1]]); count = np.maximum(np.bincount(a[:, 0], minlength=len(p.v)), 1)
    for _ in range(smooth):
        mean = np.stack([np.bincount(a[:, 0], p.v[a[:, 1], j], len(p.v)) for j in range(3)], 1) / count[:, None]
        p.v = np.where(rim[:, None], p.v, .5 * p.v + .5 * mean)
    axis = V(whorl) - middle; axis /= np.linalg.norm(axis)
    x = np.cross(axis, V([0, 0, 1.0])); x /= np.linalg.norm(x); z = np.cross(axis, x)
    d = p.v - middle; round_ = np.arctan2(d @ x, d @ z); down = np.arccos(np.clip(d @ axis / np.linalg.norm(d, axis=1), -1, 1))
    zig = lambda q: np.abs((q % 2) - 1)
    at = np.stack([.03 + .06 * zig(round_ * 9 / math.pi), .60 + .30 * zig(down * 1.6)], 1)
    p.uv = np.array([at[i] for f in p.f for i in f])
    t0, t1 = V(tint[0]), V(tint[1])
    streak = np.clip(.5 + .9 * noise3(np.stack([np.cos(round_) * 3, np.sin(round_) * 3, down * .5], 1), 3.0, 3, 6), 0, 1)[:, None]
    p.c = (t0 + (t1 - t0) * streak) * r.uniform(.94, 1.06, (len(p.v), 1))
    p.soft = p.normals()
    s.w = rigid(p, 'head').w
    return s


def into_blender(ALL, rig, mine, masks=None, sharp=()):
    """Everything that was sewn becomes an object again, hung on the skeleton. mine: a test for materials whose picture does not repeat."""
    for o in list(bpy.data.objects):
        if o is not rig:
            bpy.data.objects.remove(o)
    made = {}
    for name, (s, material) in ALL.items():
        p = s.p
        if mine(material) and not hasattr(p, 'new_uv') and (p.uv.min() < -.001 or p.uv.max() > 1.001):
            raise SystemExit(f'{name}: its picture does not repeat, but it reaches from {p.uv.min():.2f} to {p.uv.max():.2f}')
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(np.stack([p.v[:, 0], -p.v[:, 2], p.v[:, 1]], 1).tolist(), [], p.f)
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', (p.new_uv if hasattr(p, 'new_uv') else p.uv).ravel())
        if hasattr(p, 'new_uv'):
            mesh.uv_layers.new(name='Old').data.foreach_set('uv', p.uv.ravel())
        mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.hstack([np.clip(p.c, 0, 1), np.ones((len(p.c), 1))]).ravel())
        o = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(o)
        w = s.w.copy(); least = np.sort(w, axis=1)[:, -4][:, None]     # four bones for each point is what the graphics card takes
        w[w < least] = 0; w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
        for b, bone in enumerate(M.bones):
            idx = np.nonzero(w[:, b] > .004)[0]
            if len(idx):
                g = o.vertex_groups.new(name=bone)
                for i in idx:
                    g.add([int(i)], float(w[i, b]), 'REPLACE')
        if getattr(s, 'shapes', None):
            o.shape_key_add(name='Basis', from_mix=False)
            for key, d in s.shapes.items():
                k = o.shape_key_add(name=key, from_mix=False); k.value = 0      # a new shape starts at full strength
                v = p.v + d
                k.data.foreach_set('co', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).ravel())
        mesh.shade_smooth()
        if hasattr(p, 'soft'):
            mesh.normals_split_custom_set_from_vertices(np.stack([p.soft[:, 0], -p.soft[:, 2], p.soft[:, 1]], 1).tolist())
        if name in sharp:
            mesh.set_sharp_from_angle(angle=math.radians(55))
        o.parent = rig; o.modifiers.new('rig', 'ARMATURE').object = rig
        mesh.materials.append(bpy.data.materials.get(material + '!') or bpy.data.materials.new(material + '!'))
        made[name] = o
    for n, m in (masks or {}).items():
        for k, value in m.items():
            made[n].data.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(value, float))
    return made


def skin_pictures(made, out, picture, channels, hide, samples=48):
    """What the skin is painted from: the old picture, the masks (three to a picture), and the shade of the body on itself."""
    scene = bpy.context.scene; scene.render.engine = 'CYCLES'
    parts = ('body/head', 'body/arms')
    for n, o in made.items():
        o.hide_render = hide(n)
    for what in ('skin', *channels, 'ao'):
        im = bpy.data.images.new(what, 2048, 2048, alpha=False, float_buffer=False)
        if what != 'skin':
            im.colorspace_settings.name = 'Non-Color'
        m = bpy.data.materials.new(what); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
        end, tgt = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeTexImage'); tgt.image = im; t.nodes.active = tgt
        if what == 'ao':
            t.links.new(t.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], end.inputs[0])
        else:
            em = t.nodes.new('ShaderNodeEmission'); t.links.new(em.outputs[0], end.inputs[0])
            if what == 'skin':
                uvn, old = t.nodes.new('ShaderNodeUVMap'), t.nodes.new('ShaderNodeTexImage')
                uvn.uv_map = 'Old'; old.image = bpy.data.images.load(picture)
                t.links.new(uvn.outputs[0], old.inputs[0]); t.links.new(old.outputs[0], em.inputs[0])
            else:
                mix = t.nodes.new('ShaderNodeCombineColor')
                for i, k in enumerate(channels[what]):
                    a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = k; t.links.new(a.outputs['Fac'], mix.inputs[i])
                t.links.new(mix.outputs[0], em.inputs[0])
        bpy.ops.object.select_all(action='DESELECT')
        for n in parts:
            o = made[n]; o.data.materials[0] = m; o.select_set(True); bpy.context.view_layer.objects.active = o
            o.data.uv_layers.active = o.data.uv_layers['UVMap']
        scene.cycles.samples = samples if what == 'ao' else 4; scene.render.bake.margin = 14
        if what == 'ao':
            w = scene.world or bpy.data.worlds.new('w'); scene.world = w; w.light_settings.distance = .09
        bpy.ops.object.bake(type='AO' if what == 'ao' else 'EMIT')
        im.filepath_raw = f'{out}/{what}.png'; im.file_format = 'PNG'; im.save()
    for o in made.values():
        o.hide_render = False
    for n in parts:
        d = made[n].data
        d.materials.clear(); d.materials.append(bpy.data.materials.get('skin!') or bpy.data.materials.new('skin!'))
        d.uv_layers.remove(d.uv_layers['Old'])
        for k in {k for ks in channels.values() for k in ks}:
            d.attributes.remove(d.attributes[k])


def leave(rig, file):
    """Out of Blender, with all clips."""
    bpy.ops.export_scene.gltf(filepath=file, export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_attributes=False, export_skins=True, export_morph=True, export_morph_normal=False, export_def_bones=False)


def scatter(p, weight, count, r):
    """count points spread over the faces of a piece, more where weight (one number for each vertex) is high. Returns points, normals, faces."""
    n = p.normals()
    tri, w = [], []
    for f in p.f:
        for i in range(1, len(f) - 1):
            t = (f[0], f[i], f[i + 1])
            tri.append(t); w.append(np.linalg.norm(np.cross(p.v[t[1]] - p.v[t[0]], p.v[t[2]] - p.v[t[0]])) * weight[list(t)].mean())
    tri, w = np.array(tri), np.array(w)
    pick = tri[r.choice(len(tri), count, p=w / w.sum())]
    a, b = r.random(count), r.random(count)
    a, b = np.where(a + b > 1, 1 - a, a), np.where(a + b > 1, 1 - b, b)
    k = np.stack([1 - a - b, a, b], 1)[..., None]
    return (p.v[pick] * k).sum(1), (n[pick] * k).sum(1), pick, k[..., 0]


def hollow(p, others=(), far=.12, rays=48, seed=1):
    """How open the space in front of each point is, 0 to 1: the shade between folds, straps and skin."""
    tree, _ = tree_of(p, *others)
    n = p.normals()
    r = np.random.default_rng(seed)
    d = r.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = np.empty(len(p.v))
    for i, (v, m) in enumerate(zip(p.v, n)):
        way = d + m; way /= np.linalg.norm(way, axis=1, keepdims=True)
        o = Vector(v + m * .0015)
        got = 0.0
        for q in way:
            hit = tree.ray_cast(o, Vector(q), far)
            got += 1 if hit[0] is None else min(1, hit[3] / far) ** .7
        out[i] = got / rays
    return out


# ---------------------------------------------------------------- movement
SIDE = {'L': 'l', 'R': 'r'}
NEXT = {'hand': 'middle_01', 'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot', 'clavicle': 'upperarm'}


def godot(name):
    """The names of the first Quaternius library, in ours."""
    n = name.replace('DEF-', '')
    if n in ('hips', 'neck', 'head'):
        return {'hips': 'pelvis', 'neck': 'neck_01', 'head': 'head'}[n]
    if n.startswith('spine'):
        return f'spine_0{int(n[-1])}'
    m = re.fullmatch(r'(.+?)(?:\.0(\d))?\.([LR])', n)
    if not m:
        return None
    base = {'shoulder': 'clavicle', 'upper_arm': 'upperarm', 'forearm': 'lowerarm', 'shin': 'calf', 'toe': 'ball'}.get(m[1], m[1].replace('f_', ''))
    return f"{base}{'_0' + m[2] if m[2] else ''}_{SIDE[m[3]]}"


def rest_of(arm):
    w = np.array(arm.matrix_world.to_3x3()); w /= np.cbrt(np.linalg.det(w))
    return {b.name: w @ np.array(b.matrix_local.to_3x3()) for b in arm.data.bones}, {b.name: np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}


def child(bone):
    base, side = bone.rsplit('_', 1) if bone[-2:] in ('_l', '_r') else (bone, '')
    if base in NEXT:
        return f'{NEXT[base]}_{side}'
    m = re.fullmatch(r'(index|middle|ring|pinky|thumb)_0([12])', base)
    return f'{m[1]}_0{int(m[2]) + 1}_{side}' if m else None


def between(a, b):
    a, b = Vector(a).normalized(), Vector(b).normalized()
    return np.array(a.rotation_difference(b).to_matrix())


class Mover:
    """Brings clips from the Quaternius libraries onto our skeleton. Every clip becomes a track of its own."""

    def __init__(self, say):
        self.rig, self.say, self.speeds = M.rig, say, {}
        self.rest, self.head = rest_of(self.rig)
        self.order = [b.name for b in self.rig.data.bones]
        self.parent = {b.name: b.parent.name if b.parent else None for b in self.rig.data.bones}

    def bring(self, path, wanted, rename=lambda n: n, change=None):
        """wanted: clip -> (new name, degrees the arms are opened, so that they clear a broad body). change may correct every pose."""
        rig, T_REST, T_HEAD, scene = self.rig, self.rest, self.head, bpy.context.scene
        known, acts = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=path)
        src = next(o for o in bpy.data.objects if o not in known and o.type == 'ARMATURE')
        names = {}
        for b in src.data.bones:
            n = rename(b.name)
            n = 'head' if n == 'Head' else n
            if n in T_REST:
                names[n] = b.name
        s_rest, s_head = rest_of(src)
        ref = {}
        for n in names:
            c_ = child(n)
            ref[n] = T_REST[n]
            if c_ and c_ in names:
                ref[n] = between(T_HEAD[c_] - T_HEAD[n], s_head[names[c_]] - s_head[names[n]]) @ T_REST[n]
        for f in list(names):
            m = re.fullmatch(r'(index|middle|ring|pinky|thumb)_03_([lr])', f)
            if m:       # The last joint of a finger follows the one before it.
                before = f'{m[1]}_02_{m[2]}'
                ref[f] = ref[before] @ T_REST[before].T @ T_REST[f]
        scale_ = T_HEAD['pelvis'][2] / s_head[names['pelvis']][2]
        actions = {a.name: a for a in bpy.data.actions if a not in acts}
        if not src.animation_data:
            src.animation_data_create()
        for t_ in list(src.animation_data.nla_tracks):
            src.animation_data.nla_tracks.remove(t_)
        for clip, (new, open_arms) in wanted.items():
            act = next(a for n, a in actions.items() if n == clip or n.startswith(clip + '_') or n.split('.')[0] == clip)
            src.animation_data.action = act
            if hasattr(src.animation_data, 'action_slot') and act.slots:
                src.animation_data.action_slot = act.slots[0]
            f0, f1 = (int(round(v)) for v in act.frame_range)
            done = bpy.data.actions.new(new)
            rig.animation_data_create(); rig.animation_data.action = done
            feet, last = [], {}
            for f in range(f0, f1 + 1):
                scene.frame_set(f)
                w = np.array(src.matrix_world.to_3x3()); w /= np.cbrt(np.linalg.det(w))
                G = {}
                for n in self.order:
                    p = self.parent[n]
                    base = (G[p] @ T_REST[p].T if p else np.eye(3)) @ T_REST[n]
                    if n in names:
                        now = w @ np.array(src.pose.bones[names[n]].matrix.to_3x3())
                        now /= np.cbrt(np.linalg.det(now))
                        G[n] = now @ s_rest[names[n]].T @ ref[n]
                        side = {'_l': 1, '_r': -1}.get(n[-2:], 0)
                        if open_arms and (n.startswith(('upperarm', 'lowerarm', 'hand')) or re.match('index|middle|ring|pinky|thumb', n)):
                            G[n] = np.array(Matrix.Rotation(-side * math.radians(open_arms), 3, 'Y')) @ G[n]
                    else:
                        G[n] = base
                    if change:
                        G[n] = change(new, n, G[n], (f - f0) / max(1, f1 - f0))
                    pb = rig.pose.bones[n]
                    pb.rotation_mode = 'QUATERNION'
                    q_ = Matrix((base.T @ G[n]).tolist()).to_quaternion()
                    if n in last and q_.dot(last[n]) < 0:
                        q_.negate()
                    last[n] = q_
                    pb.rotation_quaternion = q_
                    pb.keyframe_insert('rotation_quaternion', frame=f - f0)
                at_ = np.array(src.matrix_world @ src.pose.bones[names['pelvis']].head)
                step = (at_ - s_head[names['pelvis']]) * scale_
                pb = rig.pose.bones['pelvis']
                pb.location = Vector(T_REST['pelvis'].T @ step)
                pb.keyframe_insert('location', frame=f - f0)
                feet.append([np.array(src.matrix_world @ src.pose.bones[names[f'foot_{s}']].head) * scale_ for s in 'lr'])
            feet = np.array(feet)
            fps = scene.render.fps
            v = np.diff(feet, axis=0) * fps
            down = feet[:-1, :, 2] < feet[:, :, 2].min() + .03
            speed = float(np.median(v[..., 1][down])) if down.any() else 0
            self.speeds[new] = round(abs(speed), 2)
            self.say(clip, '->', new, f'{(f1 - f0) / fps:.2f} s', f'natural speed {abs(speed):.2f} m/s')
            track = rig.animation_data.nla_tracks.new(); track.name = new
            track.strips.new(new, 0, done)
            rig.animation_data.action = None
        for o in list(bpy.data.objects):
            if o not in known:
                bpy.data.objects.remove(o)
