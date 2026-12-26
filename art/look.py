"""Renders the corner in Blender, to judge the modelling. usage: look.py -- <out.blend> <folder> [view ...]"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
import corner, kit, stage
args = sys.argv[sys.argv.index('--') + 1:]
t = time.time()
fixed, loose = corner.build()
for o in list(fixed.values()) + [o for d in loose.values() for o in d.values()]:
    o.data.materials.append(bpy.data.materials.get(o.name.split('.')[0]) or stage.material(o.name.split('.')[0]))
for d in loose.values():
    for o in d.values():
        o.hide_render = True
n = kit.triangles(fixed.values())
print('TRIS', sum(n.values()), n)
print('LOOSE', {k: kit.triangles(d.values()) for k, d in loose.items()}, f'{time.time() - t:.0f} s')
groups = stage.lights(); stage.tint(groups); stage.room_boxes()
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.samples = int(os.environ.get('SAMPLES', 20)); s.cycles.use_denoising = True; s.cycles.max_bounces = 5
s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = 1.2
bpy.ops.wm.save_as_mainfile(filepath=args[0])
VIEWS = {'cloth': ((-1.6, 1.15, -2.6), (-1.85, .75, -3.4), 40, (800, 450)), 'shelf': ((-1.9, 1.75, -3.1), (-2.25, 1.68, -4.1), 40, (800, 450)),
         'game': ((.1, 2.05, .95), (0, 1.3, -2.05), 54, (800, 450)), 'pot': ((.75, 2.12, -1.35), (0, .72, -3.1), 46, (800, 450)),
         'table': ((-1.6, 1.5, -2.35), (-2.24, .95, -3.9), 46, (800, 450)), 'side': ((1.2, 1.55, -1.9), (2.1, 1.2, -4.1), 50, (800, 450))}
for v in args[2:]:
    stage.camera(*VIEWS[v]); s.render.filepath = f'{args[1]}/{v}.png'; bpy.ops.render.render(write_still=True)
    print('VIEW', v, f'{time.time() - t:.0f} s')
