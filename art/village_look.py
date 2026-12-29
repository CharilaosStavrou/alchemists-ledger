"""Quick renders of the square, to judge the modelling. usage: village_look.py -- <out folder> <samples> <width> [view ...]. SAVE=file.blend keeps the scene."""
import math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Vector
OUT, SAMPLES, WIDTH, *views = sys.argv[sys.argv.index('--') + 1:]
SAVED = os.environ.get('SAVE')
VIEWS = {'door': ((-.3, 1.75, 4.2), (1.0, 1.35, 12), 54), 'smithy': ((-.6, 2.0, 8.6), (-7.2, 1.2, 12.6), 54), 'home': ((1.6, 1.9, 12.8), (-.6, 2.5, 3.4), 60), 'well': ((.8, 1.9, 10.4), (6.4, 1.0, 14.6), 54), 'bram': ((-4.7, 1.62, 11.4), (-7.2, 1.35, 12.6), 44),
         'west': ((-2.2, 1.9, 5.2), (-10, 1.2, 6.8), 56), 'east': ((1.5, 1.9, 8), (12, 2, 9), 56), 'north': ((4.4, 1.9, 8.4), (5.8, 1.6, 1), 56), 'yard': ((-7.6, 1.8, 6.0), (-4.6, 1.6, .5), 60), 'gate': ((-7.9, 1.9, 5.7), (-20, 1.0, 5), 58), 'top': ((4, 30, 34), (3.5, 0, 12), 50),
         'elsa': ((7.6, 1.8, 10.4), (10.6, 1.35, 4.0), 56), 'herbs': ((11.6, 1.65, 7.4), (11.7, 1.35, 4.2), 52), 'door_elsa': ((9.3, 1.6, 6.4), (9.45, 1.25, 2.6), 46), 'garden': ((9.6, 1.9, 8.2), (7.4, .5, 5.2), 52),
         'hearth_elsa': ((9.5, 1.55, 4.6), (9.95, .55, 1.9), 34), 'hearth_inn': ((9.3, 1.5, 21.2), (8.9, .5, 24.0), 36), 'hat': ((6.2, 1.25, 21.9), (6.85, .5, 20.2), 26),
         'cart': ((7.6, 1.8, 10.4), (5.0, 1.1, 1.6), 20), 'cart_near': ((7.6, 1.65, 6.4), (4.9, 1.1, 1.6), 44),
         'inn': ((8.4, 1.9, 14.2), (9.9, 2.2, 22), 62), 'tables': ((9.2, 1.8, 17.6), (11.4, .7, 21.0), 56), 'door_inn': ((9.6, 1.6, 19.0), (9.6, 1.35, 23.5), 50), 'barrels': ((9.3, 1.7, 18.4), (6.8, .7, 21.6), 52), 'eastside': ((6.4, 1.9, 9.0), (13.6, 2, 12.4), 62), 'glass': ((11.0, 1.8, 11.4), (14.6, 1.4, 8.4), 58), 'counter_glass': ((12.2, 1.62, 9.6), (15.2, 1.25, 9.3), 58), 'furnace': ((13.2, 1.55, 9.45), (17.2, 1.15, 9.1), 50), 'swan': ((12.35, 1.62, 6.5), (13.8, 1.45, 5.95), 40), 'cloth': ((10.8, 1.85, 14.6), (14.2, 1.7, 17.0), 62), 'counter_cloth': ((12.3, 1.65, 15.3), (15.4, 1.15, 16.2), 58), 'table_cloth': ((13.2, 1.7, 15.2), (14.05, .85, 16.3), 50), 'lane': ((11.6, 1.8, 12.9), (17.0, 1.4, 12.4), 56), 'vat': ((12.0, 1.7, 20.2), (14.4, .9, 21.0), 52), 'coat': ((11.9, 1.55, 14.0), (13.05, 1.0, 14.4), 48),
         'south': ((3.4, 1.9, 13.6), (1.0, 1.6, 23), 60)}
