/**
 * Bram, the blacksmith. What he does comes from bram/mind.ts. Here it becomes a body: four recorded clips for standing, walking,
 * talking and sitting, and on top of them hands that really hold his tools, eyes that look at somebody, and a face that moves.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { smooth } from '../../sim/maths'
import { airOf } from '../../sim/weather'
import { useGame } from '../../state/game'
import { meshesOf } from '../art/Room'
import { useLoading } from '../art/progress'
import { movingMaterial } from '../art/surfaces'
import { turn } from '../character/arms'
import { grasp, type Grip, HAND_BONES, type Hand, lay, readHand, ROUND } from '../character/hands'
import { dot } from '../materials'
import { type Level, useLevel } from '../quality'
import { player, pulse } from '../runtime'
import { BLOCKS } from '../sky/beam'
import { hammerAt, leafAt, PUMP, READY, BEAT } from './bram/mind'
import { smith } from './bram/smith'
import { SMITHY, skyAbove } from './plan'
import speeds from './smith.json'
import { useLoose } from './Square'

const { damp, lerp, clamp } = THREE.MathUtils
const { anvil, coals } = SMITHY
const UP = new THREE.Vector3(0, 1, 0)

/** Between orange walls a neutral grey looks blue. So his is a little warm. */
const WARM = new THREE.Color(1.22, 1.0, 0.76)

/** Which pictures each part of him wears. */
const PAINT: Record<string, [string, THREE.MeshStandardMaterialParameters?]> = {
  'body/head': ['smithskin', { envMapIntensity: 0.9 }],
  'body/arms': ['smithskin', { envMapIntensity: 0.8 }],
  'body/eyes': ['smitheye', { roughness: 0.07, envMapIntensity: 1.5 }],
  'body/teeth': ['clay', { roughness: 0.5, envMapIntensity: 0.3 }],
  'body/beard': ['smithhair', { color: WARM, roughness: 0.82, envMapIntensity: 0.5, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }],
  'body/lashes': ['smithhair', { color: WARM, roughness: 1, envMapIntensity: 0.3, transparent: true, depthWrite: false, opacity: 0.85, side: THREE.DoubleSide }],
  'outfit/shirt': ['linen', { envMapIntensity: 0.4, side: THREE.DoubleSide }],
  'outfit/trousers': ['wool', { envMapIntensity: 0.4 }],
  'outfit/boots': ['leather', { roughness: 0.92, envMapIntensity: 0.6 }],
  'outfit/apron': ['smithhide', { envMapIntensity: 0.6 }],
  'outfit/belt': ['smithhide', { envMapIntensity: 0.6 }],
  'outfit/buckle': ['iron'],
}
/** Hair is drawn twice: first what is dense, sharp and in front of what lies behind it, then once more its thin ends, as faint as they are. */
const FRINGE: THREE.MeshStandardMaterialParameters = { color: WARM, roughness: 0.82, envMapIntensity: 0.5, transparent: true, depthWrite: false, alphaTest: 0.02, side: THREE.DoubleSide }
/** Low has no film curve to hold back what is bright: the same grey would be white there. */
const ON_LOW: THREE.MeshStandardMaterialParameters = { color: WARM.clone().multiplyScalar(0.6) }
const SHAPES = ['blink', 'smile', 'frown', 'raise', 'open', 'round'] as const
type Shape = (typeof SHAPES)[number]
const FIST: Grip = { finger: [0.9, 1.15, 0.75], thumb: [0.45, 0.4, 0.45] }
const ON_KNEE: Grip = { finger: [0.35, 0.4, 0.3], thumb: [0.15, 0.15, 0.15] }

/** A tool with a place of its own, that glides from one to the next instead of jumping. */
interface Tool {
  at: THREE.Vector3
  turn: THREE.Quaternion
  goal: THREE.Vector3
  face: THREE.Quaternion
}
const tool = (): Tool => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion(), goal: new THREE.Vector3(), face: new THREE.Quaternion() })

