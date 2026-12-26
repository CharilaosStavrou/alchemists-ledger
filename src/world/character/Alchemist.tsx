import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { INGREDIENT_LOOK } from '../../data/look'
import { useGame } from '../../state/game'
import { matte } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'
import { controls, pestle, player, pouring, since } from '../runtime'
import { brewColour, CarriedBottle } from '../stations/Bottling'
import { buildLimb, STARTING_LOOK, type Look } from './wardrobe'

const { damp, lerp } = THREE.MathUtils

const bowl = () => new Kit(3).turned([[0, 0], [0.05, 0], [0.105, 0.05], [0.12, 0.085], [0.105, 0.085], [0.05, 0.03], [0, 0.03]], [0, 0, 0], C.woodLight, { sides: 12, vary: 0.05 }).build()
const pail = () => new Kit(2).turned([[0, 0], [0.075, 0], [0.1, 0.14], [0.09, 0.14], [0.07, 0.02], [0, 0.02]], [0, 0, 0], C.copper, { sides: 12, vary: 0.05 }).build()
const mound = new THREE.ConeGeometry(0.095, 0.05, 10)
const filling = new THREE.CylinderGeometry(0.092, 0.092, 0.01, 12)

/** Fades the figure out when the camera has to come very close. */
export const figure = { shown: true }

