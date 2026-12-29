/**
 * What the hands of Elsa and Marta do, and what they hold. Those of Tobias and Rowan are in crafts.ts, and use what is said here. Every act says how the back is bent, where each tool goes, and what each
 * hand takes hold of. All of it in the axes of the room: `f` metres ahead of her, `r` to her right, `y` above the ground.
 */
import * as THREE from 'three'
import { smooth } from '../../sim/maths'
import { CUPPED, FLAT, grasp, type Grip, type Hand, lay, ROUND } from '../character/hands'
import { craftHands, craftOf } from './crafts'
import type { Mind } from './day'
import type { NeighbourId } from './neighbours'
import { aim, glide, type Tool, tool } from './person'
import { HERBS, INN } from './plan'
import type { Gob } from './tobias/mind'

const { damp, lerp } = THREE.MathUtils
export const UP = new THREE.Vector3(0, 1, 0)
export const FIST: Grip = { finger: [0.9, 1.15, 0.75], thumb: [0.45, 0.4, 0.45] }
export const LOOSE: Grip = { finger: [0.35, 0.4, 0.3], thumb: [0.15, 0.15, 0.15] }

const THINGS = ['bundle', 'jug', 'broom', 'rag', 'pipe', 'shears', 'seam', 'needle', 'wet', 'bolt', 'skein', 'ball'] as const
export type ThingName = (typeof THINGS)[number]
export type Side = 'l' | 'r'

/** What each of them carries from one picture to the next. */
export interface Doing {
  who: NeighbourId
  lean: number
  twist: number
  held: Record<Side, number>
  things: Record<ThingName, Tool>
  /** Which things are to be seen. */
  seen: Record<ThingName, boolean>
  /** Water runs out of the jug: how much, 0 to 1. */
  pours: number
  first: boolean
  /** How far she stands on her toes, 0 to 1. */
  tip: number
  /** And how far up on the step before the line. */
  step: number
  /** How far her shears are open, 0 to 1. */
  open: number
  /** The pipe is in his hands. Otherwise it leans where he left it. */
  carries: boolean
  /** The glass on it, where it is, and how far it has been turned. */
  gob: Gob
  end: THREE.Vector3
  spin: number
  /** Where his lips were in the last picture, in the room. */
  lips: THREE.Vector3
}
const each = <T>(make: () => T) => Object.fromEntries(THINGS.map((n) => [n, make()])) as Record<ThingName, T>
export const newDoing = (who: NeighbourId): Doing => ({
  who, lean: 0, twist: 0, held: { l: 0, r: 0 }, things: each(tool), seen: each(() => false), pours: 0, first: true,
  tip: 0, step: 0, open: 0, carries: false, gob: { there: false, size: 0, heat: 0, long: 0 }, end: new THREE.Vector3(), spin: 0, lips: new THREE.Vector3(),
})

export interface Scene {
  m: Mind
  /** She is at it: has arrived, does not talk, and the world goes on. */
  busy: boolean
  talking: boolean
  sitting: boolean
  /** She sees what she does, with spectacles. */
  clear: boolean
  t: number
  dt: number
  bones: Record<string, THREE.Object3D>
  hands: Record<Side, Hand>
  note: (s: Side, off: number, weight: number) => void
}
/** What she looks at while she does it, in the room, and how much of each special clip there is. */
export interface Act {
  look: THREE.Vector3 | null
  lean: number
  twist: number
  clip: { name: 'plant' | 'water' | 'fold' | 'carry'; weight: number } | null
}

const v = Array.from({ length: 10 }, () => new THREE.Vector3())
export const [forward, right] = [new THREE.Vector3(), new THREE.Vector3()]
const looks = new THREE.Vector3()

/** `f` ahead, `r` to the right, `y` up from the ground, seen from where she stands. */
export const here = (m: Mind, into: THREE.Vector3, f: number, r: number, y: number) => into.set(m.x, y, m.z).addScaledVector(forward, f).addScaledVector(right, r)
export const facing = (m: Mind) => {
  forward.set(-Math.sin(m.yaw), 0, -Math.cos(m.yaw))
  right.set(Math.cos(m.yaw), 0, -Math.sin(m.yaw))
}

