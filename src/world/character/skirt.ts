/**
 * How a long skirt hangs and swings. Twelve lines of cloth run from the band to the hem, each a chain of points. They follow the hips
 * with a delay, lie over the knees when she kneels or sits, and never let a leg through. Pure numbers in the axes of the room,
 * so that it can be tested without a picture. Villager.tsx turns the bones to match.
 */

export interface SkirtShape {
  columns: number
  rows: number
  /** Half as thick as the leg, with its stocking, above and below the knee. */
  thigh: number
  calf: number
  /** Where the points of each line lie when she stands still: x, y, z, seen from between her feet. */
  joints: readonly (readonly (readonly number[])[])[]
}
/** One leg: hip, knee and ankle, x y z each. */
export type Leg = readonly number[]
export interface Around {
  /** Where the points at the band are now, x y z for each line. They are held. */
  band: ArrayLike<number>
  /** Where every point would hang if she stood still here, x y z each. */
  rest: ArrayLike<number>
  legs: readonly [Leg, Leg]
  /** Which way each line lies from the middle, x and z. */
  out: ArrayLike<number>
  /** 0 for a skirt that keeps the shape it was sewn in, 1 for cloth that only falls. For all of it, or for each line. */
  falls: number | ArrayLike<number>
  /** What blows on it, metres per second squared. */
  wind: readonly [number, number]
  /** The top of the bench behind her, and a point of its edge with the way she faces. Cloth behind that edge lies on it. */
  seat?: { y: number; x: number; z: number; ahead: readonly [number, number] }
}

export interface Skirt {
  shape: SkirtShape
  /** x y z of every point, line by line, the held one first. */
  at: Float64Array
  before: Float64Array
  long: Float64Array
  /** To the same point of the next line. */
  wide: Float64Array
}

const STEP = 1 / 60
/** So far from the leg lies the middle of the cloth: its own thickness, and the folds. */
const AIR = 0.028
const FLOOR = 0.025
/** Metres per second. The hem of somebody who walks is slower than that. */
const FAST = 2.4

export function newSkirt(shape: SkirtShape, rest: ArrayLike<number>): Skirt {
  const n = shape.columns * (shape.rows + 1)
  const s: Skirt = { shape, at: Float64Array.from(rest), before: Float64Array.from(rest), long: new Float64Array(n), wide: new Float64Array(n) }
  const flat = shape.joints.flat()
  const between = (a: number, b: number) => Math.hypot(flat[a]![0]! - flat[b]![0]!, flat[a]![1]! - flat[b]![1]!, flat[a]![2]! - flat[b]![2]!)
  const deep = shape.rows + 1
  for (let c = 0; c < shape.columns; c++)
    for (let k = 0; k < deep; k++) {
      const i = c * deep + k
      s.long[i] = k ? between(i, i - 1) : 0
      s.wide[i] = between(i, ((c + 1) % shape.columns) * deep + k)
    }
  return s
}

const SMOOTH = (v: number, from: number, to: number): number => { const t = Math.max(0, Math.min(1, (v - from) / (to - from))); return t * t * (3 - 2 * t) }
/** The line behind her calves, along which the back of her skirt hangs down. What lies behind that line lies on the bench. */
export function benchUnder(shape: SkirtShape, [l, r]: Around['legs'], y: number, yaw: number): NonNullable<Around['seat']> {
  const ahead = [-Math.sin(yaw), -Math.cos(yaw)] as const
  const back = shape.calf + AIR + 0.02
  // Where the calves are farther back, the cloth is as well: a foot may be drawn in under the bench.
  const at = [l, r].map((leg) => [(leg[3]! + leg[6]!) / 2, (leg[5]! + leg[8]!) / 2] as const)
  const [x, z] = [(at[0]![0] + at[1]![0]) / 2, (at[0]![1] + at[1]![1]) / 2]
  return { y, x: x - ahead[0] * back, z: z - ahead[1] * back, ahead }
}
/**
 * Where a line of the cloth lies when she sits, written into `goal` as x y z of every point. What hung before her lies over her thighs and
 * comes down in front of her shins. What hung behind her she sits on: it comes forward on the bench, and hangs down before its edge.
 */
