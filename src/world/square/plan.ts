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
