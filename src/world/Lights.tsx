import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../state/game'
import { useSettings } from '../state/settings'
import { average, CANDLES_AT, FIRE_AT, flicker, glow, LAMP, roomSeen, setGlow } from './art/light'
import { STILL } from './layout'
import { DETAIL, useLevel } from './quality'
import { burner } from './stations/Alembic'
import { own } from './character/wardrobe'
import { player } from './runtime'
import { openAir } from './square/outdoor'
import { LANTERNS, skyAbove, SMITHY } from './square/plan'
import { firePower } from './stations/Cauldron'

/** Even without logs the hearth keeps a bed of embers, so the room is never gloomy. */
const hearthPower = () => 0.3 + Math.min(1.35, firePower()) * 0.75

/** Single candles, each with the reach of its own pool of light. */
const CANDLES = [CANDLES_AT.bench, CANDLES_AT.desk, CANDLES_AT.bottles] as const
const STILL_AT = new THREE.Vector3(STILL[0] - 0.05, STILL[1] + 0.2, STILL[2])
const OWN = CANDLES.map((at) => Object.values(CANDLES_AT).indexOf(at))

/** Outside the same lamps stand elsewhere: one in the forge, the others where lanterns hang. */
const { coals } = SMITHY
const OUT = LANTERNS.map((at) => new THREE.Vector3(...at))
const IN = { hearth: FIRE_AT.clone(), aim: new THREE.Vector3(0, 1.0, 2.4) }
const FORGE = { at: new THREE.Vector3(coals.x + 0.12, coals.y + 0.28, coals.z), aim: new THREE.Vector3(-4.5, 1.15, 12.0), seen: 9.5 }

/** The dusk is a wide sky, not a lamp in the window frame: it stands well outside, so the desk is not flooded. */
const SKY = new THREE.Vector3(-5.6, 2.75, 2.1)

/**
 * Lights for what moves: the alchemist, the cat, and what is carried. Everything that stands still has its light baked.
 * Each lamp is something you can see. The first two throw shadows, and only things that move are drawn into them.
 * Sun and moon are not here: their beam has a map of its own, see sky/beam.ts and sunlit() in art/surfaces.ts.
 */