export function seated(s: Skirt, a: Around, seat: NonNullable<Around['seat']>, middle: { x: number; z: number }, c: number, goal: Float64Array): void {
  const { shape, long } = s
  const deep = shape.rows + 1
  const [ax, az] = seat.ahead
  const front = a.out[c * 2]! * ax + a.out[c * 2 + 1]! * az
  const [bx, by, bz] = [a.band[c * 3]!, a.band[c * 3 + 1]!, a.band[c * 3 + 2]!]
  const aside = (bx - middle.x) * -az + (bz - middle.z) * ax
  const [l, r] = a.legs
  const knee = [(l[3]! + r[3]!) / 2, (l[4]! + r[4]!) / 2 + shape.thigh + 0.034, (l[5]! + r[5]!) / 2] as const
  // As far ahead as her knees, and a hand's breadth beyond.
  const beyond = (knee[0] - bx) * ax + (knee[2] - bz) * az + shape.calf + 0.05
  const over = front >= 0.35
  const edge = (seat.x - bx) * ax + (seat.z - bz) * az + 0.015
  const ahead = over ? beyond : edge + (beyond - edge) * SMOOTH(front, -0.6, 0.45)
  // Two corners: where the line meets the bench, and where it turns down. In front there is only the second.
  const down = over ? 0 : Math.max(0, by - seat.y - 0.02)
  const drop = over ? by - knee[1] : 0
  const along = Math.hypot(ahead, drop)
  let gone = 0
  for (let k = 1; k < deep; k++) {
    gone += long[c * deep + k]!
    const first = Math.min(down, gone)
    const share = Math.min(1, Math.max(0, gone - down) / along)
    const wide = aside * 0.5 * share
    const i = k * 3
    goal[i] = bx + ax * ahead * share - az * wide
    goal[i + 1] = Math.max(FLOOR, by - first - drop * share - Math.max(0, gone - down - along))
    goal[i + 2] = bz + az * ahead * share + ax * wide
  }
}

/** She was put somewhere else: the cloth hangs there as if she had always stood there. */
export function hangStill(s: Skirt, rest: ArrayLike<number>): void {
  s.at.set(rest)
  s.before.set(rest)
}

/** Moves on by `dt` seconds. In small steps, so that a slow picture does not make it swing wider. */
export function swing(s: Skirt, a: Around, dt: number): void {
  const steps = Math.max(1, Math.min(6, Math.round(dt / STEP)))
  const h = Math.min(dt, 0.1) / steps
  for (let i = 0; i < steps; i++) step(s, a, h)
}

function step(s: Skirt, a: Around, h: number): void {
  const { at, before, shape } = s
  const deep = shape.rows + 1
  const drag = Math.exp(-3.6 * h)
  const fallsAt = (c: number): number => (typeof a.falls === 'number' ? a.falls : a.falls[c]!)
  let most = 0
  for (let c = 0; c < shape.columns; c++) {
    const falls = fallsAt(c)
    most = Math.max(most, falls)
    const keeps = 60 * (1 - falls)
    const heavy = 9.8 * falls
    for (let k = 0; k < deep; k++) {
      const i = (c * deep + k) * 3
      if (k === 0) {
        for (let d = 0; d < 3; d++) {
          at[i + d] = a.band[c * 3 + d]!
          before[i + d] = at[i + d]!
        }
        continue
      }
      // The hem moves more freely than the hips.
      const free = k / shape.rows
      const pull = [keeps * (1.6 - free) * (a.rest[i]! - at[i]!) + a.wind[0] * free, keeps * (1.6 - free) * (a.rest[i + 1]! - at[i + 1]!) - heavy, keeps * (1.6 - free) * (a.rest[i + 2]! - at[i + 2]!) + a.wind[1] * free]
      for (let d = 0; d < 3; d++) {
        const now = at[i + d]!
        // A thigh that comes up fast pushes the cloth, but does not throw it.
        at[i + d] = now + Math.max(-FAST * h, Math.min(FAST * h, (now - before[i + d]!) * drag)) + pull[d]! * h * h
        before[i + d] = now
      }
    }
  }
  for (let round = 0; round < 6; round++) {
    joined(s, 0.93 - 0.6 * most)
    for (let c = 0; c < shape.columns; c++) {
      const way = [a.out[c * 2]!, a.out[c * 2 + 1]!] as const
      for (let k = 1; k < deep; k++) {
        const i = (c * deep + k) * 3
        for (const leg of a.legs) {
          clear(at, i, leg, 0, shape.thigh + AIR, way)
          clear(at, i, leg, 3, shape.calf + AIR, way)
          // Between two points as well: a knee is narrower than a line is long.
          halfway(at, i, leg, 0, shape.thigh + AIR, way, k > 1)
          halfway(at, i, leg, 3, shape.calf + AIR, way, k > 1)
        }
        if (a.seat && way[0] * a.seat.ahead[0] + way[1] * a.seat.ahead[1] < 0.35) {
          const { y, x, z, ahead } = a.seat
          const behind = -((at[i]! - x) * ahead[0] + (at[i + 2]! - z) * ahead[1])
          const under = y + 0.012 - at[i + 1]!
          // What is only just inside the bench lies on it. What hangs far below its top hangs before it.
          if (behind > 0 && under > 0) {
            if (under < 0.1) at[i + 1] = y + 0.012
            else {
              at[i] = at[i]! + ahead[0] * behind
              at[i + 2] = at[i + 2]! + ahead[1] * behind
            }
          }
        }
        if (at[i + 1]! < FLOOR) {
          at[i + 1] = FLOOR
          // On the ground it drags.
          before[i] = before[i]! + (at[i]! - before[i]!) * 0.5
          before[i + 2] = before[i + 2]! + (at[i + 2]! - before[i + 2]!) * 0.5
        }
      }
    }
  }
}

