import { describe, expect, it } from 'vitest'
import { OBSTACLES, PLAYER_RADIUS, ROOM, SPAWN, STATIONS } from '../../src/world/layout'
import { clampCamera, isFree, movePlayer, nearestStation } from '../../src/world/navigation'

/** Small seeded generator, so a failure can be repeated. */
function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const CELL = 0.1
function floodFrom(start: { x: number; z: number }) {
  const key = (i: number, j: number) => `${i},${j}`
  const seen = new Set<string>()
  const queue: [number, number][] = [[Math.round(start.x / CELL), Math.round(start.z / CELL)]]
  while (queue.length) {
    const [i, j] = queue.pop()!
    if (seen.has(key(i, j)) || !isFree(i * CELL, j * CELL)) continue
    seen.add(key(i, j))
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1])
  }
  return { seen, has: (x: number, z: number) => seen.has(key(Math.round(x / CELL), Math.round(z / CELL))) }
}

/** The table at the inn stands in the square, see square.test.ts. */
const indoors = Object.values(STATIONS).filter((s) => !s.outside)

describe('walking', () => {
  it('starts in a free spot', () => {
    expect(isFree(SPAWN.x, SPAWN.z)).toBe(true)
  })

  it('never ends inside a wall or furniture, whatever keys are held', () => {
    const random = seeded(7)
    let p = { x: SPAWN.x, z: SPAWN.z }
    let angle = 0
    for (let i = 0; i < 60_000; i++) {
      if (i % 25 === 0) angle = random() * Math.PI * 2
      const stride = random() < 0.02 ? 0.6 : 0.06
      p = movePlayer(p, Math.sin(angle) * stride, Math.cos(angle) * stride)
      if (!isFree(p.x, p.z)) throw new Error(`stuck at ${p.x}, ${p.z} after ${i} steps`)
    }
  })

  it('slides along a wall instead of stopping', () => {
    const start = { x: 0, z: ROOM.maxZ - PLAYER_RADIUS - 0.02 }
    const end = movePlayer(start, 0.05, 0.05)
    expect(end.x).toBeGreaterThan(start.x + 0.03)
    expect(end.z).toBeLessThanOrEqual(ROOM.maxZ - PLAYER_RADIUS + 1e-6)
  })

  it('leaves the ways between the stations open: walking straight at one gets you there', () => {
    const middle = { x: 0, z: 0 }
    const ways = Object.values(STATIONS).flatMap((to) => [middle, ...Object.values(STATIONS).map((from) => from.zone)].map((from) => ({ to, from })))
    const blocked: string[] = []
    for (const { to, from } of ways) {
      const far = Math.hypot(to.zone.x - from.x, to.zone.z - from.z)
      // Across the whole room people walk round the middle.
      if (far > 3.2) continue
      let p = { ...from }
      for (let i = 0; i < (far / 0.05) * 1.3; i++) {
        const gap = Math.hypot(to.zone.x - p.x, to.zone.z - p.z)
        if (gap < 0.3) break
        p = movePlayer(p, ((to.zone.x - p.x) / gap) * 0.05, ((to.zone.z - p.z) / gap) * 0.05)
      }
      if (Math.hypot(to.zone.x - p.x, to.zone.z - p.z) >= 0.3) blocked.push(`${from.x},${from.z} to the ${to.id}`)
    }
    expect(blocked).toEqual([])
  })

  it('has no closed pockets: every free spot connects to the start', () => {
    const { has } = floodFrom(SPAWN)
    const lost: string[] = []
    for (let x = ROOM.minX; x <= ROOM.maxX; x += CELL) {
      for (let z = ROOM.minZ; z <= ROOM.maxZ; z += CELL) {
        const [cx, cz] = [Math.round(x / CELL) * CELL, Math.round(z / CELL) * CELL]
        if (isFree(cx, cz) && !has(cx, cz)) lost.push(`${cx.toFixed(1)},${cz.toFixed(1)}`)
      }
    }
    expect(lost).toEqual([])
  })

  it('can walk to every station', () => {
    const { has } = floodFrom(SPAWN)
    for (const s of indoors) {
      expect(has(s.zone.x, s.zone.z), `${s.id} zone`).toBe(true)
      expect(has(s.stand.x, s.stand.z), `${s.id} stand`).toBe(true)
    }
  })
})

describe('stations', () => {
  it('offers the station you stand at, and only that one', () => {
    for (const s of indoors) {
      expect(nearestStation(s.zone.x, s.zone.z)).toBe(s.id)
      expect(nearestStation(s.stand.x, s.stand.z)).toBe(s.id)
    }
  })

  it('offers nothing in the middle of the room', () => {
    expect(nearestStation(0, 0.6)).toBeNull()
  })
})

describe('camera', () => {
  it('never leaves the room or enters furniture, from any free spot at any angle', () => {
    const random = seeded(11)
    const inside = (c: { x: number; y: number; z: number }) =>
      c.x > ROOM.minX && c.x < ROOM.maxX && c.z > ROOM.minZ && c.z < ROOM.maxZ && c.y > 0 && c.y < ROOM.height
    let tried = 0
    while (tried < 20_000) {
      const x = ROOM.minX + random() * (ROOM.maxX - ROOM.minX)
      const z = ROOM.minZ + random() * (ROOM.maxZ - ROOM.minZ)
      if (!isFree(x, z)) continue
      tried++
      const yaw = random() * Math.PI * 2
      const pitch = -0.4 + random() * 1.5
      const reach = 1 + random() * 4
      const focus = { x, y: 1.45, z }
      const c = clampCamera(focus, {
        x: x + Math.sin(yaw) * Math.cos(pitch) * reach,
        y: 1.45 + Math.sin(pitch) * reach,
        z: z + Math.cos(yaw) * Math.cos(pitch) * reach,
      })
      if (!inside(c)) throw new Error(`camera outside at ${JSON.stringify(c)}`)
      for (const o of OBSTACLES) {
        const hit = c.y > o.y0 && c.y < o.y1 && Math.abs(c.x - o.x) < o.w / 2 && Math.abs(c.z - o.z) < o.d / 2
        if (hit) throw new Error(`camera inside ${o.name}`)
      }
    }
  })

  it('keeps the full distance when nothing is in the way', () => {
    const want = { x: 0, y: 2.2, z: 2.8 }
    expect(clampCamera({ x: 0, y: 1.45, z: 0 }, want)).toEqual(want)
  })

  it('keeps the close-up cameras inside the room too', () => {
    for (const s of indoors) {
      const [x, y, z] = s.camera.from
      expect(x > ROOM.minX && x < ROOM.maxX && z > ROOM.minZ && z < ROOM.maxZ && y < ROOM.height, s.id).toBe(true)
    }
  })
})
