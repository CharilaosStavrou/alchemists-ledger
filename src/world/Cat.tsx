import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { daylight, partOf } from '../sim/day'
import { useGame } from '../state/game'
import { useSettings } from '../state/settings'
import { glow } from './art/light'
import { art } from './art/load'
import { makeCat } from './cat/body'
import { newGait, stance, step } from './cat/gait'
import { live, newMind, type Doing, type Mind } from './cat/mind'
import { applyPose, copyPose, mixPose, PAWS, POSES, type Pose, type PoseName } from './cat/pose'
import { dot } from './materials'
import { useLevel } from './quality'
import { player } from './runtime'
import { onThunder } from './sky/lightning'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
/** It is a grown tomcat, and a big one. Its poses and its paws are counted in its own size, the room in metres. */
const SIZE = 1.25

/** Seconds to get into each posture. */
const TAKES: Record<PoseName, number> = { stand: 0.9, walk: 0.7, run: 0.25, sit: 1.15, loaf: 1.5, curl: 2.4, stretch: 1.1, crouch: 0.7 }
const POSTURE: Record<Doing, PoseName> = { curl: 'curl', loaf: 'loaf', sit: 'sit', wash: 'sit', stand: 'stand', stretch: 'stretch', walk: 'walk', crouch: 'crouch' }

/** Where it is and what it does, for the sounds. */
export const cat = { x: 0, y: 0.15, z: 0, purrs: false, doing: 'curl' as Doing, mind: null as Mind | null }

