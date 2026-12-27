/** Puts a hand where it should be: the elbow and shoulder follow. */
import * as THREE from 'three'

const a = new THREE.Vector3()
const b = new THREE.Vector3()
const c = new THREE.Vector3()
const u = new THREE.Vector3()
const v = new THREE.Vector3()
const axis = new THREE.Vector3()
const q = new THREE.Quaternion()
const parent = new THREE.Quaternion()
const before = [new THREE.Quaternion(), new THREE.Quaternion()] as const

/** Turns a bone by a rotation given in the room's own axes. */
export function turn(bone: THREE.Object3D, by: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(parent)
  bone.quaternion.premultiply(parent).premultiply(by).premultiply(parent.invert())
  bone.updateMatrixWorld(true)
}

/** `pole` is the direction the elbow should point to. `weight` 0 leaves the arm as it was animated. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3, weight: number): void {
  if (weight < 0.002) return
  before[0].copy(upper.quaternion)
  before[1].copy(lower.quaternion)
  upper.getWorldPosition(a)
  lower.getWorldPosition(b)
  hand.getWorldPosition(c)
  const [l1, l2] = [a.distanceTo(b), b.distanceTo(c)]
  const far = THREE.MathUtils.clamp(a.distanceTo(target), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.985)
  const now = u.subVectors(a, b).angleTo(v.subVectors(c, b))
  const want = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - far * far) / (2 * l1 * l2), -1, 1))
  axis.crossVectors(v, u)
  if (axis.lengthSq() < 1e-8) axis.crossVectors(u, pole)
  turn(lower, q.setFromAxisAngle(axis.normalize(), now - want))
  hand.getWorldPosition(c)
  turn(upper, q.setFromUnitVectors(u.subVectors(c, a).normalize(), v.subVectors(target, a).normalize()))
  // Swing the elbow round the line from shoulder to hand until it points the right way.
  lower.getWorldPosition(b)
  axis.subVectors(target, a).normalize()
  u.subVectors(b, a).projectOnPlane(axis).normalize()
  v.copy(pole).projectOnPlane(axis).normalize()
  if (u.lengthSq() > 0.5 && v.lengthSq() > 0.5) {
    const angle = Math.atan2(c.crossVectors(u, v).dot(axis), u.dot(v))
    turn(upper, q.setFromAxisAngle(axis, angle * 0.8))
  }
  if (weight < 0.998) {
    upper.quaternion.slerp(before[0], 1 - weight)
    lower.quaternion.slerp(before[1], 1 - weight)
    upper.updateMatrixWorld(true)
  }
}
