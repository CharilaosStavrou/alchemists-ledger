/**
 * The floor plan. One unit is one metre, +x is east, +z is south, the hearth is on the north wall,
 * and 0,0 is the middle of the room. Pure data: the walls you see, the walls you bump into and the
 * camera limits all come from here. art/room.py builds the same plan in Blender.
 */

export const ROOM = { minX: -3.75, maxX: 3.75, minZ: -3, maxZ: 3, height: 3.2 } as const

export const PLAYER_RADIUS = 0.3
export const EYE_HEIGHT = 1.4

/** Where the player starts: both the desk and the hearth are in view. `yaw` 0 looks north. */
export const SPAWN: Readonly<{ x: number; z: number; yaw: number }> = { x: 0.25, z: 0.95, yaw: 0.62 }

export interface Obstacle {
  name: string
  x: number
  z: number
  w: number
  d: number
  y0: number
  y1: number
}

const box = (name: string, x: number, z: number, w: number, d: number, y1: number, y0 = 0): Obstacle => ({ name, x, z, w, d, y0, y1 })

export const OBSTACLES: readonly Obstacle[] = [
  box('hearth', 0, -2.1, 3, 1.8, 1.0),
  box('chimney', 0, -2.4, 3, 1.2, ROOM.height, 1.0),
  box('mortar bench', -2.68, -2.55, 2.14, 0.9, 1.05),
  box('water barrel', 2.05, -2.5, 1, 1, 1.2),
  box('firewood', 3.16, -2.64, 1.18, 0.72, 0.9),
  box('ingredient shelf', -3.45, -0.2, 0.6, 2, 2.2),
  box('desk', -3.2, 1.97, 1.1, 1.94, 0.9),
  box('alembic bench', 3.28, -1.3, 0.94, 1.94, 1.0),
  box('bottling table', 3.25, 0.8, 1, 1.86, 1.0),
  box('letter box', 1.75, 2.58, 1, 0.8, 1.0),
  box('cupboard', 3.06, 2.56, 1.38, 0.88, 2.1),
  box('fireside stool', 1.5, -0.15, 0.3, 0.3, 0.46),
]

/** What hangs on walls and beams. Nobody bumps into it, but the camera must not look through it. */
export const HANGING: readonly Obstacle[] = [
  box('mantel', 0, -1.95, 3.42, 0.56, 2.1, 1.55),
  box('chandelier', 0, 0.35, 1.04, 1.04, 2.64, 2.36),
  box('lantern', -1.58, 2.78, 0.3, 0.44, 2, 1.2),
  box('shelf by the door', -2.62, 2.87, 1, 0.26, 2, 1.4),
  box('cloak', 0.6, 2.9, 0.5, 0.2, 1.95, 0.8),
  box('pans', 3.66, -1.62, 0.18, 1.9, 2.1, 1.4),
  box('bottles', 3.6, 0.86, 0.3, 1.8, 2.34, 1.4),
]

export type StationId = 'desk' | 'shelf' | 'mortar' | 'cauldron' | 'alembic' | 'bottling' | 'delivery' | 'fireside' | 'table' | 'pegs'

export interface Station {
  id: StationId
  /** Outside. All others are in the workshop. */
  outside?: true
  /** Be near this spot and the prompt appears. */
  zone: { x: number; z: number }
  /** Where the alchemist steps to while using it, out of the camera's way, and which way they face. */
  stand: { x: number; z: number; yaw: number }
  /** Where the prompt floats. */
  prompt: readonly [number, number, number]
  camera: { from: readonly [number, number, number]; to: readonly [number, number, number] }
  /** The same for a phone held upright, where the usual one would leave him out of the picture. */
  tall?: Station['camera']
}

const NORTH = 0
const WEST = Math.PI / 2
const EAST = -Math.PI / 2
const SOUTH = Math.PI

/** Height of every working table, and of the desk. */
export const BENCH_TOP = 0.9
export const DESK_TOP = 0.82

/** The things the stations are about. The models in art/room.py stand on the same spots. */
export const MORTAR = [-3.0, BENCH_TOP, -2.46] as const
export const POT = { x: 0, y: 0.98, z: -1.67, radius: 0.4 } as const
export const HEARTH_FLOOR = 0.16
export const STILL = [3.22, BENCH_TOP, -1.03] as const
export const FUNNEL = [3.13, BENCH_TOP, 0.78] as const
export const LETTER_BOX = [1.75, 0, 2.58] as const
export const BOOK = { x: -3.04, z: 2.04 } as const
/** The ring of the chain that turns the damper: beside the pot, where one sees it while brewing. */
export const CHAIN = [0.57, 1.2, -1.62] as const
/** The stool by the fire, and which way one looks from it. It stands between the ways to the alembic and to the bottling table, in neither. */
export const STOOL = { x: 1.5, z: -0.15, yaw: 0.82 } as const

