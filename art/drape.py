"""
Clothes that hang like cloth. A garment is cut to the body, given a little more linen than it needs, and dropped onto the
person in the pose he stands in most of the day. What gravity makes of it is carried back to the pose he was modelled in.
Used inside Blender by smith.py, and meant for every villager after him.

    pose = Pose(rig, 'stand')                        a clip of Mover, at its first frame
    fit(shirt, body, pose, gap)                      pulls the garment to `gap` metres off the skin
    fall(shirt, body, pose, cut, pinned)             lets it fall
"""
import math
import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from kit import join, mnoise, sheet, tube
from people import M, follow


TO_GAME = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)


class Pose:
    """Where every bone has gone, in game space. put() bends points with their weights, back() straightens them again."""

    def __init__(self, rig, clip, at=0.0):
        act = bpy.data.actions[clip]
        rig.animation_data_create()
        tracks = [(t, t.mute) for t in rig.animation_data.nla_tracks]
        for t, _ in tracks:
            t.mute = True
        rig.animation_data.action = act
        if act.slots:
            rig.animation_data.action_slot = act.slots[0]
        bpy.context.scene.frame_set(int(round(act.frame_range[0] + (act.frame_range[1] - act.frame_range[0]) * at)))
        w = np.array(rig.matrix_world)
        self.m = np.zeros((len(M.bones), 4, 4))
        for i, b in enumerate(M.bones):
            now, rest = np.array(rig.pose.bones[b].matrix), np.array(rig.data.bones[b].matrix_local)
            self.m[i] = TO_GAME @ w @ now @ np.linalg.inv(rest) @ np.linalg.inv(w) @ np.linalg.inv(TO_GAME)
        rig.animation_data.action = None
        for t, mute in tracks:
            t.mute = mute
        for b in rig.pose.bones:
            b.matrix_basis.identity()
        bpy.context.view_layer.update()

    def blend(self, w):
        w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
        return np.einsum('nb,bij->nij', w, self.m)

    def put(self, v, w):
        return np.einsum('nij,nj->ni', self.blend(w), np.hstack([v, np.ones((len(v), 1))]))[:, :3]

    def back(self, v, w):
        return np.einsum('nij,nj->ni', np.linalg.inv(self.blend(w)), np.hstack([v, np.ones((len(v), 1))]))[:, :3]


def links(faces, n, edge=()):
    """Neighbours along edges: two arrays, and how many each point has."""
    a = np.array(sorted({(min(f[i], f[i - 1]), max(f[i], f[i - 1])) for f in faces for i in range(len(f))}))
    a = np.vstack([a, a[:, ::-1]])
    if len(edge):                                        # an open edge is evened out along itself, or the sleeves would creep up
        rim = np.zeros(n, bool); rim[edge] = True
        a = a[~rim[a[:, 0]] | rim[a[:, 1]]]
    return a[:, 0], a[:, 1], np.maximum(np.bincount(a[:, 0], minlength=n), 1)


def calm(v, faces, times, much=.5, held=None, edge=()):
    """Smooths a surface. held (0..1 for each point) stays where it is."""
    i, j, count = links(faces, len(v), edge)
    free = 1 if held is None else (1 - held)[:, None]
    for _ in range(times):
        s = np.stack([np.bincount(i, v[j, k], len(v)) for k in range(3)], 1) / count[:, None]
        v = v + (s - v) * much * free
    return v


