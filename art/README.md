# The art

These scripts build the hearth corner, the alchemist and the fire, from CC0 originals to the small files in `public/art`. The game does not need them to run. You need them only to change the art.

The originals (about 1.5 GB with Blender) are not in this repository.

## What you need

- [Blender 5.2 LTS](https://download.blender.org/release/Blender5.2/) with the [MPFB](https://extensions.blender.org/add-ons/mpfb/) extension
- [KTX-Software 4.4](https://github.com/KhronosGroup/KTX-Software/releases), for `toktx`
- Python 3 with `pillow numpy fonttools brotli`, and Node 22
- The originals named in [CREDITS.md](../CREDITS.md): Poly Haven textures at 2K and models at 1K, the MakeHuman packs, the two Quaternius libraries

## Order

| Step | Script | Makes |
|---|---|---|
| 1 | `textures.py`, `props.py`, `person_textures.py` | Graded pictures, as PNG |
| 2 | `look.py` | A quick render of the corner, to judge the modelling |
| 3 | `bake.py` | `corner.raw.glb`, the light map, the reflections |
| 4 | `character.py` | `person.raw.glb` with its clips |
| 5 | `fire.py` | The sheet of flames |
| 6 | `pack.mjs` | Compressed meshes (meshopt) and textures (KTX2) |
| 7 | `publish.mjs` | Copies them to `public/art` and lists their sizes for the loading bar |

Each script says at its top how to call it. `kit.py`, `stage.py` and `bake_uv.py` are shared pieces.

## How the light works

Blender bakes three kinds of light apart: the fire, the windows, the candles. They sit in the red, green and blue of one light map. The game multiplies each by its own colour and strength, so baked light still flickers with the fire, and no frame time is spent on it.

Large surfaces read the light map. Small, dense things (jars, rope, books) carry their light on their vertices. What moves is lit by real lamps of the same strength, and is the only thing drawn into the shadow maps.
