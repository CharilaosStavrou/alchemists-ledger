/** Hands that hold things: the palm lies where it should, the wrist turns with it, and the fingers close. */
import * as THREE from 'three'
import { reach, turn } from './arms'

type Side = 'l' | 'r'
/** How far each joint of a finger bends, from the knuckle outward, and of the thumb. Radians. */
export interface Grip {
  finger: readonly [number, number, number]
  thumb: readonly [number, number, number]
}

/** Round the neck of a bottle or the handle of a pestle. */
export const ROUND: Grip = { finger: [0.95, 1.25, 0.8], thumb: [0.55, 0.45, 0.5] }
/** Under or against something broad: a bowl, a pail, the foot of a bottle. */
export const CUPPED: Grip = { finger: [0.3, 0.34, 0.24], thumb: [0.2, 0.15, 0.15] }
/** Round the corner of a crate: along its end, and then the fingers lie across its front, with the thumb on the rim. */
export const CORNER: Grip = { finger: [0.5, 1.2, 0.12], thumb: [-0.1, 0.05, 0.1] }
/** Flat on a board, the fingertips a little down. */
export const FLAT: Grip = { finger: [0.1, 0.16, 0.12], thumb: [0.05, 0.1, 0.1] }

/** The middle of the palm, seen from the wrist: this far along the fingers, and this far out through the glove. */
const [ALONG, OUT] = [0.082, 0.026]

interface Joint {
  bone: THREE.Object3D
  rest: THREE.Quaternion
  axis: THREE.Vector3
  thumb: boolean
  n: 0 | 1 | 2
}
export interface Hand {
  upper: THREE.Object3D
  lower: THREE.Object3D
  wrist: THREE.Object3D
  /** Undoes the way the hand bone itself is turned: its fingers along x, its palm along y. */
  own: THREE.Quaternion
  joints: Joint[]
  side: Side
  /** How far the wrist was bent when the hand was last laid on something, in radians. Beyond 1.1 it looks broken. */
  bend: number
}

const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'] as const
/** Every bone the hands move, for whoever has to put them back. */
export const HAND_BONES = (['l', 'r'] as const).flatMap((s) => [`hand_${s}`, ...FINGERS.flatMap((f) => [1, 2, 3].map((n) => `${f}_0${n}_${s}`))])

const basis = new THREE.Matrix4()
const side = new THREE.Vector3()
const flat = new THREE.Vector3()
/** The turn that brings x to the fingers and y to the palm. */
const facing = (fingers: THREE.Vector3, palm: THREE.Vector3, into: THREE.Quaternion): THREE.Quaternion => {
  flat.copy(palm).addScaledVector(fingers, -palm.dot(fingers)).normalize()
  return into.setFromRotationMatrix(basis.makeBasis(fingers, flat, side.crossVectors(fingers, flat)))
}

/** Reads a hand from the skeleton. The skeleton must still stand as it was modelled, before any clip has moved it. */
export function readHand(bones: Record<string, THREE.Object3D>, s: Side): Hand {
  const at = (name: string) => bones[`${name}_${s}`]!.getWorldPosition(new THREE.Vector3())
  const wrist = bones[`hand_${s}`]!
  const fingers = at('middle_01').sub(at('hand')).normalize()
  const across = at('index_01').sub(at('pinky_01'))
  const palm = new THREE.Vector3().crossVectors(across, fingers).multiplyScalar(s === 'r' ? 1 : -1)
  palm.addScaledVector(fingers, -palm.dot(fingers)).normalize()
  const own = wrist.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(facing(fingers, palm, new THREE.Quaternion())).invert()
  const joints = FINGERS.flatMap((f) =>
    ([1, 2, 3] as const).map((n): Joint => {
      const bone = bones[`${f}_0${n}_${s}`]!
      const world = bone.getWorldQuaternion(new THREE.Quaternion()).invert()
      const thumb = f === 'thumb'
      const way = thumb ? at('thumb_03').sub(at('thumb_01')).normalize() : fingers
      // The thumb comes across the palm, the fingers come down on it.
      const to = thumb ? palm.clone().addScaledVector(across.clone().normalize(), -0.45) : palm
      return { bone, rest: bone.quaternion.clone(), axis: new THREE.Vector3().crossVectors(way, to).normalize().applyQuaternion(world), thumb, n: (n - 1) as 0 | 1 | 2 }
    }),
  )
  return { upper: bones[`upperarm_${s}`]!, lower: bones[`lowerarm_${s}`]!, wrist, own, joints, side: s, bend: 0 }
}

