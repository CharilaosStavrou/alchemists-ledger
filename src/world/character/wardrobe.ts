/**
 * The alchemist is a body and three separate slots. Every mesh in person.glb is called slot/thing
 * and hangs on the same skeleton, so a new hat, outfit or pair of gloves is one more mesh in the file.
 */
import * as THREE from 'three'
import { meshesOf } from '../art/Corner'
import { art } from '../art/load'
import { glassMaterial, movingMaterial } from '../art/surfaces'
import type { Level } from '../quality'

export type Slot = 'hat' | 'outfit' | 'gloves'
/** What is worn in each slot. An outfit is made of several meshes. */
export type Look = Record<Slot, readonly string[] | null>
export const STARTING_LOOK: Look = { hat: ['cap'], outfit: ['robe', 'hood', 'trousers', 'boots', 'straps', 'apron', 'cord', 'pouch'], gloves: ['leather'] }

/** Which pictures a mesh is painted with. */
const PAINT: Record<string, [name: string, more?: THREE.MeshStandardMaterialParameters]> = {
  'body/head': ['skin'],
  'body/hands': ['skin'],
  'body/eyes': ['eye', { roughness: 0.12, envMapIntensity: 1.6 }],
  // Hair is cut out softly, brows and lashes lie over the skin like ink.
  'body/hair': ['hair', { roughness: 0.95, envMapIntensity: 0.4, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide }],
  'body/brows': ['hair', { roughness: 1, envMapIntensity: 0.3, transparent: true, depthWrite: false, opacity: 0.9, side: THREE.DoubleSide }],
  'body/lashes': ['hair', { roughness: 1, envMapIntensity: 0.3, transparent: true, depthWrite: false, opacity: 0.85, side: THREE.DoubleSide }],
  'body/spectacles': ['copper', { color: '#d9c08a' }],
  'hat/cap': ['wool', { roughness: 1, envMapIntensity: 0.4 }],
  'gloves/leather': ['leather'],
  'outfit/robe': ['robe'],
  'outfit/hood': ['robe', { side: THREE.DoubleSide }],
  'outfit/trousers': ['wool'],
  'outfit/boots': ['leather', { roughness: 0.7 }],
  'outfit/straps': ['leather'],
  'outfit/apron': ['leather'],
  'outfit/cord': ['sackcloth'],
  'outfit/pouch': ['leather'],
}

export function wears(name: string, look: Look): boolean {
  const [slot, thing] = name.split('/') as [Slot | 'body', string]
  if (slot !== 'body') return look[slot]?.includes(thing) ?? false
  return thing !== 'hands' || look.gloves === null
}

export function paint(name: string, level: Level): THREE.Material {
  if (name === 'body/lenses') return glassMaterial(false, level)
  const [pictures, more] = PAINT[name] ?? ['leather']
  return movingMaterial(pictures, level, more)
}

/** Every mesh of the person, with its full name. */
export const wardrobe = (level: Level) => meshesOf<THREE.SkinnedMesh>(art().person.scene, level)
