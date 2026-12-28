/** Where one can walk outside. Every number comes from the plan, so nobody runs into something that is not there. */
import { DOOR, type Obstacle } from '../layout'
import type { Area, Rail } from '../navigation'
import { CART, FENCE, GATE, houseOf, LANTERNS, PARAPET, ROPE, SMITHY, WELL } from './plan'

const box = (name: string, x0: number, x1: number, z0: number, z1: number, y1 = 2, y0 = 0): Obstacle => ({ name, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y0, y1 })
const round = (x: number, z: number, r: number): Rail => ({ ax: x, az: z, bx: x, bz: z, r })
const rail = (ax: number, az: number, bx: number, bz: number, r: number): Rail => ({ ax, az, bx, bz, r })

const round_ = (x: number, z: number, r: number, y1: number): Obstacle => box('barrel', x - r, x + r, z - r, z + r, y1)

const [home, smithy, elsa] = [houseOf('home'), houseOf('smithy'), houseOf('herbalist')]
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
  box('hay cart', CART.x - 1.3, CART.x + 1.75, -0.3, CART.z + 1.75, 1.8),
  box('Elsa', elsa.x0, elsa.x1, elsa.z0, elsa.z1, elsa.ridge),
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
  ...ROPE.slice(1).map(([x, z], i) => rail(ROPE[i]![0], ROPE[i]![1], x, z, 0.24)),
]

/** The roof of the smithy, as steps: under it the camera stays low, and above it nobody looks in. */
const slope: Obstacle[] = Array.from({ length: 18 }, (_, i) => {
  const [x0, x1] = [-11.4 + i * 0.5, -10.9 + i * 0.5]
  const y = (x: number) => smithy.ridge - (Math.abs(x + 7) * (smithy.ridge - smithy.eaves)) / 3.6
  return box('roof', x0, x1, smithy.z0 - 0.55, smithy.z1 + 0.55, Math.max(y(x0), y(x1)) + 0.25, Math.min(y(x0), y(x1)) - 0.12)
})

const tall = solid.filter((o) => o.y1 > 1.2 && !o.name.startsWith('post'))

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
  ...[0, 1, 2, 4].map(lantern),
  round_(3.92, home.z1 + 0.44, 0.4, 1.0),
]

/** By day. The shutters hang under the roof, and the camera stays below them. */
export const OUTSIDE: Area = {
  bounds: { minX: -10.6, maxX: 8.2, minZ: -1.2, maxZ: 17.6 },
  solid,
  rails,
  camera: {
    minX: -12,
    maxX: 13,
    minZ: -4,
    maxZ: 21,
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
export type Edge = 'paving' | 'gate' | 'cart' | 'wall'
export function edgeAt(x: number, z: number): Edge | null {
  if (x < GATE.x + 0.85 && z > GATE.z0 && z < GATE.z1) return 'gate'
  if (x < PARAPET.x + 0.85 && z < PARAPET.z1) return 'wall'
  if (x > CART.x - 1.5 && x < 7.2 && z < CART.z + 2.35) return 'cart'
  for (let i = 1; i < ROPE.length; i++) {
    const [[ax, az], [bx, bz]] = [ROPE[i - 1]!, ROPE[i]!]
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
    if (Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < 0.85) return 'paving'
  }
  return null
}
