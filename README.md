# The Alchemist's Ledger

A peaceful 3D medieval game that runs in the browser. You look after a small workshop, and the villagers bring you their troubles. You brew potions for them, and the quality depends on heat, time, grinding and proportions. There is no combat, no enemies and no game over.

**Play it here: [alchemists-ledger.vercel.app](https://alchemists-ledger.vercel.app)**

![The workshop](docs/screenshots/workshop.jpg)

| The title | The cauldron | The Ledger |
|---|---|---|
| ![Title](docs/screenshots/title.jpg) | ![Cauldron](docs/screenshots/cauldron.jpg) | ![Ledger](docs/screenshots/recipes.jpg) |

This is Phase 1: one workshop, three ingredients, three potions, playable from start to end.

## Play

| | Keyboard and mouse | Touch |
|---|---|---|
| Walk | `W` `A` `S` `D` or the arrows | Stick on the left |
| Look around | Click the room, then move the mouse. Or hold and drag | Drag on the right |
| Use a station | `E` | Use button |
| Open the Ledger | `Tab` | Book button |
| Step back, close, settings | `Esc` | On-screen buttons |

At a station, every button shows its own key. The game saves itself in your browser.

## Run it

You need Node 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Checks the types and builds the static site into `dist/` |
| `npm run preview` | Serves the built site |
| `npm test` | Unit tests: brewing, scoring, balance, saving, hints, walking and camera |
| `npm run e2e` | Browser tests, including one that plays the whole game. It takes several minutes |
| `npm run lint` | Lints the code |

The browser tests need Chromium once: `npx playwright install chromium`.

Every push to `main` puts a new version online through Vercel. It is a plain Vite site, so it needs no settings. There is no backend, no account, no key and no tracking.

To see the frame rate, texture memory and download size on your own machine, add `?fps` to the address. `?corner&fps` always starts at the same spot by the lit hearth, and saves nothing.

## How a brew works

The simulation is plain TypeScript in `src/sim`. It runs in fixed steps of 1/30 s, has no randomness and knows nothing about the graphics. It is a game model inspired by real unit operations, not a measurement.

- **Extraction** is first order, dE/dt = k (1 − E). The rate constant k follows an Arrhenius law and grows with fineness.
- **The cauldron** has two heat capacities, iron and liquid, so heat arrives late and leaves late. Above a limit the brew spoils.
- **The alembic** balances the flame against heat loss and vaporisation. A fast vapour carries dirt over, and the last part brings the dregs.
- **Quality** is a weighted geometric mean of strength, purity and proportions, so one part that failed cannot hide behind the others.

Every balance value is in [`src/data/balance.ts`](src/data/balance.ts). A test tries thousands of fixed "lazy" routines on all three potions and fails if any single one scores above 70 on all of them.

## Where things are

| Folder | Contents |
|---|---|
| `src/data` | Balance values, and colours that belong to the content |
| `src/sim` | The brewing simulation and scoring |
| `src/state` | Game state, requests, hints, settings |
| `src/save` | Saving with a version number, safe against damaged data |
| `src/world` | The 3D workshop, character and camera |
| `src/ui` | Title, HUD, station tools and the Ledger |
| `src/i18n` | All text, in one file per language |
| `src/world/art` | Loading, materials and light for the models in `public/art` |
| `art` | Scripts that build those models in Blender. See [art/README.md](art/README.md) |

## Credits

See [CREDITS.md](CREDITS.md). The recipes are game recipes and are not real medical advice.
