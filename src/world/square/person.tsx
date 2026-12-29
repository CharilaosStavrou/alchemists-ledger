/**
 * What the people outside have in common: a skeleton with its clips, clothes for each level of detail, a head that turns to whoever
 * speaks, eyes that are never quite still, a face that moves, and the shadow below their feet.
 */
import { type RefObject, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { smooth } from '../../sim/maths'
import { meshesOf } from '../art/Room'
import { movingMaterial } from '../art/surfaces'
import { turn } from '../character/arms'
import { HAND_BONES, type Hand, readHand } from '../character/hands'
import { dot } from '../materials'
import type { Level } from '../quality'
import { BLOCKS, onlyForShadows } from '../sky/beam'
import { behindWalls } from './sight'

const { damp, lerp, clamp } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)

/** Between orange walls a neutral grey looks blue. So grey hair is a little warm. */
export const WARM = new THREE.Color(1.22, 1.0, 0.76)

export const SHAPES = ['blink', 'smile', 'frown', 'raise', 'open', 'round'] as const
export type Shape = (typeof SHAPES)[number]

/** Which pictures each part of somebody wears. */
export type Paint = Record<string, [string, THREE.MeshStandardMaterialParameters?]>

export interface Clip {
  action: THREE.AnimationAction
  length: number
}
export interface Body<C extends string> {
  scene: THREE.Object3D
  bones: Record<string, THREE.Object3D>
  hands: Record<'l' | 'r', Hand>
  /** Which way head and eyes look, in their own axes. */
  ahead: Record<'head' | 'l' | 'r', THREE.Vector3>
  eyes: Record<'l' | 'r', THREE.Quaternion>
  /** Every bone that is moved on top of the clips, and how the clip had it. */
  bent: { bone: THREE.Object3D; clip: THREE.Quaternion }[]
  mixer: THREE.AnimationMixer
  clips: Record<C, Clip>
}

const BENT = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', ...HAND_BONES]

export function useBody<C extends string>(gltf: GLTF, names: readonly C[]): Body<C> {
  return useMemo(() => {
    const { scene, animations } = gltf
    const bones: Record<string, THREE.Object3D> = {}
    scene.traverse((o) => void ((o as THREE.Bone).isBone && (bones[o.name] = o)))
    scene.updateMatrixWorld(true)
    const hands = (scene.userData.hands ??= { l: readHand(bones, 'l'), r: readHand(bones, 'r') }) as Body<C>['hands']
    const own = (bone: THREE.Object3D) => new THREE.Vector3(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert())
    const ahead = (scene.userData.ahead ??= { head: own(bones.head!), l: own(bones.eye_l!), r: own(bones.eye_r!) }) as Body<C>['ahead']
    const eyes = (scene.userData.eyes ??= { l: bones.eye_l!.quaternion.clone(), r: bones.eye_r!.quaternion.clone() }) as Body<C>['eyes']
    const mixer = new THREE.AnimationMixer(scene)
    const play = (name: string): Clip => {
      const clip = animations.find((a) => a.name === name)!
      return { action: mixer.clipAction(clip).play().setEffectiveWeight(0), length: clip.duration }
    }
    const bent = BENT.map((n) => ({ bone: bones[n]!, clip: bones[n]!.quaternion.clone() }))
    return { scene, bones, hands, ahead, eyes, bent, mixer, clips: Object.fromEntries(names.map((n) => [n, play(n)])) as Record<C, Clip> }
    // The names never change for one person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf])
}

/** Puts back what was bent by hand, then lets the clips move everything. `parts` are the clips, how much each counts, and how far along it is. */
export function pose(body: Pick<Body<string>, 'bent' | 'mixer'>, parts: readonly (readonly [Clip, number, number])[]): void {
  for (const b of body.bent) b.bone.quaternion.copy(b.clip)
  for (const [clip, weight, at] of parts) {
    clip.action.setEffectiveWeight(weight)
    clip.action.time = at * clip.length
  }
  body.mixer.update(0)
  for (const b of body.bent) b.clip.copy(b.bone.quaternion)
}

const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })

export interface Wardrobe {
  paint: Paint
  /** Hair is drawn twice: first what is dense and sharp, then once more its thin ends, as faint as they are. */
  hair: { part: string; picture: string; fringe: THREE.MeshStandardMaterialParameters; low: THREE.MeshStandardMaterialParameters }
  /** Too small to throw a shadow of their own. */
  small: RegExp
  /** How much of the sky arrives where they stand. */
  shelter: THREE.IUniform<number>
  /** Things that are put on later. */
  extra?: { parts: RegExp; worn: { value: boolean } }
}

