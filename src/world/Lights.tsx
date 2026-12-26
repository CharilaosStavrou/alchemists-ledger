import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../state/game'
import { useSettings } from '../state/settings'
import { EXPOSURE, FIRE_AT, flicker, glow, LAMP, roomSeen, setGlow, WINDOW_AT } from './art/light'
import { DETAIL, useLevel } from './quality'
import { STILL } from './stations/Alembic'
import { firePower } from './stations/Cauldron'

/** Even without logs the hearth keeps a bed of embers, so the room is never gloomy. */
const hearthPower = () => 0.3 + Math.min(1.35, firePower()) * 0.75

/**
 * Lights for what moves: the alchemist, and what is carried. Everything that stands still has its light baked.
 * The first two lights throw shadows, and only things that move are drawn into them.
 */
export function Lights() {
  const { gl, scene } = useThree()
  const level = useLevel()
  const { shadows } = DETAIL[level]
  const all = level !== 'low'
  const hearth = useRef<THREE.SpotLight>(null!)
  const window_ = useRef<THREE.SpotLight>(null!)
  const table = useRef<THREE.PointLight>(null!)
  const lamp = useRef<THREE.PointLight>(null!)
  const desk = useRef<THREE.PointLight>(null!)
  const still = useRef<THREE.PointLight>(null!)

  useEffect(() => {
    scene.environment = roomSeen(gl).environment
    scene.environmentIntensity = 0.8
    gl.toneMappingExposure = EXPOSURE
    hearth.current.target.position.set(0, 1.0, 1.2)
    window_.current.target.position.set(1.0, 0.6, -0.6)
    for (const l of [hearth, window_]) l.current.target.updateMatrixWorld()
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
    set(window_.current, LAMP.window.colour, LAMP.window.power * 0.28)
    set(table.current, glow.glowCandles.value, LAMP.candle.power * 1.4)
    set(lamp.current, glow.glowCandles.value, LAMP.candle.power * 11)
    set(desk.current, LAMP.candle.colour, 0.42 * flicker(t, 5))
    set(still.current, glow.glowCandles.value, 0.6 * useGame.getState().brewery.alembic.heat * flicker(t, 13))
  })

  return (
    <>
      <spotLight ref={hearth} position={FIRE_AT} angle={1.35} penumbra={0.5} decay={1.7} distance={9} castShadow={shadows > 0} shadow-mapSize={[1024, 1024]} shadow-camera-near={0.12} shadow-camera-far={7} shadow-bias={-0.002} shadow-normalBias={0.02} />
      <spotLight ref={window_} visible={all} position={WINDOW_AT} angle={0.95} penumbra={0.6} decay={1.8} distance={9} castShadow={shadows > 1024} shadow-mapSize={[512, 512]} shadow-camera-near={0.3} shadow-camera-far={7} shadow-bias={-0.002} shadow-normalBias={0.02} />
      <pointLight ref={table} visible={all} position={[-1.76, 1.12, -3.8]} decay={2} distance={3.4} />
      <pointLight ref={lamp} position={[0, 2.75, 0.8]} decay={1.6} distance={9} />
      <pointLight ref={desk} position={[-4.98, 1.32, 1.95]} decay={1.8} distance={4} />
      <pointLight ref={still} position={[STILL[0] - 0.05, STILL[1] + 0.3, STILL[2] + 0.35]} decay={1.8} distance={3} />
      <hemisphereLight args={['#8c9cc0', '#4a3424', 0.2]} />
    </>
  )
}
