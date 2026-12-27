import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { brewRgb } from '../../data/look'
import type { Brew } from '../../sim/types'
import { useGame } from '../../state/game'
import { liquidMaterial, movingGlass, turned } from '../art/glassware'
import { movingMaterial } from '../art/surfaces'
import { FUNNEL } from '../layout'
import { useLevel } from '../quality'
import { pouring, since } from '../runtime'

/** The colour of a brew that is no longer in a vessel. */
export function brewColour(brew: Brew, into: THREE.Color): THREE.Color {
  const look =
    brew.vessel === 'cauldron'
      ? { tint: Math.min(1, brew.extracted / 0.8), murk: Math.min(1, (1 - (1 - brew.scorched) * (1 - brew.bitter)) * 1.6), cloud: Math.min(1, brew.cloud * 1.8) }
      : { tint: 1, murk: Math.min(1, Math.max(0, brew.carried - 0.02) * 2.2), cloud: 0 }
  const [r, g, b] = brewRgb(brew.ingredient, look)
  return into.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
}

/** The bottle a potion leaves in: thick old glass with a rolled lip. */
const flask = turned([[0, 0.006], [0.045, 0], [0.074, 0.008], [0.096, 0.04], [0.099, 0.08], [0.079, 0.134], [0.042, 0.172], [0.0275, 0.196], [0.026, 0.246], [0.0345, 0.254], [0.034, 0.266], [0.0235, 0.268]], 44, 44)
const inside = turned([[0, 0], [0.042, 0], [0.069, 0.005], [0.0905, 0.034], [0.093, 0.074], [0.073, 0.127], [0.04, 0.163], [0.0385, 0.1655], [0, 0.166]], 40, 34)
const cork = turned([[0, -0.026], [0.0215, -0.026], [0.0235, -0.022], [0.0265, 0.018], [0.025, 0.023], [0, 0.024]], 20, 14)

export function Bottling() {
  const level = useLevel()
  const bottle = useRef<THREE.Group>(null!)
  const fill = useRef<THREE.Mesh>(null!)
  const stopper = useRef<THREE.Mesh>(null!)
  const stream = useRef<THREE.Mesh>(null!)
  const liquid = useMemo(liquidMaterial, [])
  const wood = useMemo(() => movingMaterial('table', level, { color: '#ffe2b4' }), [level])

  useFrame(({ clock }) => {
    const { hand, station, result } = useGame.getState()
    const brew = hand?.kind === 'brew' ? hand.brew : result && hand?.kind === 'bottle' ? hand.brew : null
    const share = hand?.kind === 'bottle' ? 1 : pouring.share
    // The bottle leaves the table once it is in the player's hand.
    bottle.current.visible = !(hand?.kind === 'bottle' && !result)
    fill.current.visible = share > 0.01 && brew !== null
    fill.current.scale.set(1, Math.max(0.02, share), 1)
    if (brew) brewColour(brew, liquid.color)
    stream.current.visible = station === 'bottling' && pouring.active && share < 1
    // The stream reaches down to what is already in the bottle, and is never quite still.
    const floor = 0.01 + share * 0.166
    stream.current.scale.set(1 + Math.sin(clock.elapsedTime * 31) * 0.12, 0.278 - floor, 1 + Math.cos(clock.elapsedTime * 27) * 0.12)
    stream.current.position.y = floor
    stopper.current.visible = hand?.kind === 'bottle'
    stopper.current.position.y = 0.27 + Math.max(0, 0.3 - since('cork')) * 0.5
  })

  return (
    <group position={FUNNEL}>
      <group ref={bottle}>
        <mesh ref={fill} geometry={inside} material={liquid} position={[0, 0.008, 0]} renderOrder={1} />
        <mesh ref={stopper} geometry={cork} material={wood} />
        <mesh geometry={flask} material={movingGlass(level)} renderOrder={2} />
      </group>
      <mesh ref={stream} geometry={trickle} material={liquid} visible={false} renderOrder={1} />
    </group>
  )
}
/** One metre high, so that its scale is its length. Thinner toward the foot, as falling liquid is. */
const trickle = turned([[0, 0], [0.0036, 0], [0.0042, 0.3], [0.0062, 0.85], [0.0082, 1], [0, 1]], 14, 16)

/** The corked bottle, for the player's hand and the strongbox. */
export function CarriedBottle({ material }: { material: THREE.Material }) {
  const level = useLevel()
  const wood = useMemo(() => movingMaterial('table', level, { color: '#ffe2b4' }), [level])
  return (
    <>
      <mesh geometry={inside} material={material} position={[0, 0.008, 0]} renderOrder={1} />
      <mesh geometry={cork} material={wood} position={[0, 0.27, 0]} />
      <mesh geometry={flask} material={movingGlass(level)} renderOrder={2} />
    </>
  )
}