/** Cloth does not stretch: each point keeps its distance to the one above it, and gives way to its neighbours only a little. */
function joined({ at, long, wide, shape }: Skirt, stiff: number): void {
  const deep = shape.rows + 1
  // Wool as heavy as this does not fold back on itself, unless it lies on the ground: every second point keeps its distance as well.
  for (let c = 0; c < shape.columns; c++)
    for (let k = 2; k < deep; k++) {
      const i = (c * deep + k) * 3
      const u = i - 6
      const [dx, dy, dz] = [at[i]! - at[u]!, at[i + 1]! - at[u + 1]!, at[i + 2]! - at[u + 2]!]
      const far = Math.hypot(dx, dy, dz)
      const least = (long[c * deep + k]! + long[c * deep + k - 1]!) * stiff
      if (far >= least) continue
      // Folded flat there is no way to push it apart, so it goes down, where it would fall.
      const [wx, wy, wz] = far > 0.02 ? [dx / far, dy / far, dz / far] : [0, -1, 0]
      const by_ = (least - far) * 0.5
      at[i] = at[i]! + wx * by_
      at[i + 1] = at[i + 1]! + wy * by_ - (dy > 0 ? by_ : 0)
      at[i + 2] = at[i + 2]! + wz * by_
    }
  for (let k = 1; k < deep; k++)
    for (let c = 0; c < shape.columns; c++) {
      const i = c * deep + k
      const j = ((c + 1) % shape.columns) * deep + k
      const [dx, dy, dz] = [at[j * 3]! - at[i * 3]!, at[j * 3 + 1]! - at[i * 3 + 1]!, at[j * 3 + 2]! - at[i * 3 + 2]!]
      const far = Math.hypot(dx, dy, dz) || 1e-6
      const most = wide[i]! * 1.35
      const least = wide[i]! * 0.35
      const off = far > most ? (far - most) / far : far < least ? (far - least) / far : 0
      if (!off) continue
      const half = off * 0.5
      at[i * 3] = at[i * 3]! + dx * half
      at[i * 3 + 1] = at[i * 3 + 1]! + dy * half
      at[i * 3 + 2] = at[i * 3 + 2]! + dz * half
      at[j * 3] = at[j * 3]! - dx * half
      at[j * 3 + 1] = at[j * 3 + 1]! - dy * half
      at[j * 3 + 2] = at[j * 3 + 2]! - dz * half
    }
  for (let c = 0; c < shape.columns; c++)
    for (let k = 1; k < deep; k++) {
      const i = (c * deep + k) * 3
      const u = i - 3
      const [dx, dy, dz] = [at[i]! - at[u]!, at[i + 1]! - at[u + 1]!, at[i + 2]! - at[u + 2]!]
      const far = Math.hypot(dx, dy, dz) || 1e-6
      const off = (far - long[c * deep + k]!) / far
      // The upper one is held by all that hangs above it.
      const up = k > 1 ? 0.3 : 0
      at[u] = at[u]! + dx * off * up
      at[u + 1] = at[u + 1]! + dy * off * up
      at[u + 2] = at[u + 2]! + dz * off * up
      at[i] = at[i]! - dx * off * (1 - up)
      at[i + 1] = at[i + 1]! - dy * off * (1 - up)
      at[i + 2] = at[i + 2]! - dz * off * (1 - up)
    }
}

