/**
 * Elsa and Marta. What they do comes from elsa/mind.ts and marta/mind.ts, what their hands do from acts.ts. Here it becomes a body:
 * recorded clips, a long skirt that hangs and swings by itself, eyes that look at somebody, and for Marta a laugh that shakes all of her.
 */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { smooth } from '../../sim/maths'
import { airOf } from '../../sim/weather'
import { useGame } from '../../state/game'
import { useLoading } from '../art/progress'
import { type Around, hangStill, type Leg, newSkirt, type Skirt, type SkirtShape, swing } from '../character/skirt'
import { useLevel } from '../quality'
import { player, pulse } from '../runtime'
import { wind } from '../sky/wind'
import { type Act, actOf, newDoing, type Scene, type ThingName, workHands } from './acts'
import elsaNumbers from './elsa.json'
import martaNumbers from './marta.json'
import { type Body, express, eyesOf, gaze, glances, newHead, type Paint, pose, useBody, useClothes, useFeet, type Wardrobe } from './person'
import { HERBS, skyAbove } from './plan'
import { openAir } from './outdoor'
import { useLoose } from './Square'
import { type NeighbourId, neighbours } from './neighbours'

const { damp, lerp, clamp } = THREE.MathUtils
const DOUBLE = { side: THREE.DoubleSide } as const

const paintOf = (who: NeighbourId): Paint => ({
  'body/head': [`${who}skin`, { envMapIntensity: 0.85 }],
  'body/arms': [`${who}skin`, { envMapIntensity: 0.75 }],
  'body/eyes': [`${who}eye`, { roughness: 0.07, envMapIntensity: 1.5 }],
  'body/teeth': ['clay', { roughness: 0.5, envMapIntensity: 0.3 }],
  'body/hair': ['womanhair', { roughness: 0.78, envMapIntensity: 0.5, alphaTest: 0.5, alphaToCoverage: true, ...DOUBLE }],
  'body/coil': ['womanhair', { roughness: 0.78, envMapIntensity: 0.5 }],
  'body/lashes': ['womanhair', { roughness: 1, envMapIntensity: 0.3, transparent: true, depthWrite: false, opacity: 0.85, ...DOUBLE }],
  'outfit/shift': ['bleached', { envMapIntensity: 0.4, ...DOUBLE }],
  'outfit/bodice': ['wool', { envMapIntensity: 0.4, ...DOUBLE }],
  'outfit/skirt': ['wool', { envMapIntensity: 0.4, ...DOUBLE }],
  'outfit/apron': ['bleached', { envMapIntensity: 0.4 }],
  'outfit/band': ['bleached', { envMapIntensity: 0.4, ...DOUBLE }],
  'outfit/scarf': ['bleached', { envMapIntensity: 0.4, ...DOUBLE }],
  'outfit/lacing': ['sackcloth', { envMapIntensity: 0.3 }],
  'outfit/shoes': ['leather', { roughness: 0.92, envMapIntensity: 0.6 }],
  'outfit/stockings': ['wool', { envMapIntensity: 0.4 }],
  'outfit/iron': ['iron'],
  'outfit/pouch': ['leather', { roughness: 0.92, envMapIntensity: 0.6, ...DOUBLE }],
})
const wardrobe = (who: NeighbourId): Wardrobe => ({
  paint: paintOf(who),
  hair: { part: 'body/hair', picture: 'womanhair', fringe: { roughness: 0.78, envMapIntensity: 0.5, transparent: true, depthWrite: false, alphaTest: 0.02, ...DOUBLE }, low: { color: new THREE.Color(0.7, 0.7, 0.7) } },
  small: /lashes|eyes|teeth|lacing|iron|coil/,
  shelter: { value: 1 },
})
const DRESSED: Record<NeighbourId, Wardrobe> = { elsa: wardrobe('elsa'), marta: wardrobe('marta') }

