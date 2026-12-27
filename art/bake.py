"""
Bakes the light of the workshop and exports it. usage: bake.py -- <out folder> <map size> <samples>
With REUSE=<folder of an earlier bake> the light map is kept, and only the light on the vertices is baked again.

Light is kept in three separate channels: red for the fire, green for the window, blue for the candles.
The game multiplies each with its own colour and flicker, so the baked light still moves.
Large surfaces share one light map. Small, dense things carry their light on their vertices.
"""
import json, math, os, shutil, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
import bpy
import numpy as np
from mathutils.kdtree import KDTree
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
import room, stage

OUT, SIZE, SAMPLES = sys.argv[sys.argv.index('--') + 1:]
SIZE, SAMPLES = int(SIZE), int(SAMPLES)
MAPPED = ['stone', 'plaster', 'mortar', 'timber', 'floor', 'table', 'ash', 'bark', 'sawn', 'rug']
PAD = max(4, SIZE // 340)            # empty points round every piece, so that light does not run from one to the next
START = time.time()
say = lambda *a: print('BAKE', f'{time.time() - START:4.0f} s', *a, flush=True)
os.makedirs(OUT, exist_ok=True)
fixed, loose = room.build()
for d in loose.values():
    for o in d.values():
        o.hide_render = True
scene = bpy.context.scene
REUSE = os.environ.get('REUSE')


def finer(mesh, limit):
    """Splits long edges, so that light carried on vertices has somewhere to sit."""
    bm = bmesh.new(); bm.from_mesh(mesh)
    for _ in range(4):
        long_ = [e for e in bm.edges if e.calc_length() > limit]
        if not long_:
            break
        bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1, use_grid_fill=True)
    bm.to_mesh(mesh); bm.free()


for name, limit in (('props', .11), ('props2', .11), ('furniture', .17)):
    finer(fixed[name].data, limit)


def corners(mesh):
    n = len(mesh.loops)
    vi = np.empty(n, int); mesh.loops.foreach_get('vertex_index', vi)
    uv = np.empty(n * 2); mesh.uv_layers['UVMap'].data.foreach_get('uv', uv)
    co = np.empty(len(mesh.vertices) * 3); mesh.vertices.foreach_get('co', co)
    start = np.empty(len(mesh.polygons), int); mesh.polygons.foreach_get('loop_start', start)
    count = np.empty(len(mesh.polygons), int); mesh.polygons.foreach_get('loop_total', count)
    return vi, uv.reshape(-1, 2), co.reshape(-1, 3), start, count


