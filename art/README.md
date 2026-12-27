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

The square has its own steps. They need the environment variables `MAKEHUMAN` (the folder with the packs), `ANIMATIONS` (the Quaternius libraries), `ORIGINALS` (Poly Haven), `TEX` (the finished PNG pictures) and `PLAN`:

| Step | Script | Makes |
|---|---|---|
| 1 | `node scripts/plan.mjs --json $PLAN` | The plan of the square as numbers, from `src/world/square/plan.ts`. Without `--json` it draws `docs/village-plan.png` |
| 2 | `village_textures.py` | Cobbles, mud, walls, roofs, leaves and the painted signs |
| 3 | `village_look.py` | Quick renders of the square from any side |
| 4 | `bake_village.py` | `village.raw.glb`, its light map, and the round picture that puddles reflect. About 25 minutes at full size |
| 5 | `smith.py`, then `smith_textures.py`, and `smith_look.py` to judge his face | Bram: `smith.raw.glb` with his clips, and his skin, hair and apron |
| 6 | `pack.mjs`, `publish.mjs` | The same as for the workshop, into `public/art/village` |

`village.py` models everything that stands in the square, `people.py` holds what the alchemist and Bram have in common.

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

## How the light works outside

In the square the sun moves, so its light cannot be baked. Three things are baked, once, and each keeps its own channel: how much **sky** reaches a place, the glow of the **forge**, and the **lamps** with the lit windows. The game gives each the colour and strength of the hour and the weather.

The **sun and the moon** shine live. Their shadow comes from a map of 2048 x 2048 points that covers the whole corner. It is drawn again only when the sun has moved by a seventh of a degree, about three times in a second, and from the simple models in `low/`, so most frames do not pay for it. People have a small map of their own, which follows the player and is drawn in every frame.

**Rain** is not baked either: stones know from the baked sky how open they lie, get dark and shiny there, and stay dry under a roof. Puddles stand where the ground is lowest, which is painted into the ground by `village.py`.
