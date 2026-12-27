/**
 * How the cat holds itself. A pose is a list of plain numbers, so any two can be mixed.
 * All bones stand square to the room when it stands, so a turn of a bone is a turn from there. Turning about x by a
 * positive angle lowers the front end. Metres and radians, +z is forward, +x is its left.
 */
import * as THREE from 'three'

export const PAWS = ['fl', 'fr', 'hl', 'hr'] as const
export type Paw = (typeof PAWS)[number]

/** Where the paws stand when it stands. Every pose keeps the front paws near here, so sitting down is no slide. */
export const STANCE: Record<Paw, readonly [number, number, number]> = { fl: [0.040, 0.014, 0.112], fr: [-0.040, 0.014, 0.112], hl: [0.041, 0.015, -0.136], hr: [-0.041, 0.015, -0.136] }

const NUMBERS = [
  'y', 'z', 'pitch', 'yaw', 'roll',
  'spine1P', 'spine1Y', 'spine2P', 'spine2Y', 'chestP', 'chestY', 'chestR',
  'neckP', 'neckY', 'headP', 'headY', 'headR', 'jaw', 'ears', 'lids',
  'tail1P', 'tail1Y', 'tail2P', 'tail2Y', 'tail3P', 'tail3Y', 'tail4P', 'tail4Y', 'tail5P', 'tail5Y', 'tail6P', 'tail6Y', 'tail7P', 'tail7Y',
  // For each paw: place, how far the foot above it leans (0 upright, positive when its upper end leans back), and how far the toes point down.
  'flX', 'flY', 'flZ', 'flL', 'flT', 'frX', 'frY', 'frZ', 'frL', 'frT', 'hlX', 'hlY', 'hlZ', 'hlL', 'hlT', 'hrX', 'hrY', 'hrZ', 'hrL', 'hrT',
] as const
type Part = (typeof NUMBERS)[number]
export type Pose = Record<Part, number>

const tail = (pitch: readonly number[], yaw: readonly number[] = []) =>
  Object.fromEntries([0, 1, 2, 3, 4, 5, 6].flatMap((i) => [[`tail${i + 1}P`, pitch[i] ?? 0], [`tail${i + 1}Y`, yaw[i] ?? 0]])) as Partial<Pose>
const paw = (p: Paw, x: number, y: number, z: number, lean = p[0] === 'f' ? 0.52 : 0.36, toes = 0) => ({ [`${p}X`]: x, [`${p}Y`]: y, [`${p}Z`]: z, [`${p}L`]: lean, [`${p}T`]: toes }) as Partial<Pose>

/** Standing as it was modelled. Lids: 0 open, 1 closed. Ears: 0 up, 1 flat. */
const STAND: Pose = {
  ...(Object.fromEntries(NUMBERS.map((n) => [n, 0])) as Pose),
  y: 0.222, z: -0.095, lids: 0.12,
  ...tail([-0.10, -0.22, -0.30, -0.28, -0.05, 0.25, 0.35]),
  ...PAWS.reduce((all, p) => ({ ...all, ...paw(p, ...STANCE[p]) }), {} as Partial<Pose>),
}
const make = (...parts: Partial<Pose>[]): Pose => Object.assign({}, STAND, ...parts)

/** Hind feet flat on the floor from hock to toe, as in sitting and lying. */
const FLAT_FOOT = 1.42