def finer(skin):
    """Every face becomes four, rounded as Catmull and Clark do it. Weights and pictures come along."""
    p = skin.p
    mesh = bpy.data.meshes.new('t'); mesh.from_pydata(p.v.tolist(), [], p.f)
    mesh.uv_layers.new(name='u').data.foreach_set('uv', p.uv.ravel())
    o = bpy.data.objects.new('t', mesh); bpy.context.scene.collection.objects.link(o)
    used = [b for b in range(skin.w.shape[1]) if skin.w[:, b].max() > 1e-4]
    for b in used:
        a = mesh.attributes.new(f'w{b}', 'FLOAT', 'POINT'); a.data.foreach_set('value', skin.w[:, b].astype(np.float32))
    o.modifiers.new('s', 'SUBSURF').levels = 1
    done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    n = len(done.vertices)
    co = np.empty(n * 3); done.vertices.foreach_get('co', co)
    uv = np.empty(len(done.loops) * 2); done.uv_layers[0].data.foreach_get('uv', uv)
    skin.w = np.zeros((n, skin.w.shape[1]))
    for b in used:
        a = np.empty(n, np.float32); done.attributes[f'w{b}'].data.foreach_get('value', a); skin.w[:, b] = a
    p.v, p.f, p.uv, p.c = co.reshape(-1, 3), [tuple(q.vertices) for q in done.polygons], uv.reshape(-1, 2), np.ones((n, 3))
    bpy.data.objects.remove(o)
    return skin


def cut(skin, at, way, off=True):
    """Shears: takes off everything on the side of a plane that `way` points to. The edge is clean, wherever it runs across the faces. off=False only marks the line."""
    p = skin.p
    mesh = bpy.data.meshes.new('t'); mesh.from_pydata(p.v.tolist(), [], p.f)
    mesh.uv_layers.new(name='u').data.foreach_set('uv', p.uv.ravel())
    used = [b for b in range(skin.w.shape[1]) if skin.w[:, b].max() > 1e-4]
    for b in used:
        mesh.attributes.new(f'w{b}', 'FLOAT', 'POINT').data.foreach_set('value', skin.w[:, b].astype(np.float32))
    b_ = bmesh.new(); b_.from_mesh(mesh)
    bmesh.ops.bisect_plane(b_, geom=[*b_.verts, *b_.edges, *b_.faces], dist=1e-5, plane_co=Vector(at), plane_no=Vector(way), clear_outer=off)
    b_.to_mesh(mesh); b_.free()
    n = len(mesh.vertices); co = np.empty(n * 3); mesh.vertices.foreach_get('co', co)
    uv = np.empty(len(mesh.loops) * 2); mesh.uv_layers[0].data.foreach_get('uv', uv)
    skin.w = np.zeros((n, skin.w.shape[1]))
    for b in used:
        a = np.empty(n, np.float32); mesh.attributes[f'w{b}'].data.foreach_get('value', a); skin.w[:, b] = a
    p.v, p.f, p.uv, p.c = co.reshape(-1, 3), [tuple(q.vertices) for q in mesh.polygons], uv.reshape(-1, 2), np.ones((n, 3))
    bpy.data.meshes.remove(mesh)
    return skin


def sewn(skin, near=.0012):
    """Closes seams: pieces that only lie edge to edge would come apart when they fall."""
    p = skin.p; key = {}; new = np.empty(len(p.v), int); keep = []
    for i, q in enumerate(np.round(p.v / near).astype(int)):
        k = next((key[c] for c in ((q[0] + a, q[1] + b, q[2] + d) for a in (0, -1, 1) for b in (0, -1, 1) for d in (0, -1, 1)) if c in key), None)
        if k is None:
            k = len(keep); key[tuple(q)] = k; keep.append(i)
        new[i] = k
    faces, uv, at, had = [], [], 0, set()
    for f in p.f:
        g = [int(new[i]) for i in f]; c = p.uv[at:at + len(f)]; at += len(f)
        ok = [n for n in range(len(g)) if g[n] != g[n - 1]]
        same = frozenset(g[n] for n in ok)
        if len(ok) > 2 and len(same) == len(ok) and same not in had:
            had.add(same)
            faces.append(tuple(g[n] for n in ok)); uv.append(c[ok])
    p.v, p.c, p.f, p.uv, skin.w = p.v[keep], p.c[keep], faces, np.concatenate(uv), skin.w[keep]
    return skin


