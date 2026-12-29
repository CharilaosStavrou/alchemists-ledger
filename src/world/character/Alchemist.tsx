import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { INGREDIENT_LOOK } from '../../data/look'
import { useGame } from '../../state/game'
import { liquidMaterial } from '../art/glassware'
import { art } from '../art/load'
import { meshesOf } from '../art/Room'
import speeds from '../art/person.json'
import { movingMaterial } from '../art/surfaces'
import { MORTAR, STATIONS, STOOL, type StationId } from '../layout'
import { dot } from '../materials'
import { useSettings } from '../../state/settings'
import { useLevel } from '../quality'
import { player, pouring, pulse, since } from '../runtime'
import { stickNow } from '../stations/ElsasTools'
import { pestleNow } from '../stations/Mortar'
import { INN } from '../square/plan'
import { brewColour, CarriedBottle, CarriedCrate } from '../stations/Bottling'
import { turn } from './arms'
import { CORNER, CUPPED, FLAT, grasp, HAND_BONES, lay, readHand, ROUND, type Grip, type Hand } from './hands'
import { BLOCKS, onlyForShadows } from '../sky/beam'
import { showsHands } from './closet'
import { useOutfit } from './outfit'
import { bodyOf, lap, middle, paint } from './wardrobe'

const { damp, lerp, smoothstep, clamp } = THREE.MathUtils

const turned = (points: [number, number][], sides = 48) => {
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(40), sides)
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3))
  return g
}
const bowl = turned([[0.001, 0.004], [0.05, 0], [0.105, 0.045], [0.122, 0.085], [0.115, 0.087], [0.1, 0.052], [0.045, 0.012], [0.001, 0.01]])
const pail = turned([[0.001, 0.002], [0.074, 0], [0.09, 0.06], [0.104, 0.14], [0.108, 0.146], [0.1, 0.146], [0.086, 0.06], [0.068, 0.01], [0.001, 0.008]])
const mound = turned([[0.108, -0.006], [0.085, 0.012], [0.05, 0.036], [0.02, 0.05], [0.001, 0.053]])
const filling = new THREE.CircleGeometry(0.098, 40).rotateX(-Math.PI / 2)

/** Fades the figure out when the camera has to come very close. */
export const figure = { shown: true, off: { l: 9, r: 9 } }

const ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/
const boneOf = (track: THREE.KeyframeTrack) => track.name.split('.')[0]!

/** One clip becomes two: arms, and everything else. So the legs can walk while the arms carry. */
function halves(name: string): Record<'arms' | 'body', THREE.AnimationClip> {
  const clip = art().person.animations.find((a) => a.name === name)!
  const pick = (arms: boolean) => new THREE.AnimationClip(`${name}-${arms ? 'arms' : 'body'}`, clip.duration, clip.tracks.filter((t) => ARM.test(boneOf(t)) === arms))
  return { arms: pick(true), body: pick(false) }
}

