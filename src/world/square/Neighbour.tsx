/**
 * Elsa, Marta, Tobias and Rowan. What they do comes from the mind.ts of each, what their hands do from acts.ts and crafts.ts. Here it becomes
 * a body: recorded clips, a long skirt that hangs and swings by itself, eyes that look at somebody, and for Marta a laugh that shakes all of her.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { smooth } from '../../sim/maths'
import { airOf } from '../../sim/weather'
import { useGame } from '../../state/game'
import { together } from '../../trade/tale'
import { useLoading } from '../art/progress'
import { type Around, benchUnder, hangStill, seated, type Leg, newSkirt, type Skirt, type SkirtShape, swing } from '../character/skirt'
import { useLevel } from '../quality'
import { player, type Pulse, pulse } from '../runtime'
import { wind } from '../sky/wind'
import { type Act, actOf, type Doing, newDoing, type Scene, type ThingName, workHands } from './acts'
import elsaNumbers from './elsa.json'
import { Gather } from './Gather'
import martaNumbers from './marta.json'
import { type Body, express, eyesOf, gaze, glances, newHead, type Paint, pose, useBody, useClothes, useFeet, type Wardrobe } from './person'
import { CLOTH, HERBS, skyAbove } from './plan'
import { bakeOf, openAir, outdoorMaterial } from './outdoor'
import { useLoose } from './Square'
import { type NeighbourId, neighbours } from './neighbours'
import rowanNumbers from './rowan.json'
import tobiasNumbers from './tobias.json'

const { damp, lerp, clamp } = THREE.MathUtils
const DOUBLE = { side: THREE.DoubleSide } as const

/** Before stone walls fair hair looks green. So his is a little warmer. */
const straw = (who: NeighbourId) => (who === 'tobias' ? { color: new THREE.Color(1.2, 0.98, 0.72) } : {})
const paintOf = (who: NeighbourId): Paint => ({
  'body/head': [`${who}skin`, { envMapIntensity: 0.85 }],
  'body/arms': [`${who}skin`, { envMapIntensity: 0.75 }],
  'body/eyes': [`${who}eye`, { roughness: 0.07, envMapIntensity: 1.5 }],
  'body/teeth': ['clay', { roughness: 0.5, envMapIntensity: 0.3 }],
  'body/hair': ['womanhair', { roughness: 0.78, envMapIntensity: 0.5, alphaTest: 0.5, alphaToCoverage: true, ...DOUBLE, ...straw(who) }],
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
  // Tobias
  'body/cap': ['womanhair', { roughness: 0.78, envMapIntensity: 0.5, ...straw(who) }],
  'outfit/shirt': ['bleached', { envMapIntensity: 0.4, ...DOUBLE }],
  'outfit/jerkin': ['wool', { envMapIntensity: 0.4 }],
  'outfit/hose': ['wool', { envMapIntensity: 0.4 }],
  'outfit/belt': ['leather', { roughness: 0.9, envMapIntensity: 0.6, ...DOUBLE }],
  'outfit/rag': ['bleached', { envMapIntensity: 0.3 }],
  // Rowan
  'outfit/sleeves': ['wool', { envMapIntensity: 0.4, ...DOUBLE }],
  'outfit/tape': ['bleached', { envMapIntensity: 0.4 }],
  'outfit/brass': ['iron', { roughness: 0.35 }],
  'outfit/pins': ['clay', { roughness: 0.55, envMapIntensity: 0.5 }],
  'outfit/spectacles': ['clay', { roughness: 0.42, envMapIntensity: 0.8 }],
  'outfit/lenses': ['clay', { roughness: 0.03, envMapIntensity: 2.2, transparent: true, opacity: 0.13, depthWrite: false }],
  'outfit/ribbon': ['bleached', { envMapIntensity: 0.4 }],
})
/** Rowan's spectacles, since the day on which she has them. */
const spectacles = { parts: /spectacles|lenses|ribbon/, worn: { value: false } }
const wardrobe = (who: NeighbourId): Wardrobe => ({
  paint: paintOf(who),
  hair: { part: 'body/hair', picture: 'womanhair', fringe: { roughness: 0.78, envMapIntensity: 0.5, transparent: true, depthWrite: false, alphaTest: 0.02, ...DOUBLE, ...straw(who) }, low: { color: new THREE.Color(0.7, 0.7, 0.7) } },
  small: /lashes|eyes|teeth|lacing|iron|coil|brass|pins|tape|lenses|spectacles|ribbon|rag/,
  shelter: { value: 1 },
  ...(who === 'rowan' ? { extra: spectacles } : {}),
})
const DRESSED: Record<NeighbourId, Wardrobe> = { elsa: wardrobe('elsa'), marta: wardrobe('marta'), tobias: wardrobe('tobias'), rowan: wardrobe('rowan') }

