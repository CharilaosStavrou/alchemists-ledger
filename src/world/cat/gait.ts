/**
 * Where the paws are. A paw on the floor stays exactly where it was put until it is lifted again, and it is put down
 * where the body will need it. So the cat cannot slide, whatever way it goes and however fast.
 */
import { lerp, smooth } from '../../sim/maths'
import { PAWS, STANCE, type Paw } from './pose'

interface Foot {
  x: number
  y: number
  z: number
  fromX: number
  fromZ: number
  /** How far through the air, 0 to 1. On the floor it is null. */
  air: number | null
  /** Setting out, a paw may join in the middle of its turn. This is where. */
  joined: number
}

export interface Gait {
  feet: Record<Paw, Foot>
  /** Goes round once for each stride. */
  phase: number
}

/** When each paw takes its turn: one after the other in a walk, crosswise pairs in a run. */
const WALK: Record<Paw, number> = { hl: 0, fl: 0.24, hr: 0.5, fr: 0.74 }
const RUN: Record<Paw, number> = { hl: 0, fl: 0.5, hr: 0.5, fr: 1 }
const STEP_SECONDS = 0.24

const wrap = (v: number) => v - Math.floor(v)

/** Where a paw would stand if the cat stood here. */
export function stance(paw: Paw, x: number, z: number, yaw: number): [number, number] {
  const [sx, , sz] = STANCE[paw]
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
  return [x + sx * c + sz * s, z - sx * s + sz * c]
}

export function newGait(x: number, z: number, yaw: number): Gait {
  const feet = Object.fromEntries(
    PAWS.map((p) => {
      const [fx, fz] = stance(p, x, z, yaw)
      return [p, { x: fx, y: STANCE[p][1], z: fz, fromX: fx, fromZ: fz, air: null, joined: 0 }]
    }),
  ) as Record<Paw, Foot>
  // A hind paw goes first.
  return { feet, phase: 0.62 }
}

/** Moves the paws on for a body that is here now, and goes this fast the way it faces. */
export function step(g: Gait, dt: number, x: number, z: number, yaw: number, speed: number): void {
  const run = smooth(speed, 0.7, 1.2)
  if (speed > 0.03) {
    const stride = lerp(0.17 + speed * 0.24, 0.24 + speed * 0.20, run)
    const lasts = stride / speed
    const down = lerp(0.68, 0.46, run)
    g.phase += dt / lasts
    for (const p of PAWS) {
      const f = g.feet[p]
      const u = wrap(g.phase + lerp(WALK[p], RUN[p], run))
      if (u < down) {
        f.air = null
        f.y = STANCE[p][1]
        continue
      }
      const turn = (u - down) / (1 - down)
      if (f.air === null) [f.fromX, f.fromZ, f.joined] = [f.x, f.z, turn < 0.2 ? 0 : turn]
      const air = Math.max(0, (turn - f.joined) / (1 - f.joined))
      f.air = air
      // Down again ahead of the shoulder, so that in the middle of the next step it stands right below it.
      const ahead = speed * lasts * ((1 - turn) * (1 - down) + down / 2)
      const [tx, tz] = stance(p, x + Math.sin(yaw) * ahead, z + Math.cos(yaw) * ahead, yaw)
      const k = smooth(air, 0, 1)
      f.x = lerp(f.fromX, tx, k)
      f.z = lerp(f.fromZ, tz, k)
      f.y = STANCE[p][1] + Math.sin(Math.PI * Math.min(1, air * 1.08)) * lerp(p[0] === 'f' ? 0.030 : 0.022, 0.05, run)
    }
    return
  }
  // Standing, or turning on the spot: whichever paw stands worst takes a small step, and never two at once.
  const busy = PAWS.find((p) => g.feet[p].air !== null)
  const off = (p: Paw) => {
    const [tx, tz] = stance(p, x, z, yaw)
    return Math.hypot(g.feet[p].x - tx, g.feet[p].z - tz)
  }
  const worst = busy ?? PAWS.reduce((a, b) => (off(a) >= off(b) ? a : b))
  const f = g.feet[worst]
  if (f.air === null) {
    if (off(worst) < 0.016) return
    ;[f.fromX, f.fromZ, f.air] = [f.x, f.z, 0]
  }
  f.air = Math.min(1, f.air + dt / STEP_SECONDS)
  const [tx, tz] = stance(worst, x, z, yaw)
  const k = smooth(f.air, 0, 1)
  f.x = lerp(f.fromX, tx, k)
  f.z = lerp(f.fromZ, tz, k)
  f.y = STANCE[worst][1] + Math.sin(Math.PI * f.air) * 0.022
  if (f.air >= 1) {
    f.air = null
    f.y = STANCE[worst][1]
  }
}
