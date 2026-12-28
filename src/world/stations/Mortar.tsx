import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { INGREDIENT_LOOK } from '../../data/look'
import { useGame } from '../../state/game'
import { loose } from '../art/Room'
import { movingMaterial } from '../art/surfaces'
import { chance, Instances } from '../fx/Instances'
import { MORTAR } from '../layout'
import { useLevel } from '../quality'
import { controls, grinding, pestle } from '../runtime'
import { PestleShoe } from '../Things'

/** Inside of the bowl: how wide it is at a height. Follows mortar_bench() in art/room.py. */
const wideAt = (y: number) => 0.095 + Math.sqrt(Math.max(0, y - 0.07)) * 0.24

/** A curled chip of bark, and a broken crumb. */
const chip = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 2.6, 7, 3, true, 0, 2.2).rotateX(Math.PI / 2)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + Math.sin(p.getZ(i) * 2.1) * 0.12, p.getY(i) - 0.7 + Math.cos(p.getZ(i) * 1.7) * 0.1, p.getZ(i) * (1 + Math.sin(p.getX(i) * 5) * 0.12))
  g.computeVertexNormals()
  return g
})()
const crumb = (() => {
  const g = new THREE.IcosahedronGeometry(1, 2)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.2 * Math.sin(p.getX(i) * 4 + 1) * Math.cos(p.getY(i) * 3.4) + 0.12 * Math.sin(p.getZ(i) * 6)
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()
/** The heap: a soft mound with the hollow a pestle leaves. */
const mound = (() => {
  const g = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2)
  const [rings, spokes] = [14, 48]
  const at: number[] = [0, 0.62, 0]
  const uv: number[] = [0.5, 0.5]
  const index: number[] = []
  for (let i = 1; i <= rings; i++)
    for (let s = 0; s < spokes; s++) {
      const [r, a] = [i / rings, (s / spokes) * Math.PI * 2]
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
      const high = (1 - r ** 2.2) * (0.62 + 0.45 * Math.sin(Math.min(1, r * 2.2) * Math.PI * 0.5)) + 0.07 * Math.sin(x * 9 + 1) * Math.cos(z * 8) * (1 - r) + 0.03 * Math.sin(x * 23) * Math.sin(z * 19 + 2) * (1 - r * r)
      at.push(x, high, z)
      uv.push(0.5 + x * 0.6, 0.5 + z * 0.6)
      if (i < rings) index.push(1 + (i - 1) * spokes + s, 1 + (i - 1) * spokes + ((s + 1) % spokes), 1 + i * spokes + s, 1 + (i - 1) * spokes + ((s + 1) % spokes), 1 + i * spokes + ((s + 1) % spokes), 1 + i * spokes + s)
      if (i === 1) index.push(0, 1 + ((s + 1) % spokes), 1 + s)
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
})()
const white = (g: THREE.BufferGeometry) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3))
for (const g of [chip, crumb, mound]) white(g)

/** Where a hand holds the pestle right now, and which way its upper end points. */
export const pestleNow = { grip: new THREE.Vector3(), way: new THREE.Vector3(0, 1, 0) }

const scratch = new THREE.Vector3()