t0 = time.time()
if SAVED and os.path.exists(SAVED):
    bpy.ops.wm.open_mainfile(filepath=SAVED)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
    import stage, village
    stage.CUT = ('greens',); stage.ALIAS = {'sandheap': 'sand', 'mortar': 'plaster', 'flutter': 'bleached'}
    fixed, loose = village.build()
    n = {k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in fixed.items()}
    print('TRIS', sum(n.values()), sorted(n.items(), key=lambda q: -q[1]))
    print('LOOSE', {k: sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in d.values()) for k, d in loose.items()})
    for k, o in fixed.items():
        m = stage.material(k); o.data.materials.append(m); t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Metallic'].default_value = 0
        if k in ('coal', 'panes'):
            b.inputs['Emission Color'].default_value = (1, .32, .06, 1) if k == 'coal' else (1, .62, .3, 1); b.inputs['Emission Strength'].default_value = 5 if k == 'coal' else .25
        if k == 'glass':
            b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = .03
        if k == 'water':
            b.inputs['Roughness'].default_value = .05
        if k.startswith('ground'):
            for l in list(b.inputs['Base Color'].links): t.links.remove(l)
            last = None; sep = t.nodes.new('ShaderNodeSeparateColor'); v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; t.links.new(v.outputs[0], sep.inputs[0])
            for i, name in enumerate(('cobble', 'mud', 'turf', 'sand')):
                im = t.nodes.new('ShaderNodeTexImage'); im.image = stage.picture(name, 'colour')
                if last is None: last = im.outputs[0]
                else:
                    x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; t.links.new(sep.outputs[i - 1], x.inputs[0]); t.links.new(last, x.inputs[6]); t.links.new(im.outputs[0], x.inputs[7]); last = x.outputs[2]
            t.links.new(last, b.inputs['Base Color']); nm = t.nodes.new('ShaderNodeTexImage'); nm.image = stage.picture('cobble', 'normal', True); q = t.nodes.new('ShaderNodeNormalMap'); t.links.new(nm.outputs[0], q.inputs[1]); t.links.new(q.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = .8
    import math as m_
    AT = {'swan': ((13.70, 1.02, 5.98), m_.pi / 2), 'drying': ((15.95, 2.06, 12.5), 0), 'drying_new': ((15.95, 2.06, 12.5), 0), 'shutter_glass_up': ((13.46, 2.46, 9.45), 0, 1.45), 'shutter_cloth_up': ((13.46, 2.38, 16.0), 0, 1.45), 'shutter_glass_low': ((13.44, .86, 9.45), 0, 3.05), 'shutter_cloth_low': ((13.44, .74, 16.0), 0, 3.05)}   # what moves, where it stands most of the day
    for name, d in loose.items():
        for part, o in d.items():
            o.hide_render = name not in AT
            if name in AT:
                (x, y, z), turn, *tip = AT[name]; o.location = (x, -z, y); o.rotation_euler = (0, tip[0] if tip else 0, turn); o.data.materials.append(bpy.data.materials.get(part) or stage.material(part))
    v_ = dict(fixed); f_ = village.P['GLASS']['furnace']['mouth']; l = bpy.data.lights.new('f', 'POINT'); l.energy = 90; l.color = (1, .45, .16); l.shadow_soft_size = .15; o = bpy.data.objects.new('f', l); bpy.context.scene.collection.objects.link(o); o.location = (f_['x'] - .2, -f_['z'], f_['y'])
    s = bpy.context.scene
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .58, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 4.2; l.angle = .01; l.color = (1, .92, .78); o = bpy.data.objects.new('sun', l); s.collection.objects.link(o); o.rotation_euler = (math.radians(48), 0, math.radians(38))
    if SAVED: bpy.ops.wm.save_as_mainfile(filepath=SAVED)
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.samples = int(SAMPLES); s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.cycles.transparent_max_bounces = 16; s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = float(os.environ.get('EXPOSURE', 0)); s.view_settings.look = 'AgX - Medium High Contrast' if False else 'None'
s.render.resolution_x = int(WIDTH); s.render.resolution_y = int(int(WIDTH) * 1032 / 1920)
print('BUILT', round(time.time() - t0))
c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); s.collection.objects.link(co); s.camera = co; c.sensor_fit = 'VERTICAL'; c.clip_start = .05; c.clip_end = 300
for v in views or VIEWS:
    e, t, f = VIEWS[v]; e, t = (Vector((q[0], -q[2], q[1])) for q in (e, t)); co.location = e; co.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); c.angle = math.radians(f)
    s.render.filepath = f'{OUT}/{v}.png'; bpy.ops.render.render(write_still=True)
print('DONE', round(time.time() - t0))
