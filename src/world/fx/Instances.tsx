import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

export interface Piece {
  /** Position, rotation and scale to draw this piece with. */
  at: THREE.Object3D
  colour: THREE.Color
}

/**
 * Many copies of one small shape, moved by a function every frame.
 * Return false from `place` to hide a piece.
 */
export function Instances({
  count,
  geometry,
  material,
  place,
  coloured = false,
  castShadow = false,
}: {
  count: number
  geometry: THREE.BufferGeometry
  material: THREE.Material
  place: (piece: Piece, i: number, time: number, dt: number) => boolean
  coloured?: boolean
  castShadow?: boolean
}) {
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const piece = useMemo<Piece>(() => ({ at: new THREE.Object3D(), colour: new THREE.Color() }), [])
  const latest = useRef(place)
  latest.current = place

  useLayoutEffect(() => {
    mesh.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }, [])

  useFrame(({ clock }, dt) => {
    let shown = 0
    for (let i = 0; i < count; i++) {
      if (!latest.current(piece, i, clock.elapsedTime, dt)) continue
      piece.at.updateMatrix()
      mesh.current.setMatrixAt(shown, piece.at.matrix)
      if (coloured) mesh.current.setColorAt(shown, piece.colour)
      shown++
    }
    mesh.current.count = shown
    mesh.current.visible = shown > 0
    mesh.current.instanceMatrix.needsUpdate = true
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  })

  return <instancedMesh ref={mesh} args={[geometry, material, count]} frustumCulled={false} castShadow={castShadow} />
}

/** Steady pseudo-random number for piece `i`. */
export const chance = (i: number, salt = 0): number => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}
