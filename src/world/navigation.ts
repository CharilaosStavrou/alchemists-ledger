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

/** A place to walk in: how far it goes, what stands there, and where the camera may be. `near` are posts, signs and edges of roofs: too thin to be in the way, but large in the picture when they are close to the lens. */
export interface Area {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  solid: readonly Obstacle[]
  rails: readonly Rail[]
  camera: { minX: number; maxX: number; minZ: number; maxZ: number; low: number; high: number; solid: readonly Obstacle[]; near?: readonly Obstacle[] }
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
    if (s.outside) continue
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

/** Nothing of `near` may stand closer to the lens than this, anywhere in the picture. */
export const CLEAR = 1.0
/** Half the width and height of what the lens sees, one metre ahead. A little more than the real picture, for wide windows. */
const VIEW = { side: 0.98, up: 0.53 } as const
const RAYS: readonly (readonly [number, number])[] = Array.from({ length: 11 * 5 }, (_, i) => [((i % 11) / 5 - 1) * VIEW.side, (Math.floor(i / 11) / 2 - 1) * VIEW.up])

/** How far ahead the nearest of `near` is, in the picture that one gets from `eye` looking at `to`. Beyond CLEAR it does not matter. */
export function clearAhead(eye: Point, to: Point, near: readonly Obstacle[]): number {
  const [fx, fy, fz] = [to.x - eye.x, to.y - eye.y, to.z - eye.z]
  const far = Math.hypot(fx, fy, fz) || 1
  const [x, y, z] = [fx / far, fy / far, fz / far]
  const flat = Math.hypot(x, z) || 1
  // Right and up, as the lens has them.
  const [rx, rz] = [-z / flat, x / flat]
  const [ux, uy, uz] = [-x * y / flat, flat, -z * y / flat]
  let least = CLEAR
  for (const o of near) {
    if (Math.abs(o.x - eye.x) > o.w / 2 + 1.6 || Math.abs(o.z - eye.z) > o.d / 2 + 1.6) continue
    const min = { x: o.x - o.w / 2, y: o.y0, z: o.z - o.d / 2 }
    const max = { x: o.x + o.w / 2, y: o.y1, z: o.z + o.d / 2 }
    for (const [a, b] of RAYS) {
      const end = { x: eye.x + (x + rx * a + ux * b) * CLEAR, y: eye.y + (y + uy * b) * CLEAR, z: eye.z + (z + rz * a + uz * b) * CLEAR }
      least = Math.min(least, firstHit(eye, end, min, max) * CLEAR)
    }
  }
  return least
}

const behind = (focus: Point, yaw: number, pitch: number, r: number): Point => ({ x: focus.x + Math.sin(yaw) * Math.cos(pitch) * r, y: focus.y + Math.sin(pitch) * r, z: focus.z + Math.cos(yaw) * Math.cos(pitch) * r })
/** To which sides the camera may step when something stands before the lens, in radians. */
const ASIDE = [0, 0.2, -0.2, 0.42, -0.42, 0.7, -0.7, 1.05, -1.05] as const

/**
 * Where the camera stands behind him: as far off as `most` and the walls allow, and so that no post and no sign stands before
 * the lens. It comes closer for that, and only if this does not help it steps a little aside. `wall` is how far it could go before something solid.
 */
export function clearView(focus: Point, yaw: number, pitch: number, most: number, area: Area): { aside: number; reach: number; wall: number } {
  const { near } = area.camera
  let best = { aside: 0, reach: most, wall: most }
  let most_ = -1
  for (const aside of ASIDE) {
    const free = clampCamera(focus, behind(focus, yaw + aside, pitch, most), area)
    const wall = Math.hypot(free.x - focus.x, free.y - focus.y, free.z - focus.z)
    if (!near) return { aside, reach: wall, wall }
    for (let reach = wall; reach > Math.min(0.7, wall - 0.01); reach -= 0.13) {
      const ahead = clearAhead(behind(focus, yaw + aside, pitch, reach), focus, near)
      const good = (ahead / CLEAR) * 3 + Math.min(reach, 1.4) - Math.abs(aside) * 0.3
      if (good > most_) [best, most_] = [{ aside, reach, wall }, good]
      if (ahead >= CLEAR) {
        if (reach > 1) return { aside, reach, wall }
        break
      }
    }
  }
  return best
}