export function Alchemist() {
  const level = useLevel()
  const root = useRef<THREE.Group>(null!)
  const carried = useRef<THREE.Group>(null!)
  const dish = useRef<THREE.Group>(null!)
  const bucket = useRef<THREE.Group>(null!)
  const flask = useRef<THREE.Group>(null!)
  const crate = useRef<THREE.Group>(null!)
  const pile = useRef<THREE.Mesh>(null!)
  const under = useRef<(THREE.Mesh | null)[]>([])

  const body = useMemo(() => {
    const scene = art().person.scene
    const bones: Record<string, THREE.Object3D> = {}
    scene.traverse((o) => void ((o as THREE.Bone).isBone && (bones[o.name] = o)))
    const hands = (scene.userData.hands ??= { l: readHand(bones, 'l'), r: readHand(bones, 'r') }) as Record<'l' | 'r', Hand>
    const mixer = new THREE.AnimationMixer(scene)
    const play = (name: string) => {
      const { arms, body } = halves(name)
      const out = { arms: mixer.clipAction(arms), body: mixer.clipAction(body), length: arms.duration || body.duration }
      for (const a of [out.arms, out.body]) a.play().setEffectiveWeight(0)
      return out
    }
    // What the code bends after the clips have played. The mixer does not write a bone again when its clip stands still.
    const bent = ['spine_01', 'spine_02', 'neck_01', 'head', 'upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', ...HAND_BONES].map((n) => ({ bone: bones[n]!, clip: bones[n]!.quaternion.clone() }))
    return { scene, bones, hands, bent, mixer, idle: play('idle'), walk: play('walk'), stride: play('stride'), carry: play('carry') }
  }, [])

  const look = useOutfit(body.scene, body.bones.head!, level)
  const hands = showsHands(look)
  const skin = useMemo(() => bodyOf(level), [level])
  const paints = useMemo(() => skin.map(({ name }) => paint(name, level)), [skin, level])
  useEffect(() => {
    // What he came with is dressed on him in outfit.ts, from pieces that can be laid over each other.
    for (const of of ['high', 'low'] as const) for (const { mesh } of meshesOf(body.scene, of)) if (!mesh.userData.worn) mesh.visible = false
    skin.forEach(({ name, mesh }, i) => {
      mesh.material = paints[i]!
      mesh.visible = (name !== 'body/hands' || hands) && !(level === 'low' && name === 'body/lenses')
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.frustumCulled = false
      // The figure is usually in front, so it is drawn before the room.
      mesh.renderOrder = name === 'body/lenses' ? 3 : -9
    })
    if (level !== 'low')
      for (const { name, mesh } of bodyOf('low')) {
        if (/lashes|brows|lenses|eyes|spectacles/.test(name) || (name === 'body/hands' && !hands)) continue
        Object.assign(mesh, { material: unseen, visible: true, castShadow: true, receiveShadow: false, frustumCulled: false, renderOrder: 9 })
        // Sun and moon are stopped by him as well.
        mesh.layers.enable(BLOCKS)
        onlyForShadows(mesh)
      }
  }, [skin, paints, hands, level, body])
  useEffect(() => () => paints.forEach((p) => p.dispose()), [paints])

  const looks = useMemo(() => ({ bowl: movingMaterial('table', level, { side: THREE.DoubleSide }), pail: movingMaterial('copper', level, { side: THREE.DoubleSide }), pile: movingMaterial('ash', level) as THREE.MeshStandardMaterial }), [level])
  const liquid = useMemo(liquidMaterial, [])
  const motion = useMemo(() => ({ walk: 0, step: 0, work: 0, carry: 0, reach: 0, stirs: 0, lean: 0, flinch: 0, sit: 0, greet: 0, raised: { l: false, r: false }, rest: { l: 0, r: 0 }, at: null as StationId | null, seat: STOOL_SEAT, turned: 0, turning: 0 }), [])
  const target = useMemo(() => ({ hand: new THREE.Vector3(), pole: new THREE.Vector3(), shoulder: new THREE.Vector3(), fingers: new THREE.Vector3(), palm: new THREE.Vector3() }), [])

  useFrame(({ clock }, frame) => {
    const dt = Math.min(frame, 0.1)
    const { hand, station, phase, risen } = useGame.getState()
    const g = root.current
    g.visible = figure.shown && phase !== 'title'
    g.position.set(player.x, 0, player.z)
    // Before the mirror he turns round once, whenever there is something new to see.
    const { fitting } = useGame.getState()
    if (fitting && fitting.turns !== motion.turned) Object.assign(motion, { turned: fitting.turns, turning: calm() ? 0 : Math.PI * 2 })
    motion.turning = fitting ? Math.max(0, motion.turning - dt * (0.5 + 1.5 * Math.min(1, motion.turning, Math.PI * 2 + 0.6 - motion.turning))) : 0
    g.rotation.y = player.yaw + (fitting ? motion.turning + Math.sin(clock.elapsedTime * 0.5) * 0.16 : 0)
    if (!g.visible) return

    motion.walk = damp(motion.walk, player.speed, 10, dt)
    motion.work = damp(motion.work, station && station !== 'fireside' && station !== 'table' && station !== 'pegs' ? 1 : 0, 6, dt)
    // He sits down once he stands in front of the stool.
    motion.sit = damp(motion.sit, (station === 'fireside' || station === 'table') && player.speed < 0.3 ? 1 : 0, 3.6, dt)
    motion.carry = damp(motion.carry, hand ? 1 : 0, 8, dt)
    motion.stirs = damp(motion.stirs, station === 'cauldron' && !hand && stickNow.held > 0.05 ? 1 : 0, 7, dt)
    // A quick reach forward whenever something is picked up, tipped in or pumped.
    const latest = Math.min(since('reach'), since('scoop'), since('tip'), since('splash'), since('log'), since('unlog'), since('pump'), since('ladle'), since('cork'), since('post'))
    motion.reach = damp(motion.reach, station && latest < 0.4 ? 1 : 0, latest < 0.4 ? 13 : 5, dt)

    // Standing, strolling and striding melt into each other. The feet keep pace with the floor.
    const { idle, walk, stride, carry, mixer, bones, hands, bent } = body
    for (const b of bent) b.bone.quaternion.copy(b.clip)
    const moving = smoothstep(motion.walk, 0.05, 0.7)
    const fast = smoothstep(motion.walk, speeds.speed.walk, speeds.speed.stride)
    const natural = lerp(speeds.speed.walk, speeds.speed.stride, fast)
    const length = lerp(walk.length, stride.length, fast)
    motion.step = (motion.step + (dt * clamp(motion.walk / natural, 0.5, 1.25)) / length) % 1
    const arms = 1 - motion.carry
    const set = (a: typeof idle, weight: number, at: number) => {
      a.body.setEffectiveWeight(weight)
      a.arms.setEffectiveWeight(weight * arms)
      a.body.time = a.arms.time = at * a.length
    }
    set(idle, 1 - moving, (clock.elapsedTime / idle.length) % 1)
    set(walk, moving * (1 - fast), motion.step)
    set(stride, moving * fast, motion.step)
    carry.body.setEffectiveWeight(0)
    carry.arms.setEffectiveWeight(1 - arms)
    carry.arms.time = (0.25 + 0.03 * Math.sin(clock.elapsedTime * 1.3)) * carry.length
    mixer.update(0)
    for (const b of bent) b.clip.copy(b.bone.quaternion)

    // A bang: he jerks back, turns his face away, and has his hands up before he knows it.
    const bang = since('poof')
    motion.flinch = damp(motion.flinch, bang < 0.75 ? 1 : 0, bang < 0.75 ? 22 : 3.4, dt)
    const honoured = since('rise')
    motion.greet = damp(motion.greet, risen?.rank && honoured > 1.5 && honoured < 4.6 ? 1 : 0, 4.5, dt)
    const { flinch } = motion
    // Bend over the work, and look at it.
    motion.lean = motion.work * (station === 'mortar' ? 0.46 : 0.13) + motion.reach * 0.14
    bones.spine_01!.rotateX(motion.lean * 0.5 * (1 - flinch) - flinch * 0.14)
    bones.spine_02!.rotateX(motion.lean * 0.5 * (1 - flinch) - flinch * 0.12)
    bones.neck_01!.rotateX(motion.work * 0.14 * (1 - flinch))
    bones.neck_01!.rotateY(flinch * 0.32)
    bones.head!.rotateX(motion.work * 0.2 * (1 - flinch) + flinch * 0.1)
    bones.head!.rotateY(flinch * 0.42)
    if (flinch > 0.01) g.position.add(target.hand.set(0, 0, 0.13 * flinch).applyAxisAngle(UP, player.yaw))
    g.updateMatrixWorld(true)

    if (station === 'table') motion.seat = BENCH
    else if (station === 'fireside') motion.seat = STOOL_SEAT
    if (motion.sit > 0.002) sitDown(g, bones, motion.sit, motion.seat)
    middle.value.copy(g.position)
    lap.sits.value = smoothstep(motion.sit, 0.1, 0.8)
    ;(['l', 'r'] as const).forEach((s, i) => {
      bones[`thigh_${s}`]!.getWorldPosition(lap.hips.value[i]!)
      bones[`calf_${s}`]!.getWorldPosition(lap.knees.value[i]!)
    })

    // A shadow lies under each foot, and fades while that foot is in the air.
    ;(['l', 'r'] as const).forEach((s, i) => {
      const [heel, toe, spot] = [bones[`foot_${s}`]!, bones[`ball_${s}`]!, under.current[i]!]
      g.worldToLocal(heel.getWorldPosition(target.shoulder))
      g.worldToLocal(toe.getWorldPosition(target.pole))
      const up = Math.min(target.shoulder.y - 0.075, target.pole.y - 0.012)
      spot.position.set(lerp(target.shoulder.x, target.pole.x, 0.72), 0.0125 + i * 0.0006, lerp(target.shoulder.z, target.pole.z, 0.72))
      spot.rotation.set(-Math.PI / 2, 0, Math.atan2(target.shoulder.x - target.pole.x, target.shoulder.z - target.pole.z))
      ;(spot.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - smoothstep(up, 0.004, 0.13))
      spot.scale.setScalar(1 + Math.max(0, up) * 2.2)
      if (up > 0.03) motion.raised[s] = true
      else if (up < 0.012 && motion.raised[s]) {
        motion.raised[s] = false
        if (motion.walk > 0.3) pulse('step')
      }
    })

    // What is carried is held in front of the chest, and moves with it.
    const chest = bones.spine_03!.getWorldPosition(target.hand).y
    const several = hand?.kind === 'bottle' && (hand.count ?? 1) > 1
    const single = hand?.kind === 'bottle' && !several
    // No lower than the arms can reach with bent elbows.
    carried.current.position.set(single ? 0.03 : 0, chest - (single ? 0.115 : several ? 0.15 : 0.17), single ? -0.31 : several ? -0.268 : -0.33)
    for (const s of ['l', 'r'] as const) {
      const right = s === 'r' ? 1 : -1
      target.pole.set(right * 0.55, -1, 0.35).applyAxisAngle(UP, player.yaw)
      const put = (x: number, y: number, z: number, fingers: Way, palm: Way, grip: Grip, weight: number, room = false) => {
        target.hand.set(x, y, z)
        target.fingers.set(...fingers)
        target.palm.set(...palm)
        if (!room) {
          g.localToWorld(target.hand)
          target.fingers.applyAxisAngle(UP, player.yaw)
          target.palm.applyAxisAngle(UP, player.yaw)
        }
        // How far the palm still is from where it should be. A browser test reads it.
        figure.off[s] = lay(hands[s], target.hand, target.fingers, target.palm, target.pole, grip, weight)
      }
      const busy = right > 0 ? motion.reach : 0
      if (hand) {
        const { x, y, z } = carried.current.position
        const w = motion.carry * (1 - busy)
        // A bottle: the right hand round its neck, the left one under its foot.
        if (single && right > 0) put(x + 0.03, y + 0.214, z + 0.012, [-0.12, 0, -1], [-1, 0, 0.12], ROUND, w)
        else if (single) put(x, y - 0.002, z, [0.8, 0, -0.6], [0, 1, 0], CUPPED, w)
        // A bowl or a pail: a hand on either side.
        else if (hand.kind === 'ingredient' && hand.portion.ingredient !== 'vinegar') put(x + right * 0.098, y + 0.036, z, [-right * 0.12, 0, -1], [-right * 0.72, 0.7, 0], CUPPED, w)
        // A crate: a hand at each end, and the fingers round its front corners, where one can see that they hold it.
        else if (several) put(x + right * 0.24, y + 0.062, z - 0.05, [right * 0.03, 0.05, -1], [-right, 0.08, 0], CORNER, w)
        else put(x + right * 0.092, y + 0.055, z, [-right * 0.1, 0, -1], [-right, 0.12, 0], CUPPED, w)
      }
      // With empty hands he leans on the shelf, and steadies the mortar while the other hand has the pestle.
      const resting = station !== null && !hand && Math.hypot(player.x - STATIONS[station].stand.x, player.z - STATIONS[station].stand.z) < 0.05
      if (resting) motion.at = station
      motion.rest[s] = damp(motion.rest[s], resting ? 1 : 0, 6, dt)
      if (motion.at === 'shelf' && right < 0) put(-3.2, 1.022, 0.625, [-1, 0, -0.1], [0, -1, 0], FLAT, motion.rest[s], true)
      if (motion.at === 'mortar') {
        if (right < 0) put(MORTAR[0] - 0.13, MORTAR[1] + 0.13, MORTAR[2] + 0.13, [0.35, 0.1, -1], [0.72, 0.1, -0.7], CUPPED, motion.rest[s], true)
        else {
          const { grip, way } = pestleNow
          // The elbow is high, so that the arm does not hide the bowl.
          target.pole.set(0.1, 1, 0.1).applyAxisAngle(UP, player.yaw)
          target.fingers.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).addScaledVector(way, -target.fingers.dot(way)).normalize()
          target.palm.crossVectors(way, target.fingers)
          target.hand.copy(grip).addScaledVector(target.palm, -0.021)
          lay(hands.r, target.hand, target.fingers, target.palm, target.pole, ROUND, motion.rest[s])
        }
      }
      // The stick: his hand is round it as long as it turns.
      if (right > 0 && station === 'cauldron' && !hand && motion.stirs > 0.01) {
        target.pole.set(0.8, -0.5, 0.4).applyAxisAngle(UP, player.yaw)
        grasp(hands.r, stickNow.grip, stickNow.way, 0.012, target.pole, ROUND, motion.stirs)
      }
      if (flinch > 0.01 && !hand) put(right * 0.15, 1.46 + right * 0.04, -0.34, [-right * 0.35, 1, 0.12], [0, 0.1, -1], CUPPED, flinch)
      // With the new hat on, he touches the brim.
      if (right > 0 && motion.greet > 0.01 && !hand) put(0.18, 1.655, -0.17, [-0.3, 0.9, -0.12], [-0.8, 0.1, 0.55], CUPPED, motion.greet)
      if (!station || right < 0 || flinch > 0.3 || (station === 'mortar' && !hand) || motion.stirs > 0.05) continue
      if (motion.reach > 0.01 || pouring.active) {
        const [x, y, z] = STATIONS[station].camera.to
        hands.r.upper.getWorldPosition(target.shoulder)
        target.hand.set(x, y + 0.28, z).sub(target.shoulder).clampLength(0, 0.58)
        target.fingers.copy(target.hand).normalize()
        target.hand.add(target.shoulder)
        lay(hands.r, target.hand, target.fingers, target.palm.set(0, -1, 0), target.pole, CUPPED, Math.max(motion.reach, pouring.active ? 0.8 : 0) * 0.92)
      }
    }

    carried.current.visible = hand !== null && motion.carry > 0.3 && !(station === 'bottling' && hand.kind === 'brew')
    dish.current.visible = hand?.kind === 'ingredient' && hand.portion.ingredient !== 'vinegar'
    bucket.current.visible = hand?.kind === 'brew' || (hand?.kind === 'ingredient' && hand.portion.ingredient === 'vinegar')
    flask.current.visible = single
    crate.current.visible = several
    if (several) {
      const [, ...bottles] = crate.current.children
      const { count = 1 } = hand
      bottles.forEach((bottle, i) => {
        bottle.visible = i < count
        bottle.position.x = (i - (count - 1) / 2) * 0.142
      })
    }
    if (hand?.kind === 'ingredient') {
      const hue = INGREDIENT_LOOK[hand.portion.ingredient]
      looks.pile.color.set(hue.whole).lerp(scratch.set(hue.dust), 0.2 + hand.portion.fineness * 0.8).multiplyScalar(2.2)
      liquid.color.set(hue.whole)
      pile.current.scale.y = 0.6 + hand.portion.measures * 0.22
    } else if (hand) brewColour(hand.brew, liquid.color)
  })

  return (
    <group ref={root}>
      {/* The person was made facing the other way. */}
      <primitive object={body.scene} rotation={[0, Math.PI, 0]} />
      <group ref={carried}>
        <group ref={dish}>
          <mesh geometry={bowl} material={looks.bowl} castShadow />
          <mesh ref={pile} geometry={mound} material={looks.pile} position={[0, 0.062, 0]} />
        </group>
        <group ref={bucket}>
          <mesh geometry={pail} material={looks.pail} castShadow />
          <mesh geometry={filling} material={liquid} position={[0, 0.118, 0]} />
        </group>
        <group ref={flask}>
          <CarriedBottle material={liquid} />
        </group>
        <group ref={crate}>
          <CarriedCrate material={liquid} />
        </group>
      </group>
      {/* The robe shades the floor softly, and each foot darkens it where it stands. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0115, 0]} renderOrder={1}>
        <planeGeometry args={[1.15, 1.0]} />
        <meshBasicMaterial color="#000000" map={dot} transparent opacity={0.5} depthWrite={false} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(m) => void (under.current[i] = m)} renderOrder={1}>
          <planeGeometry args={[0.25, 0.52]} />
          <meshBasicMaterial color="#000000" map={dot} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

const calm = (): boolean => useSettings.getState().reducedMotion
type Way = readonly [number, number, number]
const across = new THREE.Vector3()
const bend = new THREE.Quaternion()
/** How far the hips come down, the bend of hips and knees, and how far the knees part. */
/** The stool by the fire, and the bench at Marta's table. */
const STOOL_SEAT: { x: number; z: number } = STOOL
const BENCH: { x: number; z: number } = { x: INN.tables[0].x - 0.1, z: INN.tables[0].z + INN.tables[0].benches - 0.06 }
const SEAT = { down: 0.385, hip: 1.36, knee: 1.42, apart: 0.16 } as const

/** Onto the stool: the hips go back and down, thighs come up level, and the shins stay upright. `k` is how far he is. */
function sitDown(g: THREE.Group, bones: Record<string, THREE.Object3D>, k: number, seat: { x: number; z: number }): void {
  const e = smoothstep(k, 0, 1)
  const [sin, cos] = [Math.sin(player.yaw), Math.cos(player.yaw)]
  // Over the middle of the seat: a hand's breadth to his right, and back.
  g.position.x += (seat.x + cos * 0.1 + sin * 0.1 - player.x) * e
  g.position.z += (seat.z - sin * 0.1 + cos * 0.1 - player.z) * e
  g.position.y = -SEAT.down * e
  g.updateMatrixWorld(true)
  // To his right, in the room.
  across.set(1, 0, 0).applyAxisAngle(UP, player.yaw)
  for (const [s, side] of [['l', -1], ['r', 1]] as const) {
    turn(bones[`thigh_${s}`]!, bend.setFromAxisAngle(across, SEAT.hip * e))
    turn(bones[`thigh_${s}`]!, bend.setFromAxisAngle(UP, -side * SEAT.apart * e))
    turn(bones[`calf_${s}`]!, bend.setFromAxisAngle(across, -SEAT.knee * e))
    turn(bones[`foot_${s}`]!, bend.setFromAxisAngle(across, (SEAT.knee - SEAT.hip) * e))
  }
  // A little forward, toward the warmth.
  turn(bones.spine_01!, bend.setFromAxisAngle(across, -0.16 * e))
  g.updateMatrixWorld(true)
}
const UP = new THREE.Vector3(0, 1, 0)
const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })
const scratch = new THREE.Color()
