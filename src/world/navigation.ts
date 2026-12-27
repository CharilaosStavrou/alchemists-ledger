import { HANGING, OBSTACLES, PLAYER_RADIUS, ROOM, STATION_REACH, STATIONS, type StationId } from './layout'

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

const solid = OBSTACLES.filter((o) => o.y0 < HEAD_HEIGHT && o.name !== 'chimney')

const inside = (x: number, z: number): boolean =>
  x >= ROOM.minX + PLAYER_RADIUS - TINY && x <= ROOM.maxX - PLAYER_RADIUS + TINY && z >= ROOM.minZ + PLAYER_RADIUS - TINY && z <= ROOM.maxZ - PLAYER_RADIUS + TINY

const clampTo = (v: number, half: number): number => Math.max(-half, Math.min(half, v))

/** True when the player can stand here. */
export function isFree(x: number, z: number): boolean {
  if (!inside(x, z)) return false
  return solid.every((o) => {
    const dx = x - o.x - clampTo(x - o.x, o.w / 2)
    const dz = z - o.z - clampTo(z - o.z, o.d / 2)
    return dx * dx + dz * dz >= (PLAYER_RADIUS - TINY) ** 2
  })
}

function pushOut(x: number, z: number): Spot {
  for (let round = 0; round < 4; round++) {
    let moved = false
    for (const o of solid) {
      const lx = x - o.x
      const lz = z - o.z
      const cx = clampTo(lx, o.w / 2)
      const cz = clampTo(lz, o.d / 2)
      const dx = lx - cx
      const dz = lz - cz
      const gap = Math.hypot(dx, dz)
      if (gap >= PLAYER_RADIUS || gap === 0) continue
      x = o.x + cx + (dx / gap) * PLAYER_RADIUS
      z = o.z + cz + (dz / gap) * PLAYER_RADIUS
      moved = true
    }
    x = Math.max(ROOM.minX + PLAYER_RADIUS, Math.min(ROOM.maxX - PLAYER_RADIUS, x))
    z = Math.max(ROOM.minZ + PLAYER_RADIUS, Math.min(ROOM.maxZ - PLAYER_RADIUS, z))
    if (!moved) break
  }
  return { x, z }
}

/** Walks from a free spot, sliding along whatever is in the way. Always returns a free spot. */
export function movePlayer(from: Spot, dx: number, dz: number): Spot {
  const pieces = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12))
  let p: Spot = { x: from.x, z: from.z }
  for (let i = 0; i < pieces; i++) {
    const next = pushOut(p.x + dx / pieces, p.z + dz / pieces)
    if (!isFree(next.x, next.z)) break
    p = next
  }
  return p
}

/** The free spot closest to where someone would stand inside a wall or a table, or null if there is none near. */
export function settle(x: number, z: number): Spot | null {
  for (let far = 0; far <= 1.6; far += 0.05)
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2
      const p = { x: x + Math.cos(a) * far, z: z + Math.sin(a) * far }
      if (isFree(p.x, p.z)) return p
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
export function clampCamera(focus: Point, want: Point): Point {
  let t = 1
  const limits: [keyof Point, number, number][] = [
    ['x', ROOM.minX + CAMERA_MARGIN, ROOM.maxX - CAMERA_MARGIN],
    ['y', 0.25, ROOM.height - 0.3],
    ['z', ROOM.minZ + CAMERA_MARGIN, ROOM.maxZ - CAMERA_MARGIN],
  ]
  for (const [axis, low, high] of limits) {
    const run = want[axis] - focus[axis]
    if (want[axis] < low) t = Math.min(t, (low - focus[axis]) / run)
    if (want[axis] > high) t = Math.min(t, (high - focus[axis]) / run)
  }
  for (const o of [...OBSTACLES, ...HANGING]) {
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