/** The workshop cat. What it wants is in cat/mind.ts, where its paws go in cat/gait.ts, how it holds itself in cat/pose.ts. */
export function Cat() {
  const level = useLevel()
  const shade = useRef<THREE.Mesh>(null!)
  const body = useMemo(() => makeCat(art().cat, art().pictures['fur.colour']!, level), [level])
  useEffect(() => () => body.dispose(), [body])
  const life = useMemo(() => {
    const mind = newMind()
    return {
      mind,
      gait: newGait(mind.x / SIZE, mind.z / SIZE, mind.yaw),
      pose: { ...POSES.curl } as Pose,
      from: { ...POSES.curl } as Pose,
      shown: { ...POSES.curl } as Pose,
      name: 'curl' as PoseName,
      since: 9,
      /** How much of its weight is on its own four feet: then the paws belong to the floor, not to the posture. */
      feet: 0,
      /** How far it has settled down to sleep. */
      asleep: 1,
      neck: 0,
      nod: 0,
      blink: 3,
      wash: 0,
      bangs: [] as { wait: number; loud: number }[],
      seen: new THREE.Vector3(),
    }
  }, [])
  useEffect(() => onThunder(({ wait, far }) => void life.bangs.push({ wait, loud: clamp(1.25 / (far + 0.4), 0.15, 1) })), [life])

  useFrame(({ clock, camera }, frame) => {
    const dt = Math.min(frame, 0.1)
    const t = clock.elapsedTime
    const { mind, gait, pose, from, shown } = life
    const { world, phase } = useGame.getState()
    const calm = useSettings.getState().reducedMotion

    let bang = 0
    for (const b of life.bangs) if ((b.wait -= dt) <= 0) bang = Math.max(bang, b.loud)
    life.bangs = life.bangs.filter((b) => b.wait > 0)
    if (phase === 'play') live(mind, dt, { player, bang, late: partOf(world.time) === 'night', chance: Math.random })
    Object.assign(cat, { x: mind.x, z: mind.z, purrs: mind.purrs, doing: mind.doing, mind })

    // From one posture into the next: gathering itself first, then softly down.
    const wanted: PoseName = mind.doing === 'walk' && mind.speed > 0.8 ? 'run' : POSTURE[mind.doing]
    if (wanted !== life.name) {
      copyPose(shown, from)
      life.name = wanted
      life.since = 0
    }
    life.since += dt
    const k = smoothstep(life.since, 0, TAKES[wanted])
    mixPose(copyPose(from, pose), POSES[wanted], k)
    const upright = wanted === 'stand' || wanted === 'walk' || wanted === 'run'
    const before = life.feet
    life.feet = clamp(life.feet + (upright ? dt : -dt) / (TAKES[wanted] * 0.8), 0, 1)
    if (before === 0 && life.feet > 0) Object.assign(gait, newGait(mind.x / SIZE, mind.z / SIZE, mind.yaw))
    // It gets up before it goes anywhere.
    const speed = mind.speed
    if (life.feet > 0) step(gait, dt, mind.x / SIZE, mind.z / SIZE, mind.yaw, speed / SIZE)
    copyPose(pose, shown)

    const [sin, cos] = [Math.sin(mind.yaw), Math.cos(mind.yaw)]
    for (const p of PAWS) {
      const f = gait.feet[p]
      const [dx, dz] = [f.x - mind.x / SIZE, f.z - mind.z / SIZE]
      const on = smoothstep(life.feet, 0, 1)
      shown[`${p}X`] += (dx * cos - dz * sin - shown[`${p}X`]) * on
      shown[`${p}Z`] += (dx * sin + dz * cos - shown[`${p}Z`]) * on
      shown[`${p}Y`] += (f.y - shown[`${p}Y`]) * on
      // The foot rolls off behind and reaches out in front.
      const away = shown[`${p}Z`] - (stance(p, 0, 0, 0)[1] as number)
      shown[`${p}L`] += away * 2.6 * on
      if (f.air !== null) {
        shown[`${p}T`] += Math.sin(Math.PI * f.air) * 1.05 * on * (1 - f.air)
        shown[`${p}L`] += Math.sin(Math.PI * f.air) * (p[0] === 'f' ? 0.75 : 0.35) * on * (1 - f.air)
      }
      // Changing posture, paws are lifted, not dragged.
      const moves = Math.hypot(POSES[wanted][`${p}X`] - from[`${p}X`], POSES[wanted][`${p}Z`] - from[`${p}Z`])
      if (k < 1 && moves > 0.02) shown[`${p}Y`] += Math.sin(Math.PI * k) * Math.min(0.02, moves * 0.3) * (1 - on)
    }

    // The walk goes through the whole body: hips roll, the spine bends, shoulder blades slide, the head stays level.
    const stride = Math.min(1, speed / 0.4) * life.feet
    const round = gait.phase * Math.PI * 2
    const swing = Math.sin(round)
    shown.y += Math.sin(round * 2 + 0.6) * 0.0035 * stride * (speed > 0.8 ? 2.4 : 1)
    shown.roll += swing * 0.05 * stride
    shown.yaw += Math.cos(round) * 0.055 * stride
    shown.spine2Y -= Math.cos(round) * 0.075 * stride
    shown.chestY -= Math.cos(round) * 0.035 * stride
    shown.chestR -= swing * 0.06 * stride
    shown.neckP += Math.sin(round * 2) * 0.035 * stride
    const shoulders = [Math.sin(round + 0.9) * 0.0075 * stride, -Math.sin(round + 0.9) * 0.0075 * stride] as const

    // A tail is never quite still, unless its owner sleeps.
    const awake = mind.doing === 'curl' ? 0.05 : mind.doing === 'loaf' ? 0.3 : 1
    for (let i = 1; i <= 7; i++) {
      const lag = i * 0.55
      const own = Math.sin(t * 0.9 - lag) * 0.045 + Math.sin(t * 2.3 - lag) * 0.03 * smoothstep(Math.sin(t * 0.31), 0.2, 0.8)
      shown[`tail${i as 1}Y`] += own * awake * (i / 4) * (calm ? 0.3 : 1) + Math.cos(round - lag) * 0.06 * stride
    }

    // Look up at whoever is near, and follow them.
    life.seen.set(player.x - mind.x, 1.45 - 0.3, player.z - mind.z)
    const side = life.seen.x * cos - life.seen.z * sin
    const ahead = life.seen.x * sin + life.seen.z * cos
    const turn = Math.atan2(side, ahead)
    const looks = mind.looks && Math.abs(turn) < 2.1
    life.neck = damp(life.neck, looks ? clamp(turn, -1.25, 1.25) : 0, 3.2, dt)
    life.nod = damp(life.nod, looks ? clamp(Math.atan2(life.seen.y, Math.hypot(side, ahead)), 0, 0.85) : 0, 3.2, dt)
    shown.neckY += life.neck * 0.45
    shown.headY += life.neck * 0.55
    shown.neckP -= life.nod * 0.35
    shown.headP -= life.nod * 0.55
    // A drowsy one opens its eyes for a visitor.
    if (looks) shown.lids = Math.min(shown.lids, mind.purrs ? 0.45 : 0.15)

    // Washing: a paw to the mouth, four licks, then over the ear and down the cheek.
    life.wash = damp(life.wash, mind.doing === 'wash' && life.since > 1 ? 1 : 0, 3, dt)
    if (life.wash > 0.01) {
      const round = (t * 0.27) % 1
      const wipe = smoothstep(round, 0.52, 0.62) * (1 - smoothstep(round, 0.90, 1))
      const over = Math.sin(smoothstep(round, 0.60, 0.92) * Math.PI)
      const lick = Math.max(0, Math.sin(t * 9.5)) * (1 - wipe)
      const w = life.wash
      const to = (key: keyof Pose, v: number) => void (shown[key] += (v - shown[key]) * w)
      to('frX', -0.012 - over * 0.022)
      to('frY', 0.252 + lick * 0.010 + over * 0.085)
      to('frZ', 0.168 - over * 0.030)
      to('frL', -0.45 - over * 0.5)
      to('frT', 0.9 - over * 0.4)
      to('neckP', 0.34 - over * 0.05)
      to('headP', 0.86 + lick * 0.13 - over * 0.12)
      to('headR', over * 0.34)
      to('headY', -0.16 - over * 0.16)
      to('jaw', lick * 0.16)
      to('lids', 0.75)
    }

    // Blinks: quick ones now and then, and slow ones for friends.
    life.blink -= dt
    if (life.blink < -0.9) life.blink = mind.purrs ? 2.2 + Math.random() * 3 : 2.5 + Math.random() * 6
    const slow = mind.purrs ? 0.45 : 0.09
    const shut = life.blink < 0 ? Math.max(0, 1 - Math.abs(life.blink + slow) / slow) : 0
    body.setLids(Math.max(shown.lids, shut))
    // Now and then an ear turns toward a sound.
    const twitch = smoothstep(Math.sin(t * 0.7 + Math.sin(t * 0.23) * 4), 0.985, 1)
    shown.ears = clamp(shown.ears + twitch * 0.35, 0, 1)
    body.wide.value = damp(body.wide.value, clamp(1 - daylight(world.time) * 0.75 + (mind.afraid > 0 ? 0.4 : 0), 0.12, 1), 2, dt)

    const pace = mind.doing === 'curl' ? 1.5 : mind.afraid > 0 ? 5 : 2.3
    const breath = Math.sin(t * pace) * 0.014 + (mind.purrs ? Math.sin(t * 160) * 0.0022 : 0)
    body.object.position.set(mind.x, 0.002, mind.z)
    body.object.rotation.y = mind.yaw
    body.object.scale.setScalar(SIZE)
    const { r, g, b } = glow.glowWindow.value
    body.setLight(0.05 + (r * 0.3 + g * 0.5 + b * 0.2) * 0.012)
    life.asleep = clamp(life.asleep + (wanted === 'curl' ? dt : -dt * 1.6) / TAKES.curl, 0, 1)
    body.setSleep(smoothstep(life.asleep, 0.12, 0.95), breath * 0.22)
    body.setDistance(camera.position.distanceTo(body.object.position) / SIZE)
    applyPose(body.skeleton, shown, body.object, { shoulders, breath })
    const low = 1 - smoothstep(shown.y, 0.07, 0.23)
    const middle = shown.z * 0.35 * SIZE
    shade.current.position.set(mind.x + sin * middle, 0.012, mind.z + cos * middle)
    shade.current.rotation.z = mind.yaw
    // Curled up it lies on a round spot.
    const round_ = smoothstep(life.asleep, 0.12, 0.95)
    shade.current.scale.set(SIZE * lerp(0.27 + low * 0.10, 0.46, round_), SIZE * lerp(0.54 - low * 0.08, 0.46, round_), 1)
    ;(shade.current.material as THREE.MeshBasicMaterial).opacity = 0.5 + low * 0.42
  })
  return (
    <>
      <primitive object={body.object} />
      {/* It darkens the floor softly where it lies, and less where it stands on its legs. */}
      <mesh ref={shade} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#000000" map={dot} transparent depthWrite={false} />
      </mesh>
    </>
  )
}
