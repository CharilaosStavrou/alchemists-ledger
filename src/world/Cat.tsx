import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { matte } from './materials'
import { Kit } from './models/kit'

const FUR = '#c27a3a'
const STRIPE = '#96552a'
const CREAM = '#f0dcb8'

const curled = () =>
  new Kit(90)
    .ball(0.19, [0, 0.09, 0], FUR, { detail: 2, scale: [1.12, 0.62, 0.92], wobble: 0.006, vary: 0.08 })
    .ball(0.1, [0.13, 0.085, -0.11], FUR, { detail: 1, scale: [1.05, 0.82, 0.95], vary: 0.06 })
    .add(new THREE.ConeGeometry(0.036, 0.065, 4), FUR, [0.1, 0.17, -0.085], { rot: [0.1, 0.4, 0.25] })
    .add(new THREE.ConeGeometry(0.036, 0.065, 4), FUR, [0.185, 0.165, -0.095], { rot: [0.1, 0.2, -0.3] })
    .ball(0.032, [0.17, 0.066, -0.19], CREAM, { detail: 1, scale: [1.1, 0.8, 0.8] })
    .tube([[-0.17, 0.045, 0.08], [-0.2, 0.04, -0.08], [-0.08, 0.036, -0.2], [0.06, 0.036, -0.215]], 0.034, FUR, { segments: 8, sides: 6 })
    .ball(0.036, [0.075, 0.036, -0.215], CREAM, { detail: 1 })
    // Darker stripes over the back.
    .tube([[-0.02, 0.2, -0.13], [-0.03, 0.216, 0], [-0.02, 0.19, 0.13]], 0.014, STRIPE, { segments: 6, sides: 5 })
    .tube([[-0.09, 0.18, -0.12], [-0.11, 0.196, 0], [-0.09, 0.17, 0.12]], 0.014, STRIPE, { segments: 6, sides: 5 })
    .tube([[0.05, 0.19, -0.08], [0.045, 0.206, 0.02], [0.05, 0.18, 0.12]], 0.013, STRIPE, { segments: 6, sides: 5 })
    .build()

/** The workshop cat. It sleeps by the fire and does nothing else. */
export function Cat({ at }: { at: [number, number, number] }) {
  const shape = useMemo(curled, [])
  const mesh = useRef<THREE.Mesh>(null!)
  useFrame(({ clock }) => {
    const breath = Math.sin(clock.elapsedTime * 1.25)
    mesh.current.scale.set(1 + breath * 0.006, 1 + breath * 0.028, 1 + breath * 0.006)
  })
  return <mesh ref={mesh} geometry={shape} material={matte} position={at} rotation={[0, 0.7, 0]} castShadow receiveShadow />
}