export const POSES = {
  stand: STAND,
  sit: make(
    { y: 0.080, z: -0.050, pitch: -1.04, spine1P: 0.08, spine2P: 0.12, chestP: 0.18, neckP: 0.18, headP: 0.52, lids: 0.15 },
    tail([0.62, 0.28, 0.14, 0.04, 0, 0, 0], [0.25, 0.42, 0.50, 0.52, 0.50, 0.45, 0.40]),
    paw('fl', 0.027, 0.014, 0.108, 0.10), paw('fr', -0.027, 0.014, 0.110, 0.10),
    paw('hl', 0.056, 0.013, 0.012, FLAT_FOOT), paw('hr', -0.056, 0.013, 0.010, FLAT_FOOT),
  ),
  /** Paws tucked in, dozing upright. */
  loaf: make(
    { y: 0.074, z: -0.075, pitch: -0.02, spine1P: 0.03, spine2P: 0.02, chestP: 0.03, neckP: -0.10, headP: 0.12, lids: 0.72 },
    tail([-0.30, -0.06, 0.16, 0.16, 0.04, 0, 0], [0.45, 0.55, 0.55, 0.50, 0.45, 0.35, 0.3]),
    paw('fl', 0.026, 0.012, 0.118, 1.45, 0.1), paw('fr', -0.026, 0.012, 0.114, 1.45, 0.1),
    paw('hl', 0.050, 0.012, -0.020, FLAT_FOOT), paw('hr', -0.050, 0.012, -0.020, FLAT_FOOT),
  ),
  /** Asleep: lying in a soft curve to its left, chin on its paws, the tail drawn round. */
  curl: make(
    { y: 0.066, z: -0.080, yaw: -0.20, roll: 0.09, pitch: 0.03, spine1P: 0.03, spine1Y: 0.20, spine2P: 0.02, spine2Y: 0.25, chestP: 0.07, chestY: 0.23, neckP: 0.43, neckY: 0.19, headP: -0.20, headY: 0.22, headR: 0.15, lids: 1, ears: 0.15 },
    tail([-0.30, -0.06, 0.16, 0.16, 0.04, 0, 0], [-0.58, -0.70, -0.70, -0.64, -0.52, -0.40, -0.30]),
    paw('fl', 0.104, 0.013, 0.150, 1.5), paw('fr', 0.056, 0.013, 0.166, 1.5),
    paw('hl', 0.056, 0.012, -0.018, FLAT_FOOT), paw('hr', -0.044, 0.012, -0.030, FLAT_FOOT),
  ),
  /** Elbows down, rump up, everything long. */
  stretch: make(
    { y: 0.236, z: -0.135, pitch: 0.42, spine1P: 0.20, spine2P: 0.02, chestP: -0.22, neckP: -0.52, headP: -0.05, lids: 0.85, ears: 0.35 },
    tail([0.55, 0.40, 0.25, 0.05, -0.20, -0.35, -0.40]),
    paw('fl', 0.046, 0.013, 0.215, 1.12, 0), paw('fr', -0.046, 0.013, 0.205, 1.12, 0),
    paw('hl', 0.043, 0.015, -0.150, 0.18), paw('hr', -0.043, 0.015, -0.150, 0.18),
  ),
  /** Making itself small: under something, at thunder. */
  crouch: make(
    { y: 0.112, z: -0.075, pitch: 0.10, spine1P: 0.02, spine2P: -0.02, chestP: -0.02, neckP: 0.10, headP: -0.05, lids: 0, ears: 0.9 },
    tail([-0.42, -0.10, 0.20, 0.20, 0.04, 0, 0], [0.30, 0.45, 0.50, 0.50, 0.45, 0.40, 0.35]),
    paw('fl', 0.036, 0.014, 0.108, 0.85), paw('fr', -0.036, 0.014, 0.108, 0.85),
    paw('hl', 0.052, 0.014, -0.040, 1.25), paw('hr', -0.052, 0.014, -0.044, 1.25),
  ),
  /** On its way, tail up. */
  walk: make({ y: 0.212, neckP: 0.10, headP: -0.08, lids: 0.12 }, tail([0.62, 0.42, 0.20, -0.02, -0.22, -0.34, -0.40])),
  /** Running from the thunder, low and flat. */
  run: make({ y: 0.188, pitch: 0.03, neckP: 0.42, headP: -0.38, lids: 0, ears: 0.85 }, tail([0.05, 0.02, 0.02, 0, 0.05, 0.05, 0.05])),
} satisfies Record<string, Pose>
export type PoseName = keyof typeof POSES

export const copyPose = (from: Pose, into: Pose): Pose => Object.assign(into, from)
export const mixPose = (into: Pose, to: Pose, k: number): Pose => {
  for (const n of NUMBERS) into[n] += (to[n] - into[n]) * k
  return into
}

/* From numbers to bones. */

export interface Skeleton {
  bones: Record<string, THREE.Object3D>
  /** Where each bone begins when the cat stands as it was modelled. */
  bind: Record<string, THREE.Vector3>
}

const [qa, qb, qc] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]
const euler = new THREE.Euler()
const [v3, v4, v5, v6] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const [m1, m2] = [new THREE.Matrix4(), new THREE.Matrix4()]
const X = new THREE.Vector3(1, 0, 0)
const { clamp } = THREE.MathUtils

const turned = (bone: THREE.Object3D, p: number, y: number, r = 0) => bone.quaternion.setFromEuler(euler.set(p, y, r, 'YXZ'))

/** The turn that brings one direction to another, and keeps the side of the limb where it should be. */
function aim(from: THREE.Vector3, to: THREE.Vector3, side: THREE.Vector3, into: THREE.Quaternion): THREE.Quaternion {
  const base = (d: THREE.Vector3, s: THREE.Vector3, m: THREE.Matrix4) => {
    const y = v4.copy(d).normalize()
    const z = v5.crossVectors(s, y).normalize()
    return m.makeBasis(v6.crossVectors(y, z), y, z)
  }
  base(from, X, m1)
  base(to, side, m2)
  return into.setFromRotationMatrix(m2.multiply(m1.transpose()))
}

const CHAINS: Record<Paw, readonly [string, string, string, string, knee: 1 | -1]> = {
  fl: ['upperarm_l', 'forearm_l', 'hand_l', 'fingers_l', -1],
  fr: ['upperarm_r', 'forearm_r', 'hand_r', 'fingers_r', -1],
  hl: ['thigh_l', 'shin_l', 'foot_l', 'toes_l', 1],
  hr: ['thigh_r', 'shin_r', 'foot_r', 'toes_r', 1],
}

const root = new THREE.Vector3()
const [hip, hock, ground, knee, side, along] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const own = new THREE.Quaternion()

/**
 * One leg: the paw goes where it is told, the foot above it leans as told, and knee and elbow follow.
 * Everything here is measured from the cat itself, not from the room.
 */
