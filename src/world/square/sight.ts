/**
 * What can be seen from where. A third of what lies in the direction of the camera stands behind something else, and none of it has to
 * be drawn. Which pieces those are was found out beforehand, for every box of three quarters of a metre: scripts/sight.mjs looks
 * round from each of its corners. Whatever the table does not know is drawn.
 */
import type { Obstacle } from '../layout'
import { WALLS } from './walk'
import table from './sight.json'

/** The size of a cell in metres, and where the first one lies. */
export const CELL = 0.75
export const GRID = { x0: -13.5, z0: -4.5, nx: 42, nz: 42 } as const
/** Heights of the camera between which the cells lie. Higher up, and just above the ground, everything is drawn. */
export const HEIGHTS: readonly number[] = [0.5, 1.45, 2.3, 3.5]

const { names, cells } = table as { names: string[]; cells: Record<string, string> }
const place = new Map(names.map((n, i) => [n, i]))
const open = new Map<string, Uint8Array>()
const bitsOf = (key: string): Uint8Array | null => {
  const packed = cells[key]
  if (packed === undefined) return null
  let bits = open.get(key)
  if (!bits) open.set(key, (bits = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))))
  return bits
}
/** The cell somebody looks from, or null where everything has to be drawn. */
export function cellAt(x: number, y: number, z: number): Uint8Array | null {
  const layer = HEIGHTS.findIndex((h, i) => y >= h && y < (HEIGHTS[i + 1] ?? h))
  if (layer < 0) return null
  return bitsOf(`${Math.floor((x - GRID.x0) / CELL)},${Math.floor((z - GRID.z0) / CELL)},${layer}`)
}
/** The number of a piece in the table, or -1 when it is not in it. */
export const numberOf = (piece: string): number => place.get(piece) ?? -1
/** Can this piece be seen from that cell? */
export const inSight = (cell: Uint8Array | null, number: number): boolean => cell === null || number < 0 || (cell[number >> 3]! & (1 << (number & 7))) !== 0

/** Does this wall stand between the two points? */
function between(o: Obstacle, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  let [from, to] = [0, 1]
  for (const [a, b, low, high] of [[ax, bx, o.x - o.w / 2, o.x + o.w / 2], [ay, by, o.y0, o.y1], [az, bz, o.z - o.d / 2, o.z + o.d / 2]] as const) {
    const way = b - a
    if (Math.abs(way) < 1e-6) {
      if (a < low || a > high) return false
      continue
    }
    const [p, q] = [(low - a) / way, (high - a) / way]
    from = Math.max(from, Math.min(p, q))
    to = Math.min(to, Math.max(p, q))
  }
  return from < to
}
/** Head, hips and feet, a little to the left and to the right of the middle. */
const SPOTS = [[1.95, 0], [1.75, 0.5], [1.75, -0.5], [1.1, 0.75], [1.1, -0.75], [0.1, 0.6], [0.1, -0.6]] as const
/** True when somebody who stands there is hidden by walls from head to foot. */
export function behindWalls({ x, y, z }: { x: number; y: number; z: number }, px: number, pz: number): boolean {
  const far = Math.hypot(px - x, pz - z) || 1
  const [sx, sz] = [(pz - z) / far, -(px - x) / far]
  return SPOTS.every(([up, side]) => WALLS.some((o) => between(o, x, y, z, px + sx * side, up, pz + sz * side)))
}