interface Numbers {
  speed: { walk: number }
  tall: number
  skirt?: SkirtShape
}
const NUMBERS: Record<NeighbourId, Numbers> = { elsa: elsaNumbers as unknown as Numbers, marta: martaNumbers as unknown as Numbers, tobias: tobiasNumbers, rowan: rowanNumbers as unknown as Numbers }
const CLIPS = { elsa: ['stand', 'talk', 'walk', 'sit', 'plant', 'water'], marta: ['stand', 'talk', 'walk', 'fold', 'carry'], tobias: ['stand', 'talk', 'walk', 'sit'], rowan: ['stand', 'talk', 'walk', 'sit'] } as const
type ClipName = 'stand' | 'talk' | 'walk' | 'sit' | 'plant' | 'water' | 'fold' | 'carry'
const SPECIAL: readonly ClipName[] = ['plant', 'water', 'fold', 'carry']
const THINGS: Record<NeighbourId, readonly ThingName[]> = { elsa: ['bundle', 'jug'], marta: ['broom', 'rag', 'jug'], tobias: ['pipe'], rowan: ['seam', 'needle', 'wet', 'bolt'] }
/** The light where each of them mostly is: forge, sky, lamps. */
const LIGHT: Record<NeighbourId, readonly [number, number, number]> = { elsa: [0.02, 0.5, 0.18], marta: [0.02, 0.55, 0.2], tobias: [0.3, 0.16, 0.16], rowan: [0.03, 0.42, 0.18] }
const STEP: Record<NeighbourId, Pulse> = { elsa: 'elsaStep', marta: 'martaStep', tobias: 'tobiasStep', rowan: 'rowanStep' }
/** How high the bench is on which each of them sits. */
const SEAT: Record<NeighbourId, number> = { elsa: HERBS.seat.top, marta: HERBS.seat.top, tobias: CLOTH.seat.top, rowan: CLOTH.seat.top }
/** How far each of them smiles when there is no reason, and when there is one. Rowan has learned it, see below. */
const SMILES: Record<NeighbourId, readonly [number, number]> = { elsa: [0.14, 0.5], marta: [0.42, 0.85], tobias: [0.36, 0.9], rowan: [0.03, 0.26] }
const SITTING = new Set(['sit', 'sew', 'wind', 'wool'])
/** Whoever looks into fire or at a needle does not look up. */
const ENGROSSED = new Set(['plant', 'water', 'gather', 'warm', 'blow', 'pegs'])
/** What Marta laughs about with her whole body. */
const FUNNY = new Set(['day', 'wind', 'wet', 'storm', 'key', 'wedding', 'yes', 'paviours', 'margaret', 'buttons', 'aldous', 'hat', 'rain', 'feverFine', 'sign', 'eveningFull'])