const basis = new THREE.Matrix4()
const [ax, ay, az] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
/** Turns a tool so that its z runs along `way`, and its y as nearly as possible along `up`. */
function aim(into: THREE.Quaternion, way: THREE.Vector3, up: THREE.Vector3): void {
  az.copy(way).normalize()
  ax.crossVectors(up, az).normalize()
  ay.crossVectors(az, ax)
  into.setFromRotationMatrix(basis.makeBasis(ax, ay, az))
}

const TOOL_LIGHT = [0.55, 0.22, 0.2] as const

function usePerson(level: Level) {
  const { smith: gltf } = useLoading((s) => s.village)!
  const body = useMemo(() => {
    const { scene, animations } = gltf
    const bones: Record<string, THREE.Object3D> = {}
    scene.traverse((o) => void ((o as THREE.Bone).isBone && (bones[o.name] = o)))
    scene.updateMatrixWorld(true)
    const hands = (scene.userData.hands ??= { l: readHand(bones, 'l'), r: readHand(bones, 'r') }) as Record<'l' | 'r', Hand>
    const own = (bone: THREE.Object3D) => new THREE.Vector3(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert())
    /** Which way head and eyes look, in their own axes. */
    const ahead = (scene.userData.ahead ??= { head: own(bones.head!), l: own(bones.eye_l!), r: own(bones.eye_r!) }) as Record<'head' | 'l' | 'r', THREE.Vector3>
    const eyes = (scene.userData.eyes ??= { l: bones.eye_l!.quaternion.clone(), r: bones.eye_r!.quaternion.clone() }) as Record<'l' | 'r', THREE.Quaternion>
    const mixer = new THREE.AnimationMixer(scene)
    const play = (name: string) => {
      const clip = animations.find((a) => a.name === name)!
      return { action: mixer.clipAction(clip).play().setEffectiveWeight(0), length: clip.duration }
    }
    const bent = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', ...HAND_BONES].map((n) => ({ bone: bones[n]!, clip: bones[n]!.quaternion.clone() }))
    return { scene, bones, hands, ahead, eyes, bent, mixer, stand: play('stand'), walk: play('walk'), talk: play('talk'), sit: play('sit') }
  }, [gltf])
  const worn = useMemo(() => meshesOf<THREE.SkinnedMesh>(gltf.scene, level), [gltf, level])
  const paints = useMemo(() => worn.map(({ name }) => movingMaterial(PAINT[name]![0], level, { ...PAINT[name]![1], ...(level === 'low' && name === 'body/beard' ? ON_LOW : {}) }, undefined, true, undefined, shelter)), [worn, level])
  useEffect(() => {
    for (const l of ['high', 'low'] as const) for (const { mesh } of meshesOf<THREE.SkinnedMesh>(gltf.scene, l)) mesh.visible = false
    worn.forEach(({ name, mesh }, i) => {
      Object.assign(mesh, { material: paints[i]!, visible: true, castShadow: false, receiveShadow: false, frustumCulled: false, renderOrder: name === 'body/lashes' ? 1 : -8 })
      mesh.layers.disable(BLOCKS)
    })
    const beard = worn.find(({ name }) => name === 'body/beard')!.mesh
    const fringe = new THREE.SkinnedMesh(beard.geometry, movingMaterial('smithhair', level, level === 'low' ? { ...FRINGE, ...ON_LOW } : FRINGE, undefined, true, undefined, shelter))
    fringe.bind(beard.skeleton, beard.bindMatrix)
    fringe.position.copy(beard.position)
    fringe.quaternion.copy(beard.quaternion)
    fringe.scale.copy(beard.scale)
    Object.assign(fringe, { frustumCulled: false, renderOrder: 2, morphTargetDictionary: beard.morphTargetDictionary, morphTargetInfluences: beard.morphTargetInfluences })
    beard.parent!.add(fringe)
    if (level !== 'low')
      for (const { name, mesh } of meshesOf<THREE.SkinnedMesh>(gltf.scene, 'low')) {
        if (/lashes|eyes|teeth|buckle/.test(name)) continue
        Object.assign(mesh, { material: unseen, visible: true, castShadow: true, receiveShadow: false, frustumCulled: false, renderOrder: 9 })
        mesh.layers.enable(BLOCKS)
      }
    return () => {
      paints.forEach((p) => p.dispose())
      fringe.removeFromParent()
      ;(fringe.material as THREE.Material).dispose()
    }
  }, [gltf, worn, paints, level])
  const faces = useMemo(() => worn.filter(({ mesh }) => mesh.morphTargetDictionary).map(({ mesh }) => mesh), [worn])
  return { body, faces }
}
/** How much of the sky he sees. */
const shelter = { value: 1 }
const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })

