import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BALANCE } from '../../data/balance'
import { brewRgb, INGREDIENT_LOOK } from '../../data/look'
import { bubbling, potLook, steaming } from '../../sim/readings'
import { useGame } from '../../state/game'
import { Fire } from '../fx/Flames'
import { chance, Instances } from '../fx/Instances'
import { SoftPuffs } from '../fx/SoftPuffs'
import { matte, shiny } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'
import { HEARTH_FLOOR, POT } from '../models/room'
import { since } from '../runtime'

const RIM = POT.y
const FLOOR = 0.6
const R = POT.radius

const potShape = () => {
  const k = new Kit(12)
  const iron = '#4a4744'
  k.turned([[0, FLOOR - 0.045], [0.2, FLOOR - 0.03], [0.36, FLOOR + 0.06], [R + 0.035, FLOOR + 0.2], [R - 0.005, RIM - 0.06], [R + 0.035, RIM - 0.01], [R + 0.03, RIM + 0.012], [R - 0.02, RIM + 0.004], [R - 0.045, RIM - 0.08], [R - 0.012, FLOOR + 0.2], [0.32, FLOOR + 0.08], [0, FLOOR]], [POT.x, 0, POT.z], iron, { sides: 18, vary: 0.05, wobble: 0.002 })
  for (const s of [-1, 1]) k.ring(0.055, 0.013, [POT.x + s * (R + 0.05), RIM - 0.07, POT.z], C.ironLight, { rot: [0, Math.PI / 2, 0], sides: 10 })
  return k.build()
}

const logShape = () => new Kit(5).cylinder(0.05, 0.056, 0.52, [0, 0, 0], '#5f3d22', { rot: [0, 0, Math.PI / 2], sides: 7, wobble: 0.006, vary: 0.16 }).build()

const bellowsShape = () => {
  const k = new Kit(8)
  const outline = new THREE.Shape()
  outline.moveTo(0, -0.17)
  outline.quadraticCurveTo(0.17, -0.12, 0.15, 0.05)
  outline.quadraticCurveTo(0.13, 0.2, 0.025, 0.3)
  outline.lineTo(-0.025, 0.3)
  outline.quadraticCurveTo(-0.13, 0.2, -0.15, 0.05)
  outline.quadraticCurveTo(-0.17, -0.12, 0, -0.17)
  k.add(new THREE.ExtrudeGeometry(outline, { depth: 0.022, bevelEnabled: false, curveSegments: 5 }), C.woodLight, [0, 0, 0])
  k.box([0.045, 0.16, 0.022], [0, -0.23, 0.011], C.woodLight)
  return k.build()
}

const GRID = 6
const SPOKES = 22

/** A round, low-poly water surface that can ripple. */
function liquidSurface(): THREE.BufferGeometry {
  const pts: [number, number][] = []
  const at = (ring: number, spoke: number): [number, number] => {
    const r = (ring / GRID) * (R - 0.03)
    const a = (spoke / SPOKES) * Math.PI * 2 + (ring % 2) * (Math.PI / SPOKES)
    return [Math.cos(a) * r, Math.sin(a) * r]
  }
  for (let ring = 0; ring < GRID; ring++)
    for (let s = 0; s < SPOKES; s++) {
      const a = at(ring, s)
      const b = at(ring, s + 1)
      const c = at(ring + 1, s)
      const d = at(ring + 1, s + 1)
      if (ring % 2 === 0) pts.push(a, d, c, a, b, d)
      else pts.push(a, b, c, b, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, 0, z]), 3))
  g.computeVertexNormals()
  return g
}

const bubbleShape = new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2)
const bubbleMaterial = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.8 })
const chip = new THREE.BoxGeometry(1, 0.35, 1.9)
const chipMaterial = new THREE.MeshLambertMaterial()
const ember = new THREE.OctahedronGeometry(1, 0)
const emberMaterial = new THREE.MeshBasicMaterial({ toneMapped: false })

/** Height of the liquid, or null when the pot is empty. */
const liquidLevel = (): number | null => {
  const { water, charge } = useGame.getState().brewery.cauldron
  if (water === 0 && !charge) return null
  return FLOOR + 0.06 + (water / BALANCE.limits.water) * 0.25 + (charge ? 0.012 : 0)
}

export const firePower = (): number => useGame.getState().brewery.cauldron.fire