def even_weights(s, times):
    """Cloth is one piece: neighbours must not follow different bones, or a raised arm tears it."""
    i, j, count = links(s.p.f, len(s.p.v))
    for _ in range(times):
        w = np.zeros_like(s.w)
        for b in np.nonzero(s.w.max(0) > 1e-4)[0]:
            w[:, b] = np.bincount(i, s.w[j, b], len(s.w)) / count
        s.w = .4 * s.w + .6 * w
    return s


def off_skin(tree, v):
    """For each point: the nearest place on the body, the way out from it, and how far off it the point is."""
    at, out, far = np.empty_like(v), np.empty_like(v), np.empty(len(v))
    for i, q in enumerate(v):
        a, n, _, _ = tree.find_nearest(Vector(q))
        at[i], out[i] = a, n
        far[i] = (q - at[i]).dot(out[i])
    return at, out, far


def fit(garment, body, pose, gap, times=9):
    """
    Pulls a garment to the body, in the pose. gap: how far off the skin it may stand, one number for each point.
    Between the hollows of the body it stays stretched, as cloth does. Leaves the garment posed.
    """
    p = garment.p
    edge = border_of(p)
    p.v = pose.put(p.v, garment.w)
    b = pose.put(body.p.v, body.w)
    tree = BVHTree.FromPolygons([tuple(q) for q in b], body.p.f)
    for k in range(times):
        at, out, far = off_skin(tree, p.v)
        # What is too far comes closer, what is inside comes out. Then the cloth evens itself out.
        want = np.where(far > gap, far + (gap - far) * .55, np.maximum(far, gap * .6))
        p.v = at + out * want[:, None] + (p.v - at - out * far[:, None]) * .92
        if k < times - 1:
            p.v = calm(p.v, p.f, 3, .6, edge=edge)
    at, out, far = off_skin(tree, p.v)
    p.v = p.v + out * np.maximum(gap * .5 - far, 0)[:, None]
    return tree


def fall(garment, body, pose, more, pinned, frames=48, bend=1.2, heavy=.45, rub=18, thick=.004, apart=True, say=print):
    """
    Drops a posed garment onto the posed body. more: how much more linen it was sewn from than it covers now, for each point
    (.15 is 15 % longer and wider). That has to go somewhere, and goes into folds. pinned: 0..1, what is held.
    """
    s = bpy.context.scene
    before = (s.frame_start, s.frame_end, s.frame_current)
    s.frame_start, s.frame_end = 1, frames

    def thing(name, v, f):
        mesh = bpy.data.meshes.new(name); mesh.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], f)
        o = bpy.data.objects.new(name, mesh); s.collection.objects.link(o)
        return o
    wall = thing('wall', pose.put(body.p.v, body.w), body.p.f)
    wall.modifiers.new('c', 'COLLISION')
    wall.collision.thickness_outer, wall.collision.cloth_friction, wall.collision.damping = thick, rub, .6
    cloth = thing('cloth', garment.p.v, garment.p.f)
    most = max(float(more.max()), 1e-3)
    g = cloth.vertex_groups.new(name='less')             # Blender only takes it this way round: 1 stays as it is, 0 grows the most
    for i, w in enumerate(1 - more / most):
        g.add([i], float(w), 'REPLACE')
    g = cloth.vertex_groups.new(name='pin')
    for i, w in enumerate(pinned):
        if w > .01:
            g.add([i], float(w), 'REPLACE')
    m = cloth.modifiers.new('cloth', 'CLOTH'); c = m.settings
    c.vertex_group_shrink, c.shrink_min, c.shrink_max = 'less', -most, 0.0
    c.quality, c.mass, c.air_damping = 7, heavy, 2.0
    c.tension_stiffness = c.compression_stiffness = 28; c.shear_stiffness = 14; c.bending_stiffness = bend; c.bending_damping = .8
    c.tension_damping = c.compression_damping = c.shear_damping = 12
    c.vertex_group_mass, c.pin_stiffness = 'pin', 1.0
    k = m.collision_settings; k.collision_quality, k.distance_min, k.use_self_collision = 4, thick, apart
    k.self_distance_min, k.self_friction = .003, 5
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1):
        s.frame_set(f)
    e = cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()); mesh = e.to_mesh()
    co = np.empty(len(mesh.vertices) * 3); mesh.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    moved = np.linalg.norm(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1) - garment.p.v, axis=1)
    say('cloth moved', f'{moved.mean() * 100:.1f} cm, at most {moved.max() * 100:.1f} cm')
    garment.p.v = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    for o in (wall, cloth):
        bpy.data.objects.remove(o)
    s.frame_start, s.frame_end = before[:2]; s.frame_set(before[2])
    return garment


