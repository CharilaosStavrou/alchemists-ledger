import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../state/game'
import { Glows } from './fx/Flames'
import { warmReflections } from './materials'
import { CANDLES, POT } from './models/room'
import { DETAIL, useLevel } from './quality'
import { STILL } from './stations/Alembic'
import { firePower } from './stations/Cauldron'

const flicker = (t: number, seed: number) => 1 + Math.sin(t * 8.3 + seed) * 0.035 + Math.sin(t * 19.7 + seed * 3) * 0.025 + Math.sin(t * 3.1 + seed) * 0.03

/** Even without logs the hearth keeps a bed of embers, so the room is never gloomy. */
const hearthPower = () => 0.34 + Math.min(1.35, firePower()) * 0.66

export function Lights() {
  const { gl, scene } = useThree()
  const { shadows } = DETAIL[useLevel()]
  const hearth = useRef<THREE.PointLight>(null!)
  const desk = useRef<THREE.PointLight>(null!)
  const lamp = useRef<THREE.SpotLight>(null!)
  const still = useRef<THREE.PointLight>(null!)
  const sun = useRef<THREE.DirectionalLight>(null!)

  useEffect(() => {
    scene.environment = warmReflections(gl)
    scene.environmentIntensity = 0.55
    lamp.current.target.position.set(0, 0, 0.6)
    lamp.current.target.updateMatrixWorld()
    sun.current.target.position.set(-3.1, 0, 1.75)
    sun.current.target.updateMatrixWorld()
  }, [gl, scene])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    hearth.current.intensity = 11.5 * hearthPower() * flicker(t, 0)
    desk.current.intensity = 2.6 * flicker(t, 5)
    lamp.current.intensity = 44 * flicker(t * 0.7, 9)
    still.current.intensity = 2.2 * useGame.getState().brewery.alembic.heat * flicker(t, 13)
  })

  const glows = useMemo(
    () => [
      ...CANDLES.map((at) => ({ at: [at[0], at[1] + 0.035, at[2]] as const, size: 0.42, colour: '#7a4a18' })),
      { at: [POT.x, 0.42, POT.z + 0.1] as const, size: 2.6, colour: '#8a380e', power: hearthPower },
      { at: [STILL[0], STILL[1] + 0.17, STILL[2]] as const, size: 0.7, colour: '#6b320c', power: () => useGame.getState().brewery.alembic.heat },
    ],
    [],
  )

  return (
    <>
      <hemisphereLight args={['#fff0d8', '#66503f', 1.0]} />
      <directionalLight
        ref={sun}
        color="#ffd49c"
        intensity={3.4}
        position={[-9.5, 5.1, 3.6]}
        castShadow={shadows > 0}
        shadow-mapSize={[shadows || 512, shadows || 512]}
        shadow-camera-left={-2.4}
        shadow-camera-right={2.4}
        shadow-camera-top={2.4}
        shadow-camera-bottom={-2.4}
        shadow-camera-near={2}
        shadow-camera-far={14}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
        visible={shadows > 0}
      />
      <spotLight
        ref={lamp}
        color="#ffd3a0"
        position={[0, 2.96, 0.8]}
        angle={1.32}
        penumbra={0.75}
        decay={1.6}
        distance={11}
        castShadow={shadows > 0}
        shadow-mapSize={[shadows || 512, shadows || 512]}
        shadow-camera-near={0.5}
        shadow-camera-far={9}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <pointLight ref={hearth} color="#ff9a52" position={[POT.x, 1.02, POT.z + 0.98]} decay={1.15} distance={8.5} />
      <pointLight ref={desk} color="#ffcb8c" position={[-4.98, 1.32, 1.95]} decay={1.8} distance={4} />
      <pointLight ref={still} color="#ff9440" position={[STILL[0] - 0.05, STILL[1] + 0.3, STILL[2] + 0.35]} decay={1.8} distance={3} />
      <Glows spots={glows} />
    </>
  )
}
