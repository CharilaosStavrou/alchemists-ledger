import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BALANCE } from '../../data/balance'
import { brewRgb, INGREDIENT_LOOK } from '../../data/look'
import { dampShare } from '../../sim/cauldron'
import { bubbling, potLook, steaming } from '../../sim/readings'
import { useGame } from '../../state/game'
import { loose } from '../art/Room'
import { roomSeen } from '../art/light'
import { movingMaterial } from '../art/surfaces'
import { type BrewState, BrewSurface, Bubbles } from '../fx/Brew'
import { bars, Blaze, Fire } from '../fx/Flames'
import { chance, Instances } from '../fx/Instances'
import { SoftPuffs } from '../fx/SoftPuffs'
import { Sparks } from '../fx/Sparks'
import { HEARTH_FLOOR, POT } from '../layout'
import { PotTools } from './ElsasTools'
import { useLevel } from '../quality'
import { useGreatBellows } from '../Things'
import { turned } from '../art/glassware'
import { since } from '../runtime'
import { wind } from '../sky/wind'

const FLOOR = 0.6
/** Inside of the pot: height, and how wide it is there. Follows hearth_things() in art/corner.py. */
const INSIDE = [[0.6, 0.2], [0.622, 0.25], [0.69, 0.346], [0.79, 0.396], [0.87, 0.39], [0.93, 0.366]] as const

const widthAt = (y: number): number => {
  for (let i = 1; i < INSIDE.length; i++) {
    const [[y0, r0], [y1, r1]] = [INSIDE[i - 1]!, INSIDE[i]!]
    if (y <= y1) return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0))
  }
  return INSIDE[INSIDE.length - 1]![1]
}

/** How full the pot is, 0 to 1. One bottle fills it to two thirds, as it always has, and three nearly to the rim. */
export const potFill = (water: number): number => (water <= 4 ? water / 6 : 0.667 + ((water - 4) / (BALANCE.limits.water - 4)) * 0.4)

/** Height of the liquid, or null when the pot is empty. */
const liquidLevel = (): number | null => {
  const { water, charge } = useGame.getState().brewery.cauldron
  if (water === 0 && !charge) return null
  return FLOOR + 0.06 + potFill(water) * 0.25 + (charge ? 0.012 : 0)
}

export const firePower = (): number => useGame.getState().brewery.cauldron.fire

/** A small worn lump. `rough` makes it broken instead of round. */
const smooth = (seed: number, flat: number, rough = 0) => {
  const g = new THREE.IcosahedronGeometry(1, 3)
  const p = g.getAttribute('position')
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    let k = 1 + 0.16 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 2) + 0.1 * Math.sin(v.z * 5.3 + v.x * 2.2 + seed)
    // Broken faces: a few flat cuts through the ball.
    if (rough) for (let c = 0; c < 9; c++) {
      const [a, h] = [c * 2.4 + seed, 1 - (c + 0.5) / 4.5]
      const r = Math.sqrt(1 - h * h)
      const d = (v.x * Math.cos(a) * r + v.y * h + v.z * Math.sin(a) * r) * k
      const limit = 0.62 + 0.2 * Math.sin(c * 5.1 + seed)
      if (d > limit) k *= THREE.MathUtils.lerp(1, limit / d, rough)
    }
    p.setXYZ(i, v.x * k, v.y * k * flat, v.z * k)
  }
  g.computeVertexNormals()
  return g
}
const chip = smooth(1, 0.32)
const lump = smooth(4, 0.8, 0.9)
const FIRE_FOOT: [number, number, number] = [POT.x, HEARTH_FLOOR + 0.05, POT.z + 0.02]

const white = (g: THREE.BufferGeometry) => {
  if (!g.hasAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3))
  return g
}

/** Turn on the floor, extra height, tilt. */
const LOGS: [number, number, number][] = [
  [0.35, 0, 0.04],
  [1.75, 0.035, -0.05],
  [2.75, 0.075, 0.07],
  [0.95, 0.115, -0.05],
  [2.2, 0.15, 0.04],
]