/** How far a point has to move so that it lies outside this part of the leg. Always outward, or a fast leg would come out behind the cloth. */
const by = [0, 0, 0]
function needs(x: number, y: number, z: number, leg: Leg, from: number, r: number, way: readonly [number, number]): boolean {
  const [ax, ay, az] = [leg[from]!, leg[from + 1]!, leg[from + 2]!]
  const [bx, by_, bz] = [leg[from + 3]! - ax, leg[from + 4]! - ay, leg[from + 5]! - az]
  const t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by_ + (z - az) * bz) / (bx * bx + by_ * by_ + bz * bz || 1e-6)))
  let [dx, dy, dz] = [x - ax - bx * t, y - ay - by_ * t, z - az - bz * t]
  // Where it leaves the hip a leg is part of the body, and the skirt was sewn round that.
  if (from === 0) r *= 0.3 + 0.7 * Math.min(1, t / 0.45)
  const far = Math.hypot(dx, dy, dz)
  const outward = dx * way[0] + dz * way[1] + Math.max(0, dy) * 0.8
  if (far >= r && outward > -0.02) return false
  // Behind the leg, seen from where the cloth should be: only what is close to it has slipped through.
  if (far >= r * 1.9) return false
  if (outward < 0) {
    const back = -outward + 0.004
    dx += way[0] * back
    dz += way[1] * back
  }
  const long = Math.hypot(dx, dy, dz) || 1e-6
  by[0] = ax + bx * t + (dx / long) * r - x
  by[1] = ay + by_ * t + (dy / long) * r - y
  by[2] = az + bz * t + (dz / long) * r - z
  return true
}
function clear(at: Float64Array, i: number, leg: Leg, from: number, r: number, way: readonly [number, number]): void {
  if (!needs(at[i]!, at[i + 1]!, at[i + 2]!, leg, from, r, way)) return
  for (let d = 0; d < 3; d++) at[i + d] = at[i + d]! + by[d]!
}
function halfway(at: Float64Array, i: number, leg: Leg, from: number, r: number, way: readonly [number, number], both: boolean): void {
  const u = i - 3
  if (!needs((at[i]! + at[u]!) / 2, (at[i + 1]! + at[u + 1]!) / 2, (at[i + 2]! + at[u + 2]!) / 2, leg, from, r, way)) return
  for (let d = 0; d < 3; d++) {
    at[i + d] = at[i + d]! + by[d]! * (both ? 1 : 1.6)
    if (both) at[u + d] = at[u + d]! + by[d]!
  }
}

/** How deep the deepest point of the cloth, or the middle between two, lies inside a leg. The tests look at it. */
export function inLegs(s: Skirt, legs: readonly [Leg, Leg]): number {
  const { at, shape } = s
  const deep = shape.rows + 1
  let worst = 0
  for (let c = 0; c < shape.columns; c++)
    for (let k = 1; k < deep; k++)
      for (const half of [0, 0.5]) {
        const i = (c * deep + k) * 3
        const p = [0, 1, 2].map((d) => at[i + d]! * (1 - half) + at[i - 3 + d]! * half)
        for (const leg of legs)
          for (const [from, r] of [[0, shape.thigh], [3, shape.calf]] as const) {
            const a = leg.slice(from, from + 3)
            const b = [0, 1, 2].map((d) => leg[from + 3 + d]! - a[d]!)
            const t = Math.max(0, Math.min(1, [0, 1, 2].reduce((n, d) => n + (p[d]! - a[d]!) * b[d]!, 0) / (b[0]! ** 2 + b[1]! ** 2 + b[2]! ** 2 || 1e-6)))
            worst = Math.max(worst, r * (from === 0 ? 0.3 + 0.7 * Math.min(1, t / 0.45) : 1) - Math.hypot(...[0, 1, 2].map((d) => p[d]! - a[d]! - b[d]! * t)))
          }
      }
  return worst
}
