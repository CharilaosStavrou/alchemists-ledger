/**
 * The shape of the sleeping cat. Bones alone cannot make it: a bent tube has creases and four legs, and a sleeping cat has
 * neither. So here the skin of the standing cat is wrapped round a soft loaf that lies along the curled spine. Legs and paws go
 * inside. Head and tail stay as the bones hold them. Used by cat_pack.mjs; the pose itself is `curl` in src/world/cat/pose.ts.
 */
import * as THREE from 'three'
import { applyPose, POSES } from '../src/world/cat/pose.ts'

const { clamp, lerp } = THREE.MathUtils
const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b)
const V = (a) => new THREE.Vector3(...a)
/** Places travel as whole numbers. This many metres are 1. */
export const REACH = 0.4

/** Along the spine, from the rump to the nape: half its width, how high its back is, and the bones that it follows. */
const ALONG = [
  { bone: 'rump', wide: 0.050, high: 0.098 },
  { bone: 'pelvis', wide: 0.071, high: 0.137 },
  { bone: 'spine1', wide: 0.070, high: 0.143 },
  { bone: 'spine2', wide: 0.066, high: 0.137 },
  { bone: 'chest', wide: 0.063, high: 0.124 },
  { bone: 'neck', wide: 0.053, high: 0.103 },
  { bone: 'head', wide: 0.044, high: 0.088 },
]
/** The end of the trunk, behind the last bone. */
const RUMP = [0, 0.226, -0.176]
/** The middle of the loaf lies this high, and it is rolled this far onto its outer side: so the belly looks inward. */
const [MIDDLE, ROLL] = [0.056, 0.62]