function placeLeg({ bones, bind }: Skeleton, paw: Paw, pose: Pose, body: THREE.Object3D): void {
  const [n0, n1, n2, n3, bends] = CHAINS[paw]
  const [upper, lower, foot, toes] = [bones[n0]!, bones[n1]!, bones[n2]!, bones[n3]!]
  const [b0, b1, b2, b3] = [bind[n0]!, bind[n1]!, bind[n2]!, bind[n3]!]
  const [lean, point] = [pose[`${paw}L`], pose[`${paw}T`]]
  ground.set(pose[`${paw}X`], pose[`${paw}Y`], pose[`${paw}Z`])
  body.worldToLocal(upper.getWorldPosition(hip))
  const long = b2.distanceTo(b3)
  hock.set(0, Math.cos(lean) * long, -Math.sin(lean) * long).add(ground)
  const [l1, l2] = [b0.distanceTo(b1), b1.distanceTo(b2)]
  // A leg that cannot reach lifts its heel rather than coming off the body.
  const far = along.subVectors(hock, hip).length()
  const reach = clamp(far, Math.abs(l1 - l2) + 0.004, (l1 + l2) * 0.992)
  if (far !== reach) hock.copy(hip).addScaledVector(along, reach / far)
  along.subVectors(hock, hip).normalize()
  // Knees point forward and a little outward, elbows straight back along the ribs.
  const out = Math.sign(b0.x)
  side.set(out * (bends > 0 ? 0.22 : 0.03), bends > 0 ? 0.12 : 0.35, bends).projectOnPlane(along).normalize()
  const a = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
  knee.copy(hip).addScaledVector(along, a).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - a * a)))
  const across = v3.crossVectors(along, side).normalize()
  if (across.x < 0) across.negate()
  const set = (bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
    // The turn is worked out in the frame of the cat, then given to the bone in the frame of its parent.
    aim(from, to, across, qa)
    bone.parent!.getWorldQuaternion(qb).premultiply(qc.copy(own).invert())
    bone.quaternion.copy(qb.invert().multiply(qa))
    bone.updateMatrixWorld(true)
  }
  const [f1, t1, f2, t2, f3, t3] = [b1.clone().sub(b0), knee.clone().sub(hip), b2.clone().sub(b1), hock.clone().sub(knee), b3.clone().sub(b2), ground.clone().sub(hock)]
  set(upper, f1, t1)
  set(lower, f2, t2)
  set(foot, f3, t3)
  // The paw itself lies flat, whatever the leg does.
  toes.parent!.getWorldQuaternion(qb).premultiply(qc.copy(own).invert())
  toes.quaternion.copy(qb.invert().multiply(qa.setFromAxisAngle(X, point)))
  toes.updateMatrixWorld(true)
}

export interface Extra {
  /** Shoulder blades slide while it walks: metres up for the left and the right one. */
  shoulders?: readonly [number, number]
  breath?: number
}

/** Puts every bone where the pose wants it. `body` is the cat as a whole, standing in the room. */
export function applyPose(skeleton: Skeleton, pose: Pose, body: THREE.Object3D, { shoulders = [0, 0], breath = 0 }: Extra = {}): void {
  const { bones, bind } = skeleton
  root.copy(bind.root!)
  bones.root!.position.set(0, pose.y, pose.z)
  turned(bones.root!, pose.pitch, pose.yaw, pose.roll)
  turned(bones.spine1!, pose.spine1P, pose.spine1Y)
  turned(bones.spine2!, pose.spine2P, pose.spine2Y)
  turned(bones.chest!, pose.chestP, pose.chestY, pose.chestR)
  turned(bones.neck!, pose.neckP, pose.neckY)
  turned(bones.head!, pose.headP, pose.headY, pose.headR)
  turned(bones.jaw!, pose.jaw, 0)
  for (const [s, k] of [['l', 1], ['r', -1]] as const) turned(bones[`ear_${s}`]!, -pose.ears * 0.55, -k * pose.ears * 0.5, -k * pose.ears * 0.85)
  for (let i = 1; i <= 7; i++) turned(bones[`tail${i}`]!, pose[`tail${i}P` as Part], pose[`tail${i}Y` as Part])
  const swell = 1 + breath
  bones.spine2!.scale.set(swell, 1 + breath * 0.6, 1)
  bones.chest!.scale.set(1 / (1 + breath * 0.3), 1 / (1 + breath * 0.3), 1)
  ;(['l', 'r'] as const).forEach((s, i) => {
    const b = bones[`scapula_${s}`]!
    b.position.copy(bind[`scapula_${s}`]!).sub(bind.chest!)
    b.position.y += shoulders[i]!
    // A cat reaches with its whole shoulder: the blade swings after the paw, and gives it length.
    turned(b, clamp((STANCE.fl[2] - pose[s === 'l' ? 'flZ' : 'frZ']) * 4.4, -0.55, 0.55), 0)
  })
  body.updateMatrixWorld(true)
  body.getWorldQuaternion(own)
  for (const p of PAWS) placeLeg(skeleton, p, pose, body)
}