def round_both_legs(v, wall, below, gap, mid=(0.0, .02)):
    """A skirt does not go between the legs. Everything under `below` is brought out to a line stretched round all of the body at its height."""
    turn = np.linspace(0, 2 * math.pi, 73)[:-1]; ways = np.stack([np.sin(turn), np.cos(turn)], 1)
    out = v.copy()
    for i in np.nonzero(v[:, 1] < below)[0]:
        near = wall[np.abs(wall[:, 1] - max(v[i, 1], .62)) < .03][:, [0, 2]] - mid
        reach = (near @ ways.T).max(0)
        d = v[i, [0, 2]] - mid; r = max(np.linalg.norm(d), 1e-6)
        face = (d / r) @ ways.T
        far = (reach[face > .1] / face[face > .1]).min() + gap
        k = min(1, (below - v[i, 1]) / .10)
        out[i, [0, 2]] = np.array(mid) + d / r * (r + (far - r) * k)
    return out


def border_of(p):
    """The points at the open edges of a piece."""
    seen = {}
    for f in p.f:
        for i in range(len(f)):
            e = (min(f[i], f[i - 1]), max(f[i], f[i - 1])); seen[e] = seen.get(e, 0) + 1
    return sorted({i for e, n in seen.items() if n == 1 for i in e})


def one_skirt(s, top, tall, share=.74, shins=1.0):
    """What hangs below the belt follows both thighs at once, so that it stays one piece of cloth when he walks."""
    v = s.p.v
    low_ = np.clip((top - v[:, 1]) / tall, 0, 1) * (np.abs(v[:, 0]) < .34)
    left = np.clip(v[:, 0] / .36 + .5, 0, 1); left = left * left * (3 - 2 * left)
    shin = (.10 + .30 * np.clip((.05 - v[:, 2]) / .08, 0, 1)) * np.clip((.60 - v[:, 1]) / .3, 0, 1) * shins
    swing = np.zeros_like(s.w)
    for side_, k in (('l', left), ('r', 1 - left)):
        swing[:, M.bones.index(f'thigh_{side_}')] = k * (share - shin); swing[:, M.bones.index(f'calf_{side_}')] = k * shin
    swing[:, M.bones.index('pelvis')] = 1 - share
    s.w = s.w / np.maximum(s.w.sum(1, keepdims=True), 1e-9) * (1 - low_[:, None]) + swing * low_[:, None]