interface Numbers {
  speed: { walk: number }
  tall: number
  skirt: SkirtShape
}
const NUMBERS: Record<NeighbourId, Numbers> = { elsa: elsaNumbers as unknown as Numbers, marta: martaNumbers as unknown as Numbers }
const CLIPS = { elsa: ['stand', 'talk', 'walk', 'sit', 'plant', 'water'], marta: ['stand', 'talk', 'walk', 'fold', 'carry'] } as const
type ClipName = 'stand' | 'talk' | 'walk' | 'sit' | 'plant' | 'water' | 'fold' | 'carry'
const THINGS: Record<NeighbourId, readonly ThingName[]> = { elsa: ['bundle', 'jug'], marta: ['broom', 'rag', 'jug'] }
/** The light where each of them mostly is: forge, sky, lamps. */
const LIGHT: Record<NeighbourId, readonly [number, number, number]> = { elsa: [0.02, 0.5, 0.18], marta: [0.02, 0.55, 0.2] }
/** What Marta laughs about with her whole body. */
const FUNNY = new Set(['day', 'wind', 'wet', 'storm', 'key', 'wedding', 'yes', 'paviours', 'margaret', 'buttons', 'aldous', 'hat', 'rain', 'feverFine', 'sign', 'eveningFull'])

export function Neighbour({ who, shown }: { who: NeighbourId; shown: boolean }) {
  const level = useLevel()
  const gltf = useLoading((s) => s.village)![who]
  const body = useBody<ClipName>(gltf, CLIPS[who])
  const { faces, show } = useClothes(gltf, level, DRESSED[who])
  const root = useRef<THREE.Group>(null!)
  const feet = useFeet(root, body.bones)
  const hangs = useMemo(() => skirtOf(body, NUMBERS[who]), [body, who])
  const now = useMemo(() => ({ head: newHead(), doing: newDoing(), moving: 0, step: 0, sits: 0, talks: 0, special: 0, name: null as ClipName | null, laugh: 9, first: true, away: false }), [])
  const v = useMemo(() => Array.from({ length: 4 }, () => new THREE.Vector3()), [])

  useFrame(({ clock, camera }, frame) => {
    const g = root.current
    const live = neighbours[who]
    const m = live.mind
    if (!shown || !m || m.indoors) {
      now.first = now.doing.first = true
      g.visible = false
      for (const k of THINGS[who]) now.doing.seen[k] = false
      now.doing.pours = 0
      return
    }
    g.visible = true
    // Nobody sees her, and nobody sees her shadow: then it is enough to know where she is.
    const near = Math.hypot(player.x - m.x, player.z - m.z)
    if (!show(camera, m.x, m.z, near) && !now.first) {
      g.position.set(m.x, 0, m.z)
      now.away = true
      return
    }
    if (now.away) now.first = !(now.away = false)
    const dt = Math.min(frame, 0.1)
    const t = clock.elapsedTime + (who === 'elsa' ? 0 : 7.3)
    const game = useGame.getState()
    const air = airOf(game.world)
    const said = game.talk?.who === who ? game.talk : null
    const talking = said !== null
    const still = game.ledger !== null || game.settingsOpen
    const sitting = m.busy === 'sit' && !m.going
    const { head, doing } = now

    now.moving = damp(now.moving, m.speed, 9, dt)
    now.sits = now.first ? (sitting ? 1 : 0) : damp(now.sits, sitting ? 1 : 0, 3.4, dt)
    const key = said ? said.lines[said.at]! : ''
    if (key !== head.line) {
      Object.assign(head, { line: key, said: 0 })
      if (who === 'marta' && FUNNY.has(key)) now.laugh = 0
    }
    head.said += dt
    now.laugh += head.said > 1.7 || now.laugh > 0 ? dt : 0
    const laughs = who === 'marta' ? smooth(now.laugh, 0.05, 0.4) * (1 - smooth(now.laugh, 1.5, 2.3)) : 0
    const speaks = talking && head.said < 2.9 && laughs < 0.4
    now.talks = damp(now.talks, talking && !sitting ? (speaks ? 1 : 0.12) : 0, 3.2, dt)

    const { bones, hands, clips } = body
    const scene: Scene = { m, busy: !m.going && !talking && !still, talking, sitting, t, dt, bones, hands, note: (s, off, weight) => { if (weight > 0.97) { live.miss[s] = off; live.bend[s] = hands[s].bend } } }
    const act: Act = actOf(scene)
    if (act.clip) now.name = act.clip.name
    now.special = now.first ? (act.clip?.weight ?? 0) : damp(now.special, act.clip?.weight ?? 0, 7, dt)

    // Standing, walking, talking, sitting and the special things melt into each other.
    const w = smooth(Math.abs(now.moving), 0.05, 0.6)
    const before = now.step
    now.step = (now.step + (dt * clamp(Math.abs(now.moving) / NUMBERS[who].speed.walk, 0.4, 1.4)) / clips.walk.length) % 1
    if (m.speed > 0.3 && (now.step < before || (before < 0.5 && now.step >= 0.5))) pulse(who === 'elsa' ? 'elsaStep' : 'martaStep')
    const upright = 1 - now.sits
    const special = now.name ? now.special : 0
    // With something in her hands only her arms are busy: her legs go on walking.
    const over = now.name === 'carry' ? 1 - special : (1 - w) * (1 - special)
    pose(body, [
      [clips.walk, w * upright * (now.name === 'carry' ? 1 - special : 1), now.step],
      [clips.talk, (now.name === 'carry' ? (1 - w) * over : over) * upright * now.talks, (t / clips.talk.length) % 1],
      [clips.stand, (now.name === 'carry' ? (1 - w) * over : over) * upright * (1 - now.talks), (t / clips.stand.length / 1.3) % 1],
      ...(who === 'elsa' ? [[clips.sit, now.sits, (t / clips.sit.length / 2.4) % 1] as const] : []),
      ...CLIPS[who].flatMap((n) => (['plant', 'water', 'fold', 'carry'].includes(n) ? [[clips[n], n === now.name ? special * (n === 'carry' ? 1 : 1 - w) * upright : 0, n === 'fold' ? (t / clips.fold.length / 1.4) % 1 : n === 'carry' ? now.step : (m.since / clips[n].length) % 1] as const] : [])),
    ])

    const tall = NUMBERS[who].tall / 1.713
    g.position.set(m.x, lerp(0, HERBS.seat.top - 0.47 * tall, now.sits), m.z)
    g.rotation.y = m.yaw

    // Her back, and the laugh that goes through it.
    doing.lean = damp(doing.lean, act.lean, 6, dt)
    doing.twist = damp(doing.twist, act.twist, 9, dt)
    const shakes = laughs * Math.sin(now.laugh * 27) * 0.022
    bones.spine_01!.rotateX(doing.lean * 0.45 - laughs * 0.05)
    bones.spine_02!.rotateX(doing.lean * 0.40 - laughs * 0.07 + shakes)
    bones.spine_03!.rotateX(doing.lean * 0.25 - laughs * 0.04 - shakes * 0.7)
    bones.spine_02!.rotateY(doing.twist)
    bones.spine_03!.rotateY(doing.twist * 0.6)
    g.updateMatrixWorld(true)

    live.miss.l = live.miss.r = live.bend.l = live.bend.r = null
    workHands(doing, scene)

    DRESSED[who].shelter.value = damp(DRESSED[who].shelter.value, skyAbove(m.x, m.z), 4, dt)

    const glancing = glances(head, near < 4.6, sitting || m.busy === 'watch' || m.busy === 'look' ? 4 : 1.7, dt)
    const looks = talking || (glancing && !(m.busy === 'plant' || m.busy === 'water'))
    const goal = v[0]!
    if (looks) goal.set(player.x, 1.52, player.z)
    else if (act.look) goal.copy(act.look)
    else eyesOf(body, goal).add(v[1]!.set(-Math.sin(m.yaw) * 6 + Math.sin(t * 0.31) * 1.6, -0.5 + Math.sin(t * 0.23) * 0.3, -Math.cos(m.yaw) * 6 + Math.cos(t * 0.27) * 1.6))
    if (laughs > 0) goal.y += laughs * 0.35
    gaze(head, body, { yaw: m.yaw, goal, looks, talking, speaks, t }, dt)
    // Elsa smiles with one corner of her mouth, and seldom. Marta does hardly anything else.
    const [least, most] = who === 'elsa' ? [0.14, 0.5] : [0.42, 0.85]
    express(
      head,
      faces,
      {
        speaks,
        smile: Math.max(laughs, talking ? (head.said > 2.1 ? most : least + 0.1) : looks ? least + 0.1 : sitting ? 0.16 : who === 'marta' ? 0.2 : 0.04),
        raise: talking && head.said < 0.9 ? 0.55 : looks && head.glance > 1.4 ? 0.35 : who === 'elsa' && talking ? 0.2 : 0.04,
        frown: air.rain > 0.5 && !looks && who === 'elsa' && m.busy !== 'sort' ? 0.2 : m.busy === 'sort' && !looks && !talking ? 0.18 : 0,
        squint: 0.05 + laughs * 0.62,
        open: laughs * (0.42 + 0.14 * Math.sin(now.laugh * 27)),
      },
      dt,
    )
    live.cloth = hangs.move(g, m.yaw, dt, now.first, now.sits, air.wind * skyAbove(m.x, m.z), t)
    feet.set()
    now.first = false
  })

  return (
    <>
      <group ref={root}>
        <primitive object={body.scene} rotation={[0, Math.PI, 0]} />
        {feet.shades}
      </group>
      {THINGS[who].map((name) => (
        <Held key={name} who={who} name={name} doing={now.doing} />
      ))}
      <Stream doing={now.doing} />
    </>
  )
}

