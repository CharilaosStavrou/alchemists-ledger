/**
 * Puts one garment over another. Aprons and belts are cut over the first robe (art/garments.py). Here they follow the robe that is really
 * worn, and the robe steps back a little below an apron, so that no fold comes through. All of it once, when he changes, in the pose in
 * which he was modelled: +z is in front of him, and everything is said as an angle round him, a height, and how far out something lies.
 */
import type { ClothesId } from '../../data/clothes'
import shapes from './wear.json'

const { angles, heights, from, to, axis } = shapes
type Robe = keyof typeof shapes.reach
type Apron = keyof typeof shapes.covers
interface Covers {
  bottom: number
  top: number
  /** Half of how far round it goes, at twelve heights from the bottom to the top. */
  half: number[]
  /** How far the robe steps back below it. */
  back: number
}
const covers = shapes.covers as Record<Apron, Covers>
const clamp = (v: number): number => Math.max(0, Math.min(1, v))

/** How far this robe stands out, in metres. */
export function reachOf(robe: Robe, a: number, y: number): number {
  const table = shapes.reach[robe]
  const turn = (a / (2 * Math.PI) + 1) % 1
  const [i, j] = [turn * angles, Math.max(0, Math.min(heights - 1.001, ((y - from) / (to - from)) * (heights - 1)))]
  const [i0, j0] = [Math.floor(i) % angles, Math.floor(j)]
  const i1 = (i0 + 1) % angles
  const [u, w] = [i % 1, j % 1]
  const at = (row: number) => table[row * angles + i0]! * (1 - u) + table[row * angles + i1]! * u
  return (at(j0) * (1 - w) + at(j0 + 1) * w) / 1000
}
const halfAt = ({ bottom, top, half }: Covers, y: number): number => {
  const k = clamp((y - bottom) / (top - bottom)) * (half.length - 1)
  const n = Math.min(half.length - 2, Math.floor(k))
  return half[n]! + (half[n + 1]! - half[n]!) * (k - n)
}
/** Where the apron lies over the robe, 0 to 1. It fades out before its edge, so that nobody sees the step. */
const below = (c: Covers, a: number, y: number, z: number): number => (z < 0.02 ? 0 : clamp((halfAt(c, y) - 0.1 - Math.abs(a)) / 0.12) * clamp((y - c.bottom + 0.05) / 0.05) * clamp((c.top - 0.03 - y) / 0.05))

export const hasBib = (apron: ClothesId | null): boolean => isApron(apron) && isBib(covers[apron])
/** The height of his belt, how thick an apron is below it, and where his pouch hangs. */
const BELT = { y: 1.015, over: 0.024, pouch: 1.36 } as const
const isBib = (c: Covers): boolean => c.top > BELT.y + 0.1
/** How far out a belt lies because of the apron below it. */
const pushed = (c: Covers | null, a: number): number => (c && isBib(c) ? clamp((halfAt(c, BELT.y) + 0.14 - Math.abs(a)) / 0.12) * BELT.over : 0)

export type Kind = 'robe' | 'trim' | 'belt' | 'cord' | 'pouch' | 'apron' | 'straps' | 'cloak' | 'legs' | 'shirt' | 'as it is'
const isRobe = (id: ClothesId): id is Robe => id in shapes.reach
const isApron = (id: ClothesId | null): id is Apron => id !== null && id in shapes.covers

/**
 * New places for the points of one piece. `was` holds them as they were cut, `arms` says which of them belong to a sleeve: those stay.
 * Writes into `out`.
 */
export function fitted(kind: Kind, was: Float32Array, arms: Uint8Array, robe: ClothesId, apron: ClothesId | null, out: Float32Array): void {
  const worn = isRobe(robe) ? robe : 'robe'
  const c = isApron(apron) ? covers[apron] : null
  // The first cord was laid round the leather apron, so that is taken out before anything else.
  const first = covers.leather
  const hang = reachOf(worn, BELT.pouch, BELT.y) - reachOf('robe', BELT.pouch, BELT.y) + pushed(c, BELT.pouch) - pushed(first, BELT.pouch)
  for (let i = 0; i < was.length; i += 3) {
    const [x, y, z] = [was[i]!, was[i + 1]!, was[i + 2]!]
    out[i] = x
    out[i + 1] = y
    out[i + 2] = z
    if (kind === 'as it is' || kind === 'legs' || kind === 'shirt' || arms[i / 3]) continue
    if (kind === 'pouch') {
      out[i] = x + Math.sin(BELT.pouch) * hang
      out[i + 2] = z + Math.cos(BELT.pouch) * hang
      continue
    }
    const r = Math.hypot(x, z - axis)
    if (r < 0.01) continue
    const a = Math.atan2(x, z - axis)
    let far = r
    if (kind === 'robe' || kind === 'trim') {
      const k = c ? below(c, a, y, z) : 0
      if (k > 0) {
        // Buttons and fur are pressed flat as well.
        if (kind === 'trim') far = Math.min(far, far + (reachOf(worn, a, y) + 0.004 - far) * k)
        far -= c!.back * k
      }
    } else if (kind === 'belt') far += pushed(c, a)
    else if (kind === 'cord') far += pushed(c, a) - pushed(first, a)
    else if (kind === 'apron') far += reachOf(worn, a, y) - reachOf('robe', a, y)
    // Below the shoulders a cloak lies over whatever he wears, belt and knots included.
    else if (kind === 'cloak') far = Math.max(far, reachOf(worn, a, y) * clamp((1.40 - y) / 0.08) + 0.03)
    else if (kind === 'straps' && worn === 'robe' && y < 1.36) far = Math.max(far, reachOf('robe', a, y) + 0.005)
    out[i] = (x / r) * far
    out[i + 2] = axis + ((z - axis) / r) * far
  }
}
