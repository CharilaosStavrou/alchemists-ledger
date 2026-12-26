import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { INGREDIENT_LOOK } from '../../data/look'
import { useGame } from '../../state/game'
import { chance, Instances } from '../fx/Instances'
import { matte } from '../materials'
import { Kit } from '../models/kit'
import { controls, pestle } from '../runtime'

export const MORTAR = [-4.02, 0.93, -3.68] as const

const bowl = () =>
  new Kit(4)
    .turned([[0.02, 0], [0.12, 0], [0.125, 0.025], [0.09, 0.045], [0.15, 0.085], [0.2, 0.17], [0.205, 0.215], [0.178, 0.215], [0.16, 0.15], [0.1, 0.085], [0, 0.07]], [0, 0, 0], '#8f8a83', { sides: 14, vary: 0.05, wobble: 0.002 })
    .build()

const pestleShape = () =>
  new Kit(6).turned([[0, 0], [0.034, 0.008], [0.046, 0.04], [0.036, 0.085], [0.019, 0.13], [0.021, 0.3], [0.03, 0.34], [0.022, 0.375], [0, 0.38]], [0, 0, 0], '#a39d94', { sides: 9, vary: 0.05 }).build()

const grain = new THREE.IcosahedronGeometry(1, 0)
const strip = new THREE.BoxGeometry(1, 0.34, 2.1)
const grainMaterial = new THREE.MeshLambertMaterial({ flatShading: true })
const heapShape = new THREE.ConeGeometry(1, 1, 11, 2)

export function Mortar() {
  const shapes = useMemo(() => ({ bowl: bowl(), pestle: pestleShape() }), [])
  const pivot = useRef<THREE.Group>(null!)
  const heap = useRef<THREE.Mesh>(null!)
  const work = useRef(0)
  const whole = useMemo(() => new THREE.Color(), [])
  const dust = useMemo(() => new THREE.Color(), [])

  useFrame((_, dt) => {
    const { station, brewery } = useGame.getState()
    const load = brewery.mortar
    const active = station === 'mortar' && load ? Math.max(controls.hold ? 1 : 0, controls.stir) : 0
    work.current = THREE.MathUtils.damp(work.current, active, 9, dt)
    if (controls.hold && active) pestle.angle += dt * 6.2
    // Resting against the rim, or leaning round the bowl.
    const lean = 0.42 + work.current * 0.06
    const press = Math.sin(pestle.angle * 2) * 0.012 * work.current
    pivot.current.position.set(Math.cos(pestle.angle) * 0.055 * work.current, 0.078 + press + (load ? 0.012 : 0), Math.sin(pestle.angle) * 0.055 * work.current)
    pivot.current.rotation.set(Math.sin(pestle.angle) * lean, 0, -Math.cos(pestle.angle) * lean)

    heap.current.visible = load !== null
    if (load) {
      const look = INGREDIENT_LOOK[load.ingredient]
      whole.set(look.whole)
      dust.set(look.dust)
      const f = load.fineness
      const full = 0.55 + load.measures * 0.075
      heap.current.scale.set(0.135 * (0.6 + 0.4 * f) * Math.min(1.12, full + 0.12), (0.02 + 0.035 * f) * full * 1.6, 0.135 * (0.6 + 0.4 * f) * Math.min(1.12, full + 0.12))
      heap.current.position.y = 0.082 + heap.current.scale.y / 2
      heap.current.rotation.y = pestle.angle * 0.25
      ;(heap.current.material as THREE.MeshLambertMaterial).color.lerpColors(whole, dust, 0.25 + 0.75 * f)
    }
  })

  const place = (chunky: boolean) => ({ at: o, colour }: { at: THREE.Object3D; colour: THREE.Color }, i: number, time: number): boolean => {
    const load = useGame.getState().brewery.mortar
    if (!load || (load.ingredient === 'willowBark') !== chunky) return false
    const f = load.fineness
    if (i >= load.measures * 13) return false
    const spin = pestle.angle * 0.35 * (0.5 + chance(i, 1))
    const a = chance(i, 2) * Math.PI * 2 + spin
    const r = 0.13 * Math.sqrt(chance(i, 3))
    const size = THREE.MathUtils.lerp(0.026 + chance(i, 4) * 0.012, 0.0028, f ** 0.5)
    const jump = work.current * Math.max(0, Math.sin(time * 14 + i * 2.4)) * 0.012
    o.position.set(Math.cos(a) * r, 0.094 + (0.13 - r) * 0.28 + size * 0.5 + jump, Math.sin(a) * r)
    o.scale.set(size, size, chunky ? size * (1 - f * 0.55) : size)
    o.rotation.set(i * 1.3 + spin, i * 2.1, i * 0.7)
    colour.lerpColors(whole, dust, f * 0.9 * (0.6 + 0.4 * chance(i, 5))).multiplyScalar(0.8 + chance(i, 6) * 0.45)
    return true
  }

  // Fine dust rises once the grind goes too far.
  const cloud = ({ at: o, colour }: { at: THREE.Object3D; colour: THREE.Color }, i: number, time: number): boolean => {
    const load = useGame.getState().brewery.mortar
    if (!load || load.fineness < 0.86 || work.current < 0.2) return false
    const life = (time * 0.7 + chance(i, 1)) % 1
    const a = chance(i, 2) * 6.3
    o.position.set(Math.cos(a) * 0.12 * (1 + life), 0.2 + life * 0.2, Math.sin(a) * 0.12 * (1 + life))
    o.scale.setScalar(0.012 * Math.sin(life * Math.PI))
    colour.copy(dust)
    return true
  }

  return (
    <group position={MORTAR}>
      <mesh geometry={shapes.bowl} material={matte} castShadow receiveShadow />
      <group ref={pivot}>
        <mesh geometry={shapes.pestle} material={matte} castShadow />
      </group>
      <mesh ref={heap} geometry={heapShape}>
        <meshLambertMaterial flatShading />
      </mesh>
      <Instances count={78} geometry={strip} material={grainMaterial} coloured place={place(true)} />
      <Instances count={78} geometry={grain} material={grainMaterial} coloured place={place(false)} />
      <Instances count={16} geometry={grain} material={grainMaterial} coloured place={cloud} />
    </group>
  )
}
