"""
Simulates a wood fire and packs 64 pictures of it on one sheet. usage: fire.py -- <out folder> <resolution>
Red is how bright the flame is, green is how hot. The game gives it colour, so the same sheet serves embers and blaze.
"""
import glob, math, os, random, shutil, sys, time
import bpy
import numpy as np
OUT, RES = sys.argv[sys.argv.index('--') + 1:]
RES = int(RES)
CACHE = f'{OUT}/cache'
shutil.rmtree(CACHE, ignore_errors=True); os.makedirs(CACHE)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.fps = 30
START, COUNT, BLEND = 46, 64, 16
s.frame_start, s.frame_end = 1, START + COUNT + BLEND
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .5), scale=(1.0, .5, 1.0))
domain = bpy.context.object
bpy.ops.object.transform_apply(location=False, scale=True)
m = domain.modifiers.new('f', 'FLUID'); m.fluid_type = 'DOMAIN'
d = m.domain_settings
d.domain_type = 'GAS'; d.resolution_max = RES; d.cache_directory = CACHE; d.cache_type = 'ALL'; d.cache_data_format = 'OPENVDB'
d.cache_frame_start, d.cache_frame_end = 1, s.frame_end
d.use_adaptive_domain = False; d.time_scale = 1.0; d.cfl_condition = 3
d.burning_rate = 1.9; d.flame_smoke = .1; d.flame_vorticity = .8; d.flame_ignition = 1.2; d.flame_max_temp = 2.6
d.vorticity = .2; d.alpha = .5; d.beta = 2.4; d.use_dissolve_smoke = True; d.dissolve_speed = 8
d.use_noise = False
r = random.Random(4)
# Many small sources with room between them, the way logs let the flames through.
for x, y, w in ((-.29, .03, .035), (-.19, -.05, .05), (-.09, .05, .04), (0, -.03, .06), (.1, .05, .04), (.19, -.04, .05), (.28, .02, .035)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1, location=(x, y, .07 + r.uniform(-.015, .02)), scale=(w, .026, .02))
    o = bpy.context.object
    f = o.modifiers.new('f', 'FLUID'); f.fluid_type = 'FLOW'
    q = f.flow_settings
    q.flow_type = 'FIRE'; q.flow_behavior = 'INFLOW'; q.surface_distance = .9; q.density = .05
    # Each tongue breathes at its own pace, and goes out for a moment now and then.
    k = 0
    strong = 1.25 - abs(x) * 2.1
    while k < s.frame_end + 10:
        q.fuel_amount = r.choice((.0, .35, .7, 1.0, 1.3)) * strong; q.keyframe_insert('fuel_amount', frame=k)
        k += r.randint(4, 9)
bpy.context.view_layer.objects.active = domain; domain.select_set(True)
t = time.time()
bpy.ops.fluid.bake_all()
print('FIRE simulated', f'{time.time() - t:.0f} s', flush=True)
import openvdb
files = sorted(glob.glob(f'{CACHE}/data/*.vdb'))
print('FIRE', len(files), [g.name for g in openvdb.readAllGridMetadata(files[60])], flush=True)
W, HT = 256, 256


def picture(path):
    flame = openvdb.read(path, 'flame')
    (x0, y0, z0), (x1, y1, z1) = flame.evalActiveVoxelBoundingBox()
    n = np.array([round(RES * v) for v in (1.0, .5, 1.0)])
    grid = np.zeros(tuple(n), np.float32)
    flame.copyToArray(grid, ijk=(0, 0, 0))
    glow = np.clip(grid, 0, None)
    # Looking through the fire: what is in front hides a little of what is behind.
    seen, clear, hot = np.zeros(n[[0, 2]]), np.ones(n[[0, 2]]), np.zeros(n[[0, 2]])
    for y in range(n[1]):
        k = glow[:, y, :]
        seen += clear * k; hot += clear * k * k; clear *= np.exp(-k * .05)
    return seen.T, (hot / np.maximum(seen, 1e-5)).T      # rows are heights, from the floor up


def fit(a):
    """Bilinear, to the size of one picture, top row first."""
    h, w = a.shape
    y, x = np.linspace(h - 1, 0, HT), np.linspace(0, w - 1, W)
    j, i = np.minimum(y.astype(int), h - 2), np.minimum(x.astype(int), w - 2)
    v, u = (y - j)[:, None], (x - i)[None]
    return (a[np.ix_(j, i)] * (1 - u) + a[np.ix_(j, i + 1)] * u) * (1 - v) + (a[np.ix_(j + 1, i)] * (1 - u) + a[np.ix_(j + 1, i + 1)] * u) * v


frames = [tuple(fit(a) for a in picture(files[START + k])) for k in range(COUNT + BLEND)]
loop = []
for k in range(COUNT):
    a = frames[k + BLEND]
    if k >= COUNT - BLEND:      # the end melts into the beginning
        q = (k - (COUNT - BLEND) + 1) / (BLEND + 1)
        b = frames[k + BLEND - COUNT]
        a = tuple(x * (1 - q) + y * q for x, y in zip(a, b))
    loop.append(a)
top = np.percentile(np.stack([a for a, _ in loop]), 99.6); high = np.percentile(np.stack([b for _, b in loop]), 99.6)
yy, xx = np.mgrid[0:HT, 0:W]
edge = np.clip((xx / 14), 0, 1) * np.clip((W - 1 - xx) / 14, 0, 1) * np.clip(yy / 30, 0, 1) * np.clip((HT - 1 - yy) / 5, 0, 1)
sheet = np.zeros((HT * 8, W * 8, 4), np.float32); sheet[..., 3] = 1
for k, (a, b) in enumerate(loop):
    y, x = (k // 8) * HT, (k % 8) * W
    sheet[y:y + HT, x:x + W, 0] = np.clip(a / top, 0, 1) ** .6 * edge
    sheet[y:y + HT, x:x + W, 1] = np.clip(b / high, 0, 1) * edge
im = bpy.data.images.new('fire', W * 8, HT * 8, alpha=False); im.colorspace_settings.name = 'Non-Color'
im.pixels.foreach_set(sheet[::-1].ravel()); im.filepath_raw = f'{OUT}/fire.flame.png'; im.file_format = 'PNG'; im.save()
print('FIRE done', f'{time.time() - t:.0f} s')
