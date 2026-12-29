"""Quick renders of what garments.py has made, on the alchemist himself. usage, inside Blender: garments_look.py -- <person folder> <wear folder> <out.png> <view,view> <look> [<look> ...] [clip:time]
A look is a list of names joined by +, such as red+acorn. Views: body, back, bust, side, head, headside, hand. Needs TEX."""
import json, math, os, sys
import bpy
import numpy as np
from mathutils import Vector
PERSON, WEAR, OUT, VIEW, *more = sys.argv[sys.argv.index('--') + 1:]
TEX = os.environ['TEX']
bpy.ops.wm.open_mainfile(filepath=f'{PERSON}/person.blend')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
with bpy.data.libraries.load(f'{WEAR}/wear.blend') as (src, dst):
    dst.objects = [n for n in src.objects if '/' in n]
for o in dst.objects:
    bpy.context.scene.collection.objects.link(o); o.parent = rig
    for m in o.modifiers:
        if m.type == 'ARMATURE':
            m.object = rig
paint = json.load(open(f'{WEAR}/wear.json'))['paint']
OWN = {'body/head': ('skin', None), 'body/hands': ('skin', None), 'body/hair': ('hair', (.10, .07, .05)), 'body/brows': (None, (.1, .07, .05)), 'body/eyes': (None, (.3, .3, .3)), 'body/lashes': (None, (.05, .04, .03)), 'body/spectacles': (None, (.5, .35, .15)), 'outfit/boots': ('leather', (1, 1, 1)), 'outfit/trousers': ('wool', (1, 1, 1)), 'outfit/straps': ('leather', (1, 1, 1)), 'outfit/robe': ('wool', (.25, .30, .16)), 'outfit/hood': ('wool', (.2, .22, .12)), 'outfit/apron': ('leather', (1, 1, 1)), 'outfit/cord': ('sackcloth', (1, 1, 1)), 'outfit/pouch': ('leather', (1, 1, 1)), 'gloves/leather': ('leather', (1, 1, 1)), 'hat/cap': ('wool', (.3, .2, .13))}


def material(name):
    picture, colour = (paint[name]['picture'], paint[name]['color']) if name in paint else OWN.get(name, ('leather', (1, 1, 1)))
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    b, o = t.nodes.new('ShaderNodeBsdfPrincipled'), t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(b.outputs[0], o.inputs[0]); b.inputs['Roughness'].default_value = .35 if picture == 'iron' else .85
    v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'
    mul = t.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1; t.links.new(v.outputs[0], mul.inputs[6]); mul.inputs[7].default_value = (*(colour or (1, 1, 1)), 1)
    last = mul.outputs[2]
    p = f'{PERSON}/skin.png' if picture == 'skin' else f'{TEX}/{picture}.colour.png'
    if picture and os.path.exists(p):
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(p, check_existing=True)
        two = t.nodes.new('ShaderNodeMix'); two.data_type = 'RGBA'; two.blend_type = 'MULTIPLY'; two.inputs[0].default_value = 1; t.links.new(last, two.inputs[6]); t.links.new(i.outputs[0], two.inputs[7]); last = two.outputs[2]
        n = f'{TEX}/{picture}.normal.png'
        if os.path.exists(n):
            j = t.nodes.new('ShaderNodeTexImage'); j.image = bpy.data.images.load(n, check_existing=True); j.image.colorspace_settings.name = 'Non-Color'
            k = t.nodes.new('ShaderNodeNormalMap'); t.links.new(j.outputs[0], k.inputs[1]); t.links.new(k.outputs[0], b.inputs['Normal'])
    t.links.new(last, b.inputs['Base Color'])
    return m


meshes = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
for n, o in meshes.items():
    o.data.materials.clear(); o.data.materials.append(material(n))
s = bpy.context.scene
for t in rig.animation_data.nla_tracks:
    t.mute = True
