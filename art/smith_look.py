"""Quick renders of Bram. usage: smith_look.py -- <folder with smith.blend> <out.png> <view> [shape=value ...] [clip:time]
Views: face, side, body, back. Needs TEX."""
import math, os, sys
import bpy
from mathutils import Vector
FROM, OUT, VIEW, *more = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=f'{FROM}/smith.blend')
TEX = os.environ['TEX']
s = bpy.context.scene
for m in list(bpy.data.materials):
    if not m.name.endswith('!'):
        continue
    n = {'skin': 'smithskin', 'eye': 'smitheye'}.get(m.name[:-1], m.name[:-1])
    m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    b, o = t.nodes.new('ShaderNodeBsdfPrincipled'), t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(b.outputs[0], o.inputs[0])
    v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'
    mul = t.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    t.links.new(v.outputs[0], mul.inputs[7]); t.links.new(mul.outputs[2], b.inputs['Base Color'])
    def tex(kind, data):
        p = f'{TEX}/{n}.{kind}.png'
        if not os.path.exists(p): return None
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(p, check_existing=True)
        if data: i.image.colorspace_settings.name = 'Non-Color'
        return i
    c = tex('colour', False)
    if c: t.links.new(c.outputs[0], mul.inputs[6])
    else: mul.inputs[6].default_value = (.7, .7, .7, 1)
    if n == 'smithhair': t.links.new(c.outputs[1], b.inputs['Alpha'])
    q = tex('surface', True)
    if q:
        sep = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(q.outputs[0], sep.inputs[0]); t.links.new(sep.outputs[1], b.inputs['Roughness']); t.links.new(sep.outputs[2], b.inputs['Metallic'])
    else: b.inputs['Roughness'].default_value = .08 if n == 'smitheye' else .7
    q = tex('normal', True)
    if q:
        k = t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0], k.inputs[1]); t.links.new(k.outputs[0], b.inputs['Normal'])
    if n == 'smithskin': b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.008, .003, .0015)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
if rig.animation_data:
    for t in rig.animation_data.nla_tracks: t.mute = True
if not any(':' in a for a in more): rig.data.pose_position = 'REST'
for a in more:
    if '=' in a:
        k, v = a.split('=')
        for o in bpy.data.objects:
            if o.type == 'MESH' and o.data.shape_keys and k in o.data.shape_keys.key_blocks: o.data.shape_keys.key_blocks[k].value = float(v)
    elif ':' in a:
        clip, at = a.split(':'); act = bpy.data.actions[clip]
        rig.animation_data.action = act
        if act.slots: rig.animation_data.action_slot = act.slots[0]
        s.frame_set(int(act.frame_range[1] * float(at)))
s.render.engine = 'CYCLES'; s.cycles.samples = int(os.environ.get('SAMPLES', 28)); s.cycles.use_denoising = True; s.cycles.transparent_max_bounces = 32
w = bpy.data.worlds.new('look'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .52, .68, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
def light(at, power, size, colour, to=(0, 0, 1.5)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = power, size, colour
    o = bpy.data.objects.new('l', l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)
light((-1.6, -1.8, 2.8), 75, .5, (1, .93, .82)); light((1.9, -.5, 1.3), 16, .8, (1, .55, .22))
eye, to, fov, size = {'face': ((-.10, -1.02, 1.64), (0, -.04, 1.585), 20, (560, 640)), 'quarter': ((-.52, -.86, 1.66), (0, -.03, 1.58), 21, (560, 640)), 'side': ((-1.05, -.1, 1.6), (0, -.03, 1.58), 21, (560, 640)),
                      'body': ((-1.2, -3.3, 1.45), (0, 0, .9), 36, (560, 820)), 'back': ((1.4, 3.2, 1.6), (0, 0, .9), 36, (560, 820))}[VIEW]
c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); o.location = eye; o.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'AgX'
s.render.filepath = OUT; bpy.ops.render.render(write_still=True)