/** How both hands are told what to do. The elbow points away from the body and down, by as much as is asked. */
export function handsOf({ hands, note }: Pick<Scene, 'hands' | 'note'>) {
  const [pole, spot, fingers, palm, along] = v as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
  return {
    spot, fingers, palm, along,
    out: (side: Side, down = 0.8, back = 0) => pole.copy(right).multiplyScalar(side === 'r' ? 1 : -1).addScaledVector(UP, -down).addScaledVector(forward, -back),
    hold: (side: Side, at: THREE.Vector3, way: THREE.Vector3, thick: number, weight: number, grip = ROUND) => note(side, grasp(hands[side], at, way, thick, pole, grip, weight), weight),
    rest: (side: Side, weight: number, grip = LOOSE) => note(side, lay(hands[side], spot, fingers, palm, pole, grip, weight), weight),
  }
}

/** Before the hands: what the act asks of clip and back. */
export function actOf(scene: Scene, d: Doing): Act {
  if (d.who === 'tobias' || d.who === 'rowan') return craftOf(scene, d)
  const { m, busy, talking, sitting, t } = scene
  facing(m)
  const s = m.since
  const act: Act = { look: null, lean: talking && !sitting ? -0.05 : 0, twist: 0, clip: null }
  const soft = (from = 0.35) => smooth(s, 0, from)
  if (m.busy === 'serve' && !talking && m.before === 'fetch') act.clip = { name: 'carry', weight: m.going ? 0.75 : 0.5 }
  if (!busy) return act
  switch (m.busy) {
    case 'sort':
      act.look = here(m, looks, 0.5, 0.1 + 0.14 * Math.sin(t * 0.9), HERBS.table.top)
      act.lean = 0.16
      break
    case 'hang':
      act.look = here(m, looks, 0.4, 0, HERBS.rack.y - 0.12)
      act.lean = -0.05
      break
    case 'plant':
      act.clip = { name: 'plant', weight: soft(0.5) * (1 - smooth(s, 10.6, 11.1)) }
      act.look = here(m, looks, 0.7, 0, 0.25)
      break
    case 'water':
      act.clip = { name: 'water', weight: soft(0.5) * (1 - smooth(s, 7.1, 7.6)) }
      act.look = here(m, looks, 0.85, 0, 0.3)
      break
    case 'look':
      act.look = here(m, looks, 4, 1.5 * Math.sin(t * 0.5), 0.5)
      break
    case 'sweep': {
      const way = Math.sin(s * 3.1)
      act.look = here(m, looks, 0.95, 0.25 * way, 0)
      act.lean = 0.2
      act.twist = 0.13 * way
      break
    }
    case 'wipe':
      act.look = here(m, looks, 0.55, 0.1 * Math.sin(s * 2.4), INN.tables[0].top)
      act.lean = 0.62
      act.twist = 0.06 * Math.sin(s * 4.2)
      break
    case 'wares':
      act.look = here(m, looks, 0.55, 0, INN.wares.top + 0.1)
      act.lean = 0.12
      break
    case 'serve':
      act.look = here(m, looks, 0.5, 0, INN.tables[1].top + 0.1)
      act.lean = 0.14
      break
    case 'watch':
      act.clip = { name: 'fold', weight: soft(0.6) }
      break
  }
  return act
}

