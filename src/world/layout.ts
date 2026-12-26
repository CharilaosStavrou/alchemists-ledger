/**
 * The floor plan. One unit is one metre, +x is east, +z is south, the hearth is on the north wall.
 * Pure data: the walls you see, the walls you bump into and the camera limits all come from here.
 */

export const ROOM = { minX: -5.5, maxX: 5.5, minZ: -4.25, maxZ: 4.25, height: 3.5 } as const

export const PLAYER_RADIUS = 0.3
export const EYE_HEIGHT = 1.4

/** Where the player starts: both the desk and the hearth are in view. `yaw` 0 looks north. */
export const SPAWN: Readonly<{ x: number; z: number; yaw: number }> = { x: 1.4, z: 1.5, yaw: 1.1 }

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
  box('hearth table', -2.24, -3.78, 1.32, 0.9, 0.95),
  box('water barrel', 2.05, -3.75, 1, 1, 1.2),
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
  /** Be near this spot and the prompt appears. */
  zone: { x: number; z: number }
  /** Where the alchemist steps to while using it, out of the camera's way, and which way they face. */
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
    zone: { x: -3.95, z: 2.35 },
    stand: { x: -3.95, z: 2.35, yaw: WEST },
    prompt: [-4.9, 1.67, 2.35],
    camera: { from: [-3.75, 1.75, 2.35], to: [-5, 0.85, 2.35] },
  },
  shelf: {
    id: 'shelf',
    zone: { x: -4.35, z: -0.7 },
    stand: { x: -4.4, z: 0.42, yaw: WEST - 0.7 },
    prompt: [-5, 1.92, -0.8],
    camera: { from: [-3.2, 1.66, -0.98], to: [-5.2, 1.2, -0.86] },
  },
  mortar: {
    id: 'mortar',
    zone: { x: -4.1, z: -2.85 },
    stand: { x: -4.5, z: -2.92, yaw: NORTH - 0.35 },
    prompt: [-4.1, 1.77, -3.7],
    camera: { from: [-3.32, 1.74, -2.78], to: [-4.0, 1.0, -3.72] },
  },
  cauldron: {
    id: 'cauldron',
    zone: { x: 0, z: -2.05 },
    stand: { x: -0.78, z: -2.08, yaw: NORTH - 0.4 },
    prompt: [0, 1.77, -3],
    camera: { from: [0.75, 2.12, -1.35], to: [0, 0.72, -3.1] },
  },
  alembic: {
    id: 'alembic',
    zone: { x: 4.05, z: -2.85 },
    stand: { x: 3.12, z: -2.9, yaw: NORTH - 0.45 },
    prompt: [4.2, 2.02, -3.7],
    camera: { from: [4.32, 1.62, -2.28], to: [4.06, 1.3, -3.76] },
  },
  bottling: {
    id: 'bottling',
    zone: { x: 4.05, z: -0.5 },
    stand: { x: 4.1, z: -1.38, yaw: EAST - 0.55 },
    prompt: [4.95, 1.82, -0.5],
    camera: { from: [3.72, 1.58, -0.36], to: [5, 1.12, -0.44] },
  },
  delivery: {
    id: 'delivery',
    zone: { x: 3.2, z: 3.08 },
    stand: { x: 4.12, z: 3.1, yaw: SOUTH - 0.55 },
    prompt: [3.2, 1.67, 3.8],
    camera: { from: [2.72, 1.84, 2.2], to: [3.26, 0.82, 3.84] },
  },
}

/** How close to the zone you must be for the prompt to show. */
export const STATION_REACH = 0.95
