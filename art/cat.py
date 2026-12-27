"""
Turns a scanned garden statue (Poly Haven, CC0) into the workshop cat: paints a ginger tabby coat on its shape.
usage, inside Blender: cat.py     writes fur.colour.png into TEX and cat.npz next to it, which room.py picks up.
The fur itself grows in the game, layer by layer (src/world/Cat.tsx).
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from kit import V, noise3
ORIGINALS, TEX = os.environ['ORIGINALS'], os.environ['TEX']
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'{ORIGINALS}/concrete_cat_statue/concrete_cat_statue.gltf')
o = next(q for q in bpy.data.objects if q.type == 'MESH')
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
TRIS = 4200


def points(mesh):
    n = len(mesh.vertices); co, no = np.empty(n * 3), np.empty(n * 3)
    mesh.vertices.foreach_get('co', co); mesh.vertices.foreach_get('normal', no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    return np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1)


ramp = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
p0, _ = points(o.data)
LOW, HIGH = p0.min(0), p0.max(0)
size = HIGH - LOW
# Fractions of the statue: 0..1 to the right, up, and toward the face.
frac = lambda p: (p - LOW) / size
front = frac(p0)[frac(p0)[:, 1] > .75][:, 2].mean() > .5
print('CAT size', size.round(3), 'the face looks along', '+z' if front else '-z')


def coat(p, n):
    """Colour and length of the fur at every point."""
    f = frac(p)
    z = f[:, 2] if front else 1 - f[:, 2]
    x, y = np.abs(p[:, 0] - (LOW[0] + HIGH[0]) / 2) / size[0] * 2, f[:, 1]
    nz = n[:, 2] if front else -n[:, 2]
    warp = noise3(p, 22, 3, 2)
    head = ramp(y, .60, .68)
    # Along the back, from the neck to the root of the tail, bands run round the body.
    back = (1 - y) * .9 + (1 - z) * .55
    stripes = ramp(np.sin(back * 46 + warp * 2.6 + x * 1.2), .15, .75) * (.55 + .45 * ramp(noise3(p, 9, 2, 5), -.3, .3))
    brow = ramp(np.sin((p[:, 0] - (LOW[0] + HIGH[0]) / 2) / size[0] * 34 + warp * 1.2), .2, .8) * ramp(y, .82, .88) * (1 - ramp(y, .97, 1.0))
    cheek = ramp(np.sin(y * 74 + warp * 2), .3, .8) * ramp(x, .42, .62)
    dark = stripes * (1 - head) * (1 - .85 * ramp(nz, .25, .75) * ramp(z, .5, .75)) + np.maximum(brow, cheek * .8) * head
    ginger, brown, cream = V([.60, .29, .105]), V([.27, .115, .040]), V([.86, .74, .56])
    c = ginger * (1 + .18 * noise3(p, 40, 2, 8))[:, None] * (.86 + .24 * y)[:, None]
    c = c * (1 - dark[:, None] * .85) + brown * dark[:, None] * .85
    # Cream: chest, chin and muzzle, paws, belly.
    chest = ramp(nz, .15, .7) * ramp(z, .52, .72) * ramp(y, .30, .42) * (1 - ramp(y, .60, .66)) * (1 - ramp(x, .30, .55))
    muzzle = np.clip(1.5 * np.exp(-(x / .30) ** 2 - ((y - .690) / .036) ** 2) - .12, 0, 1) * ramp(z, .80, .90)
    paws = (1 - ramp(y, .07, .12)) * ramp(z, .62, .74)
    pale = np.clip(np.maximum(np.maximum(chest, muzzle), paws) + warp * .12, 0, 1)
    c = c * (1 - pale[:, None]) + cream * pale[:, None]
    nose = np.clip(1.6 * np.exp(-(x / .085) ** 2 - ((y - .728) / .012) ** 2) - .2, 0, 1) * ramp(z, .93, .97)
    c = c * (1 - nose[:, None]) + V([.42, .17, .13]) * nose[:, None]
    ear = ramp(y, .87, .93) * ramp(nz, .2, .6) * ramp(x, .18, .3)
    c = c * (1 - .6 * ear[:, None]) + V([.62, .36, .28]) * .6 * ear[:, None]
    length = .010 * (1 - .72 * head) * (1 - .55 * (1 - ramp(y, .10, .22)) * ramp(z, .5, .7)) + .004 * chest + .003 * head * ramp(x, .5, .8)
    length = length * (1 - .85 * nose) * (1 - .5 * ear)
    length *= 1 - .7 * ramp(z, .9, .97) * head
    return np.clip(c, 0, 1), length


# Paint on a fine mesh, then carry the paint over to the picture that belongs to the statue.
fine = o.copy(); fine.data = o.data.copy(); bpy.context.scene.collection.objects.link(fine)
m = fine.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 2; m.subdivision_type = 'SIMPLE'
mesh = bpy.data.meshes.new_from_object(fine.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bpy.data.objects.remove(fine)
fine = bpy.data.objects.new('fine', mesh); bpy.context.scene.collection.objects.link(fine)
p, n = points(mesh)
c, _ = coat(p, n)
col = mesh.color_attributes.new('Coat', 'FLOAT_COLOR', 'POINT')
col.data.foreach_set('color', np.hstack([c, np.ones((len(c), 1))]).ravel())
mat = bpy.data.materials.new('coat'); mat.use_nodes = True
t = mat.node_tree; t.nodes.clear()
v_, ao, mul, em, out, tgt = (t.nodes.new(k) for k in ('ShaderNodeVertexColor', 'ShaderNodeAmbientOcclusion', 'ShaderNodeMix', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeTexImage'))
v_.layer_name = 'Coat'; ao.inputs['Distance'].default_value = .012; ao.samples = 16
mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = .85
t.links.new(v_.outputs[0], mul.inputs[6]); t.links.new(ao.outputs[0], mul.inputs[7]); t.links.new(mul.outputs[2], em.inputs[0]); t.links.new(em.outputs[0], out.inputs[0])
im = bpy.data.images.new('fur', 1024, 1024, alpha=False); tgt.image = im; t.nodes.active = tgt
mesh.materials.clear(); mesh.materials.append(mat)
bpy.ops.object.select_all(action='DESELECT'); fine.select_set(True); bpy.context.view_layer.objects.active = fine
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.render.bake.margin = 12
bpy.ops.object.bake(type='EMIT')
px = np.empty(1024 * 1024 * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(1024, 1024, 4)
# The closed eyes, the mouth and the nostrils are dark creases in the photograph of the statue.
photo = next(i for i in bpy.data.images if 'diff' in i.name or 'diff' in i.filepath)
ph = np.empty(photo.size[0] * photo.size[1] * 4, np.float32); photo.pixels.foreach_get(ph)
lum = ph.reshape(photo.size[1], photo.size[0], 4)[..., :3].mean(2)
if lum.shape != (1024, 1024):
    k = lum.shape[0] // 1024; lum = lum.reshape(1024, k, 1024, k).mean((1, 3))


def blur(a, r):
    q = np.arange(-3 * r, 3 * r + 1); g = np.exp(-(q / r) ** 2 / 2); g /= g.sum()
    a = np.apply_along_axis(lambda v: np.convolve(v, g, 'same'), 0, a)
    return np.apply_along_axis(lambda v: np.convolve(v, g, 'same'), 1, a)


ratio = blur(lum, 1) / np.maximum(blur(lum, 22), .02)
crease = np.clip((ratio - .34) / .30, .10, 1)[..., None]
px[..., :3] *= crease
im.pixels.foreach_set(px.ravel())
im.filepath_raw = f'{TEX}/fur.colour.png'; im.file_format = 'PNG'; im.save()

# The light mesh the game gets: places, faces, picture corners, and how long the fur is.
d = o.modifiers.new('less', 'DECIMATE'); d.ratio = TRIS / sum(len(q.vertices) - 2 for q in o.data.polygons)
mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
p, n = points(mesh)
_, length = coat(p, n)
uv = np.empty(len(mesh.loops) * 2); mesh.uv_layers[0].data.foreach_get('uv', uv)
faces = np.array([tuple(q.vertices) for q in mesh.polygons])
p = p - V([(LOW[0] + HIGH[0]) / 2, LOW[1], (LOW[2] + HIGH[2]) / 2])
if not front:
    p = p * V([-1, 1, -1])
np.savez(f'{TEX}/cat.npz', v=p, f=faces, uv=uv.reshape(-1, 2), length=length)
print('CAT', len(p), 'points', len(faces), 'faces, fur up to', length.max().round(4))