/** The hands, once the back has been bent. */
export function workHands(d: Doing, scene: Scene): void {
  if (d.who === 'tobias' || d.who === 'rowan') return craftHands(d, scene)
  const { m, busy, talking, sitting, t, dt, bones } = scene
  facing(m)
  const s = m.since
  const { spot, fingers, palm, along, out, hold, rest } = handsOf(scene)
  const wants = { l: 0, r: 0 }
  const seen: Partial<Record<ThingName, boolean>> = {}
  let pours = 0

  const serving = m.busy === 'serve' && m.before === 'fetch' && !talking
  const act = busy || serving ? m.busy : sitting ? 'sit' : ''
  if (['sort', 'hang'].includes(act)) wants.l = wants.r = 1
  if (['sweep', 'wipe'].includes(act)) wants.l = wants.r = 1
  if (act === 'wares') wants.r = smooth(Math.sin(s * 1.1), -0.3, 0.2)
  if (act === 'water') wants.r = smooth(s, 0.1, 0.5) * (1 - smooth(s, 7.0, 7.5))
  if (act === 'look') wants.l = 1
  if (act === 'serve') wants.l = wants.r = 1
  if (act === 'sit') wants.l = wants.r = 1
  for (const side of ['l', 'r'] as const) d.held[side] = damp(d.held[side], wants[side], 8, dt)
  const { l, r } = d.held
  const { bundle, jug, broom, rag } = d.things

  if (act === 'sort') {
    // One bundle in the left hand, and the right one adds to it, sprig by sprig.
    const pick = (s * 0.42) % 1
    const reach = smooth(pick, 0.1, 0.4) * (1 - smooth(pick, 0.6, 0.9))
    seen.bundle = true
    here(m, bundle.goal, 0.33, -0.10, HERBS.table.top + 0.17 + 0.012 * Math.sin(t * 1.7))
    aim(bundle.face, along.copy(forward).multiplyScalar(0.4).addScaledVector(right, -0.9), v[5]!.copy(UP).multiplyScalar(-1).addScaledVector(right, -0.45))
    glide(bundle, 9, dt, d.first)
    out('l')
    along.set(0, -1, 0).applyQuaternion(bundle.turn)
    hold('l', bundle.at, along, 0.012, l, FIST)
    out('r')
    here(m, spot, lerp(0.34, 0.38, reach), lerp(-0.01, 0.23, reach), HERBS.table.top + lerp(0.16, 0.05, reach))
    fingers.copy(forward).addScaledVector(right, lerp(-0.75, 0.1, reach)).addScaledVector(UP, lerp(0, -0.5, reach)).normalize()
    palm.copy(UP).multiplyScalar(-1).addScaledVector(right, lerp(-0.9, -0.1, reach))
    rest('r', r, CUPPED)
  } else if (act === 'hang') {
    // Up to the beam with it, and with the other hand she ties the string.
    const up = smooth(s % 4.5, 0.4, 1.4) * (1 - smooth(s % 4.5, 3.6, 4.4))
    seen.bundle = true
    here(m, bundle.goal, lerp(0.30, 0.20, up), -0.03, lerp(1.12, HERBS.rack.y - 0.49, up))
    aim(bundle.face, along.copy(forward), v[5]!.copy(UP))
    glide(bundle, 7, dt, d.first)
    out('l', 0.5)
    along.set(0, 1, 0).applyQuaternion(bundle.turn)
    hold('l', bundle.at, along, 0.012, l, FIST)
    out('r', 0.4)
    here(m, spot, lerp(0.28, 0.19, up), 0.08, lerp(1.10, HERBS.rack.y - 0.46 + 0.02 * Math.sin(t * 7), up))
    fingers.copy(UP).multiplyScalar(lerp(0.2, 0.8, up)).addScaledVector(forward, 0.5).addScaledVector(right, -0.45).normalize()
    palm.copy(right).multiplyScalar(-1)
    rest('r', r, CUPPED)
  } else if (act === 'water') {
    // The clip carries her arm over the bed. The jug hangs in her fist and tips forward.
    const wrist = bones.hand_r!.getWorldPosition(v[6]!)
    const tips = smooth(s, 0.9, 1.7) * (1 - smooth(s, 6.3, 6.9))
    seen.jug = true
    pours = smooth(tips, 0.6, 0.95)
    jug.goal.copy(wrist).addScaledVector(forward, 0.075).addScaledVector(UP, -0.02)
    const lower = tips * 1.05
    v[5]!.copy(UP).multiplyScalar(Math.cos(lower)).addScaledVector(forward, Math.sin(lower))
    jugFace(jug.face, v[5]!, v[7]!.copy(right).multiplyScalar(-1))
    glide(jug, 16, dt, d.first || s < 0.3)
    out('r', 0.7, 0.3)
    hold('r', jug.at, along.set(0, 1, 0).applyQuaternion(jug.turn), 0.011, r, FIST)
  } else if (act === 'look') {
    // The earth from her hands goes to her hip.
    out('l', 0.1, 0.6)
    here(m, spot, 0.055, -0.165, 1.0)
    fingers.copy(forward).multiplyScalar(0.7).addScaledVector(UP, -0.55).addScaledVector(right, 0.35).normalize()
    palm.copy(right)
    rest('l', l)
  } else if (act === 'sweep') {
    const way = Math.sin(s * 3.1)
    const lift = Math.max(0, Math.cos(s * 3.1)) * 0.03
    seen.broom = true
    here(m, broom.goal, 0.20, 0.13 - 0.05 * way, 1.10)
    here(m, along, 0.90, -0.10 + 0.25 * way, 0.015 + lift).sub(broom.goal).normalize()
    aim(broom.face, along, right)
    glide(broom, 14, dt, d.first)
    along.set(0, 0, 1).applyQuaternion(broom.turn)
    out('r', 0.6, 0.3)
    hold('r', broom.at, v[5]!.copy(along).multiplyScalar(-1), 0.013, r, FIST)
    out('l', 0.7)
    hold('l', spot.copy(broom.at).addScaledVector(along, 0.24), along, 0.013, l, FIST)
  } else if (act === 'wipe') {
    const { top } = INN.tables[0]
    const a = s * 4.2
    seen.rag = true
    here(m, rag.goal, 0.375 + 0.05 * Math.cos(a) + 0.015 * Math.sin(s * 0.8), 0.145 + 0.09 * Math.sin(a), top + 0.006)
    aim(rag.face, along.copy(forward).addScaledVector(right, 0.2), UP)
    glide(rag, 16, dt, d.first)
    out('r', 0.2)
    spot.copy(rag.at).addScaledVector(UP, 0.018)
    // The heel of her hand is a little up, as it is when one presses down.
    fingers.copy(forward).addScaledVector(right, -0.15).addScaledVector(UP, -0.34).normalize()
    palm.copy(UP).multiplyScalar(-1).addScaledVector(forward, -0.34)
    rest('r', r, FLAT)
    out('l', 0.2)
    here(m, spot, 0.42, -0.22, top + 0.012)
    fingers.copy(forward).addScaledVector(right, 0.2).addScaledVector(UP, -0.4).normalize()
    palm.copy(UP).multiplyScalar(-1).addScaledVector(forward, -0.4)
    rest('l', l, FLAT)
  } else if (act === 'wares') {
    out('r')
    here(m, spot, 0.35 + 0.04 * Math.sin(s * 0.7), 0.08 + 0.10 * Math.sin(s * 1.1 + 1), INN.wares.top + 0.16)
    fingers.copy(forward).addScaledVector(UP, -0.35).normalize()
    palm.copy(right).multiplyScalar(-0.8).addScaledVector(UP, -0.4)
    rest('r', r, CUPPED)
  } else if (act === 'serve') {
    // Out of the kitchen with a full jug, one hand on the handle and one below it.
    const at = m.going ? 0 : s
    const over = m.going ? 0 : smooth(at, 0.3, 1.0) * (1 - smooth(at, 4.1, 4.8))
    const tips = m.going ? 0 : smooth(at, 1.2, 1.9) * (1 - smooth(at, 3.3, 3.9))
    seen.jug = true
    pours = smooth(tips, 0.6, 0.95)
    here(m, jug.goal, lerp(0.28, 0.34, over), 0.06, lerp(1.06, INN.tables[1].top + 0.34, over) + (m.going ? 0.008 * Math.sin(t * 9) : 0))
    const lower = tips * 0.95
    // Seen from her the spout points to the left.
    v[5]!.copy(UP).multiplyScalar(Math.cos(lower)).addScaledVector(right, -Math.sin(lower))
    jugFace(jug.face, v[5]!, v[6]!.copy(forward).multiplyScalar(-1))
    glide(jug, m.going ? 30 : 12, dt, d.first)
    out('r', 0.8)
    hold('r', jug.at, along.set(0, 1, 0).applyQuaternion(jug.turn), 0.011, r, FIST)
    out('l', 0.8)
    // Under its belly.
    spot.set(-0.115, -0.135, 0.0).applyQuaternion(jug.turn).add(jug.at)
    fingers.copy(right).multiplyScalar(0.8).addScaledVector(forward, 0.55).normalize()
    palm.copy(UP).applyQuaternion(jug.turn)
    rest('l', l, CUPPED)
  } else if (act === 'sit') {
    for (const side of ['l', 'r'] as const) {
      const k = side === 'r' ? 1 : -1
      out(side, 0.7)
      here(m, spot, side === 'r' ? 0.22 : 0.21, k * 0.075, HERBS.seat.top + (side === 'r' ? 0.185 : 0.175))
      fingers.copy(forward).multiplyScalar(0.8).addScaledVector(right, -k * 0.6).addScaledVector(UP, -0.25).normalize()
      palm.set(0, -1, 0)
      rest(side, d.held[side], CUPPED)
    }
  }
  d.first = false
  d.pours = damp(d.pours, pours, 12, dt)
  // What she has put away is gone when her hand has let go of it.
  for (const k of THINGS) d.seen[k] = seen[k] ?? false
}

const basis = new THREE.Matrix4()
const [bx, bz] = [new THREE.Vector3(), new THREE.Vector3()]
/** The handle of the jug runs along its y, and its belly lies at -x. `side` is where its z points. */
function jugFace(into: THREE.Quaternion, up: THREE.Vector3, side: THREE.Vector3): void {
  bz.copy(side).addScaledVector(up, -side.dot(up)).normalize()
  bx.crossVectors(up, bz)
  into.setFromRotationMatrix(basis.makeBasis(bx, up, bz))
}
