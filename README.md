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

| Outside the door | Bram at his anvil | A talk under his roof |
|---|---|---|
| ![The square](docs/screenshots/square.jpg) | ![Bram](docs/screenshots/bram.jpg) | ![A talk](docs/screenshots/talk.jpg) |

| His bench in the evening | A storm in the square | The square at night |
|---|---|---|
| ![Bench](docs/screenshots/bench.jpg) | ![Storm outside](docs/screenshots/square-storm.jpg) | ![Night outside](docs/screenshots/square-night.jpg) |

| Orders to choose from | The counter of Bram | A new rank |
|---|---|---|
| ![Orders](docs/screenshots/orders.jpg) | ![Counter](docs/screenshots/counter.jpg) | ![A new rank](docs/screenshots/journeyman.jpg) |

| One batch, three bottles | Carried to the strongbox | The hours that a brew takes |
|---|---|---|
| ![Batch](docs/screenshots/batch.jpg) | ![Crate](docs/screenshots/crate.jpg) | ![Hours](docs/screenshots/hours.jpg) |

| Silver comes with the thanks | What he has learned | Everything from the counter |
|---|---|---|
| ![Thanks](docs/screenshots/thanks.jpg) | ![Rank](docs/screenshots/rank.jpg) | ![Six things](docs/screenshots/things.jpg) |

| Elsa among her herbs | Marta at the inn | What Elsa teaches and sells |
|---|---|---|
| ![Elsa](docs/screenshots/elsa.jpg) | ![Marta](docs/screenshots/marta.jpg) | ![The table of Elsa](docs/screenshots/lesson.jpg) |

| A balm, stirred while it cools | The settling jar | The inn in the evening |
|---|---|---|
| ![Balm](docs/screenshots/balm.jpg) | ![Settling jar](docs/screenshots/jar.jpg) | ![The inn](docs/screenshots/inn-evening.jpg) |

| Tobias at his pipe | Rowan on her bench | Trying on a coat |
|---|---|---|
| ![Tobias](docs/screenshots/tobias.jpg) | ![Rowan](docs/screenshots/rowan.jpg) | ![Trying on](docs/screenshots/fitting.jpg) |

| The square at noon | The east side | The valley, from the gate |
|---|---|---|
| ![Noon outside](docs/screenshots/square-noon.jpg) | ![The east side](docs/screenshots/east.jpg) | ![The valley](docs/screenshots/valley.jpg) |

Phase 1 is one workshop of 45 m², three ingredients and three potions, playable from start to end. Phase 2 begins with time and weather: a day of 15 minutes, six kinds of weather, sound, and a cat that does as it likes. Then the door opens: outside lies the first corner of the village square, with the well and the smithy of Bram. And after the first three potions the letters go on: every morning new orders, silver for good work, a counter to spend it at, and ranks to rise through. Then the square opens as far as Elsa's garden and Marta's inn. Elsa teaches three more recipes, each with a trick of its own, and Marta knows what tomorrow brings. Now its east side is open as well: Tobias blows glass there, and Rowan makes clothes that you really wear. Only the corner of Brother Aldous is still closed.

## Play

| | Keyboard and mouse | Touch |
|---|---|---|
| Walk | `W` `A` `S` `D` or the arrows | Stick on the left |
| Look around | Click the room, then move the mouse. Or hold and drag | Drag on the right |
| Use a station, go through the door, talk to somebody, sit down at Marta's table | `E` | Use button |
| Open the Ledger | `Tab` | Book button |
| In a talk: what they sell, or a bottle for them | `C`, `G` | The buttons |
| At a counter: look at a thing, buy it or learn it | `1` to `6`, `E` | The pictures and the button |
| Clothes, at Rowan's counter or at the pegs beside your own door | Arrows or `1` to `7` to choose, `R` to turn round, `E` to buy | The pictures and the buttons |
| At the funnel: which bottle, once you have finer ones | `1` to `3` | The pictures of the bottles |
| At the pot: stir, put on the lid, or add a pinch of iron, whatever the recipe asks for | `Space` | The button |
| At the settling jar: tilt it, slowly | Hold `Space` | Hold the button |
| At the shelf: one, two or three bottles | `B` | The pictures of the bottles |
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
| `npm test` | Unit tests: brewing, scoring, balance, weather, saving, hints, walking inside and outside, camera, the door, the cat, the days and the words of everybody in the square, their shops, clothes and what they do, how a skirt hangs, the story of the swan, orders, pay, ranks, the letters, and thirty days of play |
| `npm run days` | Plays thirty days with a weak, an average and a very good player, and prints a table |
| `npm run e2e` | Browser tests, including one that plays the whole game and one that plays a full day with orders. They take several minutes |
| `npm run lint` | Lints the code |