def charts(mesh):
    """Which piece of cloth each face belongs to: faces that share an edge in the picture."""
    vi, uv, co, start, count = corners(mesh)
    parent = list(range(len(start)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a

    key = [(int(v), round(float(a), 5), round(float(b), 5)) for v, (a, b) in zip(vi, uv)]
    edges = {}
    for f, (s, n) in enumerate(zip(start, count)):
        for k in range(n):
            e = frozenset((key[s + k], key[s + (k + 1) % n]))
            if e in edges:
                parent[find(f)] = find(edges[e])
            else:
                edges[e] = f
    return np.array([find(f) for f in range(len(start))])


def light_uv():
    """Gives every chart its own place on the light map, larger the closer it is to the hearth."""
    items, meshes = [], {}
    for name in MAPPED:
        mesh = fixed[name].data
        vi, uv, co, start, count = corners(mesh)
        group = charts(mesh)
        loops_of = {}
        for f, g in enumerate(group):
            loops_of.setdefault(g, []).append(f)
        flat = np.zeros((len(vi), 2))
        meshes[name] = flat
        for faces in loops_of.values():
            idx = np.concatenate([np.arange(start[f], start[f] + count[f]) for f in faces])
            # How many metres one step in the picture is, along each of its axes.
            a = np.concatenate([np.arange(start[f], start[f] + count[f]) for f in faces])
            b = np.concatenate([np.roll(np.arange(start[f], start[f] + count[f]), -1) for f in faces])
            du, dp = uv[b] - uv[a], np.linalg.norm(co[vi[b]] - co[vi[a]], axis=1)
            ku = (dp[np.abs(du[:, 0]) > 3 * np.abs(du[:, 1])], np.abs(du[:, 0])[np.abs(du[:, 0]) > 3 * np.abs(du[:, 1])])
            kv = (dp[np.abs(du[:, 1]) > 3 * np.abs(du[:, 0])], np.abs(du[:, 1])[np.abs(du[:, 1]) > 3 * np.abs(du[:, 0])])
            su = ku[0].sum() / max(ku[1].sum(), 1e-9) if len(ku[0]) else 0
            sv = kv[0].sum() / max(kv[1].sum(), 1e-9) if len(kv[0]) else 0
            su, sv = su or sv or 1, sv or su or 1
            p = uv[idx] * [su, sv]
            p -= p.min(0)
            if name == 'floor':      # the sides of the gaps take the light of the edge beside them
                p[:, 1] = np.clip(p[:, 1], p[:, 1].max() * .024, p[:, 1].max() * .976); p[:, 1] -= p[:, 1].min()
            mid = co[vi[idx]].mean(0)
            # Everything is seen from close by somewhere. Only what is high, or low behind other things, gets less.
            weight = 1.0 - .45 * np.clip((mid[2] - 2.3) / .6, 0, 1)
            if name == 'mortar':
                weight *= .3 if (p.max(0) > 2.2).any() else .8       # whole walls of it lie behind the plaster
            elif name in ('bark', 'sawn'):
                weight *= .7
            elif name == 'floor':
                weight *= 1.25
            items.append((name, idx, p, p.max(0), weight))
    global MORTAR_AT, PLASTER_AT
    MORTAR_AT, PLASTER_AT = [], []
    density = 420.0
    while True:
        rects = []
        for i, (_, _, _, size, weight) in enumerate(items):
            w, h = np.maximum(np.ceil(size * weight * density), 1) + 1 + PAD
            turned = h > w
            rects.append((h if turned else w, w if turned else h, i, turned))
        rects.sort(key=lambda r: (-r[1], -r[0]))
        # Shelves, each filled from left to right, taking the first that still has room.
        shelves, top, ok, place = [], 0, True, {}
        for w, h, i, turned in rects:
            for s in shelves:
                if h <= s[1] and s[2] + w <= SIZE:
                    place[i] = (s[2], s[0], turned); s[2] += w
                    break
            else:
                if top + h > SIZE or w > SIZE:
                    ok = False
                    break
                shelves.append([top, h, w]); place[i] = (0, top, turned); top += h
        if ok:
            break
        density *= .97
    for i, (name, idx, p, size, weight) in enumerate(items):
        x, y, turned = place[i]
        q = p * weight * density
        if turned:
            q = q[:, ::-1]
        meshes[name][idx] = (q + [x + PAD / 2 + .5, y + PAD / 2 + .5]) / SIZE
        if name in ('mortar', 'plaster'):
            w_, h_ = np.ceil(q.max(0)).astype(int) + PAD + 1
            (MORTAR_AT if name == 'mortar' else PLASTER_AT).append((int(x), int(y), int(w_), int(h_), idx))
    for name, flat in meshes.items():
        layer = fixed[name].data.uv_layers.new(name='Light')
        layer.data.foreach_set('uv', flat.ravel())
        fixed[name].data.uv_layers.active = layer
    big = sorted(((float(np.prod(size * weight)), name, [round(float(v), 2) for v in size], round(float(weight), 2)) for name, _, _, size, weight in items), reverse=True)
    total = {}
    for area, name, *_ in big:
        total[name] = round(total.get(name, 0) + area, 1)
    say(total, big[:14])
    say(f'{len(items)} charts, {density:.0f} texels per metre at the hearth')


light_uv()

# Plain matt materials: the light that falls on a thing does not depend on how it shines.
paint = {}
for name, o in fixed.items():
    m = stage.material(name)
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    for socket in ('Normal', 'Roughness', 'Metallic'):
        for l in list(b.inputs[socket].links):
            t.links.remove(l)
    b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = 1
    b.inputs['Specular IOR Level'].default_value = 0
    b.inputs['Emission Strength'].default_value = 0; b.inputs['Subsurface Weight'].default_value = 0
    b.inputs['Transmission Weight'].default_value = 0
    if name in ('glass', 'pane', 'web', 'stain'):
        b.inputs['Alpha'].default_value = {'glass': .22}.get(name, 0)
        for l in list(b.inputs['Alpha'].links):
            t.links.remove(l)
    o.data.materials.append(m)
    paint[name] = m
groups = stage.lights(room.CANDLES); stage.tint(groups, False)
scene.render.engine = 'CYCLES'
c = scene.cycles
c.device = 'CPU'; c.max_bounces = 6; c.diffuse_bounces = 5; c.transparent_max_bounces = 12
c.sample_clamp_indirect = 6; c.use_adaptive_sampling = False
bake = scene.render.bake
bake.use_pass_direct = bake.use_pass_indirect = True; bake.use_pass_color = False
bake.margin = PAD; bake.margin_type = 'EXTEND'


def only(group):
    for g, objs in groups.items():
        for o in objs:
            o.hide_render = g != group


def choose(names):
    bpy.ops.object.select_all(action='DESELECT')
    for n in names:
        fixed[n].select_set(True)
    bpy.context.view_layer.objects.active = fixed[names[0]]


def denoise(a):
    """Runs Blender's own denoiser over a finished map."""
    im = bpy.data.images.new('noisy', SIZE, SIZE, float_buffer=True, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([a, a, a, np.ones_like(a)]).astype(np.float32).ravel())
    path = f'{OUT}/noisy.exr'
    im.filepath_raw = path; im.file_format = 'OPEN_EXR'; im.save()
    s = bpy.data.scenes.new('clean')
    s.render.resolution_x = s.render.resolution_y = SIZE; s.render.resolution_percentage = 100
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam
    s.render.engine = 'CYCLES'; s.cycles.samples = 1; s.render.compositor_device = 'CPU'
    tree = bpy.data.node_groups.new('clean', 'CompositorNodeTree')
    s.compositing_node_group = tree
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i, d, o = tree.nodes.new('CompositorNodeImage'), tree.nodes.new('CompositorNodeDenoise'), tree.nodes.new('NodeGroupOutput')
    i.image = bpy.data.images.load(path, check_existing=False); i.image.colorspace_settings.name = 'Non-Color'
    tree.links.new(i.outputs[0], d.inputs[0]); tree.links.new(d.outputs[0], o.inputs[0])
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'
    s.view_settings.view_transform = 'Raw' if 'Raw' in [v.identifier for v in s.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
    s.render.filepath = f'{OUT}/clean.exr'
    bpy.ops.render.render(write_still=True, scene='clean')
    r = bpy.data.images.load(f'{OUT}/clean.exr', check_existing=False); r.colorspace_settings.name = 'Non-Color'
    out = np.empty(SIZE * SIZE * 4, np.float32); r.pixels.foreach_get(out)
    bpy.data.scenes.remove(s)
    return out.reshape(SIZE, SIZE, 4)[..., 0]


target = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True, alpha=False)
target.colorspace_settings.name = 'Non-Color'
for name in MAPPED:
    n = paint[name].node_tree.nodes.new('ShaderNodeTexImage'); n.image = target
    paint[name].node_tree.nodes.active = n
small = [n for n in fixed if n not in MAPPED and n != 'dark']
for n in small:
    layer = fixed[n].data.color_attributes.new('Baked', 'FLOAT_COLOR', 'POINT')
    fixed[n].data.color_attributes.active_color = layer

maps, points = {}, {n: {} for n in small}
known = json.load(open(f'{REUSE}/light.json')) if REUSE else None


def without_outlines(a):
    """In the mortar, light flows in from the open part under the edges of the stones."""
    for x, y, w, h, _ in MORTAR_AT:
        q = a[y:y + h, x:x + w]
        open_ = q.copy()
        for _ in range(7):
            p = np.pad(open_, 1, mode='edge')
            around = np.maximum(np.maximum(p[:-2, 1:-1], p[2:, 1:-1]), np.maximum(p[1:-1, :-2], p[1:-1, 2:]))
            open_ = np.maximum(open_, around * .90)
        for _ in range(3):
            p = np.pad(open_, 1, mode='edge')
            open_ = (p[1:-1, 1:-1] * 2 + p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 6
        a[y:y + h, x:x + w] = np.maximum(q, open_ * .62)
    return a


def behind_plaster(picture):
    """
    Whole walls of mortar lie behind the plaster, and only thin strips of them are seen, too thin to hold light of their own.
    They take it from the plaster just in front of them. picture is the finished light map, as numbers from 0 to 1.
    """
    def places(name):
        mesh = fixed[name].data
        vi, _, co, _, _ = corners(mesh)
        uv = np.empty(len(vi) * 2); mesh.uv_layers['Light'].data.foreach_get('uv', uv)
        return co[vi], uv.reshape(-1, 2)
    at, uv = places('plaster')
    tree = KDTree(len(at))
    for i, p in enumerate(at):
        tree.insert(p, i)
    tree.balance()
    light = picture[np.clip((uv[:, 1] * SIZE).astype(int), 0, SIZE - 1), np.clip((uv[:, 0] * SIZE).astype(int), 0, SIZE - 1), :3]
    at, uv = places('mortar')
    for x, y, w, h, idx in MORTAR_AT:
        if np.ptp(at[idx], axis=0).max() < 1.6:
            continue
        # Where each point of this piece lies in the room.
        way, *_ = np.linalg.lstsq(np.hstack([uv[idx], np.ones((len(idx), 1))]), at[idx], rcond=None)
        for j in range(y, min(SIZE, y + h)):
            for i in range(x, min(SIZE, x + w)):
                near = [n for _, n, _ in tree.find_n(np.array([(i + .5) / SIZE, (j + .5) / SIZE, 1]) @ way, 6)]
                picture[j, i, :3] = np.maximum(picture[j, i, :3], np.sort(light[near], axis=0)[3] * .80)
    # Low down, stones and mortar stand in front of the plaster. Its hidden part is black, and must not show above them:
    # just over the stones the plaster is as bright as a hand higher.
    at, uv = places('plaster')
    before = picture.copy()
    for x, y, w, h, idx in PLASTER_AT:
        if np.ptp(at[idx], axis=0).max() < 1.6:
            continue
        flat = np.hstack([uv[idx], np.ones((len(idx), 1))])
        way, *_ = np.linalg.lstsq(flat, at[idx], rcond=None)
        rise = np.linalg.pinv(way[:2])[2] * .07 * SIZE       # how far to go on the map for seven centimetres up the wall
        jj, ii = np.mgrid[y:min(SIZE, y + h), x:min(SIZE, x + w)]
        high = (np.stack([(ii + .5) / SIZE, (jj + .5) / SIZE, np.ones(ii.shape)], -1) @ way)[..., 2]
        for step, share in ((1.0, .88), (1.6, .80)):
            up = before[np.clip(np.round(jj + rise[1] * step).astype(int), 0, SIZE - 1), np.clip(np.round(ii + rise[0] * step).astype(int), 0, SIZE - 1), :3]
            band = (high > .33) & (high < .50)
            picture[jj[band], ii[band], :3] = np.maximum(picture[jj[band], ii[band], :3], up[band] * share)
    return picture


NEAR, WIDE = {}, 40


def neighbours(name):
    """For every point the nearest ones that face the same way, found once."""
    if name not in NEAR:
        mesh = fixed[name].data
        n = len(mesh.vertices)
        co, no = np.empty(n * 3), np.empty(n * 3)
        mesh.vertices.foreach_get('co', co); mesh.vertices.foreach_get('normal', no)
        no = no.reshape(-1, 3)
        tree = KDTree(n)
        for i, v in enumerate(co.reshape(-1, 3)):
            tree.insert(v, i)
        tree.balance()
        who, far = np.zeros((n, WIDE), int), np.full((n, WIDE), 9.0)
        for i, v in enumerate(co.reshape(-1, 3)):
            found = tree.find_n(v, WIDE)
            who[i, :len(found)] = [q[1] for q in found]; far[i, :len(found)] = [q[2] for q in found]
        ok = (far < .14) & (np.einsum('ijk,ik->ij', no[who], no) > .55) & (who != np.arange(n)[:, None])
        NEAR[name] = who, ok
    return NEAR[name]


def mended(name, light):
    """Points hidden inside other things are black, and a few catch a stray flash. Both take the light of their neighbours."""
    who, ok = neighbours(name)
    count = ok.sum(1)
    for _ in range(3):
        around = np.sort(np.where(ok, light[who], np.inf), axis=1)
        usual = np.where(count >= 3, around[np.arange(len(light)), np.maximum(0, np.minimum(count - 1, (count * .7).astype(int)))], light)
        usual = np.where(np.isfinite(usual), usual, light)
        light = np.where((count >= 3) & (light < usual * .45), usual * .8, np.where((count >= 3) & (light > usual * 3 + 1e-4), usual * 1.5, light))
    return light


for g in groups:
    only(g)
    c.samples = SAMPLES
    bake.target = 'IMAGE_TEXTURES'
    if REUSE:
        maps[g] = None
    else:
        choose(MAPPED)
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
        a = np.empty(SIZE * SIZE * 4, np.float32); target.pixels.foreach_get(a)
        maps[g] = without_outlines(denoise(np.nan_to_num(a.reshape(SIZE, SIZE, 4)[..., :3].mean(2))).copy())
        say(g, 'map done, brightest', float(maps[g].max()))
    c.samples = 40 if SAMPLES > 12 else SAMPLES * 2
    bake.target = 'VERTEX_COLORS'
    solid = [n for n in small if n not in ('glass', 'pane', 'web', 'stain')]
    choose(solid)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
    for n in ('glass', 'web', 'stain'):
        old = paint[n].node_tree.nodes['Principled BSDF'].inputs['Alpha']
        keep, old.default_value = old.default_value, 1
        choose([n]); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
        old.default_value = keep
    for n in small:
        d = fixed[n].data.color_attributes['Baked'].data
        a = np.empty(len(d) * 4, np.float32); d.foreach_get('color', a)
        points[n][g] = mended(n, np.nan_to_num(a.reshape(-1, 4)[:, :3].mean(1)))
    say(g, 'vertices done')

def look_round():
    """The room as seen from the hearth, all the way round, once for each kind of light. The game reflects it in metal and glass."""
    w, h = 512, 256
    cam = bpy.data.objects.new('round', bpy.data.cameras.new('round')); scene.collection.objects.link(cam)
    cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.location = (0, -.3, 1.35); cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)     # looks east
    glows = []

    def ball(group, at, size, power):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1, location=(at[0], -at[2], at[1]), scale=(size[0], size[2], size[1]))
        o = bpy.context.object
        m = bpy.data.materials.new('e'); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = power
        o.data.materials.append(m); o.visible_diffuse = False; glows.append((group, o))

    for x, z, tall in ((-.2, -1.47, .2), (.22, -1.45, .17), (0, -1.30, .15), (.05, -1.95, .3)):
        ball('fire', (x, .16 + tall, z), (.13, tall, .1), 26)
    for at in (a for wicks in room.CANDLES.values() for a in wicks):
        ball('candles', (at[0], at[1] + .03, at[2]), (.012, .03, .012), 60)
    for n in ('pane',):
        b = paint[n].node_tree.nodes['Principled BSDF']
        b.inputs['Alpha'].default_value = 1
    for n in ('web', 'stain'):
        paint[n].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0
    s = scene
    s.camera = cam; s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.cycles.samples = 96; s.cycles.use_denoising = True
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'
    got = {}
    for g in groups:
        only(g)
        for k, o in glows:
            o.hide_render = k != g
        paint['pane'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 3 if g == 'window' else 0
        s.render.filepath = f'{OUT}/round.exr'
        bpy.ops.render.render(write_still=True)
        r = bpy.data.images.load(f'{OUT}/round.exr', check_existing=False); r.colorspace_settings.name = 'Non-Color'
        a = np.empty(w * h * 4, np.float32); r.pixels.foreach_get(a)
        got[g] = a.reshape(h, w, 4)[..., :3].mean(2)
        bpy.data.images.remove(r)
    peak = {g: float(max(np.percentile(a, 99.9), .5)) for g, a in got.items()}
    # Seen from the middle, near the poles of such a picture there is less room than it seems.
    flat = np.sin((np.arange(h) + .5) / h * math.pi)[:, None]
    average = [float((np.minimum(got[g], 4) * flat).sum() / flat.sum() / w) for g in ('fire', 'window', 'candles')]
    px = np.dstack([np.cbrt(np.clip(got[g] / peak[g], 0, 1)) for g in ('fire', 'window', 'candles')] + [np.ones((h, w))]).astype(np.float32)
    im = bpy.data.images.new('round', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(px.ravel()); im.filepath_raw = f'{OUT}/probe.png'; im.file_format = 'PNG'; im.save()
    for _, o in glows:
        bpy.data.objects.remove(o)
    return peak, average


# One byte per channel, on a cube-root scale so that the dark end keeps its steps.
code = lambda a, g: np.cbrt(np.clip(a / top[g], 0, 1))
if REUSE:
    top, peak, average = known['top'], known['probe'], known['average']
    if os.path.abspath(REUSE) != os.path.abspath(OUT):
        shutil.copy(f'{REUSE}/probe.png', f'{OUT}/probe.png')
    im = bpy.data.images.load(f'{REUSE}/light.png'); im.colorspace_settings.name = 'Non-Color'
    out = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(out); out = out.reshape(SIZE, SIZE, 4)
else:
    top = {}
    for g in groups:
        every = np.concatenate([maps[g].ravel()] + [points[n][g] for n in small])
        lit = every[every > 1e-4]
        top[g] = float(np.percentile(lit, 99.7))
    out = np.dstack([code(maps[g], g) for g in ('fire', 'window', 'candles')] + [np.ones((SIZE, SIZE))]).astype(np.float32)
im = bpy.data.images.new('png', SIZE, SIZE, alpha=False); im.colorspace_settings.name = 'Non-Color'
im.pixels.foreach_set(behind_plaster(out).ravel()); im.filepath_raw = f'{OUT}/light.png'; im.file_format = 'PNG'; im.save()
say('light map written')
for n in small:
    mesh = fixed[n].data
    mesh.color_attributes.remove(mesh.color_attributes['Baked'])
    at = mesh.attributes.new('_LIGHT', 'FLOAT_VECTOR', 'POINT')
    at.data.foreach_set('vector', np.stack([code(points[n][g], g) for g in ('fire', 'window', 'candles')], 1).ravel())
if not REUSE:
    peak, average = look_round()
say('seen all round', peak)
json.dump({'top': top, 'probe': peak, 'average': average, 'candles': room.CANDLES}, open(f'{OUT}/light.json', 'w'))
say('top', top)

for o in list(bpy.data.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o)
for name, o in fixed.items():
    o.data.materials.clear(); m = bpy.data.materials.new(name + '!'); o.data.materials.append(m)
    o.data.color_attributes.active_color = o.data.color_attributes['Color']
    if 'Light' in o.data.uv_layers:
        o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True
for name, d in loose.items():
    for part, o in d.items():
        o.name = f'loose/{name}/{part}'; o.hide_render = False
        o.data.materials.append(bpy.data.materials.new(part + '!'))
        o.data.color_attributes.active_color = o.data.color_attributes['Color']

# The room is drawn wall by wall: whatever is behind the player costs nothing.
for name, o in list(fixed.items()):
    mesh = o.data
    if len(mesh.polygons) < 1500 or name in ('pane', 'dark', 'web', 'stain', 'rug', 'glass', 'liquid'):
        continue
    mid = np.empty(len(mesh.polygons) * 3); mesh.polygons.foreach_get('center', mid); mid = mid.reshape(-1, 3)
    x, z = mid[:, 0] / room.MAXX, -mid[:, 1] / room.SOUTH
    side = np.where(np.abs(x) > np.abs(z), np.where(x < 0, 0, 1), np.where(z < 0, 2, 3))
    for k, letter in enumerate('wens'):
        if not (side == k).any():
            continue
        part = o.copy(); part.data = mesh.copy(); part.name = f'{name}@{letter}'; scene.collection.objects.link(part)
        bm = bmesh.new(); bm.from_mesh(part.data); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if side[f.index] != k], context='FACES'); bm.to_mesh(part.data); bm.free()
    bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/room.raw.glb', export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_attributes=True, export_yup=True, export_apply=False, use_visible=False, export_animations=False)
say('exported', os.path.getsize(f'{OUT}/room.raw.glb') // 1000, 'kB')
