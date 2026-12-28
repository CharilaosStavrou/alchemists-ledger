/**
 * The village square, seen from above. One unit is one metre, in the same space as the workshop: +x is east, +z is south,
 * and 0,0 is the middle of the workshop floor. Its real door opens south onto the square. Its big window looks west, down
 * into the valley, and its small one north: so no house may stand there, and the road to the valley leaves on that side.
 *
 * Pure data. scripts/plan.mjs draws it, art/village.py builds it, and the walls you bump into come from here as well.
 */

export type HouseId = 'home' | 'smithy' | 'herbalist' | 'glassblower' | 'tailor' | 'inn' | 'library' | 'church'
export type Side = 'n' | 'e' | 's' | 'w'

export interface House {
  id: HouseId
  x0: number
  x1: number
  z0: number
  z1: number
  /** Which way its front looks. */
  front: Side
  /** Where the door is, on that front. */
  door: { x: number; z: number }
  /** Height of the walls and of the ridge. */
  eaves: number
  ridge: number
  /** Which way the ridge runs. */
  along: 'x' | 'z'
  roof: 'thatch' | 'shingle' | 'tile'
}

export const HOUSES: readonly House[] = [
  { id: 'home', x0: -4.2, x1: 4.2, z0: -3.45, z1: 3.45, front: 's', door: { x: -0.55, z: 3.45 }, eaves: 4.9, ridge: 9.0, along: 'x', roof: 'thatch' },
  { id: 'smithy', x0: -10.6, x1: -3.4, z0: 9, z1: 16.2, front: 'e', door: { x: -3.4, z: 11.6 }, eaves: 3.1, ridge: 6.2, along: 'z', roof: 'shingle' },
  { id: 'herbalist', x0: 7.4, x1: 13.4, z0: -2.8, z1: 3.4, front: 's', door: { x: 9.4, z: 3.4 }, eaves: 4.4, ridge: 8.0, along: 'x', roof: 'thatch' },
  { id: 'glassblower', x0: 13.6, x1: 20, z0: 5.2, z1: 11, front: 'w', door: { x: 13.6, z: 7.2 }, eaves: 3.4, ridge: 7.2, along: 'z', roof: 'tile' },
  { id: 'tailor', x0: 13.6, x1: 19.6, z0: 14, z1: 20, front: 'w', door: { x: 13.6, z: 18.2 }, eaves: 5.4, ridge: 9.2, along: 'x', roof: 'shingle' },
  { id: 'inn', x0: 6.2, x1: 15.2, z0: 22.2, z1: 29, front: 'n', door: { x: 9.6, z: 22.2 }, eaves: 5.8, ridge: 10.4, along: 'x', roof: 'tile' },
  { id: 'library', x0: -9, x1: -2.6, z0: 20.6, z1: 26.6, front: 'n', door: { x: -4.4, z: 20.6 }, eaves: 5.0, ridge: 9.4, along: 'z', roof: 'shingle' },
  { id: 'church', x0: -0.2, x1: 5.2, z0: 30.4, z1: 42, front: 'n', door: { x: 2.5, z: 26.6 }, eaves: 5.6, ridge: 10.2, along: 'z', roof: 'shingle' },
]

export const houseOf = (id: HouseId): House => HOUSES.find((h) => h.id === id)!

/** The tower stands in front of the church, toward the square. */
export const TOWER = { x0: 0.6, x1: 4.4, z0: 26.6, z1: 30.4, top: 13.4, spire: 21 } as const

/** In the middle of the square, from wall to wall. */
export const WELL = { x: 4.4, z: 12.6, r: 0.98 } as const

/** Streets, each as a line down its middle with a width. */
export const STREETS: readonly { name: string; wide: number; line: readonly (readonly [number, number])[] }[] = [
  { name: 'Valley road', wide: 4, line: [[-3, 6.4], [-9, 6.3], [-14, 7.4], [-20, 10.4], [-24, 15]] },
  { name: 'North lane', wide: 2.6, line: [[5.8, 4], [5.8, -4], [6.8, -10], [10.5, -16]] },
  { name: 'East street', wide: 2.8, line: [[13, 12.5], [20, 12.5], [26, 13.6], [32, 17]] },
  { name: 'South street', wide: 2.6, line: [[-1.3, 20], [-1.3, 28], [-3.4, 34], [-8, 40]] },
  { name: 'Back lane', wide: 3, line: [[-3, 18.4], [-10, 18.4], [-15, 19.4]] },
]

