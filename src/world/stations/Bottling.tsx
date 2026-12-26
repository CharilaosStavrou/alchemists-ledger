import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { brewRgb } from '../../data/look'
import type { Brew } from '../../sim/types'
import { useGame } from '../../state/game'
import { glass, matte, shiny } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'
import { seeded } from '../models/random'
import { pouring, since } from '../runtime'

const AT = [4.86, 0.93, -0.52] as const

/** The colour of a brew that is no longer in a vessel. */
export function brewColour(brew: Brew, into: THREE.Color): THREE.Color {
  const look =
    brew.vessel === 'cauldron'
      ? { tint: Math.min(1, brew.extracted / 0.8), murk: Math.min(1, (1 - (1 - brew.scorched) * (1 - brew.bitter)) * 1.6), cloud: Math.min(1, brew.cloud * 1.8) }
      : { tint: 1, murk: Math.min(1, Math.max(0, brew.carried - 0.02) * 2.2), cloud: 0 }
  const [r, g, b] = brewRgb(brew.ingredient, look)
  return into.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
}

const lathe = (profile: [number, number][], sides = 14) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides)
const flask = lathe([[0, 0], [0.07, 0], [0.095, 0.03], [0.1, 0.08], [0.075, 0.14], [0.03, 0.19], [0.028, 0.25], [0.037, 0.26]])
const inside = lathe([[0, 0], [0.064, 0], [0.088, 0.028], [0.093, 0.076], [0.07, 0.132], [0.036, 0.165], [0, 0.165]])
const cork = new THREE.CylinderGeometry(0.03, 0.025, 0.05, 8)
const corkMaterial = new THREE.MeshLambertMaterial({ color: C.straw, flatShading: true })

const stand = () => {
  const k = new Kit(23)
  // An iron arm holding a copper funnel over the flask.
  k.cylinder(0.11, 0.13, 0.025, [0.18, 0.012, 0], C.iron, { sides: 12 })
  k.box([0.022, 0.52, 0.022], [0.18, 0.27, 0], C.iron)
  k.box([0.2, 0.018, 0.018], [0.09, 0.44, 0], C.iron)
  k.ring(0.06, 0.01, [0, 0.44, 0], C.iron, { rot: [Math.PI / 2, 0, 0], sides: 12 })
  k.turned([[0.012, 0.29], [0.014, 0.37], [0.1, 0.5], [0.105, 0.5], [0.02, 0.365], [0.018, 0.29]], [0, 0, 0], C.copper, { sides: 14, vary: 0.04 })
  return k.build()
}

/** Rows of empty and filled flasks above the table: glass in one mesh, contents in another. */
const collection = () => {
  const r = seeded(77)
  const glassParts: THREE.BufferGeometry[] = []
  const k = new Kit(40)
  const hues = ['#b8650f', '#3f7a3c', '#7d6a99', '#a13d2e', '#2d6a66', '#c9a45a']
  for (const y of [1.645, 2.105]) {
    for (let z = -1.28; z < 0.3; z += 0.19) {
      const s = 0.72 + r() * 0.4
      const g = flask.clone().scale(s, s * (0.9 + r() * 0.3), s)
      g.translate(5.33, y, z)
      glassParts.push(g)
      if (r() > 0.42) k.add(inside.clone().scale(s * 0.97, s * (0.35 + r() * 0.5), s * 0.97), hues[Math.floor(r() * hues.length)]!, [5.33, y + 0.006, z], { vary: 0.03 })
      if (r() > 0.4) k.cylinder(0.03 * s, 0.025 * s, 0.05, [5.33, y + 0.27 * s, z], C.straw, { sides: 7 })
    }
  }
  // Three clean flasks waiting on the table.
  for (const [i, z] of [0.02, 0.2, 0.38].entries()) {
    const g = flask.clone()
    g.translate(5.24 - (i % 2) * 0.1, 0.93, z)
    glassParts.push(g)
  }
  return { glass: merge(glassParts), full: k.build() }
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (const part of parts) {
    const g = part.toNonIndexed()
    positions.push(...g.getAttribute('position').array)
    normals.push(...g.getAttribute('normal').array)
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return out
}

export function Bottling() {
  const shapes = useMemo(() => ({ stand: stand(), ...collection() }), [])
  const bottle = useRef<THREE.Group>(null!)
  const fill = useRef<THREE.Mesh>(null!)
  const stopper = useRef<THREE.Mesh>(null!)
  const stream = useRef<THREE.Mesh>(null!)

  useFrame(() => {
    const { hand, station, result } = useGame.getState()
    const brew = hand?.kind === 'brew' ? hand.brew : result && hand?.kind === 'bottle' ? hand.brew : null
    const share = hand?.kind === 'bottle' ? 1 : pouring.share
    // The bottle leaves the table once it is in the player's hand.
    bottle.current.visible = !(hand?.kind === 'bottle' && !result)
    fill.current.visible = share > 0.01 && brew !== null
    fill.current.scale.set(1, Math.max(0.02, share), 1)
    if (brew) brewColour(brew, liquid.color)
    stream.current.visible = station === 'bottling' && pouring.active && share < 1
    stopper.current.visible = hand?.kind === 'bottle'
    stopper.current.position.y = 0.265 + Math.max(0, 0.3 - since('cork')) * 0.5
  })

  return (
    <>
      <mesh geometry={shapes.full} material={matte} />
      <mesh geometry={shapes.glass} material={glass} renderOrder={2} />
      <group position={AT}>
        <mesh geometry={shapes.stand} material={shiny} castShadow />
        <group ref={bottle}>
          <mesh ref={fill} geometry={inside} material={liquid} position={[0, 0.006, 0]} />
          <mesh ref={stopper} geometry={cork} material={corkMaterial} />
          <mesh geometry={flask} material={glass} renderOrder={2} />
        </group>
        <mesh ref={stream} material={liquid} position={[0, 0.19, 0]} visible={false}>
          <cylinderGeometry args={[0.008, 0.008, 0.24, 6]} />
        </mesh>
      </group>
    </>
  )
}

const liquid = new THREE.MeshStandardMaterial({ roughness: 0.2 })

/** A small corked bottle, for the player's hand and the delivery box. */
export function CarriedBottle({ material }: { material: THREE.Material }) {
  return (
    <>
      <mesh geometry={inside} material={material} position={[0, 0.006, 0]} />
      <mesh geometry={cork} material={corkMaterial} position={[0, 0.265, 0]} />
      <mesh geometry={flask} material={glass} renderOrder={2} />
    </>
  )
}