export function Cauldron() {
  const shapes = useMemo(() => ({ pot: potShape(), log: logShape(), bellows: bellowsShape(), liquid: liquidSurface() }), [])
  const surface = useRef<THREE.Mesh>(null!)
  const level = useRef(FLOOR)
  const logs = useRef<(THREE.Mesh | null)[]>([])
  const topBoard = useRef<THREE.Group>(null!)
  const leather = useRef<THREE.Mesh>(null!)
  const stream = useRef<THREE.Mesh>(null!)
  const colour = useMemo(() => new THREE.Color(), [])

  useFrame(({ clock }, dt) => {
    const { cauldron: s } = useGame.getState().brewery
    const t = clock.elapsedTime
    const target = liquidLevel()
    surface.current.visible = target !== null
    if (target !== null) {
      level.current = Math.abs(level.current - target) > 0.4 ? target : THREE.MathUtils.damp(level.current, target, 5, dt)
      surface.current.position.y = level.current
      // The pot narrows toward its floor.
      const wide = 0.83 + 0.17 * THREE.MathUtils.clamp((level.current - FLOOR - 0.05) / 0.12, 0, 1)
      surface.current.scale.set(wide, 1, wide)
      const boil = bubbling(s.temp)
      const splash = Math.max(0, 1 - since('splash')) + Math.max(0, 1 - since('tip')) * 0.6
      const p = shapes.liquid.getAttribute('position') as THREE.BufferAttribute
      const height = 0.0012 + boil * 0.0052 + splash * 0.01
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i)
        const z = p.getZ(i)
        p.setY(i, height * (Math.sin(x * 19 + t * (2 + boil * 7)) + Math.cos(z * 23 - t * (1.7 + boil * 6)) + Math.sin((x + z) * 31 + t * 5 * (0.4 + boil))))
      }
      p.needsUpdate = true
      shapes.liquid.computeVertexNormals()
      const [r, g, b] = brewRgb(s.charge?.ingredient ?? null, potLook(s))
      colour.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
      ;(surface.current.material as THREE.MeshStandardMaterial).color.copy(colour)
      bubbleMaterial.color.copy(colour).lerp(white, 0.16)
    } else level.current = FLOOR

    const shown = Math.ceil(s.fuel - 0.15)
    logs.current.forEach((m, i) => {
      if (!m) return
      m.visible = i < shown
      const left = i === shown - 1 ? Math.max(0.45, s.fuel - (shown - 1)) : 1
      m.scale.set(1, left, left)
      m.position.y = HEARTH_FLOOR + 0.09 + LOGS[i]![1] + (i === shown - 1 ? Math.max(0, 0.25 - since('log')) * 2.4 : 0)
    })

    const pump = Math.max(0, 1 - since('pump') / 0.45)
    const open = 0.34 * (1 - Math.sin(pump * Math.PI))
    topBoard.current.rotation.x = open
    leather.current.scale.z = 0.12 + open * 2.6

    const pouring = since('splash')
    stream.current.visible = pouring < 0.55 && useGame.getState().station === 'cauldron'
    stream.current.scale.y = Math.min(1, pouring * 5)
  })

  return (
    <group>
      <mesh geometry={shapes.pot} material={shiny} castShadow receiveShadow />
      <mesh ref={surface} geometry={shapes.liquid} position={[POT.x, FLOOR, POT.z]}>
        <meshStandardMaterial roughness={0.22} metalness={0.05} />
      </mesh>
      {LOGS.map(([a, , lift], i) => (
        <mesh
          key={i}
          ref={(m) => void (logs.current[i] = m)}
          geometry={shapes.log}
          material={matte}
          position={[POT.x + Math.cos(a) * 0.07, HEARTH_FLOOR + 0.09, POT.z + Math.sin(a) * 0.07]}
          rotation={[0, a, lift]}
          visible={false}
        />
      ))}
      <Fire at={[POT.x, HEARTH_FLOOR + 0.06, POT.z]} radius={0.4} height={0.62} count={44} power={firePower} />

      <Instances
        count={26}
        geometry={ember}
        material={emberMaterial}
        coloured
        place={({ at: o, colour: c }, i, time) => {
          const p = firePower()
          const rush = Math.max(0, 1 - since('pump'))
          const rising = i < 12
          if (rising) {
            if (p < 0.12 || i > 4 + rush * 9) return false
            const life = (time * (0.55 + rush * 0.4) + chance(i, 1)) % 1
            const a = chance(i, 2) * 6.3 + time * 0.6
            const r = 0.36 + life * 0.14
            o.position.set(POT.x + Math.cos(a) * r, 0.3 + life * 1.05, POT.z + Math.sin(a) * r * 0.7 - life * 0.25)
            o.scale.setScalar(0.007 * (1 - life))
            c.set('#ffb04a')
            return true
          }
          // Glowing coals on the ash bed.
          const heat = Math.min(1, p * 1.4) * (0.7 + 0.3 * Math.sin(time * 2 + i * 3))
          const a = chance(i, 3) * 6.3
          const r = Math.sqrt(chance(i, 4)) * 0.36
          o.position.set(POT.x + Math.cos(a) * r, HEARTH_FLOOR + 0.055, POT.z + Math.sin(a) * r)
          o.scale.setScalar(0.022 + chance(i, 5) * 0.018)
          c.lerpColors(cold, coal, heat)
          return true
        }}
      />

      <Instances
        count={34}
        geometry={bubbleShape}
        material={bubbleMaterial}
        place={({ at: o }, i, time) => {
          const top = liquidLevel()
          const boil = bubbling(useGame.getState().brewery.cauldron.temp)
          if (top === null || i > boil * 36 - 1) return false
          const pace = 0.7 + chance(i, 1) * 0.6 + boil * 0.9
          const turn = Math.floor(time * pace + chance(i, 2))
          const life = (time * pace + chance(i, 2)) % 1
          const a = chance(i + turn * 57, 3) * Math.PI * 2
          const r = Math.sqrt(chance(i + turn * 57, 4)) * (R - 0.09)
          const size = (0.01 + chance(i, 5) * 0.018 + boil * 0.018) * (life < 0.85 ? Math.sqrt(life / 0.85) : 1 + (life - 0.85) * 1.5)
          o.position.set(POT.x + Math.cos(a) * r, level.current + 0.002, POT.z + Math.sin(a) * r)
          o.scale.set(size, size * 0.85, size)
          return life < 0.95
        }}
      />

      <Instances
        count={14}
        geometry={chip}
        material={chipMaterial}
        coloured
        place={({ at: o, colour: c }, i, time) => {
          const { charge, extracted } = useGame.getState().brewery.cauldron
          if (!charge || BALANCE.ingredients[charge.ingredient].liquid || i >= 4 + charge.measures * 2) return false
          const boil = bubbling(useGame.getState().brewery.cauldron.temp)
          const a = chance(i, 1) * 6.3 + time * (0.05 + boil * 0.35) * (i % 2 ? 1 : -1)
          const r = (0.1 + chance(i, 2) * 0.2) * (0.94 + 0.06 * Math.sin(time + i))
          const size = THREE.MathUtils.lerp(0.024, 0.007, charge.fineness) * (1 - extracted * 0.45)
          o.position.set(POT.x + Math.cos(a) * r, level.current + 0.004 + Math.sin(time * 2 + i) * 0.003, POT.z + Math.sin(a) * r)
          o.rotation.set(0, a * 2, 0)
          o.scale.setScalar(size)
          c.set(INGREDIENT_LOOK[charge.ingredient].whole).lerp(cold, extracted * 0.3)
          return true
        }}
      />

      <SoftPuffs
        count={22}
        colour="#ffeeda"
        place={(p, i, time) => {
          const top = liquidLevel()
          const amount = steaming(useGame.getState().brewery.cauldron.temp)
          if (top === null || amount < 0.05 || i > 4 + amount * 18) return false
          const life = (time * (0.15 + amount * 0.13) + chance(i, 7)) % 1
          const a = chance(i, 1) * 6.3 + life * 1.4
          const r = 0.1 + chance(i, 2) * 0.16 + life * 0.12
          p.at.set(POT.x + Math.cos(a) * r, level.current + 0.06 + life * (0.55 + amount * 0.45), POT.z + Math.sin(a) * r - life * life * 0.4)
          p.size = 0.22 + life * 0.55
          p.alpha = (0.1 + amount * 0.24) * Math.sin(Math.PI * Math.min(1, life * 1.1 + 0.02))
          return true
        }}
      />

      <mesh ref={stream} position={[POT.x + 0.12, RIM + 0.08, POT.z + 0.02]} visible={false}>
        <cylinderGeometry args={[0.02, 0.013, 0.42, 6]} />
        <meshStandardMaterial color="#a9cdd2" roughness={0.15} transparent opacity={0.8} />
      </mesh>

      {/* Bellows, resting on the slab with the nozzle toward the fire. */}
      <group position={[0.98, HEARTH_FLOOR + 0.04, -2.72]} rotation={[-Math.PI / 2, 0, 1.18]}>
        <mesh geometry={shapes.bellows} material={matte} castShadow />
        <mesh position={[0, 0.34, 0.03]} material={shiny} geometry={nozzle} />
        <mesh ref={leather} geometry={fold} position={[0, 0.02, 0.03]}>
          <meshLambertMaterial color={C.woodRed} flatShading />
        </mesh>
        <group ref={topBoard} position={[0, 0.27, 0.04]}>
          <mesh geometry={shapes.bellows} material={matte} position={[0, -0.27, 0]} castShadow />
        </group>
      </group>
    </group>
  )
}

const white = new THREE.Color('#fff6e0')
const cold = new THREE.Color('#3b322c')
const coal = new THREE.Color('#ff6a1f')
const nozzle = new Kit(1).cylinder(0.014, 0.026, 0.16, [0, 0, 0], C.brass, { sides: 7 }).build()
const fold = (() => {
  const g = new THREE.CylinderGeometry(0.135, 0.125, 0.08, 10, 1)
  g.rotateX(Math.PI / 2)
  g.translate(0, 0, 0.02)
  return g
})()

/** Turn on the floor, extra height, tilt. */
const LOGS: [number, number, number][] = [
  [0.35, 0, 0.04],
  [1.75, 0.035, -0.05],
  [2.75, 0.075, 0.07],
  [0.95, 0.115, -0.05],
  [2.2, 0.15, 0.04],
]
