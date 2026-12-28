"""
Bakes the light of the square and exports it. usage: bake_village.py -- <out folder> <map size> <samples>   (needs PLAN, TEX, ORIGINALS)

Outdoors the sun moves, so its light is not baked: the game draws its shadows. What is baked are three things that do not move:
red, the glow of the forge; green, how much open sky a place sees, with what the walls round it send back; blue, lanterns and lit windows.
The game gives each its colour and strength, hour by hour, exactly as in the workshop.
"""
import json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
import stage, village
from bake_uv import shelves

OUT, SIZE, SAMPLES = sys.argv[sys.argv.index('--') + 1:]
SIZE, SAMPLES = int(SIZE), int(SAMPLES)
START = time.time()
say = lambda *a: print('BAKE', f'{time.time() - START:4.0f} s', *a, flush=True)
os.makedirs(OUT, exist_ok=True)
fixed, loose = village.build()
scene = bpy.context.scene
MAPPED = ['ground', 'masonry', 'plaster', 'thatch', 'shingle', 'tile']
KINDS = ('forge', 'sky', 'lamps')
for d in loose.values():
    for o in d.values():
        o.hide_render = True
say('built', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in fixed.values()), 'triangles')


def corners(mesh):
    n = len(mesh.loops)
    vi, uv = np.empty(n, int), np.empty(n * 2)
    mesh.loops.foreach_get('vertex_index', vi); mesh.uv_layers['UVMap'].data.foreach_get('uv', uv)
    co = np.empty(len(mesh.vertices) * 3); mesh.vertices.foreach_get('co', co)
    start, count = np.empty(len(mesh.polygons), int), np.empty(len(mesh.polygons), int)
    mesh.polygons.foreach_get('loop_start', start); mesh.polygons.foreach_get('loop_total', count)
    return vi, uv.reshape(-1, 2), co.reshape(-1, 3), start, count


def pieces_of(vi, start, count, n):
    """Faces that hang together. Every wall and every side of a roof was made as one piece."""
    parent = list(range(n))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for s, c in zip(start, count):
        a = find(vi[s])
        for k in range(1, c):
            parent[find(vi[s + k])] = a
    return np.array([find(vi[s]) for s in start])


items = []
for name in MAPPED:
    mesh = fixed[name].data
    vi, uv, co, start, count = corners(mesh)
    group = pieces_of(vi, start, count, len(co))
    order = np.argsort(group, kind='stable'); cuts = np.nonzero(np.diff(group[order]))[0] + 1
    flat = np.zeros((len(vi), 2))
    for faces in np.split(order, cuts):
        idx = np.concatenate([np.arange(start[f], start[f] + count[f]) for f in faces])
        nxt = np.concatenate([np.roll(np.arange(start[f], start[f] + count[f]), -1) for f in faces])
        du, dp = np.abs(uv[nxt] - uv[idx]), np.linalg.norm(co[vi[nxt]] - co[vi[idx]], axis=1)
        a, b = du[:, 0] > 3 * du[:, 1], du[:, 1] > 3 * du[:, 0]
        su = dp[a].sum() / max(du[a, 0].sum(), 1e-9) if a.any() else 0
        sv = dp[b].sum() / max(du[b, 1].sum(), 1e-9) if b.any() else 0
        su, sv = su or sv or 1, sv or su or 1
        p = uv[idx] * [su, sv]; p -= p.min(0)
        mid = co[vi[idx]].mean(0)
        # Finer where he walks, coarser far off and up on the roofs.
        far = math.hypot(max(0, abs(mid[0] - 1.2) - 12), max(0, abs(-mid[1] - 11) - 11))
        weight = float(np.clip(1.0 - far / 16, .16, 1)) * (.62 if mid[2] > 4.5 else 1) * (1.15 if name == 'ground' else .55 if name in ('thatch', 'shingle', 'tile') else 1)
        items.append((name, idx, p, weight))
    layer = mesh.uv_layers.new(name='Light'); mesh.uv_layers.active = layer
    items.append((name, None, flat, layer.name))