/** From this many metres on nobody can count the stitches, and the simple body will do. A little nearer it becomes the fine one again. */
const FAR = 7.2
const NEARER = 6.4
/** Round the alchemist the shadows of people are drawn, see sun.ts. */
const SHADED = 4.6

/** From here on nobody sees how the tips of the hair get thin, nor teeth and lashes. */
const SOFT = 4.4
/** And from here on, what is smaller than a finger is not drawn at all. */
const TINY = 11
const TRIFLES = /lacing|iron|coil|buckle|brass|pins|lenses|rag/
/** Not even at the distance at which the simple body takes over. */
const UNSEEN = /lashes|teeth/
/** The same shape without the smile, the frown and the rest. From afar nobody sees them, and every one of them costs time at every point. */
function blank(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (Object.keys(g.morphAttributes).length === 0) return g
  const plain = new THREE.BufferGeometry()
  plain.index = g.index
  for (const [name, a] of Object.entries(g.attributes)) plain.setAttribute(name, a)
  plain.boundingSphere = g.boundingSphere
  return plain
}

export interface Clothes {
  /** Every mesh of the face. */
  faces: THREE.SkinnedMesh[]
  /** Shows what can be seen from here, and hides the rest. Says whether anything of this person matters now. */
  show: (camera: THREE.Camera, x: number, z: number, toPlayer: number) => boolean
}

/** Dresses somebody for this level. */
export function useClothes(gltf: GLTF, level: Level, { paint, hair, small, shelter, extra }: Wardrobe): Clothes {
  const worn = useMemo(() => meshesOf<THREE.SkinnedMesh>(gltf.scene, level), [gltf, level])
  const paints = useMemo(() => worn.map(({ name }) => movingMaterial(paint[name]![0], level, { ...paint[name]![1], ...(level === 'low' && name === hair.part ? hair.low : {}) }, undefined, true, undefined, shelter)), [worn, level, paint, hair, shelter])
  const sets = useRef({ fine: [] as THREE.Object3D[], plain: [] as THREE.Object3D[], trifles: [] as THREE.Object3D[], shades: [] as THREE.Object3D[], soft: [] as THREE.Object3D[], extras: [] as THREE.Object3D[], near: true })
  useEffect(() => {
    // All three bodies are in the file. What this level does not wear must not shine through what it does.
    for (const l of ['high', 'low', 'far'] as const) for (const { mesh } of meshesOf<THREE.SkinnedMesh>(gltf.scene, l)) mesh.visible = false
    const fine: THREE.Object3D[] = []
    const plain: THREE.Object3D[] = []
    const shades: THREE.Object3D[] = []
    const trifles: THREE.Object3D[] = []
    const soft: THREE.Object3D[] = []
    const extras: THREE.Object3D[] = []
    sets.current = { fine, plain, trifles, shades, soft, extras, near: true }
    worn.forEach(({ name, mesh }, i) => {
      Object.assign(mesh, { material: paints[i]!, visible: true, castShadow: false, receiveShadow: false, frustumCulled: false, renderOrder: name === 'body/lashes' || name === 'outfit/lenses' ? 1 : -8 })
      mesh.layers.disable(BLOCKS)
      fine.push(mesh)
      if (extra?.parts.test(name)) extras.push(mesh)
      if (UNSEEN.test(name)) soft.push(mesh)
    })
    const thick = worn.find(({ name }) => name === hair.part)!.mesh
    const thin = new THREE.SkinnedMesh(thick.geometry, movingMaterial(hair.picture, level, level === 'low' ? { ...hair.fringe, ...hair.low } : hair.fringe, undefined, true, undefined, shelter))
    thin.bind(thick.skeleton, thick.bindMatrix)
    thin.position.copy(thick.position)
    thin.quaternion.copy(thick.quaternion)
    thin.scale.copy(thick.scale)
    Object.assign(thin, { frustumCulled: false, renderOrder: 2, morphTargetDictionary: thick.morphTargetDictionary, morphTargetInfluences: thick.morphTargetInfluences })
    thick.parent!.add(thin)
    fine.push(thin)
    soft.push(thin)
    if (level !== 'low') {
      // The same clothes on a body that is made for being seen across the square, see art/afar.mjs.
      const afar = new Map(meshesOf<THREE.SkinnedMesh>(gltf.scene, 'far').map((f) => [f.name, f.mesh]))
      for (const { name, mesh } of meshesOf<THREE.SkinnedMesh>(gltf.scene, 'low')) {
        const i = worn.findIndex((w) => w.name === name)
        if (i >= 0 && !UNSEEN.test(name)) {
          const twin = new THREE.SkinnedMesh(blank((afar.get(name) ?? mesh).geometry), paints[i]!)
          twin.bind(mesh.skeleton, mesh.bindMatrix)
          twin.position.copy(mesh.position)
          twin.quaternion.copy(mesh.quaternion)
          twin.scale.copy(mesh.scale)
          Object.assign(twin, { visible: false, frustumCulled: false, renderOrder: -8 })
          mesh.parent!.add(twin)
          plain.push(twin)
          if (TRIFLES.test(name)) trifles.push(twin)
          if (extra?.parts.test(name)) extras.push(twin)
        }
        if (small.test(name)) continue
        shades.push(mesh)
        Object.assign(mesh, { material: unseen, visible: true, castShadow: true, receiveShadow: false, frustumCulled: false, renderOrder: 9 })
        onlyForShadows(mesh)
        mesh.layers.enable(BLOCKS)
      }
    }
    return () => {
      paints.forEach((p) => p.dispose())
      thin.removeFromParent()
      for (const twin of plain) twin.removeFromParent()
      ;(thin.material as THREE.Material).dispose()
    }
  }, [gltf, worn, paints, level, hair, small, shelter, extra])
  const faces = useMemo(() => worn.filter(({ mesh }) => mesh.morphTargetDictionary).map(({ mesh }) => mesh), [worn])
  const show = useMemo(
    () => (camera: THREE.Camera, x: number, z: number, toPlayer: number) => {
      const s = sets.current
      // The camera has moved since it was drawn last.
      camera.updateMatrixWorld()
      reach.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      view.setFromProjectionMatrix(reach)
      // Three balls, from the feet to a raised hand, are nearly what a person fills. One ball round all of it would be drawn long before he is seen.
      const seen = BALLS.some(([y, r]) => view.intersectsSphere(whole.set(whole.center.set(x, y, z), r))) && !behindWalls(camera.position, x, z)
      const far = Math.hypot(camera.position.x - x, camera.position.z - z)
      s.near = s.plain.length === 0 || far < (s.near ? FAR : NEARER)
      for (const o of s.fine) o.visible = seen && s.near
      for (const o of s.plain) o.visible = seen && !s.near
      if (far > SOFT) for (const o of s.soft) o.visible = false
      if (far > TINY) for (const o of s.trifles) o.visible = false
      if (extra && !extra.worn.value) for (const o of s.extras) o.visible = false
      const shaded = toPlayer < SHADED
      for (const o of s.shades) o.visible = shaded
      return seen || shaded
    },
    [],
  )
  return { faces, show }
}
/** Height and size. A leg that steps out, an elbow and a skirt are in them. */
const BALLS = [[0.5, 0.78], [1.15, 0.82], [1.8, 0.62]] as const
const reach = new THREE.Matrix4()
const view = new THREE.Frustum()
const whole = new THREE.Sphere()

