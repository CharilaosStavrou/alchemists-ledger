"""
Packs the chosen Poly Haven props into two sheets, so all of them cost one draw call each.
usage: python props.py <folder with models> <out>
"""
import json, sys
import numpy as np

SHEETS = {
    # name: (cells per side, pixels per cell, [(model, material)])
    'props': (4, 512, [('wine_barrel_01', 0), ('wooden_bucket_01', 0), ('wooden_stool_01', 0), ('brass_pan_01', 0),
                       ('brass_goblets', 0), ('wooden_bowl_02', 0), ('wicker_basket_02', 0), ('wooden_cutting_board', 0),
                       ('fish_knife', 0), ('food_ginger_01', 0), ('yellow_onion', 0), ('ceramic_vase_04', 0),
                       ('ceramic_vase_02', 0), ('wooden_spoon', 0), ('wooden_axe_03', 0), ('dry_branches_medium_01', 0)]),
    'props2': (4, 512, [('wooden_stool_02', 0), ('magnifying_glass_01', 0), ('brass_vase_01', 0), ('brass_vase_03', 0),
                        ('brass_vase_04', 0), ('brass_pot_02', 0), ('ceramic_vase_01', 0), ('carved_wooden_plate', 0),
                        ('wooden_candlestick', 0), ('wooden_lantern_01', 0), ('wicker_basket_01', 0), ('brass_pot_01', 0),
                        ('brass_vase_02', 0), ('ceramic_pot', 0), ('wooden_crate_01', 0), ('bark_debris_01', 0)]),
    'furniture': (2, 1024, [('large_castle_door', 0), ('GothicCabinet_01', 0), ('treasure_chest', 0), ('wine_barrel_01', 0)]),
    'herbs': (2, 512, [('nettle_plant', 0), ('flower_heliophila', 0), ('celandine_01', 0), ('weed_plant_02', 0)]),
}
# White china becomes brown and grey stoneware. Modern lacquer becomes old wood.
TINT = {'ceramic_vase_01': (.42, .46, .44), 'ceramic_pot': (.8, .74, .68), 'wooden_stool_02': (.72, .68, .64), 'GothicCabinet_01': (1.5, 1.42, 1.35), 'treasure_chest': (.9, .84, .8), 'wooden_crate_01': (.8, .78, .76),
        'ceramic_vase_04': (.44, .33, .24), 'ceramic_vase_02': (.60, .52, .40), 'wooden_cutting_board': (.78, .74, .70), 'wooden_bucket_01': (.86, .84, .82),
        'nettle_plant': (.86, .82, .62), 'celandine_01': (.80, .84, .62), 'flower_heliophila': (.92, .86, .72)}


def material_of(sheet, model):
    """The one material whose pictures are on the sheet. A second one, a lens or a pane, is left out."""
    return next(k for m, k in SHEETS[sheet][2] if m == model)


def cell_of(sheet, model):
    side, _, items = SHEETS[sheet]
    k = [m for m, _ in items].index(model)
    return k % side, k // side, side


if __name__ == '__main__':
    from PIL import Image, ImageFilter
    src, out = sys.argv[1:3]
    for sheet, (side, px, items) in SHEETS.items():
        maps = {k: np.zeros((side * px, side * px, 4 if k == 'colour' and sheet == 'herbs' else 3), np.uint8) for k in ('colour', 'normal', 'surface')}
        for k, (model, material) in enumerate(items):
            g = json.load(open(f'{src}/{model}/{model}.gltf'))
            m = g['materials'][material]
            pbr = m['pbrMetallicRoughness']

            def picture(ref, mode='RGB'):
                if ref is None:
                    return None
                uri = g['images'][g['textures'][ref['index']]['source']]['uri']
                return np.asarray(Image.open(f'{src}/{model}/{uri}').convert(mode).resize((px, px), Image.LANCZOS))

            alpha = m.get('alphaMode', 'OPAQUE') != 'OPAQUE'
            c = picture(pbr['baseColorTexture'], 'RGBA' if sheet == 'herbs' else 'RGB').astype(float)
            if sheet == 'herbs':
                # The jpg pack has no outline of its own: around the leaves it is plain black.
                solid = Image.fromarray(c[..., :3].max(2).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6))
                c[..., 3] = np.clip((np.asarray(solid, float) - 12) * 14, 0, 255)
                # Spread the leaf colour outward, so that no black line shows at its edge.
                spread = Image.fromarray(np.dstack([c[..., :3], c[..., 3]]).astype(np.uint8), 'RGBA')
                under = Image.new('RGBA', spread.size, (74, 82, 40, 255))
                for r in (24, 10, 4, 1.5):
                    b = np.asarray(spread.convert('RGBa').filter(ImageFilter.GaussianBlur(r)).convert('RGBA'), float)
                    q = np.clip(b[..., 3:] / 40, 0, 1)
                    under = Image.fromarray(np.dstack([b[..., :3] * q + np.asarray(under, float)[..., :3] * (1 - q), np.full((px, px), 255)]).astype(np.uint8), 'RGBA')
                q = c[..., 3:] / 255
                c[..., :3] = c[..., :3] * q + np.asarray(under, float)[..., :3] * (1 - q)
            c[..., :3] *= TINT.get(model, (1, 1, 1))
            n = picture(m.get('normalTexture'))
            s = picture(pbr.get('metallicRoughnessTexture'))
            surface = np.zeros((px, px, 3)); surface[..., 0] = 255
            if s is not None:
                surface[..., 1:] = s[..., 1:]
            else:
                surface[..., 1] = 255 * pbr.get('roughnessFactor', .7)
            if pbr.get('metallicFactor', 1) == 0:
                surface[..., 2] = 0
            if s is not None and '_arm_' in g['images'][g['textures'][pbr['metallicRoughnessTexture']['index']]['source']]['uri']:
                surface[..., 0] = s[..., 0]
            x, y = (k % side) * px, (k // side) * px
            maps['colour'][y:y + px, x:x + px] = np.clip(c, 0, 255)[..., :maps['colour'].shape[2]]
            maps['normal'][y:y + px, x:x + px] = n if n is not None else (128, 128, 255)
            maps['surface'][y:y + px, x:x + px] = surface
            print(sheet, k, model, 'alpha' if alpha else '', 'normal' if n is not None else 'NO NORMAL', 'surface' if s is not None else 'no surface map')
        for k, a in maps.items():
            im = Image.fromarray(a)
            # Relief and roughness are seen less than colour: half the size is enough.
            (im if k == 'colour' else im.resize((im.width // 2, im.height // 2), Image.LANCZOS)).save(f'{out}/{sheet}.{k}.png')