/** cat: what cat.py wrote. Gives back, for each point, where it lies asleep, how much it belongs to the loaf, and its normal and comb. */
export function asleep(cat) {
  const n = cat.position.length / 3
  // The bones, posed.
  const at = Object.fromEntries(cat.bones.map((b) => [b.name, V(b.at)]))
  const bones = Object.fromEntries(cat.bones.map((b) => [b.name, new THREE.Bone()]))
  const body = new THREE.Group()
  for (const { name, parent } of cat.bones) {
    bones[name].position.copy(at[name]).sub(parent ? at[parent] : new THREE.Vector3())
    ;(parent ? bones[parent] : body).add(bones[name])
  }
  applyPose({ bones, bind: at }, POSES.curl, body)
  body.updateMatrixWorld(true)
  const moved = cat.bones.map(({ name }) => bones[name].matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(at[name].clone().negate())))

  const rest = ALONG.map(({ bone }) => (bone === 'rump' ? V(RUMP) : at[bone].clone()))
  const lies = ALONG.map(({ bone }) => (bone === 'rump' ? V(RUMP).applyMatrix4(moved[cat.bones.findIndex((b) => b.name === 'pelvis')]) : bones[bone].getWorldPosition(new THREE.Vector3())))
  // The rump goes on along the same curve.
  const back = lies[1].clone().sub(lies[2])
  lies[0].copy(lies[1]).add(back.setLength(rest[0].distanceTo(rest[1])).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.30))
  for (const p of lies) p.y = 0
  const [restLine, liesLine] = [new THREE.CatmullRomCurve3(rest, false, 'centripetal'), new THREE.CatmullRomCurve3(lies, false, 'centripetal')]
  const FINE = 400
  const line = Array.from({ length: FINE + 1 }, (_, i) => ({ t: i / FINE, p: restLine.getPoint(i / FINE) }))
  const sizeAt = (t, key) => {
    const x = clamp(t, 0, 1) * (ALONG.length - 1)
    const i = Math.min(ALONG.length - 2, Math.floor(x))
    return lerp(ALONG[i][key], ALONG[i + 1][key], smooth(x - i, 0, 1))
  }

  const names = cat.bones.map((b) => b.name)
  const isHead = names.map((b) => ['head', 'jaw', 'ear_l', 'ear_r'].includes(b))
  const isTail = names.map((b) => b.startsWith('tail'))
  const isPaw = names.map((b) => /^(forearm|hand|fingers|shin|foot|toes)/.test(b))

  const [place, share, comb] = [new Float32Array(n * 3), new Float32Array(n), new Float32Array(n * 3)]
  const [p, q, o, sum, inward, along] = Array.from({ length: 6 }, () => new THREE.Vector3())
  for (let i = 0; i < n; i++) {
    p.fromArray(cat.position, i * 3)
    // Where the bones alone would bring it.
    sum.set(0, 0, 0)
    let [held, paw] = [0, 0]
    for (let k = 0; k < 4; k++) {
      const [j, w] = [cat.joints[i * 4 + k], cat.weights[i * 4 + k]]
      if (w === 0) continue
      sum.addScaledVector(q.copy(p).applyMatrix4(moved[j]), w)
      if (isHead[j] || isTail[j]) held += w
      if (isPaw[j]) paw += w
    }
    // The nearest place on the spine, and which way from there.
    let best = line[0]
    let near = Infinity
    for (const c of line) {
      // Sideways and down count less than along: a paw belongs to the shoulder above it.
      const d = (c.p.z - p.z) ** 2 + ((c.p.y - p.y) * (p.y > 0.24 ? 1 : 0.15)) ** 2
      if (d < near) [near, best] = [d, c]
    }
    const t = best.t
    restLine.getTangent(t, along)
    o.copy(p).sub(best.p)
    // Only the very end of the rump lies behind the spine.
    const beyond = t < 0.004 ? o.dot(along) : 0
    o.addScaledVector(along, -o.dot(along))
    const up = Math.sign(along.z) * (o.y * along.z - o.z * along.y)
    const angle = Math.atan2(up, o.x) + ROLL
    // The loaf, seen along the spine: round above, flat on the floor below, and never wider than the bend allows.
    liesLine.getTangent(t, along).setY(0).normalize()
    inward.set(along.z, 0, -along.x)
    const [wide, high] = [sizeAt(t, 'wide'), sizeAt(t, 'high')]
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const half = c > 0 ? wide * 0.92 : wide
    const power = s > 0 ? 2.1 : 3.4
    const tall = s > 0 ? high - MIDDLE : MIDDLE - 0.003
    let r = 1 / Math.pow(Math.pow(Math.abs(c) / half, power) + Math.pow(Math.abs(s) / tall, power), 1 / power)
    // A soft hint of the haunch, and of the shoulder.
    const bump = (where, long, turn, size) => size * Math.exp(-(((t - where) / long) ** 2) - ((Math.atan2(Math.sin(angle - turn), Math.cos(angle - turn)) / 0.62) ** 2))
    r += bump(0.20, 0.13, 0.75, 0.011) + bump(0.68, 0.10, 0.70, 0.006)
    // Behind the last bone it closes like an egg.
    const end = beyond < 0 ? clamp(-beyond / 0.030, 0, 1) : 0
    r *= Math.sqrt(1 - end * end * 0.96)
    // Lower legs, and whatever looks inward between the legs, are inside.
    r *= 1 - 0.30 * smooth(paw, 0.25, 0.7)
    liesLine.getPoint(t, q)
    q.addScaledVector(along, Math.min(0, beyond)).addScaledVector(inward, c * r)
    q.y = Math.max(0.003, MIDDLE + s * r)
    share[i] = 1 - held
    q.lerp(sum, smooth(held, 0, 1))
    q.toArray(place, i * 3)
    along.negate().toArray(comb, i * 3)
  }

  // Points at a seam of the picture are there twice. For smoothing and for normals they are one.
  const same = new Map()
  const one = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map((k) => Math.round(cat.position[i * 3 + k] * 2e4)).join()
    if (!same.has(key)) same.set(key, i)
    one[i] = same.get(key)
  }
  const next = Array.from({ length: n }, () => new Set())
  for (let f = 0; f < cat.index.length; f += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const [i, j] = [one[cat.index[f + a]], one[cat.index[f + b]]]
    next[i].add(j)
    next[j].add(i)
  }
  for (let round = 0; round < 14; round++) {
    const before = place.slice()
    // Once inward, once outward: it gets smooth without getting smaller.
    const k = round % 2 ? -0.42 : 0.45
    for (let i = 0; i < n; i++) {
      if (one[i] !== i || share[i] < 0.03 || !next[i].size) continue
      sum.set(0, 0, 0)
      for (const j of next[i]) sum.add(q.fromArray(before, j * 3))
      sum.divideScalar(next[i].size).sub(q.fromArray(before, i * 3)).multiplyScalar(k * smooth(share[i], 0, 0.5))
      q.add(sum)
      q.y = Math.max(0.003, q.y)
      q.toArray(place, i * 3)
    }
    for (let i = 0; i < n; i++) if (one[i] !== i) for (let c = 0; c < 3; c++) place[i * 3 + c] = place[one[i] * 3 + c]
  }
  const normals = new Float32Array(n * 3)
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let f = 0; f < cat.index.length; f += 3) {
    const [i, j, k] = [0, 1, 2].map((e) => one[cat.index[f + e]])
    a.fromArray(place, i * 3)
    b.fromArray(place, j * 3).sub(a)
    c.fromArray(place, k * 3).sub(a)
    b.cross(c)
    for (const v of [i, j, k]) for (let e = 0; e < 3; e++) normals[v * 3 + e] += b.getComponent(e)
  }
  for (let i = 0; i < n; i++) {
    a.fromArray(normals, one[i] * 3)
    if (a.lengthSq() < 1e-16) a.set(0, 1, 0)
    a.normalize().toArray(normals, i * 3)
    b.fromArray(comb, i * 3).projectOnPlane(a)
    ;(b.lengthSq() < 1e-6 ? b.set(0, 0, -1) : b.normalize()).toArray(comb, i * 3)
  }
  return { place, share, normals, comb }
}
