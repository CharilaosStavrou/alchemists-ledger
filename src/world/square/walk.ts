/** Where one can walk outside. Every number comes from the plan, so nobody runs into something that is not there. */
import { DOOR, type Obstacle } from '../layout'
import type { Area, Rail } from '../navigation'
import { CART, CLOTH, FENCE, GATE, GLASS, HERBS, houseOf, INN, LANTERNS, PARAPET, ROPES, SMITHY, TREES, WELL } from './plan'

const box = (name: string, x0: number, x1: number, z0: number, z1: number, y1 = 2, y0 = 0): Obstacle => ({ name, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y0, y1 })
const round = (x: number, z: number, r: number): Rail => ({ ax: x, az: z, bx: x, bz: z, r })
const rail = (ax: number, az: number, bx: number, bz: number, r: number): Rail => ({ ax, az, bx, bz, r })

const round_ = (x: number, z: number, r: number, y1: number): Obstacle => box('barrel', x - r, x + r, z - r, z + r, y1)

const [home, smithy, elsa, inn, tobias, rowan] = [houseOf('home'), houseOf('smithy'), houseOf('herbalist'), houseOf('inn'), houseOf('glassblower'), houseOf('tailor')]
const { porch, table, seat, beds, butt } = HERBS
const S = SMITHY
const { shutters } = S
/** How far a raised shutter reaches in under the roof. */
const hangs = shutters.y - shutters.low