export function Neighbour({ who, shown }: { who: NeighbourId; shown: boolean }) {
  const level = useLevel()
  const gltf = useLoading((s) => s.village)![who]
  const body = useBody<ClipName>(gltf, CLIPS[who])
  const { faces, show } = useClothes(gltf, level, DRESSED[who])
  const root = useRef<THREE.Group>(null!)
  const feet = useFeet(root, body.bones)
  const hangs = useMemo(() => { const { skirt } = NUMBERS[who]; return skirt ? skirtOf(body, skirt, SEAT[who]) : null }, [body, who])
  const lips = useMemo(() => lipsOf(body), [body])
  const now = useMemo(() => ({ head: newHead(), doing: newDoing(who), moving: 0, step: 0, sits: 0, talks: 0, special: 0, name: null as ClipName | null, laugh: 9, puffs: 0, first: true, away: false }), [who])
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
    const t = clock.elapsedTime + { elsa: 0, marta: 7.3, tobias: 3.1, rowan: 11.9 }[who]
    const game = useGame.getState()
    const air = airOf(game.world)
    const said = game.talk?.who === who ? game.talk : null
    const talking = said !== null
    const still = game.ledger !== null || game.settingsOpen
    const sitting = SITTING.has(m.busy) && !m.going
    const couple = together(game.trade)
    if (who === 'rowan') spectacles.worn.value = couple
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
    const scene: Scene = { m, busy: !m.going && !talking && !still, talking, sitting, clear: couple, t, dt, bones, hands, note: (s, off, weight) => { if (weight > 0.97) { live.miss[s] = off; live.bend[s] = hands[s].bend } } }
    const act: Act = actOf(scene, doing)
    if (act.clip) now.name = act.clip.name
    now.special = now.first ? (act.clip?.weight ?? 0) : damp(now.special, act.clip?.weight ?? 0, 7, dt)

    // Standing, walking, talking, sitting and the special things melt into each other.
    const w = smooth(Math.abs(now.moving), 0.05, 0.6)
    const before = now.step
    now.step = (now.step + (dt * clamp(Math.abs(now.moving) / NUMBERS[who].speed.walk, 0.4, 1.4)) / clips.walk.length) % 1
    if (m.speed > 0.3 && (now.step < before || (before < 0.5 && now.step >= 0.5))) pulse(STEP[who])
    const upright = 1 - now.sits
    const special = now.name ? now.special : 0
    // With something in her hands only her arms are busy: her legs go on walking.
    const over = now.name === 'carry' ? 1 - special : (1 - w) * (1 - special)
    pose(body, [
      [clips.walk, w * upright * (now.name === 'carry' ? 1 - special : 1), now.step],
      [clips.talk, (now.name === 'carry' ? (1 - w) * over : over) * upright * now.talks, (t / clips.talk.length) % 1],
      [clips.stand, (now.name === 'carry' ? (1 - w) * over : over) * upright * (1 - now.talks), (t / clips.stand.length / 1.3) % 1],
      ...((CLIPS[who] as readonly ClipName[]).includes('sit') ? [[clips.sit, now.sits, (t / clips.sit.length / 2.4) % 1] as const] : []),
      ...CLIPS[who].flatMap((n) => (SPECIAL.includes(n) ? [[clips[n], n === now.name ? special * (n === 'carry' ? 1 : 1 - w) * upright : 0, n === 'fold' ? (t / clips.fold.length / 1.4) % 1 : n === 'carry' ? now.step : (m.since / clips[n].length) % 1] as const] : [])),
    ])

    const tall = NUMBERS[who].tall / 1.713
    g.position.set(m.x, lerp(0, SEAT[who] - 0.47 * tall, now.sits), m.z)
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
    // On her toes she is a hand's breadth taller.
    g.position.y += CLOTH.step.high * doing.step
    if (doing.tip > 0.01) {
      g.position.y += 0.075 * doing.tip
      for (const s of ['l', 'r']) {
        bones[`foot_${s}`]!.rotateX(0.62 * doing.tip)
        bones[`ball_${s}`]!.rotateX(-0.62 * doing.tip)
      }
    }
    g.updateMatrixWorld(true)

    live.miss.l = live.miss.r = live.bend.l = live.bend.r = null
    workHands(doing, scene)

    DRESSED[who].shelter.value = damp(DRESSED[who].shelter.value, skyAbove(m.x, m.z), 4, dt)

    const glancing = glances(head, near < 4.6, sitting || m.busy === 'watch' || m.busy === 'look' ? 4 : 1.7, dt)
    const looks = talking || (glancing && !ENGROSSED.has(m.busy))
    const goal = v[0]!
    if (looks) goal.set(player.x, 1.52, player.z)
    else if (act.look) goal.copy(act.look)
    else eyesOf(body, goal).add(v[1]!.set(-Math.sin(m.yaw) * 6 + Math.sin(t * 0.31) * 1.6, -0.5 + Math.sin(t * 0.23) * 0.3, -Math.cos(m.yaw) * 6 + Math.cos(t * 0.27) * 1.6))
    if (laughs > 0) goal.y += laughs * 0.35
    gaze(head, body, { yaw: m.yaw, goal, looks, talking, speaks, t }, dt)
    // Elsa smiles with one corner of her mouth, and seldom. Marta does hardly anything else. Rowan did not, for a long time.
    const [least, most] = who === 'rowan' && couple ? [0.2, 0.55] : SMILES[who]
    const blows = who === 'tobias' && m.busy === 'blow' && scene.busy ? smooth(m.since, 0.5, 1) * (0.5 + 0.5 * smooth(Math.sin(m.since * 1.9), -0.3, 0.3)) : 0
    if (blows > 0.9 && now.puffs < 0.9) pulse('puff')
    now.puffs = blows
    // What is farther away than her nose, she sees only when she narrows her eyes.
    const peers = who === 'rowan' && !couple ? 0.2 : 0
    express(
      head,
      faces,
      {
        speaks,
        smile: Math.max(laughs, talking ? (head.said > 2.1 ? most : least + 0.1) : looks ? least + 0.1 : who === 'tobias' && (m.busy === 'peek' || m.busy === 'admire') ? 0.6 : blows > 0 ? 0 : sitting ? (couple ? 0.4 : 0.16) : who === 'marta' ? 0.2 : 0.04),
        raise: talking && head.said < 0.9 ? 0.55 : looks && head.glance > 1.4 ? 0.35 : who === 'elsa' && talking ? 0.2 : who === 'tobias' ? 0.24 : 0.04,
        round: blows * 0.75,
        frown: air.rain > 0.5 && !looks && who === 'elsa' && m.busy !== 'sort' ? 0.2 : m.busy === 'sort' && !looks && !talking ? 0.18 : peers > 0 && scene.busy && !looks ? 0.3 : 0,
        squint: 0.05 + laughs * 0.62 + peers + (who === 'tobias' && doing.gob.heat > 0.8 && doing.gob.there ? 0.22 : 0),
        open: laughs * (0.42 + 0.14 * Math.sin(now.laugh * 27)),
      },
      dt,
    )
    // His lips, for the pipe: a hand's breadth below his eyes.
    if (who === 'tobias') bones.head!.localToWorld(doing.lips.copy(lips!))
    live.cloth = hangs && hangs.move(g, m.yaw, dt, now.first, now.sits, air.wind * skyAbove(m.x, m.z), t)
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
      {who === 'marta' || who === 'elsa' ? <Stream doing={now.doing} /> : null}
      {who === 'tobias' && (
        <>
          <Gather doing={now.doing} />
          <Wound name="skein" doing={now.doing} />
        </>
      )}
      {who === 'rowan' && (
        <>
          <Shears doing={now.doing} />
          <Wound name="ball" doing={now.doing} />
          <Step />
        </>
      )}
    </>
  )
}