/** Something in her hand. */
function Held({ who, name, doing }: { who: NeighbourId; name: ThingName; doing: ReturnType<typeof newDoing> }) {
  const { parts } = useLoose(name, LIGHT[who])
  const at = useRef<THREE.Group>(null!)
  useFrame(() => {
    at.current.visible = doing.seen[name]
    at.current.position.copy(doing.things[name].at)
    at.current.quaternion.copy(doing.things[name].turn)
  })
  return (
    <group ref={at} visible={false}>
      {parts.map((p) => (
        <mesh key={p.name} geometry={p.geometry} material={p.material} />
      ))}
    </group>
  )
}

/** Water from the lip of the jug, bent by its own weight. */
function Stream({ doing }: { doing: ReturnType<typeof newDoing> }) {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 6, 10, true)
    const m = new THREE.ShaderMaterial({
      uniforms: { ...openAir, from: { value: new THREE.Vector3() }, way: { value: new THREE.Vector3() }, much: { value: 0 }, falls: { value: 0.8 } },
      vertexShader: /* glsl */ `
        uniform vec3 from, way; uniform float much, falls, airTime; varying float vDown, vSide;
        void main() {
          float d = 0.5 - position.y, r = mix(0.0062, 0.0022, d) * much * (1.0 + 0.35 * sin(d * 38.0 - airTime * 31.0));
          vec3 p = from + way * sqrt(d) * 0.16 + vec3(0.0, -d * falls, 0.0); vDown = d; vSide = position.x;
          p.x += position.x * r + sin(d * 21.0 - airTime * 17.0) * 0.004 * d; p.z += position.z * r + cos(d * 17.0 - airTime * 13.0) * 0.004 * d;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 skyTop, skySide, sunLight; uniform float much; varying float vDown, vSide;
        void main() {
          gl_FragColor = vec4((skyTop * 0.45 + skySide * 0.4 + sunLight * 0.25) * (0.6 + 0.4 * vSide), 0.55 * much * (1.0 - 0.5 * vDown));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    return { geometry: g, material: m }
  }, [])
  const mesh = useRef<THREE.Mesh>(null!)
  const lip = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const { pours, things: { jug } } = doing
    mesh.current.visible = pours > 0.02 && doing.seen.jug
    if (!mesh.current.visible) return
    const u = material.uniforms
    // The lip lies opposite the handle, at the top.
    ;(u.from!.value as THREE.Vector3).copy(lip.set(-0.152, 0.075, 0).applyQuaternion(jug.turn).add(jug.at))
    ;(u.way!.value as THREE.Vector3).set(-1, 0, 0).applyQuaternion(jug.turn).setY(0).normalize()
    u.much!.value = pours
    // Down to the ground, or to the mug on the table.
    u.falls!.value = jug.at.y > 0.95 && jug.at.z > 15 ? 0.2 : Math.max(0.1, (u.from!.value as THREE.Vector3).y - 0.12)
  })
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={6} visible={false} />
}

/** Ties the bones of the skirt to the numbers in character/skirt.ts. */
function skirtOf(body: Body<string>, { skirt: shape }: Numbers) {
  const { bones, scene } = body
  const { columns, rows, joints } = shape
  const deep = rows + 1
  const pelvis = bones.pelvis!
  const chain = Array.from({ length: columns }, (_, c) => Array.from({ length: rows }, (_, k) => bones[`skirt_${String(c).padStart(2, '0')}_${k}`]!))
  // Read once, while the skeleton still stands as it was modelled.
  const sewn = (scene.userData.skirt ??= (() => {
    const inside = scene.matrixWorld.clone().invert()
    const at = inside.clone().multiply(pelvis.matrixWorld)
    const undo = at.clone().invert()
    return {
      hip: new THREE.Vector3().setFromMatrixPosition(at),
      band: joints.map((line) => new THREE.Vector3(line[0]![0], line[0]![1], line[0]![2]).applyMatrix4(undo)),
      still: chain.map((line) => line.map((b) => b.quaternion.clone())),
      /** Which way each bone points, in its own axes. */
      own: chain.map((line, c) =>
        line.map((b, k) => {
          const [from, to] = [joints[c]![k]!, joints[c]![k + 1]!]
          const turned = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(inside.clone().multiply(b.matrixWorld)))
          return new THREE.Vector3(to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!).normalize().applyQuaternion(turned.invert())
        }),
      ),
    }
  })()) as { hip: THREE.Vector3; band: THREE.Vector3[]; still: THREE.Quaternion[][]; own: THREE.Vector3[][] }

  const flat = joints.flat().flat() as number[]
  const middle = [0, 2].map((d) => joints.reduce((n, line) => n + line[0]![d]!, 0) / columns)
  const cloth: Skirt = newSkirt(shape, flat)
  const rest = new Float64Array(flat.length)
  const around: Omit<Around, 'legs'> & { legs: [Leg, Leg] } = { band: new Float64Array(columns * 3), rest, legs: [[], []], out: new Float64Array(columns * 2), falls: new Float64Array(columns), wind: [0, 0] }
  const falls = around.falls as Float64Array
  const last = new THREE.Vector3(Infinity, 0, 0)
  const p = new THREE.Vector3()
  const [q, parent, world, delta] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]
  const [have, want] = [new THREE.Vector3(), new THREE.Vector3()]

  return {
    cloth,
    move(g: THREE.Object3D, yaw: number, dt: number, first: boolean, sits: number, blows: number, t: number): { skirt: Skirt; legs: readonly [Leg, Leg] } {
      // The model looks the other way than the game, so it is turned round once more.
      const [sin, cos] = [Math.sin(yaw + Math.PI), Math.cos(yaw + Math.PI)]
      const turned = (x: number, z: number) => [x * cos + z * sin, -x * sin + z * cos] as const
      const hip = p.setFromMatrixPosition(pelvis.matrixWorld)
      const [hx, hz] = turned(sewn.hip.x, sewn.hip.z)
      const [dx, dy, dz] = [hip.x - g.position.x - hx, hip.y - sewn.hip.y, hip.z - g.position.z - hz]
      for (let c = 0; c < columns; c++) {
        for (let k = 0; k < deep; k++) {
          const i = (c * deep + k) * 3
          const [x, z] = turned(flat[i]!, flat[i + 2]!)
          // The band goes where the hips go, and the hem stays more over the feet.
          const share = 1 - (0.45 * k) / rows
          rest[i] = g.position.x + x + dx * share
          rest[i + 1] = flat[i + 1]! + dy
          rest[i + 2] = g.position.z + z + dz * share
        }
        const i = (c * deep + rows) * 3
        const [ox, oz] = turned(flat[i]! - middle[0]!, flat[i + 2]! - middle[1]!)
        const far = Math.hypot(ox, oz) || 1
        ;(around.out as Float64Array)[c * 2] = ox / far
        ;(around.out as Float64Array)[c * 2 + 1] = oz / far
        want.copy(sewn.band[c]!).applyMatrix4(pelvis.matrixWorld).toArray(around.band as unknown as number[], c * 3)
      }
      ;(['l', 'r'] as const).forEach((s, i) => {
        around.legs[i] = ['thigh', 'calf', 'foot'].flatMap((b) => have.setFromMatrixPosition(bones[`${b}_${s}`]!.matrixWorld).toArray())
      })
      // Low on her knees or on a bench, cloth lies in heaps. While she stands it keeps the shape it was sewn in.
      const low = 0.92 * smooth(-dy, 0.05, 0.3)
      falls.fill(low)
      // When she sits, what hung before her lies over her thighs, and comes down in front of her shins.
      if (sits > 0.01) {
        const [ax, az] = [-Math.sin(yaw), -Math.cos(yaw)]
        const [[l, r], over] = [around.legs, shape.thigh + 0.034]
        const knee = [(l[3]! + r[3]!) / 2, (l[4]! + r[4]!) / 2 + over, (l[5]! + r[5]!) / 2]
        for (let c = 0; c < columns; c++) {
          const front = around.out[c * 2]! * ax + around.out[c * 2 + 1]! * az
          if (front < 0.35) continue
          const [bx, by, bz] = [around.band[c * 3]!, around.band[c * 3 + 1]!, around.band[c * 3 + 2]!]
          const aside = (bx - g.position.x) * -az + (bz - g.position.z) * ax
          // As far ahead as her knees, and a hand's breadth beyond.
          const ahead = (knee[0]! - bx) * ax + (knee[2]! - bz) * az + shape.calf + 0.05
          const slope = Math.hypot(ahead, by - knee[1]!)
          let gone = 0
          for (let k = 1; k < deep; k++) {
            const i = (c * deep + k) * 3
            gone += cloth.long[c * deep + k]!
            const over_ = Math.min(1, gone / slope)
            const wide = aside * (1 + 0.5 * over_)
            const goal = [bx + ax * ahead * over_ - az * (wide - aside), by + (knee[1]! - by) * over_ - Math.max(0, gone - slope), bz + az * ahead * over_ + ax * (wide - aside)]
            for (let d = 0; d < 3; d++) rest[i + d] = lerp(rest[i + d]!, goal[d]!, sits)
          }
          falls[c] = lerp(low, 0.25, sits)
        }
      }
      const gust = blows * (1.2 + 3.2 * wind.gust)
      around.wind = [gust * (0.8 + 0.4 * Math.sin(t * 2.1)), gust * 0.35 * Math.sin(t * 1.3)]
      if (sits > 0.3) around.seat = { y: HERBS.seat.top, x: g.position.x - Math.sin(yaw) * 0.14, z: g.position.z - Math.cos(yaw) * 0.14, ahead: [-Math.sin(yaw), -Math.cos(yaw)] }
      else delete around.seat
      if (first || last.distanceTo(g.position) > 0.5) {
        // Nobody has seen her get here. So she stands first, and then does within a moment what she is doing now: cloth that begins below her knees would never come to lie over them.
        const up: Around = { ...around, band: new Float64Array(columns * 3), rest: new Float64Array(rest), legs: [[], []], falls: 0 }
        delete up.seat
        for (let i = 1; i < up.rest.length; i += 3) (up.rest as Float64Array)[i] = up.rest[i]! - dy
        for (let c = 0; c < columns; c++) for (let d = 0; d < 3; d++) (up.band as Float64Array)[c * 3 + d] = up.rest[c * deep * 3 + d]!
        const straight = around.legs.map((leg) => [leg[0]!, leg[1]! - dy, leg[2]!, leg[0]!, 0.5, leg[2]!, leg[0]!, 0.09, leg[2]!])
        hangStill(cloth, up.rest)
        const mix = (a: ArrayLike<number>, b: ArrayLike<number>, k: number) => Array.from(a, (v, i) => v + (b[i]! - v) * k)
        for (let i = 1; i <= 90; i++) {
          const k = Math.min(1, i / 60)
          swing(cloth, { ...around, band: mix(up.band, around.band, k), rest: mix(up.rest, rest, k), legs: [mix(straight[0]!, around.legs[0], k), mix(straight[1]!, around.legs[1], k)], falls: falls.map((f) => f * k) }, 1 / 60)
        }
      } else swing(cloth, around, dt)
      last.copy(g.position)

      // Each bone turns until it points from its own point of the cloth to the next.
      for (let c = 0; c < columns; c++) {
        pelvis.getWorldQuaternion(parent)
        for (let k = 0; k < rows; k++) {
          const i = (c * deep + k) * 3
          world.copy(parent).multiply(sewn.still[c]![k]!)
          have.copy(sewn.own[c]![k]!).applyQuaternion(world)
          want.set(cloth.at[i + 3]! - cloth.at[i]!, cloth.at[i + 4]! - cloth.at[i + 1]!, cloth.at[i + 5]! - cloth.at[i + 2]!).normalize()
          delta.setFromUnitVectors(have, want)
          world.premultiply(delta)
          chain[c]![k]!.quaternion.copy(q.copy(parent).invert()).multiply(world)
          parent.copy(world)
        }
      }
      return { skirt: cloth, legs: around.legs }
    },
  }
}
