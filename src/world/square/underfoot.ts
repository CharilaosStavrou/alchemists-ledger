/** What one steps on, for the sound of it. The picture of the ground is painted finer (art/village.py), from the same places. */
import { DOOR } from '../layout'
import { CLOTH, GLASS, HERBS, houseOf, INN, SMITHY, STREETS } from './plan'

export type Underfoot = 'cobbles' | 'mud'

const smithy = houseOf('smithy')
const home = houseOf('home')
const inn = houseOf('inn')

function toLine(x: number, z: number, line: readonly (readonly [number, number])[]): number {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!]
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
    best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)))
  }
  return best
}

const ROAD = STREETS[0]!.line

export function underfoot(x: number, z: number): Underfoot {
  // Trodden earth in the smithy, and as far in front of it as he drags his iron.
  if (x > smithy.x0 && x < SMITHY.posts[0][0] + 0.9 && z > smithy.z0 - 0.2 && z < smithy.z1 + 0.3) return 'mud'
  // Towards the valley the stones end, and the carts have cut two tracks before that.
  if (x < -9.2 || (x < -5 && Math.abs(toLine(x, z, ROAD) - 0.72) < 0.3)) return 'mud'
  // Beside the house, where the roof drips. In front of the door he has laid a step.
  if (z < home.z1 + 0.35 && Math.abs(x - DOOR.x) > 1.1) return 'mud'
  return 'cobbles'
}

const share = (deep: number, full: number): number => Math.max(0, Math.min(1, deep / full))
/** Under the roof of the smithy, 0 to 1. It is dark there, and the eye has to get used to it. */
export const inSmithy = (x: number, z: number): number => share(Math.min(smithy.x1 + 0.6 - x, x - smithy.x0, z - smithy.z0 + 0.4, smithy.z1 - z), 0.8)
/** Under any roof, 0 to 1: the one of the smithy, the porch of Elsa, the upper floor of the inn with its eaves, and the raised shutters of the two shops. There the rain is on the shingles and no longer on oneself. */
export function underRoof(x: number, z: number): number {
  const { porch } = HERBS
  const elsa = z < 3 ? 0 : share(Math.min(x - porch.x0 + 0.2, porch.x1 + 0.2 - x, porch.z1 + 0.12 - z), 0.4)
  const marta = share(Math.min(x - inn.x0 + 0.3, inn.x1 + 0.3 - x, z - (inn.z0 - INN.jetty - 0.44)), 0.3)
  const shops = Math.max(...[GLASS.opening, CLOTH.opening].map((o) => share(Math.min(x - 12.2, z - o.z0 + 0.1, o.z1 + 0.1 - z), 0.3)))
  return Math.max(inSmithy(x, z), elsa, marta, shops)
}
