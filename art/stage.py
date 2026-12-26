"""Materials and lights in Blender, only for baking and for looking at the work. usage: see build.sh"""
import bpy, math, os
from mathutils import Vector

TEX = os.environ['TEX']
PLAIN = {'glass': (.8, .9, .85), 'liquid': (1, 1, 1), 'wax': (.86, .78, .62)}


ALIAS = {'mortar': 'plaster'}


def picture(name, kind, data=False):
    name = ALIAS.get(name, name)
    path = f'{TEX}/{name}.{kind}.png'
    if not os.path.exists(path):
        return None
    im = bpy.data.images.load(path, check_existing=True)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    link = t.links.new

    def tex(kind, data=False):
        im = picture(name, kind, data)
        if im is None:
            return None
        n = t.nodes.new('ShaderNodeTexImage'); n.image = im
        return n

    colour = t.nodes.new('ShaderNodeVertexColor'); colour.layer_name = 'Color'
    c = tex('colour') or tex('alpha')
    if c:
        mul = t.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
        link(c.outputs[0], mul.inputs[6]); link(colour.outputs[0], mul.inputs[7]); link(mul.outputs[2], b.inputs['Base Color'])
        if name in ('herbs', 'web'):
            link(c.outputs[1], b.inputs['Alpha'])
    else:
        link(colour.outputs[0], b.inputs['Base Color'])
    s = tex('surface', True)
    if s:
        sep = t.nodes.new('ShaderNodeSeparateColor'); link(s.outputs[0], sep.inputs[0])
        link(sep.outputs[1], b.inputs['Roughness']); link(sep.outputs[2], b.inputs['Metallic'])
    n = tex('normal', True)
    if n:
        k = t.nodes.new('ShaderNodeNormalMap'); link(n.outputs[0], k.inputs[1]); link(k.outputs[0], b.inputs['Normal'])
    if name == 'pane':
        d = t.nodes.new('ShaderNodeTexImage'); d.image = picture('dusk', 'colour')
        link(d.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.4
        b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Roughness'].default_value = .1
    if name == 'glass':
        b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = .04
    if name == 'liquid':
        b.inputs['Roughness'].default_value = .05
    if name == 'wax':
        b.inputs['Roughness'].default_value = .45; b.inputs['Subsurface Weight'].default_value = .4; b.inputs['Subsurface Radius'].default_value = (.02, .012, .006)
    return m


CANDLES = [(-1.76, 1.051, -3.97), (1.02, 2.131, -3.03), (1.13, 2.031, -3.08)]
LAMP = [(math.cos(i * 1.2566) * .5, 2.86, .8 + math.sin(i * 1.2566) * .5) for i in range(5)]


def lights():
    """Three groups, one for each kind of light in the room."""
    groups = {'fire': [], 'window': [], 'candles': []}

    def point(group, at, watts, radius, name):
        l = bpy.data.lights.new(name, 'POINT'); l.energy = watts; l.shadow_soft_size = radius
        o = bpy.data.objects.new(name, l); o.location = (at[0], -at[2], at[1])
        bpy.context.scene.collection.objects.link(o); groups[group].append(o)

    # The fire: a low heap of flames under and in front of the pot.
    for i, (x, y, z, w) in enumerate(((-.2, .34, -2.72, 34), (.22, .36, -2.7, 34), (0, .44, -2.5, 44), (.02, .32, -3.2, 30), (-.36, .4, -3.0, 16), (.38, .4, -3.02, 16))):
        point('fire', (x, y, z), w, .11, f'fire{i}')
    for i, at in enumerate(CANDLES):
        point('candles', (at[0], at[1] + .025, at[2]), 3.4, .012, f'candle{i}')
    for i, at in enumerate(LAMP):
        point('candles', (at[0], at[1] + .03, at[2]), 4.0, .02, f'lamp{i}')

    def area(at, look, size, watts, name):
        l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = watts
        o = bpy.data.objects.new(name, l); o.location = (at[0], -at[2], at[1])
        d = Vector((look[0] - at[0], -(look[2] - at[2]), look[1] - at[1]))
        o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o); groups['window'].append(o)

    area((2.12, 1.74, -4.47), (2.02, .9, -2.4), (.6, .86), 46, 'north window')
    area((-5.62, 1.86, 2.35), (-3, .9, 1.9), (1.5, 1.3), 60, 'west window')
    return groups


TINTS = {'fire': (1, .46, .16), 'window': (.36, .56, 1), 'candles': (1, .62, .3)}


def tint(groups, on=True):
    for g, objs in groups.items():
        for o in objs:
            o.data.color = TINTS[g] if on else (1, 1, 1)


def room_boxes():
    """What the rest of the room still blocks: west, south and east walls, and the furniture of Phase 1."""
    boxes = [((-5.62, 1.75, -1.4), (.1, 3.5, 5.9)), ((-5.62, 1.75, 3.75), (.1, 3.5, 1.2)), ((-5.62, .6, 2.35), (.1, 1.2, 1.6)), ((-5.62, 3.0, 2.35), (.1, 1.0, 1.6)),
             ((5.6, 1.75, 0), (.1, 3.5, 8.7)), ((0, 1.75, 4.35), (11.2, 3.5, .1)),
             ((-4.1, .9, -3.78), (1.9, .07, .9)), ((4.05, .9, -3.78), (2, .07, .9)), ((-5.17, 1.17, -.8), (.62, 2.3, 2.4)), ((-4.92, .78, 2.35), (1.14, .07, 2.08)),
             ((4.98, .9, -.5), (1, .07, 2.08)), ((5.22, 1.1, 2.75), (.5, 2.2, 1.6)), ((3.2, .6, 3.86), (.92, .6, .66)), ((-2.3, .47, 3.78), (.66, .94, .66)), ((-1.45, .4, 3.8), (.6, .8, .6))]
    m = bpy.data.materials.new('box'); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.36, .27, .19, 1)
    out = []
    for at, size in boxes:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(at[0], -at[2], at[1]), scale=(size[0], size[2], size[1]))
        o = bpy.context.object; o.data.materials.append(m); o.name = 'box'; out.append(o)
    return out


def camera(eye, look, fov, size):
    s = bpy.context.scene
    c = bpy.data.cameras.new('eye'); o = bpy.data.objects.new('eye', c); s.collection.objects.link(o)
    o.location = (eye[0], -eye[2], eye[1])
    o.rotation_euler = Vector((look[0] - eye[0], -(look[2] - eye[2]), look[1] - eye[1])).to_track_quat('-Z', 'Y').to_euler()
    c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); c.clip_start = .02
    s.camera = o; s.render.resolution_x, s.render.resolution_y = size
