import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BALANCE } from '../../data/balance'
import { brewRgb } from '../../data/look'
import type { Brew } from '../../sim/types'
import { bottlesNow, glassNow, useGame } from '../../state/game'
import { liquidMaterial, movingGlass, turned } from '../art/glassware'
import { movingMaterial } from '../art/surfaces'
import { FUNNEL } from '../layout'
import { useLevel } from '../quality'
import { pouring, since } from '../runtime'

/** The colour of a brew that is no longer in a vessel. */
export function brewColour(brew: Brew, into: THREE.Color): THREE.Color {
  const look =
    brew.vessel === 'cauldron'
      ? { tint: Math.min(1, brew.extracted / BALANCE.scoring.potStrength[1]), murk: Math.min(1, (1 - (1 - brew.scorched) * (1 - brew.bitter)) * 1.6), cloud: Math.min(1, brew.cloud * 1.8) }
      : { tint: 1, murk: Math.min(1, Math.max(0, brew.carried - 0.02) * 2.2), cloud: 0 }
  const [r, g, b] = brewRgb(brew.ingredient, look)
  return into.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
}

/** The bottle a potion leaves in: thick old glass with a rolled lip. */
const flask = turned([[0, 0.006], [0.045, 0], [0.074, 0.008], [0.096, 0.04], [0.099, 0.08], [0.079, 0.134], [0.042, 0.172], [0.0275, 0.196], [0.026, 0.246], [0.0345, 0.254], [0.034, 0.266], [0.0235, 0.268]], 44, 44)
const inside = turned([[0, 0], [0.042, 0], [0.069, 0.005], [0.0905, 0.034], [0.093, 0.074], [0.073, 0.127], [0.04, 0.163], [0.0385, 0.1655], [0, 0.166]], 40, 34)
const cork = turned([[0, -0.026], [0.0215, -0.026], [0.0235, -0.022], [0.0265, 0.018], [0.025, 0.023], [0, 0.024]], 20, 14)

/** How far apart they stand in their row, and the share of each turn in which the next one is pushed under the funnel. */
const APART = 0.215
const PUSH = 0.22

export function Bottling() {
  const level = useLevel()
  const row = useRef<THREE.Group>(null!)
  const stream = useRef<THREE.Mesh>(null!)
  const liquid = useMemo(liquidMaterial, [])
  const wood = useMemo(() => movingMaterial('table', level, { color: '#ffe2b4' }), [level])
  // The bottle that he has picked stands there before anything is in it.
  const sort = useGame((s) => (s.hand?.kind === 'bottle' ? s.hand.glass : glassNow(s, bottlesNow(s)))) ?? 'old'

  useFrame(({ clock }) => {
    const s = useGame.getState()
    const { hand, station, result } = s
    const brew = hand?.kind === 'brew' ? hand.brew : result && hand?.kind === 'bottle' ? hand.brew : null
    const corked = hand?.kind === 'bottle'
    const count = bottlesNow(s)
    // The bottles leave the table once they are in the player's hand.
    row.current.visible = !(corked && !result)
    if (brew) brewColour(brew, liquid.color)
    // Which one is under the funnel, and how full it is. Before it can be filled, the last one has to be out of the way.
    const filled = (corked ? 1 : pouring.share) * count
    const turn = Math.min(count - 1, Math.floor(filled))
    const share = filled - turn
    const push = turn === 0 ? 0 : PUSH
    const under = turn - 1 + THREE.MathUtils.smoothstep(share, 0, push || 1e-6)
    const full = Math.max(0, (share - push) / (1 - push))
    row.current.position.z = (turn === 0 ? 0 : under) * APART
    row.current.children.forEach((bottle, i) => {
      bottle.visible = i < count
      if (!bottle.visible) return
      const [fill, stopper] = bottle.children as [THREE.Object3D, THREE.Object3D]
      const here = i < turn ? 1 : i === turn ? full : 0
      fill.visible = here > 0.01 && brew !== null
      fill.scale.set(1, Math.max(0.02, here), 1)
      stopper.visible = corked || i < turn
      stopper.position.y = 0.27 + (corked && i === count - 1 ? Math.max(0, 0.3 - since('cork')) * 0.5 : 0)
    })
    stream.current.visible = station === 'bottling' && pouring.active && filled < count && share > push
    // The stream reaches down to what is already in the bottle, and is never quite still.
    const floor = 0.01 + full * 0.166
    stream.current.scale.set(1 + Math.sin(clock.elapsedTime * 31) * 0.12, 0.278 - floor, 1 + Math.cos(clock.elapsedTime * 27) * 0.12)
    stream.current.position.y = floor
  })

  return (
    <group position={FUNNEL}>
      <group ref={row}>
        {Array.from({ length: BALANCE.batch.most }, (_, i) => (
          <group key={i} position={[0, 0, -i * APART]} visible={i === 0}>
            <mesh geometry={inside} material={liquid} position={[0, 0.008, 0]} renderOrder={1} />
            <mesh geometry={cork} material={wood} />
            <mesh geometry={flask} material={movingGlass(level, sort)} renderOrder={2} />
          </group>
        ))}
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
  const sort = useGame((s) => (s.hand?.kind === 'bottle' ? s.hand.glass : undefined)) ?? 'old'
  const wood = useMemo(() => movingMaterial('table', level, { color: '#ffe2b4' }), [level])
  return (
    <>
      <mesh geometry={inside} material={material} position={[0, 0.008, 0]} renderOrder={1} />
      <mesh geometry={cork} material={wood} position={[0, 0.27, 0]} />
      <mesh geometry={flask} material={movingGlass(level, sort)} renderOrder={2} />
    </>
  )
}

/** A small open crate for two or three of them, with a slat on each side to hold it by. They stand a little closer to him than on the table, and look smaller. */
const slats = [
  [0, 0.006, 0, 0.44, 0.012, 0.16],
  [0, 0.045, 0.083, 0.46, 0.034, 0.009],
  [0, 0.092, 0.083, 0.46, 0.034, 0.009],
  [0, 0.045, -0.083, 0.46, 0.034, 0.009],
  [0, 0.092, -0.083, 0.46, 0.034, 0.009],
  [-0.219, 0.062, 0, 0.012, 0.13, 0.157],
  [0.219, 0.062, 0, 0.012, 0.13, 0.157],
] as const
const crate = mergeGeometries(slats.map(([x, y, z, w, h, d], i) => new RoundedBoxGeometry(w, h, d, 1, 0.003).rotateZ(((i % 3) - 1) * 0.006).translate(x, y, z)))
// Whoever is drawn with the table's wood brings a shade for every corner. Here it is white: no shade.
crate.setAttribute('color', new THREE.BufferAttribute(new Float32Array(crate.getAttribute('position').count * 3).fill(1), 3))

/** The crate first, and then the bottles, so that whoever carries it can show as many as there are. */
export function CarriedCrate({ material }: { material: THREE.Material }) {
  const level = useLevel()
  const wood = useMemo(() => movingMaterial('table', level, { color: '#d9b98c' }), [level])
  return (
    <>
      <mesh geometry={crate} material={wood} castShadow />
      {Array.from({ length: BALANCE.batch.most }, (_, i) => (
        <group key={i} position={[(i - 1) * 0.142, 0.013, 0]} scale={0.7}>
          <CarriedBottle material={material} />
        </group>
      ))}
    </>
  )
}
