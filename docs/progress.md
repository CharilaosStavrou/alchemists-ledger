# Tobias and Rowan: where this stands

Branch `tobias-rowan`. This file goes away at the end. Do not merge before Harris says so.

## Done

- **Step 1.** The heaviest view of the square takes 83 % of the time of the heaviest view of the workshop (it was 92 to 97 %), with 64 % of
  its triangles and 63 % of its draw calls. Measured with `node scripts/heaviest.mjs sweep high 6`. What did it: people just outside the
  picture or behind a wall are no longer drawn, pieces that stand behind others are skipped (`scripts/sight.mjs`), pieces are drawn from
  near to far, the forge has no shadow map when nobody is close, soft hair only near by, fewer samples for the shadow of the sun.

- **Step 2, in work.** Both houses are modelled (`art/glass.py`, `art/tailor.py`), with ways, solids, shutters, sun through glass, the line
  with wool, and the daily rounds of both people (`src/world/square/tobias`, `rowan`). Their words are in `src/i18n/east.ts`.
- **Step 6, in work.** The 20 letters and the rule of the tale (`src/trade/tale.ts`) are written.

## Next

- Until the two people exist (`art/tobias.py`, Rowan in `art/woman.py`) the game does not compile on this branch: `Neighbour.tsx` asks for them.
- Bake, pack and publish the village, run `scripts/sight.mjs`, mount `Shops`, doors, furnace light, sounds.
- Then the steps as they were asked: people, clothes, glass, story, balance, finish.

## How to rebuild the art

1. `python3 art/fetch.py /home/user/art-src` fetches Blender, MPFB, KTX and all originals (3 minutes).
2. Variables: `MAKEHUMAN=…/mh ANIMATIONS=…/anim ORIGINALS=…/originals TEX=…/tex PLAN=…/plan.json TOKTX=…/ktx/*/bin/toktx`
3. The order of the scripts is in `art/README.md`.
4. After every new `village.glb`: `node scripts/sight.mjs` with a running preview.
