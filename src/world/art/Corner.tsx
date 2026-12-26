import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { type Level, useLevel } from '../quality'
import { art } from './load'
import { bakedMaterial, glassMaterial } from './surfaces'

/** The name a piece was given in Blender. The loader may have changed the short one. */
export const nameOf = (o: THREE.Object3D): string => (o.userData.name as string | undefined) ?? o.name

const LIGHT = 'low/'
/**
 * Every mesh of a file, at the wanted level of detail. Each one is there twice: the second set, called low/...,
 * uses the same points with a quarter of the triangles.
 */
export function meshesOf<T extends THREE.Mesh>(root: THREE.Object3D, level: Level): { name: string; mesh: T }[] {
  const out: { name: string; mesh: T }[] = []
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return
    const name = nameOf(o)
    if (name.startsWith(LIGHT) === (level === 'low')) out.push({ name: name.replace(LIGHT, ''), mesh: o as T })
  })
  return out
}

/** What stands in front is drawn first, so what it hides costs nothing. Walls and floor come last. */
const LATE = ['timber', 'stone', 'floor', 'plaster', 'mortar', 'dark']
const orderOf = (name: string): number => (name === 'glass' ? 3 : name === 'web' ? 2 : LATE.indexOf(name) - LATE.length)

/** The hearth corner, with the floor, the north wall and the ceiling: everything that stands still. */
export function Corner() {
  const level = useLevel()
  const pieces = useMemo(() => {
    art().corner.scene.updateMatrixWorld(true)
    return meshesOf(art().corner.scene, level).filter(({ name }) => !name.startsWith('loose/'))
  }, [level])
  const materials = useMemo(
    () =>
      pieces.map(({ name, mesh }) => {
        if (name === 'dark') return new THREE.MeshBasicMaterial({ color: '#000000' })
        if (name === 'pane') return new THREE.MeshBasicMaterial({ map: art().pictures['dusk.colour'], color: new THREE.Color(1.25, 1.3, 1.5) })
        if (name === 'glass') return glassMaterial(true, level)
        return bakedMaterial(name, mesh.geometry.hasAttribute('uv1'), level)
      }),
    [pieces, level],
  )
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  return (
    <>
      {pieces.map(({ name, mesh }, i) => (
        <mesh key={`${level}-${name}`} geometry={mesh.geometry} material={materials[i]} matrixAutoUpdate={false} matrix={mesh.matrixWorld} receiveShadow={name !== 'dark' && name !== 'pane'} renderOrder={orderOf(name)} />
      ))}
    </>
  )
}

/** The parts of a thing that moves, each with its own material name. */
export function loose(thing: string): { name: string; geometry: THREE.BufferGeometry }[] {
  return meshesOf(art().corner.scene, 'high')
    .filter(({ name }) => name.startsWith(`loose/${thing}/`))
    .map(({ name, mesh }) => ({ name: name.split('/')[2]!, geometry: mesh.geometry.clone().applyMatrix4(mesh.matrixWorld) }))
}
