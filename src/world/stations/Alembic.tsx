import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { brewRgb } from '../../data/look'
import { steaming, stillLook } from '../../sim/readings'
import { useGame } from '../../state/game'
import { Fire } from '../fx/Flames'
import { chance, Instances } from '../fx/Instances'
import { SoftPuffs } from '../fx/SoftPuffs'
import { glass, matte, shiny } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'

export const STILL = [4.32, 0.93, -3.72] as const
const POT_Y = 0.3
/** Where the drops leave the beak, relative to the still. */
const TIP = [-0.56, 0.4, 0.1] as const

const metalwork = () => {
  const k = new Kit(17)
  // Tripod, with a clay burner under it.
  k.ring(0.14, 0.014, [0, POT_Y - 0.03, 0], C.iron, { rot: [Math.PI / 2, 0, 0], sides: 14 })
  for (const a of [0.6, 2.7, 4.8]) k.tube([[Math.cos(a) * 0.14, POT_Y - 0.03, Math.sin(a) * 0.14], [Math.cos(a) * 0.17, 0.14, Math.sin(a) * 0.17], [Math.cos(a) * 0.21, 0, Math.sin(a) * 0.21]], 0.011, C.iron, { segments: 3, sides: 5 })
  // Copper head and the long beak.
  k.turned([[0.075, 0.6], [0.085, 0.62], [0.13, 0.69], [0.135, 0.76], [0.09, 0.85], [0.03, 0.89], [0.028, 0.92], [0, 0.93]], [0, 0, 0], C.copper, { sides: 13, vary: 0.05 })
  k.tube([[-0.1, 0.77, 0], [-0.24, 0.79, 0.02], [-0.4, 0.66, 0.06], [-0.52, 0.48, 0.09], [TIP[0], TIP[1], TIP[2]]], 0.026, C.copper, { segments: 10, sides: 7 })
  k.ring(0.08, 0.012, [0, 0.6, 0], C.brass, { rot: [Math.PI / 2, 0, 0], sides: 14 })
  return k.build()
}

const burner = () =>
  new Kit(18)
    .turned([[0.09, 0], [0.11, 0.02], [0.1, 0.07], [0.06, 0.085], [0.05, 0.075]], [0, 0, 0], C.clay, { sides: 11 })
    .cylinder(0.02, 0.02, 0.03, [0, 0.085, 0], C.linen, { sides: 6 })
    .cylinder(0.12, 0.12, 0.03, [TIP[0], 0.015, TIP[2]], C.woodLight, { sides: 12 })
    // A red thread tied round the flask at the line where a careful alchemist stops.
    .ring(0.088, 0.0045, [TIP[0], 0.137, TIP[2]], C.wax, { rot: [Math.PI / 2, 0, 0], sides: 18 })
    .build()

const turned = (profile: [number, number][], sides = 14) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides)

const potGlass = turned([[0, POT_Y - 0.02], [0.1, POT_Y], [0.17, POT_Y + 0.08], [0.175, POT_Y + 0.15], [0.12, POT_Y + 0.25], [0.07, POT_Y + 0.3], [0.07, 0.62]])
const flaskGlass = turned([[0, 0.032], [0.1, 0.032], [0.115, 0.05], [0.1, 0.11], [0.04, 0.2], [0.032, 0.22], [0.032, 0.3], [0.042, 0.31]])
const drop = new THREE.IcosahedronGeometry(1, 1)
const dropMaterial = new THREE.MeshStandardMaterial({ roughness: 0.1 })

const flame = (): number => useGame.getState().brewery.alembic.heat

