import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { type Level, useLevel } from '../quality'
import { BLOCKS } from '../sky/beam'
import { usePanes } from '../sky/Panes'
import { art } from './load'
import { bakedMaterial, glassMaterial } from './surfaces'

/** The name a piece was given in Blender. The loader may have changed the short one. */
export const nameOf = (o: THREE.Object3D): string => (o.userData.name as string | undefined) ?? o.name

const LIGHT = 'low/'
const ACROSS = 'far/'
/**
 * Every mesh of a file, at the wanted level of detail. Each one is there twice: the second set, called low/...,
 * uses the same points with a quarter of the triangles. What is called far/... is for seeing it across the square.
 */
export function meshesOf<T extends THREE.Mesh>(root: THREE.Object3D, level: Level | 'far'): { name: string; mesh: T }[] {
  const out: { name: string; mesh: T }[] = []
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return
    const name = nameOf(o)
    const kind = name.startsWith(LIGHT) ? 'low' : name.startsWith(ACROSS) ? 'far' : 'fine'
    if (kind === (level === 'low' || level === 'far' ? level : 'fine')) out.push({ name: kind === 'fine' ? name : name.slice(kind === 'low' ? LIGHT.length : ACROSS.length), mesh: o as T })
  })
  return out
}

/** What stands in front is drawn first, so what it hides costs nothing. Walls and floor come last. */
const LATE = ['timber', 'stone', 'floor', 'plaster', 'mortar', 'dark']
const orderOf = (name: string): number => (name === 'glass' ? 3 : name === 'web' || name === 'stain' ? 2 : LATE.indexOf(name) - LATE.length)
/** What light passes through. Everything else throws a shadow in the beam of the sun. */
const CLEAR = new Set(['pane', 'glass', 'web', 'stain', 'dark'])
/** `stone@n#2` is the third chunk of stone along the north wall. */
const baseOf = (name: string) => name.split(/[@#]/)[0]!

/** Everything that stands still: walls, furniture and stations. In chunks, so what is behind the player is not drawn. */
export function Room() {
  const level = useLevel()
  const panes = usePanes()
  const pieces = useMemo(() => {
    art().room.scene.updateMatrixWorld(true)
    const list = meshesOf(art().room.scene, level).filter(({ name }) => !name.startsWith('loose/'))
    for (const { mesh } of list) {
      // Chunks share their points, so each has to be told where it really is.
      const ball = mesh.userData.ball as [number, number, number, number] | undefined
      if (ball) mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(ball[0], ball[1], ball[2]), ball[3])
    }
    return list
  }, [level])
  const materials = useMemo(() => {
    const made = new Map<string, THREE.Material>()
    for (const { name: full, mesh } of pieces) {
      const name = baseOf(full)
      if (made.has(name)) continue
      made.set(
        name,
        name === 'dark'
          ? new THREE.MeshBasicMaterial({ color: '#000000' })
          : name === 'pane'
            ? panes
            : name === 'glass'
              ? glassMaterial(true, level)
              : bakedMaterial(name, mesh.geometry.hasAttribute('uv1'), level),
      )
    }
    return made
  }, [pieces, level, panes])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  return (
    <>
      {pieces.map(({ name, mesh }) => (
        <mesh key={`${level}-${name}`} geometry={mesh.geometry} material={materials.get(baseOf(name))} matrixAutoUpdate={false} matrix={mesh.matrixWorld} receiveShadow={name !== 'dark' && name !== 'pane'} renderOrder={orderOf(baseOf(name))} ref={(m) => void (m && !CLEAR.has(baseOf(name)) && m.layers.enable(BLOCKS))} />
      ))}
    </>
  )
}

/** Points are stored as fractions of one metre. Something longer than that needs room before it is put in its place. */
function inMetres(mesh: THREE.Mesh): THREE.BufferGeometry {
  const g = mesh.geometry.clone()
  const p = g.getAttribute('position')
  const wide = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) wide.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3)
  g.setAttribute('position', new THREE.BufferAttribute(wide, 3))
  return g.applyMatrix4(mesh.matrixWorld)
}

/** The parts of a thing that moves, each with its own material name. */
export function loose(thing: string, from: THREE.Object3D = art().room.scene): { name: string; geometry: THREE.BufferGeometry }[] {
  return meshesOf(from, 'high')
    .filter(({ name }) => name.startsWith(`loose/${thing}/`))
    .map(({ name, mesh }) => ({ name: name.split('/')[2]!, geometry: inMetres(mesh) }))
}