def linen(shirt, trunk, pose, bone_at, waist, say=print, wide=1.3, long=1.0, bend=1.8, cap=.03, apart=True, tall=1.0, roll=True):
    """A shirt of heavy linen, with sleeves pushed up. waist: how high the belt sits. wide: how generously it is cut, long: the same for the sleeves, cap: for the shoulders.
    tall: how tall the person is next to Bram, for whom the heights below were measured. roll: whether the sleeves are turned over, or only hemmed."""
    q = shirt.p.v.copy()
    along = np.full(len(q), -1.0)                        # how far down the arm: 0 at the shoulder, 1 at the elbow, below 0 is the trunk
    for side, sx in (('l', 1), ('r', -1)):
        a, b = bone_at(f'upperarm_{side}'), bone_at(f'lowerarm_{side}')
        w = b - a; mine = q[:, 0] * sx > a[0] * sx - .02
        along = np.where(mine, ((q - a) @ w) / w.dot(w), along)
    sleeve = np.clip(along / .25, 0, 1)
    # It lies on the shoulders and stands off below the chest. The belt holds it at the waist.
    gap = .007 + .012 * np.clip((1.36 * tall - q[:, 1]) / .22, 0, 1) + .010 * sleeve
    gap = np.where((np.abs(q[:, 1] - waist) < .05) & (sleeve < .1), .008, gap)
    gap = np.where((q[:, 1] < waist - .05) & (sleeve < .1), .020 + .05 * np.clip((waist - .05 - q[:, 1]) / .3, 0, 1), gap)
    even_weights(shirt, 14)
    one_skirt(shirt, waist - .085, .25)
    fit(shirt, trunk, pose, gap)
    free_arm = trunk.w[:, [i for i, b in enumerate(M.bones) if b.startswith(('upperarm', 'lowerarm', 'hand', 'clavicle'))]].sum(1) < .2
    shirt.p.v = round_both_legs(shirt.p.v, pose.put(trunk.p.v, trunk.w)[free_arm], waist - .06, .022)
    # Sewn from more linen than the body needs, most of it in the sleeves and above the belt: that is what makes folds.
    more = wide * (cap + (.12 - cap) * np.clip((1.42 * tall - q[:, 1]) / .25, 0, 1)) * (1 - sleeve) * np.where(q[:, 1] < waist, .45, 1) + long * .12 * sleeve
    # The neck, the ends of the sleeves and the belt hold it. The rest is free.
    held = np.zeros(len(q)); held[[i for i in border_of(shirt.p) if q[i, 1] > 1.30 * tall or sleeve[i] > .5]] = 1
    held = np.maximum(held, np.clip(1 - np.abs(q[:, 1] - waist) / .022, 0, 1) * (sleeve < .1))
    fall(shirt, trunk, pose, more, held, bend=bend, apart=apart, say=say)
    shirt.p.v = calm(shirt.p.v, shirt.p.f, 1, .35, held)
    # Three turns of linen where the sleeves are pushed up, and a hem at the neck and below. They follow the edges as those fell.
    extra = []
    for ring in loops(shirt.p):
        v = shirt.p.v[ring]
        arm = sleeve[ring].mean() > .5
        extra.append(rolled(v, trunk, pose) if arm and roll else hem(v, .0042 if q[ring, 1].mean() > waist else .003))
    more_ = follow(join(extra), Posed(shirt), 5)
    for s in (shirt, more_):
        s.p.v = pose.back(s.p.v, s.w)
    shirt.p, shirt.w = join([shirt.p, more_.p]), np.vstack([shirt.w, more_.w])
    say('shirt', len(shirt.p.v), 'points')
    return shirt


class Posed:
    """A garment as it is now, for follow()."""

    def __init__(self, s):
        self.p, self.w = s.p, s.w


def loops(p, least=12):
    """The open edges of a piece, each as a list of points in order. Those of `least` points or fewer are left out."""
    seen = {}
    for f in p.f:
        for i in range(len(f)):
            a, b = f[i - 1], f[i]; seen[(min(a, b), max(a, b))] = seen.get((min(a, b), max(a, b)), 0) + 1
    near = {}
    for (a, b), n in seen.items():
        if n == 1:
            near.setdefault(a, []).append(b); near.setdefault(b, []).append(a)
    out, left = [], set(near)
    while left:
        at = min(left); ring = [at]; left.discard(at)
        while True:
            on = [b for b in near[ring[-1]] if b in left]
            if not on:
                break
            ring.append(on[0]); left.discard(on[0])
        if len(ring) > least:
            out.append(ring)
    return out


def even_ring(v, n, calm_=3):
    """n points at equal steps round a closed line, a little evened out."""
    v = np.vstack([v, v[:1]]); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(v, axis=0), axis=1))])
    t = np.linspace(0, d[-1], n, endpoint=False)
    r = np.stack([np.interp(t, d, v[:, k]) for k in range(3)], 1)
    for _ in range(calm_):
        r = (np.roll(r, 1, 0) + r * 2 + np.roll(r, -1, 0)) / 4
    return r


