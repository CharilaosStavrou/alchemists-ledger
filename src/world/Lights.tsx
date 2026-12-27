import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useSettings } from '../state/settings'
import { average, CANDLES_AT, FIRE_AT, flicker, glow, LAMP, roomSeen, setGlow } from './art/light'
import { STILL } from './layout'
import { DETAIL, useLevel } from './quality'
import { burner } from './stations/Alembic'
import { firePower } from './stations/Cauldron'
import { beamNow, WINDOW } from './sky/beam'

/** Even without logs the hearth keeps a bed of embers, so the room is never gloomy. */
const hearthPower = () => 0.3 + Math.min(1.35, firePower()) * 0.75

/** Single candles, each with the reach of its own pool of light. */
const CANDLES = [CANDLES_AT.bench, CANDLES_AT.desk, CANDLES_AT.bottles] as const
const OWN = CANDLES.map((at) => Object.values(CANDLES_AT).indexOf(at))

/** How far away the sun is hung, in metres, and how strongly it lights what moves, next to the floor it falls on. */
const [SUN_AWAY, SUN_POWER] = [26, Math.PI * 0.62]

/** The dusk is a wide sky, not a lamp in the window frame: it stands well outside, so the desk is not flooded. */
const SKY = new THREE.Vector3(-5.6, 2.75, 2.1)

/**
 * Lights for what moves: the alchemist, the cat, and what is carried. Everything that stands still has its light baked.
 * Each lamp is something you can see. The first two throw shadows, and only things that move are drawn into them.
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
  const sun = useRef<THREE.SpotLight>(null!)
  const around = useRef<THREE.AmbientLight>(null)

  useEffect(() => {
    scene.environment = roomSeen(gl).environment
    scene.environmentIntensity = 1
    hearth.current.target.position.set(0, 1.0, 2.4)
    west.current.target.position.set(-0.9, 0.7, 1.6)
    for (const l of [hearth, west]) l.current.target.updateMatrixWorld()
  }, [gl, scene])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const calm = useSettings.getState().reducedMotion
    setGlow(hearthPower(), t, calm)
    const set = (l: THREE.Light, colour: THREE.Color, power: number) => {
      const strong = Math.max(colour.r, colour.g, colour.b)
      l.color.copy(colour).multiplyScalar(1 / strong)
      l.intensity = strong * power
    }
    set(hearth.current, glow.glowFire.value, LAMP.fire.power * 0.8)
    set(west.current, glow.glowWindow.value, LAMP.window.power * 0.62)
    set(north.current, glow.glowWindow.value, LAMP.window.power * 0.1)
    // A lamp far outside, narrow enough to shine only through the opening of the window.
    const { beamLight, beamFrom } = beamNow
    sun.current.position.set(WINDOW.x, WINDOW.y, WINDOW.z).addScaledVector(beamFrom.value, SUN_AWAY)
    sun.current.target.position.set(WINDOW.x, WINDOW.y, WINDOW.z)
    sun.current.target.updateMatrixWorld()
    if (beamLight.value.r + beamLight.value.b > 0) set(sun.current, beamLight.value, SUN_POWER)
    else sun.current.intensity = 0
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
      <spotLight ref={sun} visible={all} angle={0.021} penumbra={0.35} decay={0} />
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