charts = [i for i in items if i[1] is not None]
flats = {i[0]: i[2] for i in items if i[1] is None}
PAD = max(4, SIZE // 340)
place, density = shelves([p.max(0) * w for _, _, p, w in charts], SIZE, PAD, 120.0)
for i, (name, idx, p, w) in enumerate(charts):
    x, y, turned = place[i]; q = p * w * density
    flats[name][idx] = ((q[:, ::-1] if turned else q) + [x + PAD / 2 + .5, y + PAD / 2 + .5]) / SIZE
for name, flat in flats.items():
    fixed[name].data.uv_layers['Light'].data.foreach_set('uv', flat.ravel())
say(len(charts), 'charts,', round(density, 1), 'points per metre where he walks')

# Matt materials in the average colour of their pictures: light does not depend on how a thing shines.
paint = {}
for name, o in fixed.items():
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    src = {'ground': 'cobble', 'groundfar': 'turf', 'sandheap': 'sand'}.get(name, name)
    im = stage.picture(src, 'colour')
    mean = V_ = (.3, .3, .3)
    if im:
        a = np.empty(im.size[0] * im.size[1] * im.channels, np.float32); im.pixels.foreach_get(a); a = a.reshape(-1, im.channels)[::97]
        mean = tuple(float(v) for v in (np.where(a[:, :3] < .04045, a[:, :3] / 12.92, ((a[:, :3] + .055) / 1.055) ** 2.4)).mean(0))
    if name == 'greens':
        n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.links.new(n.outputs[0], b.inputs['Base Color']); t.links.new(n.outputs[1], b.inputs['Alpha'])
    elif name.startswith('ground') or name in ('panes', 'coal', 'dark'):
        b.inputs['Base Color'].default_value = (*mean, 1) if name.startswith('ground') else (.02, .02, .02, 1)
    else:
        c = t.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'Color'
        x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*mean, 1)
        t.links.new(c.outputs[0], x.inputs[6]); t.links.new(x.outputs[2], b.inputs['Base Color'])
    o.data.materials.append(m); paint[name] = m

# ---------------------------------------------------------------- three kinds of light
groups = {k: [] for k in KINDS}
to_blender = lambda q: Vector((q[0], -q[2], q[1]))


def lamp(group, at, watts, radius, way=None, size=None):
    l = bpy.data.lights.new(group, 'POINT' if way is None else 'AREA'); l.energy = watts
    o = bpy.data.objects.new(group, l); o.location = to_blender(at)
    if way is None:
        l.shadow_soft_size = radius
    else:
        l.shape = 'RECTANGLE'; l.size, l.size_y = size; o.rotation_euler = to_blender(way).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o); groups[group].append(o)


c = village.SM['coals']
for dx, dz, w in ((0, 0, 60), (.2, .28, 32), (.2, -.28, 32), (-.22, .2, 26), (-.22, -.2, 26)):
    lamp('forge', (c['x'] + dx, c['y'] + .20, c['z'] + dz), w, .12)
for x, y, z in village.P['LANTERNS']:
    lamp('lamps', (x, y, z), 26, .05)
for kind, at, watts, radius in village.INSIDE:            # a hearth or a lamp in a room that one looks into
    lamp(kind, at, watts, radius)
for at, way, w, h, lit in village.LIT:
    far = math.hypot(at[0], at[2] - 9)
    if lit > .04:
        lamp('lamps', at, 7.5 * lit * w * h * (1 if far < 26 else .5), 0, way, (w, h))
say({k: len(v) for k, v in groups.items()}, 'lights')
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
sky = world.node_tree.nodes['Background']; sky.inputs[0].default_value = (1, 1, 1, 1)


def only(kind):
    for g, objs in groups.items():
        for o in objs:
            o.hide_render = g != kind
    sky.inputs[1].default_value = 1.0 if kind == 'sky' else 0.0