/** Where somebody looks, and what their face does. Changes from picture to picture. */
export interface Head {
  face: Record<Shape, number>
  yaw: number
  pitch: number
  eyeYaw: number
  eyePitch: number
  blinkIn: number
  blink: number
  dart: number
  dartYaw: number
  dartPitch: number
  glance: number
  glanceIn: number
  line: string
  /** Seconds since the last line began. */
  said: number
}
export const newHead = (): Head => ({
  face: Object.fromEntries(SHAPES.map((s) => [s, 0])) as Record<Shape, number>,
  yaw: 0, pitch: 0, eyeYaw: 0, eyePitch: 0, blinkIn: 2, blink: 9, dart: 0, dartYaw: 0, dartPitch: 0, glance: 0, glanceIn: 3, line: '', said: 99,
})

/** Now and then somebody at work looks up to see who stands there. `keen` is how many seconds longer they may look. */
export function glances(h: Head, near: boolean, keen: number, dt: number): boolean {
  h.glanceIn -= dt
  if (h.glanceIn < 0) {
    h.glance = near ? 1.6 + Math.random() * keen : 0
    h.glanceIn = h.glance + 1.5 + Math.random() * 4
  }
  h.glance -= dt
  return near && h.glance > 0
}

const v = Array.from({ length: 6 }, () => new THREE.Vector3())
const q = new THREE.Quaternion()

/** The point between the eyes, and a little up. */
export function eyesOf(body: Pick<Body<string>, 'bones'>, into: THREE.Vector3): THREE.Vector3 {
  body.bones.head!.getWorldPosition(into)
  into.y += 0.055
  return into
}

