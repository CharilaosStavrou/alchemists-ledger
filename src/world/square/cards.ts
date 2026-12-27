/**
 * Who may use the graphics card's memory. Indoors it holds the workshop, outdoors the square, and whatever both need, once.
 * What is let go stays in ordinary memory, and is sent again, picture by picture, while he walks up to the door.
 */
import * as THREE from 'three'
import type { Place } from '../layout'
import { art } from '../art/load'
import { useLoading } from '../art/progress'
import { mirrorOf } from './air'
import { still } from './Square'
import { forgetSun } from './sun'

/** Pictures by name that only the workshop needs. Everything else indoors is also worn, carried, or built with outside. */
const INDOORS = ['floor', 'rug', 'ledger', 'page', 'paper', 'herbs', 'web', 'stain', 'room', 'fur']
const setOf = (name: string) => name.split('.')[0]!

function geometriesOf(root: THREE.Object3D): Set<THREE.BufferGeometry> {
  const out = new Set<THREE.BufferGeometry>()
  root.traverse((o) => void ((o as THREE.Mesh).isMesh && out.add((o as THREE.Mesh).geometry)))
  return out
}

/** Takes everything off the card that this place does not need. */
export function letGo(gl: THREE.WebGLRenderer, kept: Place): void {
  const { pictures, room } = art()
  const { village } = useLoading.getState()
  if (kept === 'square') {
    for (const [name, t] of Object.entries(pictures)) if (INDOORS.includes(setOf(name))) t.dispose()
    for (const g of geometriesOf(room.scene)) g.dispose()
    return
  }
  if (!village) return
  for (const name of village.own) pictures[name]!.dispose()
  for (const root of [village.scene, village.smith.scene, still]) for (const g of geometriesOf(root)) g.dispose()
  mirrorOf(gl).dispose()
  forgetSun(gl)
}

const onCard = (gl: THREE.WebGLRenderer, t: THREE.Texture): boolean => (gl.properties.get(t) as { __webglTexture?: unknown }).__webglTexture !== undefined

/** Sends one more picture that the other place needs. Returns false when all are there. */
export function sendOne(gl: THREE.WebGLRenderer, to: Place): boolean {
  const { pictures } = art()
  const { village } = useLoading.getState()
  const names = to === 'square' ? (village?.own ?? []) : Object.keys(pictures).filter((n) => INDOORS.includes(setOf(n)))
  const next = names.find((n) => !onCard(gl, pictures[n]!))
  if (!next) return false
  gl.initTexture(pictures[next]!)
  return true
}
