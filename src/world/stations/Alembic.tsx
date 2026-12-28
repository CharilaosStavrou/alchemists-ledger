import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BALANCE } from '../../data/balance'
import { brewRgb } from '../../data/look'
import { bubbling, steaming, stillLook } from '../../sim/readings'
import { useGame } from '../../state/game'
import { useSettings } from '../../state/settings'
import { liquidMaterial, turned } from '../art/glassware'
import { flicker, roomSeen } from '../art/light'
import { Bubbles, type BrewState } from '../fx/Brew'
import { Fire } from '../fx/Flames'
import { chance, Instances } from '../fx/Instances'
import { SoftPuffs } from '../fx/SoftPuffs'
import { STILL } from '../layout'
import { dot } from '../materials'
import { useLevel } from '../quality'
import { pulse, since } from '../runtime'

/** Where the drops leave the beak, relative to the still. Follows still() in art/room.py. */
const TIP = [0.1, 0.4, -0.56] as const
/** Inside of the boiler and of the flask: height, and how wide they are there. */
const BOILER = [[0.28, 0.055], [0.3, 0.112], [0.35, 0.152], [0.402, 0.159], [0.455, 0.138], [0.505, 0.092]] as const
/** The copper head above it, from the outside. */
const HELMET = [[0.57, 0.064], [0.612, 0.078], [0.636, 0.096], [0.68, 0.126], [0.732, 0.13], [0.79, 0.104], [0.826, 0.058], [0.85, 0.026]] as const
const FLASK = [[0.038, 0.078], [0.05, 0.098], [0.068, 0.1], [0.127, 0.0735], [0.192, 0.036], [0.215, 0.027]] as const

const wideAt = (shape: readonly (readonly [number, number])[], y: number): number => {
  for (let i = 1; i < shape.length; i++) {
    const [[y0, r0], [y1, r1]] = [shape[i - 1]!, shape[i]!]
    if (y <= y1) return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0))
  }
  return shape[shape.length - 1]![1]
}