function Logs({ embers }: { embers: THREE.IUniform<number> }) {
  const level = useLevel()
  const parts = useMemo(() => loose('log'), [])
  const materials = useMemo(() => parts.map((p) => movingMaterial(p.name, level, p.name === 'sawn' ? { roughness: 0.9 } : {}, p.name === 'bark' ? embers : undefined)), [parts, level, embers])
  const at = useMemo(() => new THREE.Object3D(), [])
  const shape = useMemo(() => {
    const box = new THREE.Box3()
    for (const p of parts) box.union(new THREE.Box3().setFromBufferAttribute(p.geometry.getAttribute('position') as THREE.BufferAttribute))
    return { half: (box.max.x - box.min.x) / 2, radius: (box.max.y - box.min.y + box.max.z - box.min.z) / 4 }
  }, [parts])
  const place = ({ at: o }: { at: THREE.Object3D }, i: number): boolean => {
    const { fuel } = useGame.getState().brewery.cauldron
    const shown = Math.ceil(fuel - 0.15)
    if (i >= shown) return false
    const [a, high, lift] = LOGS[i]!
    const left = i === shown - 1 ? Math.max(0.45, fuel - (shown - 1)) : 1
    o.position.set(POT.x + Math.cos(a) * 0.07, HEARTH_FLOOR + 0.09 + high + (i === shown - 1 ? Math.max(0, 0.25 - since('log')) * 2.4 : 0), POT.z + Math.sin(a) * 0.07)
    o.rotation.set(0, a, lift)
    o.scale.set(1, left, left)
    return true
  }
  // The flames have to know where the logs lie.
  useFrame(() => {
    bars.forEach(({ middle, along }, i) => {
      if (!place({ at }, i)) return void (middle.w = 0)
      const { y: a, z: lift } = at.rotation
      middle.set(at.position.x, at.position.y, at.position.z, shape.radius * at.scale.y * 0.97)
      along.set(Math.cos(lift) * Math.cos(a), Math.sin(lift), -Math.cos(lift) * Math.sin(a), shape.half)
    })
  })
  return parts.map((p, i) => <Instances key={p.name} count={LOGS.length} geometry={p.geometry} material={materials[i]!} place={place} />)
}

/** Resting on the slab, with its nose toward the fire. The lid turns at the nose, and the bag follows it. */
function Bellows() {
  const level = useLevel()
  const { base, lid, bag, foot } = useMemo(() => {
    const [leather] = loose('bellows_bag')
    const g = leather!.geometry.toNonIndexed()
    const p = g.getAttribute('position')
    const plain = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3).setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < p.count; i++) plain.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i))
    g.setAttribute('position', plain)
    return { base: loose('bellows_base'), lid: loose('bellows_lid'), bag: g, foot: (plain.array as Float32Array).slice() }
  }, [])
  const looks = useMemo(() => Object.fromEntries(['table', 'copper', 'iron', 'leather'].map((n) => [n, movingMaterial(n, level, n === 'leather' ? { side: THREE.DoubleSide } : {})])), [level])
  const top = useRef<THREE.Group>(null!)
  const HINGE = -0.27
  // The great ones are the same bellows, grown by a third, with brass bands and a longer nose.
  const great = useGreatBellows()
  const nose = useMemo(() => turned([[0.034, -0.26], [0.038, -0.3], [0.03, -0.33], [0.022, -0.46], [0.027, -0.475], [0.024, -0.49], [0.016, -0.49]], 24, 20).rotateX(Math.PI / 2).translate(0, 0.022, 0), [])
  const bands = useMemo(() => [-0.05, 0.13].map((z) => new THREE.BoxGeometry(z < 0 ? 0.306 : 0.262, 0.006, 0.026).translate(0, 0.0185, z)).map((g) => white(g)), [])
  useFrame(() => {
    const pump = Math.max(0, 1 - since('pump') / 0.45)
    const open = 0.36 * (1 - Math.sin(pump * Math.PI))
    top.current.rotation.x = -open
    const p = bag.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setY(i, 0.014 + foot[i * 3 + 1]! * (0.006 + Math.max(0, foot[i * 3 + 2]! - HINGE) * Math.tan(open)))
    p.needsUpdate = true
  })
  return (
    <group position={great ? [1.09, HEARTH_FLOOR + 0.008, -1.39] : [1.02, HEARTH_FLOOR + 0.008, -1.41]} rotation={[0, 1.12, 0]} scale={great ? 1.32 : 1}>
      {great && <mesh geometry={nose} material={looks.copper!} castShadow />}
      {base.map((p) => (
        <mesh key={p.name} geometry={p.geometry} material={looks[p.name]!} castShadow receiveShadow />
      ))}
      <mesh geometry={bag} material={looks.leather!} frustumCulled={false} />
      <group ref={top} position={[0, 0.018, HINGE]}>
        <group position={[0, 0, -HINGE]}>
          {lid.map((p) => (
            <mesh key={p.name} geometry={p.geometry} material={looks[p.name]!} receiveShadow />
          ))}
          {great && bands.map((g, i) => <mesh key={i} geometry={g} material={looks.copper!} />)}
        </group>
      </group>
    </group>
  )
}