The browser tests need Chromium once: `npx playwright install chromium`.

Every push to `main` puts a new version online through Vercel. It is a plain Vite site, so it needs no settings. There is no backend, no account, no key and no tracking.

## Addresses for testing

Add these to the address. All but `?fps` alone open the workshop at once with a borrowed game, and save nothing.

| Address | What it does |
|---|---|
| `?fps` | Shows frame rate, slowest 1%, draw calls, texture memory and download |
| `?time=night&weather=storm&fps` | Holds that hour and that weather. `time`: `dawn`, `day`, `noon`, `evening`, `dusk`, `night`, or an hour such as `17.5`. `weather`: `clear`, `cloudy`, `mist`, `wind`, `rain`, `storm` |
| `?place=smithy&time=noon&weather=rain` | Stands outside: `door`, `smithy`, `well`, `road`, `elsa`, `garden`, `inn`, `tables`, `across`, `glass`, `swan`, `cloth`, `bench`, `lane`, `east`, or `home`, which looks back at the workshop |
| `&run=60` | Lets the clock run, here sixty times as fast |
| `?level=5&coins=200&run=1` | Begins with that level and that much silver, with letters on the desk. `&things=all` adds everything that Bram and Tobias make, `&things=rack,coil` only these |
| `?heavy` | Stands where the big window and the hearth are in view together, the most a graphics card gets to draw. `time` and `weather` start here too |
| `?corner`, `?stand=cauldron` | The same spot by the hearth every time, or a station (`desk`, `shelf`, `mortar`, `cauldron`, `alembic`, `bottling`, `delivery`, `fireside`) |
| `&bare` | Leaves out what came with time and weather. The difference to the same address without it is their cost |

## Time and weather

- **The clock** runs only while you walk about. At a station, in the Ledger, in a letter or in a menu it stands still. Sit down on the stool by the fire to let the hours pass.
- **Every brew takes hours.** Nothing hurries you while you brew. When the bottle is filled, the hours go by at once: two for a Fever Draught, one and a half for a Field Tonic, three for Rust Remover, and between two and three for what Elsa teaches. The shelf says so before you begin, and what the clock will show by then. A day holds about four brews. Whatever else is in the pot or the still waits as it is, and brewing at night costs nothing but sleep.
- **The sky** stays clear until your first potion is delivered. After that the weather changes in spells of a few hours, worked out from a seed that is saved, so a saved game goes on with the weather it had.
- **Rain** makes the firewood damp. Set logs beside the hearth to dry. **Strong wind** pulls the fire up and down. Pull the brass chain beside the pot to half-close the damper; the game points it out the first time. A quality of 100 is possible in every weather, and a test proves it. In a storm it takes dry logs, the damper and a very steady hand.

## The square

- **Going out.** Walk up to the front door and press `E`. The square is fetched while you are in the workshop, so there is no loading screen, only a blink of darkness.
- **A brew waits for you.** Whoever goes out lifts the pot off the fire and turns the flame of the still down. Until you are back, everything stays exactly as you left it. The clock and the weather go on, and a hearth without a pot burns down.
- **The game saves outside as well**, and you wake up where you stood.
- **Bram** works by day: he heats the iron, blows the bellows, strikes and cools it. The hammer you hear in the workshop is his, blow by blow. In the evening he sits on his bench, or under his roof when it rains. At night the shutters are down. He has 45 things to say, and which ones depends on the hour, the weather, and what became of his Rust Remover.
- **Elsa** has her house beside the workshop. She sorts and hangs her herbs, plants, waters, and in the evening she sits on her bench. When it rains she works under her porch. At her table she teaches recipes and sells what they need, for silver.
- **Marta** keeps the inn, and is the last to go to bed. She sweeps, wipes, carries a tray in and out, and in the rain she stands below her upper floor and enjoys it. She sells honey and wax. And she has the news: how tomorrow will be, and who will write next, and what for. She is always right. Sit down at her table, and the hours go by until evening.
- **Tobias** blows glass, and one can watch all of it: he takes glowing glass from the furnace, blows, rolls it, warms it again, opens it, and lays it down to cool. Then he looks out beside his swan, to see whether anybody has seen. He sells finer bottles and three things for the workshop.
- **Rowan** cuts, sews on her bench as long as the light is good, climbs on a step to hang dyed cloth across the lane, and holds everything too close to her eyes. She makes clothes, and one tries them on before one pays.
- **Their story** runs through the letters: a pair of spectacles that somebody forgot, a swan with one wing too large, and a blue that will not come. Once both have had enough bottles from you, it ends in the square, and quite small.
- **What they say** fits the hour, the weather, the letters you have answered and the bottles you have brought. Each of them has more than forty lines.
- **Skirts** hang on twelve lines of four short bones. A small piece of cloth simulation moves them in every frame: over the legs, over the bench, and in the wind.
- **Why you cannot walk on:** the gate to the valley is shut because of the sheep, a hay cart has lost its wheel in the lane, dyed cloth hangs across the street between Tobias and Rowan, and before the door of Brother Aldous the paviours are laying new stones.
- The whole square, as it is planned: [docs/village-plan.png](docs/village-plan.png).

