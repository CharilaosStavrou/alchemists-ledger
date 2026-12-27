# The art

These scripts build the workshop, the alchemist, the cat and the fire, from CC0 originals to the small files in `public/art`. The game does not need them to run. You need them only to change the art.

The originals (about 1.5 GB with Blender) are not in this repository.

## What you need

- [Blender 5.2 LTS](https://download.blender.org/release/Blender5.2/) with the [MPFB](https://extensions.blender.org/add-ons/mpfb/) extension
- [KTX-Software 4.4](https://github.com/KhronosGroup/KTX-Software/releases), for `toktx`
- Python 3 with `pillow numpy fonttools brotli`, and Node 22. For the cat also `scipy scikit-image fast-simplification xatlas`, for the sounds `scipy` and ffmpeg
- The originals named in [CREDITS.md](../CREDITS.md): Poly Haven textures at 2K and models at 1K, the MakeHuman packs, the two Quaternius libraries

## Order

| Step | Script | Makes |
|---|---|---|
| 1 | `textures.py`, `props.py`, `person_textures.py` | Graded pictures, as PNG |
| 1 | `panel.py` | Leather and worn gold for the Ledger on the screen, straight into `src/ui` |
| 2 | `look.py` | Quick renders of every station, to judge the modelling |
| 3 | `bake.py` | `room.raw.glb`, the light map, the reflections. About half an hour at full size |
| 4 | `character.py` | `person.raw.glb` with its clips |
| 5 | `fire.py` | The sheet of flames |
| 6 | `pack.mjs` | Compressed meshes (meshopt) and textures (KTX2) |
| 7 | `publish.mjs` | Copies them to `public/art` and lists their sizes for the loading bar |

Two things do not need Blender, and can be made again on their own:

| Script | Makes |
|---|---|
| `cat.py`, then `cat_pack.mjs` | The cat: `public/art/cat.glb` and its coat. `cat_sleep.mjs` shapes it for sleeping, from the pose `curl` in `src/world/cat/pose.ts`: after a change there, pack again |
| `sound.py`, with `lute.py` | Every sound, in `public/sound`. It prints peak, mean level, clipping and the seam of each loop |

`node scripts/listen.mjs` then measures the finished mix, from a quiet evening to the loudest storm.

Each script says at its top how to call it. `corner.py` models the hearth and what stands round it, `room.py` everything else, and `room.build()` puts both together. `kit.py`, `stage.py` and `bake_uv.py` are shared pieces.

Positions that the game needs too are in `src/world/layout.ts`. When a table moves there, it has to move in `room.py` as well.

## How the light works

Blender bakes three kinds of light apart: the fire, the windows, the candles. The window light was baked once, for dusk. The game gives it the colour and strength of every other hour, see `src/world/sky/hours.ts`. They sit in the red, green and blue of one light map. The game multiplies each by its own colour and strength, so baked light still flickers with the fire, and no frame time is spent on it.

The room is cut into chunks, so that what is behind the player costs nothing.

`pack.mjs` writes the largest pictures twice: at half size into `public/art/tex`, which the game needs to start, and at full size into `public/art/fine`, which it fetches afterwards.

Large surfaces read the light map. Small, dense things (jars, rope, books) carry their light on their vertices. What moves is lit by real lamps of the same strength, and is the only thing drawn into the shadow maps.