const solid: Obstacle[] = [
  box('home', home.x0, home.x1, home.z0, home.z1, home.ridge),
  box('firewood', -4.1, -2.3, home.z1, 4.1, 0.95),
  box('bench and pots', 1.4, 4.4, home.z1, 4.2, 0.95),
  box('back wall', smithy.x0, smithy.x0 + 0.4, smithy.z0, smithy.z1, 4),
  box('south wall', smithy.x0, smithy.x1, smithy.z1 - 0.36, smithy.z1, 4),
  box('north wall', smithy.x0, -7.05, smithy.z0 - 0.02, smithy.z0 + 0.36, 4),
  box('stair', smithy.x0, S.stair.x + 0.05, smithy.z0, S.stair.z + 0.46, 2.7),
  box('evening bench', S.seat.x - 0.85, S.seat.x + 0.85, S.seat.z - 0.2, smithy.z0, 0.48),
  box('forge', S.forge.x - S.forge.w, S.forge.x + S.forge.w, S.forge.z - S.forge.d, S.forge.z + S.forge.d, S.forge.top),
  box('bellows', S.bellows.x - 0.5, S.bellows.x + 0.5, S.forge.z + S.forge.d, S.bellows.z + 0.75, 1.5),
  box('trough', S.trough.x - S.trough.w, S.trough.x + S.trough.w, S.trough.z - S.trough.d, S.trough.z + S.trough.d, S.trough.top),
  box('tool bench', S.tools.x - S.tools.w, S.tools.x + S.tools.w, S.tools.z - S.tools.d, smithy.z1, S.tools.top),
  box('coals', smithy.x0, -8.9, 14.5, smithy.z1, 0.5),
  box('iron goods', S.goods.x - S.goods.w - 0.05, S.goods.x + S.goods.w + 0.05, S.goods.z - S.goods.d, smithy.z1, S.goods.top),
  box('grindstone', S.grindstone.x - S.grindstone.w, S.grindstone.x + S.grindstone.w, S.grindstone.z - S.grindstone.d, S.grindstone.z + S.grindstone.d + 0.15, 1.05),
  ...S.posts.map(([x, z], i) => box(`post ${i}`, x - 0.14, x + 0.14, z - 0.14, z + 0.14, 3)),
  // The lane is narrow, and the hay lies as far as Elsa's wall.
  box('hay cart', CART.x - 1.3, CART.x + 1.75, -0.3, CART.z + 1.75, 1.8),
  box('Elsa', elsa.x0, elsa.x1, elsa.z0, elsa.z1, elsa.ridge),
  ...porch.posts.map(([x, z], i) => box(`post of the porch ${i}`, x - 0.1, x + 0.1, z - 0.1, z + 0.1, porch.low)),
  box('table with herbs', table.x - table.w - 0.02, table.x + table.w + 0.02, table.z - table.d, table.z + table.d, table.top),
  box('sacks', table.x + table.w, table.x + table.w + 0.46, table.z - 0.18, table.z + 0.2, 0.46),
  box('small sack', table.x - table.w - 0.4, table.x - table.w, table.z, table.z + 0.34, 0.4),
  box('bench of Elsa', seat.x - seat.w, seat.x + seat.w, elsa.z1, seat.z + 0.18, seat.top),
  box('pots by the step', 10.1, 10.64, elsa.z1, 3.74, 0.4),
  box('pots by the bench', 6.8, 7.36, elsa.z1, 4.15, 0.45),
  ...beds.map((b, i) => box(`bed ${i}`, b.x0 - 0.03, b.x1 + 0.03, b.z0 - 0.03, b.z1 + 0.03, 0.5)),
  box('Marta', inn.x0, inn.x1, inn.z0, inn.z1, inn.ridge),
  ...INN.tables.flatMap((t, i) => [
    box(`table of the inn ${i}`, t.x - t.w, t.x + t.w, t.z - t.d, t.z + t.d, t.top),
    ...[-1, 1].map((s) => box(`bench of the inn ${i}`, t.x - INN.bench.w, t.x + INN.bench.w, t.z + s * t.benches - INN.bench.d, t.z + s * t.benches + INN.bench.d, INN.bench.top)),
  ]),
  box('honey', INN.wares.x - INN.wares.w, INN.wares.x + INN.wares.w, INN.wares.z - INN.wares.d, inn.z0, INN.wares.top),
  box('barrels', INN.barrels.x - INN.barrels.w - 0.3, INN.barrels.x + INN.barrels.w + 0.08, INN.barrels.z - 0.52, inn.z0, 1.2),
  box('broom and crates', 12.5, 14.1, 21.6, inn.z0, 0.8),
  // His counter and her table reach a little out of the wall. Behind them only the two of them walk.
  box('Tobias', tobias.x0, tobias.x1, tobias.z0, tobias.z1, tobias.ridge),
  box('counter with glass', GLASS.counter.x - GLASS.counter.d, tobias.x0, GLASS.opening.z0 - 0.05, GLASS.opening.z1 + 0.05, GLASS.counter.top),
  box('bed below the swan', GLASS.bed.x0, tobias.x0, GLASS.bed.z0, GLASS.bed.z1, 0.5),
  box('wood for the furnace', GLASS.wood.x - 0.3, GLASS.wood.x + 1, elsa.z1, tobias.z0, GLASS.wood.high),
  box('crate with bottles', 12.98, tobias.x0, 10.66, 11.06, 0.45),
  box('Rowan', rowan.x0, rowan.x1, rowan.z0, rowan.z1, rowan.ridge),
  box('table with cloth', CLOTH.table.x - CLOTH.table.w - 0.06, rowan.x0, CLOTH.opening.z0, CLOTH.opening.z1, CLOTH.table.top),
  box('bench of Rowan', CLOTH.seat.x - 0.18, rowan.x0, CLOTH.seat.z - CLOTH.seat.w - 0.08, CLOTH.seat.z + CLOTH.seat.w + 0.08, CLOTH.seat.top),
  box('step below the line', CLOTH.step.x - CLOTH.step.d, CLOTH.step.x + CLOTH.step.d, CLOTH.step.z - CLOTH.step.w, CLOTH.step.z + CLOTH.step.w, CLOTH.step.high),
  box('basket on the street', 15.08, 15.6, 13.08, 13.52, 0.4),
  box('tub and basket', 13.4, 14, rowan.z1, inn.z0, 0.4),
]

const rails: Rail[] = [
  round(S.anvil.x, S.anvil.z, 0.3),
  round(WELL.x, WELL.z, WELL.r + 0.03),
  round(WELL.x + 1.55, WELL.z + 0.75, 0.16),
  round(-3.05, 9.78, 0.2),
  round(-2.85, 10.12, 0.18),
  round(-3.15, 16.4, 0.36),
  round(-2.65, 15.95, 0.3),
  rail(GATE.x, GATE.z0 - 0.3, GATE.x, GATE.z1 + 0.9, 0.24),
  rail(PARAPET.x, PARAPET.z0, PARAPET.x, PARAPET.z1, 0.28),
  rail(FENCE.x0, FENCE.z, FENCE.x1, FENCE.z, 0.1),
  ...ROPES.flatMap(({ line }) => line.slice(1).map(([x, z], i) => rail(line[i]![0], line[i]![1], x, z, 0.24))),
  round(TREES[0]!.x, TREES[0]!.z, INN.trunk),
  round(butt.x, butt.z, butt.r),
  ...CLOTH.stands.map((s) => round(s.x, s.z, 0.24)),
  // Wet cloth hangs across the street, and wool between Rowan's house and the inn.
  rail(CLOTH.line.x - 0.12, CLOTH.line.z0, CLOTH.line.x - 0.12, CLOTH.line.z1, 0.1),
  rail(CLOTH.vat.x, CLOTH.vat.z, CLOTH.vat.x, inn.z0, CLOTH.vat.r + 0.04),
  round(8.62, 6.62, 0.1),
  round(8.62, 7.02, 0.17),
]