/** The body of a liquid up to a height, with a flat top that climbs a little at the glass. Built once, then its points move with the level. */
function body(shape: readonly (readonly [number, number])[]) {
  const [sides, rings] = [36, 14]
  const g = turned(Array.from({ length: rings + 4 }, (_, i) => [0.05, i * 0.01] as const), sides, rings + 3)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  p.setUsage(THREE.DynamicDrawUsage)
  let last = -1
  const fill = (level: number) => {
    if (Math.abs(level - last) < 0.0004) return
    last = level
    const low = shape[0]![0]
    for (let s = 0; s <= sides; s++)
      for (let j = 0; j <= rings + 3; j++) {
        const a = (s / sides) * Math.PI * 2
        const up = Math.min(1, j / rings)
        const y = low + (level - low) * up
        const r = j <= rings ? wideAt(shape, y) * (j === 0 ? 0 : 1) : wideAt(shape, level) * [0.94, 0.5, 0][j - rings - 1]!
        p.setXYZ(s * (rings + 4) + j, Math.sin(a) * r, j <= rings ? y + (j === rings ? 0.0022 : 0) : level, Math.cos(a) * r)
      }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
  fill(low0(shape))
  return { geometry: g, fill }
}
const low0 = (shape: readonly (readonly [number, number])[]) => shape[0]![0] + 0.02

const drop = turned([[0, 1.5], [0.18, 1.05], [0.62, 0.35], [0.95, -0.2], [0.72, -0.78], [0, -1]], 14, 12)

/**
 * The flame under the still, 0 to 1. The player reads the setting from it, so it follows the setting at once,
 * and not the heat of the glass, which comes seconds later.
 */
export const burner = { now: 0 }
const burning = (): number => burner.now
/** A weak flame is a small dim tongue on the wick, a strong one reaches the glass and is bright. */
const [LEAST, GLOW] = [[0.3, 0.06], [0.85, 1.7]] as const

/** How full the still is, 0 to 1. One bottle fills it to two thirds, and three to where the glass is widest. */
const stillFill = (volume: number): number => (volume <= 5 ? volume / 7 : 0.714 + ((volume - 5) / 10) * 0.286)

export function Alembic() {
  const level = useLevel()
  const { mirror } = roomSeen(useThree((s) => s.gl))
  const parts = useMemo(() => ({ charge: body(BOILER), fill: body(FLASK) }), [])
  const looks = useMemo(() => ({ charge: liquidMaterial(), fill: liquidMaterial(), water: liquidMaterial() }), [])
  useMemo(() => looks.water.color.set('#cfe4ea'), [looks])
  const charge = useRef<THREE.Mesh>(null!)
  const fill = useRef<THREE.Mesh>(null!)
  const [pool, under] = useMemo(() => [shine('#ff8a2e'), shine('#ff9a3c')] as const, [])
  const fallen = useRef(0)
  const boil = useMemo<BrewState>(() => ({ level: null, radius: 0.1, colour: new THREE.Color(), boil: 0, splash: 0, fire: 0, foul: 0 }), [])

  useFrame(({ clock }, dt) => {
    const s = useGame.getState().brewery.alembic
    burner.now = THREE.MathUtils.damp(burner.now, s.flame, 9, dt)
    if (burner.now < 0.004) burner.now = 0
    const flutter = useSettings.getState().reducedMotion ? 1 : flicker(clock.elapsedTime, 13)
    for (const m of [pool, under]) m.opacity = (m === pool ? 0.85 : 0.6) * burner.now ** 1.3 * flutter
    const volume = s.water + (s.charge?.measures ?? 0)
    charge.current.visible = volume > 0
    boil.level = null
    if (volume > 0) {
      const high = 0.3 + 0.03 + Math.min(1, stillFill(volume) * (1 - s.collected * 0.92)) * 0.155
      parts.charge.fill(high)
      const brown = s.charge?.ingredient ?? null
      const [r, g, b] = brown === 'vinegar' ? [138, 75, 31] : brewRgb(brown, { tint: brown ? Math.min(1, s.collected + 0.35) : 0, murk: 0.1, cloud: 0 })
      looks.charge.color.setRGB(r! / 255, g! / 255, b! / 255, THREE.SRGBColorSpace)
      Object.assign(boil, { level: high + 0.001, radius: wideAt(BOILER, high) * 0.93, boil: s.charge ? bubbling(s.temp) * 0.75 : 0 })
      boil.colour.copy(looks.charge.color)
    }
    fill.current.visible = s.collected > 0.004
    if (s.collected > 0.004) {
      // Full to the red thread at 0.137, where a careful alchemist stops.
      parts.fill.fill(0.046 + s.collected * 0.137)
      const [r, g, b] = brewRgb('vinegar', stillLook(s))
      looks.fill.color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
    }
    // Drops fall faster with more vapour, and join into a stream when rushed.
    const before = Math.floor(fallen.current)
    fallen.current += dt * Math.min(9, 0.5 + s.vapour * 1.9 * (1 + BALANCE.alembic.coldGain * (s.cold ?? 0)))
    // One drop has reached the flask. A stream makes no single sounds.
    if (Math.floor(fallen.current) > before && s.charge && s.vapour > 0 && s.vapour <= 1.6 && s.collected < 1) pulse('drip')
  })

  return (
    <group position={STILL}>
      <mesh ref={charge} geometry={parts.charge.geometry} material={looks.charge} renderOrder={1} frustumCulled={false} />
      <Bubbles at={[0, 0]} count={level === 'low' ? 14 : 34} state={() => boil} mirror={mirror} />
      <mesh ref={fill} geometry={parts.fill.geometry} material={looks.fill} position={[TIP[0], 0, TIP[2]]} renderOrder={1} frustumCulled={false} />
      <group position={[-STILL[0], -STILL[1], -STILL[2]]}>
        <Fire at={LAMP_FLAME} radius={0.046} height={0.215} sunk={0.012} least={LEAST} glow={GLOW} count={level === 'low' ? 5 : 8} power={burning} />
      </group>
      {/* Its light on the table and on the bottom of the glass. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, 0]} material={pool} renderOrder={1}>
        <planeGeometry args={[0.95, 0.95]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.3, 0]} material={under} renderOrder={3}>
        <circleGeometry args={[0.13, 32]} />
      </mesh>
      <Instances
        count={9}
        geometry={drop}
        material={looks.fill}
        place={({ at: o }, i) => {
          const { vapour, collected } = useGame.getState().brewery.alembic
          if (vapour <= 0 || collected >= 1) return false
          const stream = vapour > 1.6
          if (i >= (stream ? 9 : 1)) return false
          const life = (fallen.current + (stream ? i / 9 : 0)) % 1
          const swell = Math.min(1, life / 0.45)
          const fall = Math.max(0, (life - 0.45) / 0.55)
          const drop = stream ? life : fall * fall
          const floor = 0.05 + collected * 0.13
          o.position.set(TIP[0], TIP[1] - 0.012 - drop * (TIP[1] - 0.012 - floor), TIP[2])
          const size = stream ? 0.0075 + Math.min(0.006, (vapour - 1.6) * 0.0025) : 0.0078 * swell
          o.rotation.set(0, 0, 0)
          o.scale.set(size, size * (stream ? 3.4 : 1.1 + fall * 0.5), size)
          return true
        }}
      />
      {/* Cold water runs down the copper head, and drips from its edge. */}
      <Instances
        count={26}
        geometry={drop}
        material={looks.water}
        place={({ at: o }, i) => {
          const life = (since('cool') - chance(i, 2) * 0.75) / 0.85
          if (life <= 0 || life >= 1) return false
          const a = chance(i, 1) * 6.3
          const y = 0.84 - 0.27 * life ** 1.4
          const r = wideAt(HELMET, y) + 0.003
          o.position.set(Math.sin(a) * r, y, Math.cos(a) * r)
          o.rotation.set(0, 0, 0)
          const size = 0.0075 * Math.min(1, life * 6, (1 - life) * 6)
          o.scale.set(size, size * 2.1, size)
          return true
        }}
      />
      <group position={[-STILL[0], -STILL[1], -STILL[2]]}>
        {/* What touches the hot copper becomes steam at once. */}
        <SoftPuffs
          count={10}
          colour="#efece4"
          place={(p, i) => {
            const life = (since('cool') - 0.12 - chance(i, 3) * 0.6) / 1.5
            if (life <= 0 || life >= 1) return false
            const a = chance(i, 1) * 6.3
            const out = 0.1 + life * 0.09
            p.at.set(STILL[0] + Math.cos(a) * out, STILL[1] + 0.68 + life * 0.3, STILL[2] + Math.sin(a) * out)
            p.size = 0.16 + life * 0.2
            p.alpha = 0.5 * Math.sin(Math.sqrt(life) * Math.PI)
            return true
          }}
        />
        <SoftPuffs
          count={9}
          colour="#d9d6cd"
          place={(p, i, time) => {
            const s = useGame.getState().brewery.alembic
            const amount = steaming(s.temp)
            if (!s.charge || amount < 0.25) return false
            const life = (time * (0.2 + amount * 0.3) + i / 9) % 1
            const a = chance(i, 1) * 6.3
            p.at.set(STILL[0] + Math.cos(a) * 0.06 * (1 - life), STILL[1] + 0.44 + life * 0.13, STILL[2] + Math.sin(a) * 0.06 * (1 - life))
            p.size = 0.15
            p.alpha = 0.3 * amount * Math.sin(life * Math.PI)
            return true
          }}
        />
      </group>
    </group>
  )
}

const LAMP_FLAME: [number, number, number] = [STILL[0], STILL[1] + 0.076, STILL[2]]
/** Light that falls on something: soft, round, and only ever brighter. */
const shine = (color: string) => new THREE.MeshBasicMaterial({ color, map: dot, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
