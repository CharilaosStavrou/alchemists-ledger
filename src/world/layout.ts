/**
 * The floor plan. One unit is one metre, +x is east, +z is south, the hearth is on the north wall.
 * Pure data: the walls you see, the walls you bump into and the camera limits all come from here.
 */

export const ROOM = { minX: -5.5, maxX: 5.5, minZ: -4.25, maxZ: 4.25, height: 3.5 } as const

export const PLAYER_RADIUS = 0.3
export const EYE_HEIGHT = 1.4

/** Where the player starts. `yaw` 0 looks north, toward the hearth. */
export const SPAWN: Readonly<{ x: number; z: number; yaw: number }> = { x: -0.7, z: 1.1, yaw: 0 }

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
  box('hearth', 0, -3.35, 3, 1.8, 1.0),
  box('chimney', 0, -3.65, 3, 1.2, ROOM.height, 1.0),
  box('log pile', -2, -3.82, 1, 0.86, 0.8),
  box('water barrel', 2, -3.75, 0.9, 1, 0.95),
  box('mortar bench', -4.1, -3.78, 1.9, 0.94, 0.95),
  box('alembic bench', 4.05, -3.78, 2, 0.94, 0.95),
  box('ingredient shelf', -5.17, -0.8, 0.66, 2.5, 2.35),
  box('desk', -4.92, 2.35, 1.16, 2.1, 0.85),
  box('bottling table', 4.98, -0.5, 1.04, 2.1, 0.95),
  box('cupboard', 5.2, 2.75, 0.6, 1.6, 2.2),
  box('delivery box', 3.2, 3.86, 1, 0.78, 1.05),
  box('barrels', -1.75, 3.76, 1.9, 0.98, 1.1),
]

export type StationId = 'desk' | 'shelf' | 'mortar' | 'cauldron' | 'alembic' | 'bottling' | 'delivery'

export interface Station {
  id: StationId
  /** Where the alchemist stands to use it, and which way they face. */
  stand: { x: number; z: number; yaw: number }
  /** Where the prompt floats. */
  prompt: readonly [number, number, number]
  camera: { from: readonly [number, number, number]; to: readonly [number, number, number] }
}

const NORTH = 0
const WEST = Math.PI / 2
const EAST = -Math.PI / 2
const SOUTH = Math.PI

export const STATIONS: Readonly<Record<StationId, Station>> = {
  desk: {
    id: 'desk',
    stand: { x: -3.95, z: 2.35, yaw: WEST },
    prompt: [-4.9, 1.45, 2.35],
    camera: { from: [-3.75, 1.75, 2.35], to: [-5, 0.85, 2.35] },
  },
  shelf: {
    id: 'shelf',
    stand: { x: -4.35, z: -0.8, yaw: WEST },
    prompt: [-5, 1.95, -0.8],
    camera: { from: [-3.05, 1.62, -0.8], to: [-5.2, 1.22, -0.8] },
  },
  mortar: {
    id: 'mortar',
    stand: { x: -4.1, z: -2.85, yaw: NORTH },
    prompt: [-4.1, 1.6, -3.7],
    camera: { from: [-3.45, 1.85, -2.75], to: [-4.02, 1.0, -3.72] },
  },
  cauldron: {
    id: 'cauldron',
    stand: { x: -0.75, z: -2.08, yaw: NORTH },
    prompt: [0, 1.65, -3],
    camera: { from: [0.75, 2.12, -1.35], to: [0, 0.72, -3.1] },
  },
  alembic: {
    id: 'alembic',
    stand: { x: 4.05, z: -2.85, yaw: NORTH },
    prompt: [4.05, 1.85, -3.7],
    camera: { from: [3.55, 1.72, -2.2], to: [4.1, 1.2, -3.75] },
  },
  bottling: {
    id: 'bottling',
    stand: { x: 4.05, z: -0.5, yaw: EAST },
    prompt: [5, 1.65, -0.5],
    camera: { from: [3.85, 1.62, -0.05], to: [5, 1.08, -0.52] },
  },
  delivery: {
    id: 'delivery',
    stand: { x: 3.2, z: 3.08, yaw: SOUTH },
    prompt: [3.2, 1.55, 3.8],
    camera: { from: [2.55, 1.85, 2.35], to: [3.2, 0.95, 3.85] },
  },
}

/** How close to the standing spot you must be for the prompt to show. */
export const STATION_REACH = 0.95
