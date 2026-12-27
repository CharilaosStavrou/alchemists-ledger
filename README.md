# The Alchemist's Ledger

A peaceful 3D medieval game that runs in the browser. You look after a small workshop, and the villagers bring you their troubles. You brew potions for them, and the quality depends on heat, time, grinding and proportions. There is no combat, no enemies and no game over.

**Play it here: [alchemists-ledger.vercel.app](https://alchemists-ledger.vercel.app)**

![The workshop](docs/screenshots/workshop.jpg)

| The title | The cauldron | The still |
|---|---|---|
| ![Title](docs/screenshots/title.jpg) | ![Cauldron](docs/screenshots/cauldron.jpg) | ![Still](docs/screenshots/alembic.jpg) |

| The ingredient shelf | The mortar | The Ledger |
|---|---|---|
| ![Shelf](docs/screenshots/shelf.jpg) | ![Mortar](docs/screenshots/mortar.jpg) | ![Ledger](docs/screenshots/recipes.jpg) |

| Dawn, with mist | Noon | A golden evening |
|---|---|---|
| ![Dawn](docs/screenshots/dawn.jpg) | ![Noon](docs/screenshots/noon.jpg) | ![Evening](docs/screenshots/evening.jpg) |

| A storm at night | Rain on the window | A rest by the fire |
|---|---|---|
| ![Storm](docs/screenshots/storm.jpg) | ![Rain](docs/screenshots/rain.jpg) | ![Rest](docs/screenshots/fireside.jpg) |

Phase 1 is one workshop of 45 m², three ingredients and three potions, playable from start to end. Phase 2 begins with time and weather: a day of 15 minutes, six kinds of weather, sound, and a cat that does as it likes.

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
| `npm test` | Unit tests: brewing, scoring, balance, weather, saving, hints, walking, camera and the cat |
| `npm run e2e` | Browser tests, including one that plays the whole game. It takes several minutes |
| `npm run lint` | Lints the code |

The browser tests need Chromium once: `npx playwright install chromium`.

Every push to `main` puts a new version online through Vercel. It is a plain Vite site, so it needs no settings. There is no backend, no account, no key and no tracking.

## Addresses for testing

Add these to the address. All but `?fps` alone open the workshop at once with a borrowed game, and save nothing.

| Address | What it does |
|---|---|
| `?fps` | Shows frame rate, slowest 1%, draw calls, texture memory and download |
| `?time=night&weather=storm&fps` | Holds that hour and that weather. `time`: `dawn`, `day`, `noon`, `evening`, `dusk`, `night`, or an hour such as `17.5`. `weather`: `clear`, `cloudy`, `mist`, `wind`, `rain`, `storm` |
| `&run=60` | Lets the clock run, here sixty times as fast |
| `?heavy` | Stands where the big window and the hearth are in view together, the most a graphics card gets to draw. `time` and `weather` start here too |
| `?corner`, `?stand=cauldron` | The same spot by the hearth every time, or a station (`desk`, `shelf`, `mortar`, `cauldron`, `alembic`, `bottling`, `delivery`, `fireside`) |
| `&bare` | Leaves out what came with time and weather. The difference to the same address without it is their cost |

## Time and weather

- **The clock** runs only while you walk about. At a station, in the Ledger, in a letter or in a menu it stands still. Sit down on the stool by the fire to let the hours pass.
- **The sky** stays clear until your first potion is delivered. After that the weather changes in spells of a few hours, worked out from a seed that is saved, so a saved game goes on with the weather it had.
- **Rain** makes the firewood damp. Set logs beside the hearth to dry. **Strong wind** pulls the fire up and down. Pull the brass chain beside the pot to half-close the damper; the game points it out the first time. A quality of 100 is possible in every weather, and a test proves it.

## How it looks

The workshop is built in Blender from CC0 scans and textures and from shapes made by scripts, see [art/README.md](art/README.md).

- **Light** comes only from what you can see: the fire, the sky in two windows, and the candles. It is baked in three separate layers, so each can still change: the fire flickers, every candle on its own, and the windows follow the hour.
- **A low sun and the moon** shine through the big window. The patch of light on the floor has the shadow of the lead between the panes, and of whoever walks through it.
- **Loading** happens in stages. About 24 MB are needed to play. Finer pictures, another 20 MB, follow while you are already walking around, and 4.6 MB of sound after your first click.
- **Detail** has three levels in the settings. Low runs without shadows and after-effects, and does not fetch the finer pictures.

## How a brew works

The simulation is plain TypeScript in `src/sim`. It runs in fixed steps of 1/30 s, has no randomness and knows nothing about the graphics. The weather enters as an input: how damp the wood is, and what the wind does to the fire. In still, dry air the results are exactly those from before there was weather. It is a game model inspired by real unit operations, not a measurement.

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
| `src/world/fx` | Fire, brew, steam, sparks and dust |
| `src/world/sky` | The light of every hour, the sky, the panes, lightning and wind |
| `src/world/cat` | What the cat wants, where its paws go, and how it holds itself |
| `src/sound` | The mixing desk, and what makes which sound |
| `art` | Scripts that build those models in Blender. See [art/README.md](art/README.md) |

## Credits

See [CREDITS.md](CREDITS.md). The recipes are game recipes and are not real medical advice.