/** Where the open square ends. Beyond are house fronts and streets. */
export const SQUARE = { x0: -3.4, x1: 13.6, z0: 3.45, z1: 22.2 } as const

/** Big trees: a linden by the churchyard, others in gardens and beyond the houses. */
export const TREES: readonly { x: number; z: number; r: number }[] = [
  { x: 8.6, z: 17.4, r: 2.6 },
  { x: -3.4, z: 29.6, r: 2.4 },
  { x: 7.2, z: 33, r: 2.8 },
  { x: 11, z: -7, r: 2.7 },
  { x: -2.6, z: -7.4, r: 2.1 },
  { x: -13.6, z: 12.6, r: 2.5 },
  { x: 22.6, z: 8, r: 2.6 },
  { x: 23, z: 18.4, r: 2.4 },
]

/* What is finished: his front door, the well, Bram, Elsa and Marta. */

/** Everything in the smithy that Bram works at. He stands between the forge and the anvil, and looks out into the square. */
export const SMITHY = {
  /** The hearth: middle, half its width and depth, and the height of the coals. */
  forge: { x: -9.0, z: 12.4, w: 0.85, d: 1.0, top: 0.8 },
  coals: { x: -8.72, y: 0.86, z: 12.4 },
  anvil: { x: -6.2, z: 12.3, top: 0.84 },
  /** The big bellows beside the forge, and the end of their lever. */
  bellows: { x: -8.9, z: 14.45, lever: { x: -7.75, y: 1.5, z: 13.6 } },
  trough: { x: -7.5, z: 10.15, w: 0.6, d: 0.28, top: 0.62 },
  tools: { x: -6.9, z: 15.5, w: 1.3, d: 0.36, top: 0.86 },
  goods: { x: -3.75, z: 14.75, w: 0.36, d: 1.0, top: 0.84 },
  grindstone: { x: -4.75, z: 9.85, w: 0.42, d: 0.3 },
  /** Behind this door a stair goes up to where he lives. */
  stair: { x: -9.55, z: 9.8 },
  /** The bench on the north wall, outside, where he sits in the evening. */
  seat: { x: -8.6, z: 8.55, top: 0.46 },
  /** Posts along the open sides. */
  posts: [[-3.65, 9.2], [-3.65, 13.55], [-3.65, 16], [-7.1, 9.2]],
  /** Shutters hang from these beams, and are let down at night: from, to, height of the hinge. */
  shutters: { east: { x: -3.65, z0: 9.35, z1: 13.4 }, north: { z: 9.2, x0: -6.95, x1: -3.8 }, y: 2.52, low: 0.28 },
} as const

/**
 * Elsa's corner. To the right of her door a roof on two posts, with her table below it and herbs that dry under the beams.
 * To the left her bench below the window, and in front of that the garden: two beds behind low hurdles.
 */
export const HERBS = {
  /** The roof over her table: how far it reaches, how high its edge and the wall end are. */
  porch: { x0: 9.98, x1: 13.35, z1: 5.55, low: 2.34, high: 2.92, posts: [[10.16, 5.36], [13.16, 5.36]] },
  /** She stands behind it, with the house at her back. */
  table: { x: 11.72, z: 4.78, w: 0.98, d: 0.34, top: 0.86 },
  /** Bundles hang from this beam. */
  rack: { x0: 10.35, x1: 13.0, z: 4.16, y: 2.2 },
  seat: { x: 8.12, z: 3.66, w: 0.72, top: 0.45 },
  /** Two beds, and the narrow way between them. */
  beds: [
    { x0: 6.75, x1: 8.35, z0: 4.55, z1: 5.55 },
    { x0: 6.75, x1: 8.35, z0: 6.2, z1: 7.2 },
  ],
  butt: { x: 13.0, z: 3.78, r: 0.3 },
} as const

