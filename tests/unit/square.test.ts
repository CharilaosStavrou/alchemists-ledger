import { describe, expect, it } from 'vitest'
import files from '../../src/world/art/files.json'
import { DOOR, DOOR_REACH, STATIONS, TALK_REACH } from '../../src/world/layout'
import { clampCamera, isFree, movePlayer, type Spot } from '../../src/world/navigation'
import { SPOTS } from '../../src/world/square/bram/mind'
import { CART, FENCE, GATE, HERBS, houseOf, HOUSES, INN, ROPES, SMITHY, SQUARE, WELL } from '../../src/world/square/plan'
import { ELSA } from '../../src/world/square/elsa/mind'
import { MARTA } from '../../src/world/square/marta/mind'
import { inSmithy, underfoot, underRoof } from '../../src/world/square/underfoot'
import { edgeAt, holdsShutters, OUTSIDE, OUTSIDE_AT_NIGHT } from '../../src/world/square/walk'

const STEP = 0.1
/** Everything he can reach on foot, from the door, in steps of ten centimetres. */
function reachable(area = OUTSIDE): Set<string> {
  const start = [Math.round(DOOR.outside.x / STEP), Math.round(DOOR.outside.z / STEP)] as const
  const seen = new Set([start.join()])
  const next = [start as readonly [number, number]]
  for (const [i, j] of next)
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = `${i + di},${j + dj}`
      if (seen.has(key) || !isFree((i + di) * STEP, (j + dj) * STEP, area)) continue
      seen.add(key)
      next.push([i + di, j + dj])
    }
  return seen
}
const walked = reachable()
const reaches = (x: number, z: number) => walked.has(`${Math.round(x / STEP)},${Math.round(z / STEP)}`)
const nearly = (x: number, z: number, far: number) => [...walked].some((k) => {
  const [i, j] = k.split(',').map(Number) as [number, number]
  return Math.hypot(i * STEP - x, j * STEP - z) < far
})

describe('the plan', () => {
  it('has the house of the alchemist, six shops and a church, all close together', () => {
    expect(HOUSES.map((h) => h.id)).toEqual(expect.arrayContaining(['home', 'smithy', 'herbalist', 'glassblower', 'tailor', 'inn', 'library', 'church']))
    // From any point of the square to the well in a few seconds.
    expect(Math.hypot(SQUARE.x1 - SQUARE.x0, SQUARE.z1 - SQUARE.z0)).toBeLessThan(30)
  })
  it('lets no house stand in another', () => {
    for (const [i, a] of HOUSES.entries())
      for (const b of HOUSES.slice(i + 1)) expect(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) < 0.02 || Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) < 0.02, `${a.id} and ${b.id}`).toBe(true)
  })
  it('fits the front door of the workshop', () => {
    const home = houseOf('home')
    expect(home.door?.x).toBeCloseTo(DOOR.x, 1)
    expect(DOOR.outside.z).toBeGreaterThan(home.z1)
    expect(DOOR.inside.z).toBeLessThan(home.z1)
  })
})