const want = new THREE.Quaternion()
const now = new THREE.Quaternion()
const twist = new THREE.Quaternion()
const none = new THREE.Quaternion()
const at = new THREE.Vector3()
const arm = new THREE.Vector3()
const f = new THREE.Vector3()
const p = new THREE.Vector3()

/**
 * Lays the middle of the palm on `spot`, with the fingers pointing along `fingers` and the palm facing along `palm`,
 * all in the room's own axes. `weight` 0 leaves the hand as it was animated. Returns how far off the palm still is, in metres:
 * more than nothing means that the arm is too short for what is asked of it.
 */
export function lay(hand: Hand, spot: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, pole: THREE.Vector3, grip: Grip, weight: number): number {
  if (weight < 0.002) return 0
  const { upper, lower, wrist, own, joints } = hand
  f.copy(fingers).normalize()
  p.copy(palm).addScaledVector(f, -palm.dot(f)).normalize()
  reach(upper, lower, wrist, at.copy(spot).addScaledVector(f, -ALONG).addScaledVector(p, -OUT), pole, weight)
  facing(f, p, want).multiply(own)
  // A wrist cannot turn round its own length. That comes from the whole forearm, so it takes most of it.
  arm.subVectors(wrist.getWorldPosition(at), lower.getWorldPosition(arm)).normalize()
  wrist.getWorldQuaternion(now)
  twist.copy(want).multiply(now.invert())
  const along = twist.x * arm.x + twist.y * arm.y + twist.z * arm.z
  twist.set(arm.x * along, arm.y * along, arm.z * along, twist.w).normalize()
  turn(lower, none.identity().slerp(twist, 0.6 * weight))
  wrist.parent!.getWorldQuaternion(now).invert().multiply(want)
  wrist.quaternion.slerp(now, weight)
  for (const j of joints) j.bone.quaternion.slerp(now.copy(j.rest).multiply(twist.setFromAxisAngle(j.axis, (j.thumb ? grip.thumb : grip.finger)[j.n])), weight)
  wrist.updateMatrixWorld(true)
  hand.bend = arm.angleTo(f)
  return wrist.getWorldPosition(at).addScaledVector(f, ALONG).addScaledVector(p, OUT).distanceTo(spot)
}

const shoulder = new THREE.Vector3()
const elbow = new THREE.Vector3()
const line = new THREE.Vector3()
const out = new THREE.Vector3()
const palm = new THREE.Vector3()
const fingers = new THREE.Vector3()
const bar = new THREE.Vector3()
/** How far a handle may lie aslant across the palm, in radians. */
const ASLANT = 0.5

/**
 * Closes a hand round a bar at `spot` that runs along `way`, with the thumb toward that end of it. `thick` is half as thick as the bar.
 * Round the bar the hand is free to turn, so it turns until it is in line with the forearm, as a real one does.
 * Returns how far off the palm still is.
 */
export function grasp(hand: Hand, spot: THREE.Vector3, way: THREE.Vector3, thick: number, pole: THREE.Vector3, grip: Grip, weight: number): number {
  if (weight < 0.002) return 0
  bar.copy(way).normalize()
  hand.upper.getWorldPosition(shoulder)
  const l1 = hand.lower.getWorldPosition(elbow).distanceTo(shoulder)
  const l2 = hand.wrist.getWorldPosition(at).distanceTo(elbow)
  at.copy(spot)
  // Where the elbow comes to lie depends on the wrist, and how the wrist lies on the elbow. They agree after a few rounds.
  for (let i = 0; i < 5; i++) {
    line.subVectors(at, shoulder)
    const far = THREE.MathUtils.clamp(line.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.985)
    line.normalize()
    const near = (l1 * l1 - l2 * l2 + far * far) / (2 * far)
    out.copy(pole).addScaledVector(line, -pole.dot(line)).normalize()
    elbow.copy(shoulder).addScaledVector(line, near).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - near * near)))
    line.subVectors(at, elbow).normalize()
    const slant = Math.asin(THREE.MathUtils.clamp(line.dot(bar), -1, 1))
    fingers.copy(line).addScaledVector(bar, -line.dot(bar)).normalize()
    palm.crossVectors(fingers, bar)
    if (hand.side === 'r') palm.negate()
    const tilt = THREE.MathUtils.clamp(slant, -ASLANT, ASLANT)
    fingers.multiplyScalar(Math.cos(tilt)).addScaledVector(bar, Math.sin(tilt))
    at.copy(spot).addScaledVector(fingers, -ALONG).addScaledVector(palm, -OUT - thick)
  }
  return lay(hand, line.copy(spot).addScaledVector(palm, -thick), fingers, palm, pole, grip, weight)
}
