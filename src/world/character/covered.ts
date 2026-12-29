/**
 * What lies well below something else is not drawn. So a fold of a robe can never come through the apron or the cloak above it, however he
 * walks, and there is less to draw. Everything is said in the pose in which he was modelled: as an angle round him, a height, and how far out.
 */
import shapes from './wear.json'

const { axis } = shapes
const [ROUND, HIGH] = [96, 100]
const TALL = 2
/** One layer of cloth round him: how far out it lies in each direction and at each height, or 0 where there is none. */
export type Cover = Float32Array

const cellOf = (x: number, y: number, z: number): number => {
  const i = Math.min(ROUND - 1, Math.floor((Math.atan2(x, z - axis) / (2 * Math.PI) + 0.5) * ROUND))
  return Math.max(0, Math.min(HIGH - 1, Math.floor((y / TALL) * HIGH))) * ROUND + i
}

/** Lays the points of one piece into a cover. Sleeves cover nothing, because they are never where they were. */
export function lay(into: Cover, at: Float32Array, arms: Uint8Array): void {
  for (let i = 0; i < at.length; i += 3) {
    if (arms[i / 3]) continue
    const c = cellOf(at[i]!, at[i + 1]!, at[i + 2]!)
    into[c] = Math.max(into[c]!, Math.hypot(at[i]!, at[i + 2]! - axis))
  }
}
export const newCover = (): Cover => new Float32Array(ROUND * HIGH)

export interface Rim {
  /** So far from its edge something below may still be seen: round him in radians, and below its upper and above its lower edge in metres. */
  aside: number
  top: number
  bottom: number
}
/** Where a cover hides what is below it: everywhere but near its edges. */
export function deep(cover: Cover, { aside, top, bottom }: Rim): Cover {
  // The points of a wide piece lie farther apart than the cells: up to nine centimetres one above the other, and a hand's breadth beside each other.
  const full = Float32Array.from(cover)
  const bridge = (at: (k: number) => number, long: number, widest: number, round: boolean) => {
    let last = -1
    for (let k = 0; k < (round ? long * 2 : long); k++) {
      const v = full[at(k % long)]!
      if (!v) continue
      if (last >= 0 && k - last > 1 && k - last <= widest + 1) for (let n = last + 1; n < k; n++) full[at(n % long)] = Math.max(v, full[at(last % long)]!)
      last = k
    }
  }
  for (let i = 0; i < ROUND; i++) bridge((j) => j * ROUND + i, HIGH, 4, false)
  for (let j = 0; j < HIGH; j++) bridge((i) => j * ROUND + i, ROUND, 2, true)
  const out = newCover()
  const [n, up, down] = [Math.round((aside / (2 * Math.PI)) * ROUND), Math.round((top / TALL) * HIGH), Math.round((bottom / TALL) * HIGH)]
  for (let j = 0; j < HIGH; j++)
    for (let i = 0; i < ROUND; i++) {
      let least = full[j * ROUND + i]!
      for (let k = -down; k <= up && least; k++) least = j + k < 0 || j + k >= HIGH ? 0 : Math.min(least, full[(j + k) * ROUND + i]! ? least : 0)
      for (let k = -n; k <= n && least; k++) if (!full[j * ROUND + ((i + k + ROUND) % ROUND)]) least = 0
      out[j * ROUND + i] = least
    }
  return out
}

/** One cover where this holds, for an angle round him and a height, and another one everywhere else. */
export const joined = (here: Cover, elsewhere: Cover, holds: (a: number, y: number) => boolean): Cover => here.map((v, c) => (holds((((c % ROUND) + 0.5) / ROUND - 0.5) * 2 * Math.PI, (Math.floor(c / ROUND) + 0.5) * (TALL / HIGH)) ? v : elsewhere[c]!))

/** Marks every point of a piece that lies below one of these covers. A knot may stand out by as much as `proud`, and is still below. */
export function hiddenBelow(covers: readonly Cover[], at: Float32Array, arms: Uint8Array, proud = 0.03): Uint8Array | null {
  if (!covers.length) return null
  const out = new Uint8Array(at.length / 3)
  let any = false
  for (let i = 0; i < out.length; i++) {
    if (arms[i]) continue
    const [x, y, z] = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!]
    const c = cellOf(x, y, z)
    const far = Math.hypot(x, z - axis)
    if (covers.some((cover) => cover[c]! > 0 && far < cover[c]! + proud)) {
      out[i] = 1
      any = true
    }
  }
  return any ? out : null
}

/** Which bones move each point: four of them, and how much each. */
export interface Hold {
  bones: Uint8Array
  much: Float32Array
}
/** From this height down something that hangs over a robe goes wherever the robe goes, and from this one up it has its own way. */
const GOES = { along: 0.92, alone: 1.12 } as const