describe('walking outside', () => {
  it('starts on free ground, with the door behind him', () => {
    expect(isFree(DOOR.outside.x, DOOR.outside.z, OUTSIDE)).toBe(true)
    expect(Math.cos(DOOR.outside.yaw)).toBeCloseTo(-1)
  })
  it('never leaves this corner, wherever he tries', () => {
    const { minX, maxX, minZ, maxZ } = OUTSIDE.bounds
    expect(walked.size).toBeGreaterThan(20000)
    for (const key of walked) {
      const [i, j] = key.split(',').map(Number) as [number, number]
      // Somewhere before the numbers end there is always a thing one can see: a gate, a cart, a rope, a wall.
      expect(i * STEP > minX && i * STEP < maxX + 0.01 && j * STEP > minZ && j * STEP < maxZ + 0.01).toBe(true)
      if (j * STEP < GATE.z1) expect(i * STEP).toBeGreaterThan(GATE.x)
      // The cart blocks the lane beside the house, and a fence the garden behind it.
      expect(j * STEP).toBeGreaterThan(i > 0 ? CART.z - 1 : FENCE.z)
    }
    const beyond = ROPES.flatMap(({ line }) => line).map(([x, z]) => [x + (x - WELL.x) * 0.3, z + (z - WELL.z) * 0.3] as const)
    for (const [x, z] of beyond) if (isFree(x, z, OUTSIDE)) expect(reaches(x, z), `${x}, ${z}`).toBe(false)
  })
  it('reaches the well, the forge, the counter and the bench', () => {
    expect(nearly(WELL.x, WELL.z, WELL.r + 0.5)).toBe(true)
    for (const spot of ['open', 'anvil', 'forge', 'seat'] as const) expect(nearly(SPOTS[spot].x, SPOTS[spot].z, TALK_REACH - 0.4), spot).toBe(true)
    expect(nearly(SMITHY.goods.x, SMITHY.goods.z, 1)).toBe(true)
    expect(nearly(DOOR.outside.x, DOOR.outside.z, DOOR_REACH)).toBe(true)
  })
  it('reaches Elsa and Marta wherever they are, and the table where he may sit', () => {
    for (const { spots, inside, place } of [ELSA, MARTA]) {
      const within = new Set<string>(inside.map((b) => (place as Record<string, string>)[b]!))
      for (const [name, spot] of Object.entries(spots)) if (!within.has(name)) expect(nearly(spot.x, spot.z, TALK_REACH - 0.3), name).toBe(true)
    }
    const { zone } = STATIONS.table
    expect(nearly(zone.x, zone.z + 0.7, 0.6)).toBe(true)
    expect(nearly(HERBS.table.x, HERBS.table.z + 0.8, 0.3)).toBe(true)
    expect(nearly(INN.wares.x, INN.wares.z - 0.7, 0.3)).toBe(true)
  })
  it('lets neither of them walk through a table', () => {
    for (const { spots, ways } of [ELSA, MARTA]) {
      const at = spots as Record<string, { x: number; z: number }>
      for (const [a, b] of ways as readonly (readonly [string, string])[]) {
        if ([a, b].some((n) => n === 'room' || n === 'kitchen')) continue
        for (let k = 0; k <= 20; k++) {
          const [x, z] = [at[a]!.x + ((at[b]!.x - at[a]!.x) * k) / 20, at[a]!.z + ((at[b]!.z - at[a]!.z) * k) / 20]
          // She is slimmer than he is with his cloak, and knows her way.
          const stuck = OUTSIDE.solid.find((o) => 'w' in o && Math.abs(x - o.x) < o.w / 2 + 0.05 && Math.abs(z - o.z) < o.d / 2 + 0.05)
          if (!(b === 'seat' || a === 'seat')) expect(stuck?.name, `${a} to ${b}`).toBeUndefined()
        }
      }
    }
  })
  it('stops at the well instead of falling in', () => {
    let at: Spot = { x: WELL.x - 3, z: WELL.z }
    for (let i = 0; i < 200; i++) at = movePlayer(at, 0.05, 0, OUTSIDE)
    expect(Math.hypot(at.x - WELL.x, at.z - WELL.z)).toBeGreaterThan(WELL.r)
  })
  it('leaves nobody in the smithy at night, and locks nobody in', () => {
    const night = reachable(OUTSIDE_AT_NIGHT)
    const inside = (k: string) => {
      const [i, j] = k.split(',').map(Number) as [number, number]
      return i * STEP < -3.9 && j * STEP > 9.5 && j * STEP < 16
    }
    expect([...walked].some(inside)).toBe(true)
    expect([...night].some(inside)).toBe(false)
    // Wherever he may stand when they come down, there is room for him, or they wait.
    for (const k of walked) {
      const [i, j] = k.split(',').map(Number) as [number, number]
      if (!night.has(k)) expect(holdsShutters(i * STEP, j * STEP), k).toBe(true)
    }
  })
  it('says why he cannot go on, at every way out', () => {
    expect(edgeAt(GATE.x + 0.6, (GATE.z0 + GATE.z1) / 2)).toBe('gate')
    expect(edgeAt(CART.x, CART.z + 2)).toBe('cart')
    for (const { why, line } of ROPES) {
      const [x, z] = line[2]!
      expect(edgeAt(x - 0.3, z - 0.3)).toBe(why)
    }
    expect(edgeAt(DOOR.outside.x, DOOR.outside.z)).toBeNull()
    expect(edgeAt(WELL.x - 1.6, WELL.z)).toBeNull()
  })
  it('keeps the camera out of walls and roofs, from everywhere', () => {
    const { solid } = OUTSIDE.camera
    let n = 0
    for (const key of walked) {
      if (n++ % 97) continue
      const [i, j] = key.split(',').map(Number) as [number, number]
      const eye = { x: i * STEP, y: 1.55, z: j * STEP }
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        const c = clampCamera(eye, { x: eye.x + Math.sin(a) * 3.1, y: 2.3, z: eye.z + Math.cos(a) * 3.1 }, OUTSIDE)
        const inside = solid.find((o) => Math.abs(c.x - o.x) < o.w / 2 - 0.02 && Math.abs(c.z - o.z) < o.d / 2 - 0.02 && c.y > (o.y0 ?? 0) + 0.02 && c.y < o.y1 - 0.02)
        expect(inside?.name, `${eye.x.toFixed(1)}, ${eye.z.toFixed(1)}, ${k}`).toBeUndefined()
      }
    }
  })
})

describe('what is underfoot and overhead', () => {
  it('is earth in the smithy and stone in the square', () => {
    expect(underfoot(SPOTS.anvil.x, SPOTS.anvil.z)).toBe('mud')
    expect(underfoot(DOOR.outside.x, DOOR.outside.z)).toBe('cobbles')
    expect(underfoot(1, 10)).toBe('cobbles')
    expect(underfoot(-10, 6.4)).toBe('mud')
  })
  it('is dry under the roofs, and only there: at the anvil, at the table of Elsa, and by the door of the inn', () => {
    expect(underRoof(SPOTS.anvil.x, SPOTS.anvil.z)).toBe(1)
    expect(underRoof(HERBS.table.x, HERBS.table.z)).toBe(1)
    expect(underRoof(INN.wares.x, INN.wares.z)).toBe(1)
    for (const [x, z] of [[1, 10], [7.5, 5.8], [9.35, 6.9], [INN.tables[0].x, INN.tables[0].z], [8.7, 17]] as const) expect(underRoof(x, z), `${x}, ${z}`).toBe(0)
    // The dark that the eye has to get used to is only in the smithy.
    expect([inSmithy(SPOTS.anvil.x, SPOTS.anvil.z), inSmithy(HERBS.table.x, HERBS.table.z)]).toEqual([1, 0])
  })
})

describe('its files', () => {
  it('are fetched after the start, and weigh no more than was agreed', () => {
    const village = Object.values(files.village).reduce((a, b) => a + b, 0)
    expect(village).toBeLessThan(36e6)
    expect(Object.keys(files.first).filter((f) => f in files.village)).toEqual([])
  })
})