export const STATIONS: Readonly<Record<StationId, Station>> = {
  desk: {
    id: 'desk',
    zone: { x: -2.23, z: 1.97 },
    stand: { x: -2.23, z: 1.97, yaw: WEST },
    prompt: [-3.18, 1.6, 1.97],
    camera: { from: [-2.03, 1.75, 1.97], to: [-3.28, 0.85, 1.97] },
  },
  shelf: {
    id: 'shelf',
    zone: { x: -2.6, z: -0.15 },
    stand: { x: -2.64, z: 0.7, yaw: WEST - 0.7 },
    prompt: [-3.3, 1.85, -0.2],
    camera: { from: [-1.56, 1.66, -0.34], to: [-3.48, 1.2, -0.25] },
  },
  mortar: {
    id: 'mortar',
    zone: { x: -2.9, z: -1.64 },
    stand: { x: -3.19, z: -1.79, yaw: NORTH - 0.02 },
    prompt: [-2.95, 1.72, -2.4],
    camera: { from: [-2.3, 1.71, -1.56], to: [-2.98, 0.97, -2.5] },
  },
  cauldron: {
    id: 'cauldron',
    zone: { x: 0, z: -0.8 },
    stand: { x: -0.78, z: -0.83, yaw: NORTH - 0.4 },
    prompt: [0, 1.77, -1.75],
    camera: { from: [0.75, 2.12, -0.1], to: [0, 0.72, -1.85] },
  },
  alembic: {
    id: 'alembic',
    zone: { x: 2.35, z: -1.3 },
    stand: { x: 2.36, z: -0.28, yaw: EAST + 0.5 },
    prompt: [3.2, 1.9, -1.15],
    camera: { from: [1.78, 1.59, -1.03], to: [3.26, 1.27, -1.29] },
  },
  bottling: {
    id: 'bottling',
    zone: { x: 2.32, z: 0.8 },
    stand: { x: 2.38, z: 1.74, yaw: EAST + 0.55 },
    prompt: [3.22, 1.79, 0.8],
    camera: { from: [1.99, 1.55, 0.66], to: [3.27, 1.09, 0.74] },
  },
  delivery: {
    id: 'delivery',
    zone: { x: 1.75, z: 1.8 },
    stand: { x: 0.83, z: 1.82, yaw: SOUTH + 0.55 },
    prompt: [1.75, 1.6, 2.52],
    camera: { from: [2.23, 1.84, 0.92], to: [1.69, 0.82, 2.56] },
    tall: { from: [2.3, 1.9, -0.55], to: [1.28, 0.86, 2.3] },
  },
  fireside: {
    id: 'fireside',
    zone: { x: 1.5, z: 0.45 },
    stand: { x: 1.5, z: 0.35, yaw: STOOL.yaw },
    prompt: [1.5, 1.02, -0.15],
    camera: { from: [2.4, 1.52, 1.4], to: [0.34, 0.80, -1.7] },
  },
  /** The pegs beside the door, where his clothes hang. One sees him from in front, as in a mirror. */
  pegs: {
    id: 'pegs',
    // Half a step away from where he stands at the letter box, so that nobody opens the one and means the other.
    zone: { x: 0.42, z: 2.38 },
    stand: { x: 0.34, z: 2.02, yaw: NORTH },
    prompt: [0.6, 1.98, 2.86],
    camera: { from: [0.0, 1.42, -0.95], to: [0.34, 0.9, 2.15] },
  },
  /** The bench at Marta's table, see INN in src/world/square/plan.ts. He looks out into the square. */
  table: {
    id: 'table',
    outside: true,
    zone: { x: 11.25, z: 20.1 },
    stand: { x: 11.25, z: 20.42, yaw: NORTH },
    prompt: [11.25, 1.32, 19.75],
    camera: { from: [9.35, 1.62, 17.55], to: [11.35, 1.06, 20.7] },
  },
}
/** How near one has to come to Marta's table: it is long. */
export const TABLE_REACH = 1.55

/** Which of the two places he is in. */
export type Place = 'workshop' | 'square'
/** What one uses without working at it: the door, from inside and from outside, and the people. */
export type SpotId = 'door' | 'home' | 'bram' | 'elsa' | 'marta' | 'tobias' | 'rowan'
export type Nearby = StationId | SpotId
export const isStation = (id: Nearby): id is StationId => id in STATIONS

/** The door in the south wall, and where he stands on either side of it. */
export const DOOR = {
  x: -0.55,
  inside: { x: -0.55, z: 2.42, yaw: SOUTH },
  outside: { x: -0.55, z: 4.95, yaw: SOUTH },
  /** Coming in, he looks into the room. */
  back: { x: -0.55, z: 2.3, yaw: NORTH },
} as const
/** How near one has to come to the door, and to a person. */
export const DOOR_REACH = 0.8
export const TALK_REACH = 1.9
export const COUNTER_REACH = 2.5

/** How close to the zone you must be for the prompt to show. */
export const STATION_REACH = 0.95
