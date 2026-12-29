# The art

These scripts build the workshop, the alchemist, the cat and the fire, from CC0 originals to the small files in `public/art`. The game does not need them to run. You need them only to change the art.

The originals (about 1.5 GB with Blender) are not in this repository.

## What you need

- [Blender 5.2 LTS](https://download.blender.org/release/Blender5.2/) with the [MPFB](https://extensions.blender.org/add-ons/mpfb/) extension
- [KTX-Software 4.4](https://github.com/KhronosGroup/KTX-Software/releases), for `toktx`
- Python 3 with `pillow numpy fonttools brotli`, and Node 22. For the cat also `scipy scikit-image fast-simplification xatlas`, for the sounds `scipy` and ffmpeg
- `python3 art/fetch.py <folder>` fetches all of this in about three minutes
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
| 7 | `publish.mjs` | Copies them to `public/art`, packs the models with gzip on the way (`shut.mjs`, nothing is lost), and lists all sizes for the loading bar |

The square has its own steps. They need the environment variables `MAKEHUMAN` (the folder with the packs), `ANIMATIONS` (the Quaternius libraries), `ORIGINALS` (Poly Haven), `TEX` (the finished PNG pictures) and `PLAN`:

| Step | Script | Makes |
|---|---|---|
| 1 | `node scripts/plan.mjs --json $PLAN` | The plan of the square as numbers, from `src/world/square/plan.ts`. Without `--json` it draws `docs/village-plan.png` |
| 2 | `village_textures.py` | Cobbles, mud, walls, roofs, leaves and the painted signs |
| 3 | `village_look.py` | Quick renders of the square from any side |
| 4 | `bake_village.py` | `village.raw.glb`, its light map, and the round picture that puddles reflect. About 25 minutes at full size |
| 5 | `village_pictures.py` | The baked light and the round picture, as the game reads them |
| 6 | `smith.py`, then `smith_textures.py`, and `smith_look.py` to judge his face | Bram: `smith.raw.glb` with his clips, and his skin, hair and apron |
| 7 | `woman.py -- <folder> elsa` (or `marta`, `rowan`), then `woman_textures.py`, and `woman_look.py`. For Tobias `tobias.py -- <folder>`, `tobias_textures.py`, and the same `woman_look.py` | Elsa, Marta, Rowan and Tobias. `QUICK=1` stops before the pictures, `PAINTED=1` keeps the old ones, `AGAIN=1` lets the cloth fall anew |
| 8 | `pack.mjs`, `afar.mjs`, `publish.mjs` | The same as for the workshop, into `public/art/village`. `pack.mjs` also gives each piece of the village a version for being seen across the square (`far/...`, its rim stays, so that no crack opens), and `afar.mjs` does the same for a person |

`village.py` models everything that stands in the square, `herbalist.py` Elsa's house and garden, `inn.py` Marta's inn, `glass.py` the house of Tobias, `tailor.py` that of Rowan. After a new `village.glb` run `node scripts/sight.mjs` with a running preview: it finds out which pieces can be seen from where. `people.py` (hair, straps, clips) and `drape.py` (cloth) are made for every villager.

## What he can wear

`DUMP=<folder>/person.pkl` lets `character.py` also save him as he stands, with `person.blend`. Then:

| Step | Script | Makes |
|---|---|---|
| 1 | `garments.py -- <person folder> <wear folder> [names]` | Every piece as `<name>.raw.glb`, and `wear.json`: how far each robe stands out round him, how far each apron reaches, and all the colours. `QUICK=1` only saves the scene, `AGAIN=1` lets the cloth fall anew |
| 2 | `garments_look.py -- <person folder> <wear folder> out.png body,back red+acorn blue+linen+cloak` | Quick pictures of any look |
| 3 | `pack.mjs mesh` for each file, then `publish.mjs - - - - - - - - <wear folder>` | `public/art/wear/<name>.glb.gz` |
| 4 | `node scripts/clothes.mjs` with a running preview | Checks 168 combinations in 6,600 pictures, and lists the worst |

What it took until nothing came through:

- **Robes are cut in two halves and dropped**: the upper part on the body, the skirt on the belt. An apron is cut over the first robe only. In the game it moves out as far as the robe that is really worn does (`fit.ts`).
- **What hangs over a robe takes its bones from the robe**, in every direction and height (`ways()` and `goAlong()` in `covered.ts`). With weights of its own a cloak looks right while he stands, and the robe comes through at the first step.
- **What lies well below something is not drawn** (`covered.ts`). Near the edges it is, because there one can look below.
- A lining has one side only. A collar is measured along the cloth and not as seen from above, or it sinks into the shoulders behind.
- The names of the simple meshes begin with `low/`. The first yellow coat was `yellow/robe`, and somebody looked for `low/` anywhere in a name.

`under.mjs` takes away what lies deep under something else, for good: the robe below the hood came through it as soon as he raised his arms.

Two things do not need Blender, and can be made again on their own:

| Script | Makes |
|---|---|
| `cat.py`, then `cat_pack.mjs` | The cat: `public/art/cat.glb.gz` and its coat. `cat_sleep.mjs` shapes it for sleeping, from the pose `curl` in `src/world/cat/pose.ts`: after a change there, pack again |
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

## How to make a villager

Bram was the first. This is what worked, in the order it is done, with the traps he fell into. Copy `smith.py`, `smith_textures.py` and `src/world/square/bram/`, and change what makes the person. A person takes about 4 minutes to build, 6 when the clothes fall anew.

| Step | Where | What to do |
|---|---|---|
| 1. Body | top of `smith.py` | Age, weight and muscle of MPFB first. Then single targets, never above 1. Shape the silhouette: one should know the person from thirty metres, by outline alone. Make both halves of the face a little different |
| 2. Face | `UNITS` in `smith.py` | Six shapes: `blink`, `smile`, `frown`, `raise`, `open`, `round`. Set `k.value = 0` for every new shape: Blender switches them on. The eyes get bones of their own, so that they can look at somebody |
| 3. Movement | `Mover` in `people.py` | Bring the clips **before** the clothes: these are fitted in the pose `stand`. `heavier()` corrects how a body of this weight stands |
| 4. Clothes | `drape.py` | See below |
| 5. Leather, straps, belts | `cloth_of()`, `strap()` | Thickness 4 to 6 mm, with an edge. The picture coordinates are metres divided by the width of the picture, so nothing is stretched. `smith.py` stops when a picture that does not repeat is asked for beyond its border |
| 6. Hair | `grow()` in `smith.py`, `strands()` and `rounded()` in `people.py` | See below |
| 7. Pictures | `smith_textures.py` | Skin 2048, leather 1024, hair 1024. The skin starts from a CC0 one, and masks from the model say where hair, dirt and red cheeks go |
| 8. Look | `smith_look.py` | `face`, `side`, `body stand:0`, `back walk:.3`, `body sit:.2`. Then in the game, at noon, in the evening and by the light of a fire |
| 9. Hands | `src/world/character/hands.ts` | See below |
| 10. Day | `bram/mind.ts`, `bram/words.ts` | Pure functions without graphics: where the person is at which hour, and what is said. Both are tested without a browser |

### Cloth

Nothing that is modelled by hand falls like linen. So it is dropped:

1. `sewn()` closes the seams of the bought garment, `finer()` gives it four times the points: one about every 12 mm. Coarser cloth cannot fold.
2. `linen()` and `woollen()` first even out the weights (`even_weights`). Otherwise a raised arm tears the armpit.
3. `fit()` pulls the garment to the body in the pose `stand`: 7 mm off the skin on the shoulders, 2 cm below the chest. This is what keeps a shirt from looking like a balloon.
4. `fall()` lets it grow by 5 to 25 % and drops it onto the body. What is too much goes into folds. Neck, belt and the ends of the sleeves hold it.
5. `Pose.back()` carries the result back to the pose of the model. Rolled sleeves and hems are built afterwards, along the edges as they fell.

`wide` says how generously a garment is cut (Bram 2.2), `long` the same for the sleeves (1.7), `cap` for the shoulders (0.07), `bend` how stiff the cloth is (linen 1.6, wool 2.4). With less than that a shoulder looks blown up from the side. With much more, one hard crease runs across the sleeve. In Blender growth only works through `shrink_min` with a negative number, and a vertex group that is 1 where nothing grows. The result is kept in `cloth.pkl`; `AGAIN=1` lets it fall anew.

The limb under a sleeve gets thinner toward its cut end and there follows the upper arm alone, so that it never comes through. The light in the game is soft: the valleys of the folds therefore carry a little painted shade (`deep_`). `movingMaterial` keeps that shade above nothing. Without this, white dots appear along folds and hems.

### Hair and beards

A beard has no border. It is grown in four coats: a dark one near the skin, the main one, single short hairs where it thins out on cheek and throat, and a few stray ones. The length is drawn from a wide distribution (`ragged`), neighbours lean the same way (`growth`), and the skin below carries a soft shadow of it.

What made it look like wire before, and must not come back:

- Each card had the light of its own angle. `rounded()` gives all of them the light of the head they grow on.
- One sharp cut-out. In the game hair is drawn twice: first what is dense, then the thin ends, see `FRINGE` in `Bram.tsx`.
- The small picture format. Hair goes through the sharp one (`pack.mjs`).
- Black and white strands side by side. The tone of the strands lies between 0.74 and 1, the colour comes from the points.

**Low needs hair of its own.** Bram's first beard on Low was a part of the fine one: the short dark coat next to the skin, without the grey one above it. It looked like dark stubble with holes. What it took:

- Hair cannot be simplified, and leaving out locks leaves gaps. So `smith.py` grows a second beard, `low/body/beard`: less than a third of the locks, each twice as wide (8 to 16 mm) and as long as the fine ones. `pack.mjs` finds a piece named `low/...` and then makes none of its own. It has 9,200 triangles and adds 0.3 MB.
- Its lower coat is nearly as grey as the upper one, and its roots are brighter (`root` in `strands()`). With so few locks one sees between them, and what is dark there reads as a hole.
- The second, soft pass is drawn on Low as well. Low has no smooth edges, so this is the only thing that makes the tips soft. For so few triangles it costs next to nothing.
- `rounded()` only helps when the material does not turn the light round on the back of a card. Low has a simpler material, and there it had been forgotten: every lock seen from behind was black. See `ROUNDED` in `surfaces.ts`.
- Low has no film curve, so the same grey looks white. There the colour of the hair is multiplied by 0.6 (`ON_LOW` in `Bram.tsx`).
- `tests/unit/bram.test.ts` fails when the beard on Low is a part of the fine one, or hangs less far down.

### Hands that hold

A hand is laid on a thing, never the other way round, and the thing must be where the arm can be. Bram's arm is 51 cm from shoulder to wrist. Before moving a tool, reckon the distance from the shoulder in the bent pose.

- `grasp(hand, spot, way, thick, pole, grip, weight)` closes a hand round a bar, with the thumb toward the end that `way` points to. Round the bar the hand turns by itself until it is in line with the forearm. `pole` is where the elbow points. `lay()` puts a flat hand down. Both return how far off the palm still is.
- A bar must lie across the forearm, never along it: then the wrist stays straight. The tongs come from beside his hip, because there his arm hangs down.
- `smith.miss` holds how far off each palm is, in metres, and `smith.bend` how far each wrist is bent. The browser test `tests/e2e/hands.spec.ts` goes through every step of the work and fails above 2.5 cm or 57 degrees. Bram has at most 0.5 cm and 39 degrees.
- When a hand does not reach: first move the place where he stands (`SPOTS`), then the grip along the handle, then the tool. Never stretch the arm.
- When the thing moves, the person moves with it. `leafAt()` in `bram/mind.ts` says where his hands meet the shutter, and he walks along as it swings.

### Women, and long skirts

`woman.py` builds all three from one description each (`WHO`). The next woman is a fourth one. What was new:

- **Clothes are not bought but sewn.** The shift, the bodice, the skirt and the apron are made from the body itself: `half_open()` draws the neckline and the opening for the laces, `hang()` ties a skirt to its bones. So they fit every body, and nothing has to be let out.
- **A skirt needs bones of its own**: twelve lines round the waist, four bones down each. `src/world/character/skirt.ts` moves them in the game: they hang, swing, and are pushed by the legs, the bench and the ground. It is pure and tested. A game without it would show legs walking through wool.
- What went wrong with it: thighs were too thick at the hip, and the skirt stood off like a barrel. A leg that stood ahead made the cloth fold up over the knee, until every second point had to keep its distance too (`joined()`). And whoever sits needs to be told where her lap is, or the front of the skirt falls through the bench.
- **When she sits down, she sits on the back of her skirt.** It comes forward on the bench and hangs down behind her calves (`seated()` in `skirt.ts`). Before, it lay in a heap on the bench and pulled the front up over her knees.
- **All three bodies are in the file**: fine, `low/` and `far/`. Whatever a level does not wear has to be hidden, or it shines through as white patches.
- **An apron takes its weights from the wool below it** (`follow()`), never from its own place. Otherwise the folds come through as soon as she walks. Under it the wool steps back by 16 mm.
- **Where two cloths meet, they must bend alike.** The linen at the armhole takes the weights of the wool near the edge. Before, it tore open in little stars.
- **A headcloth hides most of the hair**, and what shows is swept back to it. Where the ear ends is measured along its outline: a rough guess left bald skin beside it.
- **Freckles, red cheeks and earth** are painted with masks from the model. Both faces are wide awake at rest. A little `smile` belongs to Marta even when nobody looks.

### Walls and windows

- `skin()` divides a wall exactly at the edges of its openings. When two edges shared one line of points, one could look through the house beside its window.
- A window on a wall without an opening sits before it: `deep=ON`.
- What lies inside something else sees no light, and a short bar has points only at its two hidden ends. `lit_inside()` in `bake_village.py` gives them the light of their neighbours. Before, one bar of the table at the inn was black.

### Before the next one is finished

1. `npx playwright test hands`: every step, both hands.
2. A close picture of every step, at noon, in the evening and by the fire. The face also on Low and on Medium: each has its own hair, its own edges and its own light, and High says nothing about them. `work` in `scripts/screenshots.mjs` holds the person at one moment.
3. Raise the arm as high as the work needs it, and look below the armpit: there the upper arm comes through first.
4. Sit down: knees, elbow, the edge of the apron.
5. Stand under a roof at noon. `shelter` tells how much sky reaches the person. Without it a bald head turns violet.
6. `node scripts/measure.mjs high '?place=door&time=noon'`. Bram has 149,000 triangles on High and 41,000 on Low, and 2.9 MB. Elsa has 155,000 and 37,000, Marta 158,000 and 35,000, 2.4 MB each. Tobias and Rowan have 130,000 and 32,000 to 36,000. Nobody needs more. From seven metres on, everybody is drawn with the simple model, also on High.