## Three recipes of Elsa

The three old ingredients are always free, so nobody can get stuck. What Elsa teaches costs silver, once for the lesson and a little for every bottle, and pays better.

- **Comfrey Balm.** Draw the root out in hot water, melt wax into it, then let it cool and stir while it sets. Left in peace, or cooled too fast, it turns grainy. Warmed up again, the lumps melt.
- **Sleep Cordial.** Steep the flowers below a simmer with the lid on, for the scent leaves with the steam. Let it settle in the jar, then pour off the clear part, slowly. Boiling ruins it.
- **Iron Gall Ink.** Simmer the galls, then add iron vitriol by the pinch, and watch it turn from brown to black. No two baskets of galls are equally strong, so only the eye can tell when to stop. Too much iron makes it brown and harsh. It is the real recipe of medieval scribes, and Brother Aldous asks for it around level 5.

## Clothes

- **Everything is really worn**: while walking, brewing, talking and sitting. Six robes and coats, six hats, five aprons, five pairs of gloves and a cloak, in the colours that people had around 1450: woad blue, madder red, weld yellow, walnut brown, and the green he came with.
- **Try on before you buy.** He turns round before Rowan's counter, and pays only for what he keeps. At the pegs beside the workshop door he changes for free.
- **What a rank brings.** The Journeyman gets a hat, the Adept an apron and gloves, the Master a robe. Whoever had the rank before finds them on the pegs.
- **Three pieces help a little.** Thick gloves let the cold cloth stay on the still for longer. Thin ones stir up less in the settling jar. Under the cloak the firewood stays half as damp. None of them is needed for a 100.
- **No cloth comes through cloth.** Aprons, belts and cloak follow the robe that is worn below them, in how far they stand out and in how they move. What lies well below something else is not drawn. `node scripts/clothes.mjs` checks every combination in several poses from all round, and lists the worst.

## Glass

- **Plain bottles stay free.** A clear bottle raises the pay by a sixth. A dark one keeps the light out: some letters ask for it, and then it pays two fifths more. Both are used up.
- **Three things for the workshop.** A lens at the mortar shows how fine the grind is, on a scale. In a taller jar the sediment lies deeper, so one can pour faster. Through a head of glass one sees the vapour rise, and less dirt gets over.

## Orders, silver and ranks

- **Letters** come every morning at half past six, once the first three potions are delivered. Three orders are open at a time, which is enough for a day. Each says how many bottles, how good they have to be, by when, and what it pays. Some wish for a certain hour. Put one on your bench, and the game helps you with it. Whoever cannot do one writes that he cannot, and nobody minds.
- **150 letters** from seven people, each with a story of its own that goes on from letter to letter, and 23 short notes for whoever has read them all. No story comes twice. New potions are only asked for once you know them.
- **Every morning is different from the last.** No two of the three orders have to be for the same potion, what you have just brewed can wait, and one of them always costs you nothing but wood and water.
- **Hand it over yourself.** Whoever is in the square takes a bottle from your hand, and has a look at it.
- **One batch for several bottles.** Take two or three times as much of everything, and one brew fills two or three bottles, all equally good. It saves hours: three bottles of Fever Draught take three and a half instead of six. But it behaves as a real scale-up does, see below. The first three letters ask for one bottle each, and are brewed one by one.
- **Time limits are soft.** A late bottle earns a little less and is teased a little. It teaches just as much.
- **No bottle is wasted.** What nobody ordered goes to the chapel, for thanks and experience.
- **Silver** comes with the thanks: the price for work that is just good enough, up to half as much again for perfect work, and two fifths more at the hour they wished for.
- **Bram's counter** is open by day, in the talk with him. Six things make the work easier or quicker, and all of them can be seen in the workshop afterwards, as can the three from Tobias. None of them is needed for a 100, and a test proves it.
- **Experience** is the quality of each delivered bottle, 50 more for a 100, and 25 more in a storm. There are 20 levels in five ranks. For a new rank the village asks for a masterpiece: one bottle of each potion, judged by three of them. What was good stays good, so failing costs nothing.
- **Old saves** open. Whoever had delivered three potions gets the experience and the silver for them, and finds letters on the desk.

Every number behind this is in [`src/data/trade.ts`](src/data/trade.ts), and the rules in `src/trade` are pure functions. `npm run days` plays thirty days with the real rules and the real brewing. Only the hands of the player and the time he takes to walk and to read are estimates. With them an average player is a Journeyman after about an hour, and is still saving for the dearest things on the last day of the month.