scene.render.engine = 'CYCLES'
k = scene.cycles; k.device = 'CPU'; k.max_bounces = 5; k.diffuse_bounces = 4; k.transparent_max_bounces = 10; k.sample_clamp_indirect = 5; k.use_adaptive_sampling = False
bake = scene.render.bake
bake.use_pass_direct = bake.use_pass_indirect = True; bake.use_pass_color = False; bake.margin = PAD; bake.margin_type = 'EXTEND'
target = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True, alpha=False); target.colorspace_settings.name = 'Non-Color'
for name in MAPPED:
    n = paint[name].node_tree.nodes.new('ShaderNodeTexImage'); n.image = target; paint[name].node_tree.nodes.active = n
small = [n for n in fixed if n not in MAPPED]
for n in small:
    fixed[n].data.color_attributes.active_color = fixed[n].data.color_attributes.new('Baked', 'FLOAT_COLOR', 'POINT')


def choose(names):
    bpy.ops.object.select_all(action='DESELECT')
    for n in names:
        fixed[n].select_set(True)
    bpy.context.view_layer.objects.active = fixed[names[0]]


def denoise(a):
    """Blender's own denoiser, over a finished map."""
    im = bpy.data.images.new('noisy', SIZE, SIZE, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([a, a, a, np.ones_like(a)]).astype(np.float32).ravel())
    im.filepath_raw = f'{OUT}/noisy.exr'; im.file_format = 'OPEN_EXR'; im.save()
    s = bpy.data.scenes.new('clean'); s.render.resolution_x = s.render.resolution_y = SIZE
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam
    s.render.engine = 'CYCLES'; s.cycles.samples = 1; s.render.compositor_device = 'CPU'
    tree = bpy.data.node_groups.new('clean', 'CompositorNodeTree'); s.compositing_node_group = tree; tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i, d, o = tree.nodes.new('CompositorNodeImage'), tree.nodes.new('CompositorNodeDenoise'), tree.nodes.new('NodeGroupOutput')
    i.image = bpy.data.images.load(f'{OUT}/noisy.exr', check_existing=False); i.image.colorspace_settings.name = 'Non-Color'
    tree.links.new(i.outputs[0], d.inputs[0]); tree.links.new(d.outputs[0], o.inputs[0])
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.view_settings.view_transform = 'Raw'
    s.render.filepath = f'{OUT}/clean.exr'; bpy.ops.render.render(write_still=True, scene='clean')
    r = bpy.data.images.load(f'{OUT}/clean.exr', check_existing=False); r.colorspace_settings.name = 'Non-Color'
    out = np.empty(SIZE * SIZE * 4, np.float32); r.pixels.foreach_get(out); bpy.data.scenes.remove(s)
    return out.reshape(SIZE, SIZE, 4)[..., 0]


def mended(name, light, near={}):
    """Points hidden inside other things are black, and a few catch a stray flash. Both take the light of their neighbours."""
    if name not in near:
        mesh = fixed[name].data; n = len(mesh.vertices); co, no = np.empty(n * 3), np.empty(n * 3)
        mesh.vertices.foreach_get('co', co); mesh.vertices.foreach_get('normal', no); co, no = co.reshape(-1, 3), no.reshape(-1, 3)
        tree = KDTree(n); [tree.insert(v, i) for i, v in enumerate(co)]; tree.balance()
        m = min(n, 16); who, far = np.zeros((n, m), int), np.full((n, m), 9.0)
        for i, v in enumerate(co):
            f = tree.find_n(v, m); who[i, :len(f)] = [q[1] for q in f]; far[i, :len(f)] = [q[2] for q in f]
        near[name] = who, (far < .35) & (np.einsum('ijk,ik->ij', no[who], no) > .5) & (who != np.arange(n)[:, None])
    who, ok = near[name]; count = ok.sum(1)
    for _ in range(3):
        around = np.sort(np.where(ok, light[who], np.inf), axis=1)
        usual = np.where(count >= 3, around[np.arange(len(light)), np.maximum(0, np.minimum(count - 1, (count * .7).astype(int)))], light)
        usual = np.where(np.isfinite(usual), usual, light)
        light = np.where((count >= 3) & (light < usual * .4), usual * .75, np.where((count >= 3) & (light > usual * 3 + 1e-4), usual * 1.5, light))
    return light


