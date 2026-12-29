"""Quick renders of Elsa or Marta. usage: woman_look.py -- <folder> <elsa or marta> <out.png> <view,view,...> [shape=value ...] [clip:time]
Views: face, quarter, side, nape, body, front, back, low. Several are put side by side. Needs TEX."""
import math, os, sys
import bpy
import numpy as np
from mathutils import Vector
FROM, NAME, OUT, VIEW, *more = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=f'{FROM}/{NAME}.blend')
TEX = os.environ['TEX']
s = bpy.context.scene
for m in list(bpy.data.materials):
    if not m.name.endswith('!'):
        continue
    n = {'skin': NAME + 'skin', 'eye': NAME + 'eye'}.get(m.name[:-1], m.name[:-1])
    m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    b, o = t.nodes.new('ShaderNodeBsdfPrincipled'), t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(b.outputs[0], o.inputs[0])
    v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'
    mul = t.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    t.links.new(v.outputs[0], mul.inputs[7]); t.links.new(mul.outputs[2], b.inputs['Base Color'])

    def tex(kind, data):
        p = f"{TEX}/{'linen' if n == 'bleached' and data else n}.{kind}.png"
        if not os.path.exists(p):
            return None
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(p, check_existing=True)
        if data:
            i.image.colorspace_settings.name = 'Non-Color'
        return i
    c = tex('colour', False)
    if c:
        t.links.new(c.outputs[0], mul.inputs[6])
    else:
        mul.inputs[6].default_value = (.62, .42, .31, 1) if n.endswith('skin') else (.5, .5, .5, 1)
    if n == 'womanhair' and c:
        t.links.new(c.outputs[1], b.inputs['Alpha'])
    q = tex('surface', True)
    if q:
        sep = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(q.outputs[0], sep.inputs[0]); t.links.new(sep.outputs[1], b.inputs['Roughness']); t.links.new(sep.outputs[2], b.inputs['Metallic'])
    else:
        b.inputs['Roughness'].default_value = .08 if n.endswith('eye') else .7
    q = tex('normal', True)
    if q:
        k = t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0], k.inputs[1]); t.links.new(k.outputs[0], b.inputs['Normal'])
    if n.endswith('skin'):
        b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.008, .003, .0015)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in bpy.data.objects:
    if o.name.startswith('low/'):
        o.hide_render = True
if rig.animation_data:
    for t in rig.animation_data.nla_tracks:
        t.mute = True
if not any(':' in a for a in more):
    rig.data.pose_position = 'REST'
for a in more:
    if '=' in a:
        k, v = a.split('=')
        for o in bpy.data.objects:
            if o.type == 'MESH' and o.data.shape_keys and k in o.data.shape_keys.key_blocks:
                o.data.shape_keys.key_blocks[k].value = float(v)
    elif ':' in a:
        clip, at = a.split(':'); act = bpy.data.actions[clip]
        rig.animation_data.action = act
        if act.slots:
            rig.animation_data.action_slot = act.slots[0]
        s.frame_set(int(act.frame_range[1] * float(at)))
s.render.engine = 'CYCLES'; s.cycles.samples = int(os.environ.get('SAMPLES', 16)); s.cycles.use_denoising = True; s.cycles.transparent_max_bounces = 24
w = bpy.data.worlds.new('look'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .52, .68, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
eye = np.mean([list((rig.matrix_world @ rig.pose.bones[f'eye_{q}'].head)) for q in 'lr'], 0)
E = float(eye[2])


def light(at, power, size, colour, to=(0, 0, 1.4)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = power, size, colour
    o = bpy.data.objects.new('l', l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)


light((-1.6, -1.8, 2.8), 75, .5, (1, .93, .82)); light((1.9, -.5, 1.3), 16, .8, (1, .55, .22))
VIEWS = {'feet': ((-.75, -1.55, .62), (0, -.03, .10), 27, (480, 560)), 'star': ((.30, .62, E - .10), (.12, .06, E - .24), 50, (480, 560)), 'pit': ((-.62, -.60, E - .20), (-.13, -.02, E - .30), 45, (480, 560)), 'hole': ((-.75, .85, E - .05), (-.12, .02, E - .34), 24, (480, 560)), 'hole2': ((.75, .85, E - .05), (.12, .02, E - .34), 24, (480, 560)), 'belt': ((.5, 1.3, 1.25), (0, .05, 1.0), 26, (480, 560)), 'face': ((-.10, -1.02, E + .02), (0, -.04, E - .025), 20, (480, 560)), 'quarter': ((-.55, -.84, E + .03), (0, -.02, E - .03), 21, (480, 560)), 'side': ((-1.05, -.02, E), (0, .0, E - .03), 21, (480, 560)),
         'nape': ((.55, .95, E + .08), (0, .03, E - .04), 24, (480, 560)), 'body': ((-1.3, -3.2, 1.35), (0, 0, .84), 34, (480, 760)), 'front': ((0, -3.4, 1.2), (0, 0, .84), 34, (480, 760)), 'back': ((1.5, 3.1, 1.5), (0, 0, .84), 34, (480, 760)),
         'bust': ((-.42, -1.35, E - .10), (0, -.02, E - .30), 26, (480, 620)), 'low': ((-1.1, -1.6, .55), (0, 0, .35), 34, (480, 560)), 'waist': ((-.6, -1.3, 1.1), (0, 0, .95), 30, (480, 560))}
s.view_settings.view_transform = 'AgX'
shots = []
for k, name in enumerate(VIEW.split(',')):
    at, to, fov, size = VIEWS[name]
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
    c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    s.render.resolution_x, s.render.resolution_y = size
    s.render.filepath = f'{OUT}.{k}.png'; bpy.ops.render.render(write_still=True); shots.append(f'{OUT}.{k}.png')
images = []
for p in shots:
    im = bpy.data.images.load(p); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); images.append(a.reshape(im.size[1], im.size[0], 4)); os.remove(p)
H = max(a.shape[0] for a in images)
row = np.hstack([np.pad(a, ((H - a.shape[0], 0), (0, 4), (0, 0))) for a in images])
im = bpy.data.images.new('all', row.shape[1], H); im.pixels.foreach_set(row.astype(np.float32).ravel()); im.filepath_raw = OUT; im.file_format = 'PNG'; im.save()