/** Marta's inn from outside: tables under the linden and by the wall, barrels, and a small table with honey and wax beside the door. */
export const INN = {
  wares: { x: 11.42, z: 21.76, w: 0.56, d: 0.26, top: 0.84 },
  /** The one he may sit at, and the other. Each with a bench on both sides. */
  tables: [
    { x: 11.25, z: 19.75, w: 0.98, d: 0.36, top: 0.76, benches: 0.66 },
    { x: 6.55, z: 19.55, w: 0.9, d: 0.34, top: 0.76, benches: 0.66 },
  ],
  bench: { w: 0.92, d: 0.15, top: 0.45 },
  /** Barrels on a rack against the wall, with taps. */
  barrels: { x: 7.25, z: 21.76, w: 0.78, d: 0.38 },
  /** How far the upper floor stands out over the door. */
  jetty: 0.62,
  trunk: 0.36,
} as const

/** How much of the sky one sees from a place: all of it in the square, little under the roof of the smithy, half of it under a porch. */
export function skyAbove(x: number, z: number): number {
  const { x0, x1, z0, z1 } = houseOf('smithy')
  const deep = Math.min(x1 + 0.7 - x, x - x0, z - z0 + 0.5, z1 - z)
  const { porch } = HERBS
  const elsa = Math.min(x - porch.x0 + 0.5, porch.x1 + 0.5 - x, porch.z1 + 0.35 - z) * (z > 3.2 ? 1 : 0)
  const inn = houseOf('inn')
  const marta = Math.min(x - inn.x0 + 0.6, inn.x1 + 0.6 - x, z - (inn.z0 - INN.jetty) + 0.55)
  return 1 - Math.max(0.58 * Math.max(0, Math.min(1, deep / 1.9)), 0.5 * Math.max(0, Math.min(1, elsa / 1.3)), 0.4 * Math.max(0, Math.min(1, marta / 0.9)))
}

/** Lamps outdoors, lit from dusk on. */
export const LANTERNS: readonly (readonly [number, number, number])[] = [
  [0.62, 2.12, 3.86],
  [-3.32, 2.2, 9.02],
  [4.4, 2.02, 12.02],
  [8.42, 2.12, 21.28],
  [-6.9, 2.3, 14.9],
  [10.3, 2.02, 5.28],
  [10.72, 2.12, 21.3],
]

/** The chimneys that smoke: where, how high, and whose. */
export const CHIMNEYS: readonly { x: number; y: number; z: number; of: HouseId }[] = [
  { x: 0, y: 10.9, z: -2.4, of: 'home' },
  { x: -9.3, y: 7.7, z: 12.4, of: 'smithy' },
  { x: 11.9, y: 9.0, z: -0.9, of: 'herbalist' },
  { x: 17.6, y: 8.2, z: 8.1, of: 'glassblower' },
  { x: 14.0, y: 11.4, z: 27.0, of: 'inn' },
]

/**
 * Where the way ends, and why. The old stones are out before the doors of Tobias and Rowan, and before the library and the church:
 * there the paviours have stretched their ropes. A cart lies in the lane, and a gate keeps the sheep on the valley road.
 */
export const ROPES: readonly { why: 'doors' | 'paving'; line: readonly (readonly [number, number])[] }[] = [
  { why: 'doors', line: [[13.2, 6.35], [12.55, 8.0], [12.35, 10.6], [12.35, 13.4], [12.45, 16.2], [12.8, 18.9], [13.35, 21.75]] },
  { why: 'paving', line: [[6.0, 21.95], [3.9, 21.0], [1.6, 19.9], [-0.7, 18.6], [-2.4, 17.4], [-3.3, 16.5]] },
]
export const CART = { x: 5.7, z: 1.9 } as const
export const GATE = { x: -9.2, z0: 4.5, z1: 8.4 } as const
/** The low wall above the valley, and the fence that closes the yard under the big window. */
export const PARAPET = { x: -9.2, z0: -1.2, z1: 4.3 } as const
export const FENCE = { z: -0.9, x0: -9.2, x1: -4.2 } as const