export function Mortar() {
  const level = useLevel()
  const stone = useMemo(() => loose('pestle'), [])
  const looks = useMemo(
    () => ({
      stone: movingMaterial('stone', level),
      bark: movingMaterial('bark', level, { side: THREE.DoubleSide }),
      ash: movingMaterial('ash', level),
      heap: movingMaterial('ash', level) as THREE.MeshStandardMaterial,
    }),
    [level],
  )
  const pivot = useRef<THREE.Group>(null!)
  const heap = useRef<THREE.Mesh>(null!)
  const work = useRef(0)
  const whole = useMemo(() => new THREE.Color(), [])
  const dust = useMemo(() => new THREE.Color(), [])

  // Before everything else in the frame, because the alchemist's hand follows the pestle.
  useFrame((_, dt) => {
    const { station, brewery } = useGame.getState()
    const load = brewery.mortar
    const active = station === 'mortar' && load ? Math.max(controls.hold ? 1 : 0, controls.stir) : 0
    work.current = THREE.MathUtils.damp(work.current, active, 9, dt)
    grinding.now = load ? work.current : 0
    if (controls.hold && active) pestle.angle += dt * 6.2
    // Resting against the rim, or held nearly upright and turned round the bowl.
    const lean = 0.43 - work.current * 0.26
    const press = Math.sin(pestle.angle * 2) * 0.012 * work.current
    pivot.current.position.set(Math.cos(pestle.angle) * 0.045 * work.current, 0.076 + press + (load ? 0.012 : 0), Math.sin(pestle.angle) * 0.045 * work.current)
    pivot.current.rotation.set(Math.sin(pestle.angle) * lean, 0, -Math.cos(pestle.angle) * lean)
    pestleNow.way.set(0, 1, 0).applyEuler(pivot.current.rotation)
    pestleNow.grip.copy(pivot.current.position).add(scratch.set(...MORTAR)).addScaledVector(pestleNow.way, 0.255)

    heap.current.visible = load !== null
    if (load) {
      const look = INGREDIENT_LOOK[load.ingredient]
      whole.set(look.whole)
      dust.set(look.dust)
      const f = load.fineness
      const full = 0.55 + load.measures * 0.075
      const high = (0.016 + 0.034 * f) * full * 1.5
      const wide = wideAt(0.072 + high * 0.5) * (0.72 + 0.28 * f)
      heap.current.scale.set(wide, high, wide)
      heap.current.position.y = 0.071
      heap.current.rotation.y = pestle.angle * 0.25
      // The picture of ash is dark. The colour is lifted, so that the powder ends as pale as it should.
      looks.heap.color.lerpColors(whole, dust, 0.2 + 0.8 * f).multiplyScalar(2.5)
    }
  }, -1)

  const place = (chunky: boolean) => ({ at: o, colour }: { at: THREE.Object3D; colour: THREE.Color }, i: number, time: number): boolean => {
    const load = useGame.getState().brewery.mortar
    if (!load || (load.ingredient === 'willowBark') !== chunky) return false
    const f = load.fineness
    if (i >= load.measures * 16) return false
    const spin = pestle.angle * 0.35 * (0.5 + chance(i, 1))
    const a = chance(i, 2) * Math.PI * 2 + spin
    const r = 0.128 * Math.sqrt(chance(i, 3))
    // Pieces break into smaller ones, and at last into the powder below.
    const size = THREE.MathUtils.lerp(chunky ? 0.0125 + chance(i, 4) * 0.0075 : 0.012 + chance(i, 4) * 0.01, 0.0016, f ** 0.55)
    const jump = work.current * Math.max(0, Math.sin(time * 14 + i * 2.4)) * 0.012
    o.position.set(Math.cos(a) * r, 0.080 + r * r * 2.2 + (chance(i, 5) * 0.030 + 0.012) * (1 - f * 0.4) + size * 0.4 + jump, Math.sin(a) * r)
    o.scale.set(size, size, chunky ? size * (1.1 + chance(i, 8) * 0.8) * (1 - f * 0.5) : size)
    o.rotation.set(chance(i, 6) * 0.9 - 0.45, i * 2.1 + spin, chance(i, 7) * 0.9 - 0.45)
    colour.lerpColors(whole, dust, f * 0.9 * (0.6 + 0.4 * chance(i, 5))).multiplyScalar((chunky ? 2.6 : 2.3) * (0.7 + chance(i, 6) * 0.5))
    return true
  }

  // Fine dust rises once the grind goes too far.
  const cloud = ({ at: o, colour }: { at: THREE.Object3D; colour: THREE.Color }, i: number, time: number): boolean => {
    const load = useGame.getState().brewery.mortar
    if (!load || load.fineness < 0.86 || work.current < 0.2) return false
    const life = (time * 0.7 + chance(i, 1)) % 1
    const a = chance(i, 2) * 6.3
    o.position.set(Math.cos(a) * 0.12 * (1 + life), 0.2 + life * 0.22, Math.sin(a) * 0.12 * (1 + life))
    o.scale.setScalar(0.0032 * Math.sin(life * Math.PI))
    colour.copy(dust).multiplyScalar(2.2)
    return true
  }

  return (
    <group position={MORTAR}>
      <group ref={pivot}>
        {stone.map((p) => (
          <mesh key={p.name} geometry={p.geometry} material={looks.stone} castShadow />
        ))}
        <PestleShoe />
      </group>
      <mesh ref={heap} geometry={mound} material={looks.heap} visible={false} />
      <Instances count={96} geometry={chip} material={looks.bark} coloured place={place(true)} />
      <Instances count={96} geometry={crumb} material={looks.ash} coloured place={place(false)} />
      <Instances count={22} geometry={crumb} material={looks.ash} coloured place={cloud} />
    </group>
  )
}