export function Bram({ shown }: { shown: boolean }) {
  const level = useLevel()
  const { body, faces } = usePerson(level)
  const root = useRef<THREE.Group>(null!)
  const things = useRef<Record<'hammer' | 'tongs' | 'mug', THREE.Group | null>>({ hammer: null, tongs: null, mug: null })
  const hammer = useLoose('hammer', TOOL_LIGHT)
  const tongs = useLoose('tongs', TOOL_LIGHT)
  const mug = useLoose('mug', TOOL_LIGHT)
  const iron = useLoose('iron', TOOL_LIGHT)
  const under = useRef<(THREE.Mesh | null)[]>([])

  const now = useMemo(
    () => ({
      face: Object.fromEntries(SHAPES.map((s) => [s, 0])) as Record<Shape, number>,
      moving: 0, step: 0, sits: 0, talks: 0, lean: 0, twist: 0,
      right: 0, left: 0, lift: 0, pull: 0,
      yaw: 0, pitch: 0, eyeYaw: 0, eyePitch: 0,
      blinkIn: 2, blink: 9, dart: 0, dartYaw: 0, dartPitch: 0, glance: 0, glanceIn: 3,
      line: '', said: 99, raised: { l: false, r: false },
      hammer: tool(), tongs: tool(), mug: tool(), first: true,
    }),
    [],
  )
  const v = useMemo(() => Array.from({ length: 12 }, () => new THREE.Vector3()), [])
  const q = useMemo(() => new THREE.Quaternion(), [])

  useFrame(({ clock }, frame) => {
    if (!shown) {
      now.first = true
      return
    }
    const dt = Math.min(frame, 0.1)
    const t = clock.elapsedTime
    const game = useGame.getState()
    const m = smith.mind
    if (!m) return
    const air = airOf(game.world)
    const talking = game.talk !== null
    // In a menu or behind the Ledger the world holds its breath, and so does he.
    const still = game.ledger !== null || game.settingsOpen
    const sitting = m.busy === 'sit' && !m.going
    const g = root.current
    g.visible = !m.indoors
    things.current.mug!.visible = sitting && !m.indoors

    // How he holds himself: standing, walking, talking and sitting melt into each other.
    now.moving = damp(now.moving, m.speed, 9, dt)
    now.sits = damp(now.sits, sitting ? 1 : 0, 4, dt)
    const key = game.talk ? game.talk.lines[game.talk.at]! : ''
    if (key !== now.line) {
      now.line = key
      now.said = 0
    }
    now.said += dt
    const speaks = talking && now.said < 2.9
    now.talks = damp(now.talks, talking && !sitting ? (speaks ? 1 : 0.12) : 0, 3.2, dt)
    const { bones, hands, bent, mixer, stand, walk, talk, sit } = body
    for (const b of bent) b.bone.quaternion.copy(b.clip)
    const w = smooth(Math.abs(now.moving), 0.05, 0.6)
    const before = now.step
    now.step = (now.step + 1 + (dt * Math.sign(now.moving) * clamp(Math.abs(now.moving) / speeds.speed.walk, 0.4, 1.3)) / walk.length) % 1
    if (m.speed > 0.3 && (now.step < before || (before < 0.5 && now.step >= 0.5))) pulse('smithStep')
    const set = (a: typeof stand, weight: number, at: number) => {
      a.action.setEffectiveWeight(weight)
      a.action.time = at * a.length
    }
    const upright = 1 - now.sits
    set(walk, w * upright, now.step)
    set(talk, (1 - w) * upright * now.talks, (t / talk.length) % 1)
    set(stand, (1 - w) * upright * (1 - now.talks), (t / stand.length / 1.25) % 1)
    set(sit, now.sits, (t / sit.length / 2.2) % 1)
    mixer.update(0)
    for (const b of bent) b.clip.copy(b.bone.quaternion)

    g.position.set(m.x, lerp(0, SMITHY.seat.top - 0.47, now.sits), m.z)
    g.rotation.y = m.yaw
    const forward = v[0]!.set(-Math.sin(m.yaw), 0, -Math.cos(m.yaw))
    const right = v[1]!.set(Math.cos(m.yaw), 0, -Math.sin(m.yaw))

    // His back: bent over the anvil and into every blow, and leaning on the lever.
    const busy = !m.going && !talking && !still
    const strikes = busy && m.busy === 'hammer'
    const height = strikes ? hammerAt(m.since, m.blows) : 0
    now.lift = strikes ? height : damp(now.lift, 0, 8, dt)
    const pumping = busy && m.busy === 'pump' && m.since > 0.5
    const stroke = pumping ? 0.5 - 0.5 * Math.cos(((m.since % PUMP) / PUMP) * Math.PI * 2) : 0
    smith.pump = damp(smith.pump, stroke, 12, dt)
    smith.full = damp(smith.full, pumping ? 0.25 + 0.75 * stroke : 0.12, pumping ? 9 : 1.2, dt)
    smith.blown = damp(smith.blown, m.blown, 3, dt)
    // The recorded talker stoops. He does not.
    now.lean = damp(now.lean, talking && !sitting ? -0.13 : strikes ? 0.30 : busy && m.busy === 'heat' ? 0.16 : busy && m.busy === 'cool' ? 0.34 : pumping ? 0.10 + stroke * 0.22 : 0, 7, dt)
    now.twist = damp(now.twist, strikes ? 1 : 0, 7, dt)
    const bow = now.lean + now.twist * (0.10 - now.lift * 0.18)
    bones.spine_01!.rotateX(bow * 0.45)
    bones.spine_02!.rotateX(bow * 0.40)
    bones.spine_03!.rotateX(bow * 0.25)
    // The right shoulder goes back with the hammer and comes forward with it.
    bones.spine_02!.rotateY(now.twist * (0.16 - now.lift * 0.42))
    bones.spine_03!.rotateY(now.twist * (0.10 - now.lift * 0.22))
    g.updateMatrixWorld(true)

    // ---------------------------------------------------------------- tools
    const place = (thing: Tool, soon: number) => {
      if (now.first) {
        thing.at.copy(thing.goal)
        thing.turn.copy(thing.face)
      } else {
        const k = 1 - Math.exp(-soon * dt)
        thing.at.lerp(thing.goal, k)
        thing.turn.slerp(thing.face, k)
      }
    }
    const local = (into: THREE.Vector3, f: number, r: number, y: number) => into.set(m.x, y, m.z).addScaledVector(forward, f).addScaledVector(right, r)
    const top = anvil.top
    // The hammer lies on the anvil until he needs it.
    const has = strikes && m.since > 0.35
    if (has) {
      const h = now.lift
      const low = v[2]!.copy(forward).multiplyScalar(0.86).addScaledVector(right, -0.51)
      const high = v[3]!.copy(forward).multiplyScalar(-0.42).addScaledVector(right, 0.06).addScaledVector(UP, 0.9)
      const way = v[4]!.copy(low).multiplyScalar(Math.cos((h * Math.PI) / 2)).addScaledVector(high, Math.sin((h * Math.PI) / 2)).normalize()
      const face = v[5]!.copy(UP).multiplyScalar(Math.cos((h * Math.PI) / 2)).addScaledVector(forward, -Math.sin((h * Math.PI) / 2))
      aim(now.hammer.face, way, face)
      // On the beat the head, not the hand, is on the iron.
      now.hammer.goal.set(anvil.x, top + 0.085, anvil.z).addScaledVector(low, -0.27)
      now.hammer.goal.addScaledVector(UP, 0.56 * Math.sin((h * Math.PI) / 2)).addScaledVector(forward, -0.20 * h).addScaledVector(right, 0.16 * h)
      place(now.hammer, m.since < READY ? 14 : 60)
    } else {
      now.hammer.goal.set(anvil.x - 0.015, top + 0.028, anvil.z - 0.20)
      aim(now.hammer.face, v[2]!.set(0.96, -0.02, 0.28), v[3]!.set(0.28, 0.0, -0.96))
      place(now.hammer, 9)
    }
    // The tongs hold the iron in the coals, on the anvil, or in the trough. When he is away they stay in the fire.
    const inHand = busy && (m.busy === 'heat' || m.busy === 'hammer' || m.busy === 'cool')
    const shift = strikes ? Math.floor((m.since - READY) / BEAT) : 0
    if (inHand && m.busy === 'hammer') {
      // From his left hip, low, across to the iron: his hand stays where his arm hangs.
      const way = v[2]!.copy(forward).multiplyScalar(0.79).addScaledVector(right, 0.61).addScaledVector(UP, -0.17).normalize()
      // Between two blows he turns the iron a little.
      aim(now.tongs.face, way, v[3]!.copy(UP).applyAxisAngle(way, (shift % 4 < 2 ? 0 : 1) * 1.5))
      now.tongs.goal.set(anvil.x, top + 0.012, anvil.z).addScaledVector(way, -0.29)
    } else if (inHand && m.busy === 'cool') {
      const dip = smooth(m.since, 0.8, 1.2) * (1 - smooth(m.since, 3.3, 3.8))
      const way = v[2]!.copy(forward).multiplyScalar(0.62).addScaledVector(UP, -0.62 - 0.2 * dip).normalize()
      aim(now.tongs.face, way, v[3]!.copy(UP))
      local(now.tongs.goal, 0.50, -0.16, 1.0 - 0.16 * dip)
    } else {
      const stir = inHand ? Math.sin(m.since * 1.3) * 0.035 : 0
      const way = v[2]!.set(-0.97, -0.17, stir).normalize()
      aim(now.tongs.face, way, v[3]!.copy(UP))
      now.tongs.goal.set(coals.x, coals.y + 0.035, coals.z + 0.04 + stir).addScaledVector(way, -0.27)
    }
    place(now.tongs, inHand ? 12 : 7)
    // A mug, on his knee, and now and then on its way up.
    const sip = sitting && !talking ? smooth(t % 19, 1, 2.2) * (1 - smooth(t % 19, 4.2, 5.4)) : 0
    local(now.mug.goal, lerp(0.12, 0.09, sip), lerp(0.17, 0.03, sip), lerp(0.70, 1.05, sip))
    now.mug.face.setFromAxisAngle(right, sip * -0.62)
    place(now.mug, 9)
    now.first = false
    for (const name of ['hammer', 'tongs', 'mug'] as const) {
      things.current[name]!.position.copy(now[name].at)
      things.current[name]!.quaternion.copy(now[name].turn)
    }
    heat.value = m.iron
    shelter.value = damp(shelter.value, skyAbove(m.x, m.z), 4, dt)

    // ---------------------------------------------------------------- hands
    const spot = v[6]!
    const [fingers, palm, pole] = [v[7]!, v[8]!, v[9]!]
    /** What the tests look at: how far each palm is off, and how far each wrist is bent. */
    const note = (s: 'l' | 'r', off: number, weight: number) => {
      if (weight < 0.97) return
      smith.miss[s] = off
      smith.bend[s] = hands[s].bend
    }
    const hold = (s: 'l' | 'r', at: THREE.Vector3, way: THREE.Vector3, thick: number, weight: number, grip = ROUND) => note(s, grasp(hands[s], at, way, thick, pole, grip, weight), weight)
    smith.miss.l = smith.miss.r = smith.bend.l = smith.bend.r = null
    const grips = busy ? 1 : 0
    now.right = damp(now.right, has ? 1 : pumping ? 1 : sitting ? 1 : busy && m.busy === 'heat' ? 1 : 0, 9, dt)
    now.left = damp(now.left, inHand && m.since > 0.2 ? grips : sitting ? 1 : 0, 9, dt)
    const along = v[10]!
    if (has || (strikes && now.right > 0.02)) {
      pole.copy(right).addScaledVector(UP, -0.35 + now.lift * 0.5).addScaledVector(forward, -0.6)
      along.set(0, 0, 1).applyQuaternion(now.hammer.turn)
      hold('r', now.hammer.at, along, 0.018, now.right, FIST)
    } else if (pumping || (m.busy === 'pump' && now.right > 0.02)) {
      pole.copy(right).addScaledVector(UP, -0.8)
      along.copy(right).multiplyScalar(-1)
      hold('r', smith.handle, along, 0.018, now.right, FIST)
    } else if (sitting) {
      pole.copy(right).addScaledVector(UP, -0.7)
      along.copy(UP).applyQuaternion(now.mug.turn)
      hold('r', spot.copy(now.mug.at).addScaledVector(right, 0.045).addScaledVector(along, 0.055), along, 0.012, now.right * now.sits, FIST)
    } else if (busy && m.busy === 'heat') {
      // Waiting for the iron, his free hand rests on his belt.
      pole.copy(right).addScaledVector(forward, -0.5)
      note('r', lay(hands.r, local(spot, 0.06, 0.215, 1.035), fingers.copy(forward).addScaledVector(UP, -0.35).addScaledVector(right, -0.25).normalize(), palm.copy(right).multiplyScalar(-1), pole, ON_KNEE, now.right), now.right)
    }
    if (now.left > 0.02) {
      pole.copy(right).multiplyScalar(-1).addScaledVector(UP, -0.8)
      if (sitting) {
        local(spot, 0.13, -0.20, 0.685)
        note('l', lay(hands.l, spot, fingers.copy(forward).addScaledVector(right, 0.25).normalize(), palm.set(0, -1, 0), pole, ON_KNEE, now.left * now.sits), now.left * now.sits)
      } else {
        along.set(0, 0, 1).applyQuaternion(now.tongs.turn)
        hold('l', spot.copy(now.tongs.at).addScaledVector(along, m.busy === 'heat' ? -0.33 : -0.26), along, 0.018, now.left, FIST)
      }
    }
    if (busy && m.busy === 'boards') {
      // Both hands on the shutter: at its lower edge while that is high, and flat against the boards when it hangs.
      const leaf = leafAt(smith.shut)
      for (const [side, s] of [['r', 1], ['l', -1]] as const) {
        spot.set(leaf.x - 0.02, leaf.y, m.z).addScaledVector(right, s * 0.24)
        pole.copy(right).multiplyScalar(s).addScaledVector(UP, -0.8)
        note(side, lay(hands[side], spot, fingers.copy(UP).addScaledVector(forward, 0.25), palm.copy(forward), pole, ON_KNEE, leaf.held), leaf.held)
      }
    }

    // ---------------------------------------------------------------- eyes and face
    const head = bones.head!.getWorldPosition(v[2]!)
    head.y += 0.055
    const guest = v[3]!.set(player.x, 1.52, player.z)
    const near = Math.hypot(player.x - m.x, player.z - m.z)
    // At work he looks up now and then to see who stands there. At rest he looks for longer.
    now.glanceIn -= dt
    if (now.glanceIn < 0) {
      now.glance = near < 4.6 && !strikes ? 1.6 + Math.random() * (sitting || m.busy === 'watch' ? 4 : 1.6) : 0
      now.glanceIn = now.glance + 1.5 + Math.random() * 4
    }
    now.glance -= dt
    const looks = talking || (near < 4.6 && now.glance > 0 && !(strikes && m.since > READY - 0.3))
    const goal = v[4]!
    if (looks) goal.copy(guest)
    else if (strikes) goal.set(anvil.x, top, anvil.z)
    else if (busy && (m.busy === 'heat' || pumping)) goal.set(coals.x, coals.y, coals.z)
    else if (busy && m.busy === 'cool') goal.set(SMITHY.trough.x, 0.5, SMITHY.trough.z)
    else goal.copy(head).addScaledVector(forward, 6).add(v[5]!.set(Math.sin(t * 0.31) * 1.6, -0.55 + Math.sin(t * 0.23) * 0.3, Math.cos(t * 0.27) * 1.6))
    const way = goal.sub(head)
    // Eyes are never quite still: they hop between his eyes and his mouth.
    now.dart -= dt
    if (now.dart < 0) {
      now.dart = 0.5 + Math.random() * 1.7
      now.dartYaw = (Math.random() - 0.5) * (looks ? 0.05 : 0.16)
      now.dartPitch = (Math.random() - 0.6) * (looks ? 0.05 : 0.08)
      if (Math.random() < 0.28) now.blinkIn = 0
    }
    const wanted = { yaw: Math.atan2(-way.x, -way.z) - m.yaw, pitch: Math.atan2(way.y, Math.hypot(way.x, way.z)) }
    wanted.yaw = Math.atan2(Math.sin(wanted.yaw), Math.cos(wanted.yaw))
    const reachable = Math.abs(wanted.yaw) < 1.9
    const nod = speaks ? Math.sin(now.said * 5.2) * 0.035 + Math.sin(now.said * 2.9 + 1) * 0.03 : 0
    now.yaw = damp(now.yaw, reachable ? clamp(wanted.yaw * 0.88, -1.12, 1.12) : 0, looks ? 5 : 3.4, dt)
    now.pitch = damp(now.pitch, clamp(wanted.pitch * 0.85, -0.75, 0.4) + nod, 5, dt)
    const bone = bones.head!
    const face = v[5]!.copy(body.ahead.head).applyQuaternion(bone.getWorldQuaternion(q))
    const have = { yaw: Math.atan2(-face.x, -face.z) - m.yaw, pitch: Math.asin(clamp(face.y, -1, 1)) }
    const side = v[11]!
    const turnBy = (b: THREE.Object3D, yaw: number, pitch: number) => {
      turn(b, q.setFromAxisAngle(UP, yaw))
      turn(b, q.setFromAxisAngle(side.set(Math.cos(m.yaw + now.yaw), 0, -Math.sin(m.yaw + now.yaw)), pitch))
    }
    const [dy, dp] = [Math.atan2(Math.sin(now.yaw - have.yaw), Math.cos(now.yaw - have.yaw)), now.pitch - have.pitch]
    turnBy(bones.neck_01!, dy * 0.4, dp * 0.35)
    turnBy(bone, dy * 0.6, dp * 0.65)
    // He holds his head a little to one side when he listens.
    if (talking) turn(bone, q.setFromAxisAngle(v[6]!.copy(face), Math.sin(t * 0.6) * 0.035 + 0.03))
    for (const s of ['l', 'r'] as const) {
      const eye = bones[`eye_${s}`]!
      eye.quaternion.copy(body.eyes[s])
      eye.updateMatrixWorld(true)
      const ahead = v[6]!.copy(body.ahead[s]).applyQuaternion(eye.getWorldQuaternion(q))
      const from = eye.getWorldPosition(v[7]!)
      const to = v[8]!.copy(way).add(head).sub(from)
      const e = { yaw: Math.atan2(-to.x, -to.z) - Math.atan2(-ahead.x, -ahead.z), pitch: Math.atan2(to.y, Math.hypot(to.x, to.z)) - Math.asin(clamp(ahead.y, -1, 1)) }
      e.yaw = clamp(Math.atan2(Math.sin(e.yaw), Math.cos(e.yaw)), -0.5, 0.5) + now.dartYaw
      if (s === 'l') {
        now.eyeYaw = damp(now.eyeYaw, e.yaw, 22, dt)
        now.eyePitch = damp(now.eyePitch, clamp(e.pitch, -0.34, 0.26) + now.dartPitch, 22, dt)
      }
      turn(eye, q.setFromAxisAngle(UP, now.eyeYaw))
      turn(eye, q.setFromAxisAngle(side.set(-ahead.z, 0, ahead.x).normalize().negate(), -now.eyePitch))
    }

    now.blinkIn -= dt
    now.blink += dt
    if (now.blinkIn < 0) {
      now.blink = 0
      now.blinkIn = 2.2 + Math.random() * 4.2
    }
    const lid = now.blink < 0.07 ? now.blink / 0.07 : now.blink < 0.10 ? 1 : Math.max(0, 1 - (now.blink - 0.10) / 0.13)
    const f = now.face
    // Each line begins with raised brows, and most end in a smile that is more in the eyes than in the beard.
    const chat = speaks ? Math.max(0, Math.sin(now.said * 11.3) * 0.5 + Math.sin(now.said * 17.9 + 0.7) * 0.35 + 0.25) * smooth(now.said, 0, 0.15) * (1 - smooth(now.said, 2.3, 2.85)) : 0
    f.open = damp(f.open, Math.min(0.62, chat * 0.62), 26, dt)
    f.round = damp(f.round, speaks ? Math.max(0, Math.sin(now.said * 7.1 + 1.3)) * 0.30 : 0, 16, dt)
    f.smile = damp(f.smile, talking ? (now.said > 2.2 ? 0.62 : 0.26) : looks ? 0.24 : sitting ? 0.12 : 0, 3, dt)
    f.raise = damp(f.raise, talking && now.said < 0.9 ? 0.55 : looks && now.glance > 1.4 ? 0.3 : 0.04, 7, dt)
    f.frown = damp(f.frown, strikes ? 0.6 : busy && m.busy === 'heat' && !looks ? 0.35 : air.rain > 0.5 && !looks ? 0.25 : 0, 4, dt)
    // Heat and smoke make him narrow his eyes.
    f.blink = Math.max(lid, strikes ? 0.16 : 0.06 + Math.max(0, -now.eyePitch) * 0.9)
    for (const mesh of faces) for (const s of SHAPES) mesh.morphTargetInfluences![mesh.morphTargetDictionary![s]!] = f[s]

    // ---------------------------------------------------------------- where he stands
    ;(['l', 'r'] as const).forEach((s, i) => {
      const [heel, toe, shade] = [g.worldToLocal(bones[`foot_${s}`]!.getWorldPosition(v[2]!)), g.worldToLocal(bones[`ball_${s}`]!.getWorldPosition(v[3]!)), under.current[i]!]
      const up = Math.min(heel.y - 0.075, toe.y - 0.012)
      shade.position.set(lerp(heel.x, toe.x, 0.7), 0.016 + i * 0.0006 - g.position.y, lerp(heel.z, toe.z, 0.7))
      shade.rotation.set(-Math.PI / 2, 0, Math.atan2(heel.x - toe.x, heel.z - toe.z))
      ;(shade.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - smooth(up, 0.004, 0.13))
      if (up > 0.03) now.raised[s] = true
      else if (up < 0.014) now.raised[s] = false
    })
  })

  const heat = useMemo(() => ({ value: 1 }), [])
  useEffect(() => {
    for (const p of iron.parts) p.material.uniforms.glows = heat
  }, [iron, heat])
  const drawn = (parts: ReturnType<typeof useLoose>['parts']) => parts.map((p) => <mesh key={p.name} geometry={p.geometry} material={p.material} />)
  return (
    <>
      <group ref={root}>
        <primitive object={body.scene} rotation={[0, Math.PI, 0]} />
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
      </group>
      <group ref={(o) => void (things.current.hammer = o)}>{drawn(hammer.parts)}</group>
      <group ref={(o) => void (things.current.tongs = o)}>
        {drawn(tongs.parts)}
        {/* The iron, held at its cold end. */}
        <group position={[0, 0, 0.27]}>{drawn(iron.parts)}</group>
      </group>
      <group ref={(o) => void (things.current.mug = o)}>{drawn(mug.parts)}</group>
    </>
  )
}