maps, points = {}, {n: {} for n in small}
for g in KINDS:
    only(g)
    k.samples = SAMPLES; bake.target = 'IMAGE_TEXTURES'; choose(MAPPED)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
    a = np.empty(SIZE * SIZE * 4, np.float32); target.pixels.foreach_get(a)
    maps[g] = denoise(np.nan_to_num(a.reshape(SIZE, SIZE, 4)[..., :3].mean(2))).copy()
    say(g, 'map')
    k.samples = max(16, SAMPLES); bake.target = 'VERTEX_COLORS'
    solid = [n for n in small if n not in ('greens', 'coal', 'panes', 'water')]
    choose(solid); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
    # Leaves let light through: they are baked as if they were whole.
    a_in = paint['greens'].node_tree.nodes['Principled BSDF'].inputs['Alpha']; link = a_in.links[0].from_socket; paint['greens'].node_tree.links.remove(a_in.links[0]); a_in.default_value = 1
    fixed['greens'].hide_render = False
    choose(['greens', 'water', 'panes', 'coal']); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
    paint['greens'].node_tree.links.new(link, a_in)
    for n in small:
        d = fixed[n].data.color_attributes['Baked'].data; a = np.empty(len(d) * 4, np.float32); d.foreach_get('color', a)
        points[n][g] = mended(n, np.nan_to_num(a.reshape(-1, 4)[:, :3].mean(1)))
    say(g, 'points')


def look_round():
    """The square seen from its middle, once for each light. Puddles and metal reflect it. Where the sky shows, the fourth value is 0."""
    w, h = 1024, 512
    cam = bpy.data.objects.new('round', bpy.data.cameras.new('round')); scene.collection.objects.link(cam)
    cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'; cam.data.clip_end = 200
    cam.location = to_blender((.4, .9, 9.6)); cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)      # looks east
    s = scene; s.camera = cam; s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.cycles.samples = 32; s.cycles.use_denoising = True; s.render.film_transparent = True
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.image_settings.color_mode = 'RGBA'
    e = paint['panes'].node_tree.nodes['Principled BSDF']; e.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    f = paint['coal'].node_tree.nodes['Principled BSDF']; f.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    got, seen = {}, None
    for g in KINDS:
        only(g); e.inputs['Emission Strength'].default_value = 1.2 if g == 'lamps' else 0; f.inputs['Emission Strength'].default_value = 14 if g == 'forge' else 0
        s.render.filepath = f'{OUT}/round.exr'; bpy.ops.render.render(write_still=True)
        r = bpy.data.images.load(f'{OUT}/round.exr', check_existing=False); r.colorspace_settings.name = 'Non-Color'
        a = np.empty(w * h * 4, np.float32); r.pixels.foreach_get(a); a = a.reshape(h, w, 4); got[g] = a[..., :3].mean(2); seen = a[..., 3]; bpy.data.images.remove(r)
    peak = {g: float(max(np.percentile(a, 99.8), .05)) for g, a in got.items()}
    px = np.dstack([np.cbrt(np.clip(got[g] / peak[g], 0, 1)) for g in KINDS] + [np.clip(seen, 0, 1)])
    np.save(f'{OUT}/round.npy', px[::-1].astype(np.float32))
    return peak


