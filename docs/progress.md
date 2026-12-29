# Tobias and Rowan: where this stands

Branch `tobias-rowan`. This file goes away at the end. Do not merge before Harris says so.

## Done

- **Step 1.** The heaviest view of the square takes 83 % of the time of the heaviest view of the workshop (it was 92 to 97 %). Measured
  twice with `node scripts/heaviest.mjs sweep high 6`; the next time is in step 7.
- **Step 2.** Both houses stand, are open, baked and published. `scripts/sight.mjs` and `scripts/plan.mjs` have been run on them.
- **Step 3.** Tobias and Rowan live in the square. Close pictures have been sent.
- **Step 4.** The clothes: `art/garments.py` makes them, `src/world/character/closet.ts`, `fit.ts`, `covered.ts`, `outfit.ts` dress him,
  `scripts/clothes.mjs` checks every combination (worst look: 14 pixels of 4 mm in a picture; it was 70).
- **Step 5.** Finer bottles, lens, tall jar and glass head are for sale, visible, and do something.
- **Step 6.** The letters are written, the rule is in `src/trade/tale.ts`. In the simulation it ends between day 16 and 24.
- **Step 7, in part.** `npm run days` plays with the new shops.

## Next

- Look at the worst combinations of clothes in the game, and at him brewing, sitting and talking in them.
- See the end of the story in the square (`useGame.setState` with `past: ['tobias32', 'rowan33']` and `served` of 8 each).
- Heaviest view again, sizes. Look at the corner at noon, evening, night and in rain at 1920 x 1032.
- Tests in the browser, CREDITS.md, README, art/README.md, one full run of everything. Then remove this file.

## How to rebuild the art

1. `python3 art/fetch.py /home/user/art-src` fetches Blender, MPFB, KTX and all originals (3 minutes).
2. Variables: `MAKEHUMAN=…/mh ANIMATIONS=…/anim ORIGINALS=…/originals TEX=…/tex PLAN=…/plan.json TOKTX=…/ktx/*/bin/toktx`
3. The order of the scripts is in `art/README.md`.
4. After every new `village.glb`: `node scripts/sight.mjs` with a running preview. After every new garment: `node scripts/clothes.mjs`.