/** Something in her hand. */
function Held({ who, name, doing }: { who: NeighbourId; name: ThingName; doing: Doing }) {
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
function Stream({ doing }: { doing: Doing }) {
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

/** Her shears are one piece of steel, bent double: what opens and closes is the bow, 8.6 cm behind her hand. */
const BOW = 0.086
function Shears({ doing }: { doing: Doing }) {
  const [a, b] = [useLoose('shears_a', LIGHT.rowan), useLoose('shears_b', LIGHT.rowan)]
  const at = useRef<THREE.Group>(null!)
  const halves = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    at.current.visible = doing.seen.shears
    at.current.position.copy(doing.things.shears.at)
    at.current.quaternion.copy(doing.things.shears.turn)
    halves.current.forEach((h, i) => void (h!.rotation.y = (i ? 1 : -1) * 0.115 * doing.open))
  })
  return (
    <group ref={at} visible={false}>
      {[a, b].map(({ parts }, i) => (
        <group key={i} ref={(g) => void (halves.current[i] = g)} position={[0, 0, -BOW]}>
          {parts.map((p) => (
            <mesh key={p.name} geometry={p.geometry} material={p.material} position={[0, 0, BOW]} />
          ))}
        </group>
      ))}
    </group>
  )
}

/** Wool, in the evening: he holds the skein, she winds the ball. Blue, of the kind that took her so long. */
function Wound({ name, doing }: { name: 'skein' | 'ball'; doing: Doing }) {
  const level = useLevel()
  const { geometry, material } = useMemo(() => {
    const g = name === 'ball' ? new THREE.SphereGeometry(0.043, 18, 12) : new THREE.TorusGeometry(1, 0.105, 8, 40)
    const at = g.getAttribute('position') as THREE.BufferAttribute
    const tint = new Float32Array(at.count * 4)
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
      // Thread over thread: bright and dark rings, across each other on the ball and side by side in the skein.
      const line = name === 'ball' ? Math.sin((x + y) * 420) * 0.5 + Math.sin((z - y * 0.7) * 390) * 0.5 : Math.sin(Math.atan2(z, Math.hypot(x, y) - 1) * 5)
      const k = 0.78 + 0.3 * line
      tint.set([0.075 * k, 0.19 * k, 0.44 * k, 1], i * 4)
      // A long loop between two hands, that sags a little.
      if (name === 'skein') at.setXYZ(i, z * 0.105, y * 0.046 - 0.02 * (1 - x * x) - 0.012, x * 0.150)
    }
    g.setAttribute('color', new THREE.BufferAttribute(tint, 4))
    g.computeVertexNormals()
    return { geometry: g, material: outdoorMaterial('wool', level, { here: { value: bakeOf(0.0, 0.6, 0.25) } }) }
  }, [name, level])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  const at = useRef<THREE.Mesh>(null!)
  useFrame(() => {
    at.current.visible = doing.seen[name]
    at.current.position.copy(doing.things[name].at)
    at.current.quaternion.copy(doing.things[name].turn)
  })
  return <mesh ref={at} geometry={geometry} material={material} visible={false} />
}