/**
 * How a robe moves, for every direction and height. What hangs over it moves in the same way, or the one would come through the other
 * at every step. Sleeves are left out.
 */
export function ways(at: Float32Array, arms: Uint8Array, { bones, much }: Hold): Map<number, Cover> {
  const [grids, all] = [new Map<number, Cover>(), newCover()]
  for (let i = 0; i < arms.length; i++) {
    const y = at[i * 3 + 1]!
    if (arms[i] || y > GOES.alone + 0.1) continue
    const c = cellOf(at[i * 3]!, y, at[i * 3 + 2]!)
    all[c] = all[c]! + 1
    for (let k = 0; k < 4; k++) {
      const w = much[i * 4 + k]!
      if (w < 0.004) continue
      const b = bones[i * 4 + k]!
      let g = grids.get(b)
      if (!g) grids.set(b, (g = newCover()))
      g[c] = g[c]! + w
    }
  }
  // Every cell takes something from the ones beside it, again and again, until none is empty and no step is left between two of them.
  for (let round = 0; round < 7; round++) {
    const soft = (g: Cover): Cover => {
      const out = newCover()
      for (let j = 0; j < HIGH; j++)
        for (let i = 0; i < ROUND; i++) {
          const v = (jj: number, ii: number) => (jj < 0 || jj >= HIGH ? 0 : g[jj * ROUND + ((ii + ROUND) % ROUND)]!)
          out[j * ROUND + i] = 0.4 * v(j, i) + 0.15 * (v(j - 1, i) + v(j + 1, i) + v(j, i - 1) + v(j, i + 1))
        }
      return out
    }
    for (const [b, g] of grids) grids.set(b, soft(g))
    all.set(soft(all))
  }
  for (const g of grids.values()) for (let c = 0; c < g.length; c++) g[c] = all[c]! > 1e-5 ? g[c]! / all[c]! : 0
  return grids
}

/** Lets a piece that hangs over a robe move as the robe does. Reads how it was cut from `own`, and writes into `out`. */
export function goAlong(at: Float32Array, arms: Uint8Array, robe: ReadonlyMap<number, Cover>, own: Hold, out: Hold): void {
  out.bones.set(own.bones)
  out.much.set(own.much)
  const sum = new Map<number, number>()
  for (let i = 0; i < arms.length; i++) {
    const [x, y, z] = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!]
    if (arms[i] || y >= GOES.alone) continue
    const t = Math.min(1, (GOES.alone - y) / (GOES.alone - GOES.along))
    const share = t * t * (3 - 2 * t)
    sum.clear()
    for (let k = 0; k < 4; k++) if (own.much[i * 4 + k]! > 0) sum.set(own.bones[i * 4 + k]!, (sum.get(own.bones[i * 4 + k]!) ?? 0) + own.much[i * 4 + k]! * (1 - share))
    const [u, v] = [(Math.atan2(x, z - axis) / (2 * Math.PI) + 0.5) * ROUND - 0.5, Math.max(0, Math.min(HIGH - 1.001, (y / TALL) * HIGH - 0.5))]
    const [i0, j0] = [Math.floor(u), Math.floor(v)]
    const [a, b] = [u - i0, v - j0]
    for (const [bone, g] of robe) {
      const g_ = (j: number, n: number) => g[j * ROUND + ((n + ROUND) % ROUND)]!
      const w = (g_(j0, i0) * (1 - a) + g_(j0, i0 + 1) * a) * (1 - b) + (g_(j0 + 1, i0) * (1 - a) + g_(j0 + 1, i0 + 1) * a) * b
      if (w > 0.002) sum.set(bone, (sum.get(bone) ?? 0) + w * share)
    }
    const most = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4)
    const total = most.reduce((n, [, w]) => n + w, 0)
    for (let k = 0; k < 4; k++) {
      out.bones[i * 4 + k] = most[k]?.[0] ?? 0
      out.much[i * 4 + k] = (most[k]?.[1] ?? 0) / total
    }
  }
}

/** Writes the corners of all triangles that can still be seen into `out`, and says how many corners that are. */
export function seenOf(corners: ArrayLike<number>, hidden: Uint8Array | null, out: Uint16Array | Uint32Array): number {
  if (!hidden) {
    out.set(corners)
    return corners.length
  }
  let n = 0
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i]!, corners[i + 1]!, corners[i + 2]!]
    if (hidden[a] && hidden[b] && hidden[c]) continue
    out[n++] = a
    out[n++] = b
    out[n++] = c
  }
  return n
}