export function Alembic() {
  const shapes = useMemo(() => ({ metal: metalwork(), clay: burner() }), [])
  const charge = useRef<THREE.Mesh>(null!)
  const chargeTop = useRef<THREE.Mesh>(null!)
  const fill = useRef<THREE.Mesh>(null!)
  const fallen = useRef(0)

  useFrame((_, dt) => {
    const s = useGame.getState().brewery.alembic
    const volume = s.water + (s.charge?.measures ?? 0)
    const level = (volume / 7) * (1 - s.collected * 0.92)
    charge.current.visible = chargeTop.current.visible = volume > 0
    if (volume > 0) {
      const h = 0.03 + Math.min(1, level) * 0.17
      charge.current.scale.set(1, h / 0.17, 1)
      chargeTop.current.position.y = POT_Y + h - 0.004
      const wide = 0.6 + 0.4 * Math.min(1, h / 0.1) - Math.max(0, h - 0.13) * 1.8
      chargeTop.current.scale.set(wide, 1, wide)
      const brown = s.charge?.ingredient ?? null
      const c = brown === 'vinegar' ? [138, 75, 31] : brewRgb(brown, { tint: brown ? Math.min(1, s.collected + 0.35) : 0, murk: 0.1, cloud: 0 })
      const mix = s.charge ? 1 : 0
      const water = brewRgb(null, { tint: 0, murk: 0, cloud: 0 })
      liquid.color.setRGB((c[0]! * mix + water[0] * (1 - mix)) / 255, (c[1]! * mix + water[1] * (1 - mix)) / 255, (c[2]! * mix + water[2] * (1 - mix)) / 255, THREE.SRGBColorSpace)
    }
    fill.current.visible = s.collected > 0.004
    if (s.collected > 0.004) {
      const h = 0.012 + s.collected * 0.135
      fill.current.scale.set(1, h / 0.147, 1)
      const [r, g, b] = brewRgb('vinegar', stillLook(s))
      distillate.color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
      dropMaterial.color.copy(distillate.color)
    }
    // Drops fall faster with more vapour, and join into a stream when rushed.
    fallen.current += dt * Math.min(9, 0.5 + s.vapour * 1.9)
  })

  return (
    <group position={STILL}>
      <mesh geometry={shapes.metal} material={shiny} castShadow />
      <mesh geometry={shapes.clay} material={matte} castShadow receiveShadow />
      <mesh ref={charge} geometry={potFill} material={liquid} position={[0, POT_Y, 0]} />
      <mesh ref={chargeTop} geometry={disc} material={liquid} />
      <mesh geometry={potGlass} material={glass} renderOrder={2} />
      <group position={[TIP[0], 0, TIP[2]]}>
        <mesh ref={fill} geometry={flaskFill} material={distillate} position={[0, 0.036, 0]} />
        <mesh geometry={flaskGlass} material={glass} renderOrder={2} />
      </group>
      <Fire at={[0, 0.09, 0]} radius={0.05} height={0.26} count={12} power={flame} />
      <Instances
        count={9}
        geometry={drop}
        material={dropMaterial}
        place={({ at: o }, i) => {
          const { vapour, collected } = useGame.getState().brewery.alembic
          if (vapour <= 0 || collected >= 1) return false
          const stream = vapour > 1.6
          if (i >= (stream ? 9 : 1)) return false
          const life = (fallen.current + (stream ? i / 9 : 0)) % 1
          const swell = Math.min(1, life / 0.45)
          const fall = Math.max(0, (life - 0.45) / 0.55)
          const drop = stream ? life : fall * fall
          const floor = 0.05 + collected * 0.12
          o.position.set(TIP[0], TIP[1] - 0.02 - drop * (TIP[1] - 0.02 - floor), TIP[2])
          const size = stream ? 0.011 + Math.min(0.008, (vapour - 1.6) * 0.003) : 0.013 * swell
          o.scale.set(size, size * (stream ? 2.6 : 1.25 + fall), size)
          return true
        }}
      />
      <SoftPuffs
        count={9}
        colour="#ffeeda"
        place={(p, i, time) => {
          const s = useGame.getState().brewery.alembic
          const amount = steaming(s.temp)
          if (!s.charge || amount < 0.25) return false
          const life = (time * (0.2 + amount * 0.3) + i / 9) % 1
          const a = chance(i, 1) * 6.3
          p.at.set(Math.cos(a) * 0.06 * (1 - life), POT_Y + 0.14 + life * 0.2, Math.sin(a) * 0.06 * (1 - life))
          p.size = 0.16
          p.alpha = 0.34 * amount * Math.sin(life * Math.PI)
          return true
        }}
      />
    </group>
  )
}

const liquid = new THREE.MeshStandardMaterial({ roughness: 0.25 })
const distillate = new THREE.MeshStandardMaterial({ roughness: 0.15 })
const potFill = turned([[0, -0.012], [0.095, 0.004], [0.155, 0.075], [0.165, 0.12], [0.14, 0.17]])
const flaskFill = turned([[0, 0], [0.095, 0], [0.107, 0.018], [0.094, 0.075], [0.046, 0.147], [0, 0.147]])
const disc = new THREE.CircleGeometry(0.158, 14).rotateX(-Math.PI / 2)