/** Three boards to stand on, below the line. */
function Step() {
  const level = useLevel()
  const { geometry, material } = useMemo(() => {
    const { w, d, high } = CLOTH.step
    const boards = [[0, high - 0.012, 0, w * 2, 0.024, d * 2], [0, high / 2 - 0.012, -d + 0.035, w * 2 - 0.05, high - 0.024, 0.022], [0, high / 2 - 0.012, d - 0.035, w * 2 - 0.05, high - 0.024, 0.022]].map(([x, y, z, a, b, c], i) => {
      const g = new THREE.BoxGeometry(a, b, c, 3, 1, 1).translate(x!, y!, z!)
      const n = g.getAttribute('position').count
      const at = g.getAttribute('position') as THREE.BufferAttribute
      const tint = new Float32Array(n * 4)
      for (let k = 0; k < n; k++) tint.set([0.62, 0.55, 0.47].map((c) => c * (0.55 + 0.45 * Math.min(1, at.getY(k) / 0.12)) * (0.94 + 0.05 * i)).concat(1), k * 4)
      return g.setAttribute('color', new THREE.BufferAttribute(tint, 4))
    })
    return { geometry: mergeGeometries(boards), material: outdoorMaterial('table', level, { here: { value: bakeOf(0.0, 0.62, 0.05) } }) }
  }, [level])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  return <mesh geometry={geometry} material={material} position={[CLOTH.step.x, 0, CLOTH.step.z]} rotation={[0, Math.PI / 2, 0]} />
}

/** Where the lips are, seen from the head. Read once, while the skeleton still stands as it was modelled. */
function lipsOf({ scene, bones }: Pick<Body<string>, 'scene' | 'bones'>): THREE.Vector3 | null {
  const { lips } = tobiasNumbers
  if (scene.userData.lips) return scene.userData.lips as THREE.Vector3
  const inside = scene.matrixWorld.clone().invert().multiply(bones.head!.matrixWorld).invert()
  return (scene.userData.lips = new THREE.Vector3(...(lips as [number, number, number])).applyMatrix4(inside))
}

/** Ties the bones of the skirt to the numbers in character/skirt.ts. */
function skirtOf(body: Body<string>, shape: SkirtShape, seat: number) {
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
  const goal = new Float64Array(deep * 3)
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
      if (sits > 0.01) {
        const bench = benchUnder(shape, around.legs, seat, yaw)
        for (let c = 0; c < columns; c++) {
          seated(cloth, around, bench, g.position, c, goal)
          for (let i = 3; i < deep * 3; i++) rest[c * deep * 3 + i] = lerp(rest[c * deep * 3 + i]!, goal[i]!, sits)
          falls[c] = lerp(low, 0.25, sits)
        }
        if (sits > 0.3) around.seat = bench
      }
      if (sits <= 0.3) delete around.seat
      const gust = blows * (1.2 + 3.2 * wind.gust)
      around.wind = [gust * (0.8 + 0.4 * Math.sin(t * 2.1)), gust * 0.35 * Math.sin(t * 1.3)]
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
