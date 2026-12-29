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