def hem(v, r, n=64):
    """A narrow roll along an edge. A deep fold needs more points than a neckline."""
    return tube([tuple(q) for q in even_ring(v, n, 1)], r, 6, .05, n, closed=True)


def rolled(v, trunk, pose):
    """A sleeve that was turned over three times: flat rolls, one on the other, none of them quite even."""
    ring = even_ring(v, 34)
    mid = ring.mean(0)
    axis = np.linalg.svd(ring - mid)[2][2]
    up = pose.put(trunk.p.v, trunk.w); up = up[np.linalg.norm(up - mid, axis=1) < .16]
    # The shoulder is where the arm is thicker and higher up.
    axis = axis if axis[1] > 0 else -axis
    out = ring - mid; out -= np.outer(out @ axis, axis); out /= np.linalg.norm(out, axis=1, keepdims=True)
    #          how far up the arm, how far out: in from the inside, round the lower edge, and up over the rolls
    line = np.array([(.020, -.002), (.004, -.001), (-.007, .003), (-.009, .008), (-.004, .0125), (.004, .0135), (.0085, .0115), (.0105, .0145), (.017, .0165), (.0225, .0145), (.025, .0165), (.032, .0170), (.039, .0135), (.042, .007), (.041, .001)])
    L = len(line) - 1

    def at(s, t):
        i, k = round(s * 34) % 34, round(t * L)
        a = s * math.tau
        wave = .0035 * mnoise.noise(Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, mid[0] * 9 + k * .22))) + .0025 * mnoise.noise(Vector((math.cos(a) * 4, math.sin(a) * 4, mid[0] * 5 + k * .5)))
        tip = .010 * mnoise.noise(Vector((math.cos(a) * .8 + 3, math.sin(a) * .8, mid[0] * 7))) * (line[k][0] > .01)
        return ring[i] + axis * (line[k][0] + tip) + out[i] * (line[k][1] + (wave if 1 < k < L else 0))
    c = sheet(34, L, at, lambda s, t: (s * 1.6, t * .5), closed_u=True)
    n = c.normals(); far = c.v - mid; far -= np.outer(far @ axis, axis)
    return c if (n * far).sum(1)[34 * 5:34 * 9].mean() > 0 else c.flip()


def woollen(trousers, legs, pose, waist, boots, say=print, wide=1.0):
    """Trousers of thick wool, held by the belt and tucked into boots at height `boots`. They bag a little over the knee and the boot."""
    q = trousers.p.v.copy()
    gap = .007 + .014 * np.clip((waist - .10 - q[:, 1]) / .20, 0, 1) + .006 * np.exp(-((q[:, 1] - boots - .06) / .05) ** 2)
    gap = np.where(q[:, 1] < boots + .02, .004, gap)
    even_weights(trousers, 6)
    fit(trousers, legs, pose, gap, 7)
    more = wide * (.03 + .07 * np.clip((waist - .12 - q[:, 1]) / .15, 0, 1) + .05 * np.exp(-((q[:, 1] - boots - .07) / .07) ** 2))
    more = np.where(q[:, 1] < boots, 0, more)
    held = np.maximum(np.clip((q[:, 1] - waist + .05) / .02, 0, 1), np.clip((boots + .015 - q[:, 1]) / .02, 0, 1))
    fall(trousers, legs, pose, more, held, frames=36, bend=2.4, heavy=.5, apart=False, say=say)
    trousers.p.v = pose.back(calm(trousers.p.v, trousers.p.f, 1, .35, held), trousers.w)
    say('trousers', len(trousers.p.v), 'points')
    return trousers


def together(*skins):
    """Several skins as one, to fall onto."""
    s = Posed(skins[0]); s.p, s.w = join([q.p for q in skins]), np.vstack([q.w for q in skins])
    return s