export function Alchemist({ look = STARTING_LOOK }: { look?: Look }) {
  const parts = useMemo(
    () => ({
      torso: buildLimb('torso', look),
      head: buildLimb('head', look),
      upperArm: [buildLimb('upperArm', look, -1), buildLimb('upperArm', look, 1)] as const,
      foreArm: [buildLimb('foreArm', look, -1), buildLimb('foreArm', look, 1)] as const,
      thigh: buildLimb('thigh', look),
      shin: buildLimb('shin', look),
      bowl: bowl(),
      pail: pail(),
    }),
    [look],
  )
  const root = useRef<THREE.Group>(null!)
  const hips = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const arms = useRef<(THREE.Group | null)[]>([])
  const elbows = useRef<(THREE.Group | null)[]>([])
  const legs = useRef<(THREE.Group | null)[]>([])
  const knees = useRef<(THREE.Group | null)[]>([])
  const carried = useRef<THREE.Group>(null!)
  const dish = useRef<THREE.Group>(null!)
  const bucket = useRef<THREE.Group>(null!)
  const flask = useRef<THREE.Group>(null!)
  const pile = useRef<THREE.Mesh>(null!)
  const motion = useMemo(() => ({ stride: 0, walk: 0, work: 0, carry: 0, reach: 0 }), [])
  const material = useMemo(() => new THREE.MeshLambertMaterial({ flatShading: true }), [])
  const liquid = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.2 }), [])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const { hand, station, phase } = useGame.getState()
    const g = root.current
    g.visible = figure.shown && phase !== 'title'
    g.position.set(player.x, 0, player.z)
    g.rotation.y = player.yaw

    motion.walk = damp(motion.walk, Math.min(1, player.speed / 2.4), 10, dt)
    motion.stride += player.speed * dt * 3.5
    motion.work = damp(motion.work, station ? 1 : 0, 6, dt)
    motion.carry = damp(motion.carry, hand ? 1 : 0, 8, dt)
    // A quick reach forward whenever something is picked up, tipped in or pumped.
    const latest = Math.min(since('reach'), since('scoop'), since('tip'), since('splash'), since('log'), since('unlog'), since('pump'), since('ladle'), since('cork'), since('post'))
    motion.reach = damp(motion.reach, latest < 0.32 ? 1 : 0, latest < 0.32 ? 18 : 7, dt)

    const { walk, work, carry, reach } = motion
    const swing = Math.sin(motion.stride) * walk
    const breath = Math.sin(t * 1.7) * 0.008 * (1 - walk)
    hips.current.position.y = 0.68 + Math.abs(Math.cos(motion.stride)) * 0.035 * walk + breath
    hips.current.rotation.set(walk * -0.07 - work * 0.08 - reach * 0.12, swing * 0.07, Math.sin(motion.stride) * 0.025 * walk)
    head.current.rotation.set(work * -0.24 + walk * 0.05 + Math.sin(t * 0.9) * 0.02, -swing * 0.05 + Math.sin(t * 0.43) * 0.14 * (1 - walk) * (1 - work), Math.sin(t * 0.6) * 0.02)

    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1
      const step = Math.sin(motion.stride + (i ? Math.PI : 0)) * walk
      legs.current[i]!.rotation.x = step * 0.62
      knees.current[i]!.rotation.x = -Math.max(0, -Math.sin(motion.stride + (i ? Math.PI : 0) + 0.9)) * 0.95 * walk

      let raise = -step * 0.55
      let bend = 0.22 + walk * 0.3
      let spread = side * (0.13 + breath * 2)
      // Working at a bench, or carrying something in front.
      raise = lerp(raise, 0.62, Math.max(work * 0.85, carry))
      bend = lerp(bend, 1.02, Math.max(work, carry))
      spread = lerp(spread, side * -0.14, Math.max(work * 0.5, carry))
      raise += reach * 0.62
      bend -= reach * 0.62
      if (station === 'mortar' && i === 1) {
        const effort = controls.hold ? 1 : controls.stir
        raise += Math.sin(pestle.angle) * 0.13 * effort
        spread += Math.cos(pestle.angle) * 0.16 * effort
      }
      if (station === 'bottling' && pouring.active && i === 1) raise += 0.35
      arms.current[i]!.rotation.set(raise, 0, spread)
      elbows.current[i]!.rotation.x = bend
    }

    carried.current.visible = hand !== null && carry > 0.3 && !(station === 'bottling' && hand.kind === 'brew')
    dish.current.visible = hand?.kind === 'ingredient' && hand.portion.ingredient !== 'vinegar'
    bucket.current.visible = hand?.kind === 'brew' || (hand?.kind === 'ingredient' && hand.portion.ingredient === 'vinegar')
    flask.current.visible = hand?.kind === 'bottle'
    if (hand?.kind === 'ingredient') {
      const hue = INGREDIENT_LOOK[hand.portion.ingredient]
      material.color.set(hue.whole).lerp(scratch.set(hue.dust), 0.2 + hand.portion.fineness * 0.8)
      liquid.color.set(hue.whole)
      pile.current.scale.y = 0.6 + hand.portion.measures * 0.22
    } else if (hand) brewColour(hand.brew, liquid.color)
  })

  return (
    <group ref={root}>
      <group ref={hips}>
        <group rotation={[0, 0, 0]}>
          <mesh geometry={parts.torso} material={matte} castShadow receiveShadow />
          <group ref={head} position={[0, 0.5, 0]}>
            <mesh geometry={parts.head} material={matte} castShadow />
          </group>
          {([0, 1] as const).map((i) => (
            <group key={i} ref={(g) => void (arms.current[i] = g)} position={[i ? 0.215 : -0.215, 0.345, 0]}>
              <mesh geometry={parts.upperArm[i]} material={matte} castShadow />
              <group ref={(g) => void (elbows.current[i] = g)} position={[0, -0.25, 0]}>
                <mesh geometry={parts.foreArm[i]} material={matte} castShadow />
              </group>
            </group>
          ))}
          <group ref={carried} position={[0, 0.06, -0.37]}>
            <group ref={dish}>
              <mesh geometry={parts.bowl} material={matte} castShadow />
              <mesh ref={pile} geometry={mound} material={material} position={[0, 0.095, 0]} />
            </group>
            <group ref={bucket}>
              <mesh geometry={parts.pail} material={matte} castShadow />
              <mesh geometry={filling} material={liquid} position={[0, 0.115, 0]} />
            </group>
            <group ref={flask}>
              <CarriedBottle material={liquid} />
            </group>
          </group>
        </group>
        {([0, 1] as const).map((i) => (
          <group key={i} ref={(g) => void (legs.current[i] = g)} position={[i ? 0.095 : -0.095, -0.02, 0]}>
            <mesh geometry={parts.thigh} material={matte} castShadow />
            <group ref={(g) => void (knees.current[i] = g)} position={[0, -0.29, 0]}>
              <mesh geometry={parts.shin} material={matte} castShadow />
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}

const scratch = new THREE.Color()