export interface Look {
  /** Which way the person faces. */
  yaw: number
  /** What is looked at, in the room. It is changed. */
  goal: THREE.Vector3
  looks: boolean
  talking: boolean
  speaks: boolean
  t: number
}
/** Head and eyes turn to what is looked at. */
export function gaze(h: Head, body: Pick<Body<string>, 'bones' | 'ahead' | 'eyes'>, { yaw, goal, looks, talking, speaks, t }: Look, dt: number): void {
  const { bones } = body
  const head = eyesOf(body, v[0]!)
  const way = goal.sub(head)
  // Eyes are never quite still: they hop between the eyes and the mouth of the other.
  h.dart -= dt
  if (h.dart < 0) {
    h.dart = 0.5 + Math.random() * 1.7
    h.dartYaw = (Math.random() - 0.5) * (looks ? 0.05 : 0.16)
    h.dartPitch = (Math.random() - 0.6) * (looks ? 0.05 : 0.08)
    if (Math.random() < 0.28) h.blinkIn = 0
  }
  const wanted = { yaw: Math.atan2(-way.x, -way.z) - yaw, pitch: Math.atan2(way.y, Math.hypot(way.x, way.z)) }
  wanted.yaw = Math.atan2(Math.sin(wanted.yaw), Math.cos(wanted.yaw))
  const reachable = Math.abs(wanted.yaw) < 1.9
  const nod = speaks ? Math.sin(h.said * 5.2) * 0.035 + Math.sin(h.said * 2.9 + 1) * 0.03 : 0
  h.yaw = damp(h.yaw, reachable ? clamp(wanted.yaw * 0.88, -1.12, 1.12) : 0, looks ? 5 : 3.4, dt)
  h.pitch = damp(h.pitch, clamp(wanted.pitch * 0.85, -0.75, 0.4) + nod, 5, dt)
  const bone = bones.head!
  const face = v[1]!.copy(body.ahead.head).applyQuaternion(bone.getWorldQuaternion(q))
  const have = { yaw: Math.atan2(-face.x, -face.z) - yaw, pitch: Math.asin(clamp(face.y, -1, 1)) }
  const side = v[2]!
  const turnBy = (b: THREE.Object3D, by: number, up: number) => {
    turn(b, q.setFromAxisAngle(UP, by))
    turn(b, q.setFromAxisAngle(side.set(Math.cos(yaw + h.yaw), 0, -Math.sin(yaw + h.yaw)), up))
  }
  const [dy, dp] = [Math.atan2(Math.sin(h.yaw - have.yaw), Math.cos(h.yaw - have.yaw)), h.pitch - have.pitch]
  turnBy(bones.neck_01!, dy * 0.4, dp * 0.35)
  turnBy(bone, dy * 0.6, dp * 0.65)
  // Whoever listens holds the head a little to one side.
  if (talking) turn(bone, q.setFromAxisAngle(v[3]!.copy(face), Math.sin(t * 0.6) * 0.035 + 0.03))
  for (const s of ['l', 'r'] as const) {
    const eye = bones[`eye_${s}`]!
    eye.quaternion.copy(body.eyes[s])
    eye.updateMatrixWorld(true)
    const ahead = v[3]!.copy(body.ahead[s]).applyQuaternion(eye.getWorldQuaternion(q))
    const from = eye.getWorldPosition(v[4]!)
    const to = v[5]!.copy(way).add(head).sub(from)
    const e = { yaw: Math.atan2(-to.x, -to.z) - Math.atan2(-ahead.x, -ahead.z), pitch: Math.atan2(to.y, Math.hypot(to.x, to.z)) - Math.asin(clamp(ahead.y, -1, 1)) }
    e.yaw = clamp(Math.atan2(Math.sin(e.yaw), Math.cos(e.yaw)), -0.5, 0.5) + h.dartYaw
    if (s === 'l') {
      h.eyeYaw = damp(h.eyeYaw, e.yaw, 22, dt)
      h.eyePitch = damp(h.eyePitch, clamp(e.pitch, -0.34, 0.26) + h.dartPitch, 22, dt)
    }
    turn(eye, q.setFromAxisAngle(UP, h.eyeYaw))
    turn(eye, q.setFromAxisAngle(side.set(-ahead.z, 0, ahead.x).normalize().negate(), -h.eyePitch))
  }
}