## How it looks

The workshop is built in Blender from CC0 scans and textures and from shapes made by scripts, see [art/README.md](art/README.md).

- **Light** comes only from what you can see: the fire, the sky in two windows, and the candles. It is baked in three separate layers, so each can still change: the fire flickers, every candle on its own, and the windows follow the hour.
- **A low sun and the moon** shine through the big window. The patch of light on the floor has the shadow of the lead between the panes, and of whoever walks through it.
- **Outside, the sun moves.** Its shadows are drawn live, while the light of the sky, the forge and the lamps is baked in three layers, as inside. Rain darkens the stones where the sky reaches them, fills the puddles, and runs off the roofs.
- **Only one place is on the graphics card.** Shortly after you have gone out, it lets go of the workshop, and the other way round.
- **Loading** happens in stages. About 20 MB are needed to play. The square (38 MB) and finer pictures (another 20 MB) follow while you are already walking around, and 5.2 MB of sound after your first click. A garment is fetched when it is looked at for the first time: between 0.02 and 0.3 MB each.
- **What is far away is drawn simpler**, also on High: from eleven metres on each piece of the village, and from seven metres on whoever walks there. No view of the square costs more than the heaviest view of the workshop.
- **Detail** has three levels in the settings. Low runs without shadows and after-effects, and does not fetch the finer pictures.

## How a brew works

The simulation is plain TypeScript in `src/sim`. It runs in fixed steps of 1/30 s, has no randomness and knows nothing about the graphics. The weather enters as an input: how damp the wood is, and what the wind does to the fire. In still, dry air the pot gives exactly the results from before there was weather. It is a game model inspired by real unit operations, not a measurement.

- **Extraction** is first order, dE/dt = k (1 − E). The rate constant k follows an Arrhenius law and grows with fineness.
- **The cauldron** has two heat capacities, iron and liquid, so heat arrives late and leaves late. Above a limit the brew spoils.
- **The alembic** balances the flame against heat loss and vaporisation. A fast vapour carries dirt over, and the last part brings the dregs. A ladle of cold water over the copper head turns more of the vapour into drops, until the copper is warm again.
- **Quality** is a weighted geometric mean of strength, purity and proportions, so one part that failed cannot hide behind the others.
- **The last points are the hardest.** Each part is measured against the best brew that is possible at all, and the nearer to it, the more every step counts. Careless work lands between 65 and 80, good work between 80 and 92. Below 40 comes only what is really lost: a burnt pot, a still that ran wild, the wrong vessel. The game warns before that happens, and the label says what went wrong. For a very good brew it says what the last points are missing.
- **A larger batch** has the same fire under more liquid. It heats and cools more slowly, loses more heat and wants more wood. Nobody can stir it well enough, so its bottom is hotter than the glass shows, and spoils first. More in the mortar is ground more slowly. A full still gives little more vapour from much more vinegar, wants a lower flame, spits when it is hurried, and has more dregs at its end. A test lets three players brew every potion with and without the things from Bram, and each larger batch has to come out a little worse. A single bottle behaves exactly as before.

Every balance value is in [`src/data/balance.ts`](src/data/balance.ts). Tests try thousands of fixed "lazy" routines. None may score above 70 on all of the first three potions, or on two of the three from Elsa.

## Where things are

| Folder | Contents |
|---|---|
| `src/data` | Balance values, the numbers of the trade, and colours that belong to the content |
| `src/sim` | The brewing simulation and scoring |
| `src/trade` | Levels, pay, the letters of a morning, orders and masterpieces, as pure functions |
| `src/state` | Game state, requests, hints, settings |
| `src/save` | Saving with a version number, safe against damaged data |
| `src/world` | The 3D workshop, character and camera |
| `src/ui` | Title, HUD, station tools and the Ledger |
| `src/i18n` | All text. The letters have a file of their own |
| `src/world/art` | Loading, materials and light for the models in `public/art` |
| `src/world/fx` | Fire, brew, steam, sparks and dust |
| `src/world/sky` | The light of every hour, the sky, the panes, lightning and wind |
| `src/world/square` | The village: its plan, its light and weather, what one can walk on, and everybody who lives there, each with a day in `mind.ts` and a choice of words in `words.ts`. What their hands do is in `acts.ts` and `crafts.ts` |
| `src/world/character` | He himself: how he moves, what his hands hold, and what he wears |
| `src/world/cat` | What the cat wants, where its paws go, and how it holds itself |
| `src/sound` | The mixing desk, and what makes which sound |
| `art` | Scripts that build those models in Blender. See [art/README.md](art/README.md) |

## Credits

See [CREDITS.md](CREDITS.md). The recipes are game recipes and are not real medical advice.
