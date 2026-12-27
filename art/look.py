"""
Renders the workshop in Blender, to judge the modelling. usage: look.py -- <out.blend> <folder> [view ...]
With ONLY=<folder of a .blend made earlier> nothing is built again, it only renders.
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
args = sys.argv[sys.argv.index('--') + 1:]
t = time.time()
import stage
if os.environ.get('ONLY'):
    bpy.ops.wm.open_mainfile(filepath=args[0])
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
    import kit, room
    fixed, loose = room.build()
    for o in list(fixed.values()) + [o for d in loose.values() for o in d.values()]:
        o.data.materials.append(bpy.data.materials.get(o.name.split('.')[0]) or stage.material(o.name.split('.')[0]))
    # What moves is shown where it rests.
    at = {'pestle': (room.MORTAR[0] + .02, room.MORTAR[1] + .07, room.MORTAR[2]), 'post_lid': (1.75, .33 + .42, 2.58 + .26), 'letter': (-3.0, room.DESK + .002, 2.66),
          'ledger_board': (room.BOOK[0], room.DESK + .096, room.BOOK[2] + .23), 'ledger_under': (room.BOOK[0], room.DESK + .008, room.BOOK[2] + .23)}
    import math
    for name, d in loose.items():
        for o in d.values():
            o.hide_render = name not in at
            if name in at:
                x, y, z = at[name]; o.location = (x, -z, y)
                if name.startswith('ledger'):
                    o.rotation_euler = (0, 0, math.pi / 2)
    n = kit.triangles(fixed.values())
    print('TRIS', sum(n.values()), dict(sorted(n.items(), key=lambda q: -q[1])))
    print('LOOSE', {k: sum(kit.triangles(d.values()).values()) for k, d in loose.items()}, f'{time.time() - t:.0f} s')
    stage.tint(stage.lights(room.CANDLES))
    bpy.ops.wm.save_as_mainfile(filepath=args[0])
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.samples = int(os.environ.get('SAMPLES', 20)); s.cycles.use_denoising = True; s.cycles.max_bounces = 5
s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = float(os.environ.get('EXPOSURE', 1.2))
big, small = (960, 516), (640, 480)
VIEWS = {'north': ((.4, 1.9, 2.4), (0, 1.2, -2), 56, big), 'south': ((-.3, 1.9, -1.0), (.2, 1.2, 3), 60, big), 'west': ((2.2, 1.9, .5), (-3.5, 1.2, .6), 58, big), 'east': ((-2.2, 1.9, -.2), (3.5, 1.2, -.2), 58, big),
         'desk': ((-2.03, 1.75, 1.97), (-3.28, .85, 1.97), 46, big), 'shelf': ((-1.56, 1.66, -.34), (-3.48, 1.2, -.25), 46, big), 'mortar': ((-2.3, 1.71, -1.56), (-2.98, .97, -2.5), 46, big), 'cauldron': ((.75, 2.12, -.1), (0, .72, -1.85), 46, big),
         'alembic': ((1.78, 1.59, -1.03), (3.26, 1.27, -1.29), 46, big), 'bottling': ((1.99, 1.55, .66), (3.27, 1.09, .74), 46, big), 'delivery': ((2.23, 1.84, .92), (1.69, .82, 2.56), 46, big), 'title': ((-2.0, 1.5, 1.9), (-3.3, .95, 2.02), 40, big),
         'lamp': ((1.3, 1.7, 1.7), (0, 2.5, .35), 40, small), 'rug': ((1.2, 1.6, 2.4), (0, 0, .7), 46, small), 'stone': ((-.2, 1.4, .2), (-1.2, 1.3, -1.6), 40, small), 'door': ((.2, 1.6, .2), (-.6, 1.2, 3), 50, small), 'cabinet': ((1.6, 1.7, .6), (3.1, 1.1, 2.7), 50, small)}
for v in args[2:]:
    stage.camera(*VIEWS[v]); s.render.filepath = f'{args[1]}/{v}.png'; bpy.ops.render.render(write_still=True)
    print('VIEW', v, f'{time.time() - t:.0f} s')
