import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../state/game'
import { matte } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'
import { since } from '../runtime'
import { CarriedBottle, brewColour } from './Bottling'

const AT = [3.2, 0, 3.86] as const

const body = () => {
  const k = new Kit(51)
  const [w, d] = [0.92, 0.66]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.09, 0.4, 0.09], [sx * (w / 2 - 0.07), 0.2, sz * (d / 2 - 0.07)], C.timber, { cut: 0.02 })
  for (let i = 0; i < 2; i++) {
    const y = 0.49 + i * 0.2
    for (const s of [-1, 1]) {
      k.box([w, 0.19, 0.04], [0, y, s * (d / 2 - 0.02)], C.wood, { vary: 0.12 })
      k.box([0.04, 0.19, d - 0.08], [s * (w / 2 - 0.02), y, 0], C.wood, { vary: 0.12 })
    }
  }
  k.box([w - 0.06, 0.03, d - 0.06], [0, 0.41, 0], C.timberDark)
  // Straw inside, iron bands outside, and a painted letter on the front.
  k.cylinder(0.36, 0.36, 0.06, [0, 0.46, 0], C.straw, { sides: 9, wobble: 0.035, vary: 0.2, scale: [1.1, 1, 0.75] })
  for (const s of [-0.34, 0.34]) k.box([0.05, 0.42, d + 0.02], [s, 0.59, 0], C.iron, { cut: 0.006 })
  k.box([0.22, 0.15, 0.012], [0, 0.6, -d / 2 - 0.004], C.paper, { cut: 0.004 })
  k.box([0.15, 0.012, 0.012], [-0.045, 0.625, -d / 2 - 0.012], '#8a6a45', { rot: [0, 0, -0.5], cut: 0.002 })
  k.box([0.15, 0.012, 0.012], [0.045, 0.625, -d / 2 - 0.012], '#8a6a45', { rot: [0, 0, 0.5], cut: 0.002 })
  k.cylinder(0.022, 0.022, 0.012, [0, 0.595, -d / 2 - 0.014], C.wax, { rot: [Math.PI / 2, 0, 0], sides: 8 })
  return k.build()
}

const lid = () => {
  const k = new Kit(52)
  for (let i = 0; i < 3; i++) k.box([0.98, 0.05, 0.235], [0, 0.025, -0.12 - i * 0.24], C.woodLight, { vary: 0.12, cut: 0.012 })
  for (const s of [-0.34, 0.34]) k.box([0.05, 0.02, 0.72], [s, 0.055, -0.36], C.iron, { cut: 0.005 })
  k.ring(0.045, 0.011, [0, 0.05, -0.7], C.brass, { sides: 9 })
  return k.build()
}

export function Delivery() {
  const shapes = useMemo(() => ({ body: body(), lid: lid() }), [])
  const hinge = useRef<THREE.Group>(null!)
  const bottle = useRef<THREE.Group>(null!)
  const open = useRef(0)

  useFrame((_, dt) => {
    const { station, hand } = useGame.getState()
    const sent = since('post')
    const wanted = station === 'delivery' && (hand?.kind === 'bottle' || sent < 0.7) ? 1 : 0
    open.current = THREE.MathUtils.damp(open.current, wanted, 7, dt)
    hinge.current.rotation.x = open.current * 1.4
    if (hand?.kind === 'bottle') brewColour(hand.brew, liquid.color)
    bottle.current.visible = sent < 1
    bottle.current.position.y = 0.5 + Math.max(0, 0.55 - sent * 1.6)
    bottle.current.rotation.z = Math.min(1, sent * 1.6) * 1.35
  })

  return (
    <group position={AT}>
      <mesh geometry={shapes.body} material={matte} castShadow receiveShadow />
      <group ref={hinge} position={[0, 0.79, 0.34]}>
        <mesh geometry={shapes.lid} material={matte} castShadow receiveShadow />
      </group>
      <group ref={bottle} visible={false}>
        <CarriedBottle material={liquid} />
      </group>
    </group>
  )
}

const liquid = new THREE.MeshStandardMaterial({ roughness: 0.2 })
