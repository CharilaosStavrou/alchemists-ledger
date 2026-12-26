# Credits

**Design:** Harris Stavrou.

The recipes in this game are game recipes. They are not real medical advice.

## Typeface

| Typeface | Author | Licence | Source |
|---|---|---|---|
| Uncial Antiqua | Brian J. Bonislawsky, Astigmatic (AOETI) | SIL Open Font License 1.1 | npm package `@fontsource/uncial-antiqua` |
| Ledger Numerals | Adapted from Uncial Antiqua for this game | SIL Open Font License 1.1 | `src/fonts/ledger-numerals.woff2`, made by `scripts/numerals.py` |

Uncial Antiqua has old-style digits that are hard to read at text size: "10" looks like "io". Ledger Numerals holds the same ten digits, stretched to one height. The licence asks for a new name when a font is changed. Its full text is in [`src/fonts/OFL.txt`](src/fonts/OFL.txt).

## Models, textures and drawings

All of them were made in code for this game. Nothing was downloaded, and no outside models, textures or images are used.

| What | Where it is made |
|---|---|
| Workshop, furniture, herbs, lamp | `src/world/models/room.ts` |
| Alchemist and clothes | `src/world/character/wardrobe.ts` |
| Stations, tools, flasks, cat, rug | `src/world/stations`, `src/world/Cat.tsx`, `src/world/Rug.tsx` |
| Ledger cover and pages | `src/world/stations/LedgerBook.tsx` |
| Paper | `src/ui/paper.ts` |
| Evening sky in the window | `src/world/fx/Air.tsx` |
| Icons and recipe drawings | `src/ui/icons.tsx`, `public/icon.svg` |

## Software

| Library | Licence |
|---|---|
| React | MIT |
| three.js | MIT |
| react-three-fiber | MIT |
| drei | MIT |
| Zustand | MIT |

Built and tested with TypeScript and Playwright (Apache 2.0), and Vite, Vitest and oxlint (MIT).