/** The roof of the smithy, as steps: under it the camera stays low, and above it nobody looks in. */
const slope: Obstacle[] = Array.from({ length: 18 }, (_, i) => {
  const [x0, x1] = [-11.4 + i * 0.5, -10.9 + i * 0.5]
  const y = (x: number) => smithy.ridge - (Math.abs(x + 7) * (smithy.ridge - smithy.eaves)) / 3.6
  return box('roof', x0, x1, smithy.z0 - 0.55, smithy.z1 + 0.55, Math.max(y(x0), y(x1)) + 0.25, Math.min(y(x0), y(x1)) - 0.12)
})

const tall = solid.filter((o) => o.y1 > 1.2 && !o.name.startsWith('post'))

/** What nobody can look through: houses, and the closed sides of the smithy. A little smaller than they are, so that no edge is counted twice. */
const within = (o: Obstacle): Obstacle => ({ ...o, w: o.w - 0.24, d: o.d - 0.24, y1: o.y1 - 0.3 })
export const WALLS: readonly Obstacle[] = [
  ...[home, elsa, inn, houseOf('library'), houseOf('church')].map((h) => within(box(h.id, h.x0, h.x1, h.z0, h.z1, h.eaves))),
  ...solid.filter((o) => ['back wall', 'south wall', 'north wall'].includes(o.name)).map((o) => ({ ...o, w: o.w - 0.1, d: o.d - 0.1 })),
  // The two shops have an opening each. Beside it, and round the corner, nobody sees who works behind the counter.
  ...([[tobias, GLASS.opening], [rowan, CLOTH.opening]] as const).flatMap(([h, o]) => [
    within(box('front', h.x0 - 0.1, h.x0 + 0.34, o.z1, h.z1, h.eaves)),
    box('street side', h.x0 + 0.1, h.x1, h.z0 + 0.05, h.z0 + 0.2, h.eaves - 0.2),
    box('street side', h.x0 + 0.1, h.x1, h.z1 - 0.2, h.z1 - 0.05, h.eaves - 0.2),
  ]),
  box('between his door and the counter', tobias.x0 + 0.05, tobias.x0 + 0.2, 7.85, GLASS.opening.z0 - 0.05, tobias.eaves),
]