export function Lights() {
  const { gl, scene } = useThree()
  const level = useLevel()
  const { shadows } = DETAIL[level]
  const all = level !== 'low'
  const hearth = useRef<THREE.SpotLight>(null!)
  const west = useRef<THREE.SpotLight>(null!)
  const north = useRef<THREE.PointLight>(null!)
  const lamp = useRef<THREE.PointLight>(null!)
  const single = useRef<(THREE.PointLight | null)[]>([])
  const still = useRef<THREE.PointLight>(null!)
  const around = useRef<THREE.AmbientLight>(null)
  const where = useRef(false)

  useEffect(() => {
    scene.environment = roomSeen(gl).environment
    scene.environmentIntensity = 1
    hearth.current.target.position.set(0, 1.0, 2.4)
    west.current.target.position.set(-0.9, 0.7, 1.6)
    for (const l of [hearth, west]) l.current.target.updateMatrixWorld()
  }, [gl, scene])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const calm = useSettings.getState().reducedMotion
    const outside = useGame.getState().place === 'square'
    if (outside !== where.current) {
      where.current = outside
      const { at, aim } = outside ? FORGE : { at: IN.hearth, aim: IN.aim }
      hearth.current.position.copy(at)
      hearth.current.target.position.copy(aim)
      hearth.current.target.updateMatrixWorld()
      hearth.current.shadow.autoUpdate = true
      hearth.current.shadow.intensity = 1
      lamp.current.position.copy(outside ? OUT[0]! : CANDLES_AT.lamp)
      // Outside there is no big window. Its lamp is dark, and needs no picture of the shadows either.
      west.current.shadow.autoUpdate = !outside
      single.current.forEach((l, i) => l?.position.copy(outside ? OUT[i + 1]! : CANDLES[i]!))
      still.current.position.copy(outside ? OUT[4]! : STILL_AT)
      still.current.color.set(outside ? '#ff9a48' : '#ffa04d')
    }
    setGlow(hearthPower(), t, calm)
    const set = (l: THREE.Light, colour: THREE.Color, power: number) => {
      const strong = Math.max(colour.r, colour.g, colour.b)
      // A lamp that is out must not be divided by its own strength.
      l.color.copy(colour).multiplyScalar(1 / Math.max(strong, 1e-4))
      l.intensity = strong * power
    }
    if (outside) {
      // Only whoever stands close to the forge can see a shadow in its light. From elsewhere nobody has to be drawn for it.
      const close = Math.hypot(camera.position.x - FORGE.at.x, camera.position.z - FORGE.at.z) < FORGE.seen && openAir.coals.value > 0.03
      hearth.current.shadow.autoUpdate = close
      hearth.current.shadow.intensity = close ? 1 : 0
      const [forge, lamps] = [openAir.forgeLight.value, openAir.lampLight.value]
      set(hearth.current, forge, 4.4)
      set(lamp.current, lamps, 2.6)
      single.current.forEach((l) => l && set(l, lamps, 2.6))
      still.current.intensity = Math.max(lamps.r, 0) * 2.2
      west.current.intensity = north.current.intensity = 0
      // Under a roof he sees less of the sky, and it sees less of him.
      const open = skyAbove(player.x, player.z)
      scene.environmentIntensity = 1
      own.value += (open - own.value) * 0.08
      if (around.current) {
        const sky = openAir.skySide.value
        around.current.color.copy(sky).add(openAir.skyTop.value)
        const strong = Math.max(around.current.color.r, around.current.color.g, around.current.color.b, 0.001)
        around.current.color.multiplyScalar(1 / strong)
        around.current.intensity = (strong * 0.24 + Math.max(openAir.sunLight.value.r, 0) * 0.13) * Math.PI * open
      }
      return
    }
    scene.environmentIntensity = own.value = 1
    set(hearth.current, glow.glowFire.value, LAMP.fire.power * 0.8)
    set(west.current, glow.glowWindow.value, LAMP.window.power * 0.62)
    set(north.current, glow.glowWindow.value, LAMP.window.power * 0.1)
    if (around.current) average(around.current)
    const burns = glow.candleBreath.value
    set(lamp.current, glow.glowCandles.value, LAMP.lamp.power * 0.72 * burns[0]!)
    single.current.forEach((l, i) => l && set(l, glow.glowCandles.value, LAMP.candle.power * 1.5 * burns[OWN[i]!]!))
    still.current.intensity = 0.55 * burner.now * (calm ? 1 : flicker(t, 13))
  })

  return (
    <>
      <spotLight ref={hearth} position={FIRE_AT} angle={1.35} penumbra={0.5} decay={1.7} distance={9} castShadow={shadows > 0} shadow-mapSize={[1024, 1024]} shadow-camera-near={0.12} shadow-camera-far={7} shadow-bias={-0.002} shadow-normalBias={0.02} />
      <spotLight ref={west} visible={all} position={SKY} angle={0.62} penumbra={0.7} decay={1.8} distance={12} castShadow={shadows > 1024} shadow-mapSize={[512, 512]} shadow-camera-near={1.6} shadow-camera-far={9} shadow-bias={-0.002} shadow-normalBias={0.02} />
      <pointLight ref={north} visible={all} position={[2.1, 1.8, -2.7]} decay={1.9} distance={5} />
      <pointLight ref={lamp} position={CANDLES_AT.lamp} decay={1.8} distance={9} />
      {CANDLES.map((at, i) => (
        <pointLight key={i} ref={(l) => void (single.current[i] = l)} visible={all} position={at} decay={2} distance={3.4} />
      ))}
      <pointLight ref={still} position={[STILL[0] - 0.05, STILL[1] + 0.2, STILL[2]]} color="#ffa04d" decay={1.8} distance={2.6} />
      {/* Light that has been from wall to wall. High and Medium see it in the reflections of the room, Low has only its average. */}
      {!all && <ambientLight ref={around} />}
    </>
  )
}
