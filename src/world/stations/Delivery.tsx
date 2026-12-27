import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../state/game'
import { liquidMaterial } from '../art/glassware'
import { loose } from '../art/Room'
import { movingMaterial } from '../art/surfaces'
import { LETTER_BOX } from '../layout'
import { useLevel } from '../quality'
import { since } from '../runtime'
import { brewColour, CarriedBottle } from './Bottling'

/** Where the lid of the strongbox turns. Follows letter_box() in art/room.py. */
const HINGE = [0, 0.748, 0.25] as const

export function Delivery() {
  const level = useLevel()
  const lid = useMemo(() => loose('post_lid'), [])
  const look = useMemo(() => movingMaterial('furniture', level), [level])
  const liquid = useMemo(liquidMaterial, [])
  const hinge = useRef<THREE.Group>(null!)
  const bottle = useRef<THREE.Group>(null!)
  const open = useRef(0)

  useFrame((_, dt) => {
    const { station, hand } = useGame.getState()
    const sent = since('post')
    const wanted = station === 'delivery' && (hand?.kind === 'bottle' || sent < 0.7) ? 1 : 0
    open.current = THREE.MathUtils.damp(open.current, wanted, 7, dt)
    hinge.current.rotation.x = open.current * 1.32
    if (hand?.kind === 'bottle') brewColour(hand.brew, liquid.color)
    bottle.current.visible = sent < 1
    bottle.current.position.y = 0.62 + Math.max(0, 0.45 - sent * 1.6)
    bottle.current.rotation.z = Math.min(1, sent * 1.6) * 1.35
  })

  return (
    <group position={LETTER_BOX}>
      <group ref={hinge} position={HINGE}>
        {lid.map((p) => (
          <mesh key={p.name} geometry={p.geometry} material={look} castShadow />
        ))}
      </group>
      <group ref={bottle} visible={false}>
        <CarriedBottle material={liquid} />
      </group>
    </group>
  )
}