/** What is thin and stands or hangs in the open: posts, signs, lanterns, the edges of roofs. */
const lantern = (i: number): Obstacle => box(`lantern ${i}`, LANTERNS[i]![0] - 0.16, LANTERNS[i]![0] + 0.16, LANTERNS[i]![2] - 0.16, LANTERNS[i]![2] + 0.16, LANTERNS[i]![1] + 0.5, LANTERNS[i]![1] - 0.3)
const near: Obstacle[] = [
  box('porch post left', DOOR.x - 1.12, DOOR.x - 0.78, home.z1 - 0.2, home.z1 + 0.62, 2.95),
  box('porch post right', DOOR.x + 0.78, DOOR.x + 1.12, home.z1 - 0.2, home.z1 + 0.62, 2.95),
  box('porch roof', DOOR.x - 1.26, DOOR.x + 1.26, home.z1, home.z1 + 1.14, 3.1, 2.62),
  box('sign of the house', 1.62 - 0.08, 1.62 + 0.08, home.z1 + 0.5, home.z1 + 1.3, 3.05, 2.14),
  box('floor that stands out', home.x0, home.x1, home.z1, home.z1 + 0.62, 3.2, 2.72),
  ...S.posts.map(([x, z], i) => box(`post ${i}`, x - 0.15, x + 0.15, z - 0.15, z + 0.15, 3)),
  box('sign of the smithy', -3.5, -2.7, 13.45, 13.65, 2.75, 1.92),
  box('edge of the roof', smithy.x1 + 0.45, smithy.x1 + 0.80, smithy.z0 - 0.5, smithy.z1 + 0.5, 2.75, 2.28),
  box('shutters, up', shutters.east.x - hangs, shutters.east.x, shutters.east.z0, shutters.east.z1, 2.75, 2.4),
  box('shutters, up', shutters.north.x0, shutters.north.x1, shutters.north.z, shutters.north.z + hangs, 2.75, 2.4),
  ...[-1.14, 1.14].map((x) => box('post of the well', WELL.x + x - 0.14, WELL.x + x + 0.14, WELL.z - 0.14, WELL.z + 0.14, 2.9)),
  box('roof of the well', WELL.x - 1.4, WELL.x + 1.4, WELL.z - 0.98, WELL.z + 0.98, 3.3, 2.2),
  ...LANTERNS.map((_, i) => lantern(i)),
  box('shutter of Tobias, up', GLASS.counter.x - 0.92, tobias.x0, GLASS.opening.z0, GLASS.opening.z1, GLASS.opening.top + 0.12, GLASS.opening.top - 0.2),
  box('shutter of Rowan, up', CLOTH.table.x - 1.4, rowan.x0, CLOTH.opening.z0, CLOTH.opening.z1, CLOTH.opening.top + 0.12, CLOTH.opening.top - 0.2),
  box('windows of the swan', tobias.x0 - 0.5, tobias.x0, GLASS.swan.z - GLASS.swan.w - 0.2, GLASS.swan.z + GLASS.swan.w + 0.2, GLASS.swan.y1, GLASS.swan.y0),
  box('sign of the swan', 12.5, 13.22, 6.52, 6.72, 2.78, 2.06),
  box('sign of the shears', 12.34, 13.06, 17.45, 17.65, 3.36, 2.64),
  ...CLOTH.stands.map((s) => box('coat on its stand', s.x - 0.3, s.x + 0.3, s.z - 0.3, s.z + 0.3, 1.85)),
  box('floor of Rowan that stands out', rowan.x0 - 0.46, rowan.x0, rowan.z0, rowan.z1, 3.1, 2.6),
  box('edge of the porch', porch.x0 - 0.12, porch.x1 + 0.1, porch.z1 - 0.2, porch.z1 + 0.1, porch.low + 0.12, porch.low - 0.16),
  box('herbs', HERBS.rack.x0, HERBS.rack.x1, HERBS.rack.z - 0.16, HERBS.rack.z + 0.16, HERBS.rack.y, 1.66),
  box('garlic', 10.2, 10.4, 4.65, 4.85, 2.2, 1.42),
  box('sign of Elsa', 10.34, 10.5, elsa.z1 + 0.35, elsa.z1 + 1.1, 3.1, 2.34),
  box('sign of the inn', 8.47, 8.63, 20.6, 21.35, 2.85, 2.04),
  round_(3.92, home.z1 + 0.44, 0.4, 1.0),
]