export function Cauldron() {
  const level = useLevel()
  const gl = useThree((s) => s.gl)
  const { mirror } = roomSeen(gl)
  const height = useRef(FLOOR)
  const stream = useRef<THREE.Mesh>(null!)
  const embers = useMemo<THREE.IUniform<number>>(() => ({ value: 0 }), [])
  const brew = useMemo<BrewState>(() => ({ level: null, radius: 0.36, colour: new THREE.Color(), boil: 0, splash: 0, fire: 0, foul: 0 }), [])
  const coalLook = useMemo(() => movingMaterial('ash', level, { color: '#6a625e' }, embers), [level, embers])
  const chipLook = useMemo(() => movingMaterial('bark', level, {}), [level])

  useFrame(({ clock }, dt) => {
    const { cauldron: s } = useGame.getState().brewery
    const target = liquidLevel()
    if (target !== null) {
      height.current = Math.abs(height.current - target) > 0.4 ? target : THREE.MathUtils.damp(height.current, target, 5, dt)
      const look = potLook(s)
      // A little too much heat only clouds the colour. Past half of it the brew is lost, and has to look it.
      brew.foul = THREE.MathUtils.smoothstep(look.murk, 0.32, 0.8)
      const [r, g, b] = brewRgb(s.charge?.ingredient ?? null, look)
      brew.colour.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
    } else height.current = FLOOR
    brew.level = target === null ? null : height.current
    brew.radius = widthAt(height.current) + 0.002
    brew.boil = bubbling(s.temp)
    brew.splash = Math.min(1, Math.max(0, 1 - since('splash')) + Math.max(0, 1 - since('tip')) * 0.6)
    brew.fire = Math.min(1.2, s.fire)
    embers.value = Math.min(1.1, 0.12 + s.fire * 0.9 + Math.max(0, 1 - since('pump')) * 0.5 * s.fire) * (0.92 + 0.08 * Math.sin(clock.elapsedTime * 2.3))

    const pouring = since('splash')
    stream.current.visible = pouring < 0.55 && useGame.getState().station === 'cauldron'
    stream.current.scale.y = Math.min(1, pouring * 5)
  })

  return (
    <group>
      <BrewSurface at={[POT.x, POT.z]} state={() => brew} mirror={mirror} plain={level === 'low'} />
      <Bubbles at={[POT.x, POT.z]} count={level === 'low' ? 30 : 70} state={() => brew} mirror={mirror} />
      <Logs embers={embers} />
      <Bellows />
      <PotTools />
      <Fire at={FIRE_FOOT} radius={level === 'low' ? 0.33 : 0.27} height={level === 'low' ? 0.8 : 0.72} count={level === 'low' ? 4 : 7} power={firePower} drawn />
      {level !== 'low' && <Blaze at={FIRE_FOOT} power={firePower} steps={level === 'high' ? 18 : 12} />}
      <Sparks at={FIRE_FOOT} count={level === 'low' ? 16 : 56} power={firePower} rush={() => Math.max(0, 1 - since('pump'))} burst={() => (firePower() < 0.03 ? 99 : Math.min(since('pump'), since('log')))} />

      {/* Glowing coals on the ash. */}
      <Instances
        count={56}
        geometry={white(lump)}
        material={coalLook}
        place={({ at: o }, i) => {
          const a = chance(i, 3) * 6.3
          const r = Math.sqrt(chance(i, 4)) * 0.38
          o.position.set(POT.x + Math.cos(a) * r, HEARTH_FLOOR + 0.05 + (0.38 - r) * 0.1, POT.z + Math.sin(a) * r)
          o.rotation.set(i, i * 2.1, i * 0.7)
          o.scale.setScalar(0.012 + chance(i, 5) ** 2 * 0.03)
          return true
        }}
      />

      {/* Pieces of the ingredient, floating. */}
      <Instances
        count={26}
        geometry={white(chip)}
        material={chipLook}
        coloured
        place={({ at: o, colour: c }, i, time) => {
          const { charge, extracted } = useGame.getState().brewery.cauldron
          if (!charge || BALANCE.ingredients[charge.ingredient].liquid || i >= 6 + charge.measures * 4) return false
          const a = chance(i, 1) * 6.3 + time * (0.05 + brew.boil * 0.3 + (useGame.getState().brewery.cauldron.stir ?? 0) * 1.6) * (0.6 + chance(i, 6) * 0.8)
          const r = (0.12 + chance(i, 2) * 0.74) * brew.radius * (0.95 + 0.05 * Math.sin(time + i))
          const size = THREE.MathUtils.lerp(0.016, 0.0035, charge.fineness) * (0.6 + chance(i, 7) * 0.9) * (1 - extracted * 0.4)
          o.position.set(POT.x + Math.cos(a) * r, height.current + 0.0015 + Math.sin(time * 1.6 + i) * 0.002, POT.z + Math.sin(a) * r)
          o.rotation.set(Math.sin(time * 0.9 + i) * 0.14, a * 2 + i, Math.cos(time * 0.8 + i) * 0.14)
          o.scale.set(size, size, size * (1.2 + chance(i, 8)))
          c.set(INGREDIENT_LOOK[charge.ingredient].whole).multiplyScalar(1.6 - extracted * 0.7)
          return true
        }}
      />

      {/* Steam over the pot, and a little smoke that finds its way up the chimney. */}
      <SoftPuffs
        count={level === 'low' ? 12 : 26}
        colour="#aab0b4"
        place={(p, i, time) => {
          const { temp, lid } = useGame.getState().brewery.cauldron
          // Under the lid only a thread of it finds its way out.
          const amount = steaming(temp) * (lid ? 0.22 : 1)
          if (brew.level === null || amount < 0.05 || i > 4 + amount * 22) return false
          const life = (time * (0.13 + amount * 0.13) + chance(i, 7)) % 1
          const a = chance(i, 1) * 6.3 + life * 1.2
          const r = 0.06 + chance(i, 2) * 0.2 + life * 0.1
          p.at.set(POT.x + Math.cos(a) * r, brew.level + 0.05 + life * (0.55 + amount * 0.5), POT.z + Math.sin(a) * r - life * life * (0.5 - wind.push * 0.55))
          p.size = 0.2 + life * 0.55
          p.alpha = (0.03 + amount * 0.09) * Math.sin(Math.PI * Math.min(1, life * 1.1 + 0.02))
          return true
        }}
      />
      {/* A spoiled brew smokes: dark, greasy, low over the rim. */}
      <SoftPuffs
        count={level === 'low' ? 6 : 14}
        colour="#2b2a16"
        place={(p, i, time) => {
          if (brew.level === null || brew.foul < 0.15) return false
          const life = (time * 0.17 + chance(i, 9)) % 1
          const a = chance(i, 1) * 6.3 + life
          const r = 0.08 + chance(i, 2) * 0.24 + life * 0.12
          p.at.set(POT.x + Math.cos(a) * r, brew.level + 0.03 + life * 0.62, POT.z + Math.sin(a) * r - life * life * 0.35)
          p.size = 0.22 + life * 0.5
          p.alpha = 0.42 * brew.foul * Math.sin(Math.PI * Math.min(1, life * 1.1 + 0.02))
          return true
        }}
      />
      <SoftPuffs
        count={level === 'low' ? 0 : 10}
        colour="#1c1816"
        place={(p, i, time) => {
          const power = firePower()
          if (power < 0.05) return false
          const life = (time * 0.16 + i / 10) % 1
          // A gust down the chimney pushes the smoke back out under the mantel.
          const back = Math.max(0, wind.push) * life * life
          p.at.set(POT.x + (chance(i, 1) - 0.5) * 0.9, 0.7 + life * (1.0 - back * 0.25), POT.z - 0.25 - life * 0.45 + back * 1.05)
          p.size = 0.35 + life * 0.5
          p.alpha = 0.2 * Math.min(1, power) * Math.sin(Math.PI * life)
          return true
        }}
      />
      {/* Damp wood: pale, heavy smoke that rolls from between the logs. */}
      <SoftPuffs
        count={level === 'low' ? 8 : 18}
        colour="#8f8b84"
        place={(p, i, time) => {
          const { cauldron: s } = useGame.getState().brewery
          const wet = dampShare(s) * Math.min(1, s.fuel)
          if (wet < 0.05) return false
          const life = (time * 0.19 + chance(i, 9)) % 1
          const a = chance(i, 1) * 6.3
          const back = (0.18 + Math.max(0, wind.push)) * life * life
          p.at.set(POT.x + Math.cos(a) * (0.34 + life * 0.14), HEARTH_FLOOR + 0.12 + life * 1.45, POT.z + Math.sin(a) * 0.3 + 0.06 - life * life * 0.5 + back * 0.8)
          p.size = 0.16 + life * 0.62
          p.alpha = 0.30 * wet * Math.sin(Math.PI * Math.min(1, life * 1.05 + 0.02))
          return true
        }}
      />

      <mesh ref={stream} position={[POT.x + 0.12, POT.y + 0.08, POT.z + 0.02]} visible={false}>
        <cylinderGeometry args={[0.019, 0.011, 0.42, 20]} />
        <meshStandardMaterial color="#b9d3da" roughness={0.05} transparent opacity={0.5} />
      </mesh>
    </group>
  )
}
