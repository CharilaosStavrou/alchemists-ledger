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
  return { upper: bones[`upperarm_${s}`]!, lower: bones[`lowerarm_${s}`]!, wrist, own, joints }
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
 * all in the room's own axes. `weight` 0 leaves the hand as it was animated.
 */
export function lay(hand: Hand, spot: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, pole: THREE.Vector3, grip: Grip, weight: number): void {
  if (weight < 0.002) return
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
}
