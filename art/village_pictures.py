"""Turns what bake_village.py leaves behind into pictures: the light map, ready for pack.mjs, and the round one that puddles mirror.
usage: python3 village_pictures.py <village bake folder> <folder for pack.mjs>"""
import os, shutil, sys
import numpy as np
from PIL import Image
bake, to = sys.argv[1:3]
os.makedirs(to, exist_ok=True)
shutil.copy(f'{bake}/light.png', f'{to}/village.light.png')
a = np.load(f'{bake}/round.npy')
Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{bake}/round.png')
print(f'{to}/village.light.png, {bake}/round.png {a.shape}')
