import { HANGING, type Obstacle, OBSTACLES, PLAYER_RADIUS, ROOM, STATION_REACH, STATIONS, type StationId } from './layout'

export interface Spot {
  x: number
  z: number
}
export interface Point {
  x: number
  y: number
  z: number
}

const TINY = 1e-6
const CAMERA_MARGIN = 0.18
/** Obstacles that hang higher than this can be walked under. */
const HEAD_HEIGHT = 1.7

/** Something long and thin, or round: a rope, a wall at an angle, a well. Nobody comes nearer to its middle line than `r`. */
export interface Rail {
  ax: number
  az: number
  bx: number
  bz: number
  r: number
}

/** A place to walk in: how far it goes, what stands there, and where the camera may be. */
export interface Area {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  solid: readonly Obstacle[]
  rails: readonly Rail[]
  camera: { minX: number; maxX: number; minZ: number; maxZ: number; low: number; high: number; solid: readonly Obstacle[] }
}

export const WORKSHOP: Area = {
  bounds: ROOM,
  solid: OBSTACLES.filter((o) => o.y0 < HEAD_HEIGHT && o.name !== 'chimney'),
  rails: [],
  camera: { minX: ROOM.minX + CAMERA_MARGIN, maxX: ROOM.maxX - CAMERA_MARGIN, minZ: ROOM.minZ + CAMERA_MARGIN, maxZ: ROOM.maxZ - CAMERA_MARGIN, low: 0.25, high: ROOM.height - 0.3, solid: [...OBSTACLES, ...HANGING] },
}

const inside = (x: number, z: number, { minX, maxX, minZ, maxZ }: Area['bounds']): boolean =>
  x >= minX + PLAYER_RADIUS - TINY && x <= maxX - PLAYER_RADIUS + TINY && z >= minZ + PLAYER_RADIUS - TINY && z <= maxZ - PLAYER_RADIUS + TINY

const clampTo = (v: number, half: number): number => Math.max(-half, Math.min(half, v))

/** How far along a rail the nearest point lies, 0 to 1. */
const along = (o: Rail, x: number, z: number): number => {
  const [ux, uz] = [o.bx - o.ax, o.bz - o.az]
  const long = ux * ux + uz * uz
  return long < TINY ? 0 : Math.max(0, Math.min(1, ((x - o.ax) * ux + (z - o.az) * uz) / long))
}

/** True when the player can stand here. */
export function isFree(x: number, z: number, area: Area = WORKSHOP): boolean {
  if (!inside(x, z, area.bounds)) return false
  return (
    area.solid.every((o) => {
      const dx = x - o.x - clampTo(x - o.x, o.w / 2)
      const dz = z - o.z - clampTo(z - o.z, o.d / 2)
      return dx * dx + dz * dz >= (PLAYER_RADIUS - TINY) ** 2
    }) &&
    area.rails.every((o) => {
      const t = along(o, x, z)
      return Math.hypot(x - o.ax - (o.bx - o.ax) * t, z - o.az - (o.bz - o.az) * t) >= PLAYER_RADIUS + o.r - TINY
    })
  )
}

function pushOut(x: number, z: number, { bounds, solid, rails }: Area): Spot {
  for (let round = 0; round < 4; round++) {
    let moved = false
    const push = (cx: number, cz: number, keep: number) => {
      const dx = x - cx
      const dz = z - cz
      const gap = Math.hypot(dx, dz)
      if (gap >= keep || gap === 0) return
      x = cx + (dx / gap) * keep
      z = cz + (dz / gap) * keep
      moved = true
    }
    for (const o of solid) push(o.x + clampTo(x - o.x, o.w / 2), o.z + clampTo(z - o.z, o.d / 2), PLAYER_RADIUS)
    for (const o of rails) {
      const t = along(o, x, z)
      push(o.ax + (o.bx - o.ax) * t, o.az + (o.bz - o.az) * t, PLAYER_RADIUS + o.r)
    }
    x = Math.max(bounds.minX + PLAYER_RADIUS, Math.min(bounds.maxX - PLAYER_RADIUS, x))
    z = Math.max(bounds.minZ + PLAYER_RADIUS, Math.min(bounds.maxZ - PLAYER_RADIUS, z))
    if (!moved) break
  }
  return { x, z }
}

/** Walks from a free spot, sliding along whatever is in the way. Always returns a free spot. */
export function movePlayer(from: Spot, dx: number, dz: number, area: Area = WORKSHOP): Spot {
  const pieces = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12))
  let p: Spot = { x: from.x, z: from.z }
  for (let i = 0; i < pieces; i++) {
    const next = pushOut(p.x + dx / pieces, p.z + dz / pieces, area)
    if (!isFree(next.x, next.z, area)) break
    p = next
  }
  return p
}

/** The free spot closest to where someone would stand inside a wall or a table, or null if there is none near. */
export function settle(x: number, z: number, area: Area = WORKSHOP): Spot | null {
  for (let far = 0; far <= 1.6; far += 0.05)
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2
      const p = { x: x + Math.cos(a) * far, z: z + Math.sin(a) * far }
      if (isFree(p.x, p.z, area)) return p
      if (far === 0) break
    }
  return null
}

export function nearestStation(x: number, z: number): StationId | null {
  let best: StationId | null = null
  let bestGap = STATION_REACH
  for (const s of Object.values(STATIONS)) {
    // The working spot counts too, so stepping back and changing your mind is easy.
    const gap = Math.min(Math.hypot(x - s.zone.x, z - s.zone.z), Math.hypot(x - s.stand.x, z - s.stand.z))
    if (gap < bestGap) {
      best = s.id
      bestGap = gap
    }
  }
  return best
}

/** Share of the way from `a` to `b` before entering the box, or 1 if it is never entered. */
function firstHit(a: Point, b: Point, min: Point, max: Point): number {
  let near = 0
  let far = 1
  for (const axis of ['x', 'y', 'z'] as const) {
    const run = b[axis] - a[axis]
    if (Math.abs(run) < TINY) {
      if (a[axis] <= min[axis] || a[axis] >= max[axis]) return 1
      continue
    }
    const t0 = (min[axis] - a[axis]) / run
    const t1 = (max[axis] - a[axis]) / run
    near = Math.max(near, Math.min(t0, t1))
    far = Math.min(far, Math.max(t0, t1))
    if (near >= far) return 1
  }
  return near
}

/** Pulls the camera in toward `focus` until nothing solid is between them. */
export function clampCamera(focus: Point, want: Point, { camera }: Area = WORKSHOP): Point {
  let t = 1
  const limits: [keyof Point, number, number][] = [
    ['x', camera.minX, camera.maxX],
    ['y', camera.low, camera.high],
    ['z', camera.minZ, camera.maxZ],
  ]
  for (const [axis, low, high] of limits) {
    const run = want[axis] - focus[axis]
    if (want[axis] < low) t = Math.min(t, (low - focus[axis]) / run)
    if (want[axis] > high) t = Math.min(t, (high - focus[axis]) / run)
  }
  for (const o of camera.solid) {
    const m = CAMERA_MARGIN
    t = Math.min(
      t,
      firstHit(
        focus,
        want,
        { x: o.x - o.w / 2 - m, y: o.y0 - m, z: o.z - o.d / 2 - m },
        { x: o.x + o.w / 2 + m, y: o.y1 + m, z: o.z + o.d / 2 + m },
      ),
    )
  }
  if (t >= 1) return want
  return { x: focus.x + (want.x - focus.x) * t, y: focus.y + (want.y - focus.y) * t, z: focus.z + (want.z - focus.z) * t }
}