def lit_inside():
    """A corner that lies inside another thing sees no sky at all. Whatever runs from there into the open would begin in black, so it takes the light of its neighbours."""
    at, bright_of, was = {}, [], {}
    for n in small:
        co = np.empty(len(fixed[n].data.vertices) * 3); fixed[n].data.vertices.foreach_get('co', co); at[n] = co.reshape(-1, 3); was[n] = {g: points[n][g].copy() for g in KINDS}
        if n not in ('greens', 'panes', 'water', 'coal'):
            bright_of += [(n, int(j)) for j in np.nonzero(points[n]['sky'] >= 2e-4)[0]]
    bright = KDTree(len(bright_of)); [bright.insert(at[n][j], i) for i, (n, j) in enumerate(bright_of)]; bright.balance()
    for n in small:
        edges = np.empty(len(fixed[n].data.edges) * 2, int); fixed[n].data.edges.foreach_get('vertices', edges); a, b = edges.reshape(-1, 2).T
        a, b = np.concatenate([a, b]), np.concatenate([b, a]); size = len(points[n]['sky'])
        dark = points[n]['sky'] < 2e-4; todo = dark.copy(); had = int(todo.sum())
        for _ in range(12):
            ok = ~todo[b] & todo[a]
            count = np.bincount(a[ok], minlength=size); now = count > 0
            if not now.any():
                break
            for g in KINDS:
                points[n][g] = np.where(now, np.bincount(a[ok], points[n][g][b[ok]], size) / np.maximum(count, 1), points[n][g])
            todo &= ~now
        # And a short bar has only points at its ends, both of them inside. It takes the light of whatever stands nearest.
        alone = np.nonzero(todo)[0]
        for i in alone:
            near = [(name, j) for name, j, far in ((bright_of[j][0], bright_of[j][1], far) for _, j, far in bright.find_n(at[n][i], 6) if far < .5)] if len(bright_of) else []
            for g in KINDS:
                if near:
                    points[n][g][i] = .8 * np.mean([was[name][g][j] for name, j in near])
        if had:
            say(n, had, 'points lie inside something,', len(alone), 'of them take the light of what stands nearest')


lit_inside()
code = lambda a, g: np.cbrt(np.clip(a / top[g], 0, 1))
top = {}
for g in KINDS:
    every = np.concatenate([maps[g].ravel()] + [points[n][g] for n in small if n != 'coal']); lit = every[every > 1e-4]
    top[g] = float(np.percentile(lit, 99.6))
out = np.dstack([code(maps[g], g) for g in KINDS] + [np.ones((SIZE, SIZE))]).astype(np.float32)
im = bpy.data.images.new('png', SIZE, SIZE, alpha=False); im.colorspace_settings.name = 'Non-Color'
im.pixels.foreach_set(out.ravel()); im.filepath_raw = f'{OUT}/light.png'; im.file_format = 'PNG'; im.save()
peak = look_round()
json.dump({'top': top, 'probe': peak}, open(f'{OUT}/light.json', 'w'))
say('top', top, 'round', peak)

for n in small:
    mesh = fixed[n].data; mesh.color_attributes.remove(mesh.color_attributes['Baked'])
    at = mesh.attributes.new('_LIGHT', 'FLOAT_VECTOR', 'POINT')
    at.data.foreach_set('vector', np.stack([code(points[n][g], g) for g in KINDS], 1).ravel())
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o)
for name, o in fixed.items():
    o.data.materials.clear(); o.data.materials.append(bpy.data.materials.new(name + '!'))
    o.data.color_attributes.active_color = o.data.color_attributes['Color']
    if 'Light' in o.data.uv_layers:
        o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True
for name, d in loose.items():
    for part, o in d.items():
        o.name = f'loose/{name}/{part}'; o.hide_render = False
        o.data.materials.append(bpy.data.materials.new(part + '!')); o.data.color_attributes.active_color = o.data.color_attributes['Color']
bpy.ops.export_scene.gltf(filepath=f'{OUT}/village.raw.glb', export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_attributes=True, export_yup=True, export_apply=False, use_visible=False, export_animations=False)
say('exported', os.path.getsize(f'{OUT}/village.raw.glb') // 1000, 'kB')