/** By day. The shutters hang under the roof, and the camera stays below them. */
export const OUTSIDE: Area = {
  bounds: { minX: -10.6, maxX: 15.9, minZ: -1.2, maxZ: 22.2 },
  solid,
  rails,
  camera: {
    minX: -12,
    maxX: 17,
    minZ: -4,
    maxZ: 26,
    low: 0.22,
    high: 7,
    near,
    solid: [
      ...tall,
      ...slope,
      box('upper floor', home.x0 - 0.3, home.x1 + 0.3, home.z1, home.z1 + 0.5, home.ridge, 2.9),
      box('eaves', home.x0 - 0.4, home.x1 + 0.4, home.z1, home.z1 + 1.1, home.ridge, 4.2),
      box('porch', -1.85, 0.75, home.z1, home.z1 + 1.12, 3.1, 2.6),
      box('hood', S.forge.x - 1.4, S.forge.x + 0.95, S.forge.z - 1.1, S.forge.z + 1.1, 5, 1.75),
      box('well roof', WELL.x - 1.4, WELL.x + 1.4, WELL.z - 0.95, WELL.z + 0.95, 3.3, 2.25),
      box('north shutters, up', shutters.north.x0, shutters.north.x1, shutters.north.z, shutters.north.z + hangs, 2.75, 2.34),
      box('east shutters, up', shutters.east.x - hangs, shutters.east.x, shutters.east.z0, shutters.east.z1, 2.75, 2.34),
      box('porch of Elsa', porch.x0 - 0.1, porch.x1 + 0.1, elsa.z1, porch.z1 + 0.06, 3.1, porch.low - 0.06),
      box('thatch of Elsa', elsa.x0 - 0.4, elsa.x1 + 0.4, elsa.z1, elsa.z1 + 0.6, elsa.ridge, 3.9),
      box('upper floor of the inn', inn.x0 - 0.3, inn.x1 + 0.3, inn.z0 - INN.jetty, inn.z0, inn.ridge, 2.84),
      box('eaves of the inn', inn.x0 - 0.3, inn.x1 + 0.3, inn.z0 - INN.jetty - 0.5, inn.z0, inn.ridge, 5.2),
      ...(['glassblower', 'tailor', 'library'] as const).map((id) => houseOf(id)).map((h) => box(h.id, h.x0 - 0.1, h.x1 + 0.1, h.z0 - 0.1, h.z1 + 0.1, h.ridge)),
      box('upper floor of Rowan', rowan.x0 - 0.5, rowan.x0, rowan.z0 - 0.1, rowan.z1 + 0.1, rowan.ridge, 2.62),
      box('eaves of Tobias', tobias.x0 - 0.6, tobias.x0, tobias.z0 - 0.3, tobias.z1 + 0.3, 4, 2.86),
      box('cloth on the line', CLOTH.line.x - 0.14, CLOTH.line.x + 0.14, CLOTH.line.z0, CLOTH.line.z1, CLOTH.line.y + 0.1, 0.4),
      box('trunk', TREES[0]!.x - 0.34, TREES[0]!.x + 0.34, TREES[0]!.z - 0.34, TREES[0]!.z + 0.34, 3),
      box('beam north', -7.2, -3.4, smithy.z0 + 0.05, smithy.z0 + 0.4, 3.2, 2.72),
      box('beam east', -3.85, -3.45, smithy.z0, smithy.z1, 3.2, 2.72),
    ],
  },
}

/** By night. Nobody walks through closed shutters, and nobody looks through them. */
const boards = [
  box('north shutters', shutters.north.x0 - 0.15, shutters.north.x1 + 0.15, shutters.north.z - 0.06, shutters.north.z + 0.06, shutters.y),
  box('east shutters', shutters.east.x - 0.06, shutters.east.x + 0.06, shutters.east.z0 - 0.15, shutters.east.z1 + 0.15, shutters.y),
]
export const OUTSIDE_AT_NIGHT: Area = {
  ...OUTSIDE,
  solid: [...solid, ...boards],
  camera: { ...OUTSIDE.camera, solid: [...OUTSIDE.camera.solid.filter((o) => !o.name.endsWith('up')), ...boards], near: near.filter((o) => !o.name.endsWith('up')) },
}

/** As long as he stands in the smithy, or so close that they would hit him, the shutters stay up: nobody is locked in. */
export const holdsShutters = (x: number, z: number): boolean => x < shutters.east.x + 0.45 && z > shutters.north.z - 0.45 && z < smithy.z1

/** Which obstacle keeps him from going on, if he stands at one of the ends of the way. */
export type Edge = 'paving' | 'cloth' | 'wool' | 'wood' | 'gate' | 'cart' | 'wall'
export function edgeAt(x: number, z: number): Edge | null {
  if (x < GATE.x + 0.85 && z > GATE.z0 && z < GATE.z1) return 'gate'
  if (x < PARAPET.x + 0.85 && z < PARAPET.z1) return 'wall'
  if (x > CART.x - 1.5 && x < 7.2 && z < CART.z + 2.35) return 'cart'
  if (x > CLOTH.line.x - 1 && z > CLOTH.line.z0 && z < CLOTH.line.z1) return 'cloth'
  if (x > CLOTH.vat.x - 1.3 && z > rowan.z1) return 'wool'
  if (x > GLASS.wood.x - 1 && z < GLASS.wood.z1) return 'wood'
  for (const { why, line } of ROPES)
    for (let i = 1; i < line.length; i++) {
      const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!]
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
      if (Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < 0.85) return why
    }
  return null
}
