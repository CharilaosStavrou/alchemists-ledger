import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { canWalk, useGame } from '../state/game'
import { nextHint } from '../state/guide'
import { STATIONS } from './layout'
import { onScreen } from './runtime'
import { MORTAR } from './stations/Mortar'

/** Keeps the floating prompt over its station, and tells the pointer where the mortar is. */
export function Anchors() {
  const point = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    const { near } = useGame.getState()
    if (near && onScreen.prompt) {
      point.set(...STATIONS[near].prompt).project(camera)
      const behind = point.z > 1
      const x = Math.min(size.width - 150, Math.max(150, ((behind ? -point.x : point.x) * 0.5 + 0.5) * size.width))
      const y = Math.min(size.height * 0.72, Math.max(130, behind ? size.height * 0.6 : (-point.y * 0.5 + 0.5) * size.height))
      onScreen.prompt.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
    point.set(MORTAR[0], MORTAR[1] + 0.12, MORTAR[2]).project(camera)
    onScreen.mortar.x = (point.x * 0.5 + 0.5) * size.width
    onScreen.mortar.y = (-point.y * 0.5 + 0.5) * size.height
  })
  return null
}

const star = (() => {
  const shape = new THREE.Shape()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const r = i % 2 ? 0.26 : 1
    if (i) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r)
    else shape.moveTo(0, 1)
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.12, bevelSegments: 1 })
  g.center()
  return g
})()

/** A small golden star over the next useful station. It leaves once the player gets there. */
export function GuidingStar() {
  const mesh = useRef<THREE.Mesh>(null!)
  const shown = useRef(0)
  useFrame(({ clock }, dt) => {
    const s = useGame.getState()
    const hint = canWalk(s) ? nextHint(s) : null
    const wanted = hint && hint.station !== s.near ? 1 : 0
    shown.current = THREE.MathUtils.damp(shown.current, wanted, 8, dt)
    mesh.current.visible = shown.current > 0.02
    if (!hint) return
    const [x, y, z] = STATIONS[hint.station].prompt
    const t = clock.elapsedTime
    mesh.current.position.set(x * 0.94, y + 0.3 + Math.sin(t * 2.2) * 0.05, z * 0.94)
    mesh.current.rotation.y = t * 1.3
    mesh.current.scale.setScalar(0.105 * shown.current)
  })
  return (
    <mesh ref={mesh} geometry={star} visible={false}>
      <meshBasicMaterial color="#ffcf63" toneMapped={false} />
    </mesh>
  )
}