export interface Mood {
  speaks: boolean
  smile: number
  raise: number
  frown: number
  /** How far the eyes are narrowed when they do not blink. */
  squint: number
  /** How far the mouth opens by itself, for a laugh. */
  open?: number
  /** How far the lips are pushed out, to blow. */
  round?: number
}
/** Lids, mouth and brows. */
export function express(h: Head, faces: readonly THREE.SkinnedMesh[], { speaks, smile, raise, frown, squint, open = 0, round = 0 }: Mood, dt: number): void {
  h.blinkIn -= dt
  h.blink += dt
  if (h.blinkIn < 0) {
    h.blink = 0
    h.blinkIn = 2.2 + Math.random() * 4.2
  }
  const lid = h.blink < 0.07 ? h.blink / 0.07 : h.blink < 0.10 ? 1 : Math.max(0, 1 - (h.blink - 0.10) / 0.13)
  const f = h.face
  const chat = speaks ? Math.max(0, Math.sin(h.said * 11.3) * 0.5 + Math.sin(h.said * 17.9 + 0.7) * 0.35 + 0.25) * smooth(h.said, 0, 0.15) * (1 - smooth(h.said, 2.3, 2.85)) : 0
  f.open = damp(f.open, Math.max(open, Math.min(0.62, chat * 0.62)), 26, dt)
  f.round = damp(f.round, speaks ? Math.max(0, Math.sin(h.said * 7.1 + 1.3)) * 0.30 : round, 16, dt)
  f.smile = damp(f.smile, smile, 3, dt)
  f.raise = damp(f.raise, raise, 7, dt)
  f.frown = damp(f.frown, frown, 4, dt)
  f.blink = Math.max(lid, squint + Math.max(0, -h.eyePitch) * 0.9)
  for (const mesh of faces) for (const s of SHAPES) mesh.morphTargetInfluences![mesh.morphTargetDictionary![s]!] = f[s]
}

/** The soft shadow below somebody: one for the body, and one for each foot, fainter the higher it is. */
export function useFeet(root: RefObject<THREE.Group>, bones: Record<string, THREE.Object3D>) {
  const under = useRef<(THREE.Mesh | null)[]>([])
  const spots = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()] as const, [])
  const set = useMemo(
    () => () => {
      const g = root.current
      ;(['l', 'r'] as const).forEach((s, i) => {
        const [heel, toe, shade] = [g.worldToLocal(bones[`foot_${s}`]!.getWorldPosition(spots[0])), g.worldToLocal(bones[`ball_${s}`]!.getWorldPosition(spots[1])), under.current[i]!]
        const up = Math.min(heel.y - 0.075, toe.y - 0.012)
        shade.position.set(lerp(heel.x, toe.x, 0.7), 0.016 + i * 0.0006 - g.position.y, lerp(heel.z, toe.z, 0.7))
        shade.rotation.set(-Math.PI / 2, 0, Math.atan2(heel.x - toe.x, heel.z - toe.z))
        ;(shade.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - smooth(up, 0.004, 0.13))
      })
    },
    [root, bones, spots],
  )
  const shades = (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0145, 0]} renderOrder={1}>
        <planeGeometry args={[1.3, 1.1]} />
        <meshBasicMaterial color="#000000" map={dot} transparent opacity={0.5} depthWrite={false} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(o) => void (under.current[i] = o)} renderOrder={1}>
          <planeGeometry args={[0.28, 0.56]} />
          <meshBasicMaterial color="#000000" map={dot} transparent depthWrite={false} />
        </mesh>
      ))}
    </>
  )
  return { set, shades }
}

/** A tool with a place of its own, that glides from one to the next instead of jumping. */
export interface Tool {
  at: THREE.Vector3
  turn: THREE.Quaternion
  goal: THREE.Vector3
  face: THREE.Quaternion
}
export const tool = (): Tool => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion(), goal: new THREE.Vector3(), face: new THREE.Quaternion() })
export function glide(thing: Tool, soon: number, dt: number, atOnce: boolean): void {
  if (atOnce) {
    thing.at.copy(thing.goal)
    thing.turn.copy(thing.face)
    return
  }
  const k = 1 - Math.exp(-soon * dt)
  thing.at.lerp(thing.goal, k)
  thing.turn.slerp(thing.face, k)
}

const basis = new THREE.Matrix4()
const [ax, ay, az] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
/** Turns a tool so that its z runs along `way`, and its y as nearly as possible along `up`. */
export function aim(into: THREE.Quaternion, way: THREE.Vector3, up: THREE.Vector3): void {
  az.copy(way).normalize()
  ax.crossVectors(up, az).normalize()
  ay.crossVectors(az, ax)
  into.setFromRotationMatrix(basis.makeBasis(ax, ay, az))
}