clip = next((a for a in more if ':' in a), 'idle:0'); looks = [a for a in more if ':' not in a]
c, at = clip.split(':'); act = bpy.data.actions[c]; rig.animation_data.action = act
if act.slots:
    rig.animation_data.action_slot = act.slots[0]
s.frame_set(int(act.frame_range[1] * float(at)))
s.render.engine = 'CYCLES'; s.cycles.samples = int(os.environ.get('SAMPLES', 12)); s.cycles.use_denoising = True
w = bpy.data.worlds.new('look'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .52, .68, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75


def light(at, power, size, colour, to=(0, 0, 1.2)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = power, size, colour
    o = bpy.data.objects.new('l', l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)


light((-1.6, -2.2, 2.8), 95, .5, (1, .93, .82)); light((1.9, -.5, 1.3), 18, .8, (1, .55, .22)); light((1.5, 2.2, 2.4), 45, .8, (.8, .88, 1))
VIEWS = {'neck': ((.35, 1.25, 1.75), (0, .02, 1.45), 26, (420, 400)), 'body': ((-1.2, -3.4, 1.35), (0, 0, .88), 33, (360, 600)), 'back': ((1.5, 3.2, 1.6), (0, 0, .88), 33, (360, 600)), 'side': ((-3.5, .2, 1.3), (0, 0, .88), 33, (360, 600)), 'bust': ((-.5, -1.6, 1.6), (0, 0, 1.25), 34, (420, 480)), 'head': ((-.32, -1.1, 1.78), (0, -.03, 1.68), 24, (380, 400)), 'headside': ((-1.1, .25, 1.80), (0, -.02, 1.68), 24, (380, 400)), 'headback': ((.6, 1.1, 1.85), (0, -.02, 1.64), 26, (380, 400)), 'hand': ((-.9, -.9, 1.1), (-.30, -.08, .95), 24, (380, 400))}
s.view_settings.view_transform = 'AgX'
ALWAYS = [n for n in meshes if n.startswith('body/') and n not in ('body/hands', 'body/lenses')] + ['outfit/boots']
shots = []
for look in looks:
    ids = look.split('+'); on = set(ALWAYS)
    for n in meshes:
        f, part = n.split('/')
        if f in ids:
            on.add(n)
    robe = next((i for i in ids if i in ('red', 'yellow', 'brown', 'blue', 'master')), None)
    if not robe:
        on |= {'outfit/robe', 'outfit/cord'} | (set() if 'cloak' in ids else {'outfit/hood'})
    if robe not in ('red', 'yellow'):
        on |= {'outfit/trousers', 'outfit/straps'}
    on |= {'gloves/leather'} if not any(i in ('thick', 'fine', 'mitts', 'adepts', 'bare') for i in ids) else ({'body/hands'} if 'bare' in ids or 'mitts' in ids else set())
    if 'cap' in ids:
        on.add('hat/cap')
    for n, o in meshes.items():
        o.hide_render = n not in on
    for view in VIEW.split(','):
        at, to, fov, size = VIEWS[view]
        c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
        c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        s.render.resolution_x, s.render.resolution_y = size
        s.render.filepath = f'{OUT}.{len(shots)}.png'; bpy.ops.render.render(write_still=True); shots.append(s.render.filepath)
images = []
for p in shots:
    im = bpy.data.images.load(p); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); images.append(a.reshape(im.size[1], im.size[0], 4)); os.remove(p)
per = int(os.environ.get('PER', 6)); H = max(a.shape[0] for a in images); W = max(a.shape[1] for a in images)
tiles = [np.pad(a, ((H - a.shape[0], 0), (0, W + 4 - a.shape[1]), (0, 0))) for a in images] + [np.zeros((H, W + 4, 4), np.float32)] * (-len(images) % per)
sheet = np.vstack([np.hstack(tiles[i:i + per]) for i in range(0, len(tiles), per)][::-1])
im = bpy.data.images.new('all', sheet.shape[1], sheet.shape[0]); im.pixels.foreach_set(sheet.astype(np.float32).ravel()); im.filepath_raw = OUT; im.file_format = 'PNG'; im.save()
